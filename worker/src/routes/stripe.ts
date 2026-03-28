// Stripe Webhook Handler — /api/stripe/webhook
// Handles: subscription lifecycle + checkout.session.completed (premium upgrade)
// Idempotency via stripe_events table (event_id as PK)
// Returns 200 immediately per Stripe's 10s timeout requirement
import { Hono } from 'hono';
import type { Bindings } from '../lib/db';
import { jsonResponse, errorResponse, nowISO } from '../lib/db';

const app = new Hono<{ Bindings: Bindings }>();

// Stripe webhook secret — set via wrangler secret: STRIPE_WEBHOOK_SECRET
function getWebhookSecret(env: Bindings): string {
  return (env as Record<string, unknown>).STRIPE_WEBHOOK_SECRET as string || '';
}

// --- Stripe event data types ---
interface StripeEventData {
  object: StripeObject;
}

type StripeObject =
  | StripeCheckoutSession
  | StripeSubscription
  | StripeSubscriptionItem
  | StripeInvoice
  | StripePaymentIntent;

interface StripeCheckoutSession {
  id: string;
  object: 'checkout.session';
  customer?: string;
  subscription?: string;
  status?: string;
  metadata?: {
    user_id?: string;
    listing_id?: string;
    [key: string]: string | undefined;
  };
  payment_status?: string;
  amount_total?: number;
  customer_email?: string;
  mode?: string;
}

interface StripeSubscription {
  id: string;
  object: 'subscription';
  customer: string;
  status: string;
  current_period_start?: number;
  current_period_end?: number;
  items: {
    data: StripeSubscriptionItem[];
  };
  metadata?: Record<string, string>;
}

interface StripeSubscriptionItem {
  id: string;
  object: 'subscription_item';
  price: {
    id: string;
    object: 'price';
    product?: string;
    unit_amount?: number;
    currency?: string;
  };
}

interface StripeInvoice {
  id: string;
  object: 'invoice';
  customer?: string;
  subscription?: string;
  status?: string;
  amount_paid?: number;
  invoice_pdf?: string;
}

interface StripePaymentIntent {
  id: string;
  object: 'payment_intent';
  customer?: string;
  amount?: number;
  status?: string;
  metadata?: Record<string, string>;
}

// --- Signature verification ---
async function verifyStripeEvent(
  payload: ArrayBuffer,
  signature: string,
  secret: string
): Promise<{ id: string; type: string; data: StripeEventData } | null> {
  try {
    const parts = Object.fromEntries(
      signature.split(',').map((part) => {
        const [k, v] = part.split('=');
        return [k, v];
      })
    );

    const timestamp = parts['t'];
    const signatures = parts['v1']?.split(' ') || [];

    if (!timestamp || signatures.length === 0) {
      return null;
    }

    const encoder = new TextEncoder();
    const decoder = new TextDecoder();
    // Stripe signs: timestamp + '.' + raw body (payload)
    const rawBodyStr = decoder.decode(payload);
    const signedPayload = encoder.encode(`${timestamp}.${rawBodyStr}`);
    const key = await crypto.subtle.importKey(
      'raw',
      encoder.encode(secret),
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['sign']
    );
    const signatureBuffer = await crypto.subtle.sign('HMAC', key, signedPayload);
    const expectedSig = Array.from(new Uint8Array(signatureBuffer))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');

    let matched = false;
    if (expectedSig.length === signatures[0].length) {
      let diff = 0;
      for (let i = 0; i < expectedSig.length; i++) {
        diff |= expectedSig.charCodeAt(i) ^ signatures[0].charCodeAt(i);
      }
      matched = diff === 0;
    }

    if (!matched) {
      return null;
    }

    const body = JSON.parse(decoder.decode(payload));
    return body as { id: string; type: string; data: StripeEventData };
  } catch {
    return null;
  }
}

