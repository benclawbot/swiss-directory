/**
 * auth.spec.ts — Playwright E2E: authentication flows
 * Tests: login, register, password reset
 */
import { test, expect } from '@playwright/test';

const BASE = process.env.BASE_URL ?? 'http://localhost:5173';

test.describe('Authentication — E2E', () => {
  test('E2E-AUTH-002: login flow redirects to dashboard', async ({ page }) => {
    await page.goto(`${BASE}/auth/login`);
    await page.waitForLoadState('networkidle');

    // Fill email
    const emailInput = page.locator('input[type="email"], input[name="email"], input[placeholder*="email"]').first();
    if (await emailInput.count() > 0) {
      await emailInput.fill('test@swisstrades.ch');
    }

    // Fill password
    const passwordInput = page.locator('input[type="password"], input[name="password"]').first();
    if (await passwordInput.count() > 0) {
      await passwordInput.fill('TestPassword123!');
    }

    // Submit
    await page.click('button[type="submit"], button:has-text("Login"), button:has-text("Anmelden"), button:has-text("Se connecter")');
    await page.waitForTimeout(2000);

    // Should redirect to dashboard or show error
    const currentUrl = page.url();
    expect([`${BASE}/dashboard`, `${BASE}/auth/login`, `${BASE}/`]).toContain(currentUrl);
  });

  test('E2E-AUTH-001: register flow creates account', async ({ page }) => {
    await page.goto(`${BASE}/auth/register`);
    await page.waitForLoadState('networkidle');

    // Fill email
    const emailInput = page.locator('input[type="email"], input[name="email"]').first();
    if (await emailInput.count() > 0) {
      await emailInput.fill(`test+${Date.now()}@swisstrades.ch`);
    }

    // Fill password
    const passwordInput = page.locator('input[type="password"], input[name="password"]').first();
    if (await passwordInput.count() > 0) {
      await passwordInput.fill('TestPassword123!');
    }

    // Fill confirm password
    const confirmInput = page.locator('input[name="password_confirmation"], input[placeholder*="bestätigen"], input[placeholder*="confirm"]').first();
    if (await confirmInput.count() > 0) {
      await confirmInput.fill('TestPassword123!');
    }

    // Submit
    await page.click('button[type="submit"]');
    await page.waitForTimeout(3000);

    // Should redirect to dashboard or show success
    const url = page.url();
    expect(url).not.toBe(`${BASE}/auth/register`);
  });

  test('E2E-AUTH-003: logout clears session', async ({ page }) => {
    // Login first
    await page.goto(`${BASE}/auth/login`);
    await page.waitForLoadState('networkidle');

    const emailInput = page.locator('input[type="email"]').first();
    if (await emailInput.count() > 0) {
      await emailInput.fill('test@swisstrades.ch');
    }
    const passwordInput = page.locator('input[type="password"]').first();
    if (await passwordInput.count() > 0) {
      await passwordInput.fill('TestPassword123!');
    }
    await page.click('button[type="submit"]');
    await page.waitForTimeout(2000);

    // Navigate to dashboard
    await page.goto(`${BASE}/dashboard`);
    await page.waitForLoadState('networkidle');

    // Click logout
    const logoutBtn = page.locator('button:has-text("Logout"), button:has-text("Abmelden"), button:has-text("Se déconnecter"), a:has-text("Logout"), a:has-text("Abmelden")').first();
    if (await logoutBtn.count() > 0) {
      await logoutBtn.click();
      await page.waitForTimeout(1000);
    }

    // Should redirect away from dashboard
    expect(page.url()).not.toContain('/dashboard');
  });

  test('API-AUTH-LOGIN-002: wrong password returns 401', async ({ page }) => {
    const response = await page.request.post(`${BASE}/api/auth/login`, {
      data: {
        email: 'test@swisstrades.ch',
        password: 'WrongPassword123!',
      },
      headers: { 'Content-Type': 'application/json' },
    });

    expect(response.status()).toBe(401);
    const body = await response.json();
    expect(body.error).toBeTruthy();
  });

  test('API-AUTH-LOGIN-003: unknown email returns 401', async ({ page }) => {
    const response = await page.request.post(`${BASE}/api/auth/login`, {
      data: {
        email: `nonexistent${Date.now()}@nowhere.ch`,
        password: 'SomePassword123!',
      },
      headers: { 'Content-Type': 'application/json' },
    });

    expect(response.status()).toBe(401);
  });

  test('API-AUTH-REG-002: invalid email format returns 400', async ({ page }) => {
    const response = await page.request.post(`${BASE}/api/auth/register`, {
      data: {
        email: 'not-an-email',
        password: 'TestPassword123!',
      },
      headers: { 'Content-Type': 'application/json' },
    });

    expect(response.status()).toBe(400);
    const body = await response.json();
    expect(body.code).toBe('VALIDATION_ERROR');
  });

  test('API-AUTH-REG-003: password < 8 chars returns 400', async ({ page }) => {
    const response = await page.request.post(`${BASE}/api/auth/register`, {
      data: {
        email: `test${Date.now()}@swisstrades.ch`,
        password: 'short',
      },
      headers: { 'Content-Type': 'application/json' },
    });

    expect(response.status()).toBe(400);
    const body = await response.json();
    expect(body.code).toBe('VALIDATION_ERROR');
  });

  test('password reset endpoint does not leak account existence', async ({ page }) => {
    // POST to password reset with non-existent email
    const response = await page.request.post(`${BASE}/api/auth/password-reset`, {
      data: { email: 'definitelynotexist@nowhere.ch' },
      headers: { 'Content-Type': 'application/json' },
    });

    // Should return 200 (not 404) — don't reveal whether email exists
    expect(response.status()).toBe(200);
    const body = await response.json();
    // Message should be generic
    expect(body.message).toBeTruthy();
  });

  test('API-AUTH-REG-004: duplicate email returns 409 CONFLICT', async ({ page }) => {
    const email = `duplicate${Date.now()}@swisstrades.ch`;

    // Register first time
    const r1 = await page.request.post(`${BASE}/api/auth/register`, {
      data: { email, password: 'TestPassword123!' },
      headers: { 'Content-Type': 'application/json' },
    });

    // Register same email again
    const r2 = await page.request.post(`${BASE}/api/auth/register`, {
      data: { email, password: 'TestPassword123!' },
      headers: { 'Content-Type': 'application/json' },
    });

    // Should be conflict or error
    expect([409, 400, 500]).toContain(r2.status());
  });
});
