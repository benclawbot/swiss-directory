-- ============================================================
-- Swiss Directory — D1 Initial Migration
-- Author: Felix (DB Architect)
-- Date: 2026-03-27
-- Version: 001_initial
-- Target: Cloudflare D1 (SQLite) — prod + dev
-- Status: Applied to base schema, ready for wrangler d1 migrations apply
-- ============================================================
--
-- MIGRATION STRATEGY:
--   wrangler d1 migrations apply swiss-directory --filename=001_initial.sql
--
-- R2 KEY NAMING CONVENTION (photo_keys column):
--   Format: "listings/{business_uuid}/photo-{index}.{ext}"
--   Examples:
--     listings/abc123-def456/photo-1.jpg
--     listings/abc123-def456/photo-2.jpg
--     listings/abc123-def456/photo-3.png
--   - {business_uuid} = listings.id (UUID v4)
--   - {index} = 1-based display order (photo-1 = primary/hero image)
--   - {ext} = original file extension (jpg, png, webp)
--   - D1 stores KEYS only (~50-100 bytes each), NOT full R2 URLs (~150 bytes)
--   - Presigned URLs generated at runtime via Worker (TTL: 5 min)
--   - Custom domain concatenation: https://images.swisstrades.ch/ + key
--
-- ARCHITECTURE: R2 = photo bytes | D1 = metadata + keys
--   Never store full R2 URLs in D1 (violates 5MB D1 storage limit)
-- ============================================================

