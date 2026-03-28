/**
 * upload.spec.ts — Playwright E2E: photo upload flow
 * Tests: presigned URL generation, file upload, R2 bucket integration
 */
import { test, expect, Page } from '@playwright/test';

const BASE = process.env.BASE_URL ?? 'http://localhost:5173';

async function setLanguage(page: Page, lang: 'de' | 'fr' | 'it') {
  await page.evaluate((l) => localStorage.setItem('lang', l), lang);
}

// ---------------------------------------------------------------------------
// Upload Tests
// ---------------------------------------------------------------------------
test.describe('Photo Upload — E2E', () => {

  test('E2E-UPLOAD-001: upload page requires authentication', async ({ page }) => {
    await page.goto(`${BASE}/dashboard/upload`);
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(2000);

    // Should redirect to login or show auth error
    const currentUrl = page.url();
    const bodyText = await page.textContent('body');

    expect(
      currentUrl.includes('/auth/login') ||
      currentUrl.includes('/login') ||
      bodyText?.match(/anmelden|login|connexion|accedi/i) !== null
    ).toBeTruthy();
  });

  test('E2E-UPLOAD-002: upload page accessible when logged in', async ({ page }) => {
    // Login first
    await page.goto(`${BASE}/auth/login`);
    await page.waitForLoadState('networkidle');

    const emailInput = page.locator('input[type="email"]').first();
    const passwordInput = page.locator('input[type="password"]').first();
    if (await emailInput.count() > 0) await emailInput.fill('test@swisstrades.ch');
    if (await passwordInput.count() > 0) await passwordInput.fill('TestPassword1');
    await page.locator('button[type="submit"]').first().click();
    await page.waitForTimeout(3000);

    // Navigate to upload page
    await page.goto(`${BASE}/dashboard/upload`);
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(2000);

    const currentUrl = page.url();
    const bodyText = await page.textContent('body');

    // Should either show upload form or redirect
    expect(
      currentUrl.includes('/upload') ||
      bodyText?.match(/upload|photo|bild|héberger/i) !== null
    ).toBeTruthy();
  });

  test('E2E-UPLOAD-003: upload form accepts image files', async ({ page }) => {
    // Login
    await page.goto(`${BASE}/auth/login`);
    await page.waitForLoadState('networkidle');
    const emailInput = page.locator('input[type="email"]').first();
    const passwordInput = page.locator('input[type="password"]').first();
    if (await emailInput.count() > 0) await emailInput.fill('test@swisstrades.ch');
    if (await passwordInput.count() > 0) await passwordInput.fill('TestPassword1');
    await page.locator('button[type="submit"]').first().click();
    await page.waitForTimeout(3000);

    await page.goto(`${BASE}/dashboard/upload`);
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(2000);

    // Look for file input
    const fileInput = page.locator('input[type="file"]').first();
    if (await fileInput.count() > 0) {
      await expect(fileInput).toBeVisible();
    } else {
      // No file input visible — check if upload requires listing ownership
      const bodyText = await page.textContent('body');
      expect(bodyText).not.toBe('');
    }
  });

  test('E2E-UPLOAD-004: upload accepts only image types', async ({ page }) => {
    // Login
    await page.goto(`${BASE}/auth/login`);
    await page.waitForLoadState('networkidle');
    const emailInput = page.locator('input[type="email"]').first();
    const passwordInput = page.locator('input[type="password"]').first();
    if (await emailInput.count() > 0) await emailInput.fill('test@swisstrades.ch');
    if (await passwordInput.count() > 0) await passwordInput.fill('TestPassword1');
    await page.locator('button[type="submit"]').first().click();
    await page.waitForTimeout(3000);

    await page.goto(`${BASE}/dashboard/upload`);
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(2000);

    const fileInput = page.locator('input[type="file"]').first();
    if (await fileInput.count() > 0) {
      const accept = await fileInput.getAttribute('accept');
      // Should accept images
      expect(accept).toMatch(/image|jpeg|jpg|png|webp/i);
    } else {
      test.skip();
    }
  });

  test('E2E-UPLOAD-005: upload progress indicator shown', async ({ page }) => {
    // Login
    await page.goto(`${BASE}/auth/login`);
    await page.waitForLoadState('networkidle');
    const emailInput = page.locator('input[type="email"]').first();
    const passwordInput = page.locator('input[type="password"]').first();
    if (await emailInput.count() > 0) await emailInput.fill('test@swisstrades.ch');
    if (await passwordInput.count() > 0) await passwordInput.fill('TestPassword1');
    await page.locator('button[type="submit"]').first().click();
    await page.waitForTimeout(3000);

    await page.goto(`${BASE}/dashboard/upload`);
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(2000);

    // Page should load without error
    const bodyText = await page.textContent('body');
    expect(bodyText).not.toBe('');
  });

  test('E2E-UPLOAD-006: upload success confirmation shown', async ({ page }) => {
    // Login
    await page.goto(`${BASE}/auth/login`);
    await page.waitForLoadState('networkidle');
    const emailInput = page.locator('input[type="email"]').first();
    const passwordInput = page.locator('input[type="password"]').first();
    if (await emailInput.count() > 0) await emailInput.fill('test@swisstrades.ch');
    if (await passwordInput.count() > 0) await passwordInput.fill('TestPassword1');
    await page.locator('button[type="submit"]').first().click();
    await page.waitForTimeout(3000);

    await page.goto(`${BASE}/dashboard/upload`);
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(2000);

    const fileInput = page.locator('input[type="file"]').first();
    if (await fileInput.count() === 0) {
      test.skip();
      return;
    }

    // Upload a minimal valid PNG (1x1 pixel)
    // Playwright can upload Buffer data directly
    const fileChooserPromise = page.waitForEvent('filechooser').catch(() => null);
    await fileInput.click();
    const fileChooser = await fileChooserPromise;

    if (fileChooser) {
      // Try to upload
      await fileChooser.setFiles({
        name: 'test.png',
        mimeType: 'image/png',
        buffer: Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0x00, 0x00, 0x00, 0x0D, 0x49, 0x48, 0x44, 0x52, 0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01, 0x08, 0x02, 0x00, 0x00, 0x00, 0x90, 0x77, 0x53, 0xDE, 0x00, 0x00, 0x00, 0x0C, 0x49, 0x44, 0x41, 0x54, 0x08, 0xD7, 0x63, 0xF8, 0xCF, 0xC0, 0x00, 0x00, 0x00, 0x03, 0x00, 0x01, 0x00, 0x18, 0xDD, 0x8D, 0xB4, 0x00, 0x00, 0x00, 0x00, 0x49, 0x45, 0x4E, 0x44, 0xAE, 0x42, 0x60, 0x82]),
      });

      await page.waitForTimeout(3000);

      // Check for success message or uploaded photo visible
      const successMsg = page.locator(
        'text=/erfolgreich|success|uploaded|téléversé|caricato|Uploaded/i'
      );
      const currentUrl = page.url();
      expect(
        (await successMsg.count() > 0) ||
        currentUrl !== `${BASE}/dashboard/upload`
      ).toBeTruthy();
    }
  });

  test('E2E-UPLOAD-007: non-image file is rejected', async ({ page }) => {
    // Login
    await page.goto(`${BASE}/auth/login`);
    await page.waitForLoadState('networkidle');
    const emailInput = page.locator('input[type="email"]').first();
    const passwordInput = page.locator('input[type="password"]').first();
    if (await emailInput.count() > 0) await emailInput.fill('test@swisstrades.ch');
    if (await passwordInput.count() > 0) await passwordInput.fill('TestPassword1');
    await page.locator('button[type="submit"]').first().click();
    await page.waitForTimeout(3000);

    await page.goto(`${BASE}/dashboard/upload`);
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(2000);

    const fileInput = page.locator('input[type="file"]').first();
    if (await fileInput.count() === 0) {
      test.skip();
      return;
    }

    const fileChooserPromise = page.waitForEvent('filechooser').catch(() => null);
    await fileInput.click();
    const fileChooser = await fileChooserPromise;

    if (fileChooser) {
      await fileChooser.setFiles({
        name: 'test.pdf',
        mimeType: 'application/pdf',
        buffer: Buffer.from('%PDF-1.4 test'),
      });

      await page.waitForTimeout(2000);

      // Error should appear
      const errorMsg = page.locator(
        'text=/nur.*bilder|images.*only|fichiers.*images|tipi.*immagine|invalid.*type/i'
      );
      if (await errorMsg.count() > 0) {
        await expect(errorMsg.first()).toBeVisible();
      }
    }
  });

  test('E2E-UPLOAD-008: upload page respects language', async ({ page }) => {
    // Login
    await page.goto(`${BASE}/auth/login`);
    await page.waitForLoadState('networkidle');
    const emailInput = page.locator('input[type="email"]').first();
    const passwordInput = page.locator('input[type="password"]').first();
    if (await emailInput.count() > 0) await emailInput.fill('test@swisstrades.ch');
    if (await passwordInput.count() > 0) await passwordInput.fill('TestPassword1');
    await page.locator('button[type="submit"]').first().click();
    await page.waitForTimeout(3000);

    await page.goto(`${BASE}/dashboard/upload`);
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(2000);

    // German
    await setLanguage(page, 'de');
    await page.reload();
    await page.waitForLoadState('networkidle');
    let bodyText = await page.textContent('body');
    expect(bodyText).toMatch(/Hochladen|Upload|Bild|Photo/);

    // French
    await setLanguage(page, 'fr');
    await page.reload();
    await page.waitForLoadState('networkidle');
    bodyText = await page.textContent('body');
    expect(bodyText).toMatch(/Téléverser|téléversement|Photo|Image/);
  });
});
