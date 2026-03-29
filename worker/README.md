# Swiss-Directory API Worker

Cloudflare Worker (Hono.js) serving the Swiss tradespeople directory REST API.

## Getting Started

```bash
cd worker
npm install
npx wrangler dev   # starts at http://localhost:8787
```

### Prerequisites

- Node.js 20+
- `wrangler` v3 (installed via `npm install`, NOT globally)

---

## Project Structure

```
worker/src/
├── index.ts                 # Hono app entry, middleware stack, error handling
├── lib/
│   ├── db.ts               # D1 helpers, Bindings type, jsonResponse, pagination
│   ├── jwt.ts              # RS256 JWT signing + JWKS endpoint
│   ├── crypto.ts           # IP hashing (SHA-256), bcrypt (PBKDF2 stand-in)
│   ├── rateLimit.ts        # KV-based rate limiting middleware
│   └── errorLogger.ts      # R2 JSONL error log writer
├── middleware/
│   └── auth.ts             # jwtAuth() — verifies Bearer JWT on protected routes
├── routes/
│   ├── listings.ts         # GET/POST /listings
│   ├── listing.ts          # GET/PUT/DELETE /listings/:id
│   ├── search.ts           # GET /listings/search?q=
│   ├── reviews.ts          # GET/POST /reviews, PUT /reviews/:id/response
│   ├── leads.ts            # GET /leads (auth), POST /leads (public)
│   ├── auth.ts             # POST /api/auth/login, /register, /me, /logout, /password-reset
│   ├── account.ts          # GET /api/account/data-export, DELETE /api/account/erasure
│   ├── upload.ts           # POST /api/upload/url, GET /api/upload/presigned-get
│   └── stripe.ts           # POST /api/stripe/webhook
├── types/
│   ├── index.ts            # Shared types (ListingQuery, ListingCreate, LeadCreate, etc.)
│   └── auth.ts             # JWTPayload, JWTClaims types
└── migrations/
    ├── 001_initial.sql     # Full schema: users, listings, reviews, leads, sessions, audit_log, FTS5
    └── 002_ndsg_consent.sql # nDSG consent_records, erasure_queue, IP hash migration
```

---

## API Reference

All endpoints return `Content-Type: application/json`. Errors always have the shape `{ error: { code, message } }`.

**Base URL (local dev):** `http://localhost:8787`  
**Base URL (production):** `https://swiss-directory-api.benclawbot.workers.dev`

---

### Health Check

```
GET /health
```

Response `200`:
```json
{
  "status": "ok",
  "version": "1.0.0",
  "timestamp": "2026-03-29T10:00:00.000Z"
}
```

---

### List Businesses

```
GET /listings
```

Query parameters:

| Param | Type | Default | Description |
|---|---|---|---|
| `trade_type` | string | — | Filter by trade (hvac, plumber, electrician, heat_pump, other) |
| `canton` | string | `ZH` | Swiss canton code |
| `city` | string | — | City name (partial match) |
| `tier` | string | — | `free` or `premium` |
| `page` | number | `1` | Page number |
| `page_size` | number | `20` | Items per page |

Response `200`:
```json
{
  "items": [
    {
      "id": "uuid",
      "business_name": "Müller Heizungen",
      "trade_type": "heat_pump",
      "canton": "ZH",
      "city": "Zürich",
      "postal_code": "8001",
      "address": "Bahnhofstrasse 1",
      "phone": "+41 44 123 45 67",
      "email": "info@mueller-heizungen.ch",
      "website": "https://mueller-heizungen.ch",
      "languages": ["de", "fr"],
      "certifications": ["suissetec"],
      "insurance_compatible": true,
      "description_de": "Ihr Spezialist für Wärmepumpen...",
      "description_fr": "Votre spécialiste des pompes à chaleur...",
      "description_it": null,
      "photos": ["https://..."],
      "tier": "premium",
      "average_rating": 4.5,
      "review_count": 23,
      "is_active": true,
      "created_at": "2026-01-15T08:00:00Z",
      "updated_at": "2026-03-20T14:30:00Z"
    }
  ],
  "total": 142,
  "page": 1,
  "page_size": 20,
  "total_pages": 8
}
```

---

### Get Business

```
GET /listings/:id
```

Response `200`: Single listing object (same shape as list items).  
Response `404`: `{ "error": { "code": "NOT_FOUND", "message": "Listing not found" } }`

---

### Create Business

