/**
 * test-app.ts — Shared test utilities for Cloudflare Workers Hono apps
 * Patches app.fetch() so c.env is always injected from real dev.db (or mocks).
 */
import { Hono } from 'hono';

type D1Database = any;
type KVNamespace = any;
type R2Bucket = any;

export interface MockDbResponse {
  results?: any[];
  success?: boolean;
  meta?: any;
  first?: any;
}

export interface MockEnv {
  DB?: D1Database;
  RATE_LIMIT?: KVNamespace;
  IMAGES?: R2Bucket;
  AUTH_JWKS_URI?: string;
  STRIPE_WEBHOOK_SECRET?: string;
  useRealDb?: boolean;  // set true to use real dev.db instead of mocks
  [key: string]: any;
}

/** Build a query-handling mock DB with configurable responses */
export function buildMockDB(queryResponses: Record<string, MockDbResponse> = {}): D1Database {
  return {
    prepare: (query: string) => {
      const q = query.toLowerCase();
      if (queryResponses[query]) {
        const resp = queryResponses[query];
        return {
          bind: (..._args: any[]) => ({
            first: () => resp.first ?? null,
            all: () => ({ results: resp.results ?? [], ...resp }),
            run: () => ({ success: resp.success ?? true, meta: resp.meta ?? {} }),
          }),
        };
      }
      if (q.includes('count(*)') || q.includes('count (') || (q.includes('select') && q.includes('count'))) {
        return { bind: () => ({ first: () => ({ total: queryResponses['__count__'] ?? 0 }) }) };
      }
      if (q.includes('from stripe_events') && q.includes('select')) {
        return { bind: () => ({ first: () => queryResponses['stripe_events'] ?? null }) };
      }
      if (q.includes('from users') && q.includes('select')) {
        return {
          bind: () => ({
            first: () => queryResponses['users'] ?? {
              id: 'user-1', email: 'test@swisstrades.ch', role: 'provider', created_at: '2026-01-01T00:00:00Z'
            },
          }),
        };
      }
      if (q.includes('from listings') && q.includes('select')) {
        return {
          bind: (..._args: any[]) => ({
            first: () => queryResponses['listing'] ?? null,
            all: () => ({ results: queryResponses['listings'] ?? [] }),
          }),
        };
      }
      if (q.includes('from reviews') && q.includes('select')) {
        return { bind: () => ({ all: () => ({ results: queryResponses['reviews'] ?? [] }) }) };
      }
      if (q.includes('from leads') && q.includes('select')) {
        return { bind: () => ({ all: () => ({ results: queryResponses['leads'] ?? [] }) }) };
      }
      if (q.includes('from categories') && q.includes('select')) {
        return {
          bind: () => ({
            first: () => queryResponses['category'] ?? null,
            all: () => ({ results: queryResponses['categories'] ?? [] }),
          }),
        };
      }
      if (q.includes('insert') || q.includes('update') || q.includes('delete')) {
        return { bind: () => ({ run: () => ({ success: true, meta: { changes: queryResponses['__changes__'] ?? 1, last_row_id: 1 } }) }) };
      }
      return {
        bind: () => ({ first: () => null, all: () => ({ results: [] }), run: () => ({ success: true, meta: {} }) }),
      };
    },
    exec: async (sql: string) => { /* noop for mock */ },
    batch: async (stmts: any[]) => ({ results: stmts.map(() => ({})) }),
  } as D1Database;
}

/** Singleton store for KV — persists across app.request() calls within same test (needed for rate limiting) */
let _sharedKVStore: Record<string, { value: string | null; metadata: any; expiration?: number }> = {};

export function resetSharedKV() {
  _sharedKVStore = {};
}

/** @deprecated alias for resetSharedKV */
export const resetGlobalKV = resetSharedKV;

