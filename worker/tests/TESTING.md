# Testing Guide — Swiss Directory Worker

## Philosophy

Tests hit the **real dev.db** SQLite file. No mocks for data. The real DB is seeded with 100 businesses and 63 reviews — tests use real IDs and real data.

Mocks are only used for:
- Cloudflare bindings (KV, R2) — rate limiting store, image bucket
- External services (Stripe, JWT JWKS)

## Running Tests

```bash
cd worker
npm run test        # run once
npm run test:watch  # watch mode
npm run test:coverage  # with coverage report
```

## Test Infrastructure

### `tests/helpers/test-app.ts`

The key export is `withEnv(app, { useRealDb: true })`.

```typescript
import { withEnv, createTestApp } from './helpers/test-app';

// Create a fresh app wired to real dev.db
const app = withEnv(new Hono(), { useRealDb: true });

// createTestApp is a shortcut for withEnv(new Hono(), { useRealDb: true })
const app2 = createTestApp();
```

`withEnv` also:
- Injects a shared KV mock for rate limiting (persists across requests within a test file)
- Injects a mock R2 bucket
- Sets `STRIPE_WEBHOOK_SECRET` if not provided

### `tests/helpers/real-db.ts`

A D1-compatible wrapper around `better-sqlite3` that reads `worker/dev.db`.

```typescript
import { createRealDatabase } from './tests/helpers/real-db';

const db = createRealDatabase();

// Normal D1 API
const row = await db.prepare('SELECT * FROM listings WHERE trade_type = ?').bind('hvac').first();
const results = await db.prepare('SELECT * FROM listings LIMIT 10').all();
await db.prepare('INSERT INTO listings (...) VALUES (...)').bind(...).run();
```

The DB is initialized once at module load and reused across all tests (test isolation is via row-level data, not DB re-creation).

## Getting Real IDs for Tests

```typescript
// Get a real listing ID from dev.db
const db = createRealDatabase();
const listing = await db.prepare('SELECT id, owner_id FROM listings LIMIT 1').first();
const review = await db.prepare('SELECT id FROM reviews LIMIT 1').first();
const user = await db.prepare("SELECT id FROM users WHERE email LIKE 'owner_%' LIMIT 1").first();
```

Use these real IDs in tests instead of hardcoded fake UUIDs.

## Writing a New Test

```typescript
import { describe, it, expect, beforeEach } from 'vitest';
import { Hono } from 'hono';
import { withEnv } from './helpers/test-app';
import { leadsRouter } from '../../src/routes/leads';

describe('POST /leads', () => {
  let app: Hono;

  beforeEach(() => {
    app = withEnv(new Hono());
    app.route('/leads', leadsRouter);
  });

  it('returns 201 when valid lead is submitted', async () => {
    // Use a real listing ID from dev.db
    const listing = await app.request('/listings?trade_type=hvac&canton=ZH');
    const { results } = await listing.json();
    const realListingId = results[0].id;

    const res = await app.request('/leads', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        listing_id: realListingId,
        customer_name: 'Anna Müller',
        customer_email: 'anna@example.ch',
        project_type: 'repair',
        message: 'Heizung funktioniert nicht.',
        marketing_consent: false,
      }),
    });

    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.id).toBeDefined();
  });

  it('returns 400 when listing_id is missing', async () => {
    const res = await app.request('/leads', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        customer_name: 'Anna Müller',
        customer_email: 'anna@example.ch',
        project_type: 'repair',
        message: 'Heizung kaputt.',
        marketing_consent: false,
      }),
    });
    expect(res.status).toBe(400);
  });
});
```

## Test Patterns

### Auth-Protected Routes (JWT)

Currently skipped in test env — requires real JWKS endpoint. When writing tests for auth-protected routes:

```typescript
// These are skipped with a note:
it.skip('returns 401 without JWT — requires real JWT auth', async () => {
  // Write the test here anyway
  // When auth infra is available in tests, remove the .skip
});
```

### Stripe Webhook Tests

Stripe tests work but hit the mock. Real Stripe signature verification requires a valid `STRIPE_WEBHOOK_SECRET`. Tests use `whsec_test_secret`.

```typescript
// To test a real Stripe event:
// 1. Create a Stripe test webhook payload
// 2. Sign it with the test secret
// 3. POST to /stripe/webhook with Stripe-Signature header
```

**Known issue:** `stripe.ts` has a bug in `verifyStripeEvent` — the payload is signed as `${timestamp}.` (missing payload body). Fix this when Stripe is wired up.

### Rate Limit Tests

Rate limit state persists in a shared KV mock. Clear it between tests with `resetSharedKV()`:

```typescript
import { resetSharedKV } from './helpers/test-app';

beforeEach(() => {
  resetSharedKV();
});
```

### nDSG Consent Tests

Consent tests insert into `consent_records` table. The real DB has this table.

```typescript
it('creates consent record when lead is submitted', async () => {
  const res = await app.request('/leads', { ... });
  expect(res.status).toBe(201);

  // Verify consent was recorded
  const db = createRealDatabase();
  const consent = await db.prepare(
    "SELECT * FROM consent_records WHERE action = 'lead_submit' ORDER BY created_at DESC LIMIT 1"
  ).first();
  expect(consent).not.toBeNull();
});
```

## Coverage Targets

| Metric | Current | Target |
|--------|---------|--------|
| Statements | 77.2% | 80% |
| Branches | 66.9% | 70% |
| Functions | 68.75% | 70% |
| Lines | 78.6% | 80% |

Acceptable uncovered (skipped in CI):
- `auth.ts` middleware: 2.66% — JWT RS256 requires real JWKS in test env
- `stripe.ts`: 90% stmts covered — webhook signature bug is known
- `search.ts`: 69% — some edge cases around FTS query construction

## Adding New Tests

1. Pick a route file in `src/routes/`
2. Get real IDs from dev.db for any entities you create/read
3. Use `withEnv(new Hono(), { useRealDb: true })` + `app.route(...)`
4. Assert on status codes AND response shape
5. For nDSG routes, verify `consent_records` table was written
6. Run `npm run test:coverage` to check you're improving coverage

## What NOT to Mock

- Database queries (use real dev.db)
- Listing IDs, review IDs, user IDs (query from real DB)
- Schema (real schema in `migrations/`)

## CI

GitHub Actions runs `npm run test` on every push. Coverage thresholds are enforced in `vitest.config.ts`.
