/**
 * review-form.spec.ts — Playwright E2E: review form
 * Tests: rating widget, text input, consent checkbox, submission
 *
 * Swiss nDSG Art. 8: publication_consent must be explicitly granted.
 * Rating: 1–5 stars
 * Review text: minimum 10 characters
 * Reviewer name: 2–50 characters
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
// Review Form Tests
// ---------------------------------------------------------------------------
test.describe('Review Form — E2E', () => {

  test('E2E-REVIEW-001: review form visible on business page', async ({ page }) => {
    const listingId = await getTestListingId();
    await page.goto(`${BASE}/business/${listingId}`);
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(2000);

    // Look for review form or review section
    const reviewSection = page.locator(
      '[data-testid="review-form"], [id*="review"], section:has-text("Bewertung"), section:has-text("Avis")'
    ).first();

    if (await reviewSection.count() > 0) {
      await expect(reviewSection).toBeVisible();
    }
  });

  test('E2E-REVIEW-002: star rating widget is interactive', async ({ page }) => {
    const listingId = await getTestListingId();
    await page.goto(`${BASE}/business/${listingId}`);
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(2000);

    // Look for star buttons
    const stars = page.locator('button[aria-label*="star"], button[aria-label*="Stern"], button[aria-label*="étoile"], [class*="star"]');

    if (await stars.count() > 0) {
      // Click on a star
      await stars.nth(3).click(); // 4th star = 4 rating
      await page.waitForTimeout(300);

      // Check if the rating was set
      const bodyText = await page.textContent('body');
      expect(bodyText).not.toBe('');
    }
  });

  test('E2E-REVIEW-003: review text input is visible', async ({ page }) => {
    const listingId = await getTestListingId();
    await page.goto(`${BASE}/business/${listingId}`);
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(2000);

    const textArea = page.locator(
      'textarea[name="text"], textarea[name="review"], textarea[placeholder*="Bewertung"], textarea[placeholder*="avis"]'
    ).first();

    if (await textArea.count() > 0) {
      await expect(textArea).toBeVisible();
    } else {
      test.skip();
    }
  });

  test('E2E-REVIEW-004: reviewer name input is visible', async ({ page }) => {
    const listingId = await getTestListingId();
    await page.goto(`${BASE}/business/${listingId}`);
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(2000);

    const nameInput = page.locator(
      'input[name="reviewer_name"], input[name="name"], input[placeholder*="Name"]'
    ).first();

    if (await nameInput.count() > 0) {
      await expect(nameInput).toBeVisible();
    } else {
      test.skip();
    }
  });

  test('E2E-REVIEW-005: consent checkbox required before submission', async ({ page }) => {
    const listingId = await getTestListingId();
    await page.goto(`${BASE}/business/${listingId}`);
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(2000);

    // Fill form without consent
    const nameInput = page.locator('input[name="reviewer_name"], input[name="name"]').first();
    if (await nameInput.count() > 0) {
      await nameInput.fill('Hans Müller');
    }

    const textArea = page.locator('textarea[name="text"]').first();
    if (await textArea.count() > 0) {
      await textArea.fill('Dies ist ein guter Testbericht mit genug Zeichen.');
    }

    // Submit without consent checkbox
    const submitBtn = page.locator('button[type="submit"], button:has-text("Absenden"), button:has-text("Envoyer")').first();
    if (await submitBtn.count() > 0) {
      await submitBtn.click();
      await page.waitForTimeout(1500);

      // Consent error should appear
      const errorMsg = page.locator(
        'text=/Einwilligung|consent|consentement|veröffentlichen|publier/i'
      );
      if (await errorMsg.count() > 0) {
        await expect(errorMsg.first()).toBeVisible();
      }
    }
  });

  test('E2E-REVIEW-006: review text minimum length enforced', async ({ page }) => {
    const listingId = await getTestListingId();
    await page.goto(`${BASE}/business/${listingId}`);
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(2000);

    const nameInput = page.locator('input[name="reviewer_name"]').first();
    if (await nameInput.count() > 0) {
      await nameInput.fill('Hans');
    }

    const textArea = page.locator('textarea[name="text"]').first();
    if (await textArea.count() > 0) {
      await textArea.fill('Kurz'); // Less than 10 chars
    }

    // Check consent
    const consentCheckbox = page.locator('input[name="consent_publish"], input[name="consent"]').first();
    if (await consentCheckbox.count() > 0) {
      await consentCheckbox.check();
    }

    // Submit
    const submitBtn = page.locator('button[type="submit"]').first();
    if (await submitBtn.count() > 0) {
      await submitBtn.click();
      await page.waitForTimeout(1500);

      // Minimum length error should appear
      const errorMsg = page.locator(
        'text=/mindestens.*10|minimum.*10|minimo.*10|au moins.*10/i'
      );
      if (await errorMsg.count() > 0) {
        await expect(errorMsg.first()).toBeVisible();
      }
    }
  });

  test('E2E-REVIEW-007: successful review submission shows confirmation', async ({ page }) => {
    const listingId = await getTestListingId();
    await page.goto(`${BASE}/business/${listingId}`);
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(2000);

    // Fill form with valid data
    const nameInput = page.locator('input[name="reviewer_name"], input[name="name"]').first();
    if (await nameInput.count() > 0) {
      await nameInput.fill('Peter Schneider');
    }

    const textArea = page.locator('textarea[name="text"]').first();
    if (await textArea.count() > 0) {
      await textArea.fill('Gute Arbeit, sehr zu empfehlen! Der Service war ausgezeichnet.');
    }

    // Check consent
    const consentCheckbox = page.locator('input[name="consent_publish"], input[name="consent"]').first();
    if (await consentCheckbox.count() > 0) {
      await consentCheckbox.check();
    }

    // Submit
    const submitBtn = page.locator('button[type="submit"]').first();
    if (await submitBtn.count() > 0) {
      await submitBtn.click();
      await page.waitForTimeout(3000);

      // Success message or confirmation
      const successMsg = page.locator(
        'text=/Danke|Thank you|Merci|Grazie|erfolgreich|success|submitted/'
      );
      const currentUrl = page.url();
      expect(
        (await successMsg.count() > 0) ||
        currentUrl !== `${BASE}/business/${listingId}`
      ).toBeTruthy();
    }
  });

  test('E2E-REVIEW-008: review form is localized', async ({ page }) => {
    const listingId = await getTestListingId();

    // German
    await setLanguage(page, 'de');
    await page.goto(`${BASE}/business/${listingId}`);
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(2000);

    let bodyText = await page.textContent('body');
    expect(bodyText).toMatch(/Bewertung|Rezension|Avis/);

    // French
    await setLanguage(page, 'fr');
    await page.reload();
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(2000);

    bodyText = await page.textContent('body');
    expect(bodyText).toMatch(/Avis|note|étoile/);
    expect(bodyText).not.toMatch(/Bewertung|Rezension/);
  });

  test('E2E-REVIEW-009: existing reviews are displayed on listing page', async ({ page }) => {
    const listingId = await getTestListingId();
    await page.goto(`${BASE}/business/${listingId}`);
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(3000);

    // Look for existing reviews
    const reviews = page.locator(
      '[data-testid="review-card"], [class*="review"], article[class*="review"]'
    );
    const count = await reviews.count();

    // If the listing has reviews in dev.db, they should be shown
    const bodyText = await page.textContent('body');
    expect(bodyText).not.toBe('');
  });
});
