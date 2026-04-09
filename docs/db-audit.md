# Swiss-Directory — Production DB Audit
**Author:** Felix (DB Architect)  
**Date:** 2026-03-29  
**Task ID:** sd-db-2 (Phase 4)  
**Status:** Final

---

## 1. Index Analysis

### 1.1 Existing Indexes (from `001_initial.sql` + `002_ndsg_consent.sql`)

| Table | Index | Columns | Condition | Used By |
|-------|-------|---------|-----------|---------|
| listings | `idx_listings_trade_canton_tier` | `(trade_type, canton, tier)` | `status = 'active'` | `GET /listings` (canton+trade filter) ✅ |
| listings | `idx_listings_created_at` | `(created_at DESC)` | `status = 'active'` | Not used by any query ⚠️ |
| listings | `idx_listings_owner` | `(owner_id)` | — | `GET /listings/:id` (owner check) ✅ |
| reviews | `idx_reviews_listing_rating` | `(listing_id, rating DESC)` | `verified = 1` | Search + listing detail ✅ |
| reviews | `idx_reviews_listing_created` | `(listing_id, created_at DESC)` | — | `GET /reviews` (by listing) ✅ |
| leads | `idx_leads_listing_status` | `(listing_id, status)` | — | `GET /leads` ✅ |
| leads | `idx_leads_status_created` | `(status, created_at ASC)` | — | Admin lead queue ✅ |
| users | `idx_users_email` | `(email)` | — | Auth lookups ✅ |
| users | `idx_users_tier` | `(tier)` | — | User tier queries ✅ |
| sessions | `idx_sessions_user` | `(user_id)` | — | Session lookups ✅ |
| sessions | `idx_sessions_expires` | `(expires_at)` | — | Session cleanup ✅ |
| consent_records | `idx_consent_user` | `(user_id)` | — | nDSG consent checks ✅ |
| consent_records | `idx_consent_listing` | `(listing_id)` | — | nDSG consent checks ✅ |
| consent_records | `idx_consent_action_granted` | `(action, granted)` | — | Consent verification ✅ |
| erasure_queue | `idx_erasure_pending` | `(status, requested_at)` | `status IN ('pending','processing')` | Erasure worker ✅ |
| erasure_queue | `idx_erasure_listing` | `(listing_id)` | — | Listing deletion flow ✅ |
| audit_log | `idx_audit_log_table_record` | `(table_name, record_id)` | — | Audit queries ✅ |
| audit_log | `idx_audit_log_created` | `(created_at DESC)` | — | Audit queries ✅ |
| audit_log | `idx_audit_log_changed_by` | `(changed_by)` | — | Audit queries ✅ |
| audit_log | `idx_audit_log_ip_hash` | `(ip_hash)` | `ip_hash IS NOT NULL` | Audit queries ✅ |

### 1.2 Critical Issues Found

#### 🔴 CRITICAL: FTS Table Name Mismatch

**File:** `src/routes/search.ts`  
**Problem:** Search query references `businesses_fts` but migration creates `listings_fts`.

```sql
-- search.ts line ~40 uses:
FROM businesses_fts fts

-- 001_initial.sql creates:
CREATE VIRTUAL TABLE listings_fts USING fts5(...)
```

**Impact:** FTS5 search will fail with "no such table: businesses_fts" → always falls back to slow LIKE search. The FTS5 layer is completely non-functional.

**Fix:**
```sql
-- Migration: rename listings_fts → businesses_fts to match the query
-- Or change search.ts to query listings_fts

-- Recommended: rename in a new migration 003_fts_fix.sql:
ALTER TABLE listings_fts RENAME TO businesses_fts;
```

**Actionable migration (`003_fts_fix.sql`):**
```sql
-- Fix FTS5 table name to match search.ts query
-- Check if old name exists and rename
ALTER TABLE listings_fts RENAME TO businesses_fts;

-- Rebuild FTS content from listings table
INSERT INTO businesses_fts(businesses_fts, rowid, business_name, description_de, description_fr, description_it, trade_type, city, canton)
SELECT 'delete', rowid, business_name,
       json_extract(description, '$.de'),
       json_extract(description, '$.fr'),
       json_extract(description, '$.it'),
       trade_type, city, canton
FROM listings;

INSERT INTO businesses_fts(rowid, business_name, description_de, description_fr, description_it, trade_type, city, canton)
SELECT rowid, business_name,
       json_extract(description, '$.de'),
       json_extract(description, '$.fr'),
       json_extract(description, '$.it'),
       trade_type, city, canton
FROM listings;
```

---

#### 🟡 MISSING: Canton-Only Filter Index

**File:** `src/routes/listings.ts` (GET /listings)

**Query pattern:**
```sql
WHERE status = 'active' AND canton = ? AND trade_type = ? AND city LIKE ? ...
```

