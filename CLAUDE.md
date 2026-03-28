# CLAUDE.md — Swiss-Directory Project Conventions

## Project Overview

**Swiss-Directory** is a directory of Swiss trades (craftspeople, contractors) with:
- **Backend:** Cloudflare Workers (TypeScript) + D1 SQLite database
- **Frontend:** Cloudflare Pages (SPA with Vite)
- **Auth:** JWT RS256 — `AUTH_JWT_PRIVATE_KEY` set via `wrangler secret put`
- **Repository:** `.github/workflows/` contains all CI/CD pipelines

## Deployment Conventions

### Worker
- **ALWAYS** `npm install` in `worker/` directory — NOT global wrangler
- Run migrations with `npx wrangler d1 migrations apply` (in worker/ dir)
- Deploy with `npx wrangler deploy --name swiss-directory-api` (in worker/ dir)

### Frontend
- **Smoke tests MUST use Playwright browser** (NOT curl)
- See `frontend/TESTING.md` for Playwright test conventions
- SPA routing requires `_routes.json` at frontend root for Cloudflare Pages

## Authentication

- JWT RS256 — private key set via:
  ```bash
  echo "$PRIVATE_KEY" | wrangler secret put AUTH_JWT_PRIVATE_KEY --name swiss-directory-api
  ```
- **Use pipe `|` not heredoc `<<<`** for `wrangler secret put` in CI

## CI/CD

- All workflows live in `.github/workflows/`
- Workflow edits must contain `[agent-delegated]` in commit message (pre-commit hook enforced)
- Key workflows:
  - `deploy-worker.yml` — deploys Cloudflare Worker + D1 migrations
  - `deploy-frontend.yml` — builds and deploys Pages frontend + Playwright smoke tests
  - `auth-fix.yml` — one-time JWT secret provisioning

## Key Agents

| Agent | Role |
|-------|------|
| **Vera** | DevOps — workflow maintenance, CI/CD, infrastructure |
| **Quinn** | QA — smoke tests, test conventions, acceptance criteria |
| **Jonas** | Frontend — Vite, Pages, SPA routing, UI |
| **Priya** | Backend — Workers, D1, auth, API design |

## Agent Conventions

For full delegation and workflow conventions, see: `/home/thomas/Dropbox/AGENTS.md`
