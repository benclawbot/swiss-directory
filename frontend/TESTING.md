# Frontend Smoke Test Guide

Canonical smoke tests for the Swiss-Directory SPA using Playwright.

## Prerequisites

```bash
npm install
npx playwright install --with-deps chromium
```

Requires a running frontend dev server (e.g., `npm run dev` on port 5173) or a deployed URL.

## Test File

Save as `frontend/smoke.test.js` (or `e2e/smoke.test.js`):

```js
const { chromium } = require('playwright');

const BASE = process.env.FRONTEND_URL || 'http://localhost:5173';

async function runSmokeTests() {
  const browser = await chromium.launch();
  const context = await browser.newContext();
  const page = await context.newPage();

  const errors = [];

  // Capture console errors
  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      errors.push(`[console.error] ${msg.text()}`);
    }
  });

  // Capture page errors
  page.on('pageerror', (err) => {
    errors.push(`[pageerror] ${err.message}`);
  });

  const routes = [
    { path: '/', label: 'Home' },
    { path: '/auth/login', label: 'Login' },
    { path: '/search', label: 'Search' },
    { path: '/listings', label: 'Listings' },
  ];

  for (const route of routes) {
    errors.length = 0; // reset per route
    console.log(`\nTesting ${route.label} (${route.path})...`);

    try {
      const response = await page.goto(`${BASE}${route.path}`, {
        waitUntil: 'networkidle',
        timeout: 15000,
      });

      if (!response || response.status() >= 400) {
        console.error(`  ❌ HTTP ${response?.status() || 'no response'}`);
        process.exitCode = 1;
        continue;
      }

      // Wait a moment for any delayed console errors
      await page.waitForTimeout(1000);

      if (errors.length > 0) {
        console.error(`  ❌ Console errors detected:`);
        errors.forEach((e) => console.error(`     ${e}`));
        process.exitCode = 1;
      } else {
        console.log(`  ✅ ${route.label} — OK (HTTP ${response.status()})`);
      }
    } catch (err) {
      console.error(`  ❌ Navigation failed: ${err.message}`);
      process.exitCode = 1;
    }
  }

  await browser.close();

  if (process.exitCode === 1) {
    console.error('\n❌ Smoke tests FAILED');
    process.exit(1);
  } else {
    console.log('\n✅ All smoke tests passed');
  }
}

runSmokeTests();
```

## Running the Tests

```bash
# Start the dev server first (in another terminal)
cd frontend && npm run dev

# Run smoke tests
node smoke.test.js

# Against a deployed URL
FRONTEND_URL=https://your-app.pages.dev node smoke.test.js
```

## CI Integration (GitHub Actions)

Add to `.github/workflows/smoke-test.yml`:

```yaml
name: Smoke Tests

on:
  push:
    branches: [main]
    paths: ['frontend/**']
  workflow_dispatch:

jobs:
  smoke-test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4

      - name: Setup Node
        uses: actions/setup-node@v4
        with:
          node-version: '20'
          cache: 'npm'
          cache-dependency-path: frontend/package-lock.json

      - name: Install deps
        run: npm ci
        working-directory: frontend

      - name: Install Playwright
        run: npx playwright install --with-deps chromium

      - name: Start dev server
        run: npm run dev &
        working-directory: frontend

      - name: Wait for server
        run: npx wait-on http://localhost:5173 --timeout 30000

      - name: Run smoke tests
        run: node smoke.test.js
        working-directory: frontend
```

## Key Points

- **Use Playwright (browser), not curl** — the SPA renders client-side; curl only tests the initial HTML shell
- **Wait for `networkidle`** — ensures all JS has loaded and async data fetching is complete before asserting
- **Fail on any console error** — even non-fatal console errors often indicate real bugs
- **Reset error buffer per route** — console errors are per-route; don't carry failures across routes
