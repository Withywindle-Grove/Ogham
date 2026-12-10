// The Party stash's way back says where it goes (FX3-4, #814; fx3-8; mockup december/77, frame 77-F1, approved
// 2026-12-09), in a real browser at 375 px and on a landscape tablet (1180 × 820), light and dark. Purposes:
//   1. The way back is the worded back link "‹ <name>’s pack" at the top left, at least 44 px tall, its spoken name
//      whole ("Back to … pack"); a tap returns to the pack.
//   2. With a 45-letter name it ends in "…" on a phone and stays one line; on the tablet it shows whole beside the title.
//   3. Nothing scrolls sideways, text is readable and there is no serious accessibility problem.
// The pictures it saves (deviceScaleFactor 2) are the as-built pictures beside 77-F1 in the pull request.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

const SIZES = [
  { name: 'phone', width: 375, height: 812 },
  { name: 'tablet', width: 1180, height: 820 },
] as const;

// The harness's Wren, and the same at 45 letters (`&stashName=long`); "<name>’s pack" as the app writes it.
const NAMES = [
  { name: 'name', words: 'Wren of the Lantern Wardens’ pack', query: '' },
  { name: 'long', words: 'Wren of the Lantern Wardens, Keeper of Fenmor’s pack', query: '&stashName=long' },
] as const;

async function openStash(page: Page, query: string, words: string) {
  await page.goto(`/layout.html?as=player&stash=1${query}`);
  await page.getByRole('button', { name: /The Drowned Marches/ }).click();
  await page.getByRole('navigation', { name: 'Main' }).getByRole('button', { name: 'Pack' }).click();
  await expect(page.getByRole('heading', { name: words })).toBeAttached();
  await page.getByRole('button', { name: /^Party stash/ }).click();
  await expect(page.getByRole('heading', { name: 'Loose' })).toBeVisible();
}

for (const size of SIZES) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`${size.name} ${scheme}`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, deviceScaleFactor: 2, colorScheme: scheme });

      for (const one of NAMES) {
        // A plain-string title, so the fix-branch commit check can match the fix's test to this one (`.fails` first).
        test.describe(`stash-back-${one.name}`, () => {
        test.fails('the worded back link, 44 px, spoken whole, back to the pack', async ({ page }) => {
          const words = one.words;
          await openStash(page, one.query, words);
          const back = page.getByRole('button', { name: `Back to ${words}` });
          await expect(back).toBeVisible();
          await expect(back).toHaveText(`‹ ${words}`);
          const box = (await back.boundingBox())!;
          expect(box.height).toBeGreaterThanOrEqual(43.5);
          expect(box.x).toBeLessThan(size.width / 3);
          // One line; cut with "…" on a phone when it doesn't fit, whole on the tablet.
          const cut = await back.evaluate((el) => el.scrollWidth > el.clientWidth + 1);
          if (size.width >= 600) expect(cut).toBe(false);
          else if (one.name === 'long') expect(cut).toBe(true);
          expect(await back.evaluate((el) => getComputedStyle(el).textOverflow)).toBe('ellipsis');
          expect(await back.evaluate((el) => getComputedStyle(el).whiteSpace)).toBe('nowrap');
          // The title stays on the bar beside it.
          await expect(page.locator('.top-row__title')).toHaveText('Party stash');
          await page.screenshot({ path: `test-results/layout-screens/stash-back-${one.name}-${size.width}-${scheme}.png` });
          expect(await layoutProblems(page)).toEqual([]);
          expect(await accessibilityProblems(page)).toEqual([]);
          await back.click();
          await expect(page.getByRole('region', { name: words })).toBeVisible();
        });
        });
      }
    });
  }
}
