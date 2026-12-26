// One row for two skills that are one (ticket #250; frame 53-4, approved 2026-11-29; pfb-4 with page 29's frame X6), on
// the shared P1-like character whose class has a long-named skill that Hark names in `fill.best`, at 3-in-6 from two
// Expertise points (`layout.html?as=player&new=player&p1=fromclass`, src/testing/layoutP1Character.ts). On the new page
// Skills is an open book (ptb-4; page 99, approved 2026-12-22). Purposes:
//   Hark's row stands for both: no row of the class skill in the book's list.
//   Hark's entry carries "From your class" then the long class skill's name and chance, then the Expertise line, then
//   the source, each line wrapping whole inside the book, on a tablet and on a 375 px phone, in light and dark.
//   The player sees no Move points. (The GM's Move points at the foot is checked in src/app/skillOneRow.test.tsx: the
//   GM reaches his own sheet of an active character by no screen today, so no browser check opens it.)
//   No text under 14 px, no sideways scroll, no serious accessibility problem in the book.
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, allOf, layoutProblems, waitForSettled } from './checks.ts';

const SIZES = [
  { name: 'tablet', width: 1180, height: 820 },
  { name: 'phone', width: 375, height: 812 },
] as const;
const SCHEMES = ['light', 'dark'] as const;
const LONG = 'Keen ear of the long night watches on the weir';

const noSidewaysScroll = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);

/** Hark's entry in the open book of Skills (Character, then Skills). */
async function openHark(page: Page): Promise<Locator> {
  await page.getByRole('button', { name: 'Character', exact: true }).click();
  await page.getByRole('button', { name: 'Skills', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Skills' });
  const hark = dialog.getByRole('button', { name: /^Hark/ });
  await expect(hark).toBeVisible();
  await expect(dialog.getByRole('button', { name: new RegExp(`^${LONG}`) })).toHaveCount(0);
  await hark.click();
  await expect(dialog.getByRole('heading', { name: 'Hark' })).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  // The phone's sheet rises by a CSS transition: measure its lines once it has come to rest (WebKit read them mid-rise).
  await waitForSettled(page, 'openHark');
  return dialog;
}

/** The labelled lines in order, each inside the book's own box; the source after them. */
async function checkLines(dialog: Locator) {
  const line = (label: string) => dialog.locator('.book-line', { has: dialog.page().locator('.book-label', { hasText: new RegExp(`^${label}$`) }) });
  const from = line('From your class');
  const expertise = line('Expertise');
  await expect(from).toHaveText(`From your class ${LONG}, 3-in-6.`);
  await expect(expertise).toHaveText('Expertise 2 points. Every skill starts at 1-in-6; at best 4-in-6.');
  const source = dialog.locator('.book-source');
  await expect(source).toHaveText('Fen sample');
  const [d, f, e, s] = await Promise.all([dialog.boundingBox(), from.boundingBox(), expertise.boundingBox(), source.boundingBox()]);
  for (const box of [f!, e!]) {
    expect(box.x).toBeGreaterThanOrEqual(d!.x);
    expect(box.x + box.width).toBeLessThanOrEqual(d!.x + d!.width + 0.5);
  }
  expect(e!.y).toBeGreaterThanOrEqual(f!.y + f!.height - 0.5);
  expect(s!.y).toBeGreaterThanOrEqual(e!.y + e!.height - 0.5);
  // "3-in-6" never breaks at its hyphens, however narrow the page (PR 2201's review).
  for (const words of [from, expertise]) {
    const odds = await allOf(words.locator('.book-line__odds'), { atLeast: 1 });
    for (const one of odds) expect(await one.evaluate((el) => [el.getClientRects().length, getComputedStyle(el).whiteSpace])).toEqual([1, 'nowrap']);
  }
  // Nothing clipped: each line shows all of its words.
  for (const words of [from, expertise]) expect(await words.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
}

for (const scheme of SCHEMES) {
  test.describe(`"From your class" on the kept row (${scheme})`, () => {
    test.use({ colorScheme: scheme });

    for (const size of SIZES) {
      test(`Hark's entry in the book carries the class skill and its Expertise (${size.name}, ${size.width} px, ${scheme})`, async ({ page }) => {
        await page.setViewportSize({ width: size.width, height: size.height });
        await page.goto('/layout.html?as=player&new=player&p1=fromclass');
        await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
        await expect(page.locator('.player-page .score-row').first()).toBeVisible();
        const dialog = await openHark(page);
        await checkLines(dialog);
        await expect(dialog.getByRole('button', { name: 'Move points' })).toHaveCount(0);
        await dialog.screenshot({ path: `test-results/layout-screens/53-4-from-class-${size.width}-${scheme}.png` });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await noSidewaysScroll(page)).toBe(true);
        expect(await accessibilityProblems(page, '[role="dialog"]')).toEqual([]);
      });
    }
  });
}
