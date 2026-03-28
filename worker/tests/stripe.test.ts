/**
 * stripe.test.ts — Unit tests for /api/stripe/webhook
 * Uses real dev.db via withEnv(app, { useRealDb: true })
 *
 * NOTE: verifyStripeEvent() was fixed to sign `timestamp.payload` instead of just `timestamp.`
 * Previously skipped tests are now enabled.
 */
import { describe, it, expect, beforeEach } from 'vitest';
import { Hono } from 'hono';
import { withEnv, resetSharedKV } from './helpers/test-app';
import stripeRouter from '../src/routes/stripe';
import type { MockEnv } from './helpers/test-app';

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------
const TEST_WEBHOOK_SECRET = 'whsec_test_secret_12345';

// ---------------------------------------------------------------------------
// Helper: build HMAC-SHA256 signature matching Stripe's format
// Signs: timestamp.payload (the bug was it only signed timestamp.)
// ---------------------------------------------------------------------------
async function buildStripeSignature(
  payload: string,
  secret: string,
  timestamp: number = Math.floor(Date.now() / 1000)
): Promise<string> {
  const encoder = new TextEncoder();
  // CORRECT: Stripe signs `${timestamp}.${payload}`
  const signedPayload = encoder.encode(`${timestamp}.${payload}`);
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sigBuffer = await crypto.subtle.sign('HMAC', key, signedPayload);
  const sigHex = Array.from(new Uint8Array(sigBuffer))
    .map(b => b.toString(16).padStart(2, '0'))
    .join('');
  return `t=${timestamp},v1=${sigHex}`;
}

// ---------------------------------------------------------------------------
// Helper: build a minimal Stripe event payload
// ---------------------------------------------------------------------------
function buildStripeEvent(type: string, metadata: Record<string, string> = {}, extra: Record<string, unknown> = {}) {
  return {
    id: `evt_test_${Date.now()}_${Math.random().toString(36).slice(2)}`,
    type,
    data: {
      object: {
        id: `sub_test_${Date.now()}`,
        object: type.startsWith('checkout') ? 'checkout.session' : 'subscription',
        customer: 'cus_test_123',
        ...metadata,
        ...extra,
      },
    },
  };
}

// ---------------------------------------------------------------------------
// Helper: build app with stripe router
// ---------------------------------------------------------------------------
function buildApp(extraEnv: MockEnv = {}) {
  const app = new Hono();
  app.route('/api/stripe/webhook', stripeRouter);
  return withEnv(app, { useRealDb: true, ...extraEnv });
}

beforeEach(() => {
  resetSharedKV();
});

