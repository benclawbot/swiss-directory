# Swiss-Directory Monitoring & Analytics

> **Owner:** DevOps / Vera
> **Updated:** 2026-03-29
> **Stack:** Cloudflare Pages (frontend) · Cloudflare Workers (API) · D1 · R2

---

## 1. Cloudflare Analytics

Cloudflare Analytics is available for all Cloudflare zones — free and paid plans alike.

### Free Plan (`swisstrades.ch` on Cloudflare Free)

| Feature | Available |
|---|---|
| **Traffic summary** (requests, bandwidth, unique visitors) | ✅ |
| **Top requests, hosts, paths, content types, methods** | ✅ |
| **Security events** (bad browser, captcha verify, blocked, challenge, etc.) | ✅ |
| **Worker subrequests** (Worker code + subrequest metrics) | ✅ |
| **Country-level breakdown** | ✅ |
| **Cache ratio / cache hit rate** | ✅ |
| **Request timeline chart** | ✅ |
| **DNS analytics** | ✅ |
| **Workers Analytics (metrics via `c.trace()`)** | ✅ |
| **Cloudflare Logs (Logpush)** | ❌ (paid) |
| **Cloudflare Logs (raw logs via API)** | ✅ (limited 24h window) |
| **Uptime Checks** | ❌ |
| **Automatic Origin Error Monitoring** | ❌ |

### Paid Plans (Pro / Business / Enterprise)

| Feature | Pro ($20/mo) | Business ($200/mo) |
|---|---|
| **Enhanced analytics** (request timeline at 1min resolution vs 1hr) | ✅ | ✅ |
| **Cloudflare Logs (Logpush to R2/D1/Splunk/etc.)** | ✅ | ✅ |
| **Uptime Checks** | ✅ (10 checks) | ✅ (50 checks) |
| **Automatic Origin Error Monitoring** | ❌ | ✅ |
| **Bot Management** | Basic | ✅ Advanced |

### How to Access

