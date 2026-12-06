// A pack file imported without its pictures (fxl-9; spec fixes-loop, FX5, seam 4; page 67, frames 67-9 and 67-12 E,
// approved 2026-12-05), in a real browser on the layout page: the files are picked as a GM picks them, so no scene of
// its own is needed. What it checks, in plain words, at the tablet held sideways (1180 × 820), the PC (1440) and the
// phone (375), light and dark:
//   * the Rules library's Imported panel after a .pack.json that names four maps (67-9 left, 67-12 E): the ticked row
//     for the file, the warning row and its quiet line, "Import the .zip…" a 44 px target at the sheet's foot; the
//     words wrap inside the panel; nothing scrolls sideways; axe finds no serious problem;
//   * the pack's .zip picked there: the panel gives way to the built toast;
//   * New campaign (67-9 right, the row and its button): the row under the pack, "Import the .zip…" a 44 px target;
//     Next keeps the accent; nothing scrolls sideways.
// A long pack name keeps everything inside at 375. Saves `test-results/layout-screens/fx5-*.png`.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { makeZip } from '../../src/testing/makeZip.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

// Node's own bytes, as Playwright takes a picked file. (Declared here so the project needn't add Node's type definitions.)
declare const Buffer: { from(bytes: Uint8Array | string): never };

// A real picture the browser can read: one grey pixel.
const PIXEL = Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=='), (c) => c.charCodeAt(0));

const MAPS = ['wheel-room', 'grain-loft', 'sluice-gate', 'cellar'];
const LONG = 'The Sunken Mill and the Drowned Wheel Rooms of the Lantern Coast, the whole of the Millrace cycle';

const mill = (name: string) =>
  JSON.stringify({
    format: 'tabletop-pack',
    formatVersion: 2,
    meta: { id: 'the-sunken-mill', name, kind: 'adventure' },
    locations: [{ id: 'sluice', name: 'The Sluice' }],
    images: MAPS.map((id) => ({ id, file: `images/${id}.png`, type: 'map', title: `Map of ${id}`, alt: `A drawing of ${id}.`, locationIds: ['sluice'] })),
  });
const packFile = (name = 'The Sunken Mill') => ({ name: 'the-sunken-mill.pack.json', mimeType: 'application/json', buffer: Buffer.from(mill(name)) });

/** Opens the Rules library and imports the pack's .pack.json there. */
async function importInLibrary(page: Page, name?: string) {
  await page.goto('/layout.html?as=gm');
  await page.getByRole('button', { name: 'Account and device options' }).click();
  await page.getByRole('button', { name: 'Rules library' }).click();
  await expect(page.getByText('River Rules')).toBeVisible();
  await page.getByLabel('Import a file').setInputFiles(packFile(name));
  await page.getByRole('button', { name: 'Save to your library' }).click();
}

/** Opens New campaign's Setting rules step and imports the pack's .pack.json there. */
async function importInNewCampaign(page: Page, name?: string) {
  await page.goto('/layout.html?as=gm&library=1');
  await page.getByRole('button', { name: '+ Start a new campaign (as GM)' }).click();
  await page.getByLabel('Campaign name').fill('The Mill Road');
  await page.getByRole('button', { name: 'Next: setting rules' }).click();
  await page.getByLabel('Import a file…').setInputFiles(packFile(name));
  await page.getByRole('button', { name: 'Save to your library' }).click();
}