export function buildMockKV(store?: Record<string, { value: string | null; metadata: any; expiration?: number }>): KVNamespace {
  const kvStore = store ?? _sharedKVStore;
  if (!store) _sharedKVStore = kvStore;
  return {
    get: async (key: string, _type?: string) => {
      const entry = kvStore[key];
      if (!entry) return null;
      if (_type === 'json') {
        try { return JSON.parse(entry.value ?? 'null'); }
        catch { return null; }
      }
      return entry.value ?? null;
    },
    put: async (key: string, value: string | object, _options?: { expirationTtl?: number }) => {
      const str = typeof value === 'string' ? value : JSON.stringify(value);
      kvStore[key] = { value: str, metadata: null };
    },
    delete: async (key: string) => { delete kvStore[key]; },
    getWithMetadata: async (key: string) => {
      const entry = kvStore[key];
      return { value: entry?.value ?? null, metadata: entry?.metadata ?? null };
    },
    list: async () => ({ keys: Object.keys(kvStore).map(k => ({ name: k })), list_complete: true }),
    getExpirations: async (keys: string[]) => keys.map(k => kvStore[k]?.expiration ?? 0),
    _store: kvStore,
  } as unknown as KVNamespace;
}

export function buildMockR2(): R2Bucket {
  return {
    head: async (_key: string) => null,
    get: async (_key: string) => null,
    put: async (_key: string, _value: BodyInit | null, _options?: any) => ({} as any),
    delete: async (_keys: string | string[]) => { /* noop */ },
    list: async (_opts?: any) => ({ objects: [], list_complete: true }),
  } as unknown as R2Bucket;
}

// Pre-initialize real DB lazily on first use
let _realDb: D1Database | null = null;
let _closeDb: (() => void) | null = null;

// Lazy sync initialization — uses createRequire with absolute path to real-db.ts
function ensureRealDb(): D1Database {
  if (_realDb) return _realDb;
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const { createRequire } = require('module');
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const { fileURLToPath } = require('url');
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const { dirname, resolve } = require('path');
  // __filename and __dirname are available in Vitest Node environment
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const { createRealDatabase, closeDb } = createRequire(resolve(__dirname, 'real-db.ts'))('./real-db.ts');
  _closeDb = closeDb;
  _realDb = createRealDatabase();
  return _realDb;
}

function getRealDb(): D1Database {
  if (!_realDb) {
    return ensureRealDb();
  }
  return _realDb;
}

/** Pre-init real DB — call this before first withEnv(useRealDb: true) */
export function initRealDb(): void {
  ensureRealDb();
}

/** Reset real DB between tests */
export function resetRealDb() {
  if (_realDb && _closeDb) {
    _closeDb();
  }
  _realDb = null;
  _closeDb = null;
}

/** Wrap app.fetch() so c.env is always injected from real dev.db or mocks.
 * Pass `useRealDb: true` in extraEnv to use the real dev.db.
 * If useRealDb: true, DB must be pre-initialized via initRealDb() first.
 * Pass `mountRateLimiter: true` to also mount the rate limit middleware. */
export function withEnv<T extends Hono>(app: T, extraEnv: MockEnv = {}): T {
  const originalFetch = app.fetch.bind(app) as any;
  const env: Record<string, any> = { ...extraEnv };

  if (extraEnv.useRealDb) {
    // DB must already be initialized — call initRealDb() before this
    if (!_realDb) {
      throw new Error('initRealDb() must be called and awaited before withEnv({ useRealDb: true }).');
    }
    env.DB = _realDb;
  } else if (!env.DB) {
    env.DB = buildMockDB();
  }
  if (!env.RATE_LIMIT) env.RATE_LIMIT = buildMockKV();
  if (!env.IMAGES) env.IMAGES = buildMockR2();

  // Override fetch so c.env gets the correct bindings
  (app as any).fetch = (request: Request, requestEnv?: Record<string, any>, executionCtx?: ExecutionContext) => {
    const mergedEnv: Record<string, any> = { ...env, ...requestEnv };
    return originalFetch(request, mergedEnv, executionCtx);
  };

  // Also override request() since some tests call it directly
  const originalRequest = app.request.bind(app) as any;
  (app as any).request = (path: string, options?: RequestInit) => {
    // request() internally calls fetch(), which we've overridden above
    return originalRequest(path, options);
  };

  return app;
}

/** Convenience: create a Hono app wired to the real dev.db */
export function createTestApp(extraEnv: MockEnv = {}): Hono {
  return withEnv(new Hono(), { useRealDb: true, ...extraEnv });
}
