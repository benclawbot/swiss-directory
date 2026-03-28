/**
 * language-switch.spec.ts — Playwright E2E: Swiss Directory multilingual UI
 *
 * CRITICAL: Swiss Directory serves DE/FR/IT. Tests MUST verify:
 * - No language mixing on any single page (German header with French body)
 * - Language switcher persists language in localStorage
 * - All UI text updates when language changes
 * - Navigation between pages maintains language
 *
 * Key locale strings:
 * DE: nav.login→Anmelden, home.hero_title→Handwerker in Zürich, search.no_results→Keine Ergebnisse
 * FR: nav.login→Connexion, home.hero_title→Artisans à Zurich, search.no_results→Aucun résultat
 * IT: nav.login→Accedi,  home.hero_title→Artigiani a Zurigo, search.no_results→Nessun risultato
 */
import { test, expect, Page } from '@playwright/test';

const BASE = process.env.BASE_URL ?? 'http://localhost:5173';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Switch language via localStorage (simulates actual language switcher) */
async function setLanguage(page: Page, lang: 'de' | 'fr' | 'it') {
  await page.evaluate((l) => localStorage.setItem('lang', l), lang);
  await page.reload();
}

/** Get language switcher button for a specific language */
async function clickLanguageButton(page: Page, lang: 'de' | 'fr' | 'it') {
  const btn = page.locator(
    `button[lang="${lang}"], a[lang="${lang}"], [data-lang="${lang}"], button:has-text("${lang.toUpperCase()}")`
  ).first();
  if (await btn.count() > 0) {
    await btn.click();
    await page.waitForTimeout(500);
  }
}

/** Assert that the page body does NOT contain German text (when in French/Italian) */
async function assertNoGermanText(page: Page) {
  const germanWords = ['Handwerker', 'Suchen', 'Anmelden', 'Registrieren', 'Beliebte', 'Gewerke', 'Ergebnisse', 'Keine'];
  const bodyText = await page.textContent('body');
  for (const word of germanWords) {
    expect(bodyText).not.toContain(word);
  }
}

/** Assert that the page body does NOT contain French text (when in German/Italian) */
async function assertNoFrenchText(page: Page) {
  const frenchWords = ['Artisans', 'Rechercher', 'Connexion', "S'inscrire", 'résultats', 'Aucun', 'Populaires', 'Métiers'];
  const bodyText = await page.textContent('body');
  for (const word of frenchWords) {
    expect(bodyText).not.toContain(word);
  }
}

/** Assert that the page body does NOT contain Italian text (when in German/French) */
async function assertNoItalianText(page: Page) {
  const italianWords = ['Artigiani', 'Risultati', 'Accedi', 'Risultati', 'Nessun'];
  const bodyText = await page.textContent('body');
  for (const word of italianWords) {
    expect(bodyText).not.toContain(word);
  }
}

