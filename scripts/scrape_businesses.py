#!/usr/bin/env python3
"""
Swiss Directory — Real Business Data Scraper
Uses openclaw-search (SearxNG) to find businesses, then fetches their websites
to extract real descriptions, certifications, and contact data.

Usage:
    python3 scripts/scrape_businesses.py          # scrape all 4 categories
    python3 scripts/scrape_businesses.py --dry    # test run
    python3 scripts/scrape_businesses.py --count 50   # max per category
"""
import argparse
import csv
import json
import re
import subprocess
import sys
import time
import urllib.parse
from pathlib import Path
from typing import Optional

ROOT = Path(__file__).parent.parent
OUT_PATH = ROOT / 'scripts' / 'swiss_businesses_seed.csv'
SEARCH_SKILL = Path.home() / '.openclaw' / 'skills' / 'openclaw-search'

TRADE_QUERIES = {
    'hvac': [
        'Heizungsbauer Firma Zürich site:ch',
        'Heizung Installateur Zürich site:ch',
        'Heizungsfirma Kanton Zürich site:ch',
    ],
    'plumber': [
        'Sanitär Installateur Zürich site:ch',
        'Sanitärfirma Zürich site:ch',
        'Plombier Zürich site:ch',
    ],
    'electrician': [
        'Elektriker Firma Zürich site:ch',
        'Elektroinstallateur Zürich site:ch',
        'Électricien Zürich site:ch',
    ],
    'heat_pump': [
        'Wärmepumpe Installation Zürich site:ch',
        'Wärmepumpen Firma Zürich site:ch',
        'Pompe à chaleur Zürich site:ch',
    ],
}

CANTONS = ['ZH']  # Focus on Zürich for MVP

SEARXNG_URL = 'http://localhost:8888'

def search_businesses(query: str, pages: int = 2) -> list[dict]:
    """Run search via direct SearxNG API call."""
    results = []
    seen = set()
    for page in range(1, pages + 1):
        params = urllib.parse.urlencode({
            'q': query,
            'format': 'json',
            'safesearch': '0',
            'pageno': str(page),
        })
        url = f'{SEARXNG_URL}/search?{params}'
        try:
            result = subprocess.run(
                ['curl', '-s', '-L', '--max-time', '15',
                 '-H', 'Accept: application/json',
                 url],
                capture_output=True, text=True, timeout=20
            )
            if result.returncode != 0:
                continue
            data = json.loads(result.stdout)
            for r in data.get('results', []):
                u = r.get('url', '')
                if u and u not in seen and 'local.ch' not in u and 'search.ch' not in u and 'linkedin' not in u:
                    seen.add(u)
                    results.append({'url': u, 'title': r.get('title', ''), 'snippet': r.get('snippet', '')})
        except Exception as e:
            print(f'  [search error] {e}', file=sys.stderr)
            continue
        time.sleep(0.5)
    return results

def fetch_url(url: str, timeout: int = 10) -> Optional[str]:
    """Fetch URL content. Returns None on failure."""
    try:
        result = subprocess.run(
            ['curl', '-s', '-L', '--max-time', str(timeout),
             '-A', 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
             '-H', 'Accept-Language: de-CH,de,en;q=0.9',
             url],
            capture_output=True,
            text=True,
            timeout=timeout + 5
        )
        if result.returncode == 0 and len(result.stdout) > 100:
            return result.stdout
        return None
    except Exception:
        return None

def extract_text(html: str, patterns: list) -> Optional[str]:
    """Try each regex pattern, return first match stripped."""
    for p in patterns:
        m = re.search(p, html, re.IGNORECASE | re.DOTALL)
        if m and m.lastindex is not None:
            return m.group(1).strip()[:500]
    return None