// POST /api/stripe/webhook
app.post('/', async (c) => {
  const { DB, STRIPE_WEBHOOK_SECRET } = c.env as Bindings & { STRIPE_WEBHOOK_SECRET?: string };

  const signature = c.req.header('stripe-signature') || '';
  const rawBody = await c.req.arrayBuffer();

  if (!STRIPE_WEBHOOK_SECRET) {
    console.error('STRIPE_WEBHOOK_SECRET not configured');
    return jsonResponse({ error: 'Webhook not configured' }, 500);
  }

  const event = await verifyStripeEvent(rawBody, signature, STRIPE_WEBHOOK_SECRET);
  if (!event) {
    return jsonResponse({ error: 'Invalid signature' }, 400);
  }

  // Idempotency: check if event already processed
  const existing = await DB
    .prepare('SELECT id FROM stripe_events WHERE id = ?')
    .bind(event.id)
    .first();

  if (existing) {
    return jsonResponse({ received: true, status: 'already_processed' });
  }

  // Store event for idempotency
  await DB
    .prepare(`
      INSERT INTO stripe_events (id, type, processed_at, payload)
      VALUES (?, ?, ?, ?)
    `)
    .bind(
      event.id,
      event.type,
      nowISO(),
      JSON.stringify({ type: event.type })
    )
    .run();

  // Handle event types
  const handled = await handleStripeEvent(DB, event.type, event.data);

  if (!handled) {
    console.log(`Unhandled Stripe event type: ${event.type}`);
  }

  return jsonResponse({ received: true, status: 'processed' });
});

async function handleStripeEvent(
  DB: Bindings['DB'],
  type: string,
  data: StripeEventData
): Promise<boolean> {
  const d = data.object;
  const customerId = (d as { customer?: string }).customer;
  const now = nowISO();

  switch (type) {
    case 'checkout.session.completed': {
      const session = d as StripeCheckoutSession;
      const userId = session.metadata?.user_id;
      const listingId = session.metadata?.listing_id;

      if (userId && listingId) {
        await DB
          .prepare(`
            UPDATE listings
            SET tier = 'premium',
                stripe_customer_id = COALESCE(stripe_customer_id, ?),
                updated_at = ?
            WHERE id = ? AND owner_id = ?
          `)
          .bind(customerId || null, now, listingId, userId)
          .run();

        await DB
          .prepare(`
            UPDATE users
            SET tier = 'premium',
                stripe_customer_id = COALESCE(stripe_customer_id, ?),
                updated_at = ?
            WHERE id = ?
          `)
          .bind(customerId || null, now, userId)
          .run();
      }
      return true;
    }

    case 'customer.subscription.created':
    case 'customer.subscription.updated': {
      const sub = d as StripeSubscription;
      const subscriptionId = sub.id;
      const priceId = sub.items?.data?.[0]?.price?.id;
      const periodEnd = sub.current_period_end;
      const subCustomerId = sub.customer;

      if (!subCustomerId) return false;

      const status = sub.status;
      const isActive = status === 'active' || status === 'trialing';

      const user = await DB
        .prepare('SELECT id FROM users WHERE stripe_customer_id = ?')
        .bind(subCustomerId)
        .first<{ id: string }>();

      if (user) {
        await DB
          .prepare(`
            UPDATE users
            SET tier = ?,
                stripe_subscription_id = ?,
                stripe_price_id = ?,
                stripe_current_period_end = ?,
                updated_at = ?
            WHERE id = ?
          `)
          .bind(
            isActive ? 'premium' : 'free',
            subscriptionId,
            priceId || null,
            periodEnd ? new Date(periodEnd * 1000).toISOString() : null,
            now,
            user.id
          )
          .run();

        await DB
          .prepare(`
            UPDATE listings
            SET tier = ?,
                stripe_subscription_id = ?,
                stripe_price_id = ?,
                updated_at = ?
            WHERE owner_id = ? AND status = 'active'
          `)
          .bind(isActive ? 'premium' : 'free', subscriptionId, priceId || null, now, user.id)
          .run();
      }
      return true;
    }

    case 'customer.subscription.deleted': {
      const sub = d as StripeSubscription;
      const subCustomerId = sub.customer;

      if (!subCustomerId) return false;

      const user = await DB
        .prepare('SELECT id FROM users WHERE stripe_customer_id = ?')
        .bind(subCustomerId)
        .first<{ id: string }>();

      if (user) {
        await DB
          .prepare(`
            UPDATE users
            SET tier = 'free',
                stripe_subscription_id = NULL,
                updated_at = ?
            WHERE id = ?
          `)
          .bind(now, user.id)
          .run();

        await DB
          .prepare(`
            UPDATE listings
            SET tier = 'free',
                stripe_subscription_id = NULL,
                updated_at = ?
            WHERE owner_id = ? AND status = 'active'
          `)
          .bind(now, user.id)
          .run();
      }
      return true;
    }

    default:
      return false;
  }
}

export default app;
