// FX2-11a (#752), #2118: the spread on screen, a class's and a kindred's entry from the Player tab's Details, on one page
// that scrolls (Francis, 24 Dec 2026, "One page"; the look of page 72's frames 72-B6, B6b and P3 without their pages and
// chevrons), on the shared P1-like character (src/testing/layoutP1Spread.ts, heads spread and spreadmessy), at
// 1180 × 820, the PC and 375, light and dark. Purposes, each a plain sentence:
//   1. The class opens at its top, whole, with no page arrows, no page count and no "Got it"; the words start at the
//      title's left edge and take the card's full width; the source line ends them.
//   2. As the words scroll, the pop-up keeps its height and its name and ✕ stay at its top, in sight.
//   3. 72-B6b: the advancement table shows the character's own level's row (3) bold, and the saves table's "1 to 4" row
//      too; a table rolled on (Quelling, 2d6) has no bold row.
//   4. A link to a thing the setting holds (the storm lantern) opens its entry; closed, the words are where they were.
//   5. The arrow keys scroll the words as soon as the pop-up is open, with no ring drawn round them.
//   6. The kindred's entry reads the same way.
//   7. The messy data: the class named at 45 letters, its table running to level 999; nothing runs past the screen.
//   8. Everywhere: nothing runs past the screen, no target under 44 px, no serious accessibility problem.
// Named pictures go to test-results/layout-screens for sitting C.
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

const SIZES = [
  { name: 'tablet', width: 1180, height: 820 },
  { name: 'pc', width: 1440, height: 900 },
  { name: 'phone', width: 375, height: 812 },
] as const;
const SCHEMES = ['light', 'dark'] as const;
const LONG = 'Lantern Warden of the Seven Drowned Causeways';
const words = (dialog: Locator) => dialog.locator('.spread-reader');

async function openEntry(page: Page, head: string, size: { width: number; height: number }, scheme: 'light' | 'dark', row: RegExp, name: string) {
  await page.emulateMedia({ colorScheme: scheme });
  await page.setViewportSize({ width: size.width, height: size.height });
  await page.goto(`/layout.html?as=player&p1=${head}`);
  await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
  await expect(page.locator('.player-level')).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  const details = page.getByRole('region', { name: 'Details' });
  const fold = details.getByRole('button', { name: 'Details' });
  await fold.scrollIntoViewIfNeeded();
  await fold.click();
  await details.getByRole('button', { name: row }).click();
  const dialog = page.getByRole('dialog', { name });
  await expect(dialog).toBeVisible();
  await expect(words(dialog)).not.toBeEmpty();
  return dialog;
}

const scrollToEnd = (dialog: Locator) => dialog.evaluate((card) => card.scrollTo({ top: card.scrollHeight }));

/** The ✕ and the name stand inside the card's top, in sight, and the ✕ is what a tap there meets (no words over it). */
async function headInSight(dialog: Locator, name: string) {
  const card = (await dialog.boundingBox())!;
  const close = dialog.getByRole('button', { name: 'Close' });
  const box = (await close.boundingBox())!;
  expect(box.width).toBeGreaterThanOrEqual(44);
  expect(box.height).toBeGreaterThanOrEqual(44);
  expect(box.y).toBeGreaterThanOrEqual(card.y);
  expect(box.y).toBeLessThan(card.y + 40);
  await close.click({ trial: true });
  await expect(dialog.getByRole('heading', { name })).toBeInViewport();
}

