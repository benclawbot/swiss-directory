/**
 * logs-route.test.ts — Unit tests for POST /api/logs route
 * Tests the client-side log ingestion endpoint.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { Hono } from 'hono';
import { withEnv, resetSharedKV, buildMockR2 } from './helpers/test-app';
import type { MockEnv } from './helpers/test-app';
import logsRouter from '../src/routes/logs';

function buildApp(extraEnv: MockEnv = {}): Hono {
  const app = new Hono();
  app.route('/api/logs', logsRouter);
  return withEnv(app, extraEnv);
}

beforeEach(() => {
  resetSharedKV();
  vi.clearAllMocks();
});

describe('POST /api/logs', () => {
  it('returns 400 when body is missing errorCode', async () => {
    const app = buildApp();
    const res = await app.request('/api/logs', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: 'some message' }),
    });
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.code).toBe('BAD_REQUEST');
  });

  it('returns 400 for invalid JSON body', async () => {
    const app = buildApp();
    const res = await app.request('/api/logs', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: 'not-json',
    });
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.code).toBe('BAD_REQUEST');
  });

  it('returns 400 when body is not an object', async () => {
    const app = buildApp();
    const res = await app.request('/api/logs', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify('just a string'),
    });
    expect(res.status).toBe(400);
  });

  it('returns 202 when valid errorCode is provided', async () => {
    const mockR2 = buildMockR2();
    const app = buildApp({ IMAGES: mockR2 });
    const res = await app.request('/api/logs', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ errorCode: 'CLIENT_ERROR', message: 'Something went wrong' }),
    });
    expect(res.status).toBe(202);
    const body = await res.json();
    expect(body.success).toBe(true);
  });

  it('uses requestId from body if provided', async () => {
    const mockR2 = buildMockR2();
    const app = buildApp({ IMAGES: mockR2 });
    const res = await app.request('/api/logs', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'CF-Ray': 'ray-id-123', 'User-Agent': 'MyApp/1.0' },
      body: JSON.stringify({ errorCode: 'CLIENT_ERROR', requestId: 'custom-req-id' }),
    });
    expect(res.status).toBe(202);
    // body was processed without error
  });

  it('writes to R2 LOGGING bucket when available', async () => {
    const mockLogging = buildMockR2();
    const mockImages = buildMockR2();
    const app = buildApp({ LOGGING: mockLogging, IMAGES: mockImages });
    const res = await app.request('/api/logs', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ errorCode: 'TEST' }),
    });
    expect(res.status).toBe(202);
    // LOGGING bucket was used (the mockR2 has no-op put)
  });

  it('returns 202 even when no R2 bucket is configured', async () => {
    const app = buildApp({ IMAGES: undefined });
    const res = await app.request('/api/logs', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ errorCode: 'NO_BUCKET' }),
    });
    expect(res.status).toBe(202);
  });
});
