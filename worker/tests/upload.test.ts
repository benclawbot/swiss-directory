/**
 * upload.test.ts — Unit tests for /api/upload routes
 * Tests R2 presigned URL generation for photo uploads.
 *
 * Uses vi.mock to replace jwtAuth at module level, allowing the real
 * upload.ts route handlers to execute with auth bypassed.
 */
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { Hono } from 'hono';
import { withEnv, resetSharedKV } from './helpers/test-app';
import type { MockEnv } from './helpers/test-app';

// ---------------------------------------------------------------------------
// Mock jwtAuth BEFORE importing upload router
// This must be at module level and hoisted by Vitest
// ---------------------------------------------------------------------------
const mockUser = { sub: 'test-user-001', role: 'provider', email: 'test@swisstrades-placeholder.ch', tier: 'free', iat: 0 };
vi.mock('../src/middleware/auth', () => ({
  jwtAuth: () => async (c: any, next: () => Promise<void>) => {
    c.set('user', mockUser);
    await next();
  },
  optionalAuth: () => async (c: any, next: () => Promise<void>) => { await next(); },
}));

// ---------------------------------------------------------------------------
// Now import the real upload router (with mocked jwtAuth)
// ---------------------------------------------------------------------------
import uploadRouter from '../src/routes/upload';

// ---------------------------------------------------------------------------
// Mock R2
// ---------------------------------------------------------------------------
function buildMockR2() {
  return {
    head: async () => null,
    get: async () => null,
    put: async () => ({}),
    delete: async () => {},
    list: async () => ({ objects: [], list_complete: true }),
    createPresignedPutUrl: async (key: string, opts?: { expirationTime?: number }) =>
      `https://mock-r2.example.com/put/${encodeURIComponent(key)}?expires=${opts?.expirationTime ?? 300000}`,
    createPresignedGetUrl: async (key: string, opts?: { expirationTime?: number }) =>
      `https://mock-r2.example.com/get/${encodeURIComponent(key)}?expires=${opts?.expirationTime ?? 3600000}`,
  };
}

// ---------------------------------------------------------------------------
// Build test app
// ---------------------------------------------------------------------------
function buildApp(extraEnv: Record<string, any> = {}) {
  const app = new Hono();
  app.route('/api/upload', uploadRouter);
  return withEnv(app, { useRealDb: true, IMAGES: buildMockR2() as any, ...extraEnv });
}

beforeEach(() => {
  resetSharedKV();
});

