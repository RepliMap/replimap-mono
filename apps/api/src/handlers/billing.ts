/**
 * Stripe Checkout and Customer Portal Handlers
 *
 * POST /v1/checkout/session - Create a Stripe Checkout session
 * POST /v1/billing/portal - Create a Stripe Customer Portal session
 */

import type { Env } from '../types/env';
import { Errors, AppError } from '../lib/errors';
import { validateLicenseKey, normalizeLicenseKey } from '../lib/license';
import {
  PLAN_TO_STRIPE_PRICE,
  PLAN_TO_STRIPE_ANNUAL_PRICE,
  OUTBOUND_FETCH_TIMEOUT_MS,
} from '../lib/constants';
import { rateLimit } from '../lib/rate-limiter';
import { createDb } from '../lib/db';
import { isClerkConfigured, verifyClerkSession } from '../lib/clerk';
import { parseAllowedOrigins } from '../lib/security';
import { sql } from 'drizzle-orm';

// ============================================================================
// Request/Response Types
// ============================================================================

interface CreateCheckoutRequest {
  plan: 'pro' | 'team' | 'sovereign';
  /** 'monthly' (default) or 'annual'; anything else is refused. Untrusted input. */
  billing_period?: string;
  /** Optional. If present it must match the authenticated token identity. */
  email?: string;
  success_url: string;
  cancel_url: string;
}

interface CreateCheckoutResponse {
  checkout_url: string;
  session_id: string;
}

interface CreatePortalRequest {
  license_key: string;
  return_url: string;
}

interface CreatePortalResponse {
  portal_url: string;
}

// ============================================================================
// Stripe API Helpers (using fetch instead of SDK for Workers compatibility)
// ============================================================================

/** Subscription statuses that block a second subscription checkout. */
const LIVE_SUBSCRIPTION_STATUSES = new Set(['active', 'trialing', 'past_due', 'incomplete']);

/** Repeat checkout requests inside this window reuse one Stripe session. */
const CHECKOUT_IDEMPOTENCY_WINDOW_MS = 60_000;

async function stripeRequest(
  env: Env,
  endpoint: string,
  body: Record<string, string | number | boolean | undefined>,
  options: { method?: 'GET' | 'POST'; idempotencyKey?: string } = {}
): Promise<Record<string, unknown>> {
  const method = options.method ?? 'POST';
  // Filter out undefined values and convert to URL-encoded form data
  const formData = new URLSearchParams();
  for (const [key, value] of Object.entries(body)) {
    if (value !== undefined) {
      formData.append(key, String(value));
    }
  }

  let response: Response;
  try {
    const query = method === 'GET' ? `?${formData.toString()}` : '';
    response = await fetch(`https://api.stripe.com/v1/${endpoint}${query}`, {
      method,
      headers: {
        'Authorization': `Bearer ${env.STRIPE_SECRET_KEY}`,
        ...(method === 'POST' ? { 'Content-Type': 'application/x-www-form-urlencoded' } : {}),
        ...(options.idempotencyKey ? { 'Idempotency-Key': options.idempotencyKey } : {}),
      },
      body: method === 'POST' ? formData.toString() : undefined,
      signal: AbortSignal.timeout(OUTBOUND_FETCH_TIMEOUT_MS),
    });
  } catch {
    // Network error or timeout: same 502 as checkout-license.ts
    throw new AppError(
      'INTERNAL_ERROR',
      'Could not reach the payment provider. Please retry shortly.',
      502
    );
  }

  const data = await response.json() as Record<string, unknown>;

  if (!response.ok) {
    // Log Stripe's detail; never pass it to the client.
    const error = data.error as Record<string, string> | undefined;
    console.error(
      `[Stripe] ${endpoint} failed (status ${response.status}): ${error?.message ?? 'no message'}`
    );
    throw new AppError(
      'INTERNAL_ERROR',
      'The payment provider rejected the request. Please retry or contact support@replimap.com.',
      response.status >= 500 ? 502 : 400
    );
  }

  return data;
}

// ============================================================================
// Handlers
// ============================================================================