**Problem:** When users filter only by canton (no trade_type), the composite `(trade_type, canton, tier)` index cannot be used for the canton column efficiently without trade_type as leading column.

**Fix — add partial index:**
```sql
CREATE INDEX IF NOT EXISTS idx_listings_canton_active
    ON listings(canton)
    WHERE status = 'active';
```

---

#### 🟡 DEGRADED: `idx_listings_created_at` Never Used

The index `idx_listings_created_at` is defined with `WHERE status = 'active'` but `GET /listings` does `ORDER BY l.created_at DESC` only when there's no other sort specified — and all listing queries filter `status = 'active'`. The partial index should help, but the query doesn't benefit from it because:

1. No query filters on `created_at` as a predicate
2. The covering index for `(trade_type, canton)` queries doesn't use `created_at`

**Assessment:** Low priority. `idx_listings_trade_canton_tier` is sufficient for the main query shape. Keep `idx_listings_created_at` as-is.

---

#### 🟡 MISSING: Photo EXISTS Filter

No query currently filters listings by whether they have photos. If a future feature adds "show only listings with photos", there is no index.

**Not blocking launch** but note for roadmap.

---

### 1.3 Index Recommendations Summary

| Priority | Migration | SQL |
|----------|-----------|-----|
| 🔴 Critical | `003_fts_fix.sql` | `ALTER TABLE listings_fts RENAME TO businesses_fts;` + FTS rebuild |
| 🟡 Medium | `004_canton_index.sql` | `CREATE INDEX idx_listings_canton_active ON listings(canton) WHERE status = 'active';` |

---

## 2. R2 Photo Lifecycle

### 2.1 Current Key Naming Convention

**Intended convention** (from `001_initial.sql` comments):
```
listings/{business_uuid}/photo-{index}.{ext}
Examples:
  listings/abc123-def456/photo-1.jpg   ← primary/hero
  listings/abc123-def456/photo-2.jpg
  listings/abc123-def456/photo-3.png
```

**Actual upload code** (`src/routes/upload.ts`):
```typescript
const key = `listings/${body.listing_id ?? user.sub}/${Date.now()}-${crypto.randomUUID()}.${ext}`;
// Produces: listings/uuid/1743242342345-abc123...def456.jpg
```

**Gap:** Upload code does **not** follow the documented convention. No sequential `photo-N` indexing. The `photo_keys` JSON array in D1 stores whatever key the uploader generates, with no enforced naming structure.

### 2.2 Upload Flow

```
1. Client → POST /api/upload/url { filename, content_type, listing_id }
2. Worker validates MIME type (jpeg/png/webp only), ownership check
3. Worker generates R2 key (non-conformant naming) + presigned PUT URL (5 min TTL)
4. Worker stores key in D1 listings.photo_keys JSON array
5. Client uploads directly to R2 via presigned URL
6. Photos served via presigned GET URL (1 hour TTL) from /api/upload/presigned-get
```

### 2.3 Deletion Flows

**Listing deletion:** `status = 'deleted'` (soft delete). No R2 cleanup.
**Photo replacement:** No mechanism to delete old R2 keys when `photo_keys` is updated.
**Erasure queue:** When a user exercises right to erasure, `erasure_queue` is populated. No R2 deletion step exists.

### 2.4 R2 Lifecycle Gaps

| Gap | Severity | Description |
|-----|----------|-------------|
| No R2 lifecycle policy | 🔴 | Bucket has no automatic expiration/cleanup. Photos persist forever. |
| No R2 cleanup on listing deletion | 🔴 | Soft-deleted listings leave orphaned photos in R2. |
| No R2 cleanup on photo replacement | 🟡 | When photo_keys JSON is updated, old R2 objects are not deleted. |
| Photo key naming not enforced | 🟡 | Upload code doesn't follow `photo-N` convention; no validation. |
| No R2 cleanup in erasure flow | 🟡 | Right-to-erasure does not delete R2 photos for the user's listings. |
| No R2 lifecycle expiration | 🟡 | No `x-amz-expiration` or lifecycle rule for temporary uploads. |

### 2.5 R2 Lifecycle Recommendations

#### Immediate (fix gaps before launch):

**1. Add R2 lifecycle rule via wrangler.toml:**
```toml
[[r2_buckets]]
binding = "IMAGES"
bucket_name = "swiss-directory-media"

# Lifecycle: delete incomplete multipart uploads after 1 day
# Note: Cloudflare R2 lifecycle rules are set via S3 API compatibility
# Use wrangler r2 object management or S3 API to set lifecycle rules:
# <LifecycleConfiguration>
#   <Rule>
#     <Prefix>listings/</Prefix>
#     <Status>Enabled</Status>
#     <Expiration><Days>3650</Days></Expiration>  -- 10 year retention for business photos
#   </Rule>
# </LifecycleConfiguration>
```

