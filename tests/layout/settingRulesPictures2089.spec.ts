// What a pack's .zip did not bring, on a campaign's Setting rules (#2089; the sheet of page 103, frames 103-1A and 103-P1,
// with the Update's Undo of 67-18 B), and the screen of an old tab (#1705), in a real browser on the layout page. Invented
// packs only. Purposes, in plain words:
//   1. After an Import the Rules library's own sheet opens over Setting rules, with each picture's reason; after an Update
//      it has Undo at its foot; nothing scrolls sideways and axe finds no fault.
//   2. The pop-up for missing pages of the printed sheet keeps its words inside a phone.
//   3. A screen whose code is gone (a tab older than the app) says so, and Reload is there at once, a finger high.
//   Each at 1180 and 375 px, light and dark. Saves `test-results/layout-screens/2089-*.png` and `1705-*.png`.
import { expect, type Page } from '@playwright/test';
import lowMarsh from '../../scripts/fixtures/printed-sheet.fixture.json' with { type: 'json' };
import { test } from '../fails.ts';
import { makeZip } from '../../src/testing/makeZip.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';
import { openTab } from './playerTabs.ts';
import { SOURCE_PAGES } from './sourcePages.ts';

test.use({ baseURL: SOURCE_PAGES });

// Node's own bytes, as Playwright takes a picked file. (Declared here so the project needn't add Node's type definitions.)
declare const Buffer: { from(bytes: Uint8Array): never };

// A real picture the browser can read: one grey pixel.
const PIXEL = Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=='), (c) => c.charCodeAt(0));

const zip = async (name: string, files: Record<string, string | Uint8Array>) => ({ name, mimeType: 'application/zip', buffer: Buffer.from(await makeZip(files)) });

/** An adventure with two maps and one item; its .zip lacks the second map. */
const heronIsle = (version: string) =>
  zip('heron-isle.zip', {
    'heron-isle.pack.json': JSON.stringify({
      format: 'tabletop-pack',
      formatVersion: 4,
      meta: { id: 'heron-isle', name: 'Heron Isle', kind: 'adventure', version },
      items: [{ id: 'reed-rope', name: 'Reed rope', slots: 1 }],
      locations: [{ id: 'reed-landing', name: 'The Reed Landing' }, { id: 'sunken-stair', name: 'The Sunken Stair' }],
      images: [
        { id: 'map-reed-landing', file: 'images/map-reed-landing.png', type: 'map', title: 'The Reed Landing', alt: 'The Reed Landing', locationIds: ['reed-landing'] },
        { id: 'map-sunken-stair', file: 'images/map-sunken-stair.png', type: 'map', title: 'The Sunken Stair', alt: 'The Sunken Stair', locationIds: ['sunken-stair'] },
      ],
    }),
    'images/map-reed-landing.png': PIXEL,
  });

async function openRules(page: Page) {
  await page.goto('/layout.html?as=gm');
  await page.getByRole('button', { name: /The Drowned Marches/ }).click();
  await openTab(page, 'Rules');
  await expect(page.locator('.setting-rules').getByRole('heading', { name: 'Setting rules', exact: true })).toBeVisible();
  await expect(page.locator('.setting-rules').getByText('Opening…')).toHaveCount(0);
}

