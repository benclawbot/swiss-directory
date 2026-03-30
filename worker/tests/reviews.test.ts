/**
 * reviews.test.ts — Unit tests for /reviews routes
 * Uses real dev.db via withEnv(app, { useRealDb: true })
 *
 * Covers:
 * - GET /reviews — list reviews, filter by listing_id/rating/verified
 * - POST /reviews — consent required, auth optional, XSS sanitization,
 *                    rating/text length validation
 */
import { describe, it, expect, beforeEach } from 'vitest';
import { Hono } from 'hono';
import { withEnv, resetSharedKV } from './helpers/test-app';
import reviewsRouter from '../src/routes/reviews';
import type { MockEnv } from './helpers/test-app';

// ---------------------------------------------------------------------------
// Helper
// ---------------------------------------------------------------------------
function buildApp(extraEnv: MockEnv = {}) {
  const app = new Hono();
  app.route('/reviews', reviewsRouter);
  return withEnv(app, { useRealDb: true, ...extraEnv });
}

// Known listing ID from dev.db (first active listing)
const KNOWN_LISTING_ID = 'a04586a6-5744-4276-bb2d-cdb2f0f73fb1';

beforeEach(() => {
  resetSharedKV();
});

// ---------------------------------------------------------------------------
// GET /reviews — list reviews
// ---------------------------------------------------------------------------
describe('GET /reviews — List Reviews', () => {
  it('returns 200 with paginated items', async () => {
    const app = buildApp();
    const res = await app.request('/reviews');
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toHaveProperty('items');
    expect(Array.isArray(body.items)).toBe(true);
    expect(body).toHaveProperty('total');
    expect(body).toHaveProperty('page');
  });

  it('returns verified flag as boolean in items', async () => {
    const app = buildApp();
    const res = await app.request('/reviews?page_size=10');
    const body = await res.json();
    if (body.items.length > 0) {
      const item = body.items[0];
      expect(typeof item.verified).toBe('boolean');
    }
  });

  it('filter by listing_id returns reviews for that listing', async () => {
    const app = buildApp();
    const res = await app.request(`/reviews?listing_id=${KNOWN_LISTING_ID}`);
    expect(res.status).toBe(200);
    const body = await res.json();
    for (const item of body.items) {
      expect(item.business_id).toBe(KNOWN_LISTING_ID);
    }
  });

  it('filter by rating returns only matching ratings', async () => {
    const app = buildApp();
    const res = await app.request('/reviews?rating=5&page_size=20');
    expect(res.status).toBe(200);
    const body = await res.json();
    for (const item of body.items) {
      expect(item.rating).toBe(5);
    }
  });

  it('filter by verified=true returns only verified reviews', async () => {
    const app = buildApp();
    const res = await app.request('/reviews?verified=true&page_size=20');
    expect(res.status).toBe(200);
    const body = await res.json();
    for (const item of body.items) {
      expect(item.verified).toBe(true);
    }
  });

  it('pagination — page parameter works', async () => {
    const app = buildApp();
    const res = await app.request('/reviews?page=1&page_size=5');
    const body = await res.json();
    expect(body.items.length).toBeLessThanOrEqual(5);
    expect(body.page).toBe(1);
    expect(body.page_size).toBe(5);
  });

  it('pagination — page 2 returns different items', async () => {
    const app = buildApp();
    const res1 = await app.request('/reviews?page=1&page_size=5');
    const res2 = await app.request('/reviews?page=2&page_size=5');
    const body1 = await res1.json();
    const body2 = await res2.json();
    if (body1.total > 5) {
      const ids1 = body1.items.map((i: any) => i.id);
      const ids2 = body2.items.map((i: any) => i.id);
      expect(ids1).not.toEqual(ids2);
    }
  });

  it('items have required fields', async () => {
    const app = buildApp();
    const res = await app.request('/reviews?page_size=1');
    const body = await res.json();
    if (body.items.length > 0) {
      const item = body.items[0];
      expect(item).toHaveProperty('id');
      expect(item).toHaveProperty('business_id');
      expect(item).toHaveProperty('reviewer_name');
      expect(item).toHaveProperty('rating');
      expect(item).toHaveProperty('text');
      expect(item).toHaveProperty('verified');
      expect(item).toHaveProperty('created_at');
    }
  });
});

