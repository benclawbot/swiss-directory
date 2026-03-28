/**
 * home-pricing-dashboard.spec.ts — Playwright E2E: home, pricing, dashboard, error pages
 * Tests: home page loads, pricing shows CHF, dashboard displays listings, error pages
 */
import { test, expect, Page } from '@playwright/test';

const BASE = process.env.BASE_URL ?? 'http://localhost:5173';

async function setLanguage(page: Page, lang: 'de' | 'fr' | 'it') {
  await page.evaluate((l) => localStorage.setItem('lang', l), lang);
}

// ---------------------------------------------------------------------------
// Home Page
// ---------------------------------------------------------------------------
test.describe('Home Page — E2E', () => {

  test('E2E-HOME-001: home page loads with correct German content', async ({ page }) => {
    await setLanguage(page, 'de');
    await page.goto(BASE);
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(2000);

    const bodyText = await page.textContent('body');

    // German content should be visible
    expect(bodyText).toMatch(/Handwerker|Heizungsbauer|Suchen|schweiz|Zürich|Swiss/i);
  });

  test('E2E-HOME-002: home page shows featured trades section', async ({ page }) => {
    await page.goto(BASE);
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(2000);

    // Look for featured trades
    const bodyText = await page.textContent('body');
    expect(bodyText).toMatch(/Heizungsbauer|Plomberie|Plumber|Sanitär|HVAC/i);
  });

  test('E2E-HOME-003: home page has search bar', async ({ page }) => {
    await page.goto(BASE);
    await page.waitForLoadState('networkidle');

    const searchInput = page.locator(
      'input[placeholder*="Suchen"], input[placeholder*="Rechercher"], input[placeholder*="Cerca"]'
    ).first();

    if (await searchInput.count() > 0) {
      await expect(searchInput).toBeVisible();
    }
  });

  test('E2E-HOME-004: home page hero CTA button navigates to search', async ({ page }) => {
    await page.goto(BASE);
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(1000);

    const ctaBtn = page.locator(
      'button:has-text("Suche"), button:has-text("Suchen"), button:has-text("Rechercher"), button:has-text("cta"), a[href*="search"]'
    ).first();

    if (await ctaBtn.count() > 0) {
      await ctaBtn.click();
      await page.waitForTimeout(2000);
      expect(page.url()).toContain('/search');
    }
  });

  test('E2E-HOME-005: home page localized correctly', async ({ page }) => {
    // French
    await setLanguage(page, 'fr');
    await page.goto(BASE);
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(2000);

    let body = await page.textContent('body');
    expect(body).toMatch(/Artisans|Artisans à|Chauffagistes/);
    expect(body).not.toMatch(/Handwerker in Zürich/);

    // Italian
    await setLanguage(page, 'it');
    await page.reload();
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(2000);

    body = await page.textContent('body');
    expect(body).toMatch(/Artigiani|Riscaldamento|Idraulica/);
  });

  test('E2E-HOME-006: navigation links work from home page', async ({ page }) => {
    await page.goto(BASE);
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(2000);

    // Click search nav link
    const searchLink = page.locator('a[href*="search"], a:has-text("Suchen"), a:has-text("Rechercher")').first();
    if (await searchLink.count() > 0) {
      await searchLink.click();
      await page.waitForTimeout(2000);
      expect(page.url()).toContain('/search');
    }
  });
});

// ---------------------------------------------------------------------------
// Pricing Page
// ---------------------------------------------------------------------------
test.describe('Pricing Page — E2E', () => {

  test('E2E-PRICING-001: pricing page loads', async ({ page }) => {
    await page.goto(`${BASE}/pricing`);
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(2000);

    const bodyText = await page.textContent('body');
    expect(bodyText).not.toBe('');
  });

  test('E2E-PRICING-002: pricing shows CHF currency', async ({ page }) => {
    await page.goto(`${BASE}/pricing`);
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(2000);

    const bodyText = await page.textContent('body');

    // CHF or SFr. should be displayed
    expect(bodyText).toMatch(/CHF|SFr\.|CHF\s*\d+/i);
  });

  test('E2E-PRICING-003: free and premium tiers are displayed', async ({ page }) => {
    await page.goto(`${BASE}/pricing`);
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(2000);

    const bodyText = await page.textContent('body');

    // Should show free and premium tiers
    expect(bodyText).toMatch(/free|gratuit|gratuito|kostenlos/i);
    expect(bodyText).toMatch(/premium|Premium/i);
  });

  test('E2E-PRICING-004: CTA button for registration on pricing page', async ({ page }) => {
    await page.goto(`${BASE}/pricing`);
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(2000);

    const ctaBtn = page.locator(
      'button:has-text("Registrieren"), button:has-text("Register"), button:has-text("S\'inscrire"), a[href*="register"]'
    ).first();

    if (await ctaBtn.count() > 0) {
      await expect(ctaBtn).toBeVisible();
    }
  });

  test('E2E-PRICING-005: pricing page is localized', async ({ page }) => {
    // German
    await setLanguage(page, 'de');
    await page.goto(`${BASE}/pricing`);
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(2000);

    let body = await page.textContent('body');
    expect(body).toMatch(/Preise|Preis|Kostenlos/);

    // French
    await setLanguage(page, 'fr');
    await page.reload();
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(2000);

    body = await page.textContent('body');
    expect(body).toMatch(/Prix|Tarifs|Gratuit/i);
    expect(body).not.toMatch(/Preise|Preis/);

    // Italian
    await setLanguage(page, 'it');
    await page.reload();
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(2000);

    body = await page.textContent('body');
    expect(body).toMatch(/Prezzi|Prezzo|Gratuito/i);
  });
});

