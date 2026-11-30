/**
 * Tests for the REAL Stripe webhook handler (handleStripeWebhook).
 *
 * Every test in this file:
 *   - invokes the actual exported handler with a Request object,
 *   - signs payloads with the genuine Stripe HMAC-SHA256 scheme
 *     (no crypto stubbing — the production verifyStripeSignature runs as-is),
 *   - asserts against a real D1 database (Miniflare/workerd SQLite) with the
 *     production schema applied, so UNIQUE constraints and ON CONFLICT
 *     behavior are the real thing.
 *
 * The only stub is `fetch` for api.stripe.com in the subscription.created
 * self-heal path — unavoidable, since tests must not call Stripe.
 */

import {
  describe,
  it,
  expect,
  beforeAll,
  afterAll,
  beforeEach,
  afterEach,
  vi,
} from 'vitest';
import { handleStripeWebhook } from '../src/handlers/stripe-webhook';
import { LIFETIME_EXPIRY, PLAN_TO_STRIPE_PRICE } from '../src/lib/constants';
import type { Env } from '../src/types/env';
import { createDb, findOrCreateUser } from '../src/lib/db';
import { AppError } from '../src/lib/errors';
import {
  createRealD1,
  realEnv,
  signedWebhookRequest,
  stripeSignatureHeader,
  TEST_WEBHOOK_SECRET,
  type RealD1,
} from './real-d1';

// ============================================================================
// Harness
// ============================================================================

let d1: RealD1;
let env: Env;

beforeAll(async () => {
  d1 = await createRealD1();
  env = realEnv(d1.DB);
}, 30_000);

afterAll(async () => {
  await d1.dispose();
});

beforeEach(async () => {
  await d1.reset();
  // Keep test output clean — the handler logs operational messages.
  vi.spyOn(console, 'log').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

// ============================================================================
// Event fixtures — realistic payload subsets (note: real webhook events do
// NOT include expanded line_items; plan resolution relies on metadata).
// ============================================================================

let eventSeq = 0;
function eventId(): string {
  return `evt_test_${String(++eventSeq).padStart(6, '0')}`;
}

const CUSTOMER = 'cus_TestCustomer01';
const EMAIL = 'buyer@example.com';
const SUBSCRIPTION = 'sub_TestSub01';
// Derived from the live mapping so price-ID rotations never break these tests.
const PRO_MONTHLY_PRICE = PLAN_TO_STRIPE_PRICE.pro; // real mapping: pro
const TEAM_MONTHLY_PRICE = PLAN_TO_STRIPE_PRICE.team; // real mapping: team

const PERIOD_START = 1_750_000_000;
const PERIOD_END = 1_752_600_000;

function checkoutCompletedEvent(
  overrides: Record<string, unknown> = {},
  id = eventId()
) {
  return {
    id,
    type: 'checkout.session.completed',
    data: {
      object: {
        id: 'cs_test_Session01',
        customer: CUSTOMER,
        customer_email: EMAIL,
        subscription: SUBSCRIPTION,
        mode: 'subscription',
        metadata: { plan: 'pro', billing_period: 'monthly' },
        ...overrides,
      },
    },
  };
}

function subscriptionEvent(
  type:
    | 'customer.subscription.created'
    | 'customer.subscription.updated'
    | 'customer.subscription.deleted',
  overrides: Record<string, unknown> = {},
  id = eventId()
) {
  return {
    id,
    type,
    data: {
      object: {
        id: SUBSCRIPTION,
        customer: CUSTOMER,
        status: 'active',
        items: { data: [{ price: { id: PRO_MONTHLY_PRICE } }] },
        current_period_start: PERIOD_START,
        current_period_end: PERIOD_END,
        cancel_at_period_end: false,
        ...overrides,
      },
    },
  };
}

function invoiceEvent(
  type: 'invoice.paid' | 'invoice.payment_failed',
  overrides: Record<string, unknown> = {},
  id = eventId()
) {
  return {
    id,
    type,
    data: {
      object: {
        id: 'in_test_Invoice01',
        customer: CUSTOMER,
        subscription: SUBSCRIPTION,
        status: type === 'invoice.paid' ? 'paid' : 'open',
        lines: {
          data: [
            { period: { start: PERIOD_START + 100, end: PERIOD_END + 100 } },
          ],
        },
        ...overrides,
      },
    },
  };
}

async function deliver(event: Record<string, unknown>): Promise<Response> {
  return handleStripeWebhook(await signedWebhookRequest(event), env);
}

/** Seed a subscription license via the real event flow. */
async function seedSubscriptionLicense(): Promise<void> {
  expect((await deliver(checkoutCompletedEvent())).status).toBe(200);
  expect(
    (await deliver(subscriptionEvent('customer.subscription.created'))).status
  ).toBe(200);
}

async function rows<T = Record<string, unknown>>(sql: string): Promise<T[]> {
  const result = await env.DB.prepare(sql).all();
  return result.results as T[];
}

async function licenseRows() {
  return rows<{
    id: string;
    plan: string;
    plan_type: string;
    status: string;
    license_key: string;
    stripe_subscription_id: string | null;
    stripe_session_id: string | null;
    current_period_start: string | null;
    current_period_end: string | null;
    revoked_reason: string | null;
    last_paid_invoice_id: string | null;
    cancel_at_period_end: number | null;
  }>('SELECT * FROM licenses');
}

// ============================================================================
// Signature verification (real HMAC, real verifier)
// ============================================================================

describe('signature verification', () => {
  it('accepts a correctly signed payload', async () => {
    const res = await deliver(checkoutCompletedEvent());
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ received: true });
  });

  it('rejects a payload signed with the wrong secret', async () => {
    const req = await signedWebhookRequest(checkoutCompletedEvent(), {
      secret: 'whsec_attacker_forged_secret',
    });
    const res = await handleStripeWebhook(req, env);
    expect(res.status).toBe(401);
    // No side effects: no user, no processed event.
    expect(await rows('SELECT * FROM user')).toHaveLength(0);
    expect(await rows('SELECT * FROM processed_events')).toHaveLength(0);
  });

  it('rejects a payload tampered with after signing', async () => {
    const req = await signedWebhookRequest(checkoutCompletedEvent(), {
      tamper: (payload) => payload.replace(EMAIL, 'attacker@evil.example'),
    });
    const res = await handleStripeWebhook(req, env);
    expect(res.status).toBe(401);
    expect(await rows('SELECT * FROM user')).toHaveLength(0);
  });

  it('rejects a missing stripe-signature header', async () => {
    const req = new Request('https://api.test/v1/webhooks/stripe', {
      method: 'POST',
      body: JSON.stringify(checkoutCompletedEvent()),
    });
    const res = await handleStripeWebhook(req, env);
    expect(res.status).toBe(400);
  });

  it('rejects a stale timestamp outside the 5-minute tolerance', async () => {
    const req = await signedWebhookRequest(checkoutCompletedEvent(), {
      timestamp: Math.floor(Date.now() / 1000) - 600,
    });
    const res = await handleStripeWebhook(req, env);
    expect(res.status).toBe(401);
  });

  it('returns 503 when STRIPE_WEBHOOK_SECRET is not configured', async () => {
    const req = await signedWebhookRequest(checkoutCompletedEvent());
    const res = await handleStripeWebhook(
      req,
      realEnv(d1.DB, { STRIPE_WEBHOOK_SECRET: '' as unknown as string })
    );
    expect(res.status).toBe(503);
  });

  // During a Stripe signing-secret rotation, Stripe delivers multiple v1=
  // candidates in the same header; any single valid match must be accepted.
  describe('multiple v1= candidates (secret rotation)', () => {
    it('accepts when only the second v1= value matches', async () => {
      const event = checkoutCompletedEvent();
      const payload = JSON.stringify(event);
      const timestamp = Math.floor(Date.now() / 1000);
      const genuineHeader = await stripeSignatureHeader(
        payload,
        TEST_WEBHOOK_SECRET,
        timestamp
      );
      const genuineV1 = genuineHeader.split(',')[1]; // "v1=<hex>"
      const bogusV1 = `v1=${'0'.repeat(64)}`;
      const req = new Request('https://api.test/v1/webhooks/stripe', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'stripe-signature': `t=${timestamp},${bogusV1},${genuineV1}`,
        },
        body: payload,
      });
      const res = await handleStripeWebhook(req, env);
      expect(res.status).toBe(200);
    });

    it('rejects when no v1= value matches', async () => {
      const event = checkoutCompletedEvent();
      const payload = JSON.stringify(event);
      const timestamp = Math.floor(Date.now() / 1000);
      const bogusV1a = `v1=${'0'.repeat(64)}`;
      const bogusV1b = `v1=${'1'.repeat(64)}`;
      const req = new Request('https://api.test/v1/webhooks/stripe', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'stripe-signature': `t=${timestamp},${bogusV1a},${bogusV1b}`,
        },
        body: payload,
      });
      const res = await handleStripeWebhook(req, env);
      expect(res.status).toBe(401);
      expect(await rows('SELECT * FROM user')).toHaveLength(0);
    });
  });
});

// ============================================================================
// Idempotency & duplicate delivery
// ============================================================================