for (const size of [
  { width: 375, height: 812 },
  { width: 1180, height: 820 },
]) {
  for (const colorScheme of ['light', 'dark'] as const) {
    test.describe(`what did not arrive (${size.width} px, ${colorScheme})`, () => {
      test.use({ viewport: size, colorScheme });
      const picture = (name: string) => `test-results/layout-screens/${name}-${size.width}-${colorScheme}.png`;

      // Purpose 1.
      test('the sheet after an Import, and after an Update with Undo', async ({ page }) => {
        await openRules(page);
        await page.getByLabel('Import a file').setInputFiles(await heronIsle('1'));
        await page.getByRole('button', { name: 'Save to your library' }).click();
        const imported = page.getByRole('dialog', { name: 'Imported: Heron Isle' });
        await expect(imported.getByText('Not in the .zip: images/map-sunken-stair.png')).toBeVisible();
        await expect(imported.getByRole('button', { name: 'Undo' })).toHaveCount(0);
        await page.screenshot({ path: picture('2089-import') });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page, '.dialog')).toEqual([]);
        await imported.getByRole('button', { name: 'Close' }).click();

        await page.getByLabel('Update Heron Isle from a new file').setInputFiles(await heronIsle('2'));
        await page.getByRole('button', { name: /^Update( in \d+ campaigns?)?$/ }).click();
        const updated = page.getByRole('dialog', { name: 'Updated: Heron Isle' });
        const undo = await updated.getByRole('button', { name: 'Undo' }).boundingBox();
        expect(undo!.height).toBeGreaterThanOrEqual(44);
        // The page under the sheet reads the new version again: the picture waits for it.
        await expect(page.locator('.setting-rules').getByText(/^Version 2\b/)).toBeVisible();
        await page.screenshot({ path: picture('2089-update') });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page, '.dialog')).toEqual([]);
      });

      // Purpose 2.
      test('the pop-up for the printed sheet pages that are not in the .zip', async ({ page }) => {
        await openRules(page);
        await page.getByLabel('Import a file').setInputFiles(await zip('low-marsh.zip', { 'low-marsh.pack.json': JSON.stringify(lowMarsh) }));
        await page.getByRole('button', { name: 'Save to your library' }).click();
        await page.getByRole('button', { name: 'Add to this campaign' }).click();
        const said = page.getByRole('dialog', { name: '2 pages of the printed sheet are not in this .zip.' });
        await expect(said.getByText('Characters can be printed when they are there.')).toBeVisible();
        // The toast of the pack's add is up at the same time: never over the pop-up's words.
        const [toast, card] = await Promise.all([page.getByText('Low Marsh (test pack) was added to your library and this campaign.').boundingBox(), said.boundingBox()]);
        expect(toast!.y + toast!.height <= card!.y || toast!.y >= card!.y + card!.height).toBe(true);
        await page.screenshot({ path: picture('2089-pages') });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page, '.dialog')).toEqual([]);
      });

      // Purpose 2, for a GM who leaves on the pack's optional rules, before the pop-up can open: the toast says it.
      test('the toast for a GM who leaves first', async ({ page }) => {
        await openRules(page);
        await page.getByLabel('Import a file').setInputFiles(await zip('low-marsh.zip', { 'low-marsh.pack.json': JSON.stringify(lowMarsh) }));
        await page.getByRole('button', { name: 'Save to your library' }).click();
        await expect(page.getByRole('button', { name: 'Add to this campaign' })).toBeVisible();
        await openTab(page, 'Players');
        await expect(page.getByText('2 pages of the printed sheet are not in this .zip. Update Low Marsh (test pack) from its .zip in the Rules library.')).toBeVisible();
        await page.screenshot({ path: picture('2089-left') });
        expect(await layoutProblems(page)).toEqual([]);
      });

      // Purpose 3.
      test('an old tab says the app was updated, with Reload at once', async ({ page }) => {
        await page.route(/\/src\/app\/NewCampaign\.tsx/, (route) => route.abort());
        await page.goto('/layout.html?as=gm');
        await page.getByRole('button', { name: '+ Start a new campaign' }).click();
        await expect(page.getByText('The app has probably been updated since you opened it. Reload to get the new version.')).toBeVisible();
        const reload = await page.getByRole('button', { name: 'Reload' }).boundingBox();
        expect(reload!.height).toBeGreaterThanOrEqual(44);
        await expect(page.getByRole('button', { name: 'Try again' })).toHaveCount(0);
        await page.screenshot({ path: picture('1705-reload') });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });
    });
  }
}
