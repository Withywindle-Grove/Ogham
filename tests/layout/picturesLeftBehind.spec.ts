// A pack file imported without its pictures (fxl-9; spec fixes-loop, FX5, seam 4; page 67, frames 67-9 and 67-12 E,
// approved 2026-12-05), in a real browser on the layout page: the files are picked as a GM picks them, so no scene of
// its own is needed. What it checks, in plain words, at the tablet held sideways (1180 × 820), the PC (1440) and the
// phone (375), light and dark:
//   * the Rules library's Imported panel after a .pack.json that names four maps (67-9 left, 67-12 E): the ticked row
//     for the file, the warning row and its quiet line, "Import the .zip…" a 44 px target at the sheet's foot; the
//     words wrap inside the panel; nothing scrolls sideways; axe finds no serious problem;
//   * the pack's .zip picked there: the panel gives way to the built toast;
//   * a pack file picked there (fxl-11; 67-17, 67-19 A): the error toast in its own words, the panel open; on a phone
//     the toast stands above the panel's top edge and covers nothing of it;
//   * after an Update (fxl-12; 67-18 B and C, 67-19 B and C): Undo at the foot's start, a 44 px target, its middle level
//     with the accent's at the end, 8 px apart at least; tapped, the panel closes and the toast says so;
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

const mill = (name: string, version = '1') =>
  JSON.stringify({
    format: 'tabletop-pack',
    formatVersion: 2,
    meta: { id: 'the-sunken-mill', name, kind: 'adventure', version },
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

      // Purpose (fxl-11; 67-17, 67-19 A): a pack file picked under "Import the .zip…" gets its own words in the error
      // toast and the panel stays; on a phone the toast stands above the panel's top edge, so it covers nothing of it.
      test('a pack file picked for the .zip: its own words, the panel open', async ({ page }) => {
        await importInLibrary(page);
        const sheet = page.getByRole('dialog', { name: 'Imported: The Sunken Mill' });
        await sheet.getByLabel("Choose The Sunken Mill's .zip").setInputFiles(packFile());
        const toast = page.locator('.toast').filter({ hasText: "That's a pack file, not a .zip. Pick The Sunken Mill's .zip here." });
        await expect(toast).toBeVisible();
        await expect(sheet).toBeVisible();
        if (size.name === 'phone') {
          // Let the panel make the toast's room at its top, then measure: the toast ends above the panel.
          await expect.poll(async () => (await toast.boundingBox())!.y + (await toast.boundingBox())!.height <= (await page.locator('.dialog--side').boundingBox())!.y).toBe(true);
          const card = (await page.locator('.dialog--side').boundingBox())!;
          expect(card.y + card.height).toBeLessThanOrEqual(size.height + 1);
          await expect(sheet.getByRole('button', { name: 'Close' })).toBeInViewport();
        }
        expect(await layoutProblems(page)).toEqual([]);
        await page.screenshot({ path: `test-results/layout-screens/fx5-pack-file-${size.width}-${scheme}.png` });
      });

      // Purpose (fxl-12; 67-18 B and C, 67-19 B and C): after an Update whose maps stayed behind, the panel carries Undo
      // at its foot's start, a 44 px target level with the accent at the end and apart from it; tapped, the Update is
      // undone, the panel closes and the toast says so.
      test('after an Update: Undo on the panel', async ({ page }) => {
        await page.goto('/layout.html?as=gm');
        await page.getByRole('button', { name: 'Account and device options' }).click();
        await page.getByRole('button', { name: 'Rules library' }).click();
        await expect(page.getByText('River Rules')).toBeVisible();
        await page.getByLabel('Import a file').setInputFiles(packFile());
        await page.getByRole('button', { name: 'Save to your library' }).click();
        await page.getByRole('dialog', { name: 'Imported: The Sunken Mill' }).getByRole('button', { name: 'Close' }).click();
        await page.getByLabel('Update The Sunken Mill from a file').setInputFiles({ ...packFile(), buffer: Buffer.from(mill('The Sunken Mill', '2')) });
        await page.getByRole('button', { name: /^Update( in \d+ campaigns?)?$/ }).click();
        const sheet = page.getByRole('dialog', { name: 'Updated: The Sunken Mill' });
        const undo = sheet.getByRole('button', { name: 'Undo' });
        const zip = sheet.getByRole('button', { name: 'Import the .zip…' });
        await expect(undo).toBeVisible();
        const [u, z] = [(await undo.boundingBox())!, (await zip.boundingBox())!];
        expect(Math.min(u.width, u.height)).toBeGreaterThanOrEqual(44);
        expect(u.x + u.width + 8).toBeLessThanOrEqual(z.x);
        expect(Math.abs(u.y + u.height / 2 - (z.y + z.height / 2))).toBeLessThanOrEqual(1);
        const card = (await page.locator('.dialog--side').boundingBox())!;
        expect(u.x - card.x).toBeLessThanOrEqual(48);
        expect(card.x + card.width - (z.x + z.width)).toBeLessThanOrEqual(48);
        await expect(page.locator('.dialog .button-primary')).toHaveCount(1);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page, '.dialog')).toEqual([]);
        await page.screenshot({ path: `test-results/layout-screens/fx5-update-undo-${size.width}-${scheme}.png` });
        await undo.click();
        await expect(page.getByText("The Sunken Mill's update was undone.")).toBeVisible();
        await expect(page.getByRole('dialog')).toHaveCount(0);
        await expect(page.locator('.toast').getByRole('button', { name: 'Undo' })).toHaveCount(0);
        expect(await layoutProblems(page)).toEqual([]);
        await page.screenshot({ path: `test-results/layout-screens/fx5-undone-${size.width}-${scheme}.png` });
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