def extract_meta(html: str) -> dict:
    """Extract OpenGraph and meta description."""
    out = {}
    # description meta
    m = re.search(r'<meta[^>]+name=["\']description["\'][^>]+content=["\']([^"\']+)["\']', html, re.IGNORECASE)
    if not m:
        m = re.search(r'<meta[^>]+content=["\']([^"\']+)["\'][^>]+name=["\']description["\']', html, re.IGNORECASE)
    if m:
        out['description'] = m.group(1).strip()[:500]

    # og:title
    m = re.search(r'<meta[^>]+property=["\']og:title["\'][^>]+content=["\']([^"\']+)["\']', html, re.IGNORECASE)
    if not m:
        m = re.search(r'<meta[^>]+content=["\']([^"\']+)["\'][^>]+property=["\']og:title["\']', html, re.IGNORECASE)
    if m:
        out['og_title'] = m.group(1).strip()

    # og:image (may indicate photos)
    m = re.search(r'<meta[^>]+property=["\']og:image["\'][^>]+content=["\']([^"\']+)["\']', html, re.IGNORECASE)
    if m:
        out['og_image'] = m.group(1).strip()

    # email
    email = extract_emails(html)
    if email:
        out['email'] = email[0]

    # phone
    phone = extract_phones(html)
    if phone:
        out['phone'] = phone[0]

    # address
    addr = extract_address(html)
    if addr:
        out['address'] = addr

    return out

def extract_emails(text: str) -> list:
    emails = re.findall(r'[a-zA-Z0-9._%+\-]+@[a-zA-Z0-9.\-]+\.[a-zA-Z]{2,}', text)
    # Filter out noreply, example, test, etc.
    return [e for e in emails if not any(b in e.lower() for b in ['noreply','example','test','domain','localhost'])]

def extract_phones(text: str) -> list:
    # Swiss phone numbers
    phones = re.findall(r'(?:\+41|0041|0)[1-9][\s\-.]?\d{2}[\s\-.]?\d{3}[\s\-.]?\d{2}[\s\-.]?\d{2}', text)
    return [p.strip() for p in phones if len(p) > 8]

def extract_address(html: str) -> Optional[str]:
    # Look for common address patterns
    patterns = [
        r'<address[^>]*>(.*?)</address>',
        r'(?i)([A-ZÄÖÜ][a-zäöü]+(?:strasse|strasse|strasse|weg|platz|allee|strasse)\s+\d+[a-zA-Z]?)',
        r'(?i)([A-ZÄÖÜ][a-zäöü]+\s+\d+,\s*\d{4}\s+[A-ZÄÖÜ][a-zäöü]+)',
    ]
    for p in patterns:
        m = re.search(p, html, re.DOTALL)
        if m:
            addr = re.sub(r'<[^>]+>', ' ', m.group(1)).strip()
            addr = re.sub(r'\s+', ' ', addr)
            if len(addr) > 5:
                return addr[:100]
    return None

def detect_certifications(text: str) -> list:
    """Detect Swiss certifications from text."""
    certs = []
    lower = text.lower()
    if any(w in lower for w in ['suissetec', 'suisset']):
        certs.append('Suissetec')
    if any(w in lower for w in ['estv35', 'estv 35']):
        certs.append('ESTV35')
    if any(w in lower for w in ['gaz', 'gas', 'erdgas']):
        certs.append('GAZ')
    if any(w in lower for w in ['fws', 'fws-zertifiziert']):
        certs.append('FWS')
    if any(w in lower for w in ['minergie']):
        certs.append('Minergie')
    if any(w in lower for w in ['geak', 'geak-certificat']):
        certs.append('GEAK')
    if any(w in lower for w in ['vsei', 'elektro vsei']):
        certs.append('VSEI')
    if any(w in lower for w in ['esti', 'estif']):
        certs.append('ESTI')
    if any(w in lower for w in ['svg', 'svgk', 'sanitär verband']):
        certs.append('SVK')
    if any(w in lower for w in ['nagal', 'nagas']):
        certs.append('NAGAL')
    return list(dict.fromkeys(certs))  # preserve order, dedupe

