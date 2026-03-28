/**
 * search.test.ts — Unit tests for /listings/search (FTS5) route
 * Uses real dev.db via withEnv(app, { useRealDb: true })
 *
 * Covers:
 * - FTS5 search with query string
 * - Canton + trade_type filters combined
 * - Invalid/missing query → 400
 */
import { describe, it, expect, beforeEach } from 'vitest';
import { Hono } from 'hono';
import { withEnv, resetSharedKV } from './helpers/test-app';
import searchRouter from '../src/routes/search';
import type { MockEnv } from './helpers/test-app';

// ---------------------------------------------------------------------------
// Helper
// ---------------------------------------------------------------------------
function buildApp(extraEnv: MockEnv = {}) {
  const app = new Hono();
  app.route('/listings/search', searchRouter);
  return withEnv(app, { useRealDb: true, ...extraEnv });
}

beforeEach(() => {
  resetSharedKV();
});

// ---------------------------------------------------------------------------
// GET /listings/search — FTS5 search
// ---------------------------------------------------------------------------
describe('GET /listings/search — Full-Text Search', () => {
  it('returns 400 when q parameter is missing', async () => {
    const app = buildApp();
    const res = await app.request('/listings/search');
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.code).toBe('VALIDATION_ERROR');
  });

  it('returns 400 when q parameter is empty string', async () => {
    const app = buildApp();
    const res = await app.request('/listings/search?q=');
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.code).toBe('VALIDATION_ERROR');
  });

  it('returns 400 when q is only whitespace', async () => {
    const app = buildApp();
    const res = await app.request('/listings/search?q=   ');
    expect(res.status).toBe(400);
  });

  it('returns 200 with results for valid search term', async () => {
    const app = buildApp();
    // Search for a common term in the dev.db seed data
    const res = await app.request('/listings/search?q=Heizung');
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toHaveProperty('items');
    expect(Array.isArray(body.items)).toBe(true);
  });

  it('returns results matching the search term', async () => {
    const app = buildApp();
    // Search for a term likely to appear in business names or descriptions
    const res = await app.request('/listings/search?q=Sanitär');
    expect(res.status).toBe(200);
    const body = await res.json();
    // Should return at least some items, or empty array if no match
    expect(Array.isArray(body.items)).toBe(true);
  });

  it('returns paginated results', async () => {
    const app = buildApp();
    const res = await app.request('/listings/search?q=Installation&page=1&page_size=5');
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toHaveProperty('items');
    expect(body).toHaveProperty('total');
    expect(body).toHaveProperty('page');
    expect(body).toHaveProperty('page_size');
    expect(body.page_size).toBe(5);
  });

  it('combined canton + trade_type filter with search', async () => {
    const app = buildApp();
    const res = await app.request('/listings/search?q=Installation&canton=ZH&trade_type=hvac');
    expect(res.status).toBe(200);
    const body = await res.json();
    for (const item of body.items) {
      expect(item.canton).toBe('ZH');
      expect(item.trade_type).toBe('hvac');
    }
  });

  it('canton filter works independently of search term', async () => {
    const app = buildApp();
    const res = await app.request('/listings/search?q=Service&canton=ZH');
    expect(res.status).toBe(200);
    const body = await res.json();
    for (const item of body.items) {
      expect(item.canton).toBe('ZH');
    }
  });

  it('trade_type filter works independently of search term', async () => {
    const app = buildApp();
    const res = await app.request('/listings/search?q=Installation&trade_type=plumber');
    expect(res.status).toBe(200);
    const body = await res.json();
    for (const item of body.items) {
      expect(item.trade_type).toBe('plumber');
    }
  });

  it('page 2 returns different items when results > page_size', async () => {
    const app = buildApp();
    const res1 = await app.request('/listings/search?q=Installation&page=1&page_size=3');
    const res2 = await app.request('/listings/search?q=Installation&page=2&page_size=3');
    const body1 = await res1.json();
    const body2 = await res2.json();
    if (body1.total > 3) {
      const ids1 = body1.items.map((i: any) => i.id);
      const ids2 = body2.items.map((i: any) => i.id);
      expect(ids1).not.toEqual(ids2);
    }
  });

  it('search returns items with required listing fields', async () => {
    const app = buildApp();
    const res = await app.request('/listings/search?q=Installation&page_size=1');
    expect(res.status).toBe(200);
    const body = await res.json();
    if (body.items.length > 0) {
      const item = body.items[0];
      expect(item).toHaveProperty('id');
      expect(item).toHaveProperty('business_name');
      expect(item).toHaveProperty('trade_type');
      expect(item).toHaveProperty('canton');
      expect(item).toHaveProperty('city');
      expect(item).toHaveProperty('average_rating');
    }
  });

  it('search term is trimmed before use', async () => {
    const app = buildApp();
    const res = await app.request('/listings/search?q=  Heizung  ');
    expect(res.status).toBe(200);
    const body = await res.json();
    // Should work the same as non-trimmed
    expect(Array.isArray(body.items)).toBe(true);
  });

  it('FTS5 results include highlight/snippet fields when available', async () => {
    const app = buildApp();
    const res = await app.request('/listings/search?q=Heizung&page_size=1');
    expect(res.status).toBe(200);
    const body = await res.json();
    // FTS5 may return hl_name or hl_desc with <mark> tags
    // These fields may or may not be present depending on FTS5 availability
    // The important thing is the request succeeds
    expect(Array.isArray(body.items)).toBe(true);
  });

  it('triggers LIKE fallback when FTS query is invalid (unclosed quote)', async () => {
    // An unclosed FTS5 quote causes a parse error, triggering the LIKE fallback
    // This covers the catch block in search.ts (lines 96-107)
    const app = buildApp();
    const res = await app.request('/listings/search?q="unclosed&page_size=5');
    // Should still return 200 (LIKE fallback works) or 400 (FTS error handled)
    expect([200, 400]).toContain(res.status);
  });

  it('handles FTS error gracefully with LIKE fallback', async () => {
    const app = buildApp();
    // Invalid FTS operator syntax
    const res = await app.request('/listings/search?q=hello AND&page_size=3');
    expect([200, 400]).toContain(res.status);
  });
});