// ---------------------------------------------------------------------------
// POST /api/upload/url — Generate Presigned PUT URL (auth bypassed via vi.mock)
// ---------------------------------------------------------------------------
describe('POST /api/upload/url — Generate Presigned PUT URL', () => {
  it('returns 400 when filename is missing', async () => {
    const app = buildApp();
    const res = await app.request('/api/upload/url', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content_type: 'image/jpeg' }),
    });
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.code).toBe('VALIDATION_ERROR');
  });

  it('returns 400 when content_type is missing', async () => {
    const app = buildApp();
    const res = await app.request('/api/upload/url', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ filename: 'photo.jpg' }),
    });
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.code).toBe('VALIDATION_ERROR');
  });

  it('returns 400 for disallowed content type (application/pdf)', async () => {
    const app = buildApp();
    const res = await app.request('/api/upload/url', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ filename: 'doc.pdf', content_type: 'application/pdf' }),
    });
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.code).toBe('VALIDATION_ERROR');
  });

  it('returns 400 for disallowed content type (image/gif)', async () => {
    const app = buildApp();
    const res = await app.request('/api/upload/url', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ filename: 'photo.gif', content_type: 'image/gif' }),
    });
    expect(res.status).toBe(400);
  });

  it('returns 400 for disallowed content type (text/plain)', async () => {
    const app = buildApp();
    const res = await app.request('/api/upload/url', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ filename: 'readme.txt', content_type: 'text/plain' }),
    });
    expect(res.status).toBe(400);
  });

  it('returns 200 with presigned URL for valid JPEG upload', async () => {
    const app = buildApp();
    const res = await app.request('/api/upload/url', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ filename: 'photo.jpg', content_type: 'image/jpeg' }),
    });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.upload_url).toBeDefined();
    expect(body.key).toMatch(/^listings\//);
    expect(body.expires_in_seconds).toBe(300);
  });

  it('returns 200 with presigned URL for valid PNG upload', async () => {
    const app = buildApp();
    const res = await app.request('/api/upload/url', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ filename: 'logo.png', content_type: 'image/png' }),
    });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.key).toMatch(/\.png$/);
  });

  it('returns 200 with presigned URL for valid WebP upload', async () => {
    const app = buildApp();
    const res = await app.request('/api/upload/url', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ filename: 'hero.webp', content_type: 'image/webp' }),
    });
    expect(res.status).toBe(200);
  });

  it('returns 404 when listing_id is provided but listing not found', async () => {
    const app = buildApp();
    const res = await app.request('/api/upload/url', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ filename: 'photo.jpg', content_type: 'image/jpeg', listing_id: 'non-existent-id' }),
    });
    // listing lookup returns null → 404
    expect(res.status).toBe(404);
  });

  it('returns 403 when listing_id provided but user does not own it', async () => {
    const app = buildApp();
    // Use a real active listing ID from dev.db (owner is not test-user-001)
    const res = await app.request('/api/upload/url', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ filename: 'photo.jpg', content_type: 'image/jpeg', listing_id: '34c4331b-a657-498b-b068-6aac688b860d' }),
    });
    expect(res.status).toBe(403);
  });

  it('returns 200 without listing_id (upload to user directory)', async () => {
    const app = buildApp();
    const res = await app.request('/api/upload/url', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ filename: 'my-photo.jpg', content_type: 'image/jpeg' }),
    });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.key).toMatch(/^listings\/test-user-001\//);
  });

  it('returns 500 when R2 bucket not configured', async () => {
    const app = buildApp({ IMAGES: undefined });
    const res = await app.request('/api/upload/url', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ filename: 'photo.jpg', content_type: 'image/jpeg' }),
    });
    expect(res.status).toBe(500);
  });
});

// ---------------------------------------------------------------------------
// GET /api/upload/presigned-get — Generate Presigned GET URL
// ---------------------------------------------------------------------------
describe('GET /api/upload/presigned-get — Generate Presigned GET URL', () => {

  it('returns 400 when key query parameter is missing', async () => {
    const app = buildApp();
    const res = await app.request('/api/upload/presigned-get');
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.code).toBe('VALIDATION_ERROR');
  });

  it('returns 403 when key does not start with listings/', async () => {
    const app = buildApp();
    const res = await app.request('/api/upload/presigned-get?key=avatars/user-1/photo.jpg');
    expect(res.status).toBe(403);
  });

  it('returns 403 when key is a simple filename (no prefix)', async () => {
    const app = buildApp();
    const res = await app.request('/api/upload/presigned-get?key=photo.jpg');
    expect(res.status).toBe(403);
  });

  it('returns 200 with presigned GET URL for valid listings/ key', async () => {
    const app = buildApp();
    const res = await app.request('/api/upload/presigned-get?key=listings%2F01c3bfbb%2Fphoto.jpg');
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.url).toBeDefined();
    expect(body.key).toBe('listings/01c3bfbb/photo.jpg');
    expect(body.expires_in_seconds).toBe(3600);
  });

  it('returns 200 with presigned GET URL for deeply nested key', async () => {
    const app = buildApp();
    const res = await app.request('/api/upload/presigned-get?key=listings%2F01c3bfbb%2F2026%2F03%2F28%2Fhero.webp');
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.url).toContain('mock-r2.example.com');
    expect(body.expires_in_seconds).toBe(3600);
  });

  it('returns 500 when R2 bucket not configured', async () => {
    const app = buildApp({ IMAGES: undefined });
    const res = await app.request('/api/upload/presigned-get?key=listings%2F01c3bfbb%2Fphoto.jpg');
    expect(res.status).toBe(500);
  });
});