for (const size of [
  { name: 'tablet', width: 1180, height: 820 },
  { name: 'pc', width: 1440, height: 900 },
  { name: 'phone', width: 375, height: 812 },
] as const) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`a pack file without its pictures (${size.name}, ${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme });

      // Purpose (67-9 left, 67-12 E): the Imported panel names the pictures left behind, its one accent at the foot;
      // the pack's .zip picked there brings them, and the panel gives way to the toast.
      test('the Imported panel: the row, then the .zip', async ({ page }) => {
        await importInLibrary(page);
        const sheet = page.getByRole('dialog', { name: 'Imported: The Sunken Mill' });
        await expect(sheet.getByText('the-sunken-mill.pack.json')).toBeVisible();
        await expect(sheet.getByText('4 pictures did not come with this file.')).toBeVisible();
        await expect(sheet.getByText("A .pack.json holds the pack's words only. Its pictures are in the pack's .zip: import that file to bring them.")).toBeVisible();
        const zip = sheet.getByRole('button', { name: 'Import the .zip…' });
        const box = await zip.boundingBox();
        expect(Math.min(box!.width, box!.height)).toBeGreaterThanOrEqual(44);
        // The warning row's words start where the ticked row's do (the icon column).
        const lefts = await sheet.locator('.list-row__text').evaluateAll((rows) => rows.map((row) => Math.round(row.getBoundingClientRect().left)));
        expect(new Set(lefts).size).toBe(1);
        // At the sheet's foot, as "Add it…" (IM1b, audit 4).
        const card = await page.locator('.dialog--side').boundingBox();
        expect(card!.y + card!.height - (box!.y + box!.height)).toBeLessThanOrEqual(32);
        if (size.name === 'phone') expect(Math.round(card!.width)).toBeLessThanOrEqual(size.width);
        // A plain accent at its own width, at the foot's end, on a phone too (67-9, 67-12 E; FX5 ⚑ 2): never the sheet's width.
        expect(box!.width).toBeLessThan(card!.width * 0.75);
        expect(card!.x + card!.width - (box!.x + box!.width)).toBeLessThanOrEqual(48);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page, '.dialog')).toEqual([]);
        await page.screenshot({ path: `test-results/layout-screens/fx5-imported-panel-${size.width}-${scheme}.png` });
        const bundle = await makeZip({ 'the-sunken-mill.pack.json': mill('The Sunken Mill'), ...Object.fromEntries(MAPS.map((id) => [`images/${id}.png`, PIXEL])) });
        await sheet.getByLabel("Choose The Sunken Mill's .zip").setInputFiles({ name: 'the-sunken-mill.zip', mimeType: 'application/zip', buffer: Buffer.from(bundle) });
        await expect(page.getByText('The Sunken Mill imported, with 4 maps.')).toBeVisible();
        await expect(page.getByRole('dialog')).toHaveCount(0);
      });

      // Purpose (67-9 right): on New campaign the row stands under the pack, "Import the .zip…" small and plain and a
      // 44 px target; Next keeps the accent; nothing scrolls sideways.
      test('New campaign: the row under the pack', async ({ page }) => {
        await importInNewCampaign(page);
        const row = page.getByRole('checkbox', { name: 'Pick The Sunken Mill' }).locator('xpath=ancestor::li[1]');
        await expect(row.getByText('4 pictures did not come with this file.')).toBeVisible();
        const zip = row.getByText('Import the .zip…');
        const box = await zip.boundingBox();
        expect(Math.min(box!.width, box!.height)).toBeGreaterThanOrEqual(44);
        await expect(page.locator('.button-primary')).toHaveCount(1);
        await expect(page.locator('.button-primary')).toHaveText(/^Next/);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
        await row.scrollIntoViewIfNeeded();
        await page.screenshot({ path: `test-results/layout-screens/fx5-new-campaign-${size.width}-${scheme}.png` });
      });

      // Purpose (messy data): a long pack name wraps inside the panel and the row; nothing scrolls sideways.
      test('a long pack name stays inside', async ({ page }) => {
        await importInLibrary(page, LONG);
        await expect(page.getByRole('dialog', { name: `Imported: ${LONG}` }).getByText('4 pictures did not come with this file.')).toBeVisible();
        expect(await layoutProblems(page)).toEqual([]);
        await importInNewCampaign(page, LONG);
        await expect(page.getByText('4 pictures did not come with this file.')).toBeVisible();
        expect(await layoutProblems(page)).toEqual([]);
      });
    });
  }
}
