/**
 * test-app.ts — Shared test utilities for Cloudflare Workers Hono apps
 * Patches app.request() so c.env is always injected (required in Node.js test env)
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
  } as D1Database;
}

/** Singleton store for KV — persists across app.request() calls within same test (needed for rate limiting) */
let _sharedKVStore: Record<string, { value: string | null; metadata: any; expiration?: number }> = {};

export function resetSharedKV() {
  _sharedKVStore = {};
}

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

/** Wrap app.request() so c.env is always injected. Shared KV persists across calls for rate limiting. */
export function withEnv<T extends Hono>(app: T, extraEnv: MockEnv = {}): T {
  const originalRequest = app.request.bind(app);
  const env = { ...extraEnv };
  if (!env.DB) env.DB = buildMockDB();
  if (!env.RATE_LIMIT) env.RATE_LIMIT = buildMockKV();
  // Do NOT inject RATE_LIMIT via request env — let per-test middleware handle it
  (app as unknown as { request: typeof originalRequest }).request = (
    path: string,
    options?: RequestInit
  ) => {
    const { RATE_LIMIT: _rt, ...rest } = env;
    return originalRequest(path, options, {
      DB: env.DB,
      // RATE_LIMIT intentionally omitted — tests must inject via middleware or extraEnv
      ...rest,
    });
  };
  return app;
}

/** Convenience: create a Hono app with env pre-wired */
export function createTestApp(extraEnv: MockEnv = {}): Hono {
  return withEnv(new Hono(), extraEnv);
}