describe('idempotency', () => {
  it('processes the same event id only once on sequential redelivery', async () => {
    const event = checkoutCompletedEvent(
      {
        mode: 'payment',
        subscription: null,
        metadata: { plan: 'pro', billing_period: 'lifetime' },
      },
      'evt_dup_sequential'
    );

    const first = await deliver(event);
    expect(first.status).toBe(200);
    expect(await first.json()).toEqual({ received: true });

    const second = await deliver(event);
    expect(second.status).toBe(200);
    expect(await second.json()).toEqual({ received: true, duplicate: true });

    expect(await licenseRows()).toHaveLength(1);
    expect(await rows('SELECT * FROM processed_events')).toHaveLength(1);
  });

  it('issues exactly one license under CONCURRENT duplicate delivery of the same event', async () => {
    const event = checkoutCompletedEvent(
      {
        mode: 'payment',
        subscription: null,
        metadata: { plan: 'team', billing_period: 'lifetime' },
      },
      'evt_dup_concurrent'
    );

    // Simulate Stripe redelivering the same event 5 times concurrently.
    // The check-then-act on processed_events can race; the UNIQUE constraint
    // on licenses.stripe_session_id plus the race fallback must hold the line.
    const responses = await Promise.all(
      Array.from({ length: 5 }, () => deliver(event))
    );

    for (const res of responses) {
      expect(res.status).toBe(200);
    }
    expect(await licenseRows()).toHaveLength(1);
    expect(await rows('SELECT * FROM processed_events')).toHaveLength(1);
  });

  it('issues exactly one license when subscription.created is redelivered with different event ids', async () => {
    await deliver(checkoutCompletedEvent());

    // Stripe retries reuse the same event id, but defensive coding should
    // also hold when the same subscription arrives under two distinct events.
    const first = subscriptionEvent(
      'customer.subscription.created',
      {},
      'evt_sub_a'
    );
    const second = subscriptionEvent(
      'customer.subscription.created',
      {},
      'evt_sub_b'
    );

    expect((await deliver(first)).status).toBe(200);
    expect((await deliver(second)).status).toBe(200);

    expect(await licenseRows()).toHaveLength(1);
  });

  it('issues exactly one license under concurrent lifetime redelivery with different event ids', async () => {
    const eventA = checkoutCompletedEvent(
      {
        mode: 'payment',
        subscription: null,
        metadata: { plan: 'pro', billing_period: 'lifetime' },
      },
      'evt_life_a'
    );
    const eventB = checkoutCompletedEvent(
      {
        mode: 'payment',
        subscription: null,
        metadata: { plan: 'pro', billing_period: 'lifetime' },
      },
      'evt_life_b'
    );

    const [resA, resB] = await Promise.all([deliver(eventA), deliver(eventB)]);
    expect(resA.status).toBe(200);
    expect(resB.status).toBe(200);

    // Same checkout session → UNIQUE(stripe_session_id) race fallback → one license.
    expect(await licenseRows()).toHaveLength(1);
  });

  it('issues exactly one license under a 5-way concurrent lifetime burst with distinct event ids', async () => {
    // E2E validation Item 8: stress the migration-012 UNIQUE(stripe_session_id)
    // layer specifically. Distinct event ids bypass the processed_events
    // event-level dedup entirely — only the DB constraint (and the
    // getLicenseBySessionId pre-check) stands between the burst and
    // duplicate licenses.
    const burst = ['evt_burst_1', 'evt_burst_2', 'evt_burst_3', 'evt_burst_4', 'evt_burst_5'].map(
      (id) =>
        checkoutCompletedEvent(
          {
            mode: 'payment',
            subscription: null,
            metadata: { plan: 'pro', billing_period: 'lifetime' },
          },
          id
        )
    );

    const responses = await Promise.all(burst.map((e) => deliver(e)));
    for (const res of responses) {
      expect(res.status).toBe(200);
    }

    expect(await licenseRows()).toHaveLength(1);
    // All five distinct events must be acknowledged as processed.
    const processed = await rows<{ event_id: string }>(
      "SELECT event_id FROM processed_events WHERE event_id LIKE 'evt_burst_%'"
    );
    expect(processed).toHaveLength(5);
  });
});

// ============================================================================
// checkout.session.completed
// ============================================================================

describe('checkout.session.completed', () => {
  it('subscription mode: creates the user, defers license to subscription.created', async () => {
    const res = await deliver(checkoutCompletedEvent());
    expect(res.status).toBe(200);

    const users = await rows<{ email: string; customer_id: string }>(
      'SELECT * FROM user'
    );
    expect(users).toHaveLength(1);
    expect(users[0].email).toBe(EMAIL);
    expect(users[0].customer_id).toBe(CUSTOMER);

    expect(await licenseRows()).toHaveLength(0);
  });

  it('payment mode (lifetime): creates user + license immediately, plan from metadata', async () => {
    // Real webhook payloads do NOT include expanded line_items — the plan
    // must resolve from checkout metadata (set by handleCreateCheckout).
    const res = await deliver(
      checkoutCompletedEvent({
        mode: 'payment',
        subscription: null,
        metadata: { plan: 'team', billing_period: 'lifetime' },
      })
    );
    expect(res.status).toBe(200);

    const licenses = await licenseRows();
    expect(licenses).toHaveLength(1);
    expect(licenses[0].plan).toBe('team');
    expect(licenses[0].plan_type).toBe('lifetime');
    expect(licenses[0].status).toBe('active');
    expect(licenses[0].stripe_session_id).toBe('cs_test_Session01');
    expect(licenses[0].current_period_end).toBe(LIFETIME_EXPIRY);
    expect(licenses[0].license_key).toMatch(
      /^RM-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/
    );
  });

  it('keeps the first stored customer id and alerts ops when a later checkout presents a different one', async () => {
    const alertCalls: Array<{ url: string; body: string }> = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
        alertCalls.push({ url: String(url), body: String(init?.body ?? '') });
        return new Response('ok', { status: 200 });
      })
    );
    const alertingEnv = { ...env, OPS_ALERT_WEBHOOK: 'https://hooks.example.test/ops' } as typeof env;

    await handleStripeWebhook(await signedWebhookRequest(checkoutCompletedEvent()), alertingEnv);
    expect(alertCalls).toHaveLength(0);

    const res = await handleStripeWebhook(
      await signedWebhookRequest(
        checkoutCompletedEvent({ id: 'cs_test_Session02', customer: 'cus_SecondCustomer' })
      ),
      alertingEnv
    );
    expect(res.status).toBe(200);

    const users = await rows<{ customer_id: string }>('SELECT customer_id FROM user');
    expect(users).toHaveLength(1);
    expect(users[0].customer_id).toBe(CUSTOMER);

    const ops = alertCalls.filter((c) => c.url === 'https://hooks.example.test/ops');
    expect(ops).toHaveLength(1);
    expect(ops[0].body).toContain('CUSTOMER_MISMATCH');
    expect(ops[0].body).toContain('cus_SecondCustomer');
  });

  it('fills in a customer id for an existing user that has none, without alerting', async () => {
    await env.DB.prepare(
      `INSERT INTO user (id, email, name) VALUES ('u_pre', '${EMAIL}', '')`
    ).run();
    const fetchSpy = vi.fn(async () => new Response('ok'));
    vi.stubGlobal('fetch', fetchSpy);

    const res = await handleStripeWebhook(
      await signedWebhookRequest(checkoutCompletedEvent()),
      { ...env, OPS_ALERT_WEBHOOK: 'https://hooks.example.test/ops' } as typeof env
    );
    expect(res.status).toBe(200);
    const users = await rows<{ customer_id: string }>('SELECT customer_id FROM user');
    expect(users[0].customer_id).toBe(CUSTOMER);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('setup mode: acknowledged without side effects', async () => {
    const res = await deliver(checkoutCompletedEvent({ mode: 'setup' }));
    expect(res.status).toBe(200);
    expect(await licenseRows()).toHaveLength(0);
  });
});

// ============================================================================
// customer.subscription.created
// ============================================================================

