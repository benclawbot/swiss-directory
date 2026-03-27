/**
 * listings.test.ts — Unit tests for listings route
 * Tests: FTS5 search, pagination, canton/trade filtering, invalid canton rejection
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { Hono } from 'hono';
import listingsRouter from '../src/routes/listings';
import searchRouter from '../src/routes/search';

// ---------------------------------------------------------------------------
// Mock D1 database
// ---------------------------------------------------------------------------
interface MockD1Result {
  success: boolean;
  results?: Record<string, unknown>[];
  first?: Record<string, unknown> | null;
}

function createMockDB(overrides: Partial<{
  selectListings: MockD1Result;
  countListings: MockD1Result;
  selectFTS: MockD1Result;
  countFTS: MockD1Result;
  insertListing: MockD1Result;
  selectById: MockD1Result;
}>) {
  return {
    prepare: vi.fn((query: string) => {
      const q = query.trim().toLowerCase();
      if (q.startsWith('select count(*)') || q.startsWith('select count')) {
        return { bind: () => ({ first: () => overrides.countListings?.first ?? { total: 0 } }) };
      }
      if (q.includes(' from businesses_fts') || q.includes(' businesses_fts match')) {
        return {
          bind: () => ({
            first: () => overrides.countFTS?.first ?? { total: 0 },
            all: () => overrides.selectFTS ?? { results: [] },
          }),
        };
      }
      if (q.includes(' from listings')) {
        return {
          bind: () => ({
            all: () => overrides.selectListings ?? { results: [] },
            first: () => overrides.selectById?.first ?? null,
          }),
        };
      }
      if (q.startsWith('insert')) {
        return {
          bind: () => ({ run: () => overrides.insertListing ?? { success: true } }),
        };
      }
      return { bind: () => ({ first: () => null, all: () => ({ results: [] }), run: () => ({ success: true }) }) };
    }),
  } as unknown as import('@cloudflare/workers-types').D1Database;
}

// ---------------------------------------------------------------------------
// Helper: build Hono app with listings router
// ---------------------------------------------------------------------------
function buildApp(mockDB: import('@cloudflare/workers-types').D1Database) {
  const app = new Hono();
  app.route('/listings', listingsRouter);
  return app;
}

function buildSearchApp(mockDB: import('@cloudflare/workers-types').D1Database) {
  const app = new Hono();
  app.route('/listings/search', searchRouter);
  return app;
}

// ---------------------------------------------------------------------------
// Listings List Tests
// ---------------------------------------------------------------------------
describe('GET /listings — List Listings', () => {
  it('API-LIST-001: returns 200 with paginated items array', async () => {
    const mockDB = createMockDB({
      countListings: { first: { total: 2 } },
      selectListings: {
        results: [
          {
            id: '11111111-1111-1111-1111-111111111111',
            business_name: 'Müller Heizung',
            trade_type: 'hvac',
            canton: 'ZH',
            city: 'Zurich',
            languages: '["DE"]',
            certifications: '[]',
            photos: '[]',
            average_rating: 4.5,
            is_active: 1,
          },
          {
            id: '22222222-2222-2222-2222-222222222222',
            business_name: 'Schmid Sanitär',
            trade_type: 'plumber',
            canton: 'ZH',
            city: 'Zurich',
            languages: '["DE","FR"]',
            certifications: '["svtb"]',
            photos: '[]',
            average_rating: 0,
            is_active: 1,
          },
        ],
      },
    });
    const app = buildApp(mockDB);
    const res = await app.request('/listings?canton=ZH&trade_type=hvac');
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.items).toBeInstanceOf(Array);
    expect(body.items.length).toBeGreaterThan(0);
    expect(body.total).toBeGreaterThan(0);
    expect(body.page).toBe(1);
    expect(body.page_size).toBe(20);
  });

  it('API-LIST-002: no filters defaults to canton=ZH', async () => {
    const mockDB = createMockDB({
      countListings: { first: { total: 1 } },
      selectListings: { results: [] },
    });
    const app = buildApp(mockDB);
    const res = await app.request('/listings');
    expect(res.status).toBe(200);
    // Default canton ZH is applied
    const prepare = mockDB.prepare as ReturnType<typeof vi.fn>;
    const calls = prepare.mock.calls;
    const boundQuery = calls.find(([q]) => (q as string).includes('canton = ?'));
    expect(boundQuery).toBeDefined();
    expect(boundQuery?.[1]).toContain('ZH');
  });

  it('API-LIST-003: pagination works correctly', async () => {
    const mockDB = createMockDB({
      countListings: { first: { total: 50 } },
      selectListings: { results: [] },
    });
    const app = buildApp(mockDB);
    const res = await app.request('/listings?page=2&page_size=5');
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.page).toBe(2);
    expect(body.page_size).toBe(5);
    expect(body.total_pages).toBe(10);
  });

  it('EDGE-CANTON-004: invalid canton code returns empty or filtered result', async () => {
    const mockDB = createMockDB({
      countListings: { first: { total: 0 } },
      selectListings: { results: [] },
    });
    const app = buildApp(mockDB);
    const res = await app.request('/listings?canton=XX');
    expect(res.status).toBe(200);
    const body = await res.json();
    // Invalid canton should result in empty results
    expect(body.total).toBe(0);
  });

  it('EDGE-PAGE-002: page=0 returns valid response or 400', async () => {
    const mockDB = createMockDB({
      countListings: { first: { total: 0 } },
      selectListings: { results: [] },
    });
    const app = buildApp(mockDB);
    const res = await app.request('/listings?page=0');
    // Should either treat as page 1 or return 400
    expect([200, 400]).toContain(res.status);
  });

  it('EDGE-PAGE-003: negative page returns 400', async () => {
    const mockDB = createMockDB({
      countListings: { first: { total: 0 } },
      selectListings: { results: [] },
    });
    const app = buildApp(mockDB);
    const res = await app.request('/listings?page=-5');
    expect(res.status).toBe(400);
  });

  it('EDGE-PAGE-007: page_size > 100 returns 400 or capped', async () => {
    const mockDB = createMockDB({
      countListings: { first: { total: 0 } },
      selectListings: { results: [] },
    });
    const app = buildApp(mockDB);
    const res = await app.request('/listings?page_size=500');
    // Capped at 100 max — returns 200
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.page_size).toBeLessThanOrEqual(100);
  });
});

// ---------------------------------------------------------------------------
// Search Tests
// ---------------------------------------------------------------------------
describe('GET /listings/search — Full-Text Search', () => {
  it('API-SEARCH-001: valid query returns 200 with results', async () => {
    const mockDB = createMockDB({
      countFTS: { first: { total: 1 } },
      selectFTS: {
        results: [
          {
            id: '11111111-1111-1111-1111-111111111111',
            business_name: 'Müller Heizung GmbH',
            trade_type: 'hvac',
            canton: 'ZH',
            languages: '["DE"]',
            certifications: '[]',
            photos: '[]',
            average_rating: 4.2,
            is_active: 1,
            hl_name: '<mark>Müller</mark> Heizung GmbH',
            hl_desc: '...',
          },
        ],
      },
    });
    const app = buildSearchApp(mockDB);
    const res = await app.request('/listings/search?q=Heizung');
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.items).toBeInstanceOf(Array);
    expect(body.total).toBeGreaterOrEqual(0);
  });

  it('API-SEARCH-002: query + canton filter returns filtered results', async () => {
    const mockDB = createMockDB({
      countFTS: { first: { total: 0 } },
      selectFTS: { results: [] },
    });
    const app = buildSearchApp(mockDB);
    const res = await app.request('/listings/search?q=Plomberie&canton=GE');
    expect(res.status).toBe(200);
  });

  it('API-SEARCH-004: empty query returns 400', async () => {
    const mockDB = createMockDB({});
    const app = buildSearchApp(mockDB);
    const res = await app.request('/listings/search?q=');
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.code).toBe('VALIDATION_ERROR');
  });

  it('API-SEARCH-005: missing query param returns 400', async () => {
    const mockDB = createMockDB({});
    const app = buildSearchApp(mockDB);
    const res = await app.request('/listings/search');
    expect(res.status).toBe(400);
  });

  it('API-SEARCH-006: whitespace-only query returns 400', async () => {
    const mockDB = createMockDB({});
    const app = buildSearchApp(mockDB);
    const res = await app.request('/listings/search?q=%20%20%20');
    expect(res.status).toBe(400);
  });

  it('EDGE-SEARCH-004: SQL special chars in query handled safely', async () => {
    const mockDB = createMockDB({
      countFTS: { first: { total: 0 } },
      selectFTS: { results: [] },
    });
    const app = buildSearchApp(mockDB);
    const res = await app.request('/listings/search?q=DROP%20TABLE');
    // Should not crash; either 400 or 200 with empty results
    expect([200, 400]).toContain(res.status);
  });
});

// ---------------------------------------------------------------------------
// Canton/Trade Validation
// ---------------------------------------------------------------------------
describe('Canton and Trade Type Validation', () => {
  it('EDGE-CANTON-001: ZH is accepted', async () => {
    const mockDB = createMockDB({ countListings: { first: { total: 1 } }, selectListings: { results: [] } });
    const app = buildApp(mockDB);
    const res = await app.request('/listings?canton=ZH');
    expect(res.status).toBe(200);
  });

  it('EDGE-CANTON-002: GE is accepted', async () => {
    const mockDB = createMockDB({ countListings: { first: { total: 0 } }, selectListings: { results: [] } });
    const app = buildApp(mockDB);
    const res = await app.request('/listings?canton=GE');
    expect(res.status).toBe(200);
  });

  it('EDGE-CANTON-003: BS is accepted', async () => {
    const mockDB = createMockDB({ countListings: { first: { total: 0 } }, selectListings: { results: [] } });
    const app = buildApp(mockDB);
    const res = await app.request('/listings?canton=BS');
    expect(res.status).toBe(200);
  });

  it('EDGE-CANTON-004: invalid canton BE returns 400', async () => {
    const mockDB = createMockDB({ countListings: { first: { total: 0 } }, selectListings: { results: [] } });
    const app = buildApp(mockDB);
    const res = await app.request('/listings?canton=BE');
    // Should be rejected (not in MVP allow-list ZH/GE/BS)
    expect(res.status).toBe(400);
  });

  it('EDGE-CANTON-005: invalid canton code XX returns 400', async () => {
    const mockDB = createMockDB({ countListings: { first: { total: 0 } }, selectListings: { results: [] } });
    const app = buildApp(mockDB);
    const res = await app.request('/listings?canton=XX');
    expect(res.status).toBe(400);
  });

  it('EDGE-TRADE-001 to EDGE-TRADE-005: valid trade types accepted', async () => {
    const validTypes = ['hvac', 'plumber', 'electrician', 'heat_pump', 'other'];
    for (const trade of validTypes) {
      const mockDB = createMockDB({ countListings: { first: { total: 0 } }, selectListings: { results: [] } });
      const app = buildApp(mockDB);
      const res = await app.request(`/listings?trade_type=${trade}`);
      expect(res.status).toBe(200);
    }
  });

  it('EDGE-TRADE-006: invalid trade_type carpenter returns 400', async () => {
    const mockDB = createMockDB({ countListings: { first: { total: 0 } }, selectListings: { results: [] } });
    const app = buildApp(mockDB);
    const res = await app.request('/listings?trade_type=carpenter');
    expect(res.status).toBe(400);
  });
});
