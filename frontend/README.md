# Swiss-Directory Frontend

React SPA for the Swiss tradespeople directory (Swisstrades.ch). Built with Vite, React Router, and React Query.

## Getting Started

```bash
cd frontend
npm install
npm run dev       # dev server at http://localhost:5173 (proxies /api to localhost:8787)
npm run build     # production build → dist/
npm run preview   # preview production build locally
```

### Prerequisites

- Node.js 20+
- The Worker must be running locally (`cd worker && npx wrangler dev`) for API calls to work in dev mode.

---

## Project Structure

```
frontend/src/
├── App.tsx                  # Root component, routing, QueryClient + I18n setup
├── main.tsx                 # Entry point
├── assets/                  # Static images (hero.png, SVG logos)
├── components/
│   ├── business/            # LeadForm, ReviewWidget
│   ├── common/             # LanguageSwitcher, StarRating
│   ├── layout/             # Header, Footer
│   ├── search/             # FilterPanel, ListingCard, SearchBar
│   └── ui/                 # Badge, Button, Card, CookieBanner, ImageUpload, Input
├── hooks/
│   └── useUpload.ts         # Photo upload hook (presigned URL flow)
├── i18n/
│   ├── context.tsx          # I18nProvider — language state, t() function
│   └── useTranslation.ts   # useI18n() hook
├── lib/
│   └── api.ts              # API client (api.{searchListings, getListing, ...})
├── locales/
│   ├── de.json             # German
│   ├── fr.json             # French
│   └── it.json             # Italian
├── pages/
│   ├── HomePage.tsx
│   ├── SearchPage.tsx
│   ├── BusinessPage.tsx
│   ├── PricingPage.tsx
│   ├── AuthPage.tsx        # Login + Register
│   ├── DashboardPage.tsx
│   ├── AboutPage.tsx
│   ├── ContactPage.tsx
│   ├── TermsPage.tsx
│   └── PrivacyPage.tsx
└── styles/
    └── globals.css
```

---

## Environment Variables

| Variable | Description | Default |
|---|---|---|
| `VITE_API_URL` | API base URL (used in GitHub Actions build) | `http://localhost:8787` (dev) |

During development, no `.env` file is needed. The Vite dev server proxies `/api/*` to `http://localhost:8787` via `vite.config.ts`.

For production, `VITE_API_URL` is injected at build time via GitHub Actions secrets (`secrets.VITE_API_URL`).

---

## Deployment

### Cloudflare Pages + GitHub Actions

Pushes to `main` under `frontend/**` trigger `.github/workflows/deploy-frontend.yml` automatically:

1. `npm install`
2. `npm run build` with `VITE_API_URL` from secrets
3. `npx wrangler pages deploy dist`
4. Playwright smoke test against the deployed URL

**Required secrets:**

| Secret | Description |
|---|---|
| `CLOUDFLARE_API_TOKEN` | Cloudflare API token (Pages edit scope) |
| `CF_ACCOUNT_ID` | Cloudflare account ID |
| `VITE_API_URL` | Production API base URL (e.g. `https://api.swisstrades.ch`) |

### Manual Deploy

```bash
npm install
VITE_API_URL=https://api.swisstrades.ch npm run build
npx wrangler pages deploy dist --project-name=swisstrades-ch
```

---

## Features

- **Business Search** — Filter by trade type, canton, city, tier
- **Business Profiles** — Contact info, photos, reviews, localized descriptions
- **Lead Submission** — Customer inquiry form with nDSG consent
- **Reviews** — Star ratings with verified badge, business owner responses
- **Authentication** — Login, registration, JWT-based sessions
- **Owner Dashboard** — Manage listings, view leads, respond to reviews
- **Pricing** — Stripe-backed subscription management
- **Cookie Consent** — GDPR/nDSG-compliant banner
- **Internationalization** — DE / FR / IT

---

## Architecture

### Routing

React Router v7 handles client-side routing. All pages are code-split via `React.lazy()`:

```
/                    → HomePage
/search              → SearchPage
/business/:id       → BusinessPage
/pricing             → PricingPage
/auth/login          → LoginPage
/auth/register       → RegisterPage
/dashboard           → DashboardPage
/about               → AboutPage
/contact             → ContactPage
/terms               → TermsPage
/privacy             → PrivacyPage
```

### API Client

All API calls go through `src/lib/api.ts`. The base is set to `/api/v1` in dev (proxied by Vite) and `/api/v1` in production.

Key exports:
- `api.searchListings(params)` → `PaginatedResponse<Listing>`
- `api.getListing(id)` → `Listing`
- `api.getReviews(listingId)` → `PaginatedResponse<Review>`
- `api.submitLead(data)` → `Lead`
- `api.submitReview(data)` → `Review`
- `login(email, password)` → `AuthResponse`
- `register(email, password)` → `AuthResponse`

### State Management

React Query (`@tanstack/react-query`) handles server state (caching, revalidation, loading states). No Redux/Zustand — only React Query + local component state.

### Photo Upload Flow

1. `POST /api/upload/url` — get a presigned R2 PUT URL
2. `PUT <presigned_url>` — upload the image directly to R2
3. `PUT /listings/:id` — save the returned R2 key in the listing

---

## Internationalization (i18n)

### How It Works

The i18n system lives in `src/i18n/`. There is no external i18n library — it's a simple JSON-based solution.

**Locale files:** `src/locales/{de,fr,it}.json`

**Provider:** `I18nProvider` wraps the app in `App.tsx`. It:
- Reads/saves the current language from `localStorage` (`lang` key)
- Sets `data-lang` and `lang` attributes on `<html>` for CSS targeting
- Provides a `t(key)` function for translations

**Hook:** `useI18n()` returns `{ lang, setLang, t }`.

### Translation Function

`t("nav.search")` → looks up `nav.search` in the current locale JSON. Nested keys are supported (dot notation). Missing keys return the key itself.

### Adding a New Language

1. Create `src/locales/xx.json` with the same key structure as `de.json`
2. Add the import and entry in `src/i18n/context.tsx`:

```tsx
import xx from '../locales/xx.json';
const translations = { de, fr, it, xx };
```

3. Update the `Lang` type:

```ts
export type Lang = 'de' | 'fr' | 'it' | 'xx';
```

4. Update `LanguageSwitcher.tsx` to include the new language option.

---

## Testing

```bash
npm run test:e2e         # headless Playwright
npm run test:e2e:ui      # Playwright UI mode
npm run test:e2e:headed  # headed browser
```

See `TESTING.md` for Playwright conventions and troubleshooting.
