/**
 * leads-protected.test.ts — Unit tests for /leads GET (protected) route
 * Uses vi.mock to bypass auth so the real leads.ts code is exercised.
 */
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { Hono } from 'hono';
import { withEnv, resetSharedKV } from './helpers/test-app';
import type { MockEnv } from './helpers/test-app';

// ---------------------------------------------------------------------------
// Mock jwtAuth BEFORE importing leads router
// ---------------------------------------------------------------------------
const mockUser = { sub: 'c5885dc3-7174-4ef8-875c-c2ed502baceb', role: 'provider', email: 'owner_7@swisstrades-placeholder.ch', tier: 'free', iat: 0 };
vi.mock('../src/middleware/auth', () => ({
  jwtAuth: () => async (c: any, next: () => Promise<void>) => {
    c.set('user', mockUser);
    await next();
  },
  optionalAuth: () => async (c: any, next: () => Promise<void>) => { await next(); },
}));

import leadsRouter from '../src/routes/leads';

function buildApp(extraEnv: MockEnv = {}) {
  const app = new Hono();
  app.route('/leads', leadsRouter);
  return withEnv(app, { useRealDb: true, ...extraEnv });
}

beforeEach(() => {
  resetSharedKV();
});

describe('GET /leads — List Leads (Auth Bypassed via vi.mock)', () => {
  it('returns 200 with paginated leads array', async () => {
    const app = buildApp();
    const res = await app.request('/leads');
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toHaveProperty('items');
    expect(Array.isArray(body.items)).toBe(true);
    expect(body).toHaveProperty('total');
    expect(body).toHaveProperty('page');
    expect(body).toHaveProperty('page_size');
  });

  it('returns empty items when user has no leads', async () => {
    const app = buildApp();
    const res = await app.request('/leads');
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.total).toBe(0);
    expect(body.items).toHaveLength(0);
  });

  it('pagination — page parameter works', async () => {
    const app = buildApp();
    const res = await app.request('/leads?page=1&page_size=5');
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.items.length).toBeLessThanOrEqual(5);
    expect(body.page).toBe(1);
  });

  it('pagination — page 2 returns different items or same (empty)', async () => {
    const app = buildApp();
    const res = await app.request('/leads?page=2&page_size=5');
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.page).toBe(2);
  });

  it('filter by listing_id query parameter', async () => {
    const app = buildApp();
    const res = await app.request('/leads?listing_id=00000000-0000-0000-0000-000000000000');
    expect(res.status).toBe(200);
    const body = await res.json();
    // Non-existent listing → no leads
    expect(body.items).toHaveLength(0);
  });

  it('filter by status query parameter', async () => {
    const app = buildApp();
    const res = await app.request('/leads?status=pending');
    expect(res.status).toBe(200);
    const body = await res.json();
    // All returned leads should have status = pending
    for (const item of body.items) {
      expect(item.status).toBe('pending');
    }
  });

  it('combined listing_id + status filter', async () => {
    const app = buildApp();
    const res = await app.request('/leads?listing_id=00000000-0000-0000-0000-000000000000&status=pending');
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.items).toHaveLength(0);
  });
});
