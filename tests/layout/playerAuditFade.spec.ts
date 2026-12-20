// The Player tab's left column has no fade at any size (ps-scroll-1, Francis 20 Dec 2026). Held sideways it used to
// scroll by itself, with a 16 px fade on an edge while something was cut there (plan dec-14 row 5, frame 38-5); it
// now scrolls with the page, so nothing in it is cut and nothing fades.
// Purposes, each a plain sentence:
//   1. Sideways, short enough that the column is taller than the screen, the column has no fade, at the page's top,
//      part way down and at its foot, in light and dark.
//   2. In one column (a tablet held upright, a phone at 375 px) there is no fade either.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { layoutProblems } from './checks.ts';

/** Sideways, short enough that the P1 character's left column is taller than the screen. */
const SIDEWAYS = { width: 1180, height: 760 };

async function open(page: Page) {
  await page.goto('/layout.html?as=player&p1=1');
  await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
  // In the shown Player tab (each tab stays drawn in its own box with no box of its own: SB-5).
  await expect(page.locator('.player__pane--play > .player__tab > .player__opened')).not.toHaveAttribute('hidden');
  await page.evaluate(() => document.fonts.ready);
}

/** The column's fade, as the page draws it: its mask, and whether it carries an old fade class. */
async function fade(page: Page) {
  return page.locator('.player__pane--play').evaluate((column) => ({
    mask: getComputedStyle(column).maskImage,
    marked: column.className.includes('cut-'),
  }));
}

for (const scheme of ['light', 'dark'] as const) {
  test.describe(`the left column, sideways (${scheme})`, () => {
    test.use({ viewport: SIDEWAYS, colorScheme: scheme });

    test(`1. the column has no fade at the top, part way and at the foot (${scheme})`, async ({ page }) => {
      await open(page);
      const room = await page.evaluate(() => document.documentElement.scrollHeight - innerHeight);
      expect(room).toBeGreaterThan(0);
      for (const at of [0, 0.5, 1]) {
        await page.evaluate((part) => window.scrollTo(0, (document.documentElement.scrollHeight - innerHeight) * part), at);
        expect(await fade(page)).toEqual({ mask: 'none', marked: false });
      }
      expect(await layoutProblems(page)).toEqual([]);
    });
  });
}

for (const [name, viewport] of [
  ['a tablet held upright', { width: 820, height: 1180 }],
  ['a phone at 375 px', { width: 375, height: 812 }],
] as const) {
  test.describe(`one column: ${name}`, () => {
    test.use({ viewport });

    test(`2. in one column there is no fade (${name})`, async ({ page }) => {
      await open(page);
      await page.mouse.wheel(0, 600);
      expect(await fade(page)).toEqual({ mask: 'none', marked: false });
      expect(await layoutProblems(page)).toEqual([]);
    });
  });
}
