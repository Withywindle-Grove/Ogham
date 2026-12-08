// A pack file imported without its pictures (fxl-9; spec fixes-loop, FX5, seam 4; page 67, frames 67-9 and 67-12 E,
// approved 2026-12-05), in a real browser on the layout page: the files are picked as a GM picks them, so no scene of
// its own is needed. What it checks, in plain words, at the tablet held sideways (1180 × 820), the PC (1440) and the
// phone (375), light and dark:
//   * the Rules library, since FX2-15 (B3; 72-H2's added part): after a .pack.json that names four maps the warning row
//     and its quiet line stand at the import's card's top, "Import the .zip…" a 44 px target and the one accent; the
//     words wrap inside the card; nothing scrolls sideways; axe finds no serious problem;
//   * the pack's .zip picked there: the row goes and the built toast says so;
//   * a pack file picked there (fxl-11; 67-17): the error toast in its own words, the row kept; the toast covers
//     nothing of the card;
//   * after an Update (fxl-12, kept by B3): Undo at the top's start, a 44 px target, its middle level with the accent's
//     after it, 8 px apart at least; tapped, the card closes and the toast says so;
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

      // Purpose (67-9 left, kept by B3 at the import's card's top; 72-H2's added part): the card names the pictures left
      // behind, "Import the .zip…" its one accent; the pack's .zip picked there brings them, the row goes and the toast
      // says so.
      test("the import's card: the row, then the .zip", async ({ page }) => {
        await importInLibrary(page);
        const card = page.locator('.import-card');
        await expect(card.getByRole('heading', { name: 'The Sunken Mill is in your library.' })).toBeVisible();
        await expect(card.getByText('4 pictures did not come with this file.')).toBeVisible();
        await expect(card.getByText("A .pack.json holds the pack's words only. Its pictures are in the pack's .zip: import that file to bring them.")).toBeVisible();
        const zip = card.getByRole('button', { name: 'Import the .zip…' });
        const box = (await zip.boundingBox())!;
        expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
        // A plain accent at its own width, never the card's (67-9, 67-12 E; FX5 ⚑ 2); Browse it stepped down.
        const c = (await card.boundingBox())!;
        expect(box.width).toBeLessThan(c.width * 0.75);
        await expect(page.locator('.button-primary')).toHaveCount(1);
        await expect(card.getByRole('button', { name: 'Browse it' })).toHaveClass(/button-secondary/);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page, '.import-card')).toEqual([]);
        await page.screenshot({ path: `test-results/layout-screens/fx5-imported-panel-${size.width}-${scheme}.png` });
        const bundle = await makeZip({ 'the-sunken-mill.pack.json': mill('The Sunken Mill'), ...Object.fromEntries(MAPS.map((id) => [`images/${id}.png`, PIXEL])) });
        await card.getByLabel("Choose The Sunken Mill's .zip").setInputFiles({ name: 'the-sunken-mill.zip', mimeType: 'application/zip', buffer: Buffer.from(bundle) });
        await expect(page.getByText('The Sunken Mill imported, with 4 maps.')).toBeVisible();
        await expect(card.getByText('4 pictures did not come with this file.')).toHaveCount(0);
        await expect(page.getByRole('dialog')).toHaveCount(0);
      });

      // Purpose (fxl-11; 67-17): a pack file picked under "Import the .zip…" gets its own words in the error toast, and
      // the row stays on the card; the toast covers nothing of the card.
      test('a pack file picked for the .zip: its own words, the row kept', async ({ page }) => {
        await importInLibrary(page);
        const card = page.locator('.import-card');
        await card.getByLabel("Choose The Sunken Mill's .zip").setInputFiles(packFile());
        const toast = page.locator('.toast').filter({ hasText: "That's a pack file, not a .zip. Pick The Sunken Mill's .zip here." });
        await expect(toast).toBeVisible();
        await expect(card.getByText('4 pictures did not come with this file.')).toBeVisible();
        const [t, c] = [(await toast.boundingBox())!, (await card.boundingBox())!];
        expect(t.y >= c.y + c.height || t.y + t.height <= c.y).toBe(true);
        expect(await layoutProblems(page)).toEqual([]);
        await page.screenshot({ path: `test-results/layout-screens/fx5-pack-file-${size.width}-${scheme}.png` });
      });

      // Purpose (fxl-12, kept by B3 at the card's top; 72-H2's added part): after an Update whose maps stayed behind, the
      // card carries Undo at its top's start, a 44 px target level with the accent after it and apart from it; tapped,
      // the Update is undone, the card closes and the toast says so.
      test("after an Update: Undo on the card's top", async ({ page }) => {
        await importInLibrary(page);
        await page.locator('.import-card').getByRole('button', { name: 'Close' }).click();
        await page.getByLabel('Update The Sunken Mill from a file').setInputFiles({ ...packFile(), buffer: Buffer.from(mill('The Sunken Mill', '2')) });
        await page.getByRole('button', { name: /^Update( in \d+ campaigns?)?$/ }).click();
        const card = page.locator('.import-card');
        await expect(card.getByRole('heading', { name: 'The Sunken Mill was updated.' })).toBeVisible();
        const undo = card.getByRole('button', { name: 'Undo' });
        const zip = card.getByRole('button', { name: 'Import the .zip…' });
        const [u, z] = [(await undo.boundingBox())!, (await zip.boundingBox())!];
        expect(Math.min(u.width, u.height)).toBeGreaterThanOrEqual(44);
        expect(u.x + u.width + 8).toBeLessThanOrEqual(z.x);
        expect(Math.abs(u.y + u.height / 2 - (z.y + z.height / 2))).toBeLessThanOrEqual(1);
        const c = (await card.boundingBox())!;
        expect(u.x - c.x).toBeLessThanOrEqual(48);
        expect(c.x + c.width - (z.x + z.width)).toBeLessThanOrEqual(48);
        await expect(page.locator('.button-primary')).toHaveCount(1);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page, '.import-card')).toEqual([]);
        await page.screenshot({ path: `test-results/layout-screens/fx5-update-undo-${size.width}-${scheme}.png` });
        await undo.click();
        await expect(page.getByText("The Sunken Mill's update was undone.")).toBeVisible();
        await expect(page.locator('.import-card')).toHaveCount(0);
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
        await expect(page.locator('.import-card').getByText('4 pictures did not come with this file.')).toBeVisible();
        expect(await layoutProblems(page)).toEqual([]);
        await importInNewCampaign(page, LONG);
        await expect(page.getByText('4 pictures did not come with this file.')).toBeVisible();
        expect(await layoutProblems(page)).toEqual([]);
      });
    });
  }
}