for (const size of SIZES) {
  for (const scheme of SCHEMES) {
    test(`the class on one page that scrolls, its head in sight (${size.name}, ${scheme})`, async ({ page }) => {
      const dialog = await openEntry(page, 'spread', size, scheme, /^Class: Lantern Warden/, 'Lantern Warden');
      expect(await dialog.evaluate((card) => card.scrollTop)).toBe(0);
      expect(await dialog.evaluate((card) => card.scrollHeight > card.clientHeight + 1)).toBe(true);
      // The ✕ is its only button: no arrows, no "Got it"; and no page count.
      await expect(dialog.getByRole('button')).toHaveCount(1);
      await expect(dialog.getByText(/\d of \d/)).toHaveCount(0);
      // The words start at the title's left edge and take the card's width, less its padding, with no strip at a side.
      const room = await dialog.evaluate((card) => {
        const style = getComputedStyle(card);
        const left = card.getBoundingClientRect().left + card.clientLeft + parseFloat(style.paddingLeft);
        return { left, right: left + card.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight) };
      });
      const box = (await words(dialog).boundingBox())!;
      const title = (await dialog.getByRole('heading', { name: 'Lantern Warden', exact: true }).boundingBox())!;
      expect(Math.abs(box.x - title.x)).toBeLessThanOrEqual(1);
      expect(Math.abs(box.x - room.left)).toBeLessThanOrEqual(1);
      expect(Math.abs(box.x + box.width - room.right)).toBeLessThanOrEqual(1);
      await headInSight(dialog, 'Lantern Warden');
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page, '[role="dialog"]')).toEqual([]);
      await page.screenshot({ path: `test-results/layout-screens/2118-class-top-${size.name}-${scheme}.png` });
      // Scrolled: at the tables, then at the end. The card keeps its height, its name and ✕ stay.
      const height = (await dialog.boundingBox())!.height;
      await dialog.evaluate((card) => {
        const table = card.querySelector('.book-table__box')!;
        card.scrollTop += table.getBoundingClientRect().top - card.getBoundingClientRect().top - 120;
      });
      await headInSight(dialog, 'Lantern Warden');
      expect(await layoutProblems(page)).toEqual([]);
      await page.screenshot({ path: `test-results/layout-screens/2118-class-tables-${size.name}-${scheme}.png` });
      await scrollToEnd(dialog);
      await headInSight(dialog, 'Lantern Warden');
      expect(Math.abs((await dialog.boundingBox())!.height - height)).toBeLessThanOrEqual(1);
      await expect(dialog.getByRole('heading', { name: 'After reaching level 8' })).toBeInViewport();
      await expect(dialog.getByText('From your setting’s rules: Fen sample, pp. 18 to 19.')).toBeInViewport({ ratio: 1 });
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page, '[role="dialog"]')).toEqual([]);
      await page.screenshot({ path: `test-results/layout-screens/2118-class-end-${size.name}-${scheme}.png` });
    });

    test(`72-B6b: the character's level's row is bold; a rolled table has none (${size.name}, ${scheme})`, async ({ page }) => {
      const dialog = await openEntry(page, 'spread', size, scheme, /^Class: Lantern Warden/, 'Lantern Warden');
      const markedIn = (table: RegExp) => dialog.getByRole('table', { name: table }).locator('tr.book-table__marked');
      const advancement = markedIn(/advancement/).locator('td').first();
      await expect(markedIn(/advancement/)).toHaveCount(1);
      await expect(advancement).toHaveText(/^3/);
      expect(await advancement.evaluate((td) => Number(getComputedStyle(td).fontWeight))).toBeGreaterThanOrEqual(600);
      await expect(markedIn(/saves/)).toHaveCount(1);
      await expect(markedIn(/saves/).locator('td').first()).toHaveText(/^1 to 4/);
      await expect(dialog.getByRole('table', { name: /Quelling/ })).toHaveCount(1);
      await expect(markedIn(/Quelling/)).toHaveCount(0);
    });

    test(`a link in the text opens its entry, and the words stay where they were (${size.name}, ${scheme})`, async ({ page }) => {
      const dialog = await openEntry(page, 'spread', size, scheme, /^Class: Lantern Warden/, 'Lantern Warden');
      const link = dialog.getByRole('link', { name: 'storm lantern' });
      await dialog.evaluate((card) => card.scrollTo({ top: 60 }));
      await link.click();
      const at = await dialog.evaluate((card) => card.scrollTop);
      expect(at).toBeGreaterThan(0);
      const entry = page.getByRole('dialog', { name: /Storm lantern/ });
      await expect(entry).toBeVisible();
      expect(await layoutProblems(page)).toEqual([]);
      // A rule has no ids yet (07 Links): its cross-reference is its label.
      await expect(dialog.getByRole('link', { name: 'Light and dark' })).toHaveCount(0);
      await page.keyboard.press('Escape');
      await expect(entry).toHaveCount(0);
      await expect(link).toBeFocused();
      expect(await dialog.evaluate((card) => card.scrollTop)).toBe(at);
    });

    test(`fx2-27: the kindred reads the same way (${size.name}, ${scheme})`, async ({ page }) => {
      const dialog = await openEntry(page, 'spread', size, scheme, /^Kindred: Bog folk/, 'Bog folk');
      await expect(dialog.getByRole('button')).toHaveCount(1);
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page, '[role="dialog"]')).toEqual([]);
      await page.screenshot({ path: `test-results/layout-screens/2118-kindred-top-${size.name}-${scheme}.png` });
      await scrollToEnd(dialog);
      await headInSight(dialog, 'Bog folk');
      await expect(dialog.getByText('From your setting’s rules: Fen sample, p. 7.')).toBeInViewport({ ratio: 1 });
    });

    test(`the messy data: a 45-letter class, a table to level 999 (${size.name}, ${scheme})`, async ({ page }) => {
      const dialog = await openEntry(page, 'spreadmessy', size, scheme, new RegExp(`^Class: ${LONG}`), LONG);
      expect(await layoutProblems(page)).toEqual([]);
      const cell = dialog.getByRole('cell', { name: '999,999,999' });
      await cell.scrollIntoViewIfNeeded();
      await expect(cell).toBeInViewport();
      await headInSight(dialog, LONG);
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page, '[role="dialog"]')).toEqual([]);
      await page.screenshot({ path: `test-results/layout-screens/2118-messy-999-${size.name}-${scheme}.png` });
    });
  }
}

// Purpose 5: with a keyboard, the words scroll at once, with no tap or Tab first.
test('the arrow keys scroll the words from the moment it opens', async ({ page }) => {
  const dialog = await openEntry(page, 'spread', SIZES[0], 'light', /^Class: Lantern Warden/, 'Lantern Warden');
  await expect(words(dialog)).toBeFocused();
  await expect(words(dialog)).toHaveCSS('outline-style', 'none');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  await expect.poll(() => dialog.evaluate((card) => card.scrollTop)).toBeGreaterThan(0);
});
