// Listings — list + create
import { Hono } from 'hono';
import type { Bindings } from '../lib/db';
import {
  jsonResponse, errorResponse, parseIntParam,
  parseJSON, uuid, nowISO, buildPaginatedResponse, generatePhotoUrls
} from '../lib/db';
import type { ListingQuery, ListingCreate } from '../types';

const app = new Hono<{ Bindings: Bindings }>();

// GET /listings — list with canton + trade filter
app.get('/', async (c) => {
  const { DB } = c.env;
  const {
    trade_type,
    canton = 'ZH',
    city,
    tier,
    page: pageStr,
    page_size: pageSizeStr,
  } = c.req.query() as ListingQuery;

  const page = parseIntParam(pageStr, 1);
  const pageSize = parseIntParam(pageSizeStr, 20);
  const offset = (page - 1) * pageSize;

  // Build WHERE clause
  const conditions: string[] = ["status = 'active'"];
  const bindings: (string | number)[] = [];

  if (trade_type) {
    conditions.push('trade_type = ?');
    bindings.push(trade_type);
  }
  if (canton) {
    conditions.push('canton = ?');
    bindings.push(canton);
  }
  if (city) {
    conditions.push('city LIKE ?');
    bindings.push(`%${city}%`);
  }
  if (tier) {
    conditions.push('tier = ?');
    bindings.push(tier);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  // Count total
  const countRes = await DB
    .prepare(`SELECT COUNT(*) as total FROM listings ${whereClause}`)
    .bind(...bindings)
    .first<{ total: number }>();

  const total = countRes?.total ?? 0;

  // Fetch listings with review stats
  const rows = await DB
    .prepare(`
      SELECT
        l.*,
        COALESCE(AVG(r.rating), 0) as average_rating,
        COUNT(r.id) as review_count
      FROM listings l
      LEFT JOIN reviews r ON r.business_id = l.id AND r.verified = 1
      ${whereClause}
      GROUP BY l.id
      ORDER BY l.created_at DESC
      LIMIT ? OFFSET ?
    `)
    .bind(...bindings, pageSize, offset)
    .all<Record<string, unknown>>();

  const items = rows.results?.map((row) => {
    const desc = parseJSON(row.description as string | null, { de: null, fr: null, it: null });
    const { de: description_de, fr: description_fr, it: description_it } = desc;
    return {
      ...row,
      description_de,
      description_fr,
      description_it,
      languages: parseJSON(row.languages as string | null, []),
      certifications: parseJSON(row.certifications as string | null, []),
      photos: generatePhotoUrls(parseJSON(row.photo_keys as string | null, []), c.env),
      average_rating: parseFloat((row.average_rating as number)?.toFixed(1) ?? '0'),
      is_active: row.status === 'active',
    };
  }) ?? [];

  return jsonResponse(buildPaginatedResponse(items, total, page, pageSize));
});

// POST /listings — create listing
app.post('/', async (c) => {
  const { DB } = c.env;
  const body = await c.req.json<ListingCreate>();

  if (!body.business_name || !body.trade_type || !body.address || !body.city || !body.postal_code) {
    return errorResponse('Missing required fields', 'VALIDATION_ERROR', 400);
  }

  const id = uuid();
  const now = nowISO();
  const languages = JSON.stringify(body.languages ?? ['DE']);
  const certifications = JSON.stringify(body.certifications ?? []);

  const result = await DB
    .prepare(`
      INSERT INTO listings (
        id, owner_id, trade_type, canton, city, postal_code, address,
        phone, email, website, languages, certifications, insurance_compatible,
        description, photo_keys, tier, status, created_at, updated_at,
        business_name
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `)
    .bind(
      id,
      body.owner_id ?? null,
      body.trade_type,
      body.canton ?? 'ZH',
      body.city,
      body.postal_code ?? null,
      body.address ?? null,
      body.phone ?? null,
      body.email ?? null,
      body.website ?? null,
      languages,
      certifications,
      body.insurance_compatible != null ? (body.insurance_compatible ? 1 : 0) : null,
      JSON.stringify({de: body.description_de ?? null, fr: body.description_fr ?? null, it: body.description_it ?? null}),
      '[]',
      'free',
      'active',
      now,
      now,
      body.business_name ?? ''
    )
    .run();

  if (!result.success) {
    return errorResponse('Failed to create listing', 'INTERNAL_ERROR', 500);
  }

  const listing = await DB.prepare('SELECT * FROM listings WHERE id = ?').bind(id).first();
  const listingDesc = parseJSON(listing?.description as string | null, { de: null, fr: null, it: null });
  const { de: description_de, fr: description_fr, it: description_it } = listingDesc;
  return jsonResponse(
    {
      ...listing,
      description_de,
      description_fr,
      description_it,
      languages: parseJSON(listing?.languages as string | null, []),
      certifications: parseJSON(listing?.certifications as string | null, []),
      photos: generatePhotoUrls(parseJSON(listing?.photo_keys as string | null, []), c.env),
    },
    201
  );
});

export default app;
