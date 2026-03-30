/**
 * listing.test.ts — Unit tests for /listings/:id routes (single listing)
 * Uses real dev.db via withEnv(app, { useRealDb: true })
 *
 * Uses vi.mock to replace jwtAuth at module level, allowing the real
 * listing.ts PUT and DELETE route handlers to execute with auth bypassed.
 */
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { Hono } from 'hono';
import { withEnv, resetSharedKV } from './helpers/test-app';
import listingsRouter from '../src/routes/listings';
import type { MockEnv } from './helpers/test-app';

// ---------------------------------------------------------------------------
// Mock jwtAuth BEFORE importing listing router
// ---------------------------------------------------------------------------
// MOCK_USER_ID is a real business user from dev.db seed who owns listings
const MOCK_USER_ID = '92e735ca-204f-401d-8ffe-b1632882840e';  // Sandra Müller (business)
const OWNED_LISTING_ID = 'fac3b20e-c35e-4e09-9cb1-ca03ef5c2d33';  // owned by MOCK_USER
const NON_OWNED_LISTING_ID = '46a6591d-4918-4c08-9955-cf90c51070e4'; // owned by a different user (Reto Brunner)

const mockUser = { sub: MOCK_USER_ID, role: 'provider', email: 'owner_7@swisstrades-placeholder.ch', tier: 'free', iat: 0 };
vi.mock('../src/middleware/auth', () => ({
  jwtAuth: () => async (c: any, next: () => Promise<void>) => {
    c.set('user', mockUser);
    await next();
  },
  optionalAuth: () => async (c: any, next: () => Promise<void>) => { await next(); },
}));

import listingRouter from '../src/routes/listing';

beforeEach(() => {
  resetSharedKV();
});

// ---------------------------------------------------------------------------
// Helper: build app with both listing (/:id, PUT, DELETE) and listings (GET /)
// ---------------------------------------------------------------------------
function buildApp(extraEnv: MockEnv = {}) {
  const app = new Hono();
  app.route('/listings', listingsRouter);  // GET / (list all)
  app.route('/listings', listingRouter);  // GET /:id, PUT /:id, DELETE /:id
  return withEnv(app, { useRealDb: true, ...extraEnv });
}

// ---------------------------------------------------------------------------
// GET /listings/:id — public (no auth)
// ---------------------------------------------------------------------------
describe('GET /listings/:id — Get Single Listing (Public)', () => {
  it('returns 200 for a valid listing id', async () => {
    const app = buildApp();
    const res = await app.request(`/listings/${OWNED_LISTING_ID}`);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.id).toBe(OWNED_LISTING_ID);
    expect(body.business_name).toBeDefined();
  });

  it('returns 404 for non-existent listing id', async () => {
    const app = buildApp();
    const res = await app.request('/listings/00000000-0000-0000-0000-000000000000');
    expect(res.status).toBe(404);
    const body = await res.json();
    expect(body.code).toBe('NOT_FOUND');
  });

  it('returns average_rating as float', async () => {
    const app = buildApp();
    const res = await app.request(`/listings/${OWNED_LISTING_ID}`);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(typeof body.average_rating).toBe('number');
  });

  it('returns photos as parsed array', async () => {
    const app = buildApp();
    const res = await app.request(`/listings/${OWNED_LISTING_ID}`);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(Array.isArray(body.photos)).toBe(true);
  });

  it('returns description fields (de/fr/it)', async () => {
    const app = buildApp();
    const res = await app.request(`/listings/${OWNED_LISTING_ID}`);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toHaveProperty('description_de');
    expect(body).toHaveProperty('description_fr');
    expect(body).toHaveProperty('description_it');
  });

  it('returns is_active = true for active listings', async () => {
    const app = buildApp();
    const res = await app.request(`/listings/${OWNED_LISTING_ID}`);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.is_active).toBe(true);
  });

  it('returns languages as parsed JSON array', async () => {
    const app = buildApp();
    const res = await app.request(`/listings/${OWNED_LISTING_ID}`);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(Array.isArray(body.languages)).toBe(true);
  });

  it('returns certifications as parsed JSON array', async () => {
    const app = buildApp();
    const res = await app.request(`/listings/${OWNED_LISTING_ID}`);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(Array.isArray(body.certifications)).toBe(true);
  });

  it('returns address and contact fields', async () => {
    const app = buildApp();
    const res = await app.request(`/listings/${OWNED_LISTING_ID}`);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toHaveProperty('address');
    expect(body).toHaveProperty('phone');
    expect(body).toHaveProperty('email');
    expect(body).toHaveProperty('city');
    expect(body).toHaveProperty('canton');
    expect(body).toHaveProperty('postal_code');
  });

  it('returns tier and status fields', async () => {
    const app = buildApp();
    const res = await app.request(`/listings/${OWNED_LISTING_ID}`);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toHaveProperty('tier');
    expect(body).toHaveProperty('status');
  });

  it('returns review_count as number', async () => {
    const app = buildApp();
    const res = await app.request(`/listings/${OWNED_LISTING_ID}`);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(typeof body.review_count).toBe('number');
  });
});