```
POST /listings
Authorization: Bearer <jwt>
```

Body:
```json
{
  "business_name": "Müller Heizungen",
  "trade_type": "heat_pump",
  "canton": "ZH",
  "city": "Zürich",
  "postal_code": "8001",
  "address": "Bahnhofstrasse 1",
  "phone": "+41 44 123 45 67",
  "email": "info@mueller-heizungen.ch",
  "languages": ["de", "fr"],
  "certifications": ["suissetec"],
  "insurance_compatible": true,
  "description_de": "Ihr Spezialist für Wärmepumpen...",
  "description_fr": "Votre spécialiste...",
  "description_it": null
}
```

Response `201`: Created listing object.  
Response `400`: Validation error.

---

### Update Business

```
PUT /listings/:id
Authorization: Bearer <jwt>
```

Owner only. Same body shape as POST (all fields optional). Response `200`: updated listing.

---

### Delete Business

```
DELETE /listings/:id
Authorization: Bearer <jwt>
```

Owner only. Cascades to reviews and leads. Response `200`: `{ "success": true, "id": "..." }`

---

### Search Businesses

```
GET /listings/search?q=<query>&canton=ZH&trade_type=plumber&page=1&page_size=20
```

Full-text search using FTS5 (with LIKE fallback). Returns paginated listings with `hl_name` and `hl_desc` (highlighted snippets) when FTS is available.

---

### List Reviews

```
GET /reviews?listing_id=<id>&rating=5&verified=true&page=1&page_size=20
```

Response `200`:
```json
{
  "items": [
    {
      "id": "uuid",
      "listing_id": "uuid",
      "reviewer_name": "Hans Müller",
      "rating": 5,
      "text": "Sehr professionell...",
      "response_text": null,
      "verified": false,
      "created_at": "2026-03-01T10:00:00Z"
    }
  ],
  "total": 7,
  "page": 1,
  "page_size": 20,
  "total_pages": 1
}
```

---

### Submit Review

```
POST /reviews
```

Body:
```json
{
  "listing_id": "uuid",
  "reviewer_name": "Hans Müller",
  "rating": 5,
  "text": "Sehr professionell und zuverlässig.",
  "consent_publish": true
}
```

Response `201`: Created review.  
Response `403`: `CONSENT_REQUIRED` — `consent_publish` must be `true`.

---

### Respond to Review

```
PUT /reviews/:id/response
Authorization: Bearer <jwt>
```

Body:
```json
{ "response_text": "Vielen Dank für die positive Bewertung!" }
```

Owner or admin only. Response `200`: updated review.

---

### Submit Lead

```
POST /leads   (or POST /api/leads)
```

Body:
```json
{
  "listing_id": "uuid",
  "customer_name": "Petra Schmid",
  "customer_email": "petra@example.com",
  "customer_phone": "+41 79 123 45 67",
  "project_type": "Wärmepumpe einbauen",
  "message": "Ich suche einen Installateur für eine neue Wärmepumpe...",
  "consent_given": true
}
```

Response `201`: Created lead.  
Response `400`: `CONSENT_REQUIRED` — `consent_given` must be `true`.

---

### Get Leads

```
GET /leads?listing_id=<id>&status=pending&page=1&page_size=20
Authorization: Bearer <jwt>
```

Owner sees their own leads. Admin sees all. Response `200`: paginated leads.

---

### Register

```
POST /api/auth/register
```

Body:
```json
{ "email": "user@example.com", "password": "SecurePass1" }
```

Password requires: ≥8 chars, uppercase, lowercase, number. Response `201`:
```json
{
  "token": "<jwt>",
  "user": { "id": "uuid", "email": "user@example.com", "role": "user" }
}
```

---

### Login

```
POST /api/auth/login
```

Body:
```json
{ "email": "user@example.com", "password": "SecurePass1" }
```

Response `200`: `{ "token": "<jwt>", "user": { ... } }`  
Response `401`: `INVALID_CREDENTIALS`

---

### Get Current User

```
GET /api/auth/me
Authorization: Bearer <jwt>
```

Response `200`: user object.

---

### Logout

```
POST /api/auth/logout
Authorization: Bearer <jwt>
```

Invalidates all sessions for the user.

---

### Password Reset

```
POST /api/auth/password-reset        # initiate
POST /api/auth/password-reset/confirm # confirm with token
```

---

### Photo Upload — Get Presigned PUT URL

