#!/usr/bin/env python3
"""
Swiss Directory — Seed Data Import
Loads 100 businesses into local SQLite dev DB for testing.
Usage: python3 scripts/import_seed.py [--dry-run]
"""
import argparse
import csv
import json
import sqlite3
import uuid
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).parent.parent
CSV_PATH = ROOT / 'scripts' / 'swiss_businesses_seed.csv'
DB_PATH = ROOT / 'dev.db'
SCHEMA_PATH = ROOT / 'worker' / 'migrations' / '001_initial.sql'

def now_iso():
    return datetime.now(timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')

def init_db():
    conn = sqlite3.connect(str(DB_PATH))
    conn.row_factory = sqlite3.Row
    schema = SCHEMA_PATH.read_text()
    conn.executescript(schema)
    conn.commit()
    return conn

def import_csv(conn, dry_run=False):
    rows = list(csv.DictReader(open(CSV_PATH, encoding='utf-8')))
    print(f'Importing {len(rows)} businesses...')
    imported = 0
    for i, row in enumerate(rows):
        biz_id = str(uuid.uuid4())
        owner_id = str(uuid.uuid4())
        now = now_iso()
        conn.execute('''
            INSERT INTO users (id, email, name, role, tier, lang, verified, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(email) DO UPDATE SET updated_at=excluded.updated_at
        ''', [owner_id, f'owner_{i+1}@swisstrades-placeholder.ch',
             row['business_name']+' Owner', 'business', 'free', 'DE', 0, now, now])
        conn.execute('''
            INSERT INTO listings (
                id, owner_id, business_name, trade_type, canton, city, postal_code,
                address, phone, email, website, languages, certifications,
                insurance_compatible, description, photo_keys, tier, status,
                created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ''', [
            biz_id, owner_id, row['business_name'], row['trade_type'],
            row['canton'], row['city'], row['postal_code'], row['address'],
            row['phone'], row['email'], row['website'],
            json.dumps([l.strip().upper() for l in row['languages'].split(',')]),
            json.dumps([c.strip() for c in row['certifications'].split(',') if c.strip()]),
            1 if row['insurance_compatible']=='1' else 0,
            json.dumps({'de': row['description_de'], 'fr': row['description_fr'], 'it': row['description_it']}),
            '[]', 'free', 'active', now, now,
        ])
        imported += 1
    conn.commit()
    print(f'Imported {imported}/{len(rows)} businesses')
    add_reviews(conn)
    return imported

def add_reviews(conn):
    import random
    businesses = conn.execute(
        "SELECT id FROM listings ORDER BY RANDOM() LIMIT 30"
    ).fetchall()
    reviewer_names = ['Markus Keller','Sandra Brunner','Thomas Meier','Claudia Graf',
                      'Andreas Weber','Petra Fischer','Stefan Huber','Daniela Schmid',
                      'Michael Braun','Julia Roth','David Keller','Sabine Frank']
    review_texts = [
        'Sehr professionell und zuverlässig. Sauber und pünktlich. Empfehlenswert!',
        'Gute Beratung, faire Preise. Freundliches Team, saubere Arbeit.',
        'Wir sind sehr zufrieden. Alles funktioniert einwandfrei.',
        'Kompetent und schnell. Gerne wieder.',
        'Toller Service, sehr gute Qualität.',
        'Fairer Preis, super Arbeit.',
    ]
    random.seed(42)
    count = 0
    for biz in businesses:
        for _ in range(random.randint(1, 3)):
            rev_id = str(uuid.uuid4())
            now = now_iso()
            conn.execute('''
                INSERT INTO reviews (id,business_id,reviewer_name,rating,text,verified,verified_at,created_at,updated_at)
                VALUES (?,?,?,?,?,?,?,?,?)
            ''', [rev_id, biz[0], random.choice(reviewer_names),
                  random.choice([4,4,5,5,5]), random.choice(review_texts),
                  1, now, now, now])
            count += 1
    conn.commit()
    print(f'Added {count} verified reviews to {len(businesses)} businesses')

def verify(conn):
    total = conn.execute("SELECT COUNT(*) FROM listings").fetchone()[0]
    by_trade = dict(conn.execute("SELECT trade_type, COUNT(*) FROM listings GROUP BY trade_type").fetchall())
    reviews = conn.execute("SELECT COUNT(*) FROM reviews").fetchone()[0]
    users = conn.execute("SELECT COUNT(*) FROM users").fetchone()[0]
    print(f'\nVerification:')
    print(f'  Listings: {total} — {by_trade}')
    print(f'  Users: {users}')
    print(f'  Reviews: {reviews}')
    print(f'\nDB: {DB_PATH}')

if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--dry-run', action='store_true')
    args = parser.parse_args()
    print('Swiss Directory — Seed Import\n')
    if args.dry_run:
        rows = list(csv.DictReader(open(CSV_PATH, encoding='utf-8')))
        for row in rows[:5]:
            print(f"  [{row['trade_type']}] {row['business_name']}")
        print(f'  ... ({len(rows)} total)')
    else:
        conn = init_db()
        import_csv(conn)
        verify(conn)
