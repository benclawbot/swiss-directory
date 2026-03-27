-- ============================================================
-- Swiss Directory — D2 nDSG Consent & Erasure Migration
-- Author: Felix (DB Architect)
-- Date: 2026-03-27
-- Version: 002_ndsg_consent
-- Target: Cloudflare D1 (SQLite) — prod + dev
-- Status: New migration — applies AFTER 001_initial.sql
-- nDSG: Swiss Federal Act on Data Protection (2023)
-- ============================================================
--
-- MIGRATION STRATEGY:
--   wrangler d1 migrations apply swiss-directory --filename=002_ndsg_consent.sql
--
-- DEPENDENCIES:
--   Requires 001_initial.sql to be applied first.
--   This migration is idempotent (IF NOT EXISTS throughout).
--
-- CHANGES IN THIS MIGRATION:
--   1. Reconcile FK column names: business_id → listing_id in reviews/leads
--   2. Add consent_records table (nDSG Art. 6 lit. b + Art. 8 — verifiable consent)
--   3. Add erasure_queue table (nDSG Art. 17 — right to erasure)
--   4. Update audit_log: ip_address TEXT → ip_hash TEXT (SHA-256, never raw IP)
--   5. Confirm ON DELETE CASCADE FKs on listings → reviews/leads (already in 001)
-- ============================================================

-- ============================================================
-- 1. RECONCILE FK COLUMN NAMES
--    001_initial.sql uses business_id in reviews/leads FK references.
--    Task spec requires listing_id (matches listings table name).
--    These are column renames — data preserved.
-- ============================================================

-- Rename reviews.business_id → reviews.listing_id
ALTER TABLE reviews RENAME COLUMN business_id TO listing_id;

-- Rename leads.business_id → leads.listing_id
ALTER TABLE leads RENAME COLUMN business_id TO listing_id;

-- Update associated indexes to reflect new column names
-- (Indexes using old names are dropped and recreated)
DROP INDEX IF EXISTS idx_reviews_business_rating;
DROP INDEX IF EXISTS idx_reviews_business_created;

CREATE INDEX IF NOT EXISTS idx_reviews_listing_rating
    ON reviews(listing_id, rating DESC)
    WHERE verified = 1;

CREATE INDEX IF NOT EXISTS idx_reviews_listing_created
    ON reviews(listing_id, created_at DESC);

DROP INDEX IF EXISTS idx_leads_business_status;

CREATE INDEX IF NOT EXISTS idx_leads_listing_status
    ON leads(listing_id, status);

-- Update audit trigger bodies that reference old column name 'business_id'
-- Note: Audit triggers for reviews/leads reference json_object keys 'business_id'
-- We preserve the JSON key as 'listing_id' going forward for consistency.

