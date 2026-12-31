// The import's card, the two states with no frame (FX2-15; the #764 review, V3): built from the ruled words, so Francis
// approves them from these pictures at sitting C. In a real browser on the layout page's Rules library, at the tablet
// held sideways (1180 × 820), the PC (1440) and the phone (375), light and dark. Purposes, each a plain sentence:
//   1. failed: a save with no answer leaves the card at the top saying "The Sunken Mill may not be imported.", "Couldn't
//      save the setting rules.", "Check your connection. Look in your library before you try again." (Francis, 30 Dec
//      2026), Try again the one accent and the ✕; 44 px targets, nothing past the screen, no serious accessibility problem.
//   2. an Update running: "Updating The Sunken Mill…" with its step line and bar, at the top, with no accent and no ✕;
//      nothing past the screen, no serious accessibility problem.
// Saves `test-results/layout-screens/import-card-failed-*.png` and `import-card-updating-*.png`.
// The world: layout.html?as=gm, with &importFails=1 for 1 (the pack's save comes back as a dropped connection does).
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { makeZip } from '../../src/testing/makeZip.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

// Node's own bytes, as Playwright takes a picked file. (Declared here so the project needn't add Node's type definitions.)
declare const Buffer: { from(bytes: Uint8Array | string): never };

// A real picture the browser can read: one grey pixel.
const PIXEL = Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=='), (c) => c.charCodeAt(0));
const MAPS = ['wheel-room', 'grain-loft', 'sluice-gate', 'cellar', 'race'];

const zip = async (version: string) => ({
  name: 'the-sunken-mill.zip',
  mimeType: 'application/zip',
  buffer: Buffer.from(
    await makeZip({
      'the-sunken-mill.pack.json': JSON.stringify({
        format: 'tabletop-pack',
        formatVersion: 2,
        meta: { id: 'the-sunken-mill', name: 'The Sunken Mill', kind: 'adventure', version },
        locations: Array.from({ length: 14 }, (_, i) => ({ id: `place-${i}`, name: `Mill place ${i}` })),
        images: MAPS.map((id) => ({ id, file: `images/${id}.png`, type: 'map', title: `Map of ${id}`, alt: `A drawing of ${id}.`, locationIds: ['place-0'] })),
      }),
      ...Object.fromEntries(MAPS.map((id) => [`images/${id}.png`, PIXEL])),
    }),
  ),
});

/** Opens the Rules library on the layout page and saves the picked file through its preview. */
async function importIt(page: Page, query: string, file: Awaited<ReturnType<typeof zip>>) {
  await page.goto(`/layout.html?as=gm${query}`);
  await page.getByRole('button', { name: 'Account and device options' }).click();
  await page.getByRole('button', { name: 'Rules library' }).click();
  await expect(page.getByText('River Rules')).toBeVisible();
  await page.getByLabel('Import a file').setInputFiles(file);
  const save = page.getByRole('button', { name: 'Save to your library' });
  await save.scrollIntoViewIfNeeded();
  await save.click();
}

/** The card's top is in view at the top of the screen (10a). */
async function atTop(page: Page) {
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
  const card = (await page.locator('.import-card').boundingBox())!;
  expect(card.y).toBeGreaterThanOrEqual(0);
  expect(card.y).toBeLessThan(400);
}

for (const size of [
  { name: 'tablet', width: 1180, height: 820 },
  { name: 'pc', width: 1440, height: 900 },
  { name: 'phone', width: 375, height: 812 },
] as const) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`the import's card, failed and updating (${size.name}, ${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme });

      test('1. failed: says so, the reason, what to do, Try again the one accent', async ({ page }) => {
        await importIt(page, '&importFails=1', await zip('1'));
        const card = page.locator('.import-card');
        // The app sends it three times more first, after 1, 3 and 9 seconds (#2206).
        await expect(card.getByRole('heading', { name: 'The Sunken Mill may not be imported.' })).toBeVisible({ timeout: 20_000 });
        await expect(card.getByText('Check your connection. Look in your library before you try again.')).toBeVisible();
        await expect(card.locator('.import-card__line').first()).toHaveText("Couldn't save the setting rules.");
        await atTop(page);
        await expect(page.locator('.button-primary')).toHaveCount(1);
        await expect(card.getByRole('button', { name: 'Try again' })).toHaveClass(/button-primary/);
        await expect(card.getByRole('button', { name: 'Close' })).toBeVisible();
        for (const box of await card.locator('button').evaluateAll((els) => els.map((el) => el.getBoundingClientRect()).map((r) => Math.min(r.width, r.height)))) {
          expect(box).toBeGreaterThanOrEqual(44);
        }
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(size.width);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page, '.library')).toEqual([]);
        await page.screenshot({ path: `test-results/layout-screens/import-card-failed-${size.width}-${scheme}.png` });
      });

      test('2. an Update running: "Updating …", its step and bar, no accent', async ({ page }) => {
        // The browser's picture reader answers until the page sets `__holdPictures`, then waits: the Update's card is
        // read mid-run.
        await page.addInitScript(() => {
          const real = window.createImageBitmap.bind(window);
          let held = 0;
          window.createImageBitmap = ((...args: Parameters<typeof createImageBitmap>) => {
            if (!(window as unknown as { __holdPictures?: boolean }).__holdPictures) return real(...args);
            held += 1;
            return held > 2 ? new Promise(() => {}) : real(...args);
          }) as typeof createImageBitmap;
        });
        await importIt(page, '', await zip('1'));
        const card = page.locator('.import-card');
        await expect(card.getByRole('heading', { name: 'The Sunken Mill is in your library.' })).toBeVisible();
        await card.getByRole('button', { name: 'Close' }).click();
        await page.evaluate(() => ((window as unknown as { __holdPictures?: boolean }).__holdPictures = true));
        await page.getByLabel('Update The Sunken Mill from a file').setInputFiles(await zip('2'));
        const update = page.getByRole('button', { name: /^Update( in \d+ campaigns?)?$/ }).last();
        await update.scrollIntoViewIfNeeded();
        await update.click();
        await expect(card.getByRole('heading', { name: 'Updating The Sunken Mill…' })).toBeVisible();
        await expect(card.getByText('Saving its maps: 2 of 5.')).toBeVisible();
        await expect(card.getByRole('progressbar')).toBeVisible();
        await atTop(page);
        await expect(page.locator('.button-primary')).toHaveCount(0);
        await expect(card.getByRole('button', { name: 'Close' })).toHaveCount(0);
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(size.width);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page, '.library')).toEqual([]);
        await page.screenshot({ path: `test-results/layout-screens/import-card-updating-${size.width}-${scheme}.png` });
      });
    });
  }
}
