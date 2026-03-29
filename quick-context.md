# Swiss Directory MVP — Quick Context
_Generated: 2026-03-29T09:32:00.000000 | mode: gated | status: active_

## Status
- Project ID: `swiss-directory`
- Mode: `gated`
- Status: active
- Tasks: 29 total, 20 done, 9 planned (phase-5)
- Next: phase-5 (all 9 tasks in DB, pending gate pass)

## Phases & Gates
- ✅ phase-1: passed (at 2026-03-28 11:05:00)
- ✅ phase-1-fix: passed (at 2026-03-28 11:05:00)
- ✅ phase-2: passed (at 2026-03-28 11:05:00)
- ✅ phase-3: passed (at 2026-03-28 11:05:00)
- ✅ phase-4: passed (at 2026-03-29 13:23:00)
- ⬜ phase-5: pending — 9 tasks in DB awaiting phase-4 gate pass

## Tasks
- ✅ `sd-api-1` [phase-1] Priya: Hono.js Worker: GET/POST /listings, GET /listings/:id, search (canton+trade filter), reviews CRUD
- ✅ `sd-db-1` [phase-1] Felix: D1 schema migrations applied, R2 key naming convention documented, photo_keys storage confirmed
- ✅ `sd-fe-1` [phase-1] Jonas: React/Vite: homepage, search results, listing detail, language switcher (DE/FR/IT), mobile responsive, Schema.org markup
- ✅ `sd-infra-1` [phase-1] Vera: Cloudflare Pages + Workers (Hono.js) + D1 + R2 + domain configured. wrangler.toml + GitHub Actions CI/CD
- ✅ `sd-qa-tests` [phase-1-fix] Quinn: Write EXECUTABLE tests targeting 90% coverage. Unit tests + integration tests + e2e Playwright tests. Every CRITICAL and HIGH bug from security-review.md must have a regression test.
- ✅ `sd-sec-fix-1` [phase-1-fix] Priya: SECURITY FIXES: JWT auth middleware on all protected routes. DELETE /listings/:id with cascade. POST /api/leads, PUT /reviews/:id/response, POST /auth/password-reset, POST /upload-url, GET /account/data-export
- ✅ `sd-sec-fix-2` [phase-1-fix] Priya: RATE LIMITING: Implement KV namespace for rate limiting. Add to wrangler.toml. Apply 100/min anonymous, 1000/min authenticated, 10/hour lead submission
- ✅ `sd-sec-fix-3` [phase-1-fix] Jonas: XSS FIX: Remove dangerouslySetInnerHTML from business_name in JSON-LD. Use React text content or sanitize with DOMPurify. Add nDSG consent checkboxes to lead form and review form
- ✅ `sd-sec-fix-4` [phase-1-fix] Felix: SCHEMA RECONCILIATION: Confirm listings table (not businesses), listing_id FK naming, consent_records table for nDSG, erasure_queue table
- ✅ `sd-sec-fix-5` [phase-1-fix] Priya: STRIPE + nDSG: Stripe webhook handler with idempotency (stripe_events table). Consent records table + consent checks in leads/reviews. Data export endpoint (JSON of all user data). SHA-256 IP hashing in audit log
- ✅ `sd-sec-recheck` [phase-1-fix] Sentinel: RE-REVIEW after security fixes complete. Read all fixed code and verify: (1) Auth middleware actually protects routes, (2) DELETE cascade works, (3) Rate limiting enforced, (4) XSS fixed, (5) Consent stored, (6) Erasure works. For each CRITICAL: confirm FIXED or REOPEN. Report to security-review.md
- ✅ `sd-api-2` [phase-2] Priya: JWT auth endpoints, Stripe webhooks (subscription + lead purchase), CSV import script
- ✅ `sd-fe-2` [phase-2] Jonas: ImageUpload component (dropzone+progress+validation), useUpload hook, provider dashboard
- ✅ `sd-qa-1` [phase-3] Quinn: Test plan: e2e tests for all P0 features, API contract tests, nDSG compliance tests
- ✅ `sd-sec-1` [phase-3] Sentinel: Security review of all specs and implementation, nDSG compliance audit, pre-launch checklist