describe('customer.subscription.created', () => {
  it('creates an active license with the plan mapped from the real price id', async () => {
    await seedSubscriptionLicense();

    const licenses = await licenseRows();
    expect(licenses).toHaveLength(1);
    expect(licenses[0].plan).toBe('pro');
    expect(licenses[0].status).toBe('active');
    expect(licenses[0].stripe_subscription_id).toBe(SUBSCRIPTION);
    expect(licenses[0].current_period_start).toBe(
      new Date(PERIOD_START * 1000).toISOString()
    );
    expect(licenses[0].current_period_end).toBe(
      new Date(PERIOD_END * 1000).toISOString()
    );
  });

  it('self-heals a missing user by fetching the customer from Stripe', async () => {
    // subscription.created arrives BEFORE checkout.session.completed —
    // the documented Stripe event-ordering race.
    const fetchSpy = vi.fn(async (input: RequestInfo | URL) => {
      expect(String(input)).toBe(
        `https://api.stripe.com/v1/customers/${CUSTOMER}`
      );
      return new Response(JSON.stringify({ id: CUSTOMER, email: EMAIL }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    });
    vi.stubGlobal('fetch', fetchSpy);

    const res = await deliver(
      subscriptionEvent('customer.subscription.created')
    );
    expect(res.status).toBe(200);
    expect(fetchSpy).toHaveBeenCalledTimes(1);

    const users = await rows<{ email: string }>('SELECT * FROM user');
    expect(users).toHaveLength(1);
    expect(users[0].email).toBe(EMAIL);
    expect(await licenseRows()).toHaveLength(1);
  });

  it('returns 500 (Stripe retry) and does NOT mark the event processed when the customer fetch fails', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('{}', { status: 500 }))
    );

    const event = subscriptionEvent(
      'customer.subscription.created',
      {},
      'evt_retry_me'
    );
    const res = await deliver(event);
    expect(res.status).toBe(500);

    // Crucial for retry semantics: the event must remain unprocessed so the
    // idempotency check does not swallow Stripe's retry.
    expect(await rows('SELECT * FROM processed_events')).toHaveLength(0);
    expect(await licenseRows()).toHaveLength(0);
  });

  it('tolerates missing period fields on newly created subscriptions', async () => {
    await deliver(checkoutCompletedEvent());
    const res = await deliver(
      subscriptionEvent('customer.subscription.created', {
        current_period_start: undefined,
        current_period_end: undefined,
      })
    );
    expect(res.status).toBe(200);

    const licenses = await licenseRows();
    expect(licenses).toHaveLength(1);
    expect(licenses[0].current_period_start).not.toBeNull(); // backfilled with now
  });

  it('does NOT issue a license for an unresolvable (unknown) price ID — acks 200 + flags for manual review', async () => {
    await deliver(checkoutCompletedEvent());
    const errors = captureErrors();

    const res = await deliver(
      subscriptionEvent('customer.subscription.created', {
        items: { data: [{ price: { id: 'price_totally_unknown' } }] },
      })
    );

    // Ack so Stripe stops retrying (a config drift, not a transient error),
    // but the subscription must NOT be silently downgraded to community.
    expect(res.status).toBe(200);
    expect(await licenseRows()).toHaveLength(0);
    expect(errors.some((m) => m.includes('MANUAL_REVIEW'))).toBe(true);
    expect(
      errors.some(
        (m) => m.includes(SUBSCRIPTION) && m.includes('price_totally_unknown')
      )
    ).toBe(true);
  });

  it('fires the ops-alert webhook on a subscription-created MANUAL_REVIEW, still acking 200', async () => {
    const errors = captureErrors();
    const alertCalls: Array<{ url: string; body: string }> = [];
    const fetchSpy = vi.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
      alertCalls.push({ url: String(url), body: String(init?.body ?? '') });
      return new Response('ok', { status: 200 });
    });
    vi.stubGlobal('fetch', fetchSpy);
    const alertingEnv = {
      ...env,
      OPS_ALERT_WEBHOOK: 'https://hooks.example.test/ops',
    } as typeof env;

    try {
      await handleStripeWebhook(await signedWebhookRequest(checkoutCompletedEvent()), alertingEnv);
      const res = await handleStripeWebhook(
        await signedWebhookRequest(
          subscriptionEvent('customer.subscription.created', {
            items: { data: [{ price: { id: 'price_totally_unknown' } }] },
          })
        ),
        alertingEnv
      );

      expect(res.status).toBe(200);
      expect(await licenseRows()).toHaveLength(0);
      expect(errors.some((m) => m.includes('MANUAL_REVIEW'))).toBe(true);

      const ops = alertCalls.filter((c) => c.url === 'https://hooks.example.test/ops');
      expect(ops).toHaveLength(1);
      expect(ops[0].body).toContain('MANUAL_REVIEW');
      expect(ops[0].body).toContain(SUBSCRIPTION);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

// ============================================================================
// customer.subscription.updated
// ============================================================================

describe('customer.subscription.updated', () => {
  // Default: the Stripe re-fetch is unavailable, so the handler applies the
  // event payload (fallback path). Tests below override this stub.
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 503 })));
  });

  /** Stub GET /v1/subscriptions/{id} to return `current`. */
  function stripeCurrentSubscription(current: Record<string, unknown>) {
    const spy = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      expect(String(input)).toBe(`https://api.stripe.com/v1/subscriptions/${SUBSCRIPTION}`);
      expect(init?.signal).toBeInstanceOf(AbortSignal);
      return new Response(JSON.stringify(current), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    });
    vi.stubGlobal('fetch', spy);
    return spy;
  }

  it('out-of-order: a stale update payload is ignored in favour of the current Stripe state', async () => {
    await seedSubscriptionLicense(); // pro
    // Current state at Stripe: upgraded to team, active.
    const current = subscriptionEvent('customer.subscription.updated', {
      items: { data: [{ price: { id: TEAM_MONTHLY_PRICE } }] },
      status: 'active',
    }).data.object;
    const spy = stripeCurrentSubscription(current);

    // A late, older event still says pro + past_due.
    const res = await deliver(
      subscriptionEvent('customer.subscription.updated', {
        items: { data: [{ price: { id: PRO_MONTHLY_PRICE } }] },
        status: 'past_due',
      })
    );
    expect(res.status).toBe(200);
    expect(spy).toHaveBeenCalledTimes(1);
    const [license] = await licenseRows();
    expect(license.plan).toBe('team');
    expect(license.status).toBe('active');
  });

  it('stores cancel_at_period_end and clears it when the cancellation is undone', async () => {
    await seedSubscriptionLicense();
    expect((await licenseRows())[0].cancel_at_period_end).toBe(0);

    await deliver(subscriptionEvent('customer.subscription.updated', { cancel_at_period_end: true }));
    expect((await licenseRows())[0].cancel_at_period_end).toBe(1);

    await deliver(subscriptionEvent('customer.subscription.updated', { cancel_at_period_end: false }));
    const [license] = await licenseRows();
    expect(license.cancel_at_period_end).toBe(0);
    expect(license.status).toBe('active');
  });

  it('falls back to the event payload (and logs) when the Stripe re-fetch throws', async () => {
    await seedSubscriptionLicense();
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new DOMException('The operation was aborted due to timeout', 'TimeoutError');
      })
    );
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});

    const res = await deliver(
      subscriptionEvent('customer.subscription.updated', {
        items: { data: [{ price: { id: TEAM_MONTHLY_PRICE } }] },
      })
    );
    expect(res.status).toBe(200);
    expect((await licenseRows())[0].plan).toBe('team');
    expect(warn.mock.calls.some((c) => String(c[0]).includes('re-fetch'))).toBe(true);
  });

  it('upgrade pro→team updates the plan and keeps devices active', async () => {
    await seedSubscriptionLicense();
    const [{ id: licenseId }] = await licenseRows();
    await env.DB.prepare(
      `INSERT INTO license_machines (id, license_id, machine_id, is_active, first_seen_at, last_seen_at)
       VALUES ('m1', ?, 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa', 1, datetime('now'), datetime('now'))`
    )
      .bind(licenseId)
      .run();

    const res = await deliver(
      subscriptionEvent('customer.subscription.updated', {
        items: { data: [{ price: { id: TEAM_MONTHLY_PRICE } }] },
      })
    );
    expect(res.status).toBe(200);

    const licenses = await licenseRows();
    expect(licenses[0].plan).toBe('team');
    const machines = await rows<{ is_active: number }>(
      'SELECT is_active FROM license_machines'
    );
    expect(machines[0].is_active).toBe(1);
  });

  it('downgrade team→pro keeps the most recently seen devices up to the new limit', async () => {
    await deliver(checkoutCompletedEvent());
    await deliver(
      subscriptionEvent('customer.subscription.created', {
        items: { data: [{ price: { id: TEAM_MONTHLY_PRICE } }] },
      })
    );
    const [{ id: licenseId }] = await licenseRows();
    // Pro allows 2 devices: m1 (seen longest ago) must go, m2/m3 stay.
    for (const [id, daysAgo] of [['m1', 3], ['m2', 1], ['m3', 2]] as const) {
      await env.DB.prepare(
        `INSERT INTO license_machines (id, license_id, machine_id, is_active, first_seen_at, last_seen_at)
         VALUES (?, ?, ?, 1, datetime('now'), datetime('now', ?))`
      )
        .bind(id, licenseId, id.padEnd(32, 'b'), `-${daysAgo} days`)
        .run();
    }

    const res = await deliver(
      subscriptionEvent('customer.subscription.updated', {
        items: { data: [{ price: { id: PRO_MONTHLY_PRICE } }] },
      })
    );
    expect(res.status).toBe(200);

    const licenses = await licenseRows();
    expect(licenses[0].plan).toBe('pro');
    const machines = await rows<{ id: string; is_active: number }>(
      'SELECT id, is_active FROM license_machines ORDER BY id'
    );
    expect(machines).toEqual([
      { id: 'm1', is_active: 0 },
      { id: 'm2', is_active: 1 },
      { id: 'm3', is_active: 1 },
    ]);
  });

  it('maps Stripe status unpaid to expired (not entitled)', async () => {
    await seedSubscriptionLicense();
    await deliver(subscriptionEvent('customer.subscription.updated', { status: 'unpaid' }));
    expect((await licenseRows())[0].status).toBe('expired');
  });

  it('maps Stripe status past_due onto the license', async () => {
    await seedSubscriptionLicense();

    const res = await deliver(
      subscriptionEvent('customer.subscription.updated', {
        status: 'past_due',
      })
    );
    expect(res.status).toBe(200);

    const licenses = await licenseRows();
    expect(licenses[0].status).toBe('past_due');
  });

  it('stamps past_due_since on entering past_due, keeps it on repeats, clears it on recovery', async () => {
    await seedSubscriptionLicense();
    const since = async () =>
      (await rows<{ past_due_since: string | null }>('SELECT past_due_since FROM licenses'))[0].past_due_since;

    await deliver(subscriptionEvent('customer.subscription.updated', { status: 'past_due' }));
    const first = await since();
    expect(first).not.toBeNull();

    await env.DB.prepare(`UPDATE licenses SET past_due_since = '2026-01-01T00:00:00.000Z'`).run();
    await deliver(subscriptionEvent('customer.subscription.updated', { status: 'past_due' }));
    expect(await since()).toBe('2026-01-01T00:00:00.000Z');

    await deliver(subscriptionEvent('customer.subscription.updated', { status: 'active' }));
    expect(await since()).toBeNull();
  });

  it('P1-5 regression: survives an update event with missing period fields and still applies the plan change', async () => {
    await seedSubscriptionLicense();

    // Newer Stripe API versions can omit current_period_start/end on the
    // subscription object. The handler must not 500 (RangeError) — a 500
    // here blocks the tier change until Stripe gives up retrying.
    const res = await deliver(
      subscriptionEvent('customer.subscription.updated', {
        items: { data: [{ price: { id: TEAM_MONTHLY_PRICE } }] },
        current_period_start: undefined,
        current_period_end: undefined,
      })
    );
    expect(res.status).toBe(200);

    const licenses = await licenseRows();
    expect(licenses[0].plan).toBe('team');
    // Existing period values must be preserved, not corrupted.
    expect(licenses[0].current_period_start).toBe(
      new Date(PERIOD_START * 1000).toISOString()
    );
    expect(licenses[0].current_period_end).toBe(
      new Date(PERIOD_END * 1000).toISOString()
    );
  });

  it('acknowledges an update for an unknown subscription without crashing', async () => {
    const res = await deliver(
      subscriptionEvent('customer.subscription.updated', {
        id: 'sub_never_seen',
      })
    );
    expect(res.status).toBe(200);
    expect(await licenseRows()).toHaveLength(0);
  });

  it('does NOT change the plan for an unresolvable (unknown) price ID — leaves the existing plan intact, flags for manual review', async () => {
    await seedSubscriptionLicense(); // seeds a 'pro' license
    const errors = captureErrors();

    const res = await deliver(
      subscriptionEvent('customer.subscription.updated', {
        items: { data: [{ price: { id: 'price_totally_unknown' } }] },
      })
    );

    // Ack (config drift, not transient), but do NOT silently downgrade —
    // the license must keep its last-known-good plan untouched.
    expect(res.status).toBe(200);
    const licenses = await licenseRows();
    expect(licenses).toHaveLength(1);
    expect(licenses[0].plan).toBe('pro');
    expect(errors.some((m) => m.includes('MANUAL_REVIEW'))).toBe(true);
    expect(
      errors.some(
        (m) => m.includes(SUBSCRIPTION) && m.includes('price_totally_unknown')
      )
    ).toBe(true);
  });
});

