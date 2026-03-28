# Worker Deployment Guide

Canonical deployment guide for the Swiss-Directory Cloudflare Worker.

## Prerequisites

- **Node.js 20** (use `nvm use 20` or set via `node-version: '20'` in CI)
- **wrangler v3** — use via `npx wrangler` or local `npm install` in the `worker/` directory
- **DO NOT** run `npm install -g wrangler` — this installs a global version that may conflict with the project's pinned version in `package.json`

## Deployment Steps

### 1. Install dependencies

```bash
cd worker
npm install
```

This installs wrangler and all project dependencies locally (as defined in `package.json`).

### 2. Apply D1 migrations

```bash
npx wrangler d1 migrations apply swiss-directory --remote
```

Run this after any schema change to sync the remote D1 database.

### 3. Deploy

```bash
npx wrangler deploy --name swiss-directory-api
```

Or with the Cloudflare Wrangler action in CI (see `.github/workflows/deploy-worker.yml`).

## Smoke Test Commands

After deployment, verify the worker is responding:

```bash
# Health check — expect JSON response
curl -sf https://swiss-directory-api.benclawbot.workers.dev/health

# List one listing — expect JSON with "items" key
curl -sf "https://swiss-directory-api.benclawbot.workers.dev/listings?limit=1" | grep -q '"items"'

# Register a test user
curl -s -X POST https://swiss-directory-api.benclawbot.workers.dev/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{"email":"test@example.com","password":"Test1234!"}'

# Login
curl -s -X POST https://swiss-directory-api.benclawbot.workers.dev/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"test@example.com","password":"Test1234!"}'
```

## Common Mistakes

### ❌ `npm install -g wrangler`

This installs wrangler globally, bypassing the version pinned in `package.json`. This can cause:
- Version mismatches in CI vs local
- Unexpected behavior with features used in this project

**Fix:** Always use `npx wrangler` or run `npm install` (without `-g`) in the `worker/` directory.

### ❌ Skipping migrations

If you deploy schema changes without running migrations, the D1 database will be out of sync and queries will fail.

**Fix:** Always run `npx wrangler d1 migrations apply swiss-directory --remote` before deploying after a schema change.

### ❌ Deploying without waiting for prior deployment to complete

Cloudflare Workers can take a few seconds to propagate. Hitting the endpoint immediately may return 104 (connection reset).

**Fix:** Add a `sleep 5` before smoke testing after deployment.