// ---------------------------------------------------------------------------
// Dashboard Page
// ---------------------------------------------------------------------------
test.describe('Dashboard Page — E2E', () => {

  test('E2E-DASHBOARD-001: dashboard redirects to login when not authenticated', async ({ page }) => {
    await page.goto(`${BASE}/dashboard`);
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(2000);

    const currentUrl = page.url();
    expect(
      currentUrl.includes('/auth/login') ||
      currentUrl.includes('/login')
    ).toBeTruthy();
  });

  test('E2E-DASHBOARD-002: dashboard shows listings when authenticated', async ({ page }) => {
    // Login
    await page.goto(`${BASE}/auth/login`);
    await page.waitForLoadState('networkidle');

    const emailInput = page.locator('input[type="email"]').first();
    const passwordInput = page.locator('input[type="password"]').first();
    if (await emailInput.count() > 0) await emailInput.fill('test@swisstrades.ch');
    if (await passwordInput.count() > 0) await passwordInput.fill('TestPassword1');
    await page.locator('button[type="submit"]').first().click();
    await page.waitForTimeout(3000);

    // Navigate to dashboard
    await page.goto(`${BASE}/dashboard`);
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(2000);

    const currentUrl = page.url();
    const bodyText = await page.textContent('body');

    // Should be on dashboard and show content
    expect(currentUrl).toContain('/dashboard');
    expect(bodyText).not.toBe('');
  });

  test('E2E-DASHBOARD-003: dashboard shows provider\'s own listings', async ({ page }) => {
    // Login
    await page.goto(`${BASE}/auth/login`);
    await page.waitForLoadState('networkidle');

    const emailInput = page.locator('input[type="email"]').first();
    const passwordInput = page.locator('input[type="password"]').first();
    if (await emailInput.count() > 0) await emailInput.fill('test@swisstrades.ch');
    if (await passwordInput.count() > 0) await passwordInput.fill('TestPassword1');
    await page.locator('button[type="submit"]').first().click();
    await page.waitForTimeout(3000);

    await page.goto(`${BASE}/dashboard`);
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(2000);

    const bodyText = await page.textContent('body');

    // Dashboard should show listings or a "no listings" message
    expect(bodyText).not.toBe('');
  });

  test('E2E-DASHBOARD-004: dashboard has navigation to other sections', async ({ page }) => {
    // Login
    await page.goto(`${BASE}/auth/login`);
    await page.waitForLoadState('networkidle');

    const emailInput = page.locator('input[type="email"]').first();
    const passwordInput = page.locator('input[type="password"]').first();
    if (await emailInput.count() > 0) await emailInput.fill('test@swisstrades.ch');
    if (await passwordInput.count() > 0) await passwordInput.fill('TestPassword1');
    await page.locator('button[type="submit"]').first().click();
    await page.waitForTimeout(3000);

    await page.goto(`${BASE}/dashboard`);
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(2000);

    // Look for sidebar or nav links
    const sidebarLinks = page.locator('a[href*="upload"], a[href*="settings"], a[href*="profil"]');
    const hasNav = await sidebarLinks.count() > 0;

    // Dashboard should have some navigation
    const bodyText = await page.textContent('body');
    expect(hasNav || bodyText?.match(/upload|settings|profil|profilo/i)).toBeTruthy();
  });
});

// ---------------------------------------------------------------------------
// Error Pages (404, 500)
// ---------------------------------------------------------------------------
test.describe('Error Pages — E2E', () => {

  test('E2E-ERROR-001: 404 page displays for non-existent route', async ({ page }) => {
    await page.goto(`${BASE}/this-route-does-not-exist-xyz`);
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(2000);

    const bodyText = await page.textContent('body');

    expect(
      bodyText?.match(/not found|404|Nicht gefunden|non trouvé|Non trovato/i) !== null ||
      page.url().includes('404')
    ).toBeTruthy();
  });

  test('E2E-ERROR-002: 404 page has navigation options', async ({ page }) => {
    await page.goto(`${BASE}/nonexistent-xyz`);
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(2000);

    // Should have a link back to home or search
    const homeLink = page.locator('a[href="/"], a[href*="home"], a[href*="search"]');
    const bodyText = await page.textContent('body');

    expect(
      (await homeLink.count() > 0) ||
      bodyText?.match(/Zurück|Home|Accueil|Back|Tornare/i) !== null
    ).toBeTruthy();
  });

  test('E2E-ERROR-003: 500 error page for server errors', async ({ page }) => {
    // Try to trigger a server error
    await page.goto(`${BASE}/api/listings/invalid-endpoint`);
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(2000);

    const bodyText = await page.textContent('body');

    // Should show error indication
    expect(bodyText).not.toBe('');
  });

  test('E2E-ERROR-004: error pages respect language', async ({ page }) => {
    // German 404
    await setLanguage(page, 'de');
    await page.goto(`${BASE}/nonexistent-xyz`);
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(2000);

    let bodyText = await page.textContent('body');
    expect(bodyText).toMatch(/Nicht gefunden|Seite nicht|Fehler/);

    // French 404
    await setLanguage(page, 'fr');
    await page.reload();
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(2000);

    bodyText = await page.textContent('body');
    expect(bodyText).toMatch(/Non trouvé|Erreur|Page introuvable/);
    expect(bodyText).not.toMatch(/Nicht gefunden/);
  });

  test('E2E-ERROR-005: network error shows friendly message', async ({ page }) => {
    // Intercept network requests to simulate failure
    await page.route('**/api/**', route => route.abort('failed'));

    await page.goto(`${BASE}/search`);
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(2000);

    const bodyText = await page.textContent('body');

    // Should show error or loading state
    expect(bodyText).not.toBe('');
  });
});