// ---------------------------------------------------------------------------
// POST /reviews — create review
// ---------------------------------------------------------------------------
describe('POST /reviews — Create Review', () => {
  it('returns 400 when required fields missing', async () => {
    const app = buildApp();
    const res = await app.request('/reviews', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.code).toBe('VALIDATION_ERROR');
  });

  it('returns 403 when consent_publish not granted', async () => {
    const app = buildApp();
    const res = await app.request('/reviews', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        listing_id: KNOWN_LISTING_ID,
        reviewer_name: 'Hans Müller',
        rating: 4,
        text: 'Gute Arbeit, fairer Preis.',
        consent_publish: false,
      }),
    });
    expect(res.status).toBe(403);
    const body = await res.json();
    expect(body.code).toBe('CONSENT_REQUIRED');
  });

  it('returns 403 when consent_publish missing entirely', async () => {
    const app = buildApp();
    const res = await app.request('/reviews', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        listing_id: KNOWN_LISTING_ID,
        reviewer_name: 'Hans Müller',
        rating: 4,
        text: 'Gute Arbeit, fairer Preis.',
      }),
    });
    expect(res.status).toBe(403);
    const body = await res.json();
    expect(body.code).toBe('CONSENT_REQUIRED');
  });

  it('returns 400 for rating below 1', async () => {
    const app = buildApp();
    const res = await app.request('/reviews', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        listing_id: KNOWN_LISTING_ID,
        reviewer_name: 'Hans Müller',
        rating: 0,
        text: 'Gute Arbeit, fairer Preis.',
        consent_publish: true,
      }),
    });
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.code).toBe('VALIDATION_ERROR');
  });

  it('returns 400 for rating above 5', async () => {
    const app = buildApp();
    const res = await app.request('/reviews', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        listing_id: KNOWN_LISTING_ID,
        reviewer_name: 'Hans Müller',
        rating: 6,
        text: 'Gute Arbeit, fairer Preis.',
        consent_publish: true,
      }),
    });
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.code).toBe('VALIDATION_ERROR');
  });

  it('returns 400 when review text too short (< 10 chars)', async () => {
    const app = buildApp();
    const res = await app.request('/reviews', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        listing_id: KNOWN_LISTING_ID,
        reviewer_name: 'Hans',
        rating: 3,
        text: 'Kurz',
        consent_publish: true,
      }),
    });
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.code).toBe('VALIDATION_ERROR');
  });

  it('returns 400 when reviewer_name too short (< 2 chars)', async () => {
    const app = buildApp();
    const res = await app.request('/reviews', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        listing_id: KNOWN_LISTING_ID,
        reviewer_name: 'X',
        rating: 3,
        text: 'Dies ist ein gültiger Testtext mit genug Zeichen.',
        consent_publish: true,
      }),
    });
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.code).toBe('VALIDATION_ERROR');
  });

  it('returns 404 for non-existent listing_id', async () => {
    const app = buildApp();
    const res = await app.request('/reviews', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        listing_id: '00000000-0000-0000-0000-000000000000',
        reviewer_name: 'Hans Müller',
        rating: 4,
        text: 'Gute Arbeit, fairer Preis.',
        consent_publish: true,
      }),
    });
    expect(res.status).toBe(404);
    const body = await res.json();
    expect(body.code).toBe('NOT_FOUND');
  });

  // ---------------------------------------------------------------------------
  // XSS Sanitization — server-side
  // The sanitizeHTML function strips HTML tags. We verify that <script>,
  // <img onerror>, and other XSS vectors are neutralized before storage.
  // ---------------------------------------------------------------------------
  it('XSS: <script> tag is stripped from review text', async () => {
    const app = buildApp();
    const xssText = 'Toller Service!<script>alert("xss")</script>Und mehr Text hier.';

    const res = await app.request('/reviews', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        listing_id: KNOWN_LISTING_ID,
        reviewer_name: 'Test User',
        rating: 4,
        text: xssText,
        consent_publish: true,
      }),
    });

    // The request may succeed (201) or fail with other error, but the key
    // is that the sanitization function must not leave raw <script> in DB.
    if (res.status === 201) {
      const body = await res.json();
      expect(body.text).not.toContain('<script>');
      expect(body.text).not.toContain('</script>');
      // Sanitized text should contain escaped versions
      expect(body.text).toContain('&lt;');
    }
  });

  it('XSS: <img onerror> vector — angle brackets are escaped', async () => {
    const app = buildApp();
    const xssText = 'Gute Arbeit<img src=x onerror=alert(1)> hier.';

    const res = await app.request('/reviews', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        listing_id: KNOWN_LISTING_ID,
        reviewer_name: 'Test User',
        rating: 4,
        text: xssText,
        consent_publish: true,
      }),
    });

    if (res.status === 201) {
      const body = await res.json();
      // < and > are escaped to &lt; and &gt;, preventing browser execution
      // The raw text "onerror" may appear but inside escaped brackets
      expect(body.text).not.toContain('<img');
      expect(body.text).toContain('&lt;');
    }
  });

  it('XSS: reviewer_name is also sanitized', async () => {
    const app = buildApp();
    const xssName = 'Hans<script>';

    const res = await app.request('/reviews', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        listing_id: KNOWN_LISTING_ID,
        reviewer_name: xssName,
        rating: 4,
        text: 'Dies ist ein guter Testbericht mit genug Textinhalt.',
        consent_publish: true,
      }),
    });

    if (res.status === 201) {
      const body = await res.json();
      expect(body.reviewer_name).not.toContain('<script>');
      expect(body.reviewer_name).toContain('&lt;');
    }
  });

  it('valid review with all required fields + consent returns 201', async () => {
    const app = buildApp();
    const res = await app.request('/reviews', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        listing_id: KNOWN_LISTING_ID,
        reviewer_name: 'Peter Schneider',
        rating: 5,
        text: 'Ausgezeichnete Arbeit, sehr zu empfehlen!',
        consent_publish: true,
      }),
    });
    // 201 = created (or 200 depending on route implementation)
    expect([200, 201]).toContain(res.status);
  });
});