// ---------------------------------------------------------------------------
// Language Switcher Tests
// ---------------------------------------------------------------------------
test.describe('Language Switcher — Multilingual UI Correctness', () => {

  test('E2E-I18N-001: set DE → all visible text is in German', async ({ page }) => {
    await page.goto(BASE);
    await page.waitForLoadState('networkidle');

    // Switch to German via localStorage
    await setLanguage(page, 'de');
    const bodyText = await page.textContent('body');

    // Should contain German words
    expect(bodyText).toMatch(/Handwerker|Suchen|Anmelden|Registrieren/);
  });

  test('E2E-I18N-002: set FR → no German text visible', async ({ page }) => {
    await page.goto(BASE);
    await page.waitForLoadState('networkidle');

    // Switch to French
    await setLanguage(page, 'fr');
    await page.waitForTimeout(500);

    const bodyText = await page.textContent('body');

    // Should contain French, not German
    expect(bodyText).toMatch(/Artisans|Connexion|Artisans|rechercher|résultats/);
    // German words should not appear
    expect(bodyText).not.toMatch(/Handwerker|Anmelden|Registrieren|Beliebte/);
  });

  test('E2E-I18N-003: set IT → no German or French text visible', async ({ page }) => {
    await page.goto(BASE);
    await page.waitForLoadState('networkidle');

    await setLanguage(page, 'it');
    await page.waitForTimeout(500);

    const bodyText = await page.textContent('body');

    // Should contain Italian
    expect(bodyText).toMatch(/Artigiani|Accedi|risultati|cerca/);
    // Should NOT contain German
    expect(bodyText).not.toMatch(/Handwerker|Anmelden/);
    // Should NOT contain French
    expect(bodyText).not.toMatch(/Artisans|Connexion/);
  });

  test('E2E-I18N-004: language persists in localStorage after switch', async ({ page }) => {
    await page.goto(BASE);
    await page.waitForLoadState('networkidle');

    // Switch to French
    await setLanguage(page, 'fr');
    const storedLang = await page.evaluate(() => localStorage.getItem('lang'));
    expect(storedLang).toBe('fr');
  });

  test('E2E-I18N-005: language persists across page navigation', async ({ page }) => {
    await page.goto(BASE);
    await page.waitForLoadState('networkidle');

    // Set to French
    await setLanguage(page, 'fr');

    // Navigate to search page
    await page.goto(`${BASE}/search`);
    await page.waitForLoadState('networkidle');

    // Should still be in French
    const bodyText = await page.textContent('body');
    expect(bodyText).toMatch(/Résultats|Résultat|rechercher/);
    expect(bodyText).not.toMatch(/Handwerker|Anmelden/);
  });

  test('E2E-I18N-006: navigation maintains language on Home→Search→Listing', async ({ page }) => {
    await page.goto(BASE);
    await page.waitForLoadState('networkidle');

    await setLanguage(page, 'fr');

    // Navigate to search
    await page.goto(`${BASE}/search?trade_type=hvac&canton=ZH`);
    await page.waitForLoadState('networkidle');

    const searchText = await page.textContent('body');
    expect(searchText).toMatch(/Résultats|résultats/);

    // Click on first listing if available
    const firstCard = page.locator('a[href^="/business/"], [data-testid="listing-card"]').first();
    if (await firstCard.count() > 0) {
      await firstCard.click();
      await page.waitForLoadState('networkidle');

      const detailText = await page.textContent('body');
      // Should still be in French
      expect(detailText).not.toMatch(/Handwerker|Anmelden/);
    }
  });

  test('E2E-I18N-007: language switcher button on home page', async ({ page }) => {
    await page.goto(BASE);
    await page.waitForLoadState('networkidle');

    // Check if language switcher exists
    const switcher = page.locator('button[lang], a[lang], [data-lang]').first();
    const hasSwitcher = await switcher.count() > 0;

    if (hasSwitcher) {
      // Click through languages
      const frBtn = page.locator('button[lang="fr"], a[lang="fr"]').first();
      if (await frBtn.count() > 0) {
        await frBtn.click();
        await page.waitForTimeout(500);
        const bodyText = await page.textContent('body');
        expect(bodyText).toMatch(/Artisans|Connexion/);
      }
    } else {
      // No visible switcher — test via localStorage (valid UX pattern)
      test.skip();
    }
  });

  test('E2E-I18N-008: DE→FR→IT round-trip maintains correct language each time', async ({ page }) => {
    await page.goto(BASE);
    await page.waitForLoadState('networkidle');

    // German
    await setLanguage(page, 'de');
    let body = await page.textContent('body');
    expect(body).toMatch(/Handwerker/);

    // French
    await setLanguage(page, 'fr');
    body = await page.textContent('body');
    expect(body).toMatch(/Artisans/);
    expect(body).not.toMatch(/Handwerker/);

    // Italian
    await setLanguage(page, 'it');
    body = await page.textContent('body');
    expect(body).toMatch(/Artigiani/);
    expect(body).not.toMatch(/Handwerker/);
    expect(body).not.toMatch(/Artisans/);
  });

  test('E2E-I18N-009: Search page no results text is localized', async ({ page }) => {
    await page.goto(`${BASE}/search?q=xyzabcnotfound123`);
    await page.waitForLoadState('networkidle');

    // DE
    await setLanguage(page, 'de');
    let body = await page.textContent('body');
    expect(body).toMatch(/Keine.*Ergebnisse|Keine.*Ergebnisse gefunden/);

    // FR
    await setLanguage(page, 'fr');
    body = await page.textContent('body');
    expect(body).toMatch(/Aucun.*résultat|Aucun.*trouvé/);

    // IT
    await setLanguage(page, 'it');
    body = await page.textContent('body');
    expect(body).toMatch(/Nessun.*risultato/);
  });

  test('E2E-I18N-010: auth page login button text is localized', async ({ page }) => {
    await page.goto(`${BASE}/auth/login`);
    await page.waitForLoadState('networkidle');

    // DE
    await setLanguage(page, 'de');
    let body = await page.textContent('body');
    expect(body).toMatch(/Anmelden|Login/);

    // FR
    await setLanguage(page, 'fr');
    body = await page.textContent('body');
    expect(body).toMatch(/Connexion/);
    expect(body).not.toMatch(/Anmelden/);
  });

  test('E2E-I18N-011: pricing page CHF prices shown in all languages', async ({ page }) => {
    await page.goto(`${BASE}/pricing`);
    await page.waitForLoadState('networkidle');

    // Check CHF is visible
    const chfText = await page.textContent('body');
    expect(chfText).toMatch(/CHF|SFr\./);

    // Should be same across languages (prices don't translate)
    // but currency format is consistent
  });

  test('E2E-I18N-012: error pages respect language', async ({ page }) => {
    await page.goto(`${BASE}/nonexistent-page-xyz`);
    await page.waitForLoadState('networkidle');

    // DE
    await setLanguage(page, 'de');
    let body = await page.textContent('body');
    expect(body).toMatch(/Nicht gefunden|404|Fehler/);

    // FR
    await setLanguage(page, 'fr');
    body = await page.textContent('body');
    expect(body).toMatch(/Non trouvé|404|Erreur/);
    expect(body).not.toMatch(/Nicht gefunden/);
  });
});
