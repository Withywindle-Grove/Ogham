// The line between rows (docs/design/look.md, Line between rows; std-10): thin and solid, and none under the last row.
// In a real browser, at 1180 and 375 px, in light and dark. What it checks, in plain words:
//   1. The shared dotted list (#2783): each of the full sheet's abilities has a line under it, but the last has none.
//   2. "To finish" in a player's Notices (#2864): its one row, so its last, has no line.
//   3. The sheet of an import (#2783): a line between its two rows, none between the last and the foot's buttons.
//   4. A figure's breakdown (#515): a line between its rows, none under the last; the to-hit table has its cells' lines.
//   5. A typed save's pop-up (#515; 99-P35): a line between "Typed in Edit" and the setting's figure, none under it.
// Saves `test-results/layout-screens/last-row-*.png`.
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { makeZip } from '../../src/testing/makeZip.ts';
import { accessibilityProblems, layoutProblems, waitForSettled } from './checks.ts';
import { openFullSheetFromMenu } from './fullSheetMenu.ts';

// Node's own bytes, as Playwright takes a picked file. (Declared here so the project needn't add Node's type definitions.)
declare const Buffer: { from(bytes: Uint8Array): never };

const SIZES = [
  { width: 1180, height: 820 },
  { width: 375, height: 812 },
] as const;

/** The line under each of these, as drawn: "1px solid", or "none". */
const linesUnder = (rows: Locator) =>
  rows.evaluateAll((all) =>
    all.map((row) => {
      const s = getComputedStyle(row);
      return parseFloat(s.borderBottomWidth) === 0 || s.borderBottomStyle === 'none' ? 'none' : `${s.borderBottomWidth} ${s.borderBottomStyle}`;
    }),
  );

/** A line under every row but the last. */
const between = (count: number) => [...Array.from({ length: count - 1 }, () => '1px solid'), 'none'];

async function openStorm(page: Page, query: string) {
  await page.goto(`/layout.html?as=player&${query}`);
  await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
  // The first page a run opens also waits for the server to build the screen.
  await expect(page.locator('.top-row .notices-button')).toBeVisible({ timeout: 15_000 });
  await page.evaluate(() => document.fonts.ready);
}

async function clean(page: Page) {
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page)).toEqual([]);
}

for (const size of SIZES) {
  for (const scheme of ['light', 'dark'] as const) {
    const at = `${size.width}-${scheme}`;
    const shot = (page: Page, name: string) => page.screenshot({ path: `test-results/layout-screens/last-row-${name}-${at}.png` });

    test.describe(`no line under the last row (${size.width} px, ${scheme})`, () => {
      test.use({ viewport: size, colorScheme: scheme });

      // Purpose: in a dotted list of several rows, every row but the last has a line under it.
      test('1. the full sheet’s abilities', async ({ page }) => {
        await page.goto('/layout.html?as=player&full=1');
        await page.getByRole('button', { name: /The Fen Ledger/ }).click();
        await openFullSheetFromMenu(page);
        const rows = page.getByRole('region', { name: 'Abilities' }).locator('.row-list--dotted > .list-row');
        await expect(rows).toHaveCount(4);
        expect(await linesUnder(rows)).toEqual(between(4));
        await rows.last().evaluate((el) => el.scrollIntoView({ block: 'center' }));
        await shot(page, 'abilities');
      });

      // Purpose: a single row is the last row, so "To finish" with one step has no line at all.
      test('2. "To finish" in Notices', async ({ page }) => {
        await openStorm(page, 'p1=finish');
        await page.locator('.top-row .notices-button').click();
        const sheet = page.getByRole('dialog', { name: 'Notices' });
        await sheet.getByRole('button', { name: 'Next' }).click();
        await waitForSettled(page, 'Notices');
        const rows = sheet.getByRole('region', { name: 'To finish' }).locator('.list-row');
        await expect(rows).toHaveCount(1);
        expect(await linesUnder(rows)).toEqual(['none']);
        await shot(page, 'to-finish');
        await clean(page);
      });

      // Purpose: the import's sheet ends in its foot, with no line between its last row and the buttons.
      test('3. the sheet of an import', async ({ page }) => {
        await page.goto('/layout.html?as=gm&lost=map-reed-landing');
        await page.getByRole('button', { name: 'Account and device options' }).click();
        await page.getByText('Rules library', { exact: true }).click();
        await expect(page.getByText('River Rules')).toBeVisible();
        const pack = JSON.stringify({
          format: 'tabletop-pack',
          formatVersion: 4,
          meta: { id: 'heron-isle', name: 'Heron Isle', kind: 'adventure', version: '1' },
          locations: [{ id: 'reed-landing', name: 'The Reed Landing' }],
          images: [{ id: 'map-reed-landing', file: 'images/map.png', type: 'map', title: 'The Reed Landing', alt: 'The Reed Landing', locationIds: ['reed-landing'] }],
        });
        await page.getByLabel('Import a file').setInputFiles({ name: 'heron-isle.zip', mimeType: 'application/zip', buffer: Buffer.from(await makeZip({ 'heron-isle.pack.json': pack })) });
        await page.getByRole('button', { name: 'Save to your library' }).click();
        const sheet = page.getByRole('dialog', { name: 'Imported: Heron Isle' });
        const rows = sheet.locator('.row-list--dotted > .list-row');
        await expect(rows).toHaveCount(2);
        await waitForSettled(page, 'Imported: Heron Isle');
        expect(await linesUnder(rows)).toEqual(between(2));
        await shot(page, 'import');
        await clean(page);
      });

      // Purpose: the breakdown's rows and the to-hit table draw the lines that a broken value left out.
      test('4. a breakdown and its to-hit table, in the gallery', async ({ page }) => {
        await page.goto(`/gallery.html?theme=${scheme}`);
        const table = page.locator('.breakdown__table').first();
        await expect(table).toBeVisible();
        const part = page.locator('.gallery__col').filter({ has: page.locator('.breakdown__table') }).first();
        expect(await linesUnder(part.locator('.breakdown__row'))).toEqual(between(3));
        const cells = await table.locator('th, td').evaluateAll((all) => all.map((cell) => `${getComputedStyle(cell).borderTopWidth} ${getComputedStyle(cell).borderTopStyle}`));
        expect(new Set(cells)).toEqual(new Set(['1px solid']));
        await part.screenshot({ path: `test-results/layout-screens/last-row-breakdown-${at}.png` });
      });

      // Purpose: a figure typed over the setting's keeps the line between the two and none under the second.
      test('5. a typed save', async ({ page }) => {
        await openStorm(page, 'new=player&p1=1&away=1&parts=1');
        const mire = page.getByRole('button', { name: /^Mire \d+, setting/ });
        await mire.evaluate((el) => el.scrollIntoView({ block: 'center' }));
        await mire.click();
        await waitForSettled(page, 'Mire');
        expect(await linesUnder(page.getByRole('dialog', { name: 'Mire' }).locator('.breakdown__row'))).toEqual(between(2));
        await shot(page, 'typed-save');
        await clean(page);
      });
    });
  }
}