```
POST /api/upload/url
Authorization: Bearer <jwt>
```

Body:
```json
{
  "filename": "hero.jpg",
  "content_type": "image/jpeg",
  "listing_id": "uuid"
}
```

Response `200`:
```json
{
  "upload_url": "https://.../listings/uuid/1749999999999-abc123.jpg?...",
  "key": "listings/uuid/1749999999999-abc123.jpg",
  "expires_in_seconds": 300
}
```

Upload flow: (1) `POST /api/upload/url` → (2) `PUT <upload_url>` with the image binary → (3) save the returned `key` in the listing's `photo_keys` array via `PUT /listings/:id`.

---

### Photo Upload — Get Presigned GET URL

```
GET /api/upload/presigned-get?key=listings/uuid/photo-1.jpg
```

Response `200`: `{ "url": "https://.../...?X-Amz-...", "key": "...", "expires_in_seconds": 3600 }`

---

### Stripe Webhook

```
POST /api/stripe/webhook
Stripe-Signature: <sig>
```

Handles: `checkout.session.completed`, `customer.subscription.created/updated/deleted`. Idempotent via `stripe_events` table.

---

### Data Export (nDSG Art. 13)

```
GET /api/account/data-export
Authorization: Bearer <jwt>
```

Returns all user data: profile, listings, reviews, leads, consent records.

---

### Account Erasure (nDSG Art. 31)

```
DELETE /api/account/erasure
Authorization: Bearer <jwt>
```

Queues the account for asynchronous erasure. Response `202`.

---

## Environment Variables

| Variable | Type | Description |
|---|---|---|
| `AUTH_JWT_PRIVATE_KEY` | Secret | Base64-encoded RS256 private key (JWK). Set via `wrangler secret put AUTH_JWT_PRIVATE_KEY`. |
| `AUTH_JWKS_URI` | string | JWKS URI for token verification. Defaults to internal endpoint. |
| `CORS_ALLOWED_ORIGINS` | string | Comma-separated list of allowed CORS origins (e.g. `https://swisstrades.ch,https://staging.swisstrades.ch`) |
| `STRIPE_WEBHOOK_SECRET` | Secret | Stripe webhook signing secret. Set via `wrangler secret put STRIPE_WEBHOOK_SECRET`. |
| `ENVIRONMENT` | string | `production` or `development` |
| `LOG_LEVEL` | string | `DEBUG`, `INFO`, `WARN`, `ERROR` |

All secrets are set via `wrangler secret put <NAME>` — never committed to `wrangler.toml` or source code.

---

## Deployment

### CI/CD (GitHub Actions)

Pushes to `main` under `worker/**` trigger `.github/workflows/deploy-worker.yml`:

1. `npm install` (local, not global wrangler)
2. `npx wrangler d1 migrations apply swiss-directory --remote`
3. `npx wrangler deploy`
4. Smoke test against production endpoint

**Required secrets:**

| Secret | Description |
|---|---|
| `CLOUDFLARE_API_TOKEN` | Cloudflare API token with Workers edit scope |
| `CF_ACCOUNT_ID` | Cloudflare account ID |

### Manual Deploy

```bash
npm install
npx wrangler d1 migrations apply swiss-directory --remote
npx wrangler deploy
```

### Wrangler Secrets

```bash
wrangler secret put AUTH_JWT_PRIVATE_KEY
wrangler secret put STRIPE_WEBHOOK_SECRET
```

---

## D1 Database

### Bindings

```toml
[[d1_databases]]
binding = "DB"
database_name = "swiss-directory"
database_id = "9f815ccd-0676-41f8-80f4-a54e30370720"
```

### Schema Summary

| Table | Description |
|---|---|
| `users` | Accounts (email, role, tier, Stripe refs) |
| `listings` | Business listings (owner_id FK → users) |
| `reviews` | Listings reviews (listing_id FK → listings ON DELETE CASCADE) |
| `leads` | Customer inquiries (listing_id FK → listings ON DELETE CASCADE) |
| `sessions` | JWT session tracking |
| `password_resets` | Password reset tokens |
| `stripe_events` | Stripe webhook idempotency |
| `audit_log` | nDSG audit trail (users, listings, reviews, leads) |
| `listings_fts` | FTS5 virtual table for full-text search |
| `consent_records` | nDSG Art. 6/8 consent events (IP SHA-256 hash) |
| `erasure_queue` | nDSG Art. 17 deletion requests |

### Migration Workflow

