// The pictures of a .zip that did not go in (ticket #2015; page 103, frames 103-1A, 103-2 and 103-P1, approved
// 2026-12-23), in a real browser on the layout page. Invented pack only. What it checks, in plain words:
//   * the Rules library's sheet lists each picture with its reason; its foot holds "Add from a file" and the accent "Try
//     again", 56 px high, one width, 8 px apart, at the sheet's end; nothing scrolls sideways, axe finds no fault;
//   * after an Update the foot carries Undo too, and on a phone the three are a list, inside the sheet (#2321);
//   * while they are sent, the lost rows say so;
//   * New campaign: the row under the pack, and "See them" opens the same sheet, whose last picture takes the row away;
//   * in light and dark, on a phone and a tablet. Saves `test-results/layout-screens/pictures-not-in-*.png`.
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { makeZip } from '../../src/testing/makeZip.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

// Node's own bytes, as Playwright takes a picked file. (Declared here so the project needn't add Node's type definitions.)
declare const Buffer: { from(bytes: Uint8Array): never };

// A real picture the browser can read: one grey pixel.
const PIXEL = Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=='), (c) => c.charCodeAt(0));

const PLACES = [
  ['reed-landing', 'The Reed Landing'],
  ['heron-tower', 'The Heron Tower'],
  ['salt-cellar', 'The Salt Cellar'],
  ['shingle-beach', 'The Shingle Beach'],
  ['sunken-stair', 'The Sunken Stair'],
] as const;
const LONG = 'The Shingle Beach below the Old Customs House and the Smugglers’ Steps';

async function heronIsle(version = '1', beach = 'The Shingle Beach') {
  const pack = JSON.stringify({
    format: 'tabletop-pack',
    formatVersion: 4,
    meta: { id: 'heron-isle', name: 'Heron Isle', kind: 'adventure', version },
    locations: PLACES.map(([id, name]) => ({ id, name })),
    statBlocks: [{ id: 'marsh-heron', name: 'Marsh heron', imageId: 'art-heron' }],
    images: [
      ...PLACES.map(([id, title]) => ({ id: `map-${id}`, file: `images/map-${id}.png`, type: 'map', title: id === 'shingle-beach' ? beach : title, alt: title, locationIds: [id] })),
      { id: 'art-heron', file: 'images/heron.png', type: 'art', visibility: 'revealable', alt: 'A tall grey bird.' },
    ],
  });
  const held = Object.fromEntries([...PLACES.slice(0, 4).map(([id]) => `map-${id}`), 'heron'].map((name) => [`images/${name}.png`, PIXEL]));
  return { name: 'heron-isle.zip', mimeType: 'application/zip', buffer: Buffer.from(await makeZip({ 'heron-isle.pack.json': pack, ...held })) };
}

const LOST = 'map-shingle-beach,art-heron';

async function openLibrary(page: Page) {
  await page.goto(`/layout.html?as=gm&lost=${LOST}`);
  await page.getByRole('button', { name: 'Account and device options' }).click();
  await page.getByText('Rules library', { exact: true }).click();
  await expect(page.getByText('River Rules')).toBeVisible();
}

/** Every picture gets through from now on; or, held, none is answered. */
const setLost = (page: Page, ids: string) => page.evaluate((now) => ((window as unknown as { harnessLost: string }).harnessLost = now), ids);

/** The foot's two buttons: a finger's height, one width, 8 px apart, at the sheet's end and inside it;
 * one under the other where the foot is a list. */
async function footHolds(sheet: Locator, list = false) {
  const [add, again, card] = await Promise.all([sheet.getByRole('button', { name: 'Add from a file' }).boundingBox(), sheet.getByRole('button', { name: 'Try again' }).boundingBox(), sheet.boundingBox()]);
  expect(add!.height).toBeGreaterThanOrEqual(56);
  expect(again!.height).toBeCloseTo(add!.height, 0);
  expect(again!.width).toBeCloseTo(add!.width, 0);
  if (list) expect(again!.y - (add!.y + add!.height)).toBeCloseTo(8, 0);
  else {
    expect(again!.y).toBeCloseTo(add!.y, 0);
    expect(again!.x - (add!.x + add!.width)).toBeCloseTo(8, 0);
  }
  const end = card!.x + card!.width - (again!.x + again!.width);
  expect(end).toBeGreaterThan(0);
  expect(end).toBeLessThanOrEqual(32);
  expect(add!.x).toBeGreaterThan(card!.x);
}