-- ============================================================
-- 1. USERS TABLE
-- ============================================================
CREATE TABLE IF NOT EXISTS users (
    id                          TEXT PRIMARY KEY,          -- UUID v4
    email                       TEXT NOT NULL UNIQUE,
    name                        TEXT,
    role                        TEXT NOT NULL DEFAULT 'user'
                                                    CHECK(role IN ('user', 'business', 'admin')),
    stripe_customer_id          TEXT,                       -- Stripe Customer reference
    stripe_subscription_id      TEXT,
    stripe_price_id             TEXT,                       -- CHF 30-50/mo plan
    stripe_current_period_end   TEXT,                       -- Subscription expiry (ISO8601)
    tier                        TEXT NOT NULL DEFAULT 'free'
                                                    CHECK(tier IN ('free', 'premium')),
    lang                        TEXT NOT NULL DEFAULT 'de',  -- de|fr|it
    verified                    INTEGER NOT NULL DEFAULT 0,  -- 0|1
    password_hash               TEXT,                       -- bcrypt/PBKDF2 hash (NULL for OAuth-only users)
    created_at                  TEXT NOT NULL
                                    DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
    updated_at                  TEXT NOT NULL
                                    DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

-- Users indexes
CREATE UNIQUE INDEX IF NOT EXISTS idx_users_email ON users(email);
CREATE INDEX IF NOT EXISTS idx_users_tier ON users(tier);

-- ============================================================
-- 2. LISTINGS TABLE (renamed from: businesses)
--    Stores business/trade directory listings (Swiss tradespeople)
-- ============================================================
CREATE TABLE IF NOT EXISTS listings (
    id                      TEXT PRIMARY KEY,   -- UUID v4
    owner_id                TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    business_name           TEXT NOT NULL,      -- Business display name (used in FTS5)

    -- Classification
    trade_type              TEXT NOT NULL,      -- HVAC|plumber|electrician|heat_pump|other
    canton                  TEXT NOT NULL DEFAULT 'ZH',
    city                    TEXT NOT NULL,
    postal_code             TEXT,
    address                 TEXT,

    -- Contact
    phone                   TEXT,
    email                   TEXT,
    website                 TEXT,

    -- Attributes
    languages               TEXT NOT NULL DEFAULT '["de"]',   -- JSON: ["de","fr","it"]
    certifications          TEXT NOT NULL DEFAULT '[]',        -- JSON: ["suissetec","ESTV35"]
    insurance_compatible    INTEGER,                            -- NULL|0|1

    -- Localized content — JSON (see §3 Localization Strategy in schema.md)
    description             TEXT NOT NULL DEFAULT '{}',         -- JSON: {"de":"...","fr":"...","it":"..."}

    -- Media — R2 KEYS ONLY (not full URLs)
    -- R2 key format: "listings/{id}/photo-{n}.{ext}"
    -- Generate presigned R2 URLs at runtime via Worker (TTL 5 min).
    -- D1 stores ~50-100 byte keys, NOT ~150 byte URLs — critical for 5MB D1 limit.
    photo_keys              TEXT NOT NULL DEFAULT '[]',         -- JSON: ["listings/uuid/photo-1.jpg",...]

    -- Tier & Stripe
    tier                    TEXT NOT NULL DEFAULT 'free'
                                                CHECK(tier IN ('free', 'premium')),
    stripe_customer_id      TEXT,
    stripe_subscription_id   TEXT,
    stripe_price_id         TEXT,               -- CHF 30-50/mo plan

    -- Status
    status                  TEXT NOT NULL DEFAULT 'active'
                                                CHECK(status IN ('active','suspended','deleted')),

    -- Timestamps
    created_at              TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
    updated_at              TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
    deleted_at              TEXT                                -- soft delete
);

-- Listings indexes (critical for D1 query performance)
CREATE INDEX IF NOT EXISTS idx_listings_trade_canton_tier
    ON listings(trade_type, canton, tier)
    WHERE status = 'active';

CREATE INDEX IF NOT EXISTS idx_listings_created_at
    ON listings(created_at DESC)
    WHERE status = 'active';

CREATE INDEX IF NOT EXISTS idx_listings_owner
    ON listings(owner_id);

-- ============================================================
-- 3. REVIEWS TABLE
-- ============================================================
CREATE TABLE IF NOT EXISTS reviews (
    id                  TEXT PRIMARY KEY,   -- UUID v4
    listing_id         TEXT NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
                                                -- FK: listings.id

    -- Reviewer
    reviewer_name       TEXT NOT NULL,
    reviewer_email      TEXT,               -- kept private, optional

    -- Content
    rating              INTEGER NOT NULL CHECK(rating BETWEEN 1 AND 5),
    text                TEXT NOT NULL,
    response_text       TEXT,               -- business owner response

    -- Verification
    verified            INTEGER NOT NULL DEFAULT 0 CHECK(verified IN (0,1)),
    verified_at         TEXT,

    -- Timestamps
    created_at          TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
    updated_at          TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

-- Reviews indexes
CREATE INDEX IF NOT EXISTS idx_reviews_business_rating
    ON reviews(listing_id, rating DESC)
    WHERE verified = 1;

CREATE INDEX IF NOT EXISTS idx_reviews_business_created
    ON reviews(listing_id, created_at DESC);

-- ============================================================
-- 4. LEADS TABLE
-- ============================================================
CREATE TABLE IF NOT EXISTS leads (
    id                      TEXT PRIMARY KEY,   -- UUID v4
    listing_id             TEXT NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
                                                    -- FK: listings.id

    -- Customer info
    customer_name           TEXT NOT NULL,
    customer_email          TEXT NOT NULL,
    customer_phone          TEXT,

    -- Lead details
    project_type            TEXT NOT NULL,      -- free_text — heat_pump_install|renovation|repair|other
    message                 TEXT NOT NULL,

    -- Processing
    status                  TEXT NOT NULL DEFAULT 'pending'
                                                CHECK(status IN ('pending','sent','viewed','converted','closed','bounced')),

    -- Revenue
    amount_chf              INTEGER NOT NULL DEFAULT 0,   -- in centimes (integer)
    stripe_payment_intent_id TEXT,

    -- Timestamps
    created_at              TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
    updated_at              TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
    sent_at                 TEXT,               -- when email was dispatched
    converted_at            TEXT                -- when lead turned into a customer
);

-- Leads indexes
CREATE INDEX IF NOT EXISTS idx_leads_status_created
    ON leads(status, created_at ASC);

CREATE INDEX IF NOT EXISTS idx_leads_listing_status
    ON leads(listing_id, status);

-- ============================================================
-- 5. STRIPE_EVENTS TABLE (idempotency for webhooks)
-- ============================================================
CREATE TABLE IF NOT EXISTS stripe_events (
    id              TEXT PRIMARY KEY,   -- Stripe event ID (idempotency key)
    type            TEXT NOT NULL,       -- e.g. 'customer.subscription.updated'
    processed_at    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
    payload         TEXT NOT NULL       -- Full JSON payload (for debugging/replay)
);

-- ============================================================
-- 5b. SESSIONS TABLE (JWT session tracking)
-- ============================================================
CREATE TABLE IF NOT EXISTS sessions (
    id          TEXT PRIMARY KEY,   -- UUID v4
    user_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at  TEXT NOT NULL,     -- ISO8601 expiry timestamp
    created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

CREATE INDEX IF NOT EXISTS idx_sessions_user    ON sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_sessions_expires ON sessions(expires_at);

-- ============================================================
-- 5c. PASSWORD_RESETS TABLE
-- ============================================================
CREATE TABLE IF NOT EXISTS password_resets (
    id          TEXT PRIMARY KEY,   -- UUID v4
    user_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token       TEXT NOT NULL UNIQUE,
    expires_at  TEXT NOT NULL,      -- ISO8601 expiry timestamp
    used_at     TEXT,                -- NULL = unused; ISO8601 = consumed
    created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

-- ============================================================
-- 6. AUDIT_LOG TABLE (nDSG compliance — Swiss data protection)
-- ============================================================
CREATE TABLE IF NOT EXISTS audit_log (
    id              TEXT PRIMARY KEY,   -- UUID v4
    table_name      TEXT NOT NULL,
    record_id       TEXT NOT NULL,
    action          TEXT NOT NULL CHECK(action IN ('INSERT','UPDATE','DELETE')),
    changed_by      TEXT,               -- user UUID (NULL for system)
    old_values      TEXT,               -- JSON snapshot BEFORE
    new_values      TEXT,               -- JSON snapshot AFTER
    ip_address      TEXT,
    created_at      TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

-- Audit log indexes
CREATE INDEX IF NOT EXISTS idx_audit_log_table_record ON audit_log(table_name, record_id);
CREATE INDEX IF NOT EXISTS idx_audit_log_created     ON audit_log(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_log_changed_by  ON audit_log(changed_by);

-- ============================================================
-- 7. FTS5 — FULL-TEXT SEARCH (listings)
-- ============================================================
-- Virtual table for business name/description search
-- Tokenizer: unicode61 (default, unicode-aware — handles German/French/Italian)
-- content='listings' links FTS to source table for sync triggers
-- ============================================================
CREATE VIRTUAL TABLE IF NOT EXISTS listings_fts USING fts5(
    business_name,
    description_de,       -- extracted at index time from JSON description column
    description_fr,
    description_it,
    trade_type,
    city,
    canton,
    content='listings',
    content_rowid='rowid'
);

-- ============================================================
-- 8. FTS5 SYNC TRIGGERS — listings
-- ============================================================
-- Keep listings_fts in sync with listings table
-- FTS5 content= table requires manual sync via triggers
-- ============================================================

CREATE TRIGGER IF NOT EXISTS listings_fts_insert
AFTER INSERT ON listings
BEGIN
    INSERT INTO listings_fts(rowid, business_name, description_de, description_fr, description_it, trade_type, city, canton)
    VALUES (
        new.rowid,
        new.business_name,
        json_extract(new.description, '$.de'),
        json_extract(new.description, '$.fr'),
        json_extract(new.description, '$.it'),
        new.trade_type,
        new.city,
        new.canton
    );
END;

CREATE TRIGGER IF NOT EXISTS listings_fts_update
AFTER UPDATE ON listings
BEGIN
    INSERT INTO listings_fts(listings_fts, rowid, business_name, description_de, description_fr, description_it, trade_type, city, canton)
    VALUES ('delete', old.rowid, old.business_name,
            json_extract(old.description, '$.de'),
            json_extract(old.description, '$.fr'),
            json_extract(old.description, '$.it'),
            old.trade_type, old.city, old.canton);

    INSERT INTO listings_fts(rowid, business_name, description_de, description_fr, description_it, trade_type, city, canton)
    VALUES (
        new.rowid,
        new.business_name,
        json_extract(new.description, '$.de'),
        json_extract(new.description, '$.fr'),
        json_extract(new.description, '$.it'),
        new.trade_type,
        new.city,
        new.canton
    );
END;

CREATE TRIGGER IF NOT EXISTS listings_fts_delete
AFTER DELETE ON listings
BEGIN
    INSERT INTO listings_fts(listings_fts, rowid, business_name, description_de, description_fr, description_it, trade_type, city, canton)
    VALUES ('delete', old.rowid, old.business_name,
            json_extract(old.description, '$.de'),
            json_extract(old.description, '$.fr'),
            json_extract(old.description, '$.it'),
            old.trade_type, old.city, old.canton);
END;

-- ============================================================
-- 9. AUDIT TRIGGERS — users
-- ============================================================
CREATE TRIGGER IF NOT EXISTS audit_users_insert
AFTER INSERT ON users
BEGIN
    INSERT INTO audit_log (id, table_name, record_id, action, changed_by, new_values, created_at)
    VALUES (
        lower(hex(randomblob(4))) || '-' || lower(hex(randomblob(2))) || '-4' || substr(lower(hex(randomblob(2))),2) || '-' || substr('89ab',abs(random()) % 4 + 1, 1) || substr(lower(hex(randomblob(2))),2) || '-' || lower(hex(randomblob(6))),
        'users', new.id, 'INSERT', NULL,
        json_object('id', new.id, 'email', new.email, 'role', new.role, 'tier', new.tier),
        strftime('%Y-%m-%dT%H:%M:%SZ', 'now')
    );
END;

CREATE TRIGGER IF NOT EXISTS audit_users_update
AFTER UPDATE ON users WHEN
    old.email != new.email OR old.role != new.role OR old.tier != new.tier OR old.verified != new.verified
BEGIN
    INSERT INTO audit_log (id, table_name, record_id, action, changed_by, old_values, new_values, created_at)
    VALUES (
        lower(hex(randomblob(4))) || '-' || lower(hex(randomblob(2))) || '-4' || substr(lower(hex(randomblob(2))),2) || '-' || substr('89ab',abs(random()) % 4 + 1, 1) || substr(lower(hex(randomblob(2))),2) || '-' || lower(hex(randomblob(6))),
        'users', new.id, 'UPDATE', NULL,
        json_object('id', old.id, 'email', old.email, 'role', old.role, 'tier', old.tier, 'verified', old.verified),
        json_object('id', new.id, 'email', new.email, 'role', new.role, 'tier', new.tier, 'verified', new.verified),
        strftime('%Y-%m-%dT%H:%M:%SZ', 'now')
    );
END;

CREATE TRIGGER IF NOT EXISTS audit_users_delete
AFTER DELETE ON users
BEGIN
    INSERT INTO audit_log (id, table_name, record_id, action, old_values, created_at)
    VALUES (
        lower(hex(randomblob(4))) || '-' || lower(hex(randomblob(2))) || '-4' || substr(lower(hex(randomblob(2))),2) || '-' || substr('89ab',abs(random()) % 4 + 1, 1) || substr(lower(hex(randomblob(2))),2) || '-' || lower(hex(randomblob(6))),
        'users', old.id, 'DELETE',
        json_object('id', old.id, 'email', old.email, 'role', old.role, 'tier', old.tier),
        strftime('%Y-%m-%dT%H:%M:%SZ', 'now')
    );
END;

-- ============================================================
-- 10. AUDIT TRIGGERS — listings
-- ============================================================
CREATE TRIGGER IF NOT EXISTS audit_listings_insert
AFTER INSERT ON listings
BEGIN
    INSERT INTO audit_log (id, table_name, record_id, action, changed_by, new_values, created_at)
    VALUES (
        lower(hex(randomblob(4))) || '-' || lower(hex(randomblob(2))) || '-4' || substr(lower(hex(randomblob(2))),2) || '-' || substr('89ab',abs(random()) % 4 + 1, 1) || substr(lower(hex(randomblob(2))),2) || '-' || lower(hex(randomblob(6))),
        'listings', new.id, 'INSERT', NULL,
        json_object('id', new.id, 'business_name', new.business_name, 'tier', new.tier, 'status', new.status, 'owner_id', new.owner_id),
        strftime('%Y-%m-%dT%H:%M:%SZ', 'now')
    );
END;

CREATE TRIGGER IF NOT EXISTS audit_listings_update
AFTER UPDATE ON listings WHEN
    old.id != new.id OR old.business_name != new.business_name OR
    old.tier != new.tier OR old.status != new.status OR old.owner_id != new.owner_id
BEGIN
    INSERT INTO audit_log (id, table_name, record_id, action, changed_by, old_values, new_values, created_at)
    VALUES (
        lower(hex(randomblob(4))) || '-' || lower(hex(randomblob(2))) || '-4' || substr(lower(hex(randomblob(2))),2) || '-' || substr('89ab',abs(random()) % 4 + 1, 1) || substr(lower(hex(randomblob(2))),2) || '-' || lower(hex(randomblob(6))),
        'listings', new.id, 'UPDATE', NULL,
        json_object('id', old.id, 'business_name', old.business_name, 'tier', old.tier, 'status', old.status),
        json_object('id', new.id, 'business_name', new.business_name, 'tier', new.tier, 'status', new.status),
        strftime('%Y-%m-%dT%H:%M:%SZ', 'now')
    );
END;

CREATE TRIGGER IF NOT EXISTS audit_listings_delete
AFTER DELETE ON listings
BEGIN
    INSERT INTO audit_log (id, table_name, record_id, action, old_values, created_at)
    VALUES (
        lower(hex(randomblob(4))) || '-' || lower(hex(randomblob(2))) || '-4' || substr(lower(hex(randomblob(2))),2) || '-' || substr('89ab',abs(random()) % 4 + 1, 1) || substr(lower(hex(randomblob(2))),2) || '-' || lower(hex(randomblob(6))),
        'listings', old.id, 'DELETE',
        json_object('id', old.id, 'business_name', old.business_name, 'tier', old.tier, 'status', old.status),
        strftime('%Y-%m-%dT%H:%M:%SZ', 'now')
    );
END;

-- ============================================================
-- 11. AUDIT TRIGGERS — reviews
-- ============================================================
CREATE TRIGGER IF NOT EXISTS audit_reviews_insert
AFTER INSERT ON reviews
BEGIN
    INSERT INTO audit_log (id, table_name, record_id, action, changed_by, new_values, created_at)
    VALUES (
        lower(hex(randomblob(4))) || '-' || lower(hex(randomblob(2))) || '-4' || substr(lower(hex(randomblob(2))),2) || '-' || substr('89ab',abs(random()) % 4 + 1, 1) || substr(lower(hex(randomblob(2))),2) || '-' || lower(hex(randomblob(6))),
        'reviews', new.id, 'INSERT', NULL,
        json_object('id', new.id, 'listing_id', new.listing_id, 'rating', new.rating, 'verified', new.verified),
        strftime('%Y-%m-%dT%H:%M:%SZ', 'now')
    );
END;

CREATE TRIGGER IF NOT EXISTS audit_reviews_update
AFTER UPDATE ON reviews WHEN
    old.id != new.id OR old.rating != new.rating OR old.verified != new.verified OR old.response_text != new.response_text
BEGIN
    INSERT INTO audit_log (id, table_name, record_id, action, changed_by, old_values, new_values, created_at)
    VALUES (
        lower(hex(randomblob(4))) || '-' || lower(hex(randomblob(2))) || '-4' || substr(lower(hex(randomblob(2))),2) || '-' || substr('89ab',abs(random()) % 4 + 1, 1) || substr(lower(hex(randomblob(2))),2) || '-' || lower(hex(randomblob(6))),
        'reviews', new.id, 'UPDATE', NULL,
        json_object('id', old.id, 'rating', old.rating, 'verified', old.verified),
        json_object('id', new.id, 'rating', new.rating, 'verified', new.verified),
        strftime('%Y-%m-%dT%H:%M:%SZ', 'now')
    );
END;

CREATE TRIGGER IF NOT EXISTS audit_reviews_delete
AFTER DELETE ON reviews
BEGIN
    INSERT INTO audit_log (id, table_name, record_id, action, old_values, created_at)
    VALUES (
        lower(hex(randomblob(4))) || '-' || lower(hex(randomblob(2))) || '-4' || substr(lower(hex(randomblob(2))),2) || '-' || substr('89ab',abs(random()) % 4 + 1, 1) || substr(lower(hex(randomblob(2))),2) || '-' || lower(hex(randomblob(6))),
        'reviews', old.id, 'DELETE',
        json_object('id', old.id, 'listing_id', old.listing_id, 'rating', old.rating),
        strftime('%Y-%m-%dT%H:%M:%SZ', 'now')
    );
END;

-- ============================================================
-- 12. AUDIT TRIGGERS — leads
-- ============================================================
CREATE TRIGGER IF NOT EXISTS audit_leads_insert
AFTER INSERT ON leads
BEGIN
    INSERT INTO audit_log (id, table_name, record_id, action, changed_by, new_values, created_at)
    VALUES (
        lower(hex(randomblob(4))) || '-' || lower(hex(randomblob(2))) || '-4' || substr(lower(hex(randomblob(2))),2) || '-' || substr('89ab',abs(random()) % 4 + 1, 1) || substr(lower(hex(randomblob(2))),2) || '-' || lower(hex(randomblob(6))),
        'leads', new.id, 'INSERT', NULL,
        json_object('id', new.id, 'listing_id', new.listing_id, 'status', new.status, 'amount_chf', new.amount_chf),
        strftime('%Y-%m-%dT%H:%M:%SZ', 'now')
    );
END;

CREATE TRIGGER IF NOT EXISTS audit_leads_update
AFTER UPDATE ON leads WHEN
    old.id != new.id OR old.status != new.status OR old.amount_chf != new.amount_chf
BEGIN
    INSERT INTO audit_log (id, table_name, record_id, action, changed_by, old_values, new_values, created_at)
    VALUES (
        lower(hex(randomblob(4))) || '-' || lower(hex(randomblob(2))) || '-4' || substr(lower(hex(randomblob(2))),2) || '-' || substr('89ab',abs(random()) % 4 + 1, 1) || substr(lower(hex(randomblob(2))),2) || '-' || lower(hex(randomblob(6))),
        'leads', new.id, 'UPDATE', NULL,
        json_object('id', old.id, 'status', old.status, 'amount_chf', old.amount_chf),
        json_object('id', new.id, 'status', new.status, 'amount_chf', new.amount_chf),
        strftime('%Y-%m-%dT%H:%M:%SZ', 'now')
    );
END;

CREATE TRIGGER IF NOT EXISTS audit_leads_delete
AFTER DELETE ON leads
BEGIN
    INSERT INTO audit_log (id, table_name, record_id, action, old_values, created_at)
    VALUES (
        lower(hex(randomblob(4))) || '-' || lower(hex(randomblob(2))) || '-4' || substr(lower(hex(randomblob(2))),2) || '-' || substr('89ab',abs(random()) % 4 + 1, 1) || substr(lower(hex(randomblob(2))),2) || '-' || lower(hex(randomblob(6))),
        'leads', old.id, 'DELETE',
        json_object('id', old.id, 'listing_id', old.listing_id, 'status', old.status),
        strftime('%Y-%m-%dT%H:%M:%SZ', 'now')
    );
END;

-- ============================================================
-- END OF MIGRATION 001_initial.sql
-- ============================================================
