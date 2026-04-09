# CLAUDE.md — Swiss-Directory Project Conventions

**👋 If you're an agent working on this project: read this file first, before making any decisions.**

---

## Project Overview

**Swiss-Directory** is a directory of Swiss trades (craftspeople, contractors) with:
- **Backend:** Cloudflare Workers (TypeScript) + D1 SQLite database
- **Frontend:** Cloudflare Pages (SPA with Vite + React)
- **Auth:** JWT RS256 — `AUTH_JWT_PRIVATE_KEY` set via `wrangler secret put`
- **Repository:** `.github/workflows/` contains all CI/CD pipelines

---

## Delegation Rules (CRITICAL)

**ANY task that requires write/build/create → delegate to the appropriate agent.**

- Workflow edits → delegate to **Vera** (DevOps)
- Frontend code changes → delegate to **Jonas** (Frontend)
- Backend/worker changes → delegate to **Priya** (Backend)
- Smoke tests, acceptance criteria → delegate to **Quinn** (QA)
- Only do it yourself if: Thomas explicitly says "do this directly" or it's a read/inspect task for delegation prep

**If in doubt: ask first. Do not assume.**

See also: `/home/thomas/Dropbox/TOOLS.md` (global delegation rule)

---

## Deployment Conventions

### Worker Deployment
- **ALWAYS** `npm install` in `worker/` directory — NOT `npm install -g wrangler`
- Global wrangler (`-g`) is a known failure pattern — use `npx wrangler` or local install
- Run migrations: `npx wrangler d1 migrations apply swiss-directory --remote` (in worker/ dir)
- Deploy: `npx wrangler deploy --name swiss-directory-api` (in worker/ dir)
- Full steps: see `worker/DEPLOY.md`

### Frontend Deployment
- Build: `npm run build` in `frontend/` directory
- Deploy: `npx wrangler pages deploy dist --project-name=swisstrades-ch`
- SPA routing: requires `_routes.json` at frontend root for Cloudflare Pages

---

## Testing Standards (IMPORTANT)

### Frontend Smoke Tests — MUST use Playwright
- **Playwright (browser automation) is required** — NOT curl
- curl only checks HTTP 200, it cannot validate JavaScript rendering or SPA routing
- See `frontend/TESTING.md` for full Playwright smoke test implementation
- Correct: `playwright.chromium.launch()` against live Pages URL
- Wrong: `curl -sf https://swisstrades-ch.pages.dev/route`

### Worker Smoke Tests
- Use `curl` against the deployed worker endpoint (acceptable for API)
- Health check: `curl -sf https://swiss-directory-api.benclawbot.workers.dev/health`
- Always `sleep 5` after deploy before smoke testing

---

## Authentication

- JWT RS256 — private key set via `wrangler secret put`:
  ```bash
  echo "$PRIVATE_KEY" | wrangler secret put AUTH_JWT_PRIVATE_KEY --name swiss-directory-api
  ```
- **Use pipe `|` NOT heredoc `<<<`** — the latter causes shell interpretation issues in CI
- Workers expect a base64url-encoded JWK private key (not raw PEM)

---

## CI/CD

### Workflows

| File | Purpose | Trigger |
|------|---------|---------|
| `deploy-worker.yml` | Deploy Cloudflare Worker + run D1 migrations | Push to `worker/**` |
| `deploy-frontend.yml` | Build + deploy Pages frontend + Playwright smoke tests | Push to `frontend/**` |
| `auth-fix.yml` | One-time JWT secret provisioning + schema fix | Manual (`workflow_dispatch`) |

### Reusable Templates

- `worker-deploy.yml` (reusable workflow) — canonical worker deploy steps
  - Use `workflow_call` to include in other workflows
  - Required secrets: `CLOUDFLARE_API_TOKEN`, `CF_ACCOUNT_ID`

### Workflow Conventions
- Workflow edits must contain `[agent-delegated]` in the commit message
- A pre-commit hook enforces this (flags but does not block commits)
- `npm install` in workflow steps must target the relevant subdirectory (`worker/` or `frontend/`)

---

## Key Agents

| Agent | Role | Primary Files |
|-------|------|---------------|
| **Vera** | DevOps — workflow maintenance, CI/CD, infrastructure | `.github/workflows/` |
| **Quinn** | QA — smoke tests, test conventions, acceptance criteria | `frontend/TESTING.md`, `worker/DEPLOY.md` |
| **Jonas** | Frontend — Vite, Pages, SPA routing, React UI | `frontend/` |
| **Priya** | Backend — Workers, D1, auth, API design | `worker/` |

---

## Key Files

| File | Purpose |
|------|---------|
| `worker/DEPLOY.md` | Canonical worker deployment steps (npx wrangler, not -g) |
| `frontend/TESTING.md` | Playwright smoke test conventions + CI integration |
| `.github/workflows/deploy-worker.yml` | Worker deploy pipeline |
| `.github/workflows/deploy-frontend.yml` | Frontend deploy pipeline + Playwright smoke tests |
| `.github/workflows/worker-deploy.yml` | Reusable worker deploy template (workflow_call) |

---

## Common Mistakes (Avoid These)

1. **`npm install -g wrangler`** — causes deploy failures. Always use `npx wrangler` or local npm install in `worker/`.
2. **`curl` for SPA smoke tests** — doesn't validate JS rendering. Use Playwright.
3. **Heredoc `<<<` for `wrangler secret put`** — use pipe `|` instead.
4. **Committing code you wrote yourself** — delegation rule: delegate write/build/create tasks.

---

For full team context, see: `/home/thomas/Dropbox/AGENTS.md`
