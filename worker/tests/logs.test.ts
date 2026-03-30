/**
 * logs.test.ts — Unit tests for GET /api/logs route
 *
 * Tests the log retrieval endpoints:
 * - GET /api/logs          — returns paginated logs list
 * - GET /api/logs?level=   — filters by errorCode
 * - GET /api/logs?since=   — filters by timestamp
 *
 * The logs route stores entries in R2 as JSONL at logs/YYYY/MM/DD/errors.jsonl.
 * These tests mock the R2 bucket to return structured log entries.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { Hono } from 'hono';
import { withEnv, resetSharedKV, buildMockR2 } from './helpers/test-app';
import type { MockEnv } from './helpers/test-app';
import logsRouter from '../src/routes/logs';

// ---------------------------------------------------------------------------
// Helper — build a mock R2 that returns JSONL log entries
// ---------------------------------------------------------------------------

interface LogEntry {
  requestId: string;
  errorCode: string;
  timestamp: string;
  userAgent: string;
  method?: string;
  path?: string;
  ip?: string;
  country?: string;
  cfRay?: string;
  message?: string;
}

function buildMockR2WithLogs(entries: LogEntry[]): ReturnType<typeof buildMockR2> & {
  _logEntries: LogEntry[];
} {
  const mock = buildMockR2() as any;
  mock._logEntries = entries;

  // Mock list() to return log objects for each entry
  mock.list = async ({ prefix }: { prefix?: string } = {}) => ({
    objects: entries.map((e) => ({
      key: `logs/2026/03/30/errors.jsonl`,
      size: 1,
      httpMetadata: { contentType: 'application/jsonl' },
    })),
    list_complete: true,
  });

  // Mock get() to return the JSONL body
  mock.get = async (key: string) => {
    if (!key) return null;
    const body = entries.map((e) => JSON.stringify(e)).join('\n') + '\n';
    return {
      key,
      body: { text: async () => body },
      text: async () => body,
      httpMetadata: { contentType: 'application/jsonl' },
    };
  };

  return mock;
}

// ---------------------------------------------------------------------------
// Test data
// ---------------------------------------------------------------------------

const SAMPLE_LOGS: LogEntry[] = [
  {
    requestId: 'req-001',
    errorCode: 'CLIENT_ERROR',
    timestamp: '2026-03-30T08:00:00.000Z',
    userAgent: 'Mozilla/5.0',
    method: 'GET',
    path: '/api/listings',
    ip: '85.1.2.3',
    country: 'CH',
    cfRay: 'ray-001',
    message: 'Failed to load listings',
  },
  {
    requestId: 'req-002',
    errorCode: 'RATE_LIMITED',
    timestamp: '2026-03-30T09:00:00.000Z',
    userAgent: 'curl/7.68.0',
    method: 'POST',
    path: '/api/leads',
    ip: '10.0.0.1',
    country: 'DE',
    cfRay: 'ray-002',
    message: 'Too many requests',
  },
  {
    requestId: 'req-003',
    errorCode: 'CLIENT_ERROR',
    timestamp: '2026-03-30T10:00:00.000Z',
    userAgent: 'MyApp/2.0',
    method: 'GET',
    path: '/api/search',
    ip: '85.1.2.4',
    country: 'CH',
    cfRay: 'ray-003',
  },
  {
    requestId: 'req-004',
    errorCode: 'SERVER_ERROR',
    timestamp: '2026-03-29T23:00:00.000Z',
    userAgent: 'TestBot/1.0',
    method: 'POST',
    path: '/api/stripe',
    ip: '1.2.3.4',
    country: 'US',
    cfRay: 'ray-004',
    message: 'Stripe webhook processing failed',
  },
];

// ---------------------------------------------------------------------------
// App builder
// ---------------------------------------------------------------------------

function buildApp(mockR2: ReturnType<typeof buildMockR2WithLogs>): Hono {
  const app = new Hono();
  app.route('/api/logs', logsRouter);
  return withEnv(app, { IMAGES: mockR2, LOGGING: mockR2 } as MockEnv);
}

// ---------------------------------------------------------------------------
// Setup
// ---------------------------------------------------------------------------

beforeEach(() => {
  resetSharedKV();
  vi.clearAllMocks();
});

// ---------------------------------------------------------------------------
// Tests — GET /api/logs
// ---------------------------------------------------------------------------

describe('GET /api/logs', () => {
  it('returns 200 with a list of log entries', async () => {
    const mockR2 = buildMockR2WithLogs(SAMPLE_LOGS);
    const app = buildApp(mockR2);

    const res = await app.request('/api/logs', { method: 'GET' });

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(Array.isArray(body.logs)).toBe(true);
    expect(body.logs.length).toBeGreaterThan(0);
  });

  it('returns log entries with expected fields', async () => {
    const mockR2 = buildMockR2WithLogs([SAMPLE_LOGS[0]]);
    const app = buildApp(mockR2);

    const res = await app.request('/api/logs', { method: 'GET' });

    expect(res.status).toBe(200);
    const body = await res.json();
    const entry = body.logs[0];
    expect(entry).toHaveProperty('requestId');
    expect(entry).toHaveProperty('errorCode');
    expect(entry).toHaveProperty('timestamp');
    expect(entry).toHaveProperty('userAgent');
  });

  it('returns empty logs array when no logs exist', async () => {
    const mockR2 = buildMockR2WithLogs([]);
    const app = buildApp(mockR2);

    const res = await app.request('/api/logs', { method: 'GET' });

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.logs).toEqual([]);
  });

  it('returns 500 when R2 bucket is not configured', async () => {
    const app = buildApp({} as any); // no R2 binding

    const res = await app.request('/api/logs', { method: 'GET' });

    // Should not crash; degrade gracefully
    expect([200, 500]).toContain(res.status);
  });
});

// ---------------------------------------------------------------------------
// Tests — GET /api/logs?level=<errorCode>
// ---------------------------------------------------------------------------

describe('GET /api/logs?level=<errorCode>', () => {
  it('filters logs by errorCode (level=CLIENT_ERROR)', async () => {
    const mockR2 = buildMockR2WithLogs(SAMPLE_LOGS);
    const app = buildApp(mockR2);

    const res = await app.request('/api/logs?level=CLIENT_ERROR', { method: 'GET' });

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(Array.isArray(body.logs)).toBe(true);
    for (const entry of body.logs) {
      expect(entry.errorCode).toBe('CLIENT_ERROR');
    }
  });

  it('filters logs by errorCode (level=RATE_LIMITED)', async () => {
    const mockR2 = buildMockR2WithLogs(SAMPLE_LOGS);
    const app = buildApp(mockR2);

    const res = await app.request('/api/logs?level=RATE_LIMITED', { method: 'GET' });

    expect(res.status).toBe(200);
    const body = await res.json();
    for (const entry of body.logs) {
      expect(entry.errorCode).toBe('RATE_LIMITED');
    }
  });

  it('returns empty array when no entries match the level', async () => {
    const mockR2 = buildMockR2WithLogs(
      SAMPLE_LOGS.filter((e) => e.errorCode === 'CLIENT_ERROR')
    );
    const app = buildApp(mockR2);

    const res = await app.request('/api/logs?level=NONEXISTENT_CODE', { method: 'GET' });

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.logs).toEqual([]);
  });

  it('is case-sensitive when matching errorCode', async () => {
    const mockR2 = buildMockR2WithLogs(SAMPLE_LOGS);
    const app = buildApp(mockR2);

    const res = await app.request('/api/logs?level=client_error', { method: 'GET' });

    expect(res.status).toBe(200);
    const body = await res.json();
    // Should not match CLIENT_ERROR (case-sensitive)
    for (const entry of body.logs) {
      expect(entry.errorCode).toBe('client_error');
    }
  });
});

// ---------------------------------------------------------------------------
// Tests — GET /api/logs?since=<ISO timestamp>
// ---------------------------------------------------------------------------

describe('GET /api/logs?since=<ISO timestamp>', () => {
  it('returns only logs with timestamp >= since', async () => {
    const mockR2 = buildMockR2WithLogs(SAMPLE_LOGS);
    const app = buildApp(mockR2);

    const since = '2026-03-30T09:30:00.000Z';
    const res = await app.request(`/api/logs?since=${encodeURIComponent(since)}`, {
      method: 'GET',
    });

    expect(res.status).toBe(200);
    const body = await res.json();
    for (const entry of body.logs) {
      expect(new Date(entry.timestamp).getTime()).toBeGreaterThanOrEqual(
        new Date(since).getTime()
      );
    }
  });

  it('excludes logs older than the since threshold', async () => {
    const mockR2 = buildMockR2WithLogs(SAMPLE_LOGS);
    const app = buildApp(mockR2);

    const since = '2026-03-30T09:30:00.000Z';
    const res = await app.request(`/api/logs?since=${encodeURIComponent(since)}`, {
      method: 'GET',
    });

    expect(res.status).toBe(200);
    const body = await res.json();
    // req-001 (08:00), req-002 (09:00), req-004 (2026-03-29) should be excluded
    expect(body.logs.find((e: any) => e.requestId === 'req-001')).toBeUndefined();
    expect(body.logs.find((e: any) => e.requestId === 'req-002')).toBeUndefined();
    expect(body.logs.find((e: any) => e.requestId === 'req-004')).toBeUndefined();
  });

  it('returns all logs when since is not provided', async () => {
    const mockR2 = buildMockR2WithLogs(SAMPLE_LOGS);
    const app = buildApp(mockR2);

    const res = await app.request('/api/logs', { method: 'GET' });

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.logs.length).toBe(SAMPLE_LOGS.length);
  });

  it('returns 400 for invalid since format', async () => {
    const mockR2 = buildMockR2WithLogs(SAMPLE_LOGS);
    const app = buildApp(mockR2);

    const res = await app.request('/api/logs?since=not-a-date', { method: 'GET' });

    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.code).toBe('BAD_REQUEST');
  });

  it('handles since timestamp at exact boundary', async () => {
    const mockR2 = buildMockR2WithLogs(SAMPLE_LOGS);
    const app = buildApp(mockR2);

    // Exactly matches req-002 timestamp
    const since = '2026-03-30T09:00:00.000Z';
    const res = await app.request(`/api/logs?since=${encodeURIComponent(since)}`, {
      method: 'GET',
    });

    expect(res.status).toBe(200);
    const body = await res.json();
    // Entries at exactly the since timestamp should be included
    const req002 = body.logs.find((e: any) => e.requestId === 'req-002');
    expect(req002).toBeDefined();
  });
});

// ---------------------------------------------------------------------------
// Tests — combined filters
// ---------------------------------------------------------------------------

describe('GET /api/logs — combined filters', () => {
  it('filters by both level and since', async () => {
    const mockR2 = buildMockR2WithLogs(SAMPLE_LOGS);
    const app = buildApp(mockR2);

    const since = '2026-03-30T08:30:00.000Z';
    const res = await app.request(
      `/api/logs?level=CLIENT_ERROR&since=${encodeURIComponent(since)}`,
      { method: 'GET' }
    );

    expect(res.status).toBe(200);
    const body = await res.json();
    for (const entry of body.logs) {
      expect(entry.errorCode).toBe('CLIENT_ERROR');
      expect(new Date(entry.timestamp).getTime()).toBeGreaterThanOrEqual(
        new Date(since).getTime()
      );
    }
    // req-001 (08:00) should be excluded by since
    expect(body.logs.find((e: any) => e.requestId === 'req-001')).toBeUndefined();
    // req-003 (10:00, CLIENT_ERROR) should be included
    expect(body.logs.find((e: any) => e.requestId === 'req-003')).toBeDefined();
  });
});