## Phase 4 Tasks (Launch Preparation)
- ⬜ `sd-db-2` [phase-4] Felix: PRODUCTION DB AUDIT: Analyze D1 query patterns, add indexes for canton+trade search, review R2 key lifecycle, document scale limits
- ⬜ `sd-api-3` [phase-4] Priya: BACKEND PRODUCTION HARDENING: Add GET /health endpoint, graceful shutdown, structured error responses, CORS whitelist, request ID tracing
- ⬜ `sd-fe-3` [phase-4] Jonas: LAUNCH PAGES: About, Contact, Terms, Privacy, cookie consent banner, sitemap.xml, robots.txt, og:image meta tags
- ⬜ `sd-infra-2` [phase-4] Vera: MONITORING & ANALYTICS: Cloudflare Analytics dashboard, error logging to R2, uptime checks + alerts, SLO documentation
- ⬜ `sd-qa-final` [phase-4] Quinn: FINAL REGRESSION SUITE: Execute full test suite against staging, verify all P0 features, nDSG consent flow, Stripe webhooks, produce test report

## Phase 5 Tasks (Launch — planned 2026-03-29)
- ⬜ `sd-seed-1` [phase-5] Felix: SEED DATA: Create realistic seed data script (50 listings for Zurich, HVAC/heat pump trades), sample reviews, provider accounts. Idempotent, document load test volume.
- ✅ `sd-hardening-1` [phase-5] Priya: FINAL HARDENING: Smoke test all endpoints under load. Verify rate limiting holds under burst. Confirm Stripe webhook idempotency with duplicate delivery test. Validate JWT refresh edge cases.
- ⬜ `sd-docs-final` [phase-5] Jonas: FINAL DOCS: README.md (dev setup, deployment, env vars), API docs (Postman/OpenAPI), nDSG compliance docs, ops runbook.
- ⬜ `sd-sec-final` [phase-5] Sentinel: FINAL SECURITY SIGN-OFF: Re-review phase-4 changes, confirm no new attack surface, nDSG consent flows, issue launch approval or blockers.
- ⬜ `sd-launch-1` [phase-5] Vera: LAUNCH: Flip production deployment, verify DNS/SSL/domain, confirm staging==production parity, send launch signal, document post-launch monitoring.
- ⬜ `sd-email-1` [phase-5] Vera: EMAIL DELIVERY: Configure SMTP (SendGrid). Wire email.ts for lead/review notifications. Verify inbox delivery.
- ⬜ `sd-qa-launch` [phase-5] Quinn: PRE-LAUNCH SMOKE TEST: Run full test suite against production. Test P0 paths: search->listing->lead, account->review, Stripe webhook. Produce launch readiness report.
- ⬜ `sd-stripe-final` [phase-5] Priya: STRIPE FINAL: Fix verifyStripeEvent bug. Wire webhook to lead purchase flow. Test payment success/failure end-to-end.
- ⬜ `sd-upload-final` [phase-5] Jonas: IMAGE UPLOAD: Wire live R2 presigned URL flow. Configure R2 CORS. Test full upload client->R2->D1.

## Recent Decisions & Blockers
- 📋 [decision] ✅ Task completed: Cloudflare Pages + Workers (Hono.js) + D1 + R2 + domain configured. wrangler.toml + GitHub Actions CI/
- 📋 [decision] ✅ Task completed: D1 schema migrations applied, R2 key naming convention documented, photo_keys storage confirmed by Fel
- 📋 [decision] ✅ Task completed: Hono.js Worker: GET/POST /listings, GET /listings/:id, search (canton+trade filter), reviews CRUD by P
- 📋 [decision] ✅ Task completed: React/Vite: homepage, search results, listing detail, language switcher (DE/FR/IT), mobile responsive,
- 📋 [decision] ✅ Task completed: Security review of all specs and implementation, nDSG compliance audit, pre-launch checklist by Sentin
- 📋 [decision] ✅ Task completed: Test plan: e2e tests for all P0 features, API contract tests, nDSG compliance tests by Quinn
- 📋 [decision] ✅ Task completed: SECURITY FIXES: JWT auth middleware on all protected routes. DELETE /listings/:id with cascade. POST /
- 📋 [decision] ✅ Task completed: RATE LIMITING: Implement KV namespace for rate limiting. Add to wrangler.toml. Apply 100/min anonymous
- 📋 [decision] ✅ Task completed: XSS FIX: Remove dangerouslySetInnerHTML from business_name in JSON-LD. Use React text content or sanit
- 📋 [decision] ✅ Task completed: SCHEMA RECONCILIATION: Confirm listings table (not businesses), listing_id FK naming, consent_records 

---
_Auto-generated by factory-loop.py_