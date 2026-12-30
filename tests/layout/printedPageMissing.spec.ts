// A .zip that lacks a page of the setting's printed sheet (spec print-sheets, PRS5, #1979; page 101, frames 101-11 and
// 101-P8, approved 2026-12-23), in a real browser on the layout page: the files are picked as a GM picks them. Invented
// pack only. What it checks, in plain words, at the tablet held sideways (1180 × 820), the PC (1440) and the phone
// (375), light and dark:
//   * the Rules library: the import's card says how many pages the .zip lacks and what to do, "Import the .zip" a 44 px
//     target and the one accent; the words wrap inside the card, a long pack name too; nothing scrolls sideways; axe
//     finds no serious problem; the .zip with the pages in it takes the row away, with the built toast;
//   * a page lost on the way is a row of the sheet, with Try again, beside the card's row for the one the .zip lacks;
//   * New campaign: the same words under the pack, and Next keeps the accent.
// Saves `test-results/layout-screens/printed-page-*.png`.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { makeZip } from '../../src/testing/makeZip.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

// Node's own bytes, as Playwright takes a picked file. (Declared here so the project needn't add Node's type definitions.)
declare const Buffer: { from(bytes: Uint8Array): never };

// A real picture the browser can read: one grey pixel.
const PIXEL = Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=='), (c) => c.charCodeAt(0));
const LONG = 'Reedmarsh and the Drowned Causeways of the Lantern Coast, the whole of the Heron Road cycle';
const ONE_MISSING = '1 page of the printed sheet is not in this .zip.';

/** The invented setting, with a printed sheet of two pages, as a .zip that holds these of them. */
async function reedmarsh(pages: readonly ('front' | 'back')[], name = 'Reedmarsh') {
  const pack = JSON.stringify({
    format: 'tabletop-pack',
    formatVersion: 2,
    meta: { id: 'reedmarsh', name, kind: 'setting', version: '1' },
    races: [
      { id: 'reed-folk', name: 'Reed folk' },
      { id: 'heron-kin', name: 'Heron kin' },
    ],
    items: [{ id: 'eel-spear', name: 'Eel spear' }],
    images: ['front', 'back'].map((page) => ({ id: `sheet-${page}`, file: `sheet/${page}.png`, type: 'sheet' })),
    fieldTemplates: [
      {
        id: 'reed-sheet',
        name: 'Reedmarsh sheet',
        appliesTo: 'pc',
        fields: [{ key: 'outlook', label: 'Outlook', type: 'text' }],
        printed: { pages: [{ imageId: 'sheet-front' }, { imageId: 'sheet-back' }], boxes: [{ page: 1, box: [1000, 1000, 2000, 200], show: 'name' }] },
      },
    ],
  });
  const zip = await makeZip({ 'reedmarsh.pack.json': pack, ...Object.fromEntries(pages.map((page) => [`sheet/${page}.png`, PIXEL])) });
  return { name: 'reedmarsh.zip', mimeType: 'application/zip', buffer: Buffer.from(zip) };
}
type Picked = Awaited<ReturnType<typeof reedmarsh>>;

/** Opens the Rules library and imports the file there. */
async function importInLibrary(page: Page, file: Picked, query = '') {
  await page.goto(`/layout.html?as=gm${query}`);
  await page.getByRole('button', { name: 'Account and device options' }).click();
  await page.getByText('Rules library', { exact: true }).click();
  await expect(page.getByText('River Rules')).toBeVisible();
  await page.getByLabel('Import a file').setInputFiles(file);
  await page.getByRole('button', { name: 'Save to your library' }).click();
}

