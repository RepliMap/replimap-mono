/**
 * Stripe Webhook Handler
 * POST /v1/webhooks/stripe
 *
 * Handles Stripe subscription lifecycle events AND one-time lifetime payments.
 *
 * Flow for Subscriptions:
 *   checkout.session.completed (mode=subscription) → Creates user
 *   customer.subscription.created → Creates license
 *
 * Flow for Lifetime Deals:
 *   checkout.session.completed (mode=payment) → Creates user + license immediately
 *   charge.refunded → Revokes lifetime license (full refunds only)
 *   charge.dispute.created → Revokes the disputed license + ops alert
 *   charge.dispute.closed → Restores it when the dispute is won
 */

import type { Env } from '../types/env';
import { generateLicenseKey, timestampToISO, nowISO } from '../lib/license';
import { getPlanFromPriceIdStrict, isPlanDowngrade, getStripePriceMapping, LIFETIME_EXPIRY, PLAN_RANK, OUTBOUND_FETCH_TIMEOUT_MS } from '../lib/constants';
import {
  createDb,
  type DrizzleDb,
  findOrCreateUser,
  getUserByStripeCustomerId,
  createLicense,
  getLicenseBySubscriptionId,
  getLicenseBySessionId,
  updateLicensePlan,
  updateLicenseStatus,
  revokeLicense,
  restoreRevokedLicense,
  cancelLicense,
  isEventProcessed,
  markEventProcessed,
  deactivateAllDevices,
} from '../lib/db';
import { licenses, type License } from '../db/schema';
import { eq, and, isNotNull, like } from 'drizzle-orm';
import { sendOpsAlert } from '../lib/alerts';
import { sendLicenseKeyEmail } from '../lib/email';

// Stripe event types we handle
type StripeEventType =
  | 'checkout.session.completed'
  | 'customer.subscription.created'
  | 'customer.subscription.updated'
  | 'customer.subscription.deleted'
  | 'customer.deleted'
  | 'invoice.paid'
  | 'invoice.payment_failed'
  | 'charge.refunded'
  | 'charge.dispute.created'
  | 'charge.dispute.closed';

interface StripeEvent {
  id: string;
  type: string;
  data: {
    object: Record<string, unknown>;
  };
}

interface StripeSubscription {
  id: string;
  customer: string;
  status: string;
  items: {
    data: Array<{
      price: {
        id: string;
      };
      // API versions ≥2025-03-31 (basil/clover) moved the billing period
      // here from the subscription top level.
      current_period_start?: number;
      current_period_end?: number;
    }>;
  };
  // Present on API versions <2025-03-31 only — absent on real clover events.
  current_period_start?: number;
  current_period_end?: number;
  cancel_at_period_end: boolean;
  // Unix seconds; set on deleted subscriptions.
  ended_at?: number | null;
  canceled_at?: number | null;
}

/**
 * Resolve the billing period of a subscription across API versions.
 *
 * <2025-03-31: top-level `current_period_start/end`.
 * ≥2025-03-31 (basil/clover): moved to `items.data[].current_period_*`.
 * Verified against a real clover subscription (a live subscription,
 * 2026-07-05) — this is why live licenses fell into the nowISO() fallback:
 * the top-level fields simply don't exist on current events.
 */
function getSubscriptionPeriod(subscription: StripeSubscription): {
  startISO: string | null;
  endISO: string | null;
} {
  const item = subscription.items?.data?.[0];
  const start =
    typeof subscription.current_period_start === 'number'
      ? subscription.current_period_start
      : typeof item?.current_period_start === 'number'
        ? item.current_period_start
        : null;
  const end =
    typeof subscription.current_period_end === 'number'
      ? subscription.current_period_end
      : typeof item?.current_period_end === 'number'
        ? item.current_period_end
        : null;
  return {
    startISO: start === null ? null : timestampToISO(start),
    endISO: end === null ? null : timestampToISO(end),
  };
}

interface StripeInvoice {
  id: string;
  customer: string;
  // Absent on API versions ≥2025-03-31 (basil/clover) — see `parent`.
  subscription?: string | null;
  status: string;
  // API versions ≥2025-03-31 moved the subscription id here.
  parent?: {
    type?: string;
    subscription_details?: {
      subscription?: string | null;
    } | null;
  } | null;
  lines: {
    data: Array<{
      period: {
        start: number;
        end: number;
      };
    }>;
  };
}

/**
 * Resolve the subscription id an invoice belongs to.
 *
 * API versions ≥2025-03-31 (basil, clover) removed the top-level
 * `invoice.subscription` field and moved it to
 * `parent.subscription_details.subscription`. Older-version events still
 * carry the top-level field, so keep it as a fallback. An invoice with
 * neither is genuinely not a subscription invoice.
 */
function getInvoiceSubscriptionId(invoice: StripeInvoice): string | null {
  return (
    invoice.parent?.subscription_details?.subscription ??
    invoice.subscription ??
    null
  );
}

interface StripeCheckoutSession {
  id: string;
  customer: string | null;
  // Stripe only populates the top-level customer_email when it was passed at
  // session creation. The email the customer actually entered always lands in
  // customer_details.email, so both must be consulted.
  customer_email: string | null;
  customer_details?: { email?: string | null } | null;
  subscription: string | null;
  mode: 'subscription' | 'payment' | 'setup';
  metadata?: Record<string, string>;
  line_items?: {
    data: Array<{
      price: {
        id: string;
      };
    }>;
  };
}

interface StripeCharge {
  id: string;
  customer: string | null;
  metadata?: Record<string, string>;
  payment_intent?: string;
  amount?: number;
  amount_refunded?: number;
  refunded?: boolean;
  currency?: string;
}

/** True when the charge is fully refunded (amounts win over the flag). */
function isFullRefund(charge: StripeCharge): boolean {
  if (typeof charge.amount === 'number' && typeof charge.amount_refunded === 'number') {
    return charge.amount_refunded >= charge.amount;
  }
  return charge.refunded === true;
}

/**
 * Alert ops that a lifetime charge was only partially refunded. The license
 * is left unchanged: only a full refund revokes. Never includes the key.
 */
