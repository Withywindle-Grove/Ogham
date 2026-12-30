// A thing's entry, opened from its box on the GM's place card (fixes loop FX1, #655; fxl-10; page 67, 67-14 right and
// 67-16 C; the box is the door since #1671), on the layout page's wreck with `details=1&fx1=1|messy`
// (src/testing/layoutHarness.tsx): the lamp oil, and a hoard of marsh-fire, a weapon whose words are in its `notes`. In a
// real browser on a tablet held sideways (1180 × 820) and a phone (375), light and dark, with Larger text at 375. Test
// pictures under test-results/layout-screens/fx1-*.png. Purposes, in plain words:
//   The lamp oil's box opens its entry, which reads its rule whole.
//   Messy: the long names wrap whole inside their boxes, and the entry of a long-named thing fits the screen.
// (Gone with the card's old rows, #1671: the detail row under a piece, its count, its figures and its two-line cut. The
// entry's own row, `BookDetailRow`, is checked where a sheet still draws it.)
// Each: nothing scrolls sideways, no tap target under 44 px, no text under 14 px, and axe finds no serious problem.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

const SIZES = [
  { name: 'tablet held sideways', width: 1180, height: 820, larger: false },
  { name: 'phone', width: 375, height: 812, larger: false },
  { name: 'phone, Larger text', width: 375, height: 812, larger: true },
] as const;

for (const size of SIZES) {
  for (const scheme of ['light', 'dark'] as const) {
    for (const fx1 of ['1', 'messy'] as const) {
      // Purpose: the box opens the thing's entry, its rule whole, with nothing cut on the card or in the pop-up.
      test(`a thing's box opens its entry whole (${size.name}, ${scheme}, ${fx1 === '1' ? 'plain' : 'messy'})`, async ({ page }) => {
        await page.setViewportSize({ width: size.width, height: size.height });
        await openCard(page, scheme, fx1, size.larger);
        const cut = await page.locator('.book-rows__box').evaluateAll((boxes) => boxes.filter((el) => el.scrollWidth > el.clientWidth + 1).map((el) => el.textContent));
        expect(cut).toEqual([]);
        expect(await layoutProblems(page)).toEqual([]);
        await page.getByRole('button', { name: 'Open Lamp oil' }).click();
        const pop = page.getByRole('dialog', { name: 'Lamp oil' });
        await expect(pop.getByText(/Thrown and lit, it burns where it lands\./)).toBeVisible();
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
        await page.screenshot({ path: `test-results/layout-screens/fx1-${fx1}${size.larger ? '-larger' : ''}-popup-${size.width}-${scheme}.png` });
      });
    }
  }
}

async function openCard(page: Page, scheme: 'light' | 'dark', fx1: '1' | 'messy', larger: boolean) {
  await page.emulateMedia({ colorScheme: scheme });
  if (larger) await page.addInitScript(() => localStorage.setItem('grimoire.textSize', 'larger'));
  await page.goto(`/layout.html?as=gm&placePage=wreck&session=running&details=1&fx1=${fx1}`);
  await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
  await expect(page.getByRole('button', { name: 'Open the treasure: Crate' })).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}
