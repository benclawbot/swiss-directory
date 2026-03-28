// Single listing — GET / PUT / DELETE
import { Hono } from 'hono';
import type { Bindings } from '../lib/db';
import {
  jsonResponse, errorResponse, parseJSON, nowISO, generatePhotoUrls
} from '../lib/db';
import type { ListingUpdate } from '../types';
import { jwtAuth } from '../middleware/auth';
import type { JWTPayload } from '../types/auth';

const app = new Hono<{ Bindings: Bindings }>();

// GET /listings/:id — unprotected (public)
app.get('/:id', async (c) => {
  const { DB } = c.env;
  const { id } = c.req.param();

  const row = await DB
    .prepare(`
      SELECT
        l.*,
        COALESCE(AVG(r.rating), 0) as average_rating,
        COUNT(r.id) as review_count
      FROM listings l
      LEFT JOIN reviews r ON r.business_id = l.id AND r.verified = 1
      WHERE l.id = ? AND l.status = 'active'
      GROUP BY l.id
    `)
    .bind(id)
    .first<Record<string, unknown>>();

  if (!row) {
    return errorResponse('Listing not found', 'NOT_FOUND', 404);
  }

  const desc = parseJSON(row.description as string | null, { de: null, fr: null, it: null });
  const { de: description_de, fr: description_fr, it: description_it } = desc;

  return jsonResponse({
    ...row,
    description_de,
    description_fr,
    description_it,
    languages: parseJSON(row.languages as string | null, []),
    certifications: parseJSON(row.certifications as string | null, []),
    photos: generatePhotoUrls(parseJSON(row.photo_keys as string | null, []), c.env),
    average_rating: parseFloat((row.average_rating as number)?.toFixed(1) ?? '0'),
    is_active: row.status === 'active',
  });
});

// PUT /listings/:id — protected, owner only
app.put('/:id', jwtAuth(), async (c) => {
  const { DB } = c.env;
  const { id } = c.req.param();
  const body = await c.req.json<ListingUpdate>();
  const user = c.get('user') as JWTPayload;

  // Check listing exists and belongs to this user
  const existing = await DB
    .prepare('SELECT * FROM listings WHERE id = ?')
    .bind(id)
    .first<Record<string, unknown>>();

  if (!existing) {
    return errorResponse('Listing not found', 'NOT_FOUND', 404);
  }

  // Ownership check: listings.owner_id must match JWT subject (user ID)
  if ((existing.owner_id as string | null) && existing.owner_id !== user.sub) {
    // If owner_id is set and doesn't match, forbid unless admin
    if (user.role !== 'admin') {
      return errorResponse('Not authorized to modify this listing', 'FORBIDDEN', 403);
    }
  }

  // Build dynamic update
  const fields: string[] = [];
  const values: (string | number | null)[] = [];

  // Collect description fields to build JSON column
  const descriptionUpdate: { de?: string | null; fr?: string | null; it?: string | null } = {};
  if ('description_de' in body) descriptionUpdate.de = body.description_de ?? null;
  if ('description_fr' in body) descriptionUpdate.fr = body.description_fr ?? null;
  if ('description_it' in body) descriptionUpdate.it = body.description_it ?? null;

  const fieldMap: Record<string, { key: string; transform?: (v: unknown) => unknown }> = {
    business_name: { key: 'business_name' },
    trade_type: { key: 'trade_type' },
    address: { key: 'address' },
    city: { key: 'city' },
    canton: { key: 'canton' },
    postal_code: { key: 'postal_code' },
    phone: { key: 'phone' },
    email: { key: 'email' },
    website: { key: 'website' },
    insurance_compatible: { key: 'insurance_compatible', transform: (v) => v == null ? null : v ? 1 : 0 },
    tier: { key: 'tier' },
    languages: { key: 'languages', transform: (v) => JSON.stringify(v ?? []) },
    certifications: { key: 'certifications', transform: (v) => JSON.stringify(v ?? []) },
  };

  for (const [k, cfg] of Object.entries(fieldMap)) {
    if (k in body) {
      fields.push(`${cfg.key} = ?`);
      values.push((cfg.transform ? cfg.transform(body[k as keyof ListingUpdate]) : body[k as keyof ListingUpdate]) as string | number | null);
    }
  }

  if (fields.length === 0 && Object.keys(descriptionUpdate).length === 0) {
    return errorResponse('No fields to update', 'VALIDATION_ERROR', 400);
  }

  // If description fields provided, merge with existing description and update
  if (Object.keys(descriptionUpdate).length > 0) {
    const existingDesc = parseJSON(existing.description as string | null, { de: null, fr: null, it: null });
    const mergedDesc = { ...existingDesc, ...descriptionUpdate };
    fields.push('description = ?');
    values.push(JSON.stringify(mergedDesc));
  }

  fields.push('updated_at = ?');
  values.push(nowISO());
  values.push(id);

  const result = await DB
    .prepare(`UPDATE listings SET ${fields.join(', ')} WHERE id = ?`)
    .bind(...values)
    .run();

  if (!result.success) {
    return errorResponse('Failed to update listing', 'INTERNAL_ERROR', 500);
  }

  const updated = await DB.prepare('SELECT * FROM listings WHERE id = ?').bind(id).first();
  const updatedDesc = parseJSON(updated?.description as string | null, { de: null, fr: null, it: null });
  const { de: description_de, fr: description_fr, it: description_it } = updatedDesc;
  return jsonResponse({
    ...updated,
    description_de,
    description_fr,
    description_it,
    languages: parseJSON(updated?.languages as string | null, []),
    certifications: parseJSON(updated?.certifications as string | null, []),
    photos: generatePhotoUrls(parseJSON(updated?.photo_keys as string | null, []), c.env),
  });
});

// DELETE /listings/:id — protected, owner only
// Cascade: reviews → leads → listing
app.delete('/:id', jwtAuth(), async (c) => {
  const { DB } = c.env;
  const { id } = c.req.param();
  const user = c.get('user') as JWTPayload;

  // Check listing exists
  const existing = await DB
    .prepare('SELECT * FROM listings WHERE id = ?')
    .bind(id)
    .first<Record<string, unknown>>();

  if (!existing) {
    return errorResponse('Listing not found', 'NOT_FOUND', 404);
  }

  // Ownership check
  if ((existing.owner_id as string | null) && existing.owner_id !== user.sub) {
    if (user.role !== 'admin') {
      return errorResponse('Not authorized to delete this listing', 'FORBIDDEN', 403);
    }
  }

  // Cascade delete: reviews → leads → listing
  await DB.prepare('DELETE FROM reviews WHERE listing_id = ?').bind(id).run();
  await DB.prepare('DELETE FROM leads WHERE listing_id = ?').bind(id).run();
  await DB.prepare('DELETE FROM listings WHERE id = ?').bind(id).run();

  return jsonResponse({ success: true, id }, 200);
});

export default app;