// ============================================================================
// customer.subscription.deleted
// ============================================================================

describe('customer.subscription.deleted', () => {
  it('marks the license canceled', async () => {
    await seedSubscriptionLicense();

    const res = await deliver(
      subscriptionEvent('customer.subscription.deleted')
    );
    expect(res.status).toBe(200);

    const licenses = await licenseRows();
    expect(licenses[0].status).toBe('canceled');
  });

  it('immediate cancellation (ended_at before period end) ends access at ended_at', async () => {
    await seedSubscriptionLicense();
    const endedAt = PERIOD_END - 10 * 86400;

    const res = await deliver(
      subscriptionEvent('customer.subscription.deleted', {
        status: 'canceled',
        ended_at: endedAt,
        canceled_at: endedAt,
      })
    );

    expect(res.status).toBe(200);
    const [license] = await licenseRows();
    expect(license.status).toBe('canceled');
    expect(license.current_period_end).toBe(new Date(endedAt * 1000).toISOString());
  });

  it('immediate cancellation without ended_at falls back to canceled_at', async () => {
    await seedSubscriptionLicense();
    const canceledAt = PERIOD_END - 5 * 86400;
    await deliver(
      subscriptionEvent('customer.subscription.deleted', {
        status: 'canceled',
        cancel_at_period_end: false,
        canceled_at: canceledAt,
      })
    );
    expect((await licenseRows())[0].current_period_end).toBe(
      new Date(canceledAt * 1000).toISOString()
    );
  });

  it('cancel at period end keeps the stored period end (access until then)', async () => {
    await seedSubscriptionLicense();
    const before = (await licenseRows())[0].current_period_end;

    await deliver(
      subscriptionEvent('customer.subscription.deleted', {
        status: 'canceled',
        cancel_at_period_end: true,
        canceled_at: PERIOD_END - 20 * 86400, // when the user clicked cancel
        ended_at: PERIOD_END,
      })
    );

    const [license] = await licenseRows();
    expect(license.status).toBe('canceled');
    expect(license.current_period_end).toBe(before);
    expect(before).toBe(new Date(PERIOD_END * 1000).toISOString());
  });
});

// ============================================================================
// invoice.paid / invoice.payment_failed
// ============================================================================

describe('invoice.paid', () => {
  it('backfills the billing period and reactivates the license', async () => {
    await seedSubscriptionLicense();
    await deliver(
      subscriptionEvent('customer.subscription.updated', {
        status: 'past_due',
      })
    );

    const res = await deliver(invoiceEvent('invoice.paid'));
    expect(res.status).toBe(200);

    const licenses = await licenseRows();
    expect(licenses[0].status).toBe('active');
    expect(licenses[0].current_period_start).toBe(
      new Date((PERIOD_START + 100) * 1000).toISOString()
    );
    expect(licenses[0].current_period_end).toBe(
      new Date((PERIOD_END + 100) * 1000).toISOString()
    );
  });

  it('ignores non-subscription invoices', async () => {
    const res = await deliver(
      invoiceEvent('invoice.paid', { subscription: null })
    );
    expect(res.status).toBe(200);
    expect(await licenseRows()).toHaveLength(0);
  });

  // API version 2025-03-31+ (basil/clover) removed top-level
  // invoice.subscription — the id now lives at
  // parent.subscription_details.subscription. Verified against a live
  // clover event (evt_1TpLd7AKLIiL9hdw2NceIJUH, 2026-07-04).
  it('clover shape: resolves the subscription from parent.subscription_details and backfills the period', async () => {
    await seedSubscriptionLicense();
    await deliver(
      subscriptionEvent('customer.subscription.updated', {
        status: 'past_due',
      })
    );

    const res = await deliver(
      invoiceEvent('invoice.paid', {
        subscription: null,
        parent: {
          type: 'subscription_details',
          quote_details: null,
          subscription_details: { metadata: {}, subscription: SUBSCRIPTION },
        },
      })
    );
    expect(res.status).toBe(200);

    const licenses = await licenseRows();
    expect(licenses[0].status).toBe('active');
    expect(licenses[0].current_period_start).toBe(
      new Date((PERIOD_START + 100) * 1000).toISOString()
    );
    expect(licenses[0].current_period_end).toBe(
      new Date((PERIOD_END + 100) * 1000).toISOString()
    );
  });

  it('clover shape: still ignores invoices with no subscription in either location', async () => {
    await seedSubscriptionLicense();
    const before = await licenseRows();

    const res = await deliver(
      invoiceEvent('invoice.paid', {
        subscription: null,
        parent: { type: 'quote_details', subscription_details: null },
      })
    );
    expect(res.status).toBe(200);
    expect(await licenseRows()).toEqual(before);
  });
});

// ============================================================================
// Event ordering: invoice.paid before customer.subscription.created
// (followups §5 — reproduced twice on live 2026-07-04: invoice.paid processed
// at 11:59:40.126Z, before the license was created at .551Z)
// ============================================================================

/**
 * Clover-shaped (API ≥2025-03-31) subscription event: NO top-level
 * current_period_start/end — the billing period lives on items.data[0].
 * Mirrors the real sandbox/live payloads (verified against
 * live subscription, 2026-07-05).
 */
function cloverSubscriptionEvent(
  type:
    | 'customer.subscription.created'
    | 'customer.subscription.updated' = 'customer.subscription.created',
  overrides: Record<string, unknown> = {},
  id = eventId()
) {
  return subscriptionEvent(
    type,
    {
      // JSON.stringify drops undefined keys — the signed payload genuinely
      // lacks the top-level period fields, like real clover events.
      current_period_start: undefined,
      current_period_end: undefined,
      items: {
        data: [
          {
            price: { id: PRO_MONTHLY_PRICE },
            current_period_start: PERIOD_START,
            current_period_end: PERIOD_END,
          },
        ],
      },
      ...overrides,
    },
    id
  );
}

/** Clover-shaped invoice.paid: subscription id under parent.subscription_details. */
function cloverInvoicePaidEvent(id = eventId()) {
  return invoiceEvent(
    'invoice.paid',
    {
      subscription: null,
      parent: {
        type: 'subscription_details',
        quote_details: null,
        subscription_details: { metadata: {}, subscription: SUBSCRIPTION },
      },
    },
    id
  );
}

describe('event ordering: invoice.paid before customer.subscription.created (§5)', () => {
  it('clover subscription.created reads the billing period from items — no dependence on invoice.paid', async () => {
    await deliver(checkoutCompletedEvent());
    const res = await deliver(cloverSubscriptionEvent());
    expect(res.status).toBe(200);

    const [license] = await licenseRows();
    expect(license.current_period_start).toBe(
      new Date(PERIOD_START * 1000).toISOString()
    );
    expect(license.current_period_end).toBe(
      new Date(PERIOD_END * 1000).toISOString()
    );
  });

  it('raced sequence: even if invoice.paid is never redelivered, the license still ends with the real billing period', async () => {
    // The exact live failure mode: invoice.paid lands first, license absent.
    await deliver(cloverInvoicePaidEvent());
    await deliver(checkoutCompletedEvent());
    await deliver(cloverSubscriptionEvent());

    const [license] = await licenseRows();
    // Pre-fix: current_period_end stayed null (nowISO/undefined fallback) and
    // the consumed invoice.paid could never backfill it.
    expect(license.current_period_end).toBe(
      new Date(PERIOD_END * 1000).toISOString()
    );
  });

  it('invoice.paid with no license: 500, NOT marked processed, succeeds on redelivery after the license exists', async () => {
    const invoiceId = eventId();
    const first = await deliver(cloverInvoicePaidEvent(invoiceId));
    expect(first.status).toBe(500);

    const processedAfterFirst = await rows<{ event_id: string }>(
      'SELECT event_id FROM processed_events'
    );
    expect(processedAfterFirst.map((r) => r.event_id)).not.toContain(invoiceId);

    await seedSubscriptionLicense();

    // Stripe redelivers the SAME event id — must now be processed for real.
    const second = await deliver(cloverInvoicePaidEvent(invoiceId));
    expect(second.status).toBe(200);

    const [license] = await licenseRows();
    expect(license.current_period_start).toBe(
      new Date((PERIOD_START + 100) * 1000).toISOString()
    );
    expect(license.current_period_end).toBe(
      new Date((PERIOD_END + 100) * 1000).toISOString()
    );

    // Idempotency intact: a further redelivery is a duplicate no-op.
    const third = await deliver(cloverInvoicePaidEvent(invoiceId));
    expect(third.status).toBe(200);
    expect(await third.json()).toMatchObject({ duplicate: true });
  });

  it('non-subscription invoices are still acknowledged with 200 (no retry storm)', async () => {
    const res = await deliver(
      invoiceEvent('invoice.paid', { subscription: null })
    );
    expect(res.status).toBe(200);
  });

  it('clover subscription.updated also sources the period from items', async () => {
    await seedSubscriptionLicense();

    // Distinct values from the seeded top-level periods, so this fails if the
    // handler ignores items (instead of passing on stale seeded values).
    const renewalStart = PERIOD_START + 5_000;
    const renewalEnd = PERIOD_END + 5_000;
    const res = await deliver(
      cloverSubscriptionEvent('customer.subscription.updated', {
        items: {
          data: [
            {
              price: { id: PRO_MONTHLY_PRICE },
              current_period_start: renewalStart,
              current_period_end: renewalEnd,
            },
          ],
        },
      })
    );
    expect(res.status).toBe(200);

    const [license] = await licenseRows();
    expect(license.current_period_start).toBe(
      new Date(renewalStart * 1000).toISOString()
    );
    expect(license.current_period_end).toBe(
      new Date(renewalEnd * 1000).toISOString()
    );
  });
});