/**
 * Create a Stripe Checkout Session
 * POST /v1/checkout/session
 *
 * Creates a checkout session for subscription purchase.
 *
 * AUTH: requires a valid Clerk session token. The Stripe customer_email is the
 * token email (a differing body email is rejected with 403) and the Clerk user
 * id is stamped as client_reference_id. success_url / cancel_url must be on an
 * exact origin in CHECKOUT_ALLOWED_ORIGINS (fail-closed).
 * Returns a URL to redirect the user to Stripe's hosted checkout page.
 */
export async function handleCreateCheckout(
  request: Request,
  env: Env,
  clientIP: string
): Promise<Response> {
  const rateLimitHeaders = await rateLimit(env, 'activate', clientIP);

  try {
    // New purchases only: webhooks, licences and the billing portal keep working.
    if (env.CHECKOUT_PAUSED === 'true') {
      throw new AppError(
        'SERVER_CONFIG_ERROR',
        'New purchases are paused while we publish RepliMap 0.11.0. You have not been charged. ' +
          'Please try again later or contact support@replimap.com.',
        503
      );
    }

    // Auth first: fail closed when Clerk is not configured, then require a
    // valid session token.
    if (!isClerkConfigured(env)) {
      throw new AppError(
        'SERVER_CONFIG_ERROR',
        'Authentication is not configured for this endpoint',
        503
      );
    }
    const identity = await verifyClerkSession(request, env);
    if (!identity) {
      throw Errors.unauthorized(
        'A valid Clerk session token is required (Authorization: Bearer <token>)'
      );
    }

    // Validate Stripe is configured
    if (!env.STRIPE_SECRET_KEY) {
      throw new AppError(
        'INTERNAL_ERROR',
        'Payment system not configured',
        503
      );
    }

    // Parse request body
    let body: CreateCheckoutRequest;
    try {
      body = await request.json() as CreateCheckoutRequest;
    } catch {
      throw Errors.invalidRequest('Invalid JSON body');
    }

    // Validate required fields
    if (!body.plan) {
      throw Errors.invalidRequest('Missing plan');
    }
    if (!body.success_url) {
      throw Errors.invalidRequest('Missing success_url');
    }
    if (!body.cancel_url) {
      throw Errors.invalidRequest('Missing cancel_url');
    }

    // The token email is authoritative; a body email may only restate it.
    if (body.email !== undefined && body.email !== null) {
      if (
        typeof body.email !== 'string' ||
        body.email.toLowerCase() !== identity.email
      ) {
        throw new AppError(
          'FORBIDDEN',
          'The requested email does not match the authenticated account',
          403
        );
      }
    }
    if (!isValidEmail(identity.email)) {
      throw Errors.unauthorized('Authenticated account has no valid email');
    }

    // Sovereign is sales-assisted only: its Stripe price ids are placeholders
    // that don't exist, so forwarding the request would fail with an opaque
    // Stripe error. Refuse it up front with an actionable message.
    if (body.plan === 'sovereign') {
      throw Errors.invalidRequest(
        'The sovereign plan is not available for self-serve checkout. ' +
          'Please contact sales to purchase sovereign.'
      );
    }

    // Lifetime plans are no longer sold (2026-11). Existing lifetime licenses
    // keep working via the webhook/license paths; only new checkouts stop.
    if (body.billing_period === 'lifetime') {
      throw Errors.invalidRequest(
        'Lifetime plans are no longer sold. Choose monthly or annual billing.'
      );
    }

    // Validate plan and resolve price ID based on billing period. An unknown
    // period is an explicit error, never a silent monthly fallback.
    const billingPeriod = body.billing_period || 'monthly';
    if (billingPeriod !== 'monthly' && billingPeriod !== 'annual') {
      throw Errors.invalidRequest(
        `Invalid billing_period "${String(billingPeriod)}"; use monthly or annual`
      );
    }

    const priceId: string | undefined =
      billingPeriod === 'annual'
        ? PLAN_TO_STRIPE_ANNUAL_PRICE[body.plan]
        : PLAN_TO_STRIPE_PRICE[body.plan];

    if (!priceId) {
      throw Errors.invalidRequest(
        `Invalid plan "${body.plan}" for ${billingPeriod} billing`
      );
    }

    // Validate URLs
    if (!isValidUrl(body.success_url) || !isValidUrl(body.cancel_url)) {
      throw Errors.invalidRequest('Invalid URL format');
    }
    const allowedOrigins = parseAllowedOrigins(env.CHECKOUT_ALLOWED_ORIGINS);
    if (
      !allowedOrigins ||
      !allowedOrigins.has(new URL(body.success_url).origin) ||
      !allowedOrigins.has(new URL(body.cancel_url).origin)
    ) {
      throw Errors.invalidRequest(
        'success_url and cancel_url must be on an allowed origin'
      );
    }

    // Existing buyer: reuse their Stripe customer, and refuse a second
    // concurrent subscription (plan changes go through the billing portal).
    const existing = await createDb(env.DB).get<{
      customer_id: string | null;
      has_live_subscription: number;
    }>(sql`
      SELECT u.customer_id,
        EXISTS (
          SELECT 1 FROM licenses l
          WHERE l.user_id = u.id
            AND l.stripe_subscription_id IS NOT NULL
            AND l.status IN ('active', 'past_due')
        ) AS has_live_subscription
      FROM user u
      WHERE u.email = ${identity.email}
    `);
    if (existing?.has_live_subscription) {
      throw Errors.subscriptionExists();
    }
    const customerId = existing?.customer_id || undefined;

    // The license row only exists once the webhook lands, so a checkout opened
    // before that is invisible above; ask Stripe for the customer's live ones.
    if (customerId) {
      const subscriptions = await stripeRequest(
        env,
        'subscriptions',
        // No status filter: Stripe then returns every non-canceled subscription.
        { customer: customerId, limit: 100 },
        { method: 'GET' }
      );
      const list = (subscriptions.data ?? []) as Array<{ status?: string }>;
      if (list.some((s) => LIVE_SUBSCRIPTION_STATUSES.has(s.status ?? ''))) {
        throw Errors.subscriptionExists();
      }
    }

    const checkoutBody: Record<string, string | number | boolean | undefined> = {
      'mode': 'subscription',
      'payment_method_types[0]': 'card',
      // customer and customer_email are mutually exclusive in Stripe.
      'customer': customerId,
      'customer_email': customerId ? undefined : identity.email,
      'client_reference_id': identity.userId,
      'line_items[0][price]': priceId,
      'line_items[0][quantity]': 1,
      'success_url': `${body.success_url}${body.success_url.includes('?') ? '&' : '?'}session_id={CHECKOUT_SESSION_ID}`,
      'cancel_url': body.cancel_url,
      'metadata[plan]': body.plan,
      'metadata[billing_period]': billingPeriod,
      'subscription_data[metadata][plan]': body.plan,
      'allow_promotion_codes': true,
    };

    // A double click inside the window gets the same session back from Stripe.
    const idempotencyKey = [
      'checkout',
      identity.userId,
      body.plan,
      billingPeriod,
      Math.floor(Date.now() / CHECKOUT_IDEMPOTENCY_WINDOW_MS),
    ].join(':');
    const session = await stripeRequest(env, 'checkout/sessions', checkoutBody, {
      idempotencyKey,
    });

    const response: CreateCheckoutResponse = {
      checkout_url: session.url as string,
      session_id: session.id as string,
    };

    return new Response(JSON.stringify(response), {
      status: 200,
      headers: {
        'Content-Type': 'application/json',
        ...rateLimitHeaders,
      },
    });
  } catch (error) {
    if (error instanceof AppError) {
      return new Response(JSON.stringify(error.toResponse()), {
        status: error.statusCode,
        headers: {
          'Content-Type': 'application/json',
          ...rateLimitHeaders,
        },
      });
    }
    throw error;
  }
}

