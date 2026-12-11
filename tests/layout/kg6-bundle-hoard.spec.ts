// KG-6's hoard sheet on a single bundled row (P-7; review of PR 1062, Important 4), on the layout page's invented wreck
// (`layout.html?as=gm&placePage=wreck&session=running&kg6=bundle`; src/testing/layoutHarness.tsx), in a real browser at
// 1024 px and 375 px, light and dark. A test picture for sitting C: it saves the screen under
// test-results/layout-screens/kg6-bundle-hoard-*.png, to be set beside page 44's count sheet (TR1 C). Purpose, in plain
// words:
//   A. The Quiver holds one row, one bundle of ten arrows. As that row sends ten pieces, its Give… opens the count
//      sheet ("Send all"), not the "One thing" sheet ("To a character", "To the party stash"). Nothing scrolls
//      sideways, no tap target under 44 px, no text under 14 px (layoutProblems).
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { layoutProblems } from './checks.ts';

const SIZES = [
  { name: 'tablet', width: 1024, height: 768 },
  { name: 'phone', width: 375, height: 812 },
] as const;

const quiver = (page: Page) => page.locator('.place-page__piece').filter({ hasText: 'Quiver.' });

async function openCard(page: Page, scheme: 'light' | 'dark') {
  await page.emulateMedia({ colorScheme: scheme });
  await page.addInitScript(() => localStorage.setItem('grimoire.navCollapsed', 'yes'));
  await page.goto('/layout.html?as=gm&placePage=wreck&session=running&kg6=bundle');
  await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
  await expect(page.locator('.place-page__name')).toBeVisible();
  await expect(quiver(page).getByRole('button', { name: 'Quiver: give its things' })).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

for (const size of SIZES) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`KG-6 bundle hoard (${size.name}, ${size.width} px, ${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height } });

      // Purpose: A, a single bundled row opens the count sheet.
      test('A: the Quiver’s one bundled row opens the count sheet', async ({ page }) => {
        await openCard(page, scheme);
        await quiver(page).getByRole('button', { name: 'Quiver: give its things' }).click();
        const sheet = page.getByRole('dialog');
        await expect(sheet.getByText('A quiver of reed arrows', { exact: false }).first()).toBeVisible();
        await expect(sheet.getByRole('button', { name: /^Send all/ })).toBeVisible();
        await expect(sheet.getByRole('button', { name: 'To a character' })).toHaveCount(0);
        // A sheet from the foot rises into place: the picture waits until it stands.
        await page.evaluate(() => Promise.all(document.getAnimations().filter((a) => a.effect?.getTiming().iterations !== Infinity).map((a) => a.finished.catch(() => undefined))));
        expect(await layoutProblems(page)).toEqual([]);
        await page.screenshot({ path: `test-results/layout-screens/kg6-bundle-hoard-${size.width}-${scheme}.png` });
      });
    });
  }
}
