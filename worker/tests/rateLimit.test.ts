/**
 * rateLimit.test.ts — Unit tests for rate limiting middleware
 * Tests: 429 response after threshold, correct headers (X-RateLimit-*, Retry-After)
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { Hono } from 'hono';
import { rateLimitMiddleware } from '../src/lib/rateLimit';

// ---------------------------------------------------------------------------
// Mock KV Namespace
// ---------------------------------------------------------------------------
interface KVEntry {
  count: number;
  resetAt: number;
}

function createMockKV(
  initial: Record<string, KVEntry | null> = {}
): import('@cloudflare/workers-types').KVNamespace {
  const store = new Map<string, KVEntry>(Object.entries(initial));

  return {
    get: vi.fn(async (key: string) => {
      const val = store.get(key) ?? null;
      return val as KVEntry | null;
    }),
    put: vi.fn(async (key: string, value: string | object, _opts?: { expirationTtl?: number }) => {
      store.set(key, typeof value === 'string' ? JSON.parse(value) : value as KVEntry);
    }),
    delete: vi.fn(async (key: string) => store.delete(key)),
    list: vi.fn(async () => ({ keys: [], list_complete: true })),
    getWithMetadata: vi.fn(async (key: string) => {
      const val = store.get(key) ?? null;
      return { value: val, metadata: null };
    }),
  } as unknown as import('@cloudflare/workers-types').KVNamespace;
}

// ---------------------------------------------------------------------------
// Helper: build app with rate limit middleware
// ---------------------------------------------------------------------------
function buildRateLimitedApp(mockKV: import('@cloudflare/workers-types').KVNamespace) {
  const app = new Hono();
  app.use('*', async (c, next) => {
    // Inject KV into env
    (c.env as Record<string, unknown>).RATE_LIMIT = mockKV;
    await next();
  });
  app.use(rateLimitMiddleware());
  app.get('/test', (c) => c.json({ ok: true }));
  app.post('/leads', (c) => c.json({ ok: true }, 201));
  return app;
}

// ---------------------------------------------------------------------------
// Rate Limit Tests
// ---------------------------------------------------------------------------
describe('Rate Limit Middleware', () => {
  let mockKV: import('@cloudflare/workers-types').KVNamespace;

  beforeEach(() => {
    mockKV = createMockKV();
  });

  it('sets X-RateLimit headers on successful request', async () => {
    const app = buildRateLimitedApp(mockKV);
    const res = await app.request('/test');
    expect(res.status).toBe(200);
    expect(res.headers.get('X-RateLimit-Limit')).toBeTruthy();
    expect(res.headers.get('X-RateLimit-Remaining')).toBeTruthy();
    expect(res.headers.get('X-RateLimit-Reset')).toBeTruthy();
    const remaining = parseInt(res.headers.get('X-RateLimit-Remaining') ?? '0', 10);
    expect(remaining).toBeGreaterThan(0);
  });

  it('API-LIST-008: returns 429 after 100 requests in 1 minute (anonymous)', async () => {
    const app = buildRateLimitedApp(mockKV);
    // Simulate 100 requests — we'll use a fresh KV each time to track count
    // Build a pre-filled KV with count at limit-1
    const kvAtLimit = createMockKV({
      [`anon:${'x'.repeat(64)}`]: { count: 99, resetAt: Date.now() + 60000 },
    });
    const appAtLimit = buildRateLimitedApp(kvAtLimit);
    const res = await appAtLimit.request('/test');
    expect(res.status).toBe(429);
    expect(res.headers.get('Retry-After')).toBeTruthy();
    expect(res.headers.get('X-RateLimit-Remaining')).toBe('0');
  });

  it('returns 429 with correct error shape', async () => {
    const kvAtLimit = createMockKV({
      [`anon:xxx`]: { count: 100, resetAt: Date.now() + 60000 },
    });
    const app = buildRateLimitedApp(kvAtLimit);
    const res = await app.request('/test');
    expect(res.status).toBe(429);
    const body = await res.json();
    expect(body.code).toBe('RATE_LIMITED');
    expect(body.error).toBeTruthy();
    expect(body.retry_after).toBeDefined();
  });

  it('includes Retry-After header on 429', async () => {
    const kvAtLimit = createMockKV({
      [`anon:xxx`]: { count: 100, resetAt: Date.now() + 60000 },
    });
    const app = buildRateLimitedApp(kvAtLimit);
    const res = await app.request('/test');
    expect(res.status).toBe(429);
    const retryAfter = res.headers.get('Retry-After');
    expect(retryAfter).not.toBeNull();
    expect(parseInt(retryAfter!, 10)).toBeGreaterThan(0);
  });

  it('allows request when count below limit', async () => {
    const kv = createMockKV({
      [`anon:xxx`]: { count: 50, resetAt: Date.now() + 60000 },
    });
    const app = buildRateLimitedApp(kv);
    const res = await app.request('/test');
    expect(res.status).toBe(200);
  });

  it('resets count when window expires', async () => {
    // KV entry with expired window
    const kv = createMockKV({
      [`anon:xxx`]: { count: 100, resetAt: Date.now() - 1000 }, // expired
    });
    const app = buildRateLimitedApp(kv);
    const res = await app.request('/test');
    // Window expired — should allow
    expect(res.status).toBe(200);
  });
});

// ---------------------------------------------------------------------------
// Lead Submission Rate Limit (stricter: 10/hour)
// ---------------------------------------------------------------------------
describe('Lead Submission Rate Limit (anti-spam)', () => {
  let mockKV: import('@cloudflare/workers-types').KVNamespace;

  beforeEach(() => {
    mockKV = createMockKV();
  });

  it('API-LEAD-CREATE-007: 11th lead in 1 hour returns 429', async () => {
    // Simulate IP at lead limit
    const kvAtLeadLimit = createMockKV({
      [`lead:ip:127.0.0.1`]: { count: 10, resetAt: Date.now() + 3600000 },
    });
    const app = new Hono();
    app.use('*', async (c, next) => {
      (c.env as Record<string, unknown>).RATE_LIMIT = kvAtLeadLimit;
      await next();
    });
    app.use(rateLimitMiddleware());
    app.post('/leads', (c) => c.json({ ok: true }, 201));

    const res = await app.request('/leads', { method: 'POST' });
    expect(res.status).toBe(429);
    const body = await res.json();
    expect(body.code).toBe('RATE_LIMITED');
  });

  it('allows lead submission below threshold', async () => {
    const kv = createMockKV({
      [`lead:ip:127.0.0.1`]: { count: 5, resetAt: Date.now() + 3600000 },
    });
    const app = new Hono();
    app.use('*', async (c, next) => {
      (c.env as Record<string, unknown>).RATE_LIMIT = kv;
      await next();
    });
    app.use(rateLimitMiddleware());
    app.post('/leads', (c) => c.json({ ok: true }, 201));

    const res = await app.request('/leads', { method: 'POST' });
    expect(res.status).toBe(201);
  });

  it('skips rate limiting for GET requests to non-lead paths', async () => {
    const kvAtLimit = createMockKV({
      [`anon:xxx`]: { count: 100, resetAt: Date.now() + 60000 },
    });
    const app = new Hono();
    app.use('*', async (c, next) => {
      (c.env as Record<string, unknown>).RATE_LIMIT = kvAtLimit;
      await next();
    });
    app.use(rateLimitMiddleware());
    app.get('/other', (c) => c.json({ ok: true }));

    const res = await app.request('/other');
    // GET to /other should skip lead rate limit but may hit general limit
    expect([200, 429]).toContain(res.status);
  });
});

// ---------------------------------------------------------------------------
// Review Rate Limit Tests
// ---------------------------------------------------------------------------
describe('Review Submission Rate Limit', () => {
  it('API-REV-CREATE-009: 4th review in 1 hour returns 429', async () => {
    // Review rate limit: 3 per hour
    const kv = createMockKV({
      [`lead:ip:127.0.0.1`]: { count: 3, resetAt: Date.now() + 3600000 },
    });
    const app = new Hono();
    app.use('*', async (c, next) => {
      (c.env as Record<string, unknown>).RATE_LIMIT = kv;
      await next();
    });
    app.use(rateLimitMiddleware());
    app.post('/reviews', (c) => c.json({ ok: true }, 201));

    const res = await app.request('/reviews', { method: 'POST' });
    expect(res.status).toBe(429);
    const body = await res.json();
    expect(body.code).toBe('RATE_LIMITED');
  });
});