1. Log into [dash.cloudflare.com](https://dash.cloudflare.com)
2. Select **swisstrades.ch**
3. Navigate to **Analytics & Logs**

### Cloudflare Analytics: Free Panel (What We Use)

The free analytics panel provides:

- **Request count** by status code family (2xx, 4xx, 5xx)
- **Worker errors** count (JS exceptions, OOM, CPU timeouts)
- **Bandwidth** served vs origin
- **Cache hit ratio**
- **Top paths / countries / user agents**

**Checking worker errors:**
```
Dashboard → swisstrades.ch → Analytics & Logs → Workers
```
Shows invocation counts, error rates, CPU time, and subrequest breakdowns per Worker.

> **Action:** If `swisstrades-ch.pages.dev` or the Worker shows elevated 5xx rates in Cloudflare Analytics, that's the trigger for an incident.

---

## 2. SLO Definitions

| SLO | Target | Window |
|---|---|---|
| **API availability** (GET /health returns 200) | **99.9%** | Rolling 30-day |
| **API error rate** (5xx responses from Worker) | **< 0.1%** | Rolling 30-day |
| **API p95 latency** (time-to-first-byte) | **< 500ms** | Rolling 7-day |
| **Frontend availability** (pages.dev + swisstrades.ch) | **99.9%** | Rolling 30-day |
| **Search response p95** | **< 800ms** | Rolling 7-day |

### SLI Measurement

- **Availability SLI:** Synthetic uptime check → Cloudflare's own measurement
- **Latency SLI:** Cloudflare Analytics worker latency percentiles (p50, p75, p95, p99)
- **Error rate SLI:** `count(status >= 500) / count(all status)` over the window

All four SLIs can be queried from **Cloudflare Analytics → Workers** (free tier).

---

## 3. Error Budget Policy

### What is an Error Budget?

The error budget is the amount of unreliability we can "afford" before breaching the SLO.

| SLO | Monthly budget (30-day) |
|---|---|
| 99.9% availability | **43.8 minutes** of downtime |
| < 0.1% error rate | **43.8 minutes** of 5xx errors |

### Error Budget Tiers

| Tier | Budget consumed | Action |
|---|---|---|
| 🟢 **Healthy** | 0–50% | Normal operations |
| 🟡 **Warning** | 50–80% | Investigate root cause, post-mortem if > 24h |
| 🔴 **Breach risk** | 80–100% | Immediate incident response; freeze non-critical deploys |
| 🚨 **Breach** | Budget exhausted | All-hands incident; rollback any recent changes |

### Error Budget Reset

Error budgets **do not reset on a schedule** — they are rolling windows. After a breach, the window naturally "heals" as bad data rolls off.

---

## 4. How to Monitor

### 4.1 Cloudflare Analytics Dashboard (Daily Check)

Check these screens **daily** (or via a cron job that screenshots + saves):

```
# Worker-level metrics (error rate, latency)
https://dash.cloudflare.com → swisstrades.ch → Analytics & Logs → Workers

# HTTP status code distribution
Analytics & Logs → Overview

# Cache performance
Analytics & Logs → Cache
```

### 4.2 R2 Error Logs

Structured error logs are written to R2 at:
```
logs/YYYY/MM/DD/errors.jsonl
```

Each line is a JSON object with:
```json
{
  "requestId": "c1234abcd",
  "errorCode": "HTTP_ERROR",
  "timestamp": "2026-03-29T10:00:00.000Z",
  "userAgent": "Mozilla/5.0 ...",
  "method": "GET",
  "path": "/api/listings/search",
  "ip": "203.0.113.42",
  "country": "CH",
  "cfRay": "abc123def456",
  "message": "D1 query timeout"
}
```

**Querying recent errors:**
```bash
# Use Cloudflare R2 API to fetch today's error log
CF_ACCOUNT_ID="8e234c2f51dafa5dc0c52ad99d110908"
CF_IMAGES_BUCKET="swiss-directory-media"  # or swiss-directory-logs when created

# List today's log keys
wrangler r2 object list \
  --bucket-name "$CF_IMAGES_BUCKET" \
  --prefix "logs/$(date +%Y)/$(date +%m)/$(date +%d)/" 2>/dev/null

# Download and inspect
wrangler r2 object get \
  --bucket-name "$CF_IMAGES_BUCKET" \
  --key "logs/2026/03/29/errors.jsonl" 2>/dev/null | jq .
```

> **TODO (infra):** Set up a **Cloudflare Logpush** job to stream these logs to a querying endpoint, or configure **R2 trigger** → Workers → alert on spike.

### 4.3 Health Check Endpoint

```
GET https://api.swisstrades.ch/health
```

Response (200 OK):
```json
{
  "status": "ok",
  "version": "1.0.0",
  "timestamp": "2026-03-29T10:00:00.000Z"
}
```

This endpoint is **unauthenticated** and used by uptime checks.

### 4.4 Latency Monitoring

Cloudflare Analytics → Workers → **Latency percentiles** chart shows p50/p75/p95/p99 per day. Alert threshold: p95 > 500ms triggers warning.

---

## 5. Uptime Checks & Alerts

### 5.1 What to Check

| Endpoint | Name | Interval | Expected |
|---|---|---|---|
| `https://swisstrades.ch/` | Frontend primary | 1 min | 200 |
| `https://swisstrades-ch.pages.dev/` | Frontend fallback | 2 min | 200 |
| `https://api.swisstrades.ch/health` | Worker API | 1 min | 200 + `{"status":"ok"...}` |

### 5.2 How to Create Uptime Checks (Cloudflare Dashboard)

**Requires Pro plan** (min 10 uptime checks). If on Free, use an external provider (e.g., UptimeRobot, Grafana Synthetic) instead.

#### Via Dashboard

1. **Dashboard** → **swisstrades.ch** → **DNS** (verify the zone is added)
2. Go to **Analytics & Logs** → **Uptime** → **Create uptime check**
3. Fill in:

| Field | Value |
|---|---|
| Name | `swisstrades.ch frontend` |
| URL | `https://swisstrades.ch` |
| Check type | HTTP(s) |
| Check interval | 1 minute |
| Sensitivity | High |
| Include JSON response | ✅ |
| Expected status code | `200` |

Repeat for:
- `https://swisstrades-ch.pages.dev` (fallback, 2 min)
- `https://api.swisstrades.ch/health` (API, 1 min, verify JSON body contains `"status":"ok"`)

#### Via Cloudflare API

```bash
CF_API_TOKEN="your_cf_api_token"  # needs Account: Uptime Checks: Edit

# Create uptime check for API health
curl -X POST "https://api.cloudflare.com/client/v4/accounts/$CF_ACCOUNT_ID/intel/zone-checks" \
  -H "Authorization: Bearer $CF_API_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "name": "swisstrades.ch API health",
    "type": "HTTP",
    "target": "https://api.swisstrades.ch/health",
    "interval": 60,
    "responseLine": {"status_line_contains": "ok"},
    "zone_name": "swisstrades.ch"
  }'
```

> **Note:** Cloudflare Uptime Checks API is under `intel/zone-checks` and requires a paid plan. If the API token doesn't have access, use the dashboard manually.

### 5.3 Alert Configuration

| Alert | Condition | Action |
|---|---|---|
| **Any endpoint down** | 2 consecutive failures | Email + webhook |
| **API health check fails** | 2 consecutive failures | Immediate alert |
| **Latency spike** | p95 > 2000ms for 5 min | Warning notification |

**Creating alert (Dashboard):**
1. Uptime check → **Create alert** → **Notify when status changes**
2. **Minimum orgs to alert:** 1
3. **Delay:** 2 minutes (ignore brief blips < 2 min)

**Via API:**
```bash
# Create a notification pipeline (email + webhook)
curl -X POST "https://api.cloudflare.com/client/v4/accounts/$CF_ACCOUNT_ID/pagerules" \
  -H "Authorization: Bearer $CF_API_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "name": "swisstrades alert on failure",
    "actions": [{"value": {"status": "fail"}}],
    "filters": {"url": {"equals": "https://api.swisstrades.ch/health"}}
  }'
```

> **Practical note:** The most reliable alert is **Cloudflare → Uptime → alert → webhook → OpenClaw/telegram**. Document the webhook URL in `ops/credentials/`.

### 5.4 External Fallback Monitoring

Since Cloudflare Uptime Checks require a paid plan, alternative free options:

| Provider | Free tier | Checks |
|---|---|---|
| **UptimeRobot** | 50 monitors | 1/min per monitor |
| **Grafana Cloud** | 10k series/mo | Synthetic browser |
| **Better Uptime** | 10 monitors | 1/min |

Recommended: UptimeRobot with:
- `https://api.swisstrades.ch/health` (1 min)
- `https://swisstrades.ch` (1 min)
- Alert: **2 consecutive failures → webhook → Telegram bot**

---

## 6. Alert Response Runbook

### When an alert fires

1. **Check Cloudflare Analytics** → Workers → Error rate elevated?
2. **Check R2 error log** → `logs/YYYY/MM/DD/errors.jsonl` → look for pattern
3. **Check Cloudflare Status** → [dash.cloudflare.com/status](https://dash.cloudflare.com/status)
4. **Check recent deploys** → did `wrangler deploy` happen in the last hour?
5. **Check D1** → any database errors in the log?

### If the Worker is down

```bash
# Redeploy
cd /home/thomas/Dropbox/Projects/Swiss-Directory/worker
wrangler deploy --env production
```

### If the frontend is down

- Check Pages deployment: `wrangler pages project list`
- Check DNS: Cloudflare DNS → `swisstrades.ch` A record pointing to Pages
- Fallback: `https://swisstrades-ch.pages.dev` is the Pages.dev URL (always available)

---

## 7. Implementation Notes

### R2 Error Logging (sd-infra-2)

- **Written by:** `src/lib/errorLogger.ts`
- **Endpoint:** `POST /api/logs` (for client-side error ingestion)
- **Auto-logged:** All Worker errors (uncaught exceptions, AppError, HTTPException)
- **R2 key:** `logs/YYYY/MM/DD/errors.jsonl` (JSONL, one line per event)
- **Fallback:** Uses `IMAGES` bucket until `LOGGING` bucket is created
- **Non-blocking:** R2 writes are fire-and-forget (`.catch()` swallows errors to avoid blocking the response)

**To enable dedicated logging bucket:**
```bash
wrangler r2 bucket create swiss-directory-logs
# Then uncomment LOGGING block in wrangler.toml and redeploy
```

### Adding a Grafana Dashboard

Cloudflare exposes metrics via **Cloudflare GraphQL API** (Analytics API token needed):

```bash
# Query worker invocations and errors from the last 24h
curl -s -H "Authorization: Bearer $CF_API_TOKEN" \
  "https://api.cloudflare.com/client/v4/graphql" \
  -d '{
    "query": "{ viewer { zones(filter: {zoneTag: \"$ZONE_ID\"}) { httpEventsAdaptive(limit: 5, filter: {date_geq: \"2026-03-28\"}) { edges { node { requests, edgeResponseBytes, originResponseStatus } } } } } }"
  }'
```

A Grafana dashboard can be set up with the **Cloudflare plugin** (Pro plan) or via **GraphQL → Prometheus exporter** (Enterprise).

---

## 8. TODO

- [ ] **Create `swiss-directory-logs` R2 bucket** and enable LOGGING binding in wrangler.toml
- [ ] **Set up Cloudflare Logpush** for Worker `console.log` streaming to R2 (paid feature)
- [ ] **Configure Cloudflare Uptime Checks** (Pro plan) or UptimeRobot as free alternative
- [ ] **Add alert webhook** → OpenClaw Telegram bot in `ops/credentials/`
- [ ] **Create Grafana dashboard** with Cloudflare GraphQL → Prometheus (paid) or CSV export cron
- [ ] **Document on-call rotation** (when alert fires, who gets paged)