def detect_languages(text: str) -> list:
    """Detect languages from page content."""
    langs = ['de']  # default Swiss German
    lower = text.lower()
    fr_keywords = ['français', 'french', 'parler français', 'Sprache français']
    it_keywords = ['italiano', 'italienisch', 'parler italiano']
    if any(w in lower for w in fr_keywords):
        langs.append('fr')
    if any(w in lower for w in it_keywords):
        langs.append('it')
    return langs

def scrape_business(url: str, trade_type: str) -> Optional[dict]:
    """Fetch a business website and extract structured data."""
    html = fetch_url(url)
    if not html:
        return None

    meta = extract_meta(html)
    body_text = re.sub(r'<[^>]+>', ' ', html)
    body_text = re.sub(r'\s+', ' ', body_text)

    certs = detect_certifications(body_text)
    langs = detect_languages(body_text)

    # Extract business name — try multiple sources in order
    name = None
    # 1. og:site_name
    m = re.search(r'<meta[^>]+property=["\']og:site_name["\'][^>]+content=["\']([^"\']+)["\']', html, re.IGNORECASE)
    if not m:
        m = re.search(r'<meta[^>]+content=["\']([^"\']+)["\'][^>]+property=["\']og:site_name["\']', html, re.IGNORECASE)
    if m:
        name = m.group(1).strip()
    # 2. First h1
    if not name:
        m = re.search(r'<h1[^>]*>([^<]+)</h1>', html, re.IGNORECASE)
        if m:
            name = m.group(1).strip()
    # 3. Clean title tag
    if not name:
        title = meta.get('og_title', '') or meta.get('title', '')
        name = re.sub(r'\s*[-|–\|\u2013]\s*.+$', '', title).strip()
        name = re.sub(r'^\s*(Home|Willkommen|Jobs?\s|in\s|Switzerland|Bitrix|1&amp)\s*', '', name, flags=re.IGNORECASE).strip()
        name = re.sub(r'\s*\|\s*.+$', '', name).strip()
        name = re.sub(r'\s*–\s*.+$', '', name).strip()
    # 4. Domain fallback
    if not name or len(name) < 3:
        domain = urllib.parse.urlparse(url).netloc
        name = re.sub(r'^(www\.|m\.|mobile\.)', '', domain)
        name = re.sub(r'\.(ch|com|org|net|de|fr|it)$', '', name, flags=re.IGNORECASE)
        name = name.title().replace('-', ' ').strip()

    # Reject obvious non-business titles
    generic_titles = {'home','willkommen','index','jobs','job','jobs in switzerland','contact','about','default'}
    if name.lower().strip() in generic_titles:
        domain = urllib.parse.urlparse(url).netloc
        name = re.sub(r'^(www\.|m\.|mobile\.)', '', domain)
        name = re.sub(r'\.(ch|com|org|net|de|fr|it)$', '', name, flags=re.IGNORECASE)
        name = name.title().replace('-', ' ').strip()

    name = name[:80]

    # Extract postal code + city from address or body
    postal_match = re.search(r'\b(\d{4})\s+([A-ZÄÖÜ][a-zäöü]+)', body_text)
    postal = postal_match.group(1) if postal_match else '8000'
    city = postal_match.group(2) if postal_match else 'Zürich'

    # Build description
    desc = meta.get('description', '')
    if not desc or len(desc) < 20:
        # Try to find a paragraph
        desc = extract_text(body_text, [
            r'(?i)Wir\s+bieten[^.]{20,200}',
            r'(?i)Ihr\s+(?:Partner|Spezialist|Partner)[^.]{20,200}',
            r'(?i)Willkommen[^.]{20,200}',
            r'(?i)Über\s+uns[^.]{20,200}',
        ]) or ''
    desc = re.sub(r'\s+', ' ', desc).strip()[:400]

    result = {
        'name': name,
        'trade_type': trade_type,
        'url': url,
        'address': meta.get('address', ''),
        'postal_code': postal,
        'city': city,
        'phone': meta.get('phone', ''),
        'email': meta.get('email', ''),
        'website': url,
        'description': desc,
        'certifications': ','.join(certs),
        'languages': ','.join(langs),
        'insurance_compatible': '1' if certs else '0',
    }
    return result

