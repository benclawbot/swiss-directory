# Swiss Directory — Test Suite

## Overview

- **Unit tests** (Vitest): `code/worker/tests/*.test.ts`
- **Bug regression tests**: `code/worker/tests/bug-regression.spec.ts`
- **E2E tests** (Playwright): `code/frontend/tests/e2e/*.spec.ts`

## Running Tests

### Worker Unit Tests

```bash
cd code/worker
npm install
npm run test          # run once
npm run test:watch    # watch mode
npm run test:coverage # with coverage report
```

### Frontend E2E Tests

```bash
cd code/frontend
npm install
npx playwright install --with-deps
npm run test:e2e
```

## Test Files

| File | What It Tests |
|------|-------------|
| `listings.test.ts` | FTS5 search, pagination, canton/trade filtering, invalid canton |
| `auth.test.ts` | JWT RS256 validation, expired token, role-based access |
| `rateLimit.test.ts` | 429 responses, X-RateLimit-* headers, lead/review anti-spam |
| `consent.test.ts` | nDSG Art. 8 consent, IP hashing, marketing consent optional |
| `erasure.test.ts` | nDSG Art. 4 cascade delete, Art. 13 data export |
| `stripe.test.ts` | Webhook idempotency, signature verification, event handling |
| `security.test.ts` | SQL injection, XSS sanitization, security headers |
| `bug-regression.spec.ts` | Regression tests for the 6 CRITICAL bugs (security-review.md) |

## E2E Test Files

| File | What It Tests |
|------|-------------|
| `search.spec.ts` | Search flow, empty results, canton filter |
| `listing-detail.spec.ts` | JSON-LD present, no XSS in business_name |
| `lead-form.spec.ts` | Consent checkboxes required, marketing optional |
| `review-form.spec.ts` | Consent required, validation |
| `auth.spec.ts` | Login, register, password reset |
| `language-switch.spec.ts` | DE/FR/IT language switching |
| `upload.spec.ts` | Presigned URL flow, invalid file rejection |

## Coverage Configuration

- **Threshold**: 90% lines, 90% functions, 90% branches
- **Report**: `code/worker/coverage/index.html`
- **CI**: GitHub Actions fails if coverage drops below 90%

## Bug Regression Tests (BUG-1 through BUG-6)

Each regression test:
1. Reproduces the attack vector
2. Would FAIL before the fix
3. PASSES after the fix

Run regression tests only:
```bash
npm run test -- bug-regression
```