for (const size of [
  { name: 'tablet', width: 1180, height: 820 },
  { name: 'pc', width: 1440, height: 900 },
  { name: 'phone', width: 375, height: 812 },
] as const) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`a .zip that lacks a page of the printed sheet (${size.name}, ${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme });
      const picture = (page: Page, name: string) => page.screenshot({ path: `test-results/layout-screens/printed-page-${name}-${size.width}-${scheme}.png` });

      // Purpose (101-11, 101-P8): the card says that a page is not in the .zip and what to do, with "Import the .zip" its
      // one accent; the .zip with the page in it, picked there, takes the row away and the toast says that all is in.
      test("the import's card says so, until a .zip brings the page", async ({ page }) => {
        await importInLibrary(page, await reedmarsh(['front']));
        const card = page.locator('.import-card');
        await expect(card.getByRole('heading', { name: 'Reedmarsh is in your library.' })).toBeVisible();
        await expect(card.getByText(ONE_MISSING)).toBeVisible();
        await expect(card.getByText('Characters can be printed when it is there. Add the page to the .zip, then import it again.')).toBeVisible();
        const box = (await card.getByRole('button', { name: 'Import the .zip' }).boundingBox())!;
        expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
        await expect(page.locator('.button-primary')).toHaveCount(1);
        await expect(card.getByRole('button', { name: 'Browse it' })).toHaveClass(/button-secondary/);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page, '.import-card')).toEqual([]);
        await picture(page, 'card');
        await card.getByLabel("Choose Reedmarsh's .zip").setInputFiles(await reedmarsh(['front', 'back']));
        await expect(page.getByText('Reedmarsh imported.')).toBeVisible();
        await expect(card.getByText(ONE_MISSING)).toHaveCount(0);
      });

      // Purpose (messy data): two pages missing, under a long pack name, stay inside the card.
      test('two pages and a long pack name stay inside', async ({ page }) => {
        await importInLibrary(page, await reedmarsh([], LONG));
        await expect(page.locator('.import-card').getByText('2 pages of the printed sheet are not in this .zip.')).toBeVisible();
        expect(await layoutProblems(page)).toEqual([]);
        await picture(page, 'two-long');
      });

      // Purpose (103-1A): a page lost on the way is named in the sheet over the card, with Try again its accent, and not
      // counted with the page that the .zip lacks; sent again it leaves the sheet, and the card's row stays.
      test('a page lost on the way is in the sheet, with Try again', async ({ page }) => {
        await importInLibrary(page, await reedmarsh(['back']), '&lost=sheet!sheet-back');
        const sheet = page.getByRole('dialog', { name: 'Imported: Reedmarsh' });
        await expect(sheet.getByText('Page 2 of the printed sheet')).toBeVisible();
        await expect(sheet.getByText("Couldn't be saved.")).toBeVisible();
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page, '[role="dialog"]')).toEqual([]);
        await picture(page, 'lost');
        await page.evaluate(() => ((window as unknown as { harnessLost: string }).harnessLost = ''));
        await sheet.getByRole('button', { name: 'Try again' }).click();
        await expect(sheet).toHaveCount(0);
        await expect(page.locator('.import-card').getByText(ONE_MISSING)).toBeVisible();
      });

      // Purpose: on New campaign the same words stand under the pack, "Import the .zip" a 44 px target, and Next keeps
      // the accent.
      test('New campaign: the row under the pack', async ({ page }) => {
        await page.goto('/layout.html?as=gm&library=1');
        await page.getByRole('button', { name: '+ Start a new campaign (as GM)' }).click();
        await page.getByLabel('Campaign name').fill('The Reed Road');
        await page.getByRole('button', { name: 'Next: setting rules' }).click();
        await page.getByLabel('Import a file').setInputFiles(await reedmarsh(['front']));
        await page.getByRole('button', { name: 'Save to your library' }).click();
        const row = page.getByRole('checkbox', { name: 'Pick Reedmarsh' }).locator('xpath=ancestor::li[1]');
        await expect(row.getByText(ONE_MISSING)).toBeVisible();
        const box = (await row.getByText('Import the .zip', { exact: true }).boundingBox())!;
        expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
        await expect(page.locator('.button-primary')).toHaveCount(1);
        await expect(page.locator('.button-primary')).toHaveText(/^Next/);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
        await row.scrollIntoViewIfNeeded();
        await picture(page, 'new-campaign');
      });
    });
  }
}