describe('invoice.payment_failed', () => {
  it('marks the license past_due', async () => {
    await seedSubscriptionLicense();

    const res = await deliver(invoiceEvent('invoice.payment_failed'));
    expect(res.status).toBe(200);

    const licenses = await licenseRows();
    expect(licenses[0].status).toBe('past_due');
  });

  it('clover shape: resolves the subscription from parent.subscription_details and marks past_due', async () => {
    await seedSubscriptionLicense();

    const res = await deliver(
      invoiceEvent('invoice.payment_failed', {
        subscription: null,
        parent: {
          type: 'subscription_details',
          quote_details: null,
          subscription_details: { metadata: {}, subscription: SUBSCRIPTION },
        },
      })
    );
    expect(res.status).toBe(200);

    const licenses = await licenseRows();
    expect(licenses[0].status).toBe('past_due');
  });

  it('ignores a late failure for an invoice older than the last paid period', async () => {
    await seedSubscriptionLicense();
    const NEXT_END = PERIOD_END + 2_600_000;
    // Renewal paid first...
    await deliver(
      invoiceEvent('invoice.paid', {
        id: 'in_test_Invoice02',
        lines: { data: [{ period: { start: PERIOD_END, end: NEXT_END } }] },
      })
    );
    // ...then a delayed failure for the previous period's invoice arrives.
    const res = await deliver(
      invoiceEvent('invoice.payment_failed', {
        lines: { data: [{ period: { start: PERIOD_START, end: PERIOD_END } }] },
      })
    );

    expect(res.status).toBe(200);
    const [license] = await licenseRows();
    expect(license.status).toBe('active');
    expect(license.current_period_end).toBe(new Date(NEXT_END * 1000).toISOString());
  });

  it('ignores a failure delivered after invoice.paid for the same invoice', async () => {
    await seedSubscriptionLicense();
    // Same invoice and period: the older-period check alone cannot catch it.
    expect((await deliver(invoiceEvent('invoice.paid'))).status).toBe(200);

    const res = await deliver(invoiceEvent('invoice.payment_failed'));

    expect(res.status).toBe(200);
    const [license] = await licenseRows();
    expect(license.status).toBe('active');
    expect(license.last_paid_invoice_id).toBe('in_test_Invoice01');
  });
});

// ============================================================================
// charge.refunded
// ============================================================================

describe('charge.refunded', () => {
  const ALERT_URL = 'https://hooks.example.test/ops';
  const alertingEnv = () =>
    ({ ...env, OPS_ALERT_WEBHOOK: ALERT_URL }) as typeof env;

  const chargeEvent = (overrides: Record<string, unknown> = {}) => ({
    id: eventId(),
    type: 'charge.refunded',
    data: {
      object: {
        id: 'ch_test_Charge01',
        customer: CUSTOMER,
        payment_intent: 'pi_test_PI01',
        // Real charge.refunded events always carry these (full refund here).
        amount: 4900,
        amount_refunded: 4900,
        refunded: true,
        currency: 'usd',
        ...overrides,
      },
    },
  });

  const seedLifetime = (sessionId = 'cs_test_Session01', plan = 'pro') =>
    deliver(
      checkoutCompletedEvent({
        id: sessionId,
        mode: 'payment',
        subscription: null,
        metadata: { plan, billing_period: 'lifetime' },
      })
    );

  // Stripe stub: which checkout session / invoice subscription the charge's
  // payment_intent resolves to. Ops alerts are captured.
  let stripeSession: string | null;
  let stripeInvoiceSubscription: string | null;
  let alertBodies: string[];

  beforeEach(() => {
    stripeSession = null;
    stripeInvoiceSubscription = null;
    alertBodies = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
        const u = String(url);
        if (u === ALERT_URL) {
          alertBodies.push(String(init?.body ?? ''));
          return new Response('ok', { status: 200 });
        }
        if (u.startsWith('https://api.stripe.com/v1/checkout/sessions?')) {
          return new Response(
            JSON.stringify({ data: stripeSession ? [{ id: stripeSession }] : [] }),
            { status: 200 }
          );
        }
        if (u.startsWith('https://api.stripe.com/v1/invoice_payments?')) {
          const params = new URL(u).searchParams;
          expect(params.get('payment[payment_intent]')).toBe('pi_test_PI01');
          expect(params.get('expand[]')).toBe('data.invoice');
          return new Response(
            JSON.stringify({
              data: stripeInvoiceSubscription
                ? [{
                    invoice: {
                      id: 'in_test_Invoice01',
                      parent: { subscription_details: { subscription: stripeInvoiceSubscription } },
                    },
                  }]
                : [],
            }),
            { status: 200 }
          );
        }
        throw new Error(`unexpected fetch ${u}`);
      })
    );
  });

  it('revokes an active lifetime license and records the reason', async () => {
    await seedLifetime();
    stripeSession = 'cs_test_Session01';

    const res = await deliver(chargeEvent());
    expect(res.status).toBe(200);

    const licenses = await licenseRows();
    expect(licenses[0].status).toBe('revoked');
    expect(licenses[0].revoked_reason).toContain('ch_test_Charge01');
  });

  // Real lifetime purchases have NO customer on the charge (checkout payment
  // mode defaults to customer_creation=if_required). The charge must be
  // mapped to its checkout session via payment_intent instead. Verified live
  // on dev 2026-07-04: refund re_3TpKfg… no-op'd with
  // "[Stripe] No customer on refunded charge".
  it('customer=null: resolves the license via payment_intent → checkout session and revokes it', async () => {
    await seedLifetime();

    const fetchSpy = vi.fn(async (input: RequestInfo | URL) => {
      expect(String(input)).toBe(
        'https://api.stripe.com/v1/checkout/sessions?payment_intent=pi_test_PI01&limit=1'
      );
      return new Response(
        JSON.stringify({ data: [{ id: 'cs_test_Session01' }] }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    });
    vi.stubGlobal('fetch', fetchSpy);

    const res = await deliver(chargeEvent({ customer: null }));
    expect(res.status).toBe(200);

    const licenses = await licenseRows();
    expect(licenses[0].status).toBe('revoked');
    expect(licenses[0].revoked_reason).toContain('ch_test_Charge01');
  });

  it('with several lifetime licenses, payment_intent resolution revokes exactly the purchased one', async () => {
    // Two lifetime purchases on the same account, different sessions.
    await seedLifetime('cs_test_Session01', 'pro');
    await seedLifetime('cs_test_Session02', 'team');
    stripeSession = 'cs_test_Session01';

    // The refund is for the FIRST purchase, not the most recent one.
    const res = await deliver(chargeEvent());
    expect(res.status).toBe(200);

    const bySession = Object.fromEntries(
      (await licenseRows()).map((l) => [l.stripe_session_id, l])
    );
    expect(bySession['cs_test_Session01'].status).toBe('revoked');
    expect(bySession['cs_test_Session02'].status).toBe('active');
  });

  it('leaves subscription licenses untouched (refund handled via subscription.deleted)', async () => {
    await seedSubscriptionLicense();
    stripeInvoiceSubscription = SUBSCRIPTION;

    const res = await deliver(chargeEvent());
    expect(res.status).toBe(200);

    const licenses = await licenseRows();
    expect(licenses[0].status).toBe('active');
  });

  it('refund of a subscription charge never revokes the same customer\'s lifetime license', async () => {
    // Arrange: one lifetime purchase plus a subscription on the same customer.
    // The refunded charge is a subscription invoice (no checkout session matches).
    await seedLifetime();
    await seedSubscriptionLicense();
    stripeInvoiceSubscription = SUBSCRIPTION;

    // Act
    const res = await handleStripeWebhook(
      await signedWebhookRequest(chargeEvent()),
      alertingEnv()
    );

    // Assert
    expect(res.status).toBe(200);
    expect((await licenseRows()).map((l) => l.status)).toEqual(['active', 'active']);
    expect(alertBodies).toHaveLength(1);
    expect(alertBodies[0]).toContain('SUBSCRIPTION_REFUND');
    expect(alertBodies[0]).toContain(SUBSCRIPTION);
  });

  it('unresolvable refund changes nothing and alerts ops', async () => {
    // Arrange: the customer owns a lifetime license, but the refunded charge
    // resolves to neither a checkout session nor a subscription invoice.
    await seedLifetime();
    const before = await licenseRows();

    // Act
    const res = await handleStripeWebhook(
      await signedWebhookRequest(chargeEvent()),
      alertingEnv()
    );

    // Assert
    expect(res.status).toBe(200);
    expect(await licenseRows()).toEqual(before);
    expect(alertBodies).toHaveLength(1);
    expect(alertBodies[0]).toContain('REFUND_UNRESOLVED');
    expect(alertBodies[0]).toContain('ch_test_Charge01');
  });

  it('a charge without payment_intent changes nothing and alerts ops', async () => {
    await seedLifetime();

    const res = await handleStripeWebhook(
      await signedWebhookRequest(chargeEvent({ payment_intent: undefined })),
      alertingEnv()
    );

    expect(res.status).toBe(200);
    expect((await licenseRows())[0].status).toBe('active');
    expect(alertBodies).toHaveLength(1);
    expect(alertBodies[0]).toContain('REFUND_UNRESOLVED');
  });

  describe('subscription refund ops alert', () => {
    it('sends exactly one ops alert and leaves the license untouched', async () => {
      // Arrange
      await seedSubscriptionLicense();
      stripeInvoiceSubscription = SUBSCRIPTION;
      const before = await licenseRows();

      // Act
      const res = await handleStripeWebhook(
        await signedWebhookRequest(
          chargeEvent({ amount: 2900, amount_refunded: 2900, currency: 'usd' })
        ),
        alertingEnv()
      );

      // Assert
      expect(res.status).toBe(200);
      expect(alertBodies).toHaveLength(1);
      const body = alertBodies[0];
      expect(body).toContain('ch_test_Charge01');
      expect(body).toContain(CUSTOMER);
      expect(body).toContain(SUBSCRIPTION);
      expect(body).toContain('FULL');
      expect(body).toContain('2900');
      expect(body).toContain('plan=pro');
      expect(body).toContain('status=active');
      expect(body).not.toContain(before[0].license_key);
      expect(await licenseRows()).toEqual(before);
    });

    it('labels a partial refund as PARTIAL', async () => {
      // Arrange
      await seedSubscriptionLicense();
      stripeInvoiceSubscription = SUBSCRIPTION;

      // Act
      await handleStripeWebhook(
        await signedWebhookRequest(
          chargeEvent({ amount: 2900, amount_refunded: 1000, currency: 'usd' })
        ),
        alertingEnv()
      );

      // Assert
      expect(alertBodies).toHaveLength(1);
      expect(alertBodies[0]).toContain('PARTIAL');
    });

    it('does not alert for a lifetime refund and still revokes it', async () => {
      // Arrange
      await seedLifetime();
      stripeSession = 'cs_test_Session01';

      // Act
      const res = await handleStripeWebhook(
        await signedWebhookRequest(chargeEvent()),
        alertingEnv()
      );

      // Assert
      expect(res.status).toBe(200);
      expect(alertBodies).toHaveLength(0);
      expect((await licenseRows())[0].status).toBe('revoked');
    });

    it('still returns 200 and keeps the license when alert delivery fails', async () => {
      // Arrange
      await seedSubscriptionLicense();
      vi.stubGlobal(
        'fetch',
        vi.fn(async () => {
          throw new Error('alert receiver down');
        })
      );

      // Act
      const res = await handleStripeWebhook(
        await signedWebhookRequest(chargeEvent({ amount: 2900, amount_refunded: 2900 })),
        alertingEnv()
      );

      // Assert
      expect(res.status).toBe(200);
      expect((await licenseRows())[0].status).toBe('active');
    });
  });

  describe('partial refunds', () => {
    it('partial refund of a lifetime charge alerts ops and leaves the license active', async () => {
      await seedLifetime();
      stripeSession = 'cs_test_Session01';

      const res = await handleStripeWebhook(
        await signedWebhookRequest(
          chargeEvent({ amount: 19900, amount_refunded: 5000, refunded: false })
        ),
        alertingEnv()
      );

      expect(res.status).toBe(200);
      expect((await licenseRows())[0].status).toBe('active');
      expect(alertBodies).toHaveLength(1);
      expect(alertBodies[0]).toContain('PARTIAL_REFUND');
      expect(alertBodies[0]).toContain('ch_test_Charge01');
    });

    it('partial refund resolved via payment_intent with customer=null also leaves the license active', async () => {
      await seedLifetime();
      stripeSession = 'cs_test_Session01';

      const res = await deliver(
        chargeEvent({
          customer: null,
          amount: 19900,
          amount_refunded: 100,
          refunded: false,
        })
      );

      expect(res.status).toBe(200);
      expect((await licenseRows())[0].status).toBe('active');
    });

    it('full refund (amount_refunded >= amount) still revokes', async () => {
      await seedLifetime();
      stripeSession = 'cs_test_Session01';
      const res = await deliver(
        chargeEvent({ amount: 19900, amount_refunded: 19900, refunded: true })
      );
      expect(res.status).toBe(200);
      expect((await licenseRows())[0].status).toBe('revoked');
    });
  });

  it('acknowledges a charge without a customer', async () => {
    const res = await deliver(chargeEvent({ customer: null }));
    expect(res.status).toBe(200);
  });
});

