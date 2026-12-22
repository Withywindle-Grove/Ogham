// The marching order as a player sees it on their Scene (plan dec-9-the-players-scene, row P8, with P11 and P13; page
// 18 of the December mockups, PL1, PL6 and PL10, approved 2026-11-14, ap-10), in a real browser on the layout page's
// invented harbour. What it checks, in plain words:
//   * messy data (?party=eight, PL10): eight in one file (#1656), a long name, 0 of 12, 40 of 40 and 999 of 999; every
//     circle (the circle alone since #1128, its label naming the hit points) stays inside the card (where the
//     card stands: playersSceneTiles.spec.ts);
//   * a split party (?split=1, PL6): the player's own group alone, named plain "Marching order" to a screen reader, with
//     "Your group. Ash is elsewhere." over the file and no circle for Ash;
//   * nothing scrolls sideways, every tap is 44 px, no text is under 14 px, and axe finds no serious problem, at 375
//     and 1024 px, in light and dark. Each test saves its picture.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { openTab } from './playerTabs.ts';
import { accessibilityProblems, allOf, layoutProblems } from './checks.ts';

async function openScene(page: Page, extra: string) {
  await page.goto(`/layout.html?as=player&placePage=spots&session=running${extra}`);
  await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
  await openTab(page, 'Scene');
  await expect(page.getByRole('list', { name: 'Marching order, front to back' })).toBeVisible();
}

const order = (page: Page) => page.locator('.players-page__area[data-area="marching"] section.marching');

for (const width of [375, 1024] as const) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`the players' marching order (${width} px, ${scheme})`, () => {
      test.use({ viewport: { width, height: 1000 }, colorScheme: scheme, reducedMotion: 'reduce' });

      // Purpose (PL10; P13's overflow): with eight in the order, a long name, 0 of 12 and 999 of 999, every circle
      // stays inside the card, in one file.
      test('eight in one file, with messy names and hit points, inside the card', async ({ page }) => {
        await openScene(page, '&party=eight');
        const card = order(page);
        // (The harbour is dark here, so each circle also reads "no light".)
        await expect(card.getByRole('button', { name: /^Pip, .*999 of 999 hit points/ })).toBeVisible();
        await expect(card.getByRole('button', { name: /^Fenna of the Long Causeway, .*0 of 12 hit points/ })).toBeVisible();
        await expect(card.getByRole('listitem')).toHaveCount(8);
        const box = (await card.boundingBox())!;
        // Circles only (#1128): the hit points are in each circle's label, so the circles alone are measured.
        for (const part of await allOf(card.locator('.party-circle'), { atLeast: 1 })) {
          const inner = (await part.boundingBox())!;
          expect(inner.x).toBeGreaterThanOrEqual(box.x - 0.5);
          expect(inner.x + inner.width).toBeLessThanOrEqual(box.x + box.width + 0.5);
        }
        await page.screenshot({ path: `test-results/layout-screens/players-marching-eight-${width}-${scheme}.png`, fullPage: true });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });

      // Purpose (PL6; ap-10): split, a player sees their own group's order alone, named plain "Marching order", and
      // one line over the file names who is elsewhere, never where.
      test('split: their group alone, and who is elsewhere', async ({ page }) => {
        await openScene(page, '&split=1');
        const card = order(page);
        await expect(card.getByRole('heading', { name: 'Marching order', exact: true })).toHaveCount(1);
        await expect(card.getByText('Your group. Ash is elsewhere.')).toBeVisible();
        await expect(card.getByRole('button', { name: /^Wren of the Lantern Wardens/ })).toBeVisible();
        await expect(card.getByRole('button', { name: /^Ash\b/ })).toHaveCount(0);
        // The line stands over the file.
        const [line, first] = await Promise.all([card.getByText('Your group. Ash is elsewhere.').boundingBox(), card.getByRole('listitem').first().boundingBox()]);
        expect(first!.y).toBeGreaterThanOrEqual(line!.y + line!.height);
        await card.screenshot({ path: `test-results/layout-screens/players-marching-split-${width}-${scheme}.png` });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });
    });
  }
}
