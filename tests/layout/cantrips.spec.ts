// The cantrip group on screen (the magic loop, MG2 #666; page 68, frames 68-A1 to 68-A3, 68-B1 to 68-B4, 68-D1 to
// 68-D3), at 1180 × 820, 1440 × 900 and 375 × 812, light and dark. The world is layout.html's ?magic=1&glimmers=…:
// Wren's list calls level 0 "Glimmers". Purposes, each a plain sentence:
//   1. The Magic tab fits each size: nothing scrolls sideways, every target is 44 px, no text under 14 px, nothing cut,
//      accessible; the glimmers come first in the one list (MGT6, #2141), "at will" in their line and with no ember.
//   2. Every Cast is one size, whatever the row (at will or a spell level): the Magic tab's Cast as built (mg-14), at
//      least 44 px each way.
//   3. A 44-letter glimmer wraps beside its Cast, which keeps its size and stays on the screen; all twelve are listed.
//   4. Prepare fits with its glimmer group first, and its "none in your book" line when the book has none.
//   5. With uses a day no line says "at will" (sitting C, M4), every row has its embers ("2 of 3 left today" to a screen
//      reader), a Cast turns one cold with no toast, and the page still fits.
// Each frame is saved to layout-screens for sitting C.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { openTab } from './playerTabs.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

const SIZES = [
  { name: 'tablet', width: 1180, height: 820 },
  { name: 'pc', width: 1440, height: 900 },
  { name: '375', width: 375, height: 812 },
] as const;

async function magicTab(page: Page, glimmers: string, scheme: 'light' | 'dark') {
  if (scheme === 'dark') await page.addInitScript(() => localStorage.setItem('grimoire.theme', 'dark'));
  await page.goto(`/layout.html?as=player&magic=1&glimmers=${glimmers}`);
  await page.getByRole('button', { name: /The Drowned Marches/ }).click();
  await openTab(page, 'Magic');
  await expect(page.getByRole('heading', { name: 'Spells', exact: true })).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

async function fits(page: Page, width: number, within?: string) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth), 'no sideways scroll').toBeLessThanOrEqual(width);
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page, within)).toEqual([]);
}

/** The one list's rows, as buttons that open their spell, in order. */
const rows = (page: Page) => page.locator('.prepared-spell__open');

/** Every Cast on the page, its size rounded. */
const castSizes = (page: Page) =>
  page.locator('button[aria-label^="Cast "]').evaluateAll((els) => els.map((el) => { const r = el.getBoundingClientRect(); return `${Math.round(r.width)}x${Math.round(r.height)}`; }));

/** Every Cast is the same size, the built one, and a 44 px target at least. */
async function oneCastSize(page: Page) {
  const sizes = new Set(await castSizes(page));
  expect(sizes.size, `one Cast size: ${[...sizes].join(', ')}`).toBe(1);
  const [w, h] = [...sizes][0]!.split('x').map(Number);
  expect(Math.min(w!, h!)).toBeGreaterThanOrEqual(44);
}

/**
 * A frame saved for sitting C. A full-screen sheet (Prepare) is saved as the screen shows it, `fullPage` off: a
 * full-page shot of a fixed sheet cuts it at the screen's foot and shows the page behind below (sitting C, M1).
 */
const screenshot = (page: Page, name: string, fullPage = true) => page.screenshot({ path: `test-results/layout-screens/${name}.png`, fullPage });