// ============================================================================
// charge.dispute.created (chargebacks)
// ============================================================================

describe('charge.dispute.created', () => {
  const ALERT_URL = 'https://hooks.example.test/ops';
  const alertingEnv = () => ({ ...env, OPS_ALERT_WEBHOOK: ALERT_URL }) as typeof env;
  const disputeEvent = (overrides: Record<string, unknown> = {}, id = eventId()) => ({
    id,
    type: 'charge.dispute.created',
    data: {
      object: {
        id: 'dp_test_Dispute01',
        object: 'dispute',
        charge: 'ch_test_Disputed01',
        payment_intent: 'pi_test_PI01',
        amount: 19900,
        currency: 'usd',
        reason: 'fraudulent',
        status: 'needs_response',
        ...overrides,
      },
    },
  });

  /** Stub Stripe (charge + session lookups) and capture ops alerts. */
  function stubStripe(opts: {
    sessionId?: string;
    invoiceSubscription?: string;
    customer?: string | null;
    chargeStatus?: number;
  }) {
    const alerts: string[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
        const u = String(url);
        if (u === ALERT_URL) {
          alerts.push(String(init?.body ?? ''));
          return new Response('ok', { status: 200 });
        }
        if (u.startsWith('https://api.stripe.com/v1/charges/')) {
          return new Response(
            JSON.stringify({ id: 'ch_test_Disputed01', customer: opts.customer ?? null }),
            { status: opts.chargeStatus ?? 200 }
          );
        }
        if (u.startsWith('https://api.stripe.com/v1/checkout/sessions')) {
          return new Response(
            JSON.stringify({ data: opts.sessionId ? [{ id: opts.sessionId }] : [] }),
            { status: 200 }
          );
        }
        if (u.startsWith('https://api.stripe.com/v1/invoice_payments')) {
          return new Response(
            JSON.stringify({
              data: opts.invoiceSubscription
                ? [{ invoice: { id: 'in_test_Invoice01', parent: { subscription_details: { subscription: opts.invoiceSubscription } } } }]
                : [],
            }),
            { status: 200 }
          );
        }
        throw new Error(`unexpected fetch ${u}`);
      })
    );
    return alerts;
  }

  it('revokes the lifetime license resolved via payment_intent and alerts ops', async () => {
    await deliver(
      checkoutCompletedEvent({
        mode: 'payment',
        subscription: null,
        metadata: { plan: 'pro', billing_period: 'lifetime' },
      })
    );
    const alerts = stubStripe({ sessionId: 'cs_test_Session01' });

    const res = await handleStripeWebhook(await signedWebhookRequest(disputeEvent()), alertingEnv());

    expect(res.status).toBe(200);
    const [license] = await licenseRows();
    expect(license.status).toBe('revoked');
    expect(license.revoked_reason).toContain('dp_test_Dispute01');
    expect(alerts).toHaveLength(1);
    expect(alerts[0]).toContain('DISPUTE');
    expect(alerts[0]).toContain('dp_test_Dispute01');
    expect(alerts[0]).not.toContain(license.license_key);
  });

  const seedLifetime = () =>
    deliver(
      checkoutCompletedEvent({
        mode: 'payment',
        subscription: null,
        metadata: { plan: 'pro', billing_period: 'lifetime' },
      })
    );

  it('revokes only the disputed subscription license (not a lifetime one) and says it is still billing', async () => {
    // Arrange: same customer owns a lifetime license and a subscription; the
    // disputed charge is a subscription invoice.
    await seedLifetime();
    await seedSubscriptionLicense();
    const alerts = stubStripe({ customer: CUSTOMER, invoiceSubscription: SUBSCRIPTION });

    // Act
    const res = await handleStripeWebhook(await signedWebhookRequest(disputeEvent()), alertingEnv());

    // Assert
    expect(res.status).toBe(200);
    const byKind = Object.fromEntries((await licenseRows()).map((l) => [l.plan_type, l]));
    expect(byKind['lifetime'].status).toBe('active');
    expect(byKind['monthly'].status).toBe('revoked');
    expect(alerts).toHaveLength(1);
    expect(alerts[0]).toContain(SUBSCRIPTION);
    expect(alerts[0]).toContain('STILL BILLING');
    expect(alerts[0]).toContain('cancel it manually');
  });

  it('does not fall back to the customer when the charge cannot be resolved', async () => {
    await seedLifetime();
    const alerts = stubStripe({ customer: CUSTOMER });

    const res = await handleStripeWebhook(await signedWebhookRequest(disputeEvent()), alertingEnv());

    expect(res.status).toBe(200);
    expect((await licenseRows())[0].status).toBe('active');
    expect(alerts).toHaveLength(1);
    expect(alerts[0]).toContain('NO license');
  });

  it('inquiry (warning_needs_response) only alerts and changes nothing', async () => {
    await seedLifetime();
    const alerts = stubStripe({ sessionId: 'cs_test_Session01' });

    const res = await handleStripeWebhook(
      await signedWebhookRequest(disputeEvent({ status: 'warning_needs_response' })),
      alertingEnv()
    );

    expect(res.status).toBe(200);
    expect((await licenseRows())[0].status).toBe('active');
    expect(alerts).toHaveLength(1);
    expect(alerts[0]).toContain('DISPUTE_INQUIRY');
  });

  describe('charge.dispute.closed', () => {
    const closedEvent = (status: string) => {
      const e = disputeEvent({ status });
      return { ...e, type: 'charge.dispute.closed' };
    };

    async function seedDisputedLifetime(): Promise<string[]> {
      await seedLifetime();
      const alerts = stubStripe({ sessionId: 'cs_test_Session01' });
      await handleStripeWebhook(await signedWebhookRequest(disputeEvent()), alertingEnv());
      expect((await licenseRows())[0].status).toBe('revoked');
      return alerts;
    }

    it('won: restores the license to its previous status', async () => {
      const alerts = await seedDisputedLifetime();

      const res = await handleStripeWebhook(await signedWebhookRequest(closedEvent('won')), alertingEnv());

      expect(res.status).toBe(200);
      const [license] = await licenseRows();
      expect(license.status).toBe('active');
      expect(license.revoked_reason).toBeNull();
      expect(alerts.at(-1)).toContain('restored to active');
    });

    it('won: restores a past_due subscription license to past_due', async () => {
      await seedSubscriptionLicense();
      await deliver(invoiceEvent('invoice.payment_failed'));
      stubStripe({ invoiceSubscription: SUBSCRIPTION });
      await handleStripeWebhook(await signedWebhookRequest(disputeEvent()), alertingEnv());
      expect((await licenseRows())[0].status).toBe('revoked');

      await handleStripeWebhook(await signedWebhookRequest(closedEvent('won')), alertingEnv());

      expect((await licenseRows())[0].status).toBe('past_due');
    });

    it('lost: keeps the license revoked', async () => {
      const alerts = await seedDisputedLifetime();

      const res = await handleStripeWebhook(await signedWebhookRequest(closedEvent('lost')), alertingEnv());

      expect(res.status).toBe(200);
      expect((await licenseRows())[0].status).toBe('revoked');
      expect(alerts.at(-1)).toContain('Dispute lost');
    });

    it('won: never restores a license revoked for another reason', async () => {
      await seedLifetime();
      await env.DB.prepare(
        "UPDATE licenses SET status = 'revoked', revoked_reason = 'Refunded: charge_ch_x'"
      ).run();
      const alerts = stubStripe({});

      const res = await handleStripeWebhook(await signedWebhookRequest(closedEvent('won')), alertingEnv());

      expect(res.status).toBe(200);
      expect((await licenseRows())[0].status).toBe('revoked');
      expect(alerts).toHaveLength(1);
      expect(alerts[0]).toContain('no license revoked by it');
    });
  });

  it('unresolvable dispute: alerts, acks 200, marks processed, changes nothing', async () => {
    await seedSubscriptionLicense();
    const alerts = stubStripe({ chargeStatus: 404 });

    const event = disputeEvent();
    const res = await handleStripeWebhook(await signedWebhookRequest(event), alertingEnv());

    expect(res.status).toBe(200);
    expect((await licenseRows())[0].status).toBe('active');
    expect(alerts).toHaveLength(1);
    expect(alerts[0]).toContain('NO license');
    expect(
      await rows(`SELECT * FROM processed_events WHERE event_id = '${event.id}'`)
    ).toHaveLength(1);
  });

  it('is idempotent under redelivery of the same event', async () => {
    await deliver(
      checkoutCompletedEvent({
        mode: 'payment',
        subscription: null,
        metadata: { plan: 'pro', billing_period: 'lifetime' },
      })
    );
    const alerts = stubStripe({ sessionId: 'cs_test_Session01' });
    const event = disputeEvent({}, 'evt_dispute_dup');

    const first = await handleStripeWebhook(await signedWebhookRequest(event), alertingEnv());
    const second = await handleStripeWebhook(await signedWebhookRequest(event), alertingEnv());

    expect(first.status).toBe(200);
    expect(await second.json()).toEqual({ received: true, duplicate: true });
    expect(alerts).toHaveLength(1);
    expect((await licenseRows())[0].status).toBe('revoked');
  });
});

