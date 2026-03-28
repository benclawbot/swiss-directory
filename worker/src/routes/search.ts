// Full-text search — GET /listings/search?q=
import { Hono } from 'hono';
import type { Bindings } from '../lib/db';
import {
  jsonResponse, errorResponse, parseIntParam,
  parseJSON, buildPaginatedResponse
} from '../lib/db';
import type { ListingQuery } from '../types';

const app = new Hono<{ Bindings: Bindings }>();

app.get('/', async (c) => {
  const { DB } = c.env;
  const { q, canton, trade_type, page: pageStr, page_size: pageSizeStr } = c.req.query() as ListingQuery & { q?: string };

  if (!q || q.trim().length === 0) {
    return errorResponse('Query parameter "q" is required', 'VALIDATION_ERROR', 400);
  }

  const page = parseIntParam(pageStr, 1);
  const pageSize = parseIntParam(pageSizeStr, 20);
  const offset = (page - 1) * pageSize;
  const searchTerm = q.trim();

  // Build filter bindings
  const filters: string[] = ["l.status = 'active'"];
  const bindings: (string | number)[] = [];

  if (canton) {
    filters.push('l.canton = ?');
    bindings.push(canton);
  }
  if (trade_type) {
    filters.push('l.trade_type = ?');
    bindings.push(trade_type);
  }

  const filterClause = filters.length > 0 ? `AND ${filters.join(' AND ')}` : '';

  // FTS5 search against businesses_fts virtual table
  // If FTS table doesn't exist, fall back to LIKE search
  const ftsQuery = `
    SELECT
      l.*,
      COALESCE(AVG(r.rating), 0) as average_rating,
      COUNT(r.id) as review_count,
      highlight(businesses_fts, 0, '<mark>', '</mark>') as hl_name,
      snippet(businesses_fts, 1, '<mark>', '</mark>', '...', 32) as hl_desc
    FROM businesses_fts fts
    JOIN listings l ON l.rowid = fts.rowid
    LEFT JOIN reviews r ON r.business_id = l.id AND r.verified = 1
    WHERE businesses_fts MATCH ?
    ${filterClause}
    GROUP BY l.id
    ORDER BY rank
    LIMIT ? OFFSET ?
  `;

  const likeQuery = `
    SELECT
      l.*,
      COALESCE(AVG(r.rating), 0) as average_rating,
      COUNT(r.id) as review_count
    FROM listings l
    LEFT JOIN reviews r ON r.business_id = l.id AND r.verified = 1
    WHERE l.status = 'active'
      ${filterClause}
      AND (
        l.business_name LIKE ?
        OR json_extract(l.description, '$.de') LIKE ?
        OR json_extract(l.description, '$.fr') LIKE ?
        OR json_extract(l.description, '$.it') LIKE ?
      )
    GROUP BY l.id
    ORDER BY l.created_at DESC
    LIMIT ? OFFSET ?
  `;

  let rows;
  let total: number;

  try {
    // Try FTS5 first
    const countRes = await DB
      .prepare(`SELECT COUNT(*) as total FROM businesses_fts WHERE businesses_fts MATCH ? ${filterClause}`)
      .bind(searchTerm, ...(canton ? [canton] : []), ...(trade_type ? [trade_type] : []))
      .first<{ total: number }>();
    total = countRes?.total ?? 0;

    rows = await DB
      .prepare(ftsQuery)
      .bind(searchTerm, ...(canton ? [canton] : []), ...(trade_type ? [trade_type] : []), pageSize, offset)
      .all<Record<string, unknown>>();
  } catch {
    // Fall back to LIKE search
    const likeFilter = `%${searchTerm}%`;
    const countBindings = [...bindings.filter(b => typeof b === 'string'), ...bindings.filter(b => typeof b === 'number')];

    const countRes = await DB
      .prepare(`SELECT COUNT(*) as total FROM listings l WHERE l.status = 'active' ${filterClause} AND (l.business_name LIKE ? OR json_extract(l.description, '$.de') LIKE ? OR json_extract(l.description, '$.fr') LIKE ? OR json_extract(l.description, '$.it') LIKE ?)`)
      .bind(...bindings.filter(b => typeof b === 'string'), likeFilter, likeFilter, likeFilter, likeFilter, ...bindings.filter(b => typeof b === 'number'))
      .first<{ total: number }>();
    total = countRes?.total ?? 0;

    rows = await DB
      .prepare(likeQuery)
      .bind(...bindings.filter(b => typeof b === 'string'), likeFilter, likeFilter, likeFilter, likeFilter, ...bindings.filter(b => typeof b === 'number'), pageSize, offset)
      .all<Record<string, unknown>>();
  }

  const items = rows.results?.map((row) => ({
    ...row,
    languages: parseJSON(row.languages as string | null, []),
    certifications: parseJSON(row.certifications as string | null, []),
    photos: parseJSON(row.photo_keys as string | null, []),
    average_rating: parseFloat((row.average_rating as number)?.toFixed(1) ?? '0'),
    is_active: row.is_active === 1,
  })) ?? [];

  return jsonResponse(buildPaginatedResponse(items, total, page, pageSize));
});

export default app;