// ---------------------------------------------------------------------------
// POST /api/stripe/webhook — Stripe Webhook Handler
// ---------------------------------------------------------------------------
describe('POST /api/stripe/webhook — Stripe Webhook Handler', () => {

  describe('Signature Verification', () => {
    it('returns 500 when STRIPE_WEBHOOK_SECRET is not configured (server config error)', async () => {
      const app = buildApp({ useRealDb: true, STRIPE_WEBHOOK_SECRET: '' });
      const event = buildStripeEvent('checkout.session.completed');
      const payload = JSON.stringify(event);

      const res = await app.request('/api/stripe/webhook', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'stripe-signature': await buildStripeSignature(payload, 'wrong-secret'),
        },
        body: payload,
      });

      // Empty secret = 500 (server config error)
      expect(res.status).toBe(500);
    });

    it('returns 400 when signature header is missing', async () => {
      const app = buildApp({ useRealDb: true, STRIPE_WEBHOOK_SECRET: TEST_WEBHOOK_SECRET });
      const event = buildStripeEvent('checkout.session.completed');
      const payload = JSON.stringify(event);

      const res = await app.request('/api/stripe/webhook', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: payload,
      });

      expect(res.status).toBe(400);
    });

    it('returns 400 when signature header is invalid/malformed', async () => {
      const app = buildApp({ useRealDb: true, STRIPE_WEBHOOK_SECRET: TEST_WEBHOOK_SECRET });
      const event = buildStripeEvent('checkout.session.completed');
      const payload = JSON.stringify(event);

      const res = await app.request('/api/stripe/webhook', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'stripe-signature': 'invalid-signature-format',
        },
        body: payload,
      });

      expect(res.status).toBe(400);
    });

    it('returns 400 when signature does not match (wrong secret)', async () => {
      const app = buildApp({ useRealDb: true, STRIPE_WEBHOOK_SECRET: TEST_WEBHOOK_SECRET });
      const event = buildStripeEvent('checkout.session.completed');
      const payload = JSON.stringify(event);

      const wrongSig = await buildStripeSignature(payload, 'wrong-secret');

      const res = await app.request('/api/stripe/webhook', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'stripe-signature': wrongSig,
        },
        body: payload,
      });

      expect(res.status).toBe(400);
    });

    it('returns 200 with valid Stripe signature (signature verification now works correctly)', async () => {
      const app = buildApp({ useRealDb: true, STRIPE_WEBHOOK_SECRET: TEST_WEBHOOK_SECRET });
      const event = buildStripeEvent('checkout.session.completed');
      const payload = JSON.stringify(event);
      const sig = await buildStripeSignature(payload, TEST_WEBHOOK_SECRET);

      const res = await app.request('/api/stripe/webhook', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'stripe-signature': sig,
        },
        body: payload,
      });

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.received).toBe(true);
      expect(body.status).toBe('processed');
    });
  });

  describe('Idempotency', () => {
    it('duplicate event returns 200 without reprocessing (idempotency check)', async () => {
      const app = buildApp({ useRealDb: true, STRIPE_WEBHOOK_SECRET: TEST_WEBHOOK_SECRET });
      const event = buildStripeEvent('customer.subscription.deleted', {}, { status: 'canceled' });
      const payload = JSON.stringify(event);
      const sig = await buildStripeSignature(payload, TEST_WEBHOOK_SECRET);

      const res1 = await app.request('/api/stripe/webhook', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'stripe-signature': sig },
        body: payload,
      });
      expect(res1.status).toBe(200);

      const res2 = await app.request('/api/stripe/webhook', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'stripe-signature': sig },
        body: payload,
      });
      expect(res2.status).toBe(200);
      const body2 = await res2.json();
      expect(body2.status).toBe('already_processed');
    });
  });

  describe('Event Type Handling', () => {
    it('checkout.session.completed — stores event and processes', async () => {
      const app = buildApp({ useRealDb: true, STRIPE_WEBHOOK_SECRET: TEST_WEBHOOK_SECRET });
      const event = buildStripeEvent('checkout.session.completed', {
        user_id: 'test-user-id',
        listing_id: 'test-listing-id',
      }, {
        customer: 'cus_real_123',
        metadata: { user_id: 'test-user-id', listing_id: 'test-listing-id' },
      });

      const payload = JSON.stringify(event);
      const sig = await buildStripeSignature(payload, TEST_WEBHOOK_SECRET);

      const res = await app.request('/api/stripe/webhook', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'stripe-signature': sig },
        body: payload,
      });

      expect(res.status).toBe(200);
    });

    it('customer.subscription.deleted — stores event and processes', async () => {
      const app = buildApp({ useRealDb: true, STRIPE_WEBHOOK_SECRET: TEST_WEBHOOK_SECRET });
      const event = buildStripeEvent('customer.subscription.deleted', {}, {
        customer: 'cus_real_123',
        status: 'canceled',
      });

      const payload = JSON.stringify(event);
      const sig = await buildStripeSignature(payload, TEST_WEBHOOK_SECRET);

      const res = await app.request('/api/stripe/webhook', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'stripe-signature': sig },
        body: payload,
      });

      expect(res.status).toBe(200);
    });

    it('customer.subscription.created — stores event and processes', async () => {
      const app = buildApp({ useRealDb: true, STRIPE_WEBHOOK_SECRET: TEST_WEBHOOK_SECRET });
      const event = {
        id: `evt_${Date.now()}`,
        type: 'customer.subscription.created',
        data: {
          object: {
            id: 'sub_new_123',
            object: 'subscription',
            customer: 'cus_real_456',
            status: 'active',
            current_period_start: Math.floor(Date.now() / 1000),
            current_period_end: Math.floor(Date.now() / 1000) + 86400 * 30,
            items: {
              data: [{
                id: 'si_123',
                price: { id: 'price_123', object: 'price', product: 'prod_123' },
              }],
            },
          },
        },
      };

      const payload = JSON.stringify(event);
      const sig = await buildStripeSignature(payload, TEST_WEBHOOK_SECRET);

      const res = await app.request('/api/stripe/webhook', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'stripe-signature': sig },
        body: payload,
      });

      expect(res.status).toBe(200);
    });

    it('customer.subscription.updated — stores event and processes', async () => {
      const app = buildApp({ useRealDb: true, STRIPE_WEBHOOK_SECRET: TEST_WEBHOOK_SECRET });
      const event = {
        id: `evt_${Date.now()}`,
        type: 'customer.subscription.updated',
        data: {
          object: {
            id: 'sub_update_789',
            object: 'subscription',
            customer: 'cus_update_456',
            status: 'active',
            items: {
              data: [{
                id: 'si_456',
                price: { id: 'price_456', object: 'price' },
              }],
            },
          },
        },
      };

      const payload = JSON.stringify(event);
      const sig = await buildStripeSignature(payload, TEST_WEBHOOK_SECRET);

      const res = await app.request('/api/stripe/webhook', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'stripe-signature': sig },
        body: payload,
      });

      expect(res.status).toBe(200);
    });

    it('unknown event type returns 200 (accepted but not processed)', async () => {
      const app = buildApp({ useRealDb: true, STRIPE_WEBHOOK_SECRET: TEST_WEBHOOK_SECRET });
      const event = { id: 'evt_unknown', type: 'unknown.event.type', data: { object: {} } };
      const payload = JSON.stringify(event);
      const sig = await buildStripeSignature(payload, TEST_WEBHOOK_SECRET);

      const res = await app.request('/api/stripe/webhook', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'stripe-signature': sig },
        body: payload,
      });

      expect(res.status).toBe(200);
    });

    it('rejects tampered payload (signature mismatch)', async () => {
      const app = buildApp({ useRealDb: true, STRIPE_WEBHOOK_SECRET: TEST_WEBHOOK_SECRET });
      const event = buildStripeEvent('checkout.session.completed');
      const originalPayload = JSON.stringify(event);
      const tamperedPayload = JSON.stringify({ ...event, type: 'evil.tampered' });
      const sig = await buildStripeSignature(originalPayload, TEST_WEBHOOK_SECRET);

      const res = await app.request('/api/stripe/webhook', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'stripe-signature': sig },
        body: tamperedPayload,
      });

      expect(res.status).toBe(400);
    });
  });
});