/**
 * Create a Stripe Customer Portal Session
 * POST /v1/billing/portal
 *
 * Creates a portal session for subscription management.
 * Returns a URL to redirect the user to Stripe's hosted customer portal.
 *
 * AUTH: a license key alone is not enough. Requires a valid Clerk session
 * token whose email equals the license owner's email (403 otherwise), the
 * same binding GET /v1/checkout/session/{id}/license uses. return_url must be
 * on an exact origin in CHECKOUT_ALLOWED_ORIGINS (fail-closed).
 */
export async function handleCreateBillingPortal(
  request: Request,
  env: Env,
  clientIP: string
): Promise<Response> {
  const rateLimitHeaders = await rateLimit(env, 'activate', clientIP);

  try {
    // Auth first: fail closed when Clerk is not configured, then require a
    // valid session token.
    if (!isClerkConfigured(env)) {
      throw new AppError(
        'SERVER_CONFIG_ERROR',
        'Authentication is not configured for this endpoint',
        503
      );
    }
    const identity = await verifyClerkSession(request, env);
    if (!identity) {
      throw Errors.unauthorized(
        'A valid Clerk session token is required (Authorization: Bearer <token>)'
      );
    }

    // Validate Stripe is configured
    if (!env.STRIPE_SECRET_KEY) {
      throw new AppError(
        'INTERNAL_ERROR',
        'Payment system not configured',
        503
      );
    }

    // Parse request body
    let body: CreatePortalRequest;
    try {
      body = await request.json() as CreatePortalRequest;
    } catch {
      throw Errors.invalidRequest('Invalid JSON body');
    }

    // Validate required fields
    if (!body.license_key) {
      throw Errors.invalidRequest('Missing license_key');
    }
    if (!body.return_url) {
      throw Errors.invalidRequest('Missing return_url');
    }

    // Validate license key format
    validateLicenseKey(body.license_key);
    const licenseKey = normalizeLicenseKey(body.license_key);

    // Validate URL
    if (!isValidUrl(body.return_url)) {
      throw Errors.invalidRequest('Invalid URL format');
    }
    const allowedOrigins = parseAllowedOrigins(env.CHECKOUT_ALLOWED_ORIGINS);
    if (!allowedOrigins || !allowedOrigins.has(new URL(body.return_url).origin)) {
      throw Errors.invalidRequest('return_url must be on an allowed origin');
    }

    // Create Drizzle client
    const db = createDb(env.DB);

    // Find license and associated Stripe customer
    // NOTE: Uses 'user' table (singular) and 'customer_id' column (new schema)
    const result = await db.get<{
      stripe_subscription_id: string | null;
      customer_id: string | null;
      email: string | null;
    }>(sql`
      SELECT l.stripe_subscription_id, u.customer_id, u.email
      FROM licenses l
      JOIN user u ON l.user_id = u.id
      WHERE l.license_key = ${licenseKey}
    `);

    if (!result) {
      throw Errors.licenseNotFound();
    }

    // Ownership: the token email must be the license owner's email.
    if (!result.email || result.email.toLowerCase() !== identity.email) {
      throw new AppError(
        'FORBIDDEN',
        'This license does not belong to the authenticated account',
        403
      );
    }

    if (!result.customer_id) {
      throw new AppError(
        'INVALID_REQUEST',
        'No billing account associated with this license. This may be a free or manually created license.',
        400
      );
    }

    // Create Stripe Customer Portal Session
    const session = await stripeRequest(env, 'billing_portal/sessions', {
      'customer': result.customer_id,
      'return_url': body.return_url,
    });

    const response: CreatePortalResponse = {
      portal_url: session.url as string,
    };

    return new Response(JSON.stringify(response), {
      status: 200,
      headers: {
        'Content-Type': 'application/json',
        ...rateLimitHeaders,
      },
    });
  } catch (error) {
    if (error instanceof AppError) {
      return new Response(JSON.stringify(error.toResponse()), {
        status: error.statusCode,
        headers: {
          'Content-Type': 'application/json',
          ...rateLimitHeaders,
        },
      });
    }
    throw error;
  }
}

// ============================================================================
// Helpers
// ============================================================================

function isValidEmail(email: string): boolean {
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return emailRegex.test(email);
}

function isValidUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}