for (const scheme of ['light', 'dark'] as const) {
  test.describe(scheme, () => {
    for (const size of SIZES) {
      test.describe(`${size.name}`, () => {
        test.use({ viewport: { width: size.width, height: size.height } });

        test(`1-2. always ready: the glimmers first, "at will", one Cast size, fits (${size.name}, ${scheme})`, async ({ page }) => {
          await magicTab(page, 'always', scheme);
          await expect(page.getByRole('button', { name: 'Cast Spark of the Fen' })).toBeVisible();
          const first = page.locator('.prepared-spell').first();
          await expect(first).toContainText('Spark of the Fen');
          await expect(first).toContainText('Glimmer, at will');
          await expect(first.locator('.embers')).toHaveCount(0);
          await oneCastSize(page);
          await fits(page, size.width);
          await screenshot(page, `68-A-always-ready-${size.name}-${scheme}`);
        });

        test(`1-2. prepared: a glimmer with none left stays in its place, grey, fits (${size.name}, ${scheme})`, async ({ page }) => {
          await magicTab(page, 'prepared', scheme);
          await expect(rows(page).nth(0)).toHaveAccessibleName(/^Spark of the Fen, 2 of 2 left today/);
          await expect(rows(page).nth(1)).toHaveAccessibleName(/^Mote of moss, 0 of 1 left today/);
          await expect(page.getByRole('button', { name: 'Cast Mote of moss' })).toHaveAttribute('aria-disabled', 'true');
          await oneCastSize(page);
          await fits(page, size.width);
          await screenshot(page, `68-B-prepared-tab-${size.name}-${scheme}`);
        });

        // Purpose: a glimmer with uses a day shows its embers; a Cast spends one ember in place, with no toast
        // (the count is the answer; Undo is the log's), nothing is crossed out, and the screen fits.
        test(`5. uses a day: the embers, Cast shows in place with no toast, nothing crossed out, fits (68-A4, ${size.name}, ${scheme})`, async ({ page }) => {
          await magicTab(page, 'uses', scheme);
          const list = page.locator('.prepared-spells');
          await expect(list.getByRole('button', { name: /^Reed whistle, 2 of 3 left today/ })).toBeVisible();
          // A row with uses a day never says "at will" (sitting C, M4).
          await expect(list).not.toContainText('at will');
          // Embers in place of the use pips since RC-5 (#983, mt-23): one set a glimmer with uses a day.
          await expect(list.locator('.prepared-spell', { hasText: 'Glimmer,' }).locator('.embers')).toHaveCount(3);
          await list.getByRole('button', { name: 'Cast Spark of the Fen' }).click();
          await expect(list.getByRole('button', { name: /^Spark of the Fen, 2 of 3 left today/ })).toBeVisible();
          // No toast: the old words are gone and no toast carries an Undo.
          await expect(page.getByText('Spark of the Fen cast')).toHaveCount(0);
          await expect(page.locator('.toast').getByRole('button', { name: 'Undo' })).toHaveCount(0);
          await expect(list.locator('.prepared-spell--blocked')).toHaveCount(0);
          await oneCastSize(page);
          await fits(page, size.width);
          await screenshot(page, `68-A4-cast-and-uses-${size.name}-${scheme}`);
        });

        test(`4. Prepare: the glimmer group first, fits (${size.name}, ${scheme})`, async ({ page }) => {
          await magicTab(page, 'prepared', scheme);
          await page.getByRole('button', { name: /^(Memorise|Pray)$/ }).click();
          const prepare = page.getByRole('dialog', { name: 'Prepare' });
          await expect(prepare.locator('.spell-level__title').first()).toHaveText('Glimmers, 3 a day. 3 chosen');
          await fits(page, size.width, '.dialog--full');
          await screenshot(page, `68-B-prepare-${size.name}-${scheme}`, false);
        });
      });
    }

    test.describe('375 messy data', () => {
      test.use({ viewport: { width: 375, height: 812 } });

      test(`3. twelve are all listed; the long glimmer wraps beside Cast, which keeps its size (68-D1, ${scheme})`, async ({ page }) => {
        await magicTab(page, 'twelve', scheme);
        const glimmers = page.locator('.prepared-spell', { hasText: 'Glimmer, at will' });
        await expect(glimmers).toHaveCount(12);
        const row = glimmers.filter({ hasText: 'The small green spark' });
        const found = await row.evaluate((el) => {
          const title = el.querySelector('.prepared-spell__name')!;
          const words = document.createRange();
          words.selectNodeContents(title);
          const lines = new Set([...words.getClientRects()].filter((r) => r.width > 0).map((r) => Math.round(r.top))).size;
          const cast = el.querySelector('button[aria-label^="Cast "]')!.getBoundingClientRect();
          return { lines, right: Math.round(cast.right), beside: cast.left >= title.getBoundingClientRect().right - 1 };
        });
        expect(found.lines, 'the long name wraps').toBeGreaterThan(1);
        expect(found.beside, 'Cast sits beside the name').toBe(true);
        expect(found.right).toBeLessThanOrEqual(375);
        await oneCastSize(page);
        await fits(page, 375);
        await screenshot(page, `68-D1-twelve-375-${scheme}`);
      });

      test(`0. at will with none in the book lists no glimmer (68-D2, ${scheme})`, async ({ page }) => {
        await magicTab(page, 'none', scheme);
        await expect(rows(page).first()).toHaveAccessibleName(/Level 1/);
        await expect(page.locator('.prepared-spell', { hasText: 'at will' })).toHaveCount(0);
        await fits(page, 375);
        await screenshot(page, `68-D2-none-375-${scheme}`);
      });

      test(`4. prepared with none in the book: Prepare says so (68-D3, ${scheme})`, async ({ page }) => {
        await magicTab(page, 'prepared-none', scheme);
        await page.getByRole('button', { name: /^(Memorise|Pray)$/ }).click();
        const prepare = page.getByRole('dialog', { name: 'Prepare' });
        await expect(prepare.getByText('No glimmers to choose: none in your book.')).toBeVisible();
        await fits(page, 375, '.dialog--full');
        await screenshot(page, `68-D3-prepared-none-375-${scheme}`);
      });
    });
  });
}