**2. Enforce photo key naming convention in upload.ts:**
```typescript
// Generate photo-N key based on current photo_keys count
const existingKeys = parseJSON(currentListing?.photo_keys as string | null, []);
const photoIndex = existingKeys.length + 1;
const key = `listings/${body.listing_id}/${photoIndex}.${ext}`;
```

**3. Add R2 deletion to listing deletion endpoint:**
```typescript
// When soft-deleting a listing, delete its R2 photos
async function deleteListingPhotos(listingId: string, DB: D1Database, IMAGES: R2Bucket) {
  const listing = await DB.prepare('SELECT photo_keys FROM listings WHERE id = ?').bind(listingId).first();
  const keys: string[] = parseJSON(listing?.photo_keys as string | null, []);
  for (const key of keys) {
    try {
      await IMAGES.delete(key);
    } catch { /* log and continue */ }
  }
}
```

**4. Add R2 cleanup to erasure worker:**
The erasure queue worker must also call `deleteListingPhotos()` for each listing owned by the erased user.

---

## 3. Scale Limits

### 3.1 Cloudflare D1 Limits

| Limit | Value | Status |
|-------|-------|--------|
| Max database size | **5 GB** | ✅ Safe for launch (est. ~50k listings = ~50-200 MB) |
| Max rows per database | **25,000,000** (250M at paid tier) | ✅ Well above launch needs |
| Max columns per table | **100** | ✅ Current schema uses ≤15 |
| Max row size | **1 MB** | ✅ photo_keys stores only R2 keys (~100 bytes), not full URLs |
| Max FTS5 table size | **500 MB** (estimated) | ⚠️ Monitor at scale. FTS5 on description JSON could grow large. |
| Max indexes per table | **64** | ✅ Well within |
| D1 read units (free) | **100,000/day** | ⚠️ Monitor at launch |
| D1 write units (free) | **50,000/day** | ⚠️ Monitor at launch |
| D1 read unit = | 1 query ≤ 1MB result | |
| D1 write unit = | 1 mutation ≤ 5MB | |
| Max prepared statements | **500** | ✅ Not a concern |

**⚠️ Launch blocker assessment:** None immediately blocking, but D1 read/write unit limits on the **free tier** are the primary concern. At 100k reads/day, a busy directory site could exhaust this in hours.

**Recommendation:** Monitor D1 usage via Cloudflare dashboard after launch. Upgrade to paid D1 (Pro) before hitting free tier limits.

### 3.2 Cloudflare R2 Limits

| Limit | Value | Status |
|-------|-------|--------|
| Max bucket size | **Unlimited** (paid) | ✅ No limit |
| Max object size | **5 TB** | ✅ Photos max ~10 MB each |
| Max objects per bucket | **Unlimited** | ✅ |
| Max object metadata | **2 KB** | ✅ Well within (uploaded-by, content-type stored) |
| R2 Class A operations (free) | **1,000,000/month** | ✅ Safe |
| R2 Class B operations (free) | **5,000,000/month** | ✅ Safe (presigned GET = Class B) |
| R2 stored data (free) | **10 GB** | ⚠️ 10GB free; photos at 2MB each = 5,000 photos free |

**⚠️ Launch blocker:** None. But the 10 GB free tier storage is shared. Budget accordingly.

### 3.3 Workers CPU Time

| Limit | Value | Status |
|-------|-------|--------|
| CPU time (free) | **10 ms/request** | ⚠️ Complex FTS5 queries + review JOINs may hit this |
| CPU time (paid) | **30,000 ms/request** | ✅ Paid tier is fine |
| Memory | **128 MB** | ✅ SQLite in-memory won't approach this |
| Worker duration | **30 s (free) / unlimited (paid)** | ✅ |

**⚠️ Launch blocker assessment:** FTS5 `GROUP BY l.id` with `JOIN` and `AVG(r.rating)` on large tables may approach 10ms CPU time on free tier. Recommend paid Workers plan for production.

### 3.4 Scale Limits Summary

| Item | Launch Blocker? | Recommendation |
|------|-----------------|----------------|
| D1 5GB storage | No | Monitor listing growth |
| D1 read/write units (free) | **YES** — on free tier | Upgrade to D1 Pro before launch; set usage alerts |
| R2 10GB free storage | No | First ~5,000 photos free; set billing alert |
| Workers 10ms CPU (free) | **YES** — complex queries | Upgrade to paid Workers plan |
| FTS5 performance at scale | Monitor | Consider denormalizing `average_rating` into `listings` table to avoid JOIN+GROUP BY on every search |

---

## 4. Recommendations Summary

### 4.1 Must-Fix Before Launch (Blocking)

