# Swiss Directory — Frontend

React + TypeScript + Vite app, deployed at **https://swisstrades-ch.pages.dev**

## Pages

| Route | Page | Description |
|-------|------|-------------|
| `/` | Home | Hero, search bar, category cards |
| `/search` | Search | Results list with filters (canton, trade, city) |
| `/business/:id` | Business Detail | Full listing, reviews, lead form, Schema.org JSON-LD |
| `/auth/login` | Login | Email + password |
| `/auth/register` | Register | Business account signup |
| `/dashboard` | Dashboard | Manage listings, leads, account |
| `/pricing` | Pricing | Free vs. Premium tier comparison |

## i18n

DE / FR / IT — language switcher in navbar, all content localized.

## Scripts

```bash
npm install
npm run dev          # local dev
npm run build        # production build
npm run preview      # preview build
npm run test:e2e     # Playwright E2E tests
npx playwright install --with-deps  # install browsers
```

## E2E Tests

Tests are in `tests/e2e/`. Currently covers:
- Search flow (with/without filters, empty results)
- Listing detail (JSON-LD, no XSS in business name)
- Lead form (consent checkboxes, marketing optional)
- Review form (consent required)
- Auth (login, register, password reset)
- Language switching (DE/FR/IT)
- Upload flow (presigned URL)

## API Integration

Frontend calls the Worker API at `https://swiss-directory-api.benclawbot.workers.dev`.

API client: `src/lib/api.ts`

```typescript
import { api } from './lib/api';

// All requests go through the typed API client
const listings = await api.listings.search({ trade_type: 'hvac', canton: 'ZH' });
const listing = await api.listings.get(id);
const lead = await api.leads.submit({ listing_id, customer_name, ... });
```

## Environment Variables

```
VITE_API_URL=https://swiss-directory-api.benclawbot.workers.dev
```

## Note

Google Maps requires an API key — currently shows a placeholder static map. Set `VITE_GOOGLE_MAPS_KEY` in Pages environment variables to enable the interactive map.
