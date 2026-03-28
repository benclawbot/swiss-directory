// Account routes — data export (nDSG Art. 13)
// GET /api/account/data-export — export all user data as JSON
// Requires JWT auth — uses jwtAuth() middleware
import { Hono } from 'hono';
import type { Bindings } from '../lib/db';
import { jsonResponse, errorResponse, parseJSON, uuid, nowISO } from '../lib/db';
import { jwtAuth } from '../middleware/auth';
import type { JWTPayload } from '../types/auth';

const app = new Hono<{ Bindings: Bindings }>();

// GET /api/account/data-export — nDSG Art. 13: Right of access
// Returns: user profile, all listings owned, all reviews, all leads, all consent records
// Shadow deletions only — includes soft-deleted records (deleted_at IS NOT NULL)
app.get('/data-export', jwtAuth(), async (c) => {
  const { DB } = c.env;
  const user = c.get('user') as JWTPayload;

  // Fetch user profile
  const dbUser = await DB
    .prepare('SELECT * FROM users WHERE id = ?')
    .bind(user.sub)
    .first<Record<string, unknown>>();

  if (!dbUser) {
    return errorResponse('User not found', 'NOT_FOUND', 404);
  }

  // Fetch all listings owned by user (including shadow-deleted — deleted_at IS NOT NULL)
  const listings = await DB
    .prepare('SELECT * FROM listings WHERE owner_id = ? ORDER BY created_at DESC')
    .bind(user.sub)
    .all<Record<string, unknown>>();

  // Fetch all reviews for user's listings (including shadow-deleted)
  const listingIds = (listings.results ?? []).map((l: Record<string, unknown>) => l.id as string);
  let reviews: Record<string, unknown>[] = [];
  if (listingIds.length > 0) {
    const placeholders = listingIds.map(() => '?').join(',');
    reviews = (
      await DB
        .prepare(`SELECT * FROM reviews WHERE business_id IN (${placeholders}) ORDER BY created_at DESC`)
        .bind(...listingIds)
        .all<Record<string, unknown>>()
    ).results ?? [];
  }

  // Fetch all leads for user's listings (including shadow-deleted)
  let leads: Record<string, unknown>[] = [];
  if (listingIds.length > 0) {
    const placeholders = listingIds.map(() => '?').join(',');
    leads = (
      await DB
        .prepare(`SELECT * FROM leads WHERE business_id IN (${placeholders}) ORDER BY created_at DESC`)
        .bind(...listingIds)
        .all<Record<string, unknown>>()
    ).results ?? [];
  }

  // Fetch all consent records for user
  const consentRecords = (
    await DB
      .prepare('SELECT * FROM consent_records WHERE user_id = ? ORDER BY created_at DESC')
      .bind(user.sub)
      .all<Record<string, unknown>>()
  ).results ?? [];

  // Build nDSG Art. 13 data export response
  const dataExport = {
    exported_at: new Date().toISOString(),
    ndsg_article: 'Art. 13 — Right of access (Auskunftspflicht)',
    user: {
      id: dbUser.id,
      email: dbUser.email,
      name: dbUser.name,
      role: dbUser.role,
      tier: dbUser.tier,
      stripe_customer_id: dbUser.stripe_customer_id,
      stripe_subscription_id: dbUser.stripe_subscription_id,
      stripe_current_period_end: dbUser.stripe_current_period_end,
      lang: dbUser.lang,
      verified: dbUser.verified,
      created_at: dbUser.created_at,
      updated_at: dbUser.updated_at,
    },

    listings: (listings.results ?? []).map((l: Record<string, unknown>) => ({
      id: l.id,
      trade_type: l.trade_type,
      canton: l.canton,
      city: l.city,
      postal_code: l.postal_code,
      address: l.address,
      phone: l.phone,
      email: l.email,
      website: l.website,
      languages: parseJSON(l.languages as string | null, []),
      certifications: parseJSON(l.certifications as string | null, []),
      insurance_compatible: l.insurance_compatible,
      description: parseJSON(l.description as string | null, {}),
      photo_keys: parseJSON(l.photo_keys as string | null, []),
      tier: l.tier,
      stripe_customer_id: l.stripe_customer_id,
      stripe_subscription_id: l.stripe_subscription_id,
      status: l.status,
      created_at: l.created_at,
      updated_at: l.updated_at,
      // Shadow deletion — include deleted_at if present
      deleted_at: (l.deleted_at as string | null) ?? null,
    })),

    reviews: reviews.map((r: Record<string, unknown>) => ({
      id: r.id,
      listing_id: r.business_id,
      reviewer_name: r.reviewer_name,
      reviewer_email: r.reviewer_email,
      rating: r.rating,
      text: r.text,
      response_text: r.response_text,
      verified: r.verified,
      verified_at: r.verified_at,
      publication_consent: r.publication_consent,
      created_at: r.created_at,
      updated_at: r.updated_at,
    })),

    leads: leads.map((l: Record<string, unknown>) => ({
      id: l.id,
      listing_id: l.business_id,
      customer_name: l.customer_name,
      customer_email: l.customer_email,
      customer_phone: l.customer_phone,
      project_type: l.project_type,
      message: l.message,
      status: l.status,
      amount_chf: l.amount_chf,
      stripe_payment_intent_id: l.stripe_payment_intent_id,
      marketing_consent: l.marketing_consent,
      created_at: l.created_at,
      updated_at: l.updated_at,
      sent_at: l.sent_at,
      converted_at: l.converted_at,
    })),

    consent_records: consentRecords.map((cr: Record<string, unknown>) => ({
      id: cr.id,
      user_type: cr.user_type,
      consent_type: cr.consent_type,
      granted: cr.granted,
      // IP stored hashed (SHA-256) — never raw
      ip_address_hash: cr.ip_address_hash,
      user_agent: cr.user_agent,
      privacy_policy_version: cr.privacy_policy_version,
      created_at: cr.created_at,
    })),

    _notices: [
      'This export includes all data associated with your account (nDSG Art. 13).',
      'Shadow-deleted records are retained in this export with deleted_at timestamp.',
      'IP addresses are stored hashed (SHA-256) per nDSG Art. 8.',
      'Consent records are retained for 10 years (Swiss CO Art. 127).',
    ],
  };

  return jsonResponse(dataExport);
});