// ============================================================================
// Webhooks never un-revoke
// ============================================================================

describe('revoked licenses stay revoked through webhooks', () => {
  const ALERT_URL = 'https://hooks.example.test/ops';

  async function seedRevokedSubscriptionLicense(): Promise<void> {
    await seedSubscriptionLicense();
    await env.DB.prepare(
      "UPDATE licenses SET status = 'revoked', revoked_reason = 'test'"
    ).run();
  }

  it('invoice.paid keeps a revoked license revoked and alerts ops', async () => {
    await seedRevokedSubscriptionLicense();
    const alertBodies: string[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
        if (String(url) === ALERT_URL) alertBodies.push(String(init?.body ?? ''));
        return new Response('ok', { status: 200 });
      })
    );

    const res = await handleStripeWebhook(
      await signedWebhookRequest(invoiceEvent('invoice.paid')),
      { ...env, OPS_ALERT_WEBHOOK: ALERT_URL } as typeof env
    );

    expect(res.status).toBe(200);
    const [license] = await licenseRows();
    expect(license.status).toBe('revoked');
    // period still recorded
    expect(license.current_period_end).toBe(
      new Date((PERIOD_END + 100) * 1000).toISOString()
    );
    expect(alertBodies).toHaveLength(1);
    expect(alertBodies[0]).toContain('PAID_REVOKED');
    expect(alertBodies[0]).toContain(SUBSCRIPTION);
    expect(alertBodies[0]).not.toContain(license.license_key);
  });

  it('subscription.updated (active) keeps a revoked license revoked', async () => {
    await seedRevokedSubscriptionLicense();
    const res = await deliver(
      subscriptionEvent('customer.subscription.updated', {
        status: 'active',
        items: { data: [{ price: { id: TEAM_MONTHLY_PRICE } }] },
      })
    );
    expect(res.status).toBe(200);
    const [license] = await licenseRows();
    expect(license.status).toBe('revoked');
    expect(license.plan).toBe('team');
  });

  it('subscription.deleted and invoice.payment_failed keep a revoked license revoked', async () => {
    await seedRevokedSubscriptionLicense();
    await deliver(invoiceEvent('invoice.payment_failed'));
    await deliver(subscriptionEvent('customer.subscription.deleted'));
    expect((await licenseRows())[0].status).toBe('revoked');
  });

  it('invoice.paid on a non-revoked license sends no alert', async () => {
    await seedSubscriptionLicense();
    const fetchSpy = vi.fn(async () => new Response('ok', { status: 200 }));
    vi.stubGlobal('fetch', fetchSpy);
    await handleStripeWebhook(
      await signedWebhookRequest(invoiceEvent('invoice.paid')),
      { ...env, OPS_ALERT_WEBHOOK: ALERT_URL } as typeof env
    );
    expect(fetchSpy).not.toHaveBeenCalled();
    expect((await licenseRows())[0].status).toBe('active');
  });
});

// ============================================================================
// customer.deleted
// ============================================================================

describe('customer.deleted', () => {
  it('expires all active licenses of the deleted customer', async () => {
    await seedSubscriptionLicense();

    const res = await deliver({
      id: eventId(),
      type: 'customer.deleted',
      data: { object: { id: CUSTOMER, email: EMAIL, deleted: true } },
    });
    expect(res.status).toBe(200);

    const licenses = await licenseRows();
    expect(licenses[0].status).toBe('expired');
  });

  it('keeps lifetime and community licenses active', async () => {
    await seedSubscriptionLicense();
    await deliver(
      checkoutCompletedEvent({
        mode: 'payment',
        subscription: null,
        metadata: { plan: 'pro', billing_period: 'lifetime' },
      })
    );
    const [{ user_id }] = await rows<{ user_id: string }>('SELECT user_id FROM licenses LIMIT 1');
    await env.DB.prepare(
      "INSERT INTO licenses (id, user_id, license_key, plan, plan_type, status) VALUES ('lic_comm', ?, 'RM-COMM-0000-0000', 'community', 'free', 'active')"
    ).bind(user_id).run();

    const res = await deliver({
      id: eventId(),
      type: 'customer.deleted',
      data: { object: { id: CUSTOMER, email: EMAIL, deleted: true } },
    });
    expect(res.status).toBe(200);

    const byType = Object.fromEntries((await licenseRows()).map((l) => [l.plan_type, l.status]));
    expect(byType).toEqual({ monthly: 'expired', lifetime: 'active', free: 'active' });
  });
});

// ============================================================================
// Unhandled events & malformed payloads
// ============================================================================

describe('dispatch edge cases', () => {
  it('acknowledges unhandled event types and marks them processed', async () => {
    const res = await deliver({
      id: eventId(),
      type: 'payment_intent.succeeded',
      data: { object: { id: 'pi_test' } },
    });
    expect(res.status).toBe(200);
    expect(await rows('SELECT * FROM processed_events')).toHaveLength(1);
  });

  it('rejects a correctly signed but non-JSON payload with 400', async () => {
    const payload = 'not-json';
    const signature = await stripeSignatureHeader(
      payload,
      TEST_WEBHOOK_SECRET
    );
    const req = new Request('https://api.test/v1/webhooks/stripe', {
      method: 'POST',
      headers: { 'stripe-signature': signature },
      body: payload,
    });
    const res = await handleStripeWebhook(req, env);
    expect(res.status).toBe(400);
  });
});

// ============================================================================
// Null / missing email handling (regression for the dev 500 crash)
// ============================================================================

describe('checkout.session.completed — email resolution', () => {
  it('falls back to customer_details.email when top-level customer_email is null (payment mode)', async () => {
    // Stripe delivers sessions with customer_email=null but the entered email
    // in customer_details.email. The old code crashed (null.toLowerCase → 500).
    const res = await deliver(
      checkoutCompletedEvent({
        mode: 'payment',
        customer: null,
        customer_email: null,
        customer_details: { email: 'fallback@example.com' },
        metadata: { plan: 'pro', billing_period: 'lifetime' },
      })
    );
    expect(res.status).toBe(200);

    const users = await rows<{ email: string }>('SELECT * FROM user');
    expect(users).toHaveLength(1);
    expect(users[0].email).toBe('fallback@example.com');

    const licenses = await licenseRows();
    expect(licenses).toHaveLength(1);
    expect(licenses[0].plan_type).toBe('lifetime');
  });

  it('falls back to customer_details.email in subscription mode', async () => {
    const res = await deliver(
      checkoutCompletedEvent({
        customer: null,
        customer_email: null,
        customer_details: { email: 'sub-fallback@example.com' },
      })
    );
    expect(res.status).toBe(200);

    const users = await rows<{ email: string }>('SELECT * FROM user');
    expect(users).toHaveLength(1);
    expect(users[0].email).toBe('sub-fallback@example.com');
  });

  it('acks (200) and skips when neither customer_email nor customer_details.email is present', async () => {
    // Nothing we can do without an email — do NOT 500 (Stripe would retry for
    // ~3 days to no effect). Acknowledge and skip.
    const res = await deliver(
      checkoutCompletedEvent({
        mode: 'payment',
        customer: null,
        customer_email: null,
        customer_details: null,
        metadata: {},
      })
    );
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ received: true });

    // No user, no license created.
    expect(await rows('SELECT * FROM user')).toHaveLength(0);
    expect(await licenseRows()).toHaveLength(0);
    // Event still marked processed (we acknowledged it).
    expect(await rows('SELECT * FROM processed_events')).toHaveLength(1);
  });
});

