// The Print rows that open the Print pop-up (PRS4 of docs/specs/print-sheets.md, #1980; frames 101-3 and 101-4; the
// Players page's row is #2578), in a real browser: the whole app on the invented Low Marsh campaign (`?print=app`,
// src/testing/printLayout.tsx). In plain words:
//   1. Each of the three menus shows a Print row with its printer: a player's own ⋯ (last), ⋯ in the GM's view of a
//      character (last of the screen's own rows), and ⋯ on that character's row of the Players page (after Edit).
//   2. The row is whole on the screen with no scroll; nothing is too small to read or tap; no accessibility fault. At 1180, 1024 and 375 px,
//      light and dark.
//   3. A tap opens the pop-up and its pages; the GM's has the line that names the player, the player's has none.
//   4. The GM's pages are the same pictures, dot for dot, as the player's own, though the pack keeps a trait of the
//      character's kindred for the GM (GM_TRAIT, src/testing/printSheet/lowMarshWorld.ts).
// Named pictures go to test-results/layout-screens.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';
import { openTab } from './playerTabs.ts';

const SIZES = [
  { name: 'tablet', width: 1180, height: 820 },
  { name: 'small', width: 1024, height: 768 },
  { name: 'phone', width: 375, height: 812 },
] as const;

const popUp = (page: Page) => page.getByRole('dialog', { name: 'Print' });
const pages = (page: Page) => popUp(page).getByRole('region', { name: 'Pages' }).getByRole('img');
const row = (page: Page) => page.getByRole('button', { name: 'Print', exact: true });
const shot = (page: Page, name: string) => page.screenshot({ path: `test-results/layout-screens/${name}.png` });

/** Opens the app on the campaign, as Sam or as the GM on the Players page. */
async function open(page: Page, as: 'sam' | 'gm') {
  await page.route('https://files.example/**', (route) => route.fulfill({ path: 'src/testing/printSheet/low-marsh-portrait.png', headers: { 'access-control-allow-origin': '*', 'content-type': 'image/png' } }));
  await page.goto(`/layout.html?print=app${as === 'gm' ? '&as=gm' : ''}`);
  await page.getByRole('button', { name: /The Low Marsh/ }).click();
  if (as === 'gm') await openTab(page, 'Players');
}

/** Each menu with a Print row, opened. */
const MENUS = [
  { name: 'own', as: 'sam', open: async (page: Page) => page.getByRole('button', { name: 'Character options' }).click() },
  {
    name: 'gm-view',
    as: 'gm',
    open: async (page: Page) => {
      await page.getByRole('button', { name: 'View Brannoch’s sheet' }).click();
      await page.getByRole('button', { name: 'Character options' }).click();
    },
  },
  { name: 'gm-players', as: 'gm', open: async (page: Page) => page.getByRole('button', { name: 'More for Brannoch' }).click() },
] as const;

/** The pages' pictures, as the browser holds them. */
async function pictures(page: Page): Promise<string[]> {
  await expect(pages(page)).toHaveCount(2);
  return pages(page).evaluateAll((all) =>
    Promise.all(
      all.map(async (img) => {
        const bytes = await (await fetch((img as HTMLImageElement).src)).arrayBuffer();
        const sum = await crypto.subtle.digest('SHA-256', bytes);
        return [...new Uint8Array(sum)].map((b) => b.toString(16).padStart(2, '0')).join('');
      }),
    ),
  );
}

for (const size of SIZES) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`the Print rows (${size.name}, ${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme, reducedMotion: 'reduce' });
      for (const menu of MENUS) {
        // Purpose: the row stands in the menu with its sign, fits the screen, and opens the pop-up; the line over the
        // button names the player for the GM alone.
        test(`${menu.name}: the row fits, and opens the pop-up`, async ({ page }) => {
          await open(page, menu.as);
          await menu.open(page);
          // Whole on the screen with no scroll: toBeVisible also holds for a row under the fold.
          await expect(row(page)).toBeInViewport({ ratio: 1 });
          await expect(row(page).locator('svg')).toBeVisible();
          await shot(page, `print-row-${menu.name}-${size.width}-${scheme}`);
          expect(await layoutProblems(page)).toEqual([]);
          expect(await accessibilityProblems(page)).toEqual([]);
          await row(page).click();
          await expect(pages(page)).toHaveCount(2);
          await expect(popUp(page).getByText('The sheet shows what Sam knows.')).toHaveCount(menu.as === 'gm' ? 1 : 0);
          await shot(page, `print-row-${menu.name}-opened-${size.width}-${scheme}`);
        });
      }
    });
  }
}

// Purpose: hard rule 5 on paper: what the GM prints is the player's own paper, dot for dot.
test('the GM’s pages are the player’s pages', async ({ page }) => {
  const made: string[][] = [];
  for (const menu of MENUS) {
    await open(page, menu.as);
    await menu.open(page);
    await row(page).click();
    made.push(await pictures(page));
  }
  expect(new Set(made[0]).size).toBe(2);
  expect(made[1]).toEqual(made[0]);
  expect(made[2]).toEqual(made[0]);
});
