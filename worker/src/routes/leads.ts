// Leads — list (protected) + create (consent-bearing, public)
import { Hono } from 'hono';
import type { Bindings } from '../lib/db';
import {
  jsonResponse, errorResponse, parseIntParam,
  buildPaginatedResponse, uuid, nowISO
} from '../lib/db';
import { hashIP } from '../lib/crypto';
import { jwtAuth } from '../middleware/auth';
import type { JWTPayload } from '../types/auth';
import type { LeadCreate } from '../types';

const app = new Hono<{ Bindings: Bindings }>();

// GET /leads — protected (internal use by listing owners)
// Non-admin users only see leads for their own listings
app.get('/', jwtAuth(), async (c) => {
  const { DB } = c.env;
  const user = c.get('user') as JWTPayload;
  const { listing_id, status, page: pageStr, page_size: pageSizeStr } = c.req.query();

  const page = parseIntParam(pageStr, 1);
  const pageSize = parseIntParam(pageSizeStr, 20);
  const offset = (page - 1) * pageSize;

  const conditions: string[] = [];
  const bindings: (string | number)[] = [];

  // Non-admin users only see leads for their own listings
  if (user.role !== 'admin') {
    conditions.push('listing_id IN (SELECT id FROM listings WHERE owner_id = ?)');
    bindings.push(user.sub);
  }

  if (listing_id) {
    conditions.push('listing_id = ?');
    bindings.push(listing_id);
  }
  if (status) {
    conditions.push('status = ?');
    bindings.push(status);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const countRes = await DB
    .prepare(`SELECT COUNT(*) as total FROM leads ${whereClause}`)
    .bind(...bindings)
    .first<{ total: number }>();
  const total = countRes?.total ?? 0;

  const rows = await DB
    .prepare(`SELECT * FROM leads ${whereClause} ORDER BY created_at DESC LIMIT ? OFFSET ?`)
    .bind(...bindings, pageSize, offset)
    .all<Record<string, unknown>>();

  return jsonResponse(buildPaginatedResponse(rows.results ?? [], total, page, pageSize));
});

// POST /leads — create lead (consent-bearing, no auth required)
app.post('/', async (c) => {
  const { DB } = c.env;
  const body = await c.req.json<LeadCreate & { consent_given?: boolean }>();

  if (!body.listing_id || !body.customer_name || !body.customer_email || !body.project_type || !body.message) {
    return errorResponse(
      'Missing required fields: listing_id, customer_name, customer_email, project_type, message',
      'VALIDATION_ERROR',
      400
    );
  }

  // nDSG: explicit consent required
  if (!body.consent_given) {
    return errorResponse('Consent is required to submit a lead', 'CONSENT_REQUIRED', 400);
  }

  // Verify listing exists and is active
  const listing = await DB
    .prepare("SELECT id, owner_id FROM listings WHERE id = ? AND status = 'active'")
    .bind(body.listing_id)
    .first<{ id: string; owner_id: string | null }>();

  if (!listing) {
    return errorResponse('Listing not found', 'NOT_FOUND', 404);
  }

  // Validate email format
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!emailRegex.test(body.customer_email)) {
    return errorResponse('Invalid email format', 'VALIDATION_ERROR', 400);
  }

  const leadId = uuid();
  const now = nowISO();

  // Hash IP for consent record (nDSG Art. 4 + Art. 7)
  const rawIP = c.req.header('CF-Connecting-IP') ?? c.req.header('X-Forwarded-For') ?? null;
  const ipHash = await hashIP(rawIP);

  // Store consent record
  await DB
    .prepare(`
      INSERT INTO consent_records (id, user_id, user_type, consent_type, granted, ip_address_hash, user_agent, privacy_policy_version, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `)
    .bind(uuid(), body.customer_email, 'lead', 'lead_inquiry', 1, ipHash, c.req.header('User-Agent') ?? null, 'privacy_policy_v1', now)
    .run();

  // Sanitize inputs
  const cleanName = sanitizeInput(String(body.customer_name).trim());
  const cleanProjectType = sanitizeInput(String(body.project_type).trim());
  const cleanMessage = sanitizeInput(String(body.message).trim());

  const result = await DB
    .prepare(`
      INSERT INTO leads (id, listing_id, customer_name, customer_email, customer_phone, project_type, message, status, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', ?)
    `)
    .bind(
      leadId,
      body.listing_id,
      cleanName,
      body.customer_email,
      body.customer_phone ?? null,
      cleanProjectType,
      cleanMessage,
      now
    )
    .run();

  if (!result.success) {
    return errorResponse('Failed to create lead', 'INTERNAL_ERROR', 500);
  }

  const lead = await DB.prepare('SELECT * FROM leads WHERE id = ?').bind(leadId).first();
  return jsonResponse(lead, 201);
});

// --- Utilities ---

function sanitizeInput(input: string): string {
  return input
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#x27;')
    .trim();
}

export default app;
