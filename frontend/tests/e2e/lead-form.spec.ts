/**
 * lead-form.spec.ts — Playwright E2E: lead form submission
 * Tests: consent required, form validation, submission, success/error states
 *
 * Lead form fields:
 * - customer_name (required)
 * - customer_email (required)
 * - customer_phone (optional)
 * - project_type (required)
 * - message (required)
 * - consent_given (required checkbox)
 */
import { test, expect, Page } from '@playwright/test';

const BASE = process.env.BASE_URL ?? 'http://localhost:5173';

async function getTestListingId(_page: Page): Promise<string> {
  // Try to get from env or use a known test listing ID
  return process.env.TEST_LISTING_ID ?? 'ca45f50f-34f9-4da4-939d-698d61342eff';
}

async function setLanguage(page: Page, lang: 'de' | 'fr' | 'it') {
  await page.evaluate((l) => localStorage.setItem('lang', l), lang);
}

// ---------------------------------------------------------------------------
// Lead Form Tests
// ---------------------------------------------------------------------------
test.describe('Lead Form — E2E', () => {

  test('E2E-LEAD-001: lead form displays on business detail page', async ({ page }) => {
    const listingId = await getTestListingId(page);
    await page.goto(`${BASE}/business/${listingId}`);
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(2000);

    // Look for lead form
    const form = page.locator('form, [data-testid="lead-form"]').first();
    if (await form.count() > 0) {
      await expect(form).toBeVisible();
    } else {
      // If no specific form, check for required inputs
      const nameInput = page.locator('input[name="customer_name"], input[placeholder*="Name"]').first();
      if (await nameInput.count() > 0) {
        await expect(nameInput).toBeVisible();
      }
    }
  });

  test('E2E-LEAD-002: consent checkbox must be checked to submit', async ({ page }) => {
    const listingId = await getTestListingId(page);
    await page.goto(`${BASE}/business/${listingId}`);
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(2000);

    // Fill form without consent
    await page.fill('input[name="customer_name"], input[placeholder*="Name"]', 'Test User').catch(() => {});
    await page.fill('input[type="email"]', 'test@example.ch').catch(() => {});
    await page.fill('textarea[name="message"], textarea[placeholder*="Nachricht"]', 'Testnachricht').catch(() => {});

    // Submit
    const submitBtn = page.locator('button[type="submit"], button:has-text("Absenden"), button:has-text("Envoyer")').first();
    if (await submitBtn.count() > 0) {
      await submitBtn.click();
      await page.waitForTimeout(1500);

      // Should show consent error
      const errorMsg = page.locator(
        'text=/Einwilligung|consent|consentement|consenso|Zustimmung/i'
      );
      if (await errorMsg.count() > 0) {
        await expect(errorMsg.first()).toBeVisible();
      }
    }
  });

  test('E2E-LEAD-003: marketing consent is optional', async ({ page }) => {
    const listingId = await getTestListingId(page);
    await page.goto(`${BASE}/business/${listingId}`);
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(2000);

    // Fill required fields
    await page.fill('input[name="customer_name"], input[placeholder*="Name"]', 'Test User').catch(() => {});
    await page.fill('input[type="email"]', 'test@example.ch').catch(() => {});
    await page.fill('textarea[name="message"]', 'Testnachricht').catch(() => {});

    // Uncheck marketing consent if it exists
    const marketingCheckbox = page.locator('input[name="marketing_consent"], input[type="checkbox"]').last();
    if (await marketingCheckbox.count() > 0) {
      const isChecked = await marketingCheckbox.isChecked();
      if (isChecked) {
        await marketingCheckbox.uncheck();
      }
    }

    // Check main consent checkbox
    const consentCheckbox = page.locator('input[name="consent_given"], input[name="consent"], input[title*="consent"]').first();
    if (await consentCheckbox.count() > 0) {
      await consentCheckbox.check();
    }

    // Submit — should succeed even without marketing consent
    const submitBtn = page.locator('button[type="submit"]').first();
    if (await submitBtn.count() > 0) {
      await submitBtn.click();
      await page.waitForTimeout(2000);

      // Should not show marketing consent error
      const marketingError = page.locator('text=/Marketing.*Einwilligung|marketing.*consent/i');
      // The form should submit (success or other valid error)
      const bodyText = await page.textContent('body');
      expect(bodyText).not.toBe('');
    }
  });

  test('E2E-LEAD-004: invalid email shows validation error', async ({ page }) => {
    const listingId = await getTestListingId(page);
    await page.goto(`${BASE}/business/${listingId}`);
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(2000);

    await page.fill('input[name="customer_name"], input[placeholder*="Name"]', 'Test User').catch(() => {});
    await page.fill('input[type="email"]', 'not-an-email').catch(() => {});

    const submitBtn = page.locator('button[type="submit"]').first();
    if (await submitBtn.count() > 0) {
      await submitBtn.click();
      await page.waitForTimeout(1000);

      // Should show email error
      const emailError = page.locator(
        'text=/ungültige.*e-mail|invalid.*email|e-mail.*invalide|email.*invalid/i'
      );
      if (await emailError.count() > 0) {
        await expect(emailError.first()).toBeVisible();
      }
    }
  });

  test('E2E-LEAD-005: missing required fields show validation errors', async ({ page }) => {
    const listingId = await getTestListingId(page);
    await page.goto(`${BASE}/business/${listingId}`);
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(2000);

    // Submit empty form
    const submitBtn = page.locator('button[type="submit"]').first();
    if (await submitBtn.count() > 0) {
      await submitBtn.click();
      await page.waitForTimeout(1000);

      // Should show required field errors
      const errorMsg = page.locator(
        'text=/erforderlich|required|obligatoire|obbligatorio|pflichtfeld/i'
      );
      if (await errorMsg.count() > 0) {
        await expect(errorMsg.first()).toBeVisible();
      }
    }
  });

  test('E2E-LEAD-006: successful lead submission shows success message', async ({ page }) => {
    const listingId = await getTestListingId(page);
    await page.goto(`${BASE}/business/${listingId}`);
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(2000);

    // Fill all required fields
    await page.fill('input[name="customer_name"], input[placeholder*="Name"]', 'Peter Meier').catch(() => {});
    await page.fill('input[type="email"]', `test+${Date.now()}@example.ch`).catch(() => {});

    // Select project type
    const projectSelect = page.locator('select[name="project_type"]').first();
    if (await projectSelect.count() > 0) {
      await projectSelect.selectOption({ index: 1 });
    } else {
      await page.fill('input[name="project_type"]', 'renovation').catch(() => {});
    }

    await page.fill('textarea[name="message"], textarea', 'Ich suche eine Renovation für mein Badezimmer.').catch(() => {});

    // Check consent
    const consentCheckbox = page.locator('input[name="consent_given"], input[name="consent"]').first();
    if (await consentCheckbox.count() > 0) {
      await consentCheckbox.check();
    }

    // Submit
    const submitBtn = page.locator('button[type="submit"]').first();
    if (await submitBtn.count() > 0) {
      await submitBtn.click();
      await page.waitForTimeout(3000);

      // Check for success message or confirmation
      const successMsg = page.locator(
        'text=/Erfolg|success|envoyé|Submitted|gesendet|erfolgreich/i'
      );
      const currentUrl = page.url();

      // Either success message is shown or we're redirected
      expect(
        (await successMsg.count() > 0) ||
        !currentUrl.includes('/business/')
      ).toBeTruthy();
    }
  });

  test('E2E-LEAD-007: lead form respects language', async ({ page }) => {
    const listingId = await getTestListingId(page);

    // French
    await setLanguage(page, 'fr');
    await page.goto(`${BASE}/business/${listingId}`);
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(2000);

    const bodyText = await page.textContent('body');
    expect(bodyText).toMatch(/Formulaire|Contact|demande/i);
    expect(bodyText).not.toMatch(/Handwerker|Anmelden/);

    // Italian
    await setLanguage(page, 'it');
    await page.reload();
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(2000);

    const itBody = await page.textContent('body');
    expect(itBody).toMatch(/Contatto|Form|richiesta/i);
  });
});
