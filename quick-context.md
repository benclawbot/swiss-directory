# Swiss Directory — Quick Context

Current Phase | Phase 4: Test Coverage (80% target)

## Active Tasks
- Reach 80% test coverage (listings, leads, reviews, account routes) — In Progress
- Wire Stripe payments (webhook + customer portal)
- Configure SMTP for lead email delivery
- Fix R2 presigned URL + CORS for photo uploads

## Recent Deliverables
- 100 seeded businesses (48 scraped real + 52 generated) in dev.db
- 202 tests pass / 8 skipped (JWT auth endpoints)
- Real dev.db wired to test infra (no more mock data)
- API: GET/POST /listings, /leads, /reviews, /account/data-export, /account/erasure
- Frontend: Search, BusinessPage, LeadForm, ReviewForm, i18n (DE/FR/IT)
- Worker deployed: https://swiss-directory-api.benclawbot.workers.dev
- Frontend deployed: https://swisstrades-ch.pages.dev

## Issues / Blockers
- Stripe webhook not wired to payment flow (handler exists but not integrated)
- SMTP not configured — lead confirmation emails not sent
- R2 bucket needs CORS config for live photo uploads
- Auth middleware 0% coverage (skipped — needs real JWKS in test env)

## Stack
- Frontend: React + Vite (Cloudflare Pages)
- Worker: Hono + Cloudflare Workers + D1 + R2
- DB: SQLite dev.db (200 listings, 126 reviews, 100 users)
- Tests: Vitest + better-sqlite3 (real DB, no mocks)
- i18n: DE / FR / IT

## Team
- Orbit (orchestrator) — coordinating
- Quinn (QA) — test coverage