def load_existing_csv() -> set:
    """Load existing business names to avoid duplicates."""
    csv_path = OUT_PATH
    if not csv_path.exists():
        return set()
    names = set()
    try:
        with open(csv_path, encoding='utf-8') as f:
            reader = csv.DictReader(f)
            for row in reader:
                names.add(row.get('business_name', '').lower())
    except Exception:
        pass
    return names

def main():
    parser = argparse.ArgumentParser(description='Scrape real Swiss trades businesses')
    parser.add_argument('--dry', action='store_true', help='Dry run (show what would be scraped)')
    parser.add_argument('--count', type=int, default=25, help='Max businesses per category')
    parser.add_argument('--category', help='Only scrape one category: hvac/plumber/electrician/heat_pump')
    args = parser.parse_args()

    print('Swiss Directory — Real Business Scraper')
    print(f'Target: {args.count} per category\n')

    all_businesses = []
    seen_urls = set()
    seen_names = load_existing_csv()

    categories = [args.category] if args.category else list(TRADE_QUERIES.keys())

    for trade in categories:
        queries = TRADE_QUERIES[trade]
        print(f'[{trade.upper()}] Searching ({len(queries)} queries)...')

        all_search_results = []
        for query in queries:
            results = search_businesses(query, pages=2)
            print(f'  "{query[:50]}" → {len(results)} results')
            for r in results:
                if r['url'] not in seen_urls:
                    seen_urls.add(r['url'])
                    all_search_results.append(r)
            time.sleep(1)  # be polite

        # Scrape top candidates
        to_scrape = all_search_results
        scraped = 0
        for r in to_scrape:
            if scraped >= args.count:
                break

            print(f'  Scraping: {r["url"]}... ', end='', flush=True)
            biz = scrape_business(r['url'], trade)
            if biz and biz['name'] and biz['name'].lower() not in seen_names:
                all_businesses.append(biz)
                seen_names.add(biz['name'].lower())
                print(f'✓ {biz["name"][:40]}')
                scraped += 1
            else:
                print('✗ (skipped)')
            time.sleep(2)  # be polite to servers

        print(f'  → {scraped} new businesses added for {trade}\n')

    if not all_businesses:
        print('No new businesses scraped.')
        return

    # Write to CSV
    fieldnames = ['business_name','trade_type','canton','city','postal_code','address',
                  'phone','email','website','languages','certifications',
                  'insurance_compatible','description_de','description_fr','description_it']

    with open(OUT_PATH, 'w', newline='', encoding='utf-8') as f:
        writer = csv.DictWriter(f, fieldnames=fieldnames)
        writer.writeheader()
        for b in all_businesses:
            writer.writerow({
                'business_name': b.get('name', ''),
                'trade_type': b.get('trade_type', ''),
                'canton': 'ZH',
                'city': b.get('city', 'Zürich'),
                'postal_code': b.get('postal_code', ''),
                'address': b.get('address', ''),
                'phone': b.get('phone', ''),
                'email': b.get('email', ''),
                'website': b.get('website', ''),
                'languages': b.get('languages', 'de'),
                'certifications': b.get('certifications', ''),
                'insurance_compatible': b.get('insurance_compatible', '0'),
                'description_de': b.get('description', ''),
                'description_fr': b.get('description', ''),
                'description_it': b.get('description', ''),
            })

    print(f'\nWritten {len(all_businesses)} businesses to {OUT_PATH}')
    for t in categories:
        cnt = sum(1 for b in all_businesses if b['trade_type'] == t)
        print(f'  {t}: {cnt}')

if __name__ == '__main__':
    main()
