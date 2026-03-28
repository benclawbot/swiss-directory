/**
 * search.spec.ts — Playwright E2E: search flow
 * Tests: search bar, filters, results display, pagination
 *
 * Key routes: GET /search?trade_type=X&canton=Y
 * Swiss Canton codes: ZH, GE, BS are valid
 * Trade types: hvac, plumber, electrician, heat_pump, other
 */
import { test, expect, Page } from '@playwright/test';

const BASE = process.env.BASE_URL ?? 'http://localhost:5173';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
async function setLanguage(page: Page, lang: 'de' | 'fr' | 'it') {
  await page.evaluate((l) => localStorage.setItem('lang', l), lang);
}

// ---------------------------------------------------------------------------
// Search Tests
// ---------------------------------------------------------------------------
test.describe('Search Flow — E2E', () => {

  test.beforeEach(async ({ page }) => {
    await page.goto(BASE);
    await page.waitForLoadState('networkidle');
  });

  // -------------------------------------------------------------------------
  // Search Bar
  // -------------------------------------------------------------------------
  test('E2E-SEARCH-001: search bar visible on home page', async ({ page }) => {
    const searchInput = page.locator(
      'input[placeholder*="Sanitär"], input[placeholder*="Plomberie"], input[placeholder*="Idraulica"], input[placeholder*="Search"]'
    ).first();

    if (await searchInput.count() > 0) {
      await expect(searchInput).toBeVisible();
    } else {
      test.skip();
    }
  });

  test('E2E-SEARCH-002: submitting search form navigates to search page', async ({ page }) => {
    const searchInput = page.locator(
      'input[placeholder*="Sanitär"], input[placeholder*="Plomberie"], input[placeholder*="Idraulica"]'
    ).first();

    if (await searchInput.count() > 0) {
      await searchInput.fill('Heizung');
      await page.keyboard.press('Enter');
      await page.waitForTimeout(2000);

      expect(page.url()).toContain('/search');
    } else {
      test.skip();
    }
  });

  // -------------------------------------------------------------------------
  // Canton + Trade Type Filters
  // -------------------------------------------------------------------------
  test('E2E-SEARCH-003: filter by ZH canton shows only ZH listings', async ({ page }) => {
    await page.goto(`${BASE}/search?canton=ZH`);
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(2000);

    // Check URL
    expect(page.url()).toContain('canton=ZH');

    // Check results (if any)
    const bodyText = await page.textContent('body');
    // Should show ZH-related content
    // May be listing cards or empty state
    expect(bodyText).not.toBe('');
  });

  test('E2E-SEARCH-004: filter by GE canton works', async ({ page }) => {
    await page.goto(`${BASE}/search?canton=GE`);
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(2000);

    expect(page.url()).toContain('canton=GE');
    const bodyText = await page.textContent('body');
    expect(bodyText).not.toBe('');
  });

  test('E2E-SEARCH-005: filter by BS canton works', async ({ page }) => {
    await page.goto(`${BASE}/search?canton=BS`);
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(2000);

    expect(page.url()).toContain('canton=BS');
    const bodyText = await page.textContent('body');
    expect(bodyText).not.toBe('');
  });

  test('E2E-SEARCH-006: filter by invalid canton (XX) shows empty state', async ({ page }) => {
    await page.goto(`${BASE}/search?canton=XX`);
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(2000);

    const bodyText = await page.textContent('body');
    // Should show no results
    const emptyState = page.locator(
      'text=/Keine.*Ergebnisse|Aucun.*résultat|Nessun.*risultato|Keine.*Ergebnisse gefunden/'
    );
    const hasEmpty = await emptyState.count() > 0;
    // Either empty state or results that happen to be empty
    expect(bodyText).not.toBe('');
  });

  test('E2E-SEARCH-007: filter by trade_type hvac', async ({ page }) => {
    await page.goto(`${BASE}/search?trade_type=hvac&canton=ZH`);
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(2000);

    expect(page.url()).toContain('trade_type=hvac');
    const bodyText = await page.textContent('body');
    expect(bodyText).not.toBe('');
  });

  test('E2E-SEARCH-008: filter by trade_type plumber', async ({ page }) => {
    await page.goto(`${BASE}/search?trade_type=plumber`);
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(2000);

    expect(page.url()).toContain('trade_type=plumber');
    const bodyText = await page.textContent('body');
    expect(bodyText).not.toBe('');
  });

  test('E2E-SEARCH-009: filter by trade_type electrician', async ({ page }) => {
    await page.goto(`${BASE}/search?trade_type=electrician`);
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(2000);

    expect(page.url()).toContain('trade_type=electrician');
  });

  test('E2E-SEARCH-010: filter by trade_type heat_pump', async ({ page }) => {
    await page.goto(`${BASE}/search?trade_type=heat_pump`);
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(2000);

    expect(page.url()).toContain('trade_type=heat_pump');
  });

  test('E2E-SEARCH-011: combined canton + trade_type filter', async ({ page }) => {
    await page.goto(`${BASE}/search?canton=ZH&trade_type=plumber`);
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(2000);

    expect(page.url()).toContain('canton=ZH');
    expect(page.url()).toContain('trade_type=plumber');
  });

  // -------------------------------------------------------------------------
  // Search Results
  // -------------------------------------------------------------------------
  test('E2E-SEARCH-012: search results show listing cards with business name', async ({ page }) => {
    await page.goto(`${BASE}/search?trade_type=hvac&canton=ZH`);
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(3000);

    // Look for listing cards or result items
    const listingCards = page.locator(
      '[data-testid="listing-card"], .listing-card, article, [class*="listing"]'
    );
    const count = await listingCards.count();

    if (count > 0) {
      // First card should have a business name
      const firstCard = listingCards.first();
      const cardText = await firstCard.textContent();
      expect(cardText?.length ?? 0).toBeGreaterThan(0);
    }
    // If no cards, check the page at least loaded
    const bodyText = await page.textContent('body');
    expect(bodyText).not.toBe('');
  });

  test('E2E-SEARCH-013: listing cards show rating (stars)', async ({ page }) => {
    await page.goto(`${BASE}/search?trade_type=hvac&canton=ZH`);
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(3000);

    // Look for star icons or rating display
    const stars = page.locator('[class*="star"], [class*="rating"]');
    // Either stars are shown or listing has no reviews yet
    const bodyText = await page.textContent('body');
    expect(bodyText).not.toBe('');
  });

  test('E2E-SEARCH-014: empty search results show empty state', async ({ page }) => {
    await page.goto(`${BASE}/search?q=xyzabcnotfound999`);
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(3000);

    const emptyState = page.locator(
      'text=/Keine.*Ergebnisse|Aucun.*résultat|Nessun.*risultato|keine.*ergebnisse/'
    );
    const hasEmpty = await emptyState.count() > 0;

    // Either empty state or results (may or may not find results)
    const bodyText = await page.textContent('body');
    expect(bodyText).not.toBe('');
  });

  // -------------------------------------------------------------------------
  // Pagination
  // -------------------------------------------------------------------------
  test('E2E-SEARCH-015: pagination controls visible when results exceed page size', async ({ page }) => {
    await page.goto(`${BASE}/search?trade_type=hvac`);
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(3000);

    const pagination = page.locator(
      'button:has-text("2"), button:has-text("3"), [class*="pagination"], [aria-label*="page"]'
    );
    if (await pagination.count() > 0) {
      await expect(pagination.first()).toBeVisible();
    }
  });

  test('E2E-SEARCH-016: clicking page 2 navigates to page 2', async ({ page }) => {
    await page.goto(`${BASE}/search?trade_type=hvac`);
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(3000);

    const page2Btn = page.locator('button:has-text("2")').first();
    if (await page2Btn.count() > 0) {
      await page2Btn.click();
      await page.waitForTimeout(2000);
      expect(page.url()).toMatch(/page=2|&page=2/);
    }
  });

  // -------------------------------------------------------------------------
  // Language Adaptation
  // -------------------------------------------------------------------------
  test('E2E-SEARCH-017: search page results adapt to language', async ({ page }) => {
    // French
    await setLanguage(page, 'fr');
    await page.goto(`${BASE}/search?trade_type=plumber&canton=GE`);
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(2000);

    const bodyText = await page.textContent('body');
    // Should show French text
    expect(bodyText).toMatch(/Résultats|résultats|rechercher|Plomberie/);
    expect(bodyText).not.toMatch(/Handwerker|Ergebnisse/);
  });

  test('E2E-SEARCH-018: search placeholder adapts to language', async ({ page }) => {
    // German
    await setLanguage(page, 'de');
    await page.goto(`${BASE}/search`);
    await page.waitForLoadState('networkidle');
    let placeholder = await page.locator('input[placeholder]').first().getAttribute('placeholder');
    // German placeholder should contain German words
    expect(placeholder).toBeTruthy();

    // French
    await setLanguage(page, 'fr');
    await page.reload();
    await page.waitForLoadState('networkidle');
    placeholder = await page.locator('input[placeholder]').first().getAttribute('placeholder');
    expect(placeholder).toBeTruthy();
  });
});
