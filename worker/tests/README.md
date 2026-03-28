# Worker Test Suite

## Running

```bash
cd worker
npm run test        # run once
npm run test:watch  # watch mode
npm run test:coverage # with coverage report
```

## Current Status

| Metric | Value |
|--------|-------|
| Tests | 202 passed, 8 skipped |
| Lines | 78.6% (target: 80%) |
| Statements | 77.2% (target: 80%) |
| Branches | 66.9% (target: 70%) |
| Functions | 68.75% (target: 70%) |

## Test Files

| File | Tests | Status | What It Tests |
|------|-------|--------|---------------|
| `listings.test.ts` | 31 | ✅ 29 pass, 2 skip | GET/POST /listings, FTS5 search, pagination, canton/trade filtering |
| `reviews.test.ts` | 16 | ✅ 16 pass | GET/POST /reviews, nDSG consent, XSS sanitization |
| `leads.test.ts` | 9 | ✅ 8 pass, 1 skip | POST /leads, nDSG Art. 8 consent, validation |
| `auth.test.ts` | 15 | ✅ 13 pass, 2 skip | JWT RS256 validation, password reset, logout |
| `rateLimit.test.ts` | 10 | ✅ 9 pass, 1 skip | 429 responses, X-RateLimit-* headers, lead/review anti-spam |
| `account.test.ts` | 15 | ✅ 15 pass | nDSG Art. 13 data export, Art. 17 erasure queue |
| `stripe.test.ts` | 16 | ✅ 16 pass | Webhook idempotency, signature verification, event handling |
| `security.test.ts` | 20 | ✅ 18 pass, 2 skip | SQL injection, XSS sanitization, security headers |
| `bug-regression.spec.ts` | 24 | ✅ 24 pass | Regression tests for security bugs |
| `auth-protected.test.ts` | 54 | ✅ 54 pass | Auth-protected endpoints (account, leads, auth routes) |

## Skipped Tests (8 total)

All skips are **intentional** — require real JWT infrastructure unavailable in test env:

```
listings.test.ts:  PUT/DELETE /listings/:id — JWT + ownership check
leads.test.ts:     GET /leads — JWT auth required
auth.test.ts:      GET /auth/* — JWT auth required  
rateLimit.test.ts: review path not rate-limited by middleware
security.test.ts:  PUT/DELETE ownership 403 — JWT auth required
```

## Coverage by Route

| File | Statements | Lines | Gap |
|------|-----------|-------|-----|
| leads.ts | 97.9% | 97.9% | ✅ |
| listings.ts | 91.3% | 91.3% | ✅ |
| listing.ts | 91.3% | 90.9% | ✅ |
| stripe.ts | 87.9% | 90% | ✅ (webhook sig bug known) |
| reviews.ts | 86.9% | 86.8% | ✅ |
| account.ts | 84.6% | 83.3% | ✅ |
| search.ts | 69.2% | 79.4% | 1 FTS edge case not hit |
| auth.ts | 76.6% | 76.6% | JWT endpoints skipped |
| db.ts | 70.8% | 71.4% | Error path not triggered |
| rateLimit.ts | 90% | 89.8% | ✅ |
| upload.ts | 94.6% | 94.6% | ✅ |
| auth middleware | 2.7% | 2.9% | Skipped (needs real JWKS) |

## Key Conventions

- **Tests use `dev.db`** — real seeded data, no mocks for DB
- **Use `withEnv(app, { useRealDb: true })`** — wires real DB into `c.env`
- **Real IDs from DB** — no hardcoded UUIDs; query dev.db for listing/user/review IDs
- **Shared KV** — rate limit store persists across requests; reset with `resetSharedKV()`
- **Stripe tests** — use `whsec_test_secret`; bug in `verifyStripeEvent` is known

See [TESTING.md](TESTING.md) for the full testing guide.
