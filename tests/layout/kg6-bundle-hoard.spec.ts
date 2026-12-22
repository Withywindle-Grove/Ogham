// KG-6's hoard sheet on a single bundled row (P-7; review of PR 1062, Important 4), on the layout page's invented wreck
// (`layout.html?as=gm&placePage=wreck&session=running&kg6=bundle`; src/testing/layoutHarness.tsx), in a real browser at
// 1024 px and 375 px, light and dark. A test picture for sitting C: it saves the screen under
// test-results/layout-screens/kg6-bundle-hoard-*.png, to be set beside page 44's count sheet (TR1 C). Purpose, in plain
// words:
//   A. The Quiver holds one row, one bundle of ten arrows. On Treasure here (#1672) it is one box in the pack's words, and
//      as it sends ten pieces its Give asks how many, ten at first. Nothing scrolls sideways, no tap target under 44 px,
//      no text under 14 px (layoutProblems).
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

      // Purpose: A, giving a single bundled row asks how many of its ten pieces.
      test('A: giving the Quiver’s one bundled row asks how many of ten', async ({ page }) => {
        await openCard(page, scheme);
        await quiver(page).getByRole('button', { name: 'Quiver: give its things' }).click();
        await page.getByRole('dialog', { name: 'Treasure here' }).getByRole('button', { name: 'Give a quiver of reed arrows' }).click();
        const sheet = page.getByRole('dialog', { name: 'Give 10 from a quiver of reed arrows' });
        await expect(sheet.getByRole('textbox', { name: 'How many' })).toHaveValue('10');
        // A sheet from the foot rises into place: the picture waits until it stands.
        await page.evaluate(() => Promise.all(document.getAnimations().filter((a) => a.effect?.getTiming().iterations !== Infinity).map((a) => a.finished.catch(() => undefined))));
        expect(await layoutProblems(page)).toEqual([]);
        await page.screenshot({ path: `test-results/layout-screens/kg6-bundle-hoard-${size.width}-${scheme}.png` });
      });
    });
  }
}