for (const size of [
  { name: 'phone', width: 375, height: 812 },
  { name: 'tablet', width: 1180, height: 820 },
] as const) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`the pictures that did not go in (${size.name}, ${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme });
      const picture = (name: string) => `test-results/layout-screens/pictures-not-in-${name}-${size.width}-${scheme}.png`;

      // Purpose (103-1A, 103-P1): each picture out has its row and its reason, the foot is as drawn, and Try again
      // leaves only the one the .zip lacks, with "Add it" the accent.
      test('the sheet lists each with its reason; Try again brings the lost ones', async ({ page }) => {
        await openLibrary(page);
        await page.getByLabel('Import a file').setInputFiles(await heronIsle());
        await page.getByRole('button', { name: 'Save to your library' }).click();
        const sheet = page.getByRole('dialog', { name: 'Imported: Heron Isle' });
        await expect(sheet.locator('.list-row')).toHaveText([/heron-isle\.zip/, '3 maps: The Reed Landing, The Heron Tower, The Salt Cellar.', "The Shingle Beach: mapCouldn't be saved.", 'The Sunken Stair: mapNot in the .zip: images/map-sunken-stair.png', "Marsh heron: pictureCouldn't be saved."]);
        await footHolds(sheet);
        await page.screenshot({ path: picture('sheet') });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page, '.dialog')).toEqual([]);
        await setLost(page, '');
        await sheet.getByRole('button', { name: 'Try again' }).click();
        await expect(sheet.getByRole('button', { name: 'Add it' })).toBeVisible();
        await expect(sheet.locator('.list-row')).toHaveCount(3);
        await page.screenshot({ path: picture('then') });
        expect(await layoutProblems(page)).toEqual([]);
      });

      // Purpose: while the lost ones are on their way their rows say so, and a second tap says one moment.
      test('while they are sent, their rows say so', async ({ page }) => {
        await openLibrary(page);
        await page.getByLabel('Import a file').setInputFiles(await heronIsle());
        await page.getByRole('button', { name: 'Save to your library' }).click();
        const sheet = page.getByRole('dialog', { name: 'Imported: Heron Isle' });
        await expect(sheet.getByText("Couldn't be saved.")).toHaveCount(2);
        await setLost(page, 'hold');
        await sheet.getByRole('button', { name: 'Try again' }).click();
        await expect(sheet.getByText('Saving it now.')).toHaveCount(2);
        await page.screenshot({ path: picture('sending') });
        expect(await accessibilityProblems(page, '.dialog')).toEqual([]);
        await sheet.getByRole('button', { name: 'Try again' }).click();
        await expect(page.getByText('One moment: the last change is still being saved.')).toBeVisible();
        await expect(sheet.getByText('Saving it now.')).toHaveCount(2);
      });

      // Purpose (fxl-12, ⚑ C-3): after an Update the foot carries Undo as well, with a long map name in the list: the three
      // buttons stand inside the sheet at every width, thirds of a row, or a list where they don't fit (prt-6, #2321).
      test('after an Update: Undo and the two buttons inside the sheet', async ({ page }) => {
        await openLibrary(page);
        await setLost(page, '');
        await page.getByLabel('Import a file').setInputFiles(await heronIsle());
        await page.getByRole('button', { name: 'Save to your library' }).click();
        await page.getByRole('dialog', { name: 'Imported: Heron Isle' }).getByRole('button', { name: 'Close' }).click();
        await page.locator('.import-card').getByRole('button', { name: 'Close' }).click();
        await setLost(page, LOST);
        await page.getByLabel('Update Heron Isle from a file').setInputFiles(await heronIsle('2', LONG));
        await page.locator('.library__preview .button-primary').click();
        const sheet = page.getByRole('dialog', { name: 'Updated: Heron Isle' });
        await expect(sheet.getByText(`${LONG}: map`)).toBeVisible();
        await footHolds(sheet, size.width < 700);
        const [undo, card] = await Promise.all([sheet.getByRole('button', { name: 'Undo' }).boundingBox(), sheet.boundingBox()]);
        expect(undo!.height).toBeGreaterThanOrEqual(44);
        expect(undo!.x).toBeGreaterThan(card!.x);
        await page.screenshot({ path: picture('update') });
        expect(await layoutProblems(page)).toEqual([]);
      });

      // Purpose (103-2): on New campaign the row counts them under the pack with a small "See them"; the sheet it opens
      // is the library's own; with every picture in but the absent one the row counts one, and that one added there takes
      // the sheet and the row away, with a toast that says so.
      test('New campaign: the row, See them opens the sheet, and the last picture takes both away', async ({ page }) => {
        await page.goto(`/layout.html?as=gm&library=1&lost=${LOST}`);
        await page.getByRole('button', { name: '+ Start a new campaign (as GM)' }).click();
        await page.getByLabel('Campaign name').fill('The Mill Road');
        await page.getByRole('button', { name: 'Next: setting rules' }).click();
        await page.getByLabel('Import a file').setInputFiles(await heronIsle());
        await page.getByRole('button', { name: 'Save to your library' }).click();
        const row = page.locator('.new-campaign__left-behind');
        await expect(row.getByText('3 pictures did not go in.')).toBeVisible();
        const see = row.getByRole('button', { name: /^See them/ });
        await see.scrollIntoViewIfNeeded();
        expect((await see.boundingBox())!.height).toBeGreaterThanOrEqual(44);
        await page.screenshot({ path: picture('campaign') });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page, '.new-campaign__left-behind')).toEqual([]);
        await see.click();
        const sheet = page.getByRole('dialog', { name: 'Imported: Heron Isle' });
        await footHolds(sheet);
        await page.screenshot({ path: picture('campaign-sheet') });
        expect(await layoutProblems(page)).toEqual([]);
        await setLost(page, '');
        await sheet.getByRole('button', { name: 'Try again' }).click();
        await expect(sheet.getByRole('button', { name: 'Add it' })).toBeVisible();
        await sheet.getByRole('button', { name: 'Close' }).click();
        await expect(row.getByText('1 picture did not go in.')).toBeVisible();
        await row.getByRole('button', { name: /^See it/ }).click();
        await sheet.getByLabel('Choose the missing picture: images/map-sunken-stair.png').setInputFiles({ name: 'stair.png', mimeType: 'image/png', buffer: Buffer.from(PIXEL) });
        await expect(page.getByText('Heron Isle imported, with 5 maps.')).toBeVisible();
        await expect(sheet).toHaveCount(0);
        await expect(row).toHaveCount(0);
        await page.screenshot({ path: picture('campaign-done') });
        expect(await layoutProblems(page)).toEqual([]);
      });
    });
  }
}
