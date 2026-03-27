// Reviews — list + create + respond
import { Hono } from 'hono';
import type { Bindings } from '../lib/db';
import {
  jsonResponse, errorResponse, parseIntParam,
  uuid, nowISO, buildPaginatedResponse
} from '../lib/db';
import { hashIP } from '../lib/crypto';
import type { ReviewQuery, ReviewCreate } from '../types';
import { jwtAuth } from '../middleware/auth';
import type { JWTPayload } from '../types/auth';

const app = new Hono<{ Bindings: Bindings }>();

// GET /reviews — public (no auth)
app.get('/', async (c) => {
  const { DB } = c.env;
  const { listing_id, rating, verified, page: pageStr, page_size: pageSizeStr } = c.req.query() as ReviewQuery;

  const page = parseIntParam(pageStr, 1);
  const pageSize = parseIntParam(pageSizeStr, 20);
  const offset = (page - 1) * pageSize;

  const conditions: string[] = [];
  const bindings: (string | number)[] = [];

  if (listing_id) {
    conditions.push('business_id = ?');
    bindings.push(listing_id);
  }
  if (rating) {
    conditions.push('rating = ?');
    bindings.push(parseInt(rating, 10));
  }
  if (verified !== undefined && verified !== '') {
    conditions.push('verified = ?');
    bindings.push(verified === 'true' || verified === '1' ? 1 : 0);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const countRes = await DB
    .prepare(`SELECT COUNT(*) as total FROM reviews ${whereClause}`)
    .bind(...bindings)
    .first<{ total: number }>();
  const total = countRes?.total ?? 0;

  const rows = await DB
    .prepare(`SELECT * FROM reviews ${whereClause} ORDER BY created_at DESC LIMIT ? OFFSET ?`)
    .bind(...bindings, pageSize, offset)
    .all<Record<string, unknown>>();

  const items = rows.results?.map((row) => ({
    ...row,
    verified: row.verified === 1,
    publication_consent: row.publication_consent === 1,
  })) ?? [];

  return jsonResponse(buildPaginatedResponse(items, total, page, pageSize));
});

// POST /reviews — public (consent-bearing)
// nDSG Art. 8: publication_consent must be explicitly granted — reject if not
// Writes consent record to consent_records table (IP hashed with SHA-256)
app.post('/', async (c) => {
  const { DB } = c.env;
  const body = await c.req.json<ReviewCreate & { consent_publish?: boolean }>();

  if (!body.listing_id || !body.reviewer_name || !body.rating || !body.text) {
    return errorResponse('Missing required fields: listing_id, reviewer_name, rating, text', 'VALIDATION_ERROR', 400);
  }

  if (!body.consent_publish) {
    return errorResponse(
      'Publication consent is required to submit a review. Please accept the review terms.',
      'CONSENT_REQUIRED',
      403
    );
  }

  if (body.rating < 1 || body.rating > 5) {
    return errorResponse('Rating must be between 1 and 5', 'VALIDATION_ERROR', 400);
  }

  if (body.text.length < 10) {
    return errorResponse('Review text must be at least 10 characters', 'VALIDATION_ERROR', 400);
  }

  if (body.reviewer_name.length < 2 || body.reviewer_name.length > 50) {
    return errorResponse('Reviewer name must be 2-50 characters', 'VALIDATION_ERROR', 400);
  }

  // Sanitize text — strip HTML tags (stored XSS prevention per security.md §8)
  const cleanText = sanitizeHTML(String(body.text));
  const cleanName = sanitizeHTML(String(body.reviewer_name));

  // Verify listing exists
  const listing = await DB
    .prepare("SELECT id FROM listings WHERE id = ? AND status = 'active'")
    .bind(body.listing_id)
    .first();
  if (!listing) {
    return errorResponse('Listing not found', 'NOT_FOUND', 404);
  }

  const id = uuid();
  const now = nowISO();

  // Get client IP for consent record — hashed with SHA-256 (never raw)
  const rawIP = c.req.header('CF-Connecting-IP') ?? c.req.header('X-Forwarded-For') ?? null;
  const ipHash = await hashIP(rawIP);
  const userAgent = c.req.header('User-Agent') ?? null;

  // Insert review with publication_consent flag
  const result = await DB
    .prepare(`
      INSERT INTO reviews (id, business_id, reviewer_name, rating, text, verified, publication_consent, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `)
    .bind(id, body.listing_id, cleanName, body.rating, cleanText, 0, 1, now, now)
    .run();

  if (!result.success) {
    return errorResponse('Failed to create review', 'INTERNAL_ERROR', 500);
  }

  // Write consent record to consent_records table (IP hashed with SHA-256)
  const consentId = uuid();
  await DB
    .prepare(`
      INSERT INTO consent_records (id, user_id, user_type, consent_type, granted, ip_address_hash, user_agent, privacy_policy_version, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `)
    .bind(
      consentId,
      id,                    // user_id = review_id (anonymous reviewer)
      'reviewer',
      'publication_consent',
      1,                     // granted
      ipHash,               // SHA-256 hashed
      userAgent,
      'privacy_policy_v1',
      now
    )
    .run();

  const review = await DB.prepare('SELECT * FROM reviews WHERE id = ?').bind(id).first();
  return jsonResponse({ ...review, verified: false, publication_consent: true }, 201);
});

// PUT /reviews/:id/response — provider responds to a review (auth required)
app.put('/:id/response', jwtAuth(), async (c) => {
  const { DB } = c.env;
  const { id } = c.req.param();
  const user = c.get('user') as JWTPayload;
  const body = await c.req.json<{ response_text: string }>();

  if (!body.response_text || body.response_text.trim().length < 2) {
    return errorResponse('Response text must be at least 2 characters', 'VALIDATION_ERROR', 400);
  }

  // Verify review exists
  const review = await DB
    .prepare('SELECT r.*, l.owner_id FROM reviews r JOIN listings l ON l.id = r.business_id WHERE r.id = ?')
    .bind(id)
    .first<Record<string, unknown>>();

  if (!review) {
    return errorResponse('Review not found', 'NOT_FOUND', 404);
  }

  // Ownership check: only listing owner or admin can respond
  if (review.owner_id !== user.sub && user.role !== 'admin') {
    return errorResponse('Not authorized to respond to this review', 'FORBIDDEN', 403);
  }

  // Sanitize response
  const cleanResponse = sanitizeHTML(String(body.response_text).trim());

  const result = await DB
    .prepare('UPDATE reviews SET response_text = ?, updated_at = ? WHERE id = ?')
    .bind(cleanResponse, nowISO(), id)
    .run();

  if (!result.success) {
    return errorResponse('Failed to save response', 'INTERNAL_ERROR', 500);
  }

  const updated = await DB.prepare('SELECT * FROM reviews WHERE id = ?').bind(id).first();
  return jsonResponse({ ...updated, verified: updated?.verified === 1, publication_consent: updated?.publication_consent === 1 });
});

// --- Utilities ---

function sanitizeHTML(input: string): string {
  return input
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#x27;')
    .trim();
}

export default app;
