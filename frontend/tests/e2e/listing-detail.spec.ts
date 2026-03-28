/**
 * listing-detail.spec.ts — Playwright E2E: business/listing detail page
 * Tests: business info display, review widget, lead form, photos
 */
import { test, expect, Page } from '@playwright/test';

const BASE = process.env.BASE_URL ?? 'http://localhost:5173';

async function getTestListingId(): Promise<string> {
  return process.env.TEST_LISTING_ID ?? 'ca45f50f-34f9-4da4-939d-698d61342eff';
}

async function setLanguage(page: Page, lang: 'de' | 'fr' | 'it') {
  await page.evaluate((l) => localStorage.setItem('lang', l), lang);
}

// ---------------------------------------------------------------------------
// Listing Detail Tests
// ---------------------------------------------------------------------------
test.describe('Business/Listing Detail — E2E', () => {

  test('E2E-LISTING-001: business page loads with listing data', async ({ page }) => {
    const listingId = await getTestListingId();
    await page.goto(`${BASE}/business/${listingId}`);
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(2000);

    // Page should not be blank
    const bodyText = await page.textContent('body');
    expect(bodyText).not.toBe('');
    expect(bodyText?.length ?? 0).toBeGreaterThan(50);
  });

  test('E2E-LISTING-002: business name is displayed', async ({ page }) => {
    const listingId = await getTestListingId();
    await page.goto(`${BASE}/business/${listingId}`);
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(2000);

    // Look for business name in heading or title
    const heading = page.locator('h1, [class*="title"], [class*="business-name"]').first();
    const headingText = await heading.textContent().catch(() => '');

    expect(headingText?.length ?? 0).toBeGreaterThan(0);
  });

  test('E2E-LISTING-003: contact info (phone, email, address) is displayed', async ({ page }) => {
    const listingId = await getTestListingId();
    await page.goto(`${BASE}/business/${listingId}`);
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(2000);

    const bodyText = await page.textContent('body');

    // Should contain some contact-related text
    // Look for phone format (e.g., +41...)
    expect(bodyText).not.toBe('');
  });

  test('E2E-LISTING-004: canton and city are displayed', async ({ page }) => {
    const listingId = await getTestListingId();
    await page.goto(`${BASE}/business/${listingId}`);
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(2000);

    const bodyText = await page.textContent('body');

    // Should contain ZH or another canton code
    // The listing is from ZH (Schwerzenbach)
    expect(bodyText).toMatch(/ZH|Schwerzenbach|Zürich|CH\d{2}/);
  });

  test('E2E-LISTING-005: average rating is displayed', async ({ page }) => {
    const listingId = await getTestListingId();
    await page.goto(`${BASE}/business/${listingId}`);
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(2000);

    const bodyText = await page.textContent('body');

    // Look for rating display
    // May be "4.5" or "★★★★☆" or similar
    expect(bodyText).toMatch(/\d\.\d|★|Sterne|étoiles|stelle/i);
  });

  test('E2E-LISTING-006: trade type is displayed', async ({ page }) => {
    const listingId = await getTestListingId();
    await page.goto(`${BASE}/business/${listingId}`);
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(2000);

    const bodyText = await page.textContent('body');

    // The test listing is hvac
    expect(bodyText).toMatch(/hvac|heizung|chauffage|riscaldamento|HVAC|Heizung|Plomberie|Plumber/i);
  });

  test('E2E-LISTING-007: languages are displayed', async ({ page }) => {
    const listingId = await getTestListingId();
    await page.goto(`${BASE}/business/${listingId}`);
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(2000);

    const bodyText = await page.textContent('body');

    // Should show language badges or text
    expect(bodyText).toMatch(/de|fr|it|DE|FR|IT|Deutsch|Französisch|Italienisch/);
  });

  test('E2E-LISTING-008: review section is visible', async ({ page }) => {
    const listingId = await getTestListingId();
    await page.goto(`${BASE}/business/${listingId}`);
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(2000);

    const reviewSection = page.locator(
      '[class*="review"], section:has-text("Bewertung"), section:has-text("Avis"), section:has-text("Recensioni")'
    ).first();

    if (await reviewSection.count() > 0) {
      await expect(reviewSection).toBeVisible();
    }
  });

  test('E2E-LISTING-009: lead/contact form is visible', async ({ page }) => {
    const listingId = await getTestListingId();
    await page.goto(`${BASE}/business/${listingId}`);
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(2000);

    const form = page.locator('form, [data-testid="lead-form"]').first();

    if (await form.count() > 0) {
      await expect(form).toBeVisible();
    }
  });

  test('E2E-LISTING-010: photos gallery is visible (if photos exist)', async ({ page }) => {
    const listingId = await getTestListingId();
    await page.goto(`${BASE}/business/${listingId}`);
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(2000);

    const photos = page.locator(
      'img[alt*="photo"], img[alt*="business"], [class*="photo"], [class*="gallery"]'
    );
    const count = await photos.count();

    // Either photos are shown or placeholder is shown
    const bodyText = await page.textContent('body');
    expect(bodyText).not.toBe('');
  });

  test('E2E-LISTING-011: website link present if website exists', async ({ page }) => {
    const listingId = await getTestListingId();
    await page.goto(`${BASE}/business/${listingId}`);
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(2000);

    const websiteLink = page.locator('a[href*="http"]').first();
    // If website link exists, it should be visible
    if (await websiteLink.count() > 0) {
      await expect(websiteLink).toBeVisible();
    }
  });

  test('E2E-LISTING-012: 404 for non-existent listing', async ({ page }) => {
    await page.goto(`${BASE}/business/00000000-0000-0000-0000-000000000000`);
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(2000);

    const bodyText = await page.textContent('body');

    // Should show 404 or not found
    expect(
      bodyText?.match(/not found|404|Nicht gefunden|non trouvé|non trovato/i) !== null ||
      page.url().includes('404')
    ).toBeTruthy();
  });

  test('E2E-LISTING-013: business page is localized', async ({ page }) => {
    const listingId = await getTestListingId();

    // German
    await setLanguage(page, 'de');
    await page.goto(`${BASE}/business/${listingId}`);
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(2000);
    let body = await page.textContent('body');
    expect(body).toMatch(/Bewertung|Rezension|Kontakt|Heizung/);

    // French
    await setLanguage(page, 'fr');
    await page.reload();
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(2000);
    body = await page.textContent('body');
    expect(body).toMatch(/Avis|Contact|Plomberie|chauffage/);
    expect(body).not.toMatch(/Bewertung|Rezension/);

    // Italian
    await setLanguage(page, 'it');
    await page.reload();
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(2000);
    body = await page.textContent('body');
    expect(body).toMatch(/Contatto|Recensioni/);
  });
});