| # | Issue | Action | File |
|---|-------|--------|------|
| 1 | **FTS table name mismatch** — `businesses_fts` vs `listings_fts` | Run `003_fts_fix.sql` migration; rename table | `migrations/003_fts_fix.sql` |
| 2 | **No R2 lifecycle policy** | Configure bucket lifecycle; add R2 cleanup to listing deletion | `src/routes/listing.ts` |
| 3 | **D1 free tier read/write units** | Upgrade to D1 Pro; set usage alerts in Cloudflare dashboard | Infrastructure |
| 4 | **Workers free tier CPU** (10ms) | Upgrade to paid Workers plan | Infrastructure |

### 4.2 Should-Fix (Non-Blocking)

| # | Issue | Action | File |
|---|-------|--------|------|
| 5 | **Photo key naming convention broken** | Fix `upload.ts` to generate `photo-N.ext` keys | `src/routes/upload.ts` |
| 6 | **No R2 cleanup on photo replacement** | Add old key deletion when `photo_keys` is updated | `src/routes/listing.ts` |
| 7 | **No R2 cleanup in erasure flow** | Add photo deletion to erasure queue worker | Erasure worker |
| 8 | **Missing canton-only index** | Add `idx_listings_canton_active` | `migrations/004_canton_index.sql` |
| 9 | **FTS5 `average_rating` JOIN slowdown** | Denormalize `average_rating` + `review_count` into `listings` table | `migrations/005_denormalize_rating.sql` |

### 4.3 Denormalization Migration (`005_denormalize_rating.sql`)

The search and listing queries perform `LEFT JOIN reviews ... GROUP BY l.id` with `AVG(r.rating)` on **every request**. At scale this is expensive. Denormalizing into `listings` avoids the JOIN.

```sql
-- Add denormalized rating columns to listings
ALTER TABLE listings ADD COLUMN average_rating REAL NOT NULL DEFAULT 0.0;
ALTER TABLE listings ADD COLUMN review_count INTEGER NOT NULL DEFAULT 0;

-- Update triggers: recalculate on review insert/update/delete
-- New triggers for reviews table:

CREATE TRIGGER IF NOT EXISTS trg_reviews_calc_rating_insert
AFTER INSERT ON reviews
WHEN new.verified = 1
BEGIN
  UPDATE listings
  SET average_rating = (
    SELECT ROUND(AVG(rating), 1) FROM reviews WHERE listing_id = new.listing_id AND verified = 1
  ),
  review_count = (
    SELECT COUNT(*) FROM reviews WHERE listing_id = new.listing_id AND verified = 1
  )
  WHERE id = new.listing_id;
END;

CREATE TRIGGER IF NOT EXISTS trg_reviews_calc_rating_update
AFTER UPDATE ON reviews
WHEN old.verified != new.verified OR old.listing_id != new.listing_id
BEGIN
  -- Recalculate for affected listing(s)
  UPDATE listings
  SET average_rating = (
    SELECT ROUND(AVG(rating), 1) FROM reviews WHERE listing_id = new.listing_id AND verified = 1
  ),
  review_count = (
    SELECT COUNT(*) FROM reviews WHERE listing_id = new.listing_id AND verified = 1
  )
  WHERE id = new.listing_id;
  
  -- If listing changed, also recalculate old listing
  UPDATE listings
  SET average_rating = (
    SELECT ROUND(AVG(rating), 1) FROM reviews WHERE listing_id = old.listing_id AND verified = 1
  ),
  review_count = (
    SELECT COUNT(*) FROM reviews WHERE listing_id = old.listing_id AND verified = 1
  )
  WHERE id = old.listing_id;
END;

CREATE TRIGGER IF NOT EXISTS trg_reviews_calc_rating_delete
AFTER DELETE ON reviews
WHEN old.verified = 1
BEGIN
  UPDATE listings
  SET average_rating = (
    SELECT ROUND(AVG(rating), 1) FROM reviews WHERE listing_id = old.listing_id AND verified = 1
  ),
  review_count = (
    SELECT COUNT(*) FROM reviews WHERE listing_id = old.listing_id AND verified = 1
  )
  WHERE id = old.listing_id;
END;
```

Then update `GET /listings` and `GET /search` to remove the `LEFT JOIN reviews` and use the denormalized columns directly.

---

## 5. Audit Complete

All findings above are based on:
- `worker/migrations/001_initial.sql` — full schema
- `worker/migrations/002_ndsg_consent.sql` — nDSG tables + consent
- `worker/src/lib/db.ts` — D1/R2 client utilities
- `worker/src/routes/search.ts` — FTS search query
- `worker/src/routes/listings.ts` — main canton+trade query
- `worker/src/routes/upload.ts` — R2 upload flow
- `worker/wrangler.toml` — D1/R2/KV bindings

**4 critical blocking issues** identified for pre-launch resolution.  
**5 non-blocking improvements** for long-term scale.