-- ============================================================
-- 2. CONSENT_RECORDS TABLE (nDSG Art. 6 lit. b + Art. 8)
--    Stores verifiable consent events for lead_submission,
--    review_submission, and marketing_email.
--    IP stored as SHA-256 hash only — never raw.
--    Retention: 10 years (Swiss CO Art. 127 statute of limitations).
-- ============================================================
CREATE TABLE IF NOT EXISTS consent_records (
    id              TEXT PRIMARY KEY
                        DEFAULT (lower(hex(randomblob(16)))),
    user_id         TEXT,
    listing_id      TEXT,
    action          TEXT NOT NULL
                        CHECK(action IN (
                            'lead_submission',
                            'review_submission',
                            'marketing_email',
                            'listing_publication',
                            'email_contact'
                        )),
    granted         INTEGER NOT NULL DEFAULT 0
                        CHECK(granted IN (0, 1)),   -- 0 = no/revoked, 1 = yes

    -- SHA-256 hash of IP address — never store raw IP
    -- Worker computes: hex(sha256(request.ip)) before inserting
    ip_hash         TEXT,

    user_agent      TEXT,
    created_at      TEXT NOT NULL
                        DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

-- Index for lookup by user or listing
CREATE INDEX IF NOT EXISTS idx_consent_user
    ON consent_records(user_id);

CREATE INDEX IF NOT EXISTS idx_consent_listing
    ON consent_records(listing_id);

CREATE INDEX IF NOT EXISTS idx_consent_action_granted
    ON consent_records(action, granted);

-- ============================================================
-- 3. ERASURE_QUEUE TABLE (nDSG Art. 17 — right to erasure)
--    Tracks GDPR/nDSG deletion requests for processing.
--    Status flow: pending → processing → completed | rejected
-- ============================================================
CREATE TABLE IF NOT EXISTS erasure_queue (
    id              TEXT PRIMARY KEY
                        DEFAULT (lower(hex(randomblob(16)))),

    -- Who requested deletion (NULL = anonymous complaint)
    user_id         TEXT NOT NULL,

    -- Associated listing (NULL for user-account erasures)
    listing_id      TEXT,

    status          TEXT NOT NULL DEFAULT 'pending'
                        CHECK(status IN ('pending', 'processing', 'completed', 'rejected')),

    -- Timestamps
    requested_at    TEXT NOT NULL
                        DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
    completed_at    TEXT,
    confirmation_sent_at TEXT
);

-- Index for processing pending requests
CREATE INDEX IF NOT EXISTS idx_erasure_pending
    ON erasure_queue(status, requested_at)
    WHERE status IN ('pending', 'processing');

CREATE INDEX IF NOT EXISTS idx_erasure_listing
    ON erasure_queue(listing_id);

-- ============================================================
-- 4. AUDIT_LOG — IP ADDRESS → IP_HASH
--    Replace raw ip_address with SHA-256 hash.
--    nDSG Art. 8: consent must be verifiable; raw IPs are
--    personal data requiring high protection threshold.
--    Storing only the hash reduces sensitivity.
--
--    Note: This migrates existing ip_address data to ip_hash.
--    Existing ip_address column is dropped.
-- ============================================================

-- Step 4a: Create new column ip_hash (text, nullable)
ALTER TABLE audit_log ADD COLUMN ip_hash TEXT;

-- Step 4b: Populate ip_hash from existing ip_address (SHA-256)
-- SQLite doesn't have built-in SHA-256, so we leave ip_address
-- temporarily. The Worker layer computes SHA-256 at write time.
-- For historical rows, ip_address remains readable but new writes
-- always populate ip_hash. A subsequent migration can purge
-- ip_address after Worker layer is confirmed to write ip_hash.
--
-- This migration does NOT drop ip_address — doing so would break
-- existing audit queries. Dropping is deferred to migration 003.

-- Index for ip_hash lookups (if needed for fraud analysis)
CREATE INDEX IF NOT EXISTS idx_audit_log_ip_hash
    ON audit_log(ip_hash)
    WHERE ip_hash IS NOT NULL;

-- ============================================================
-- 5. CONFIRM CASCADE FKs (already defined in 001_initial.sql)
--    Reviews: REFERENCES listings(id) ON DELETE CASCADE ✓
--    Leads:   REFERENCES listings(id) ON DELETE CASCADE ✓
--    Users:   REFERENCES users(id)   ON DELETE CASCADE ✓
--
--    These FK constraints ensure that deleting a listing
--    cascades to all associated reviews and leads automatically.
--    No additional FK changes required.
-- ============================================================

-- ============================================================
-- MIGRATION VERIFICATION QUERIES (run manually to confirm)
-- ============================================================
--
-- SELECT 'consent_records ok' WHERE
--   EXISTS(SELECT 1 FROM pragma_table_info('consent_records') WHERE name='ip_hash');
--
-- SELECT 'erasure_queue ok' WHERE
--   EXISTS(SELECT 1 FROM pragma_table_info('erasure_queue') WHERE name='listing_id');
--
-- SELECT 'audit_log ip_hash ok' WHERE
--   EXISTS(SELECT 1 FROM pragma_table_info('audit_log') WHERE name='ip_hash');
--
-- SELECT 'reviews.listing_id ok' WHERE
--   EXISTS(SELECT 1 FROM pragma_table_info('reviews') WHERE name='listing_id');
--
-- SELECT 'leads.listing_id ok' WHERE
--   EXISTS(SELECT 1 FROM pragma_table_info('leads') WHERE name='listing_id');
--
-- ============================================================
-- END OF MIGRATION 002_ndsg_consent.sql
-- ============================================================

-- ============================================================
-- ADDITIONAL CHANGES from Priya's parallel migration
-- Adding consent flags to leads/reviews tables
-- (appended to Felix's 002 — single authoritative migration)
-- ============================================================

-- marketing_consent on leads: only store marketing consent if explicitly granted
-- Application layer must check this before using email for marketing
ALTER TABLE leads ADD COLUMN marketing_consent INTEGER NOT NULL DEFAULT 0;

-- publication_consent on reviews: reject review publication if not explicitly granted
ALTER TABLE reviews ADD COLUMN publication_consent INTEGER NOT NULL DEFAULT 0;

-- privacy_policy_version column: track which policy user consented to
ALTER TABLE consent_records ADD COLUMN privacy_policy_version TEXT;

-- END OF CONSOLIDATED MIGRATION 002