// DELETE /api/account/erasure — nDSG Art. 13 + Art. 31: Right to erasure (Recht auf Löschung)
// Queues the account for asynchronous erasure — actual deletion handled by a background worker.
// Writes to erasure_queue table with listing_id=NULL (user-level erasure, not per-listing).
app.delete('/erasure', jwtAuth(), async (c) => {
  const { DB } = c.env;
  const user = c.get('user') as JWTPayload;

  // Check user still exists
  const dbUser = await DB
    .prepare('SELECT id FROM users WHERE id = ?')
    .bind(user.sub)
    .first();

  if (!dbUser) {
    return errorResponse('User not found', 'NOT_FOUND', 404);
  }

  const erasureId = uuid();
  const now = nowISO();

  // Write to erasure_queue — listing_id=NULL means user-level erasure (not per-listing)
  const result = await DB
    .prepare(`
      INSERT INTO erasure_queue (id, user_id, listing_id, status, requested_at, requested_by)
      VALUES (?, ?, NULL, 'pending', ?, ?)
    `)
    .bind(erasureId, user.sub, now, user.sub)
    .run();

  if (!result.success) {
    return errorResponse('Failed to queue account erasure', 'INTERNAL_ERROR', 500);
  }

  return jsonResponse({
    message: 'Account erasure queued successfully. You will receive a confirmation once processing is complete.',
    erasure_id: erasureId,
    status: 'pending',
    estimated_completion: 'Your data will be erased within 30 days per nDSG Art. 31.',
  }, 202);
});

export default app;
