// A rule that cites a table shows it (#2530; the drawing `whole-*`, approved by Francis 2026-12-29), and a line break in
// a pack's words is a new line (#570), on the app's own screens (layout.html). In plain words:
//   1. An ability's page: the whole table stands under the words that cite it, no line under its last row, and the page
//      itself never scrolls sideways.
//   2. A pinned ability's pop-up: the row of the character's level is bold and no other, no line under the last row, a
//      line break kept.
//   3. An ability in plain words, and an option's notes and its choice's, keep their line breaks.
// Each at 1180 and 375 px, light and dark. Saves `test-results/layout-screens/2530-<state>-<width>-<scheme>.png`.
import { expect, type Locator, type Page } from '@playwright/test';
import { ADVANCEMENT, ARMOUR_OF_LIGHT, FLARE, OATH, OATH_LINES } from '../../src/testing/layoutP1Ability.ts';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems, waitForSettled } from './checks.ts';
import { openTab } from './playerTabs.ts';

const SIZES = [
  { width: 1180, height: 820 },
  { width: 375, height: 812 },
];

async function openCharacter(page: Page) {
  await page.goto('/layout.html?as=player&new=player&p1=citedtables');
  await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
}

async function openAbility(page: Page, name: string): Promise<Locator> {
  await openCharacter(page);
  await page.getByRole('button', { name: 'Character', exact: true }).click();
  await page.getByRole('button', { name: 'Abilities', exact: true }).click();
  const book = page.getByRole('dialog', { name: 'Abilities', exact: true });
  await book.getByRole('button', { name, exact: true }).click();
  await expect(book.getByRole('article').getByRole('heading', { name, exact: true })).toBeVisible();
  await settled(page);
  return book;
}

async function settled(page: Page) {
  await page.evaluate(() => document.fonts.ready);
  await waitForSettled(page, 'the pop-up');
}

/** The top of the first line that holds these words, from the words' own rects. */
const topOf = (within: Locator, words: string) =>
  within.evaluate((el, text) => {
    const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    for (let node = walk.nextNode(); node; node = walk.nextNode()) {
      const at = (node.textContent ?? '').indexOf(text);
      if (at < 0) continue;
      const range = document.createRange();
      range.setStart(node, at);
      range.setEnd(node, at + 1);
      return Math.round(range.getBoundingClientRect().top);
    }
    throw new Error(`no words "${text}"`);
  }, words);

/** The second words start a line of their own, under the first's. The first words must be short enough that the second's
 *  first word would fit beside them at 375 px, or a line that wraps by itself passes too. */
async function breaksBefore(within: Locator, first: string, second: string) {
  const down = (await topOf(within, second)) - (await topOf(within, first));
  expect(down, `"${second}" starts a new line`).toBeGreaterThan(12);
  expect(down).toBeLessThan(120);
}

const lastLine = (table: Locator) => table.locator('tbody tr').last().locator('td').first().evaluate((td) => getComputedStyle(td).borderBottomWidth);
/** The rows, counted from 1, whose every cell is bold. */
const boldRows = (table: Locator) =>
  table.locator('tbody tr').evaluateAll((rows) => rows.flatMap((row, i) => ([...row.children].every((td) => Number(getComputedStyle(td).fontWeight) >= 600) ? [i + 1] : [])));
const sideways =(box: Locator) => box.evaluate((el) => el.scrollWidth - el.clientWidth);

for (const size of SIZES) {
  for (const colorScheme of ['light', 'dark'] as const) {
    const at = `${size.width}-${colorScheme}`;
    const save = (page: Page, state: string) => page.screenshot({ path: `test-results/layout-screens/2530-${state}-${at}.png`, animations: 'disabled' });

    test.describe(`cited tables and line breaks (${size.width} px, ${colorScheme})`, () => {
      test.use({ viewport: size, colorScheme, reducedMotion: 'reduce' });

      // Purpose 1.
      test('an ability’s page holds the whole table', async ({ page }) => {
        const book = await openAbility(page, ARMOUR_OF_LIGHT);
        const table = book.getByRole('table', { name: ADVANCEMENT });
        await expect(table.locator('tbody tr')).toHaveCount(15);
        expect(await lastLine(table)).toBe('0px');
        expect(await sideways(book.locator('.open-book__page'))).toBeLessThanOrEqual(1);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page, '[role="dialog"]')).toEqual([]);
        await save(page, 'page');
        await table.locator('tbody tr').last().scrollIntoViewIfNeeded();
        await save(page, 'page-foot');
      });

      // Purpose 1, the row of the character's own level (3). Expected to fail until the sheet gives `EntryPage` its
      // `level` (CharacterSheet.tsx, which #2600's branch holds): the join that adds the line takes `.fail` away.
      test.fail('an ability’s page has the character’s level in bold', async ({ page }) => {
        const table = (await openAbility(page, ARMOUR_OF_LIGHT)).getByRole('table', { name: ADVANCEMENT });
        await expect(table.locator('tbody tr')).toHaveCount(15);
        expect(await boldRows(table)).toEqual([3]);
      });

      // Purpose 2.
      test('a pinned ability’s pop-up has the character’s level in bold', async ({ page }) => {
        await openCharacter(page);
        await page.getByRole('region', { name: 'Pinned' }).locator('.hand-row__open').filter({ hasText: FLARE }).click();
        const popup = page.getByRole('dialog', { name: FLARE });
        await settled(page);
        const table = popup.getByRole('table', { name: 'Reach of the flare' });
        await expect(table.locator('tbody tr')).toHaveCount(3);
        expect(await boldRows(table)).toEqual([2]);
        expect(await lastLine(table)).toBe('0px');
        await breaksBefore(popup, 'The lantern flares.', 'All who see it');
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page, '[role="dialog"]')).toEqual([]);
        await save(page, 'pinned');
      });

      // Purpose 3 (#570).
      test('a line break in an ability’s plain words is a new line', async ({ page }) => {
        const book = await openAbility(page, OATH);
        await breaksBefore(book.getByRole('article'), ...OATH_LINES);
        await save(page, 'line-break');
      });

      // Purpose 3 (#570).
      test('a line break in an option’s notes is a new line', async ({ page }) => {
        await page.goto('/layout.html?as=gm&leftOpen=attached');
        await page.getByRole('button', { name: /The Drowned Marches/ }).first().click();
        // The campaign's page is loaded on its first opening, which takes more than 5 s on a cold server.
        await expect(page.getByRole('status', { name: 'Opening' }).or(page.locator('main').getByText('Opening', { exact: true }))).toHaveCount(0, { timeout: 30_000 });
        await openTab(page, 'Rules');
        await page.getByRole('button', { name: /^Optional rules: Open River/ }).click();
        await page.getByRole('button', { name: 'About Who boards first' }).click();
        const about = page.getByRole('dialog', { name: 'Who boards first' });
        await settled(page);
        await breaksBefore(about, 'Who steps aboard', 'The ferryman has');
        await breaksBefore(about, 'Each draws a reed.', 'The longest boards');
        expect(await layoutProblems(page)).toEqual([]);
        await save(page, 'option-notes');
      });
    });
  }
}
