/**
 * consent.test.ts — Unit tests for nDSG consent enforcement
 * Tests: leads/reviews without consent are rejected, consent records are written
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { Hono } from 'hono';
import leadsRouter from '../src/routes/leads';
import reviewsRouter from '../src/routes/reviews';

// ---------------------------------------------------------------------------
// Mock DB helper
// ---------------------------------------------------------------------------
function createMockDB(overrides: {
  listingExists?: boolean;
  insertLead?: { success: boolean };
  insertReview?: { success: boolean };
  insertConsent?: { success: boolean };
  listingOwnerId?: string;
} = {}) {
  return {
    prepare: vi.fn((query: string) => {
      const q = query.toLowerCase();
      if (q.includes('from listings') && q.includes('where')) {
        return {
          bind: () => ({
            first: () =>
              overrides.listingExists !== false
                ? { id: 'listing-1', owner_id: overrides.listingOwnerId ?? 'owner-1', status: 'active' }
                : null,
          }),
        };
      }
      if (q.includes('insert into leads')) {
        return {
          bind: () => ({ run: () => overrides.insertLead ?? { success: true } }),
        };
      }
      if (q.includes('insert into reviews')) {
        return {
          bind: () => ({ run: () => overrides.insertReview ?? { success: true } }),
        };
      }
      if (q.includes('insert into consent_records')) {
        return {
          bind: () => ({ run: () => overrides.insertConsent ?? { success: true } }),
        };
      }
      if (q.includes('select')) {
        return {
          bind: () => ({
            first: () => null,
            all: () => ({ results: [] }),
          }),
        };
      }
      return {
        bind: () => ({ run: () => ({ success: true }), first: () => null, all: () => ({ results: [] }) }),
      };
    }),
  } as unknown as import('@cloudflare/workers-types').D1Database;
}

// ---------------------------------------------------------------------------
// Helper: build Hono app with leads router
// ---------------------------------------------------------------------------
function buildLeadsApp(mockDB: import('@cloudflare/workers-types').D1Database) {
  const app = new Hono();
  app.route('/leads', leadsRouter);
  return app;
}

function buildReviewsApp(mockDB: import('@cloudflare/workers-types').D1Database) {
  const app = new Hono();
  app.route('/reviews', reviewsRouter);
  return app;
}

// ---------------------------------------------------------------------------
// nDSG Consent Tests — Leads
// ---------------------------------------------------------------------------
describe('nDSG Consent — Lead Form (nDSG Art. 8)', () => {
  it('nDSG-CONSENT-001: marketing consent is optional — form submits without it', async () => {
    const mockDB = createMockDB({ listingExists: true, insertLead: { success: true } });
    const app = buildLeadsApp(mockDB);

    const res = await app.request('/leads', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        listing_id: 'listing-1',
        customer_name: 'Peter Meier',
        customer_email: 'peter@email.ch',
        project_type: 'repair',
        message: 'Ich brauche dringend Hilfe, meine Heizung ist kaputt.',
        marketing_consent: false, // explicitly false
      }),
    });

    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.marketing_consent).toBe(false);
  });

  it('nDSG-CONSENT-002: marketing consent true is recorded when granted', async () => {
    const mockDB = createMockDB({ listingExists: true, insertLead: { success: true } });
    const app = buildLeadsApp(mockDB);

    const res = await app.request('/leads', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        listing_id: 'listing-1',
        customer_name: 'Peter Meier',
        customer_email: 'peter@email.ch',
        project_type: 'repair',
        message: 'Ich brauche dringend Hilfe, meine Heizung ist kaputt.',
        marketing_consent: true,
      }),
    });

    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.marketing_consent).toBe(true);

    // Verify consent record was written
    const prepare = mockDB.prepare as ReturnType<typeof vi.fn>;
    const consentCall = prepare.mock.calls.find(([q]) => (q as string).includes('insert into consent_records'));
    expect(consentCall).toBeDefined();
  });

  it('API-LEAD-CREATE-002: missing customer_name returns 400', async () => {
    const mockDB = createMockDB({ listingExists: true });
    const app = buildLeadsApp(mockDB);

    const res = await app.request('/leads', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        listing_id: 'listing-1',
        customer_email: 'peter@email.ch',
        project_type: 'repair',
        message: 'A very long message that is definitely more than 10 characters.',
      }),
    });

    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.code).toBe('VALIDATION_ERROR');
  });

  it('API-LEAD-CREATE-003: invalid email format returns 400', async () => {
    const mockDB = createMockDB({ listingExists: true });
    const app = buildLeadsApp(mockDB);

    const res = await app.request('/leads', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        listing_id: 'listing-1',
        customer_name: 'Peter Meier',
        customer_email: 'not-an-email',
        project_type: 'repair',
        message: 'A very long message that is definitely more than 10 characters.',
      }),
    });

    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.code).toBe('VALIDATION_ERROR');
  });

  it('API-LEAD-CREATE-006: non-existent listing returns 404', async () => {
    const mockDB = createMockDB({ listingExists: false });
    const app = buildLeadsApp(mockDB);

    const res = await app.request('/leads', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        listing_id: 'nonexistent-listing',
        customer_name: 'Peter Meier',
        customer_email: 'peter@email.ch',
        project_type: 'repair',
        message: 'A very long message that is definitely more than 10 characters.',
      }),
    });

    expect(res.status).toBe(404);
    const body = await res.json();
    expect(body.code).toBe('NOT_FOUND');
  });

  it('API-LEAD-CREATE-008: public lead submission — no auth required', async () => {
    const mockDB = createMockDB({ listingExists: true, insertLead: { success: true } });
    const app = buildLeadsApp(mockDB);

    const res = await app.request('/leads', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        listing_id: 'listing-1',
        customer_name: 'Peter Meier',
        customer_email: 'peter@email.ch',
        project_type: 'repair',
        message: 'A very long message that is definitely more than 10 characters.',
      }),
    });

    expect(res.status).toBe(201);
  });

  it('nDSG: IP is hashed before storage in consent record', async () => {
    const mockDB = createMockDB({ listingExists: true, insertLead: { success: true } });
    const app = buildLeadsApp(mockDB);

    await app.request('/leads', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'CF-Connecting-IP': '82.220.34.1',
      },
      body: JSON.stringify({
        listing_id: 'listing-1',
        customer_name: 'Peter Meier',
        customer_email: 'peter@email.ch',
        project_type: 'repair',
        message: 'A very long message that is definitely more than 10 characters.',
      }),
    });

    // Verify consent record was written with hashed IP
    const prepare = mockDB.prepare as ReturnType<typeof vi.fn>;
    const consentCall = prepare.mock.calls.find(([q]) => (q as string).includes('insert into consent_records'));
    expect(consentCall).toBeDefined();
    // The hashed IP is passed as a bind parameter — verify it's 64 hex chars (SHA-256)
    const bindings = consentCall?.[1] as unknown[];
    const ipBinding = bindings?.[bindings.length - 4]; // ip_address_hash position
    expect(ipBinding).toBeTruthy();
    expect(String(ipBinding).length).toBe(64); // SHA-256 hex
    expect(String(ipBinding)).not.toBe('82.220.34.1'); // not raw IP
  });
});

// ---------------------------------------------------------------------------
// nDSG Consent Tests — Reviews
// ---------------------------------------------------------------------------
describe('nDSG Consent — Reviews (nDSG Art. 8)', () => {
  it('API-REV-CREATE-002: review without publication_consent is rejected with 403', async () => {
    const mockDB = createMockDB({ listingExists: true });
    const app = buildReviewsApp(mockDB);

    const res = await app.request('/reviews', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        listing_id: 'listing-1',
        reviewer_name: 'Hans M.',
        rating: 5,
        text: 'Sehr professionelle Arbeit, schnelle Lieferung und faire Preise!',
        publication_consent: false, // explicitly not granted
      }),
    });

    expect(res.status).toBe(403);
    const body = await res.json();
    expect(body.code).toBe('CONSENT_REQUIRED');
  });

  it('API-REV-CREATE-002b: review with publication_consent=true is accepted', async () => {
    const mockDB = createMockDB({ listingExists: true, insertReview: { success: true } });
    const app = buildReviewsApp(mockDB);

    const res = await app.request('/reviews', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        listing_id: 'listing-1',
        reviewer_name: 'Hans M.',
        rating: 5,
        text: 'Sehr professionelle Arbeit, schnelle Lieferung und faire Preise!',
        publication_consent: true,
      }),
    });

    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.publication_consent).toBe(true);
  });

  it('API-REV-CREATE-006: review text < 10 chars returns 400', async () => {
    const mockDB = createMockDB({ listingExists: true });
    const app = buildReviewsApp(mockDB);

    const res = await app.request('/reviews', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        listing_id: 'listing-1',
        reviewer_name: 'Hans M.',
        rating: 5,
        text: 'Kurz',
        publication_consent: true,
      }),
    });

    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.code).toBe('VALIDATION_ERROR');
  });

  it('API-REV-CREATE-007: missing reviewer_name returns 400', async () => {
    const mockDB = createMockDB({ listingExists: true });
    const app = buildReviewsApp(mockDB);

    const res = await app.request('/reviews', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        listing_id: 'listing-1',
        rating: 5,
        text: 'Sehr professionelle Arbeit, schnelle Lieferung und faire Preise!',
        publication_consent: true,
      }),
    });

    expect(res.status).toBe(400);
  });

  it('API-REV-CREATE-004: rating < 1 returns 400', async () => {
    const mockDB = createMockDB({ listingExists: true });
    const app = buildReviewsApp(mockDB);

    const res = await app.request('/reviews', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        listing_id: 'listing-1',
        reviewer_name: 'Hans M.',
        rating: 0,
        text: 'Sehr professionelle Arbeit, schnelle Lieferung und faire Preise!',
        publication_consent: true,
      }),
    });

    expect(res.status).toBe(400);
  });

  it('API-REV-CREATE-005: rating > 5 returns 400', async () => {
    const mockDB = createMockDB({ listingExists: true });
    const app = buildReviewsApp(mockDB);

    const res = await app.request('/reviews', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        listing_id: 'listing-1',
        reviewer_name: 'Hans M.',
        rating: 6,
        text: 'Sehr professionelle Arbeit, schnelle Lieferung und faire Preise!',
        publication_consent: true,
      }),
    });

    expect(res.status).toBe(400);
  });

  it('nDSG-CONSENT-004: pseudonymous review accepted with name "Anonymous"', async () => {
    const mockDB = createMockDB({ listingExists: true, insertReview: { success: true } });
    const app = buildReviewsApp(mockDB);

    const res = await app.request('/reviews', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        listing_id: 'listing-1',
        reviewer_name: 'Anonymous',
        rating: 4,
        text: 'Gute Arbeit, schnell und professionell. Würde ich weiterempfehlen.',
        publication_consent: true,
      }),
    });

    expect(res.status).toBe(201);
  });

  it('review consent record has hashed IP, not raw', async () => {
    const mockDB = createMockDB({ listingExists: true, insertReview: { success: true } });
    const app = buildReviewsApp(mockDB);

    await app.request('/reviews', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'CF-Connecting-IP': '82.220.34.1',
      },
      body: JSON.stringify({
        listing_id: 'listing-1',
        reviewer_name: 'Hans M.',
        rating: 5,
        text: 'Sehr professionelle Arbeit, schnelle Lieferung und faire Preise!',
        publication_consent: true,
      }),
    });

    const prepare = mockDB.prepare as ReturnType<typeof vi.fn>;
    const consentCall = prepare.mock.calls.find(([q]) => (q as string).includes('insert into consent_records'));
    expect(consentCall).toBeDefined();
    const bindings = consentCall?.[1] as unknown[];
    const ipBinding = bindings?.[bindings.length - 4];
    expect(String(ipBinding)).not.toBe('82.220.34.1'); // not raw
    expect(String(ipBinding)).not.toBe('unknown'); // but also not unknown
  });
});