```bash
# Apply all pending migrations to local dev DB
npx wrangler d1 migrations apply swiss-directory --local

# Apply to production D1
npx wrangler d1 migrations apply swiss-directory --remote

# Check migration status
npx wrangler d1 migrations list swiss-directory --remote
```

After any schema change, create a new migration:
```bash
npx wrangler d1 migrations create swiss-directory <descriptive-name>
# Edit the generated .sql file in migrations/
# Then apply with --remote
```

**Current migrations:**
- `001_initial.sql` — full schema (users, listings, reviews, leads, sessions, stripe_events, audit_log, FTS5 + sync triggers)
- `002_ndsg_consent.sql` — consent_records, erasure_queue, IP hash migration, publication_consent on reviews, marketing_consent on leads

### R2 Key Naming Convention (Photos)

Format: `listings/{business_uuid}/photo-{n}.{ext}`

Examples:
```
listings/abc123-def456/photo-1.jpg   # primary/hero image
listings/abc123-def456/photo-2.jpg
listings/abc123-def456/photo-3.png
```

- `{n}` is 1-based display order (`photo-1` = primary)
- D1 stores only the R2 key (~50–100 bytes), NOT the full presigned URL
- Presigned GET URLs are generated at runtime with 5-minute TTL for display
- Custom image domain: `https://images.swisstrades.ch/{key}`

---

## R2 Photo Storage

| Binding | Bucket Name | Purpose |
|---|---|---|
| `IMAGES` | `swiss-directory-media` | Business listing photos |
| `LOGGING` | `swiss-directory-logs` | Structured error logs (JSONL) |

The `LOGGING` bucket is optional. Until created, error logs fall back to the `IMAGES` bucket under `logs/YYYY/MM/DD/`.

### R2 Configuration (wrangler.toml)

```toml
[[r2_buckets]]
binding = "IMAGES"
bucket_name = "swiss-directory-media"

# Create via: wrangler r2 bucket create swiss-directory-logs
# [[r2_buckets]]
# binding = "LOGGING"
# bucket_name = "swiss-directory-logs"
```

---

## Monitoring

### Error Logging (`errorLogger.ts`)

Structured error logs are written to R2 as JSONL (one JSON object per line) at the key path `logs/YYYY/MM/DD/errors.jsonl`.

Each entry contains:
```json
{
  "requestId": "uuid",
  "errorCode": "VALIDATION_ERROR",
  "timestamp": "2026-03-29T10:00:00.000Z",
  "userAgent": "Mozilla/5.0...",
  "method": "POST",
  "path": "/api/auth/register",
  "statusCode": 400,
  "message": "Invalid email format",
  "ip": "85.1...",
  "country": "CH",
  "cfRay": "abc123def456"
}
```

### Log Retrieval

Logs are stored as `logs/YYYY/MM/DD/errors.jsonl`. Download via Cloudflare dashboard or the S3-compatible R2 API:

```bash
# List today's logs
aws s3 ls s3://swiss-directory-logs/logs/2026/03/29/ --endpoint-url=https://<account>.r2.cloudflarestorage.com

# Download
aws s3 cp s3://swiss-directory-logs/logs/2026/03/29/errors.jsonl ./
```

### Rate Limiting

KV-based, per-IP + User-Agent hash. Config:

| Client type | Limit | Window |
|---|---|---|
| Anonymous | 100 req | 60s |
| Authenticated | 1000 req | 60s |
| Lead submission | 10 req | 3600s |

Headers returned on every response: `X-RateLimit-Limit`, `X-RateLimit-Remaining`, `X-RateLimit-Reset`.

### Security Headers

Every response includes:
- `Strict-Transport-Security`
- `Content-Security-Policy`
- `X-Content-Type-Options`, `X-Frame-Options`, `X-XSS-Protection`
- `Referrer-Policy`, `Permissions-Policy`
- `Cache-Control: no-store`

### JWT

- Algorithm: RS256
- JWKS endpoint: `GET /api/auth/.well-known/jwks.json`
- Token lifetime: 7 days (session-based, stored in `sessions` table)
- JWKS URI is configurable via `AUTH_JWKS_URI` env var

---

## Rate Limiting KV

Create the KV namespace via:

```bash
npx wrangler kv:namespace create "rate-limit"
```

Then add the binding to `wrangler.toml`:

```toml
[[kv_namespaces]]
binding = "RATE_LIMIT"
id = "<id-from-above>"
```