async function alertPartialRefund(
  env: Env,
  charge: StripeCharge,
  license: License
): Promise<void> {
  const detail =
    `Lifetime charge PARTIALLY refunded; license NOT revoked. ` +
    `charge=${charge.id}, customer=${charge.customer ?? 'none'}, ` +
    `refunded=${charge.amount_refunded ?? 'unknown'} of ` +
    `charged=${charge.amount ?? 'unknown'} ${charge.currency ?? ''} (minor units), ` +
    `license=${license.id}, plan=${license.plan}, status=${license.status}.`;
  console.warn(`[Stripe][PARTIAL_REFUND] ${detail}`);
  await sendOpsAlert(env, 'Stripe PARTIAL_REFUND', detail);
}

/**
 * Verify Stripe webhook signature
 * Uses the Web Crypto API available in Cloudflare Workers
 */
async function verifyStripeSignature(
  payload: string,
  signature: string,
  secret: string
): Promise<boolean> {
  const parts = signature.split(',');
  const timestampPart = parts.find((p) => p.startsWith('t='));
  // Stripe sends multiple v1= signatures during secret rotation — every
  // candidate must be checked in constant time (any match wins).
  const signatureParts = parts.filter((p) => p.startsWith('v1='));

  if (!timestampPart || signatureParts.length === 0) {
    return false;
  }

  const timestamp = timestampPart.slice(2);
  const expectedSignatures = signatureParts.map((p) => p.slice(3));

  // Check timestamp is within tolerance (5 minutes)
  const timestampNum = parseInt(timestamp, 10);
  const now = Math.floor(Date.now() / 1000);
  if (Math.abs(now - timestampNum) > 300) {
    return false;
  }

  // Compute expected signature
  const signedPayload = `${timestamp}.${payload}`;
  const encoder = new TextEncoder();

  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );

  const signatureBuffer = await crypto.subtle.sign(
    'HMAC',
    key,
    encoder.encode(signedPayload)
  );

  // Convert to hex
  const computedSignature = Array.from(new Uint8Array(signatureBuffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');

  // Constant-time comparison against every candidate v1= value — each
  // candidate runs the same fixed-length, full-scan byte comparison so no
  // candidate's match/mismatch is distinguishable by timing.
  let anyMatch = false;
  for (const expectedSignature of expectedSignatures) {
    if (computedSignature.length !== expectedSignature.length) {
      continue;
    }
    let result = 0;
    for (let i = 0; i < computedSignature.length; i++) {
      result |= computedSignature.charCodeAt(i) ^ expectedSignature.charCodeAt(i);
    }
    if (result === 0) {
      anyMatch = true;
    }
  }

  return anyMatch;
}

/**
 * Handle checkout.session.completed
 *
 * For subscription mode: Creates user, waits for subscription.created event
 * For payment mode (lifetime): Creates user + license immediately
 */
async function handleCheckoutCompleted(
  db: DrizzleDb,
  session: StripeCheckoutSession,
  env: Env
): Promise<void> {
  console.log(`[Stripe] Checkout completed: ${session.id}, mode: ${session.mode}`);

  // Resolve the customer email defensively: top-level customer_email is only
  // set when passed at session creation; the entered address always lands in
  // customer_details.email. (Mirrors checkout-license.ts.)
  const email = session.customer_email ?? session.customer_details?.email ?? null;
  if (!email) {
    // Nothing we can do without an email. Do NOT throw — a 5xx would make
    // Stripe retry this same emailless event for ~3 days to no effect.
    // Acknowledge and skip (the caller marks the event processed → 200).
    console.warn(
      `[Stripe] Checkout session ${session.id} has no resolvable email ` +
      `(customer_email and customer_details.email both empty). Acking and skipping.`
    );
    return;
  }

  // Find or create user first (needed for both modes)
  const user = await findOrCreateUser(db, email, session.customer ?? undefined);
  await alertCustomerMismatch(env, user, session.customer, session.id);

  if (session.mode === 'subscription') {
    // For subscriptions, just ensure user exists. License created in subscription.created event.
    console.log(`[Stripe] Subscription checkout for user ${user.id}, waiting for subscription.created`);
    return;
  }

  if (session.mode === 'payment') {
    // For one-time payments (lifetime deals), create license immediately
    await createLifetimeLicense(db, session, user, env);
    return;
  }

  console.log(`[Stripe] Ignoring checkout mode: ${session.mode}`);
}

/**
 * findOrCreateUser keeps the first stored Stripe customer id. When an event
 * presents a different customer for the same user, flag it for ops: later
 * customer-keyed events (refunds, disputes, customer.deleted) for the new
 * customer will not resolve this user.
 */
async function alertCustomerMismatch(
  env: Env,
  user: { id: string; customerId: string | null },
  presentedCustomerId: string | null | undefined,
  refId: string
): Promise<void> {
  if (!presentedCustomerId || !user.customerId || user.customerId === presentedCustomerId) {
    return;
  }
  const detail =
    `Stripe customer mismatch: user=${user.id} keeps customer=${user.customerId}, ` +
    `but ref=${refId} presented customer=${presentedCustomerId}. The stored id was ` +
    `not overwritten; check for a duplicate Stripe customer.`;
  console.warn(`[Stripe][CUSTOMER_MISMATCH] ${detail}`);
  await sendOpsAlert(env, 'Stripe CUSTOMER_MISMATCH', detail);
}

/**
 * Create a lifetime license from a one-time payment.
 * Uses session ID for idempotency.
 */
async function createLifetimeLicense(
  db: DrizzleDb,
  session: StripeCheckoutSession,
  user: { id: string; email: string },
  env: Env
): Promise<void> {
  // Idempotency check - ensure we don't process the same session twice
  const existingLicense = await getLicenseBySessionId(db, session.id);
  if (existingLicense) {
    console.log(`[Stripe] Session ${session.id} already processed, skipping`);
    return;
  }

  // Resolve the plan. CRITICAL: never default to a paid tier. If we cannot
  // determine the plan from the checkout metadata (our billing.ts always sets
  // metadata.plan) or from a mapped lifetime price, we must NOT guess — issuing
  // the wrong tier for a real payment is a revenue-integrity failure.
  const priceMapping = getStripePriceMapping(env);
  let plan: 'community' | 'pro' | 'team' | 'sovereign' | null = null;
  let priceId: string | null = null;

  // Try metadata first — only accept a recognized plan name.
  const metaPlan = session.metadata?.plan;
  if (metaPlan && metaPlan in PLAN_RANK) {
    plan = metaPlan as NonNullable<typeof plan>;
  }

  // Try line items — a mapped price is authoritative and overrides metadata.
  if (session.line_items?.data?.[0]?.price?.id) {
    priceId = session.line_items.data[0].price.id;
    const planInfo = priceMapping[priceId];
    if (planInfo) {
      plan = planInfo.plan;
    }
  }

  if (!plan) {
    // A payment was received but we cannot determine which tier to grant.
    // Do NOT issue a (wrong) license, do NOT 500 (retry yields no new info):
    // acknowledge, and flag loudly for manual intervention.
    const manualReviewDetail =
      `Lifetime payment with UNRESOLVABLE plan — NO license issued. ` +
      `session=${session.id}, user=${user.id}, email=${user.email}, ` +
      `priceId=${priceId ?? 'none'}, metadata.plan=${metaPlan ?? 'none'}. ` +
      `A payment was received but no plan could be determined; manual intervention required.`;
    console.error(`[Stripe][MANUAL_REVIEW] ${manualReviewDetail}`);
    // Push the same signal to a human (fail-open — never blocks the ack).
    await sendOpsAlert(env, 'Stripe MANUAL_REVIEW', manualReviewDetail);
    return;
  }

  console.log(`[Stripe] Creating Lifetime license: user=${user.id}, plan=${plan}`);

  // Create lifetime license
  try {
    const license = await createLicense(db, {
      userId: user.id,
      licenseKey: generateLicenseKey(),
      plan,
      planType: 'lifetime',
      stripeSessionId: session.id,
      stripePriceId: priceId ?? undefined,
      currentPeriodStart: nowISO(),
      currentPeriodEnd: LIFETIME_EXPIRY,
    });

    console.log(`[Stripe] Lifetime license created for user ${user.id} (session ${session.id})`);
    await deliverLicenseKeyEmail(env, user.email, [{ plan: license.plan, licenseKey: license.licenseKey }], session.id);
  } catch (error) {
    // Handle race condition: if UNIQUE constraint fails, check if license exists
    const existingAfterRace = await getLicenseBySessionId(db, session.id);
    if (existingAfterRace) {
      console.log(`[Stripe] License created by concurrent request for session ${session.id}`);
      return;
    }
    throw error;
  }
}

/**
 * Send the post-purchase license-key email. Must NEVER affect the webhook's
 * 200 ack or the license that was just issued — sendLicenseKeyEmail() itself
 * never throws, but this wrapper adds a defense-in-depth try/catch plus a
 * low-severity ops alert so silent delivery failures aren't invisible.
 * (Distinct from the [Stripe][MANUAL_REVIEW] tag used above: that one means
 * "no license was issued"; this one means "license issued fine, but the
 * customer may not have received the key by email".)
 */
async function deliverLicenseKeyEmail(
  env: Env,
  email: string,
  licenses: Array<{ plan: string; licenseKey: string }>,
  refId: string
): Promise<void> {
  try {
    const result = await sendLicenseKeyEmail(env, { to: email, licenses });
    if (result.sent) return;

    if (result.reason === 'email_not_configured') {
      // Expected in any deployment that hasn't set RESEND_API_KEY/EMAIL_FROM
      // yet (local dev, early staging) — not an operational failure, so no
      // warn-level log and no ops alert (would spam the channel on every
      // purchase in that environment).
      console.log(`[Stripe] License email skipped for ref=${refId}: email delivery not configured`);
      return;
    }

    console.warn(
      `[Stripe][EMAIL_NOT_SENT] License email not delivered for ref=${refId}: ${result.reason ?? 'unknown'}`
    );
    await sendOpsAlert(
      env,
      'Stripe email delivery failed',
      `License issued but the key email did not send (ref=${refId}, reason=${result.reason ?? 'unknown'}). Customer may need the key resent manually.`
    );
  } catch (error) {
    console.warn(
      `[Stripe][EMAIL_NOT_SENT] License email threw for ref=${refId}: ${error instanceof Error ? error.message : String(error)}`
    );
    await sendOpsAlert(
      env,
      'Stripe email delivery failed',
      `License issued but the key email threw for ref=${refId}. Customer may need the key resent manually.`
    );
  }
}

/**
 * Handle customer.subscription.created
 * Creates a new license for the subscription.
 *
 * EVENT ORDERING HANDLING:
 * Stripe often delivers `customer.subscription.created` BEFORE
 * `checkout.session.completed`, even though the latter logically precedes
 * the former. Rather than relying on Stripe's retry for the race, we
 * self-heal by fetching the customer's email directly from Stripe and
 * creating the user in-place. This works identically in production and
 * local `stripe listen` (which does not auto-retry 5xx responses).
 */
async function handleSubscriptionCreated(
  db: DrizzleDb,
  subscription: StripeSubscription,
  env: Env
): Promise<{ success: boolean; retry?: boolean }> {
  // Check if license already exists for this subscription (idempotency)
  const existingLicense = await getLicenseBySubscriptionId(db, subscription.id);
  if (existingLicense) {
    console.log(`[Stripe] License already exists for subscription ${subscription.id}`);
    return { success: true };
  }

  // Get user by Stripe customer ID — if not found, fetch email from Stripe
  // and create the user in place. This removes the "checkout.session.completed
  // hasn't fired yet" race entirely.
  let user = await getUserByStripeCustomerId(db, subscription.customer);
  if (!user) {
    const customerRes = await fetch(
      `https://api.stripe.com/v1/customers/${encodeURIComponent(subscription.customer)}`,
      {
        headers: { Authorization: `Bearer ${env.STRIPE_SECRET_KEY}` },
        signal: AbortSignal.timeout(OUTBOUND_FETCH_TIMEOUT_MS),
      }
    );
    if (!customerRes.ok) {
      console.warn(
        `[Stripe] Could not fetch customer ${subscription.customer} from Stripe ` +
        `(status ${customerRes.status}). Triggering retry.`
      );
      return { success: false, retry: true };
    }
    const customer = (await customerRes.json()) as {
      email?: string | null;
      deleted?: boolean;
    };
    if (!customer.email) {
      console.warn(
        `[Stripe] Customer ${subscription.customer} has no email. Triggering retry.`
      );
      return { success: false, retry: true };
    }
    user = await findOrCreateUser(db, customer.email, subscription.customer);
    await alertCustomerMismatch(env, user, subscription.customer, subscription.id);
  }

  // Get plan from price ID. Strict resolution: an unrecognized price ID
  // means the Stripe price config has drifted from STRIPE_PRICE_TO_PLAN
  // (lib/constants.ts) — issuing a license would silently grant/deny the
  // wrong tier for a paying subscriber. Mirrors the lifetime-payment
  // unresolvable-plan path in createLifetimeLicense above.
  const priceId = subscription.items.data[0]?.price.id ?? '';
  const plan = getPlanFromPriceIdStrict(priceId);

  if (!plan) {
    const manualReviewDetail =
      `Subscription created with UNRESOLVABLE plan (unknown price ID) — ` +
      `NO license issued. subscription=${subscription.id}, user=${user.id}, ` +
      `email=${user.email}, priceId=${priceId || 'none'}. A subscription ` +
      `was created but no plan could be determined from the price ID; ` +
      `manual intervention required.`;
    console.error(`[Stripe][MANUAL_REVIEW] ${manualReviewDetail}`);
    // Push the same signal to a human (fail-open — never blocks the ack).
    await sendOpsAlert(env, 'Stripe MANUAL_REVIEW', manualReviewDetail);
    return { success: true };
  }

  // Billing period: top-level on old API versions, items.data[] on ≥2025-03-31
  // (clover). Reading items here is the §5 fix — it makes the first cycle's
  // period self-contained in this event instead of depending on invoice.paid,
  // whose delivery order Stripe explicitly does not guarantee. Falls back to
  // nowISO()/undefined only when neither location has the fields (in which
  // case a retried invoice.paid still backfills — see handleInvoicePaid).
  const period = getSubscriptionPeriod(subscription);
  const periodStart = period.startISO ?? nowISO();
  const periodEnd = period.endISO ?? undefined;

  // Create license. Schema has UNIQUE(stripe_subscription_id) as a safety net.
  try {
    const license = await createLicense(db, {
      userId: user.id,
      licenseKey: generateLicenseKey(),
      plan,
      stripeSubscriptionId: subscription.id,
      stripePriceId: priceId,
      currentPeriodStart: periodStart,
      currentPeriodEnd: periodEnd,
      cancelAtPeriodEnd: subscription.cancel_at_period_end,
    });

    console.log(`[Stripe] Created license for subscription ${subscription.id}`);
    await deliverLicenseKeyEmail(env, user.email, [{ plan: license.plan, licenseKey: license.licenseKey }], subscription.id);
    return { success: true };
  } catch (error) {
    const existingAfterRace = await getLicenseBySubscriptionId(db, subscription.id);
    if (existingAfterRace) {
      console.log(`[Stripe] License created by concurrent request for ${subscription.id}`);
      return { success: true };
    }
    throw error;
  }
}

/**
 * Re-fetch a subscription from Stripe so out-of-order update events apply the
 * current state. Falls back to the event payload (logged) when the fetch fails.
 */
async function fetchCurrentSubscription(
  env: Env,
  fromEvent: StripeSubscription
): Promise<StripeSubscription> {
  try {
    const res = await fetch(
      `https://api.stripe.com/v1/subscriptions/${encodeURIComponent(fromEvent.id)}`,
      {
        headers: { Authorization: `Bearer ${env.STRIPE_SECRET_KEY}` },
        signal: AbortSignal.timeout(OUTBOUND_FETCH_TIMEOUT_MS),
      }
    );
    if (res.ok) {
      const current = (await res.json()) as StripeSubscription;
      if (current?.id === fromEvent.id && current.items?.data) return current;
    }
    console.warn(
      `[Stripe] Subscription ${fromEvent.id} re-fetch failed (status ${res.status}); applying the event payload`
    );
  } catch (error) {
    console.warn(
      `[Stripe] Subscription ${fromEvent.id} re-fetch threw: ` +
      `${error instanceof Error ? error.message : String(error)}; applying the event payload`
    );
  }
  return fromEvent;
}

/**
 * Handle customer.subscription.updated
 * Updates plan and/or status
 *
 * IMPORTANT: On plan downgrade, we deactivate all devices to force re-activation
 * under the new (lower) device limits. This prevents users from keeping more
 * devices than their new plan allows.
 */
async function handleSubscriptionUpdated(
  db: DrizzleDb,
  eventSubscription: StripeSubscription,
  env: Env
): Promise<void> {
  const license = await getLicenseBySubscriptionId(db, eventSubscription.id);
  if (!license) {
    console.error(`No license found for subscription ${eventSubscription.id}`);
    return;
  }

  // Stripe does not guarantee delivery order: a late, older update must not
  // overwrite newer plan/status. Apply the subscription's current state.
  const subscription = await fetchCurrentSubscription(env, eventSubscription);

  // Get updated plan from price ID. Strict resolution — see
  // handleSubscriptionCreated for rationale. An unresolvable price ID here
  // means we cannot safely determine whether this is an upgrade, downgrade,
  // or no-op; skip the license change entirely rather than guess (guessing
  // 'community' would silently downgrade a paying subscriber).
  const priceId = subscription.items.data[0]?.price.id ?? '';
  const newPlan = getPlanFromPriceIdStrict(priceId);

  if (!newPlan) {
    const manualReviewDetail =
      `Subscription updated with UNRESOLVABLE plan (unknown price ID) — ` +
      `NO license change applied. subscription=${subscription.id}, ` +
      `license=${license.id}, priceId=${priceId || 'none'}. A subscription ` +
      `was updated but no plan could be determined from the price ID; ` +
      `manual intervention required.`;
    console.error(`[Stripe][MANUAL_REVIEW] ${manualReviewDetail}`);
    await sendOpsAlert(env, 'Stripe MANUAL_REVIEW', manualReviewDetail);
    return;
  }

  const oldPlan = license.plan;

  // Map Stripe status to our status
  let status: 'active' | 'canceled' | 'expired' | 'past_due' | 'revoked';
  switch (subscription.status) {
    case 'active':
    case 'trialing':
      status = 'active';
      break;
    case 'past_due':
      status = 'past_due';
      break;
    case 'canceled':
      status = 'canceled';
      break;
    // unpaid: Stripe stopped retrying and the invoice is uncollected — not
    // entitled ('canceled' would keep access until the period end).
    case 'unpaid':
    case 'incomplete':
    case 'incomplete_expired':
      status = 'expired';
      break;
    default:
      status = license.status; // Keep current status
  }

  // ─────────────────────────────────────────────────────────────────────────
  // PLAN DOWNGRADE HANDLING
  // ─────────────────────────────────────────────────────────────────────────
  // If user is downgrading (e.g., team → solo), deactivate all devices.
  // This forces re-activation under new limits and prevents users from
  // keeping more devices than their new plan allows.
  if (isPlanDowngrade(oldPlan, newPlan)) {
    console.log(
      `[Stripe] Plan downgrade detected: ${oldPlan} → ${newPlan} for license ${license.id}. ` +
      `Deactivating all devices to enforce new limits.`
    );

    const devicesDeactivated = await deactivateAllDevices(db, license.id);
    console.log(`[Stripe] Deactivated ${devicesDeactivated} devices for license ${license.id}`);
  }

  // Billing period across API versions (top-level, or items.data[] on
  // ≥2025-03-31) — see getSubscriptionPeriod. Fields stay undefined when
  // absent everywhere (P1-5: never corrupt existing values, never let an
  // unguarded timestampToISO(undefined) turn the plan change into a 500).
  const period = getSubscriptionPeriod(subscription);
  await updateLicensePlan(db, license.id, {
    plan: newPlan,
    status,
    stripePriceId: priceId,
    currentPeriodStart: period.startISO ?? undefined,
    currentPeriodEnd: period.endISO ?? undefined,
    cancelAtPeriodEnd: subscription.cancel_at_period_end,
  });
}

/**
 * Handle customer.subscription.deleted
 * Marks license as canceled
 */
async function handleSubscriptionDeleted(
  db: DrizzleDb,
  subscription: StripeSubscription
): Promise<void> {
  const license = await getLicenseBySubscriptionId(db, subscription.id);
  if (!license) {
    console.error(`No license found for subscription ${subscription.id}`);
    return;
  }

  // Terminated early (immediate cancel, unpaid, admin action): access ends
  // when the subscription ended, not at the stored period end. A normal
  // cancel-at-period-end has ended_at == period end and keeps it unchanged.
  // canceled_at is only a fallback for immediate cancels, since for
  // cancel-at-period-end it is the (earlier) time the user clicked cancel.
  const endedTs =
    subscription.ended_at ?? (subscription.cancel_at_period_end ? null : subscription.canceled_at ?? null);
  const endedISO = typeof endedTs === 'number' ? timestampToISO(endedTs) : undefined;
  const endsEarly =
    endedISO !== undefined &&
    (!license.currentPeriodEnd || new Date(endedISO) < new Date(license.currentPeriodEnd));

  await cancelLicense(
    db,
    license.id,
    endsEarly ? endedISO : undefined,
    subscription.cancel_at_period_end
  );
  console.log(`[Stripe] License ${license.id} canceled${endsEarly ? ` (ended early at ${endedISO})` : ''}`);
}

/**
 * Handle invoice.paid
 * Updates period dates and ensures active status
 */
async function handleInvoicePaid(
  db: DrizzleDb,
  invoice: StripeInvoice,
  env: Env
): Promise<{ success: boolean; retry?: boolean }> {
  const subscriptionId = getInvoiceSubscriptionId(invoice);
  if (!subscriptionId) {
    return { success: true }; // Not a subscription invoice — acknowledge
  }

  const license = await getLicenseBySubscriptionId(db, subscriptionId);
  if (!license) {
    // §5 ordering race: Stripe doesn't guarantee event order, and invoice.paid
    // can land before customer.subscription.created has created the license
    // (observed twice on live, 2026-07-04). Do NOT mark the event processed —
    // return retry so the caller answers 500 and Stripe redelivers once the
    // license exists. Safety net only: the primary fix reads the period from
    // subscription.items in handleSubscriptionCreated.
    console.warn(
      `[Stripe] invoice.paid for subscription ${subscriptionId} arrived ` +
      `before its license exists. Triggering retry.`
    );
    return { success: false, retry: true };
  }

  if (license.status === 'revoked') {
    // The license stays revoked (updateLicensePlan never un-revokes); a human
    // decides whether to refund/cancel the subscription or reinstate.
    const detail =
      `Payment received for a REVOKED license; license stays revoked. ` +
      `invoice=${invoice.id}, customer=${invoice.customer}, ` +
      `subscription=${subscriptionId}, license=${license.id}, plan=${license.plan}. ` +
      `Cancel/refund the subscription or reinstate manually.`;
    console.warn(`[Stripe][PAID_REVOKED] ${detail}`);
    await sendOpsAlert(env, 'Stripe PAID_REVOKED', detail);
  }

  // Get period from invoice line items. Setting absolute values keeps this
  // idempotent — redelivery writes the same period, never extends it.
  // lastPaidInvoiceId lets handlePaymentFailed drop a late failure for this invoice.
  const lineItem = invoice.lines.data[0];
  await updateLicensePlan(db, license.id, {
    lastPaidInvoiceId: invoice.id,
    ...(lineItem
      ? {
          status: 'active' as const,
          currentPeriodStart: timestampToISO(lineItem.period.start),
          currentPeriodEnd: timestampToISO(lineItem.period.end),
        }
      : {}),
  });
  return { success: true };
}

/**
 * Handle invoice.payment_failed
 * Sets status to past_due, unless the invoice is older than the license's
 * current (already paid) period.
 */
async function handlePaymentFailed(
  db: DrizzleDb,
  invoice: StripeInvoice
): Promise<void> {
  const subscriptionId = getInvoiceSubscriptionId(invoice);
  if (!subscriptionId) {
    return;
  }

  const license = await getLicenseBySubscriptionId(db, subscriptionId);
  if (!license) {
    console.error(`No license found for subscription ${subscriptionId}`);
    return;
  }

  // Out-of-order delivery: a failure for an invoice that was already paid.
  if (license.lastPaidInvoiceId && license.lastPaidInvoiceId === invoice.id) {
    console.log(
      `[Stripe] Ignoring payment failure for invoice ${invoice.id} ` +
      `(already paid on license ${license.id})`
    );
    return;
  }

  // Out-of-order delivery: a failure for an invoice whose period ends before
  // the license's recorded period was superseded by a later invoice.paid.
  const periodEnd = invoice.lines?.data?.[0]?.period?.end;
  if (
    typeof periodEnd === 'number' &&
    license.currentPeriodEnd &&
    periodEnd * 1000 < new Date(license.currentPeriodEnd).getTime()
  ) {
    console.log(
      `[Stripe] Ignoring stale payment failure for invoice ${invoice.id} ` +
      `(period ends before license ${license.id}'s current period)`
    );
    return;
  }

  await updateLicenseStatus(db, license.id, 'past_due');
}

interface StripeCustomer {
  id: string;
  email: string;
  deleted?: boolean;
}

/**
 * Handle customer.deleted
 * Expires the customer's active subscription licenses. Lifetime and
 * community licenses are paid up / free and are not tied to the customer.
 */
async function handleCustomerDeleted(
  db: DrizzleDb,
  customer: StripeCustomer
): Promise<void> {
  // Get user by Stripe customer ID
  const user = await getUserByStripeCustomerId(db, customer.id);
  if (!user) {
    console.log(`No user found for deleted Stripe customer ${customer.id}`);
    return;
  }

  const activeLicenses = await db.select({ id: licenses.id })
    .from(licenses)
    .where(and(
      eq(licenses.userId, user.id),
      eq(licenses.status, 'active'),
      isNotNull(licenses.stripeSubscriptionId)
    ));

  for (const license of activeLicenses) {
    await updateLicenseStatus(db, license.id, 'expired');
  }

  console.log(`Expired ${activeLicenses.length} licenses for deleted customer ${customer.id}`);
}

/**
 * Handle charge.refunded
 * Revokes the lifetime license the refunded charge paid for (full refunds only).
 *
 * The license is resolved exactly from the charge's payment_intent (see
 * resolveLicenseByPaymentIntent); there is no customer-based guess, so a
 * refund can never touch a license it did not pay for. Subscription licenses
 * are never changed here (normally Stripe sends subscription.deleted when the
 * subscription is canceled after a refund); they only raise an ops alert.
 * An unresolvable refund changes nothing and alerts ops.
 */
async function handleChargeRefunded(
  db: DrizzleDb,
  charge: StripeCharge,
  env: Env
): Promise<void> {
  console.log(`[Stripe] Charge refunded: ${charge.id}`);

  const license = charge.payment_intent
    ? await resolveLicenseByPaymentIntent(db, env, charge.payment_intent)
    : null;

  if (!license) {
    const detail =
      `Charge refunded but NO license could be resolved; nothing changed. ` +
      `charge=${charge.id}, customer=${charge.customer ?? 'none'}, ` +
      `payment_intent=${charge.payment_intent ?? 'none'}, ` +
      `refunded=${charge.amount_refunded ?? 'unknown'} of charged=${charge.amount ?? 'unknown'} ` +
      `${charge.currency ?? ''} (minor units). Manual review required.`;
    console.warn(`[Stripe][REFUND_UNRESOLVED] ${detail}`);
    await sendOpsAlert(env, 'Stripe REFUND_UNRESOLVED', detail);
    return;
  }

  if (license.planType !== 'lifetime') {
    await alertSubscriptionRefund(env, charge, license);
    return;
  }

  if (license.status !== 'active') {
    console.log(`[Stripe] License ${license.id} already ${license.status}, ignoring refund`);
    return;
  }

  if (!isFullRefund(charge)) {
    await alertPartialRefund(env, charge, license);
    return;
  }

  await revokeLicense(db, license.id, `Refunded: charge_${charge.id}`);
  console.log(
    `[Stripe] Lifetime license ${license.id} revoked due to refund ` +
    `(resolved via payment_intent ${charge.payment_intent})`
  );
}

/**
 * Resolve the exact license a payment paid for:
 *   lifetime purchase: payment_intent → checkout session → stripe_session_id;
 *   subscription charge (first or renewal): payment_intent → invoice →
 *   subscription → stripe_subscription_id.
 * Returns null when neither matches (or the Stripe lookups fail).
 */
async function resolveLicenseByPaymentIntent(
  db: DrizzleDb,
  env: Env,
  paymentIntent: string
): Promise<License | null> {
  const sessionId = await findSessionIdByPaymentIntent(env, paymentIntent);
  const bySession = sessionId ? await getLicenseBySessionId(db, sessionId) : null;
  if (bySession) return bySession;

  const subscriptionId = await findSubscriptionIdByPaymentIntent(env, paymentIntent);
  return subscriptionId ? getLicenseBySubscriptionId(db, subscriptionId) : null;
}

/**
 * Look up the subscription an invoice payment belongs to. API versions
 * ≥2025-03-31 removed charge.invoice / payment_intent.invoice; the link now
 * lives on InvoicePayment. Returns undefined when there is none or the
 * lookup fails (logged).
 */
async function findSubscriptionIdByPaymentIntent(
  env: Env,
  paymentIntent: string
): Promise<string | undefined> {
  const query = new URLSearchParams({
    'payment[type]': 'payment_intent',
    'payment[payment_intent]': paymentIntent,
    'expand[]': 'data.invoice',
    limit: '1',
  });
  try {
    const res = await fetch(`https://api.stripe.com/v1/invoice_payments?${query}`, {
      headers: { Authorization: `Bearer ${env.STRIPE_SECRET_KEY}` },
      signal: AbortSignal.timeout(OUTBOUND_FETCH_TIMEOUT_MS),
    });
    if (!res.ok) {
      console.warn(
        `[Stripe] Invoice payment lookup for payment_intent ${paymentIntent} failed (status ${res.status})`
      );
      return undefined;
    }
    const body = (await res.json()) as { data?: Array<{ invoice?: StripeInvoice | string | null }> };
    const invoice = body.data?.[0]?.invoice;
    return invoice && typeof invoice === 'object' ? getInvoiceSubscriptionId(invoice) ?? undefined : undefined;
  } catch (error) {
    console.warn(
      `[Stripe] Invoice payment lookup for payment_intent ${paymentIntent} ` +
      `threw: ${error instanceof Error ? error.message : String(error)}`
    );
    return undefined;
  }
}

/**
 * Alert ops that a subscription charge was refunded. Does NOT change the
 * license (revoking is an owner policy decision). Only the license id is
 * included, never the license key. Fail-open: sendOpsAlert never throws.
 */
async function alertSubscriptionRefund(
  env: Env,
  charge: StripeCharge,
  license: License
): Promise<void> {
  const amount = charge.amount;
  const refunded = charge.amount_refunded;
  const kind =
    amount === undefined || refunded === undefined
      ? 'UNKNOWN'
      : refunded >= amount
        ? 'FULL'
        : 'PARTIAL';
  const detail =
    `Subscription charge refunded; license NOT changed (owner decision). ` +
    `charge=${charge.id}, customer=${charge.customer ?? 'none'}, ` +
    `subscription=${license.stripeSubscriptionId ?? 'none'}, ` +
    `refund=${kind} (refunded=${refunded ?? 'unknown'} of ` +
    `charged=${amount ?? 'unknown'} ${charge.currency ?? ''}, minor units), ` +
    `license=${license.id}, plan=${license.plan}, status=${license.status}.`;
  console.warn(`[Stripe][SUBSCRIPTION_REFUND] ${detail}`);
  await sendOpsAlert(env, 'Stripe SUBSCRIPTION_REFUND', detail);
}

/**
 * Look up the Checkout Session that created a payment_intent. Returns
 * undefined when there is none or the lookup fails (logged).
 */
async function findSessionIdByPaymentIntent(
  env: Env,
  paymentIntent: string
): Promise<string | undefined> {
  try {
    const res = await fetch(
      `https://api.stripe.com/v1/checkout/sessions?payment_intent=${encodeURIComponent(
        paymentIntent
      )}&limit=1`,
      {
        headers: { Authorization: `Bearer ${env.STRIPE_SECRET_KEY}` },
        signal: AbortSignal.timeout(OUTBOUND_FETCH_TIMEOUT_MS),
      }
    );
    if (!res.ok) {
      console.warn(
        `[Stripe] Session lookup for payment_intent ${paymentIntent} ` +
        `failed (status ${res.status}).`
      );
      return undefined;
    }
    const body = (await res.json()) as { data?: Array<{ id?: string }> };
    return body.data?.[0]?.id;
  } catch (error) {
    console.warn(
      `[Stripe] Session lookup for payment_intent ${paymentIntent} ` +
      `threw: ${error instanceof Error ? error.message : String(error)}`
    );
    return undefined;
  }
}

interface StripeDispute {
  id: string;
  charge: string;
  payment_intent?: string | null;
  amount?: number;
  currency?: string;
  reason?: string;
  // needs_response, under_review, won, lost, or warning_* for inquiries.
  status?: string;
}

const DISPUTE_PREVIOUS_STATUS = /previous_status=(active|canceled|expired|past_due)\b/;

function disputeInfo(dispute: StripeDispute, customer?: string | null): string {
  return (
    `dispute=${dispute.id}, charge=${dispute.charge}, customer=${customer ?? 'unknown'}, ` +
    `amount=${dispute.amount ?? 'unknown'} ${dispute.currency ?? ''} (minor units), ` +
    `reason=${dispute.reason ?? 'unknown'}, status=${dispute.status ?? 'unknown'}`
  );
}

/**
 * Handle charge.dispute.created (chargeback): revoke the license the
 * disputed charge paid for — lifetime or subscription — and alert ops.
 *
 * Resolution is the same as charge.refunded (resolveLicenseByPaymentIntent);
 * the charge is fetched from Stripe for its customer (alert context) and as a
 * payment_intent fallback. Inquiries (warning_* statuses) are not chargebacks
 * and only alert. An unresolvable dispute is alerted and acknowledged (a
 * retry would not add information). The revoke reason records the previous
 * status so charge.dispute.closed (won) can restore it.
 */
async function handleDisputeCreated(
  db: DrizzleDb,
  dispute: StripeDispute,
  env: Env
): Promise<void> {
  if (dispute.status?.startsWith('warning_')) {
    const detail = `Dispute inquiry opened; license NOT changed. ${disputeInfo(dispute)}. Respond in the Stripe dashboard.`;
    console.warn(`[Stripe][DISPUTE_INQUIRY] ${detail}`);
    await sendOpsAlert(env, 'Stripe DISPUTE_INQUIRY', detail);
    return;
  }

  let customer: string | null = null;
  let paymentIntent = dispute.payment_intent ?? null;
  try {
    const res = await fetch(
      `https://api.stripe.com/v1/charges/${encodeURIComponent(dispute.charge)}`,
      {
        headers: { Authorization: `Bearer ${env.STRIPE_SECRET_KEY}` },
        signal: AbortSignal.timeout(OUTBOUND_FETCH_TIMEOUT_MS),
      }
    );
    if (res.ok) {
      const charge = (await res.json()) as { customer?: string | null; payment_intent?: string | null };
      customer = charge.customer ?? null;
      paymentIntent = paymentIntent ?? charge.payment_intent ?? null;
    } else {
      console.warn(`[Stripe] Charge lookup for dispute ${dispute.id} failed (status ${res.status})`);
    }
  } catch (error) {
    console.warn(
      `[Stripe] Charge lookup for dispute ${dispute.id} threw: ` +
      `${error instanceof Error ? error.message : String(error)}`
    );
  }

  const license = paymentIntent
    ? await resolveLicenseByPaymentIntent(db, env, paymentIntent)
    : null;
  const info = disputeInfo(dispute, customer);

  if (!license) {
    const detail = `Chargeback opened but NO license could be resolved — nothing revoked. ${info}. Manual review required.`;
    console.error(`[Stripe][DISPUTE] ${detail}`);
    await sendOpsAlert(env, 'Stripe DISPUTE', detail);
    return;
  }

  const previousStatus = license.status;
  if (previousStatus !== 'revoked') {
    await revokeLicense(
      db,
      license.id,
      `Disputed: ${dispute.id} (charge_${dispute.charge}), previous_status=${previousStatus}`
    );
  }
  const detail =
    `Chargeback opened; license revoked. ${info}, license=${license.id}, ` +
    `plan=${license.plan}, plan_type=${license.planType}, previous_status=${previousStatus}, ` +
    `subscription=${license.stripeSubscriptionId ?? 'none'}` +
    (license.stripeSubscriptionId
      ? ' (the Stripe subscription is STILL BILLING; cancel it manually in the Stripe dashboard).'
      : '.') +
    ` Respond to the dispute in the Stripe dashboard.`;
  console.warn(`[Stripe][DISPUTE] ${detail}`);
  await sendOpsAlert(env, 'Stripe DISPUTE', detail);
}

/**
 * Handle charge.dispute.closed: `won` restores the license this dispute
 * revoked to its previous status; `lost` keeps it revoked. Other outcomes
 * (closed inquiries) change nothing. Only a license whose revoke reason names
 * this dispute is touched, so refund/admin revocations are never undone.
 */
async function handleDisputeClosed(
  db: DrizzleDb,
  dispute: StripeDispute,
  env: Env
): Promise<void> {
  if (dispute.status !== 'won' && dispute.status !== 'lost') {
    console.log(`[Stripe] Dispute ${dispute.id} closed with status ${dispute.status ?? 'unknown'}; nothing to do`);
    return;
  }

  const license = await db.query.licenses.findFirst({
    where: and(
      eq(licenses.status, 'revoked'),
      like(licenses.revokedReason, `Disputed: ${dispute.id} %`)
    ),
  });
  const info = disputeInfo(dispute);

  if (!license) {
    const detail = `Dispute closed (${dispute.status}) but no license revoked by it was found; nothing changed. ${info}.`;
    console.warn(`[Stripe][DISPUTE_CLOSED] ${detail}`);
    await sendOpsAlert(env, 'Stripe DISPUTE_CLOSED', detail);
    return;
  }

  const previousStatus = DISPUTE_PREVIOUS_STATUS.exec(license.revokedReason ?? '')?.[1] as
    | 'active' | 'canceled' | 'expired' | 'past_due' | undefined;

  if (dispute.status === 'won' && previousStatus) {
    await restoreRevokedLicense(db, license.id, previousStatus);
  }

  const outcome =
    dispute.status === 'lost'
      ? 'Dispute lost; license stays revoked.'
      : previousStatus
        ? `Dispute won; license restored to ${previousStatus}.`
        : 'Dispute won but the previous status is unknown; license stays revoked, restore manually.';
  const detail =
    `${outcome} ${info}, license=${license.id}, plan=${license.plan}, ` +
    `subscription=${license.stripeSubscriptionId ?? 'none'}` +
    (license.stripeSubscriptionId ? ' (verify the subscription state in the Stripe dashboard).' : '.');
  console.warn(`[Stripe][DISPUTE_CLOSED] ${detail}`);
  await sendOpsAlert(env, 'Stripe DISPUTE_CLOSED', detail);
}

/**
 * Main webhook handler
 */
export async function handleStripeWebhook(
  request: Request,
  env: Env
): Promise<Response> {
  try {
    // Validate webhook secret is configured
    if (!env.STRIPE_WEBHOOK_SECRET) {
      console.error('STRIPE_WEBHOOK_SECRET not configured');
      return new Response(JSON.stringify({ error: 'Webhook not configured' }), {
        status: 503,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    // Get signature header
    const signature = request.headers.get('stripe-signature');
    if (!signature) {
      return new Response(JSON.stringify({ error: 'Missing signature' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    // Get raw body
    const payload = await request.text();

    // Verify signature
    const isValid = await verifyStripeSignature(
      payload,
      signature,
      env.STRIPE_WEBHOOK_SECRET
    );

    if (!isValid) {
      console.error('Invalid Stripe webhook signature');
      return new Response(JSON.stringify({ error: 'Invalid signature' }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    // Parse event
    const event: StripeEvent = JSON.parse(payload);

    // Create Drizzle DB instance
    const db = createDb(env.DB);

    // Idempotency check
    const alreadyProcessed = await isEventProcessed(db, event.id);
    if (alreadyProcessed) {
      return new Response(JSON.stringify({ received: true, duplicate: true }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    // Process event based on type
    switch (event.type as StripeEventType) {
      case 'checkout.session.completed':
        await handleCheckoutCompleted(
          db,
          event.data.object as unknown as StripeCheckoutSession,
          env
        );
        break;

      case 'customer.subscription.created': {
        const result = await handleSubscriptionCreated(
          db,
          event.data.object as unknown as StripeSubscription,
          env
        );
        if (!result.success && result.retry) {
          // Return 500 to trigger Stripe retry
          return new Response(JSON.stringify({
            error: 'User not found yet, retry needed',
            retry: true,
          }), {
            status: 500,
            headers: { 'Content-Type': 'application/json' },
          });
        }
        break;
      }

      case 'customer.subscription.updated':
        await handleSubscriptionUpdated(
          db,
          event.data.object as unknown as StripeSubscription,
          env
        );
        break;

      case 'customer.subscription.deleted':
        await handleSubscriptionDeleted(
          db,
          event.data.object as unknown as StripeSubscription
        );
        break;

      case 'invoice.paid': {
        const result = await handleInvoicePaid(
          db,
          event.data.object as unknown as StripeInvoice,
          env
        );
        if (!result.success && result.retry) {
          // Early return skips markEventProcessed — Stripe will redeliver
          // this event id and it will be processed for real next time.
          return new Response(JSON.stringify({
            error: 'License not found yet, retry needed',
            retry: true,
          }), {
            status: 500,
            headers: { 'Content-Type': 'application/json' },
          });
        }
        break;
      }

      case 'invoice.payment_failed':
        await handlePaymentFailed(
          db,
          event.data.object as unknown as StripeInvoice
        );
        break;

      case 'customer.deleted':
        await handleCustomerDeleted(
          db,
          event.data.object as unknown as StripeCustomer
        );
        break;

      case 'charge.refunded':
        await handleChargeRefunded(
          db,
          event.data.object as unknown as StripeCharge,
          env
        );
        break;

      case 'charge.dispute.created':
        await handleDisputeCreated(
          db,
          event.data.object as unknown as StripeDispute,
          env
        );
        break;

      case 'charge.dispute.closed':
        await handleDisputeClosed(
          db,
          event.data.object as unknown as StripeDispute,
          env
        );
        break;

      default:
        // Unhandled event type - log and acknowledge
        console.log(`Unhandled Stripe event type: ${event.type}`);
    }

    // Mark event as processed
    await markEventProcessed(db, event.id, event.type);

    return new Response(JSON.stringify({ received: true }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (error) {
    console.error('Stripe webhook error:', error);

    if (error instanceof SyntaxError) {
      return new Response(JSON.stringify({ error: 'Invalid JSON' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    return new Response(JSON.stringify({ error: 'Internal server error' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }
}
