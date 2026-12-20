<p align="center">
  <img src="assets/project-house-research-hero.webp" alt="Swiss Directory" width="100%" />
</p>

# Swiss Directory

Schweizer Handwerker-Verzeichnis — MVP in progress.

## Quick Start

```bash
# Backend
cd worker && npm install && npm run dev

# Frontend
cd frontend && npm install && npm run dev

# Seed test data
cd .. && python3 scripts/import_seed.py
```

## Architecture

```
frontend/          React + Vite (Cloudflare Pages)
worker/            Cloudflare Worker API (Hono)
  src/routes/      listings, leads, reviews, account, auth, stripe, search
  src/lib/         db (D1), rate limiting, email
  src/middleware/  JWT auth, nDSG consent
  tests/           Vitest unit + integration tests
dev.db             Local SQLite (seeded from scripts/swiss_businesses_seed.csv)
```

## Production Deploy

```bash
# Frontend
cd frontend && npm run deploy

# Worker
cd worker && wrangler deploy
```

## API Endpoints

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| GET | /listings | — | List/search businesses |
| GET | /listings/:id | — | Business detail |
| POST | /listings | JWT | Create listing (business) |
| PUT | /listings/:id | JWT | Update listing (owner) |
| DELETE | /listings/:id | JWT | Delete listing (owner) |
| POST | /leads | — | Submit lead (nDSG consent required) |
| GET | /reviews | — | List reviews |
| POST | /reviews | — | Submit review (nDSG consent required) |
| GET | /account/data-export | JWT | nDSG Art. 13 data export |
| DELETE | /account/erasure | JWT | nDSG Art. 17 erasure request |
| POST | /stripe/webhook | Stripe sig | Stripe events |
| POST | /auth/register | — | Create account |
| POST | /auth/login | — | Get JWT |
| POST | /auth/logout | JWT | Invalidate session |
| GET | /auth/data-export | JWT | Export own data |

## Current MVP Status

### ✅ Built
- Listings CRUD with FTS5 search (trade_type, canton, city, tier filters)
- Lead form with nDSG Art. 8 consent (marketing opt-in)
- Review submission with nDSG consent
- Account data export + erasure request queue
- JWT auth (RS256, JWKS)
- Rate limiting (anonymous 100/min, leads 10/hour, reviews 3/hour)
- nDSG compliance: consent records, cascade delete, erasure queue
- i18n (DE/FR/IT) on frontend
- Cloudflare Pages + Workers + D1 + R2 deployed

### 🔲 Not Yet Integrated
- **Stripe payments** — webhook handler written but not wired to payment flow
- **Email delivery** — `lib/email.ts` template exists, SMTP not configured
- **Image uploads** — R2 presigned URL flow exists, needs live R2 bucket
- **Real JWT auth** — works in production against `auth.swisstrades.ch`, test infra skips JWT endpoints

### Known Gaps
- Stripe webhook `verifyStripeEvent` has a signature bug (timestamp.payload concatenation issue)
- Lead emails not delivered (no SMTP configured)
- Photo upload flow needs live R2 bucket + CORS config
- `auth.ts` middleware has 0% test coverage (skipped — requires real JWKS)

## Test Data

100 seeded businesses in `dev.db`:
- 25 HVAC, 25 plumber, 25 electrician, 25 heat_pump
- ~48 real businesses (scraped from Swiss sites)
- ~52 generated (realistic names, Zürich addresses, valid Swiss phones)
- 63 verified sample reviews

To regenerate: `python3 scripts/scrape_businesses.py --count 25`

## Docs

- [Testing Guide](worker/tests/TESTING.md) — how tests work, write new ones
- [worker/tests/README.md](worker/tests/README.md) — test file inventory