// ---------------------------------------------------------------------------
// PUT /listings/:id — Update Listing (auth bypassed via vi.mock)
// Uses a listing owned by the mock user for success cases,
// and a listing NOT owned by the mock user for 403 cases.
// ---------------------------------------------------------------------------
describe('PUT /listings/:id — Update Listing (Auth Bypassed)', () => {
  it('returns 404 for non-existent listing id', async () => {
    const app = buildApp();
    const res = await app.request('/listings/00000000-0000-0000-0000-000000000000', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ business_name: 'New Name' }),
    });
    expect(res.status).toBe(404);
  });

  it('returns 403 when user does not own the listing', async () => {
    const app = buildApp();
    const res = await app.request(`/listings/${NON_OWNED_LISTING_ID}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ business_name: 'Unauthorized Update' }),
    });
    expect(res.status).toBe(403);
    const body = await res.json();
    expect(body.code).toBe('FORBIDDEN');
  });

  it('returns 400 when no fields to update', async () => {
    const app = buildApp();
    const res = await app.request(`/listings/${OWNED_LISTING_ID}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.code).toBe('VALIDATION_ERROR');
  });

  it('returns 200 when updating business_name on owned listing', async () => {
    const app = buildApp();
    const res = await app.request(`/listings/${OWNED_LISTING_ID}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ business_name: 'Updated Business Name' }),
    });
    expect(res.status).toBe(200);
  });

  it('returns 200 when updating description_de field', async () => {
    const app = buildApp();
    const res = await app.request(`/listings/${OWNED_LISTING_ID}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ description_de: 'Neue Beschreibung' }),
    });
    expect(res.status).toBe(200);
  });

  it('returns 200 when updating languages array', async () => {
    const app = buildApp();
    const res = await app.request(`/listings/${OWNED_LISTING_ID}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ languages: ['de', 'fr', 'it'] }),
    });
    expect(res.status).toBe(200);
  });

  it('returns 200 when updating certifications array', async () => {
    const app = buildApp();
    const res = await app.request(`/listings/${OWNED_LISTING_ID}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ certifications: ['SVTI', 'ZVB'] }),
    });
    expect(res.status).toBe(200);
  });

  it('returns 200 when updating multiple fields at once', async () => {
    const app = buildApp();
    const res = await app.request(`/listings/${OWNED_LISTING_ID}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        business_name: 'Multi Update Business',
        city: 'Zürich',
        phone: '+41 79 123 45 67',
      }),
    });
    expect(res.status).toBe(200);
  });
});

// ---------------------------------------------------------------------------
// DELETE /listings/:id — Delete Listing (auth bypassed via vi.mock)
// ---------------------------------------------------------------------------
describe('DELETE /listings/:id — Delete Listing (Auth Bypassed)', () => {
  it('returns 404 for non-existent listing id', async () => {
    const app = buildApp();
    const res = await app.request('/listings/00000000-0000-0000-0000-000000000000', {
      method: 'DELETE',
    });
    expect(res.status).toBe(404);
  });

  it('returns 403 when user does not own the listing', async () => {
    const app = buildApp();
    const res = await app.request(`/listings/${NON_OWNED_LISTING_ID}`, { method: 'DELETE' });
    expect(res.status).toBe(403);
  });
});
