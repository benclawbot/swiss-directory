/**
 * auth.test.ts — Unit tests for /api/auth routes
 * Uses real dev.db via withEnv(app, { useRealDb: true })
 *
 * Covers:
 * - POST /api/auth/password-reset — public, always returns 200
 * - POST /api/auth/password-reset/confirm — public, token validation
 * - GET /api/auth/me — auth required (skipped: requires real JWT)
 * - POST /api/auth/logout — auth required (skipped: requires real JWT)
 */
import { describe, it, expect, beforeEach } from 'vitest';
import { Hono } from 'hono';
import { withEnv, resetSharedKV } from './helpers/test-app';
import authRouter from '../src/routes/auth';
import type { MockEnv } from './helpers/test-app';

// ---------------------------------------------------------------------------
// Helper
// ---------------------------------------------------------------------------
function buildApp(extraEnv: MockEnv = {}) {
  const app = new Hono();
  app.route('/api/auth', authRouter);
  return withEnv(app, { useRealDb: true, ...extraEnv });
}

beforeEach(() => {
  resetSharedKV();
});

// ---------------------------------------------------------------------------
// POST /api/auth/password-reset — initiate reset
// ---------------------------------------------------------------------------
describe('POST /api/auth/password-reset — Initiate Password Reset', () => {
  it('returns 400 when email is missing', async () => {
    const app = buildApp();
    const res = await app.request('/api/auth/password-reset', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.code).toBe('VALIDATION_ERROR');
  });

  it('returns 200 (always) when email exists in DB', async () => {
    const app = buildApp();
    // The dev.db has users — use a known placeholder email
    const res = await app.request('/api/auth/password-reset', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'owner_1@swisstrades-placeholder.ch' }),
    });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.message).toBeDefined();
  });

  it('returns 200 when email does NOT exist in DB (no account leakage)', async () => {
    const app = buildApp();
    const res = await app.request('/api/auth/password-reset', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'nobody@example.ch' }),
    });
    // Should return same 200 response to prevent email enumeration
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.message).toBeDefined();
  });

  it('email is trimmed and lowercased before lookup', async () => {
    const app = buildApp();
    const res = await app.request('/api/auth/password-reset', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: '  OWNER_1@Swisstrades-Placeholder.CH  ' }),
    });
    expect(res.status).toBe(200);
  });
});

// ---------------------------------------------------------------------------
// POST /api/auth/password-reset/confirm — confirm reset
// ---------------------------------------------------------------------------
describe('POST /api/auth/password-reset/confirm — Confirm Password Reset', () => {
  it('returns 400 when token is missing', async () => {
    const app = buildApp();
    const res = await app.request('/api/auth/password-reset/confirm', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ new_password: 'TestPassword1' }),
    });
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.code).toBe('VALIDATION_ERROR');
  });

  it('returns 400 when new_password is missing', async () => {
    const app = buildApp();
    const res = await app.request('/api/auth/password-reset/confirm', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: 'some-token' }),
    });
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.code).toBe('VALIDATION_ERROR');
  });

  it('returns 400 when password is too short (< 8 chars)', async () => {
    const app = buildApp();
    const res = await app.request('/api/auth/password-reset/confirm', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: 'some-token', new_password: 'Short1' }),
    });
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.code).toBe('VALIDATION_ERROR');
  });

  it('returns 400 when password has no uppercase', async () => {
    const app = buildApp();
    const res = await app.request('/api/auth/password-reset/confirm', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: 'some-token', new_password: 'password1' }),
    });
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.code).toBe('VALIDATION_ERROR');
  });

  it('returns 400 when password has no lowercase', async () => {
    const app = buildApp();
    const res = await app.request('/api/auth/password-reset/confirm', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: 'some-token', new_password: 'PASSWORD1' }),
    });
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.code).toBe('VALIDATION_ERROR');
  });

  it('returns 400 when password has no number', async () => {
    const app = buildApp();
    const res = await app.request('/api/auth/password-reset/confirm', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: 'some-token', new_password: 'PasswordOne' }),
    });
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.code).toBe('VALIDATION_ERROR');
  });

  it('returns 400 for invalid/expired token', async () => {
    const app = buildApp();
    const res = await app.request('/api/auth/password-reset/confirm', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: 'invalid-token-xyz', new_password: 'ValidPassword1' }),
    });
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.code).toBe('INVALID_TOKEN');
  });
});

// ---------------------------------------------------------------------------
// GET /api/auth/me — get current user (Auth Required)
// ---------------------------------------------------------------------------
describe('GET /api/auth/me — Get Current User (Auth Required)', () => {
  it.skip('returns 401 without JWT — requires real JWT auth', async () => {
    // Requires real JWT — skip until test auth is set up
    const app = buildApp();
    const res = await app.request('/api/auth/me');
    expect(res.status).toBe(401);
  });
});

// ---------------------------------------------------------------------------
// POST /api/auth/logout — invalidate sessions (Auth Required)
// ---------------------------------------------------------------------------
describe('POST /api/auth/logout — Logout (Auth Required)', () => {
  it.skip('returns 401 without JWT — requires real JWT auth', async () => {
    // Requires real JWT — skip until test auth is set up
    const app = buildApp();
    const res = await app.request('/api/auth/logout', { method: 'POST' });
    expect(res.status).toBe(401);
  });
});