// ============================================================================
// findOrCreateUser null-email guard (defense in depth)
// ============================================================================

describe('findOrCreateUser email guard', () => {
  it('throws a typed AppError (not a raw TypeError) for a null email', async () => {
    const db = createDb(env.DB);
    await expect(
      findOrCreateUser(db, null as unknown as string)
    ).rejects.toBeInstanceOf(AppError);
  });

  it('throws a typed AppError for an empty / whitespace email', async () => {
    const db = createDb(env.DB);
    await expect(findOrCreateUser(db, '')).rejects.toBeInstanceOf(AppError);
    await expect(findOrCreateUser(db, '   ')).rejects.toBeInstanceOf(AppError);
  });

  it('still creates a user for a valid email (regression)', async () => {
    const db = createDb(env.DB);
    const user = await findOrCreateUser(db, 'Valid@Example.com', 'cus_guard_1');
    expect(user.email).toBe('valid@example.com');
    expect(user.customerId).toBe('cus_guard_1');
  });
});

// ============================================================================
// Lifetime plan resolution — never default to a paid tier (revenue integrity)
// ============================================================================

function captureErrors(): string[] {
  const messages: string[] = [];
  vi.spyOn(console, 'error').mockImplementation((...args: unknown[]) => {
    messages.push(args.map(String).join(' '));
  });
  return messages;
}

describe('lifetime plan resolution', () => {
  it('does NOT issue a license when the plan is unresolvable (empty metadata, no line_items) — acks 200 + logs for manual review', async () => {
    const errors = captureErrors();
    const res = await deliver(
      checkoutCompletedEvent({
        mode: 'payment',
        subscription: null,
        customer: null,
        customer_email: 'paid-noplan@example.com',
        metadata: {},
      })
    );

    // Ack so Stripe stops retrying (retry yields no new info), but issue NOTHING.
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ received: true });
    expect(await licenseRows()).toHaveLength(0);

    // A payment was received — it must be loudly flagged, not silently dropped.
    expect(errors.some((m) => m.includes('MANUAL_REVIEW'))).toBe(true);
    expect(
      errors.some(
        (m) =>
          m.includes('paid-noplan@example.com') && m.includes('cs_test_Session01')
      )
    ).toBe(true);
  });

  it('fires the ops-alert webhook (when configured) on a MANUAL_REVIEW payment, still acking 200', async () => {
    const errors = captureErrors();
    const alertCalls: Array<{ url: string; body: string }> = [];
    const fetchSpy = vi.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
      alertCalls.push({ url: String(url), body: String(init?.body ?? '') });
      return new Response('ok', { status: 200 });
    });
    vi.stubGlobal('fetch', fetchSpy);
    const alertingEnv = {
      ...env,
      OPS_ALERT_WEBHOOK: 'https://hooks.example.test/ops',
    } as typeof env;

    try {
      const res = await handleStripeWebhook(
        await signedWebhookRequest(
          checkoutCompletedEvent({
            mode: 'payment',
            subscription: null,
            customer: null,
            customer_email: 'paid-alertme@example.com',
            metadata: {},
          })
        ),
        alertingEnv
      );

      expect(res.status).toBe(200);
      expect(await licenseRows()).toHaveLength(0);
      expect(errors.some((m) => m.includes('MANUAL_REVIEW'))).toBe(true);

      // The alert must reach the configured webhook and identify the payment.
      const ops = alertCalls.filter(
        (c) => c.url === 'https://hooks.example.test/ops'
      );
      expect(ops).toHaveLength(1);
      expect(ops[0].body).toContain('MANUAL_REVIEW');
      expect(ops[0].body).toContain('cs_test_Session01');
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('does NOT issue a license when metadata.plan is an unknown value (garbage), and flags it', async () => {
    const errors = captureErrors();
    const res = await deliver(
      checkoutCompletedEvent({
        mode: 'payment',
        subscription: null,
        customer_email: 'paid-garbage@example.com',
        metadata: { plan: 'gold', billing_period: 'lifetime' },
      })
    );

    expect(res.status).toBe(200);
    expect(await licenseRows()).toHaveLength(0);
    expect(errors.some((m) => m.includes('MANUAL_REVIEW'))).toBe(true);
  });

  it('regression: still issues the correct license when metadata.plan is valid (team)', async () => {
    const res = await deliver(
      checkoutCompletedEvent({
        mode: 'payment',
        subscription: null,
        customer_email: 'paid-team@example.com',
        metadata: { plan: 'team', billing_period: 'lifetime' },
      })
    );
    expect(res.status).toBe(200);

    const licenses = await licenseRows();
    expect(licenses).toHaveLength(1);
    expect(licenses[0].plan).toBe('team');
    expect(licenses[0].plan_type).toBe('lifetime');
  });

  it('regression: still issues the correct license when a mapped lifetime price is in line_items (no metadata.plan)', async () => {
    const res = await deliver(
      checkoutCompletedEvent({
        mode: 'payment',
        subscription: null,
        customer_email: 'paid-price@example.com',
        metadata: {},
        line_items: { data: [{ price: { id: 'price_test_team_lifetime' } }] },
      })
    );
    expect(res.status).toBe(200);

    const licenses = await licenseRows();
    expect(licenses).toHaveLength(1);
    expect(licenses[0].plan).toBe('team');
  });
});

// ============================================================================
// Post-purchase license-key email delivery
// ============================================================================

function captureWarns(): string[] {
  const messages: string[] = [];
  vi.spyOn(console, 'warn').mockImplementation((...args: unknown[]) => {
    messages.push(args.map(String).join(' '));
  });
  return messages;
}

describe('post-purchase license-key email delivery', () => {
  it('lifetime purchase: sends the license email via Resend when configured, and still acks 200', async () => {
    const resendCalls: Array<{ url: string; body: string }> = [];
    const fetchSpy = vi.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
      resendCalls.push({ url: String(url), body: String(init?.body ?? '') });
      return new Response(JSON.stringify({ id: 'email_ok' }), { status: 200 });
    });
    vi.stubGlobal('fetch', fetchSpy);

    const emailEnv = {
      ...env,
      RESEND_API_KEY: 're_test_key',
      EMAIL_FROM: 'RepliMap <license@replimap.com>',
    } as typeof env;

    try {
      const res = await handleStripeWebhook(
        await signedWebhookRequest(
          checkoutCompletedEvent({
            mode: 'payment',
            subscription: null,
            customer_email: 'lifetime-email@example.com',
            metadata: { plan: 'pro', billing_period: 'lifetime' },
          })
        ),
        emailEnv
      );

      expect(res.status).toBe(200);
      const licenses = await licenseRows();
      expect(licenses).toHaveLength(1);

      const resend = resendCalls.filter((c) => c.url === 'https://api.resend.com/emails');
      expect(resend).toHaveLength(1);
      const body = JSON.parse(resend[0].body);
      expect(body.to).toEqual(['lifetime-email@example.com']);
      expect(body.text).toContain(licenses[0].license_key);
      expect(body.text).toContain(`replimap license activate ${licenses[0].license_key}`);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('subscription created: a Resend failure does NOT block the license or the 200 ack, and fires an ops alert (not MANUAL_REVIEW)', async () => {
    const warns = captureWarns();
    const errors = captureErrors();
    const opsAlertCalls: Array<{ url: string; body: string }> = [];
    const fetchSpy = vi.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
      const urlStr = String(url);
      if (urlStr === 'https://api.resend.com/emails') {
        return new Response(JSON.stringify({ message: 'invalid api key' }), { status: 401 });
      }
      if (urlStr === 'https://hooks.example.test/ops') {
        opsAlertCalls.push({ url: urlStr, body: String(init?.body ?? '') });
        return new Response('ok', { status: 200 });
      }
      throw new Error(`Unexpected fetch to ${urlStr}`);
    });
    vi.stubGlobal('fetch', fetchSpy);

    const emailEnv = {
      ...env,
      RESEND_API_KEY: 're_test_bad_key',
      EMAIL_FROM: 'RepliMap <license@replimap.com>',
      OPS_ALERT_WEBHOOK: 'https://hooks.example.test/ops',
    } as typeof env;

    try {
      await handleStripeWebhook(await signedWebhookRequest(checkoutCompletedEvent()), emailEnv);
      const res = await handleStripeWebhook(
        await signedWebhookRequest(subscriptionEvent('customer.subscription.created')),
        emailEnv
      );

      // License issuance and the webhook ack are unaffected by the email failure.
      expect(res.status).toBe(200);
      const licenses = await licenseRows();
      expect(licenses).toHaveLength(1);
      expect(licenses[0].plan).toBe('pro');
      expect(errors.some((m) => m.includes('MANUAL_REVIEW'))).toBe(false);

      // The failure is still visible: warned, and surfaced via ops alert
      // under a distinct tag from license-issuance MANUAL_REVIEW.
      expect(warns.some((m) => m.includes('EMAIL_NOT_SENT'))).toBe(true);
      expect(opsAlertCalls).toHaveLength(1);
      expect(opsAlertCalls[0].body).toContain('email delivery failed');
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('does not warn or alert when email is simply unconfigured (expected in dev/staging)', async () => {
    const warns = captureWarns();

    await deliver(checkoutCompletedEvent());
    const res = await deliver(subscriptionEvent('customer.subscription.created'));

    expect(res.status).toBe(200);
    expect(await licenseRows()).toHaveLength(1);
    expect(warns.some((m) => m.includes('EMAIL_NOT_SENT'))).toBe(false);
  });
});
