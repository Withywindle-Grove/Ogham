// The import's card (fx2-11, fx2-25; spec fixes-loop-2, FX2-15, seam 5; page 72, frames 72-H1, H2, H3 and P7, approved
// 2026-12-07), in a real browser on the layout page's Rules library: the files are picked as a GM picks them. What it
// checks, in plain words, at the tablet held sideways (1180 × 820), the PC (1440) and the phone (375), light and dark:
//   * running (72-H1): the card at the top of the screen, the step line and its bar; Import a file is not the accent; a
//     second tap on it gets the toast; the picture save is held mid-run (the browser's picture reader waits) to read it;
//   * done (72-H2, P7): the card at the top, what came in, Close and Browse it (the one accent), 44 px targets; the new
//     pack's row marked, "New, version 1";
//   * the fold opened (72-H3): each of the importer's notes, inside the card;
//   * messy data: a 45-letter pack name and 999 places stay inside; nothing scrolls sideways; axe finds no serious
//     problem. Saves `test-results/layout-screens/72-H*.png` and `72-P7*.png`.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { makeZip } from '../../src/testing/makeZip.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

// Node's own bytes, as Playwright takes a picked file. (Declared here so the project needn't add Node's type definitions.)
declare const Buffer: { from(bytes: Uint8Array | string): never };

// A real picture the browser can read: one grey pixel.
const PIXEL = Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=='), (c) => c.charCodeAt(0));
const MAPS = ['wheel-room', 'grain-loft', 'sluice-gate', 'cellar', 'race'];
// 45 letters, spaces aside.
const LONG = 'The Sunken Mill of the Drowned Wheelwrights Brethren';

const mill = (o: { name?: string; places?: number; extra?: object } = {}) =>
  JSON.stringify({
    format: 'tabletop-pack',
    formatVersion: 2,
    meta: { id: 'the-sunken-mill', name: o.name ?? 'The Sunken Mill', kind: 'adventure', version: '1' },
    locations: Array.from({ length: o.places ?? 14 }, (_, i) => ({ id: `place-${i}`, name: `Mill place ${i}` })),
    images: MAPS.map((id) => ({ id, file: `images/${id}.png`, type: 'map', title: `Map of ${id}`, alt: `A drawing of ${id}.`, locationIds: ['place-0'] })),
    ...o.extra,
  });
const zip = async (o: Parameters<typeof mill>[0] = {}) => ({
  name: 'the-sunken-mill.zip',
  mimeType: 'application/zip',
  buffer: Buffer.from(await makeZip({ 'the-sunken-mill.pack.json': mill(o), ...Object.fromEntries(MAPS.map((id) => [`images/${id}.png`, PIXEL])) })),
});

/** Opens the Rules library on the layout page, scrolled down, picks the file and saves the preview. */
async function importIt(page: Page, file: Awaited<ReturnType<typeof zip>>) {
  await page.goto('/layout.html?as=gm');
  await page.getByRole('button', { name: 'Account and device options' }).click();
  await page.getByRole('button', { name: 'Rules library' }).click();
  await expect(page.getByText('River Rules')).toBeVisible();
  await page.getByLabel('Import a file').setInputFiles(file);
  const save = page.getByRole('button', { name: 'Save to your library' });
  await save.scrollIntoViewIfNeeded();
  await save.click();
}

/** The card's top is in view at the top of the screen (10a): nothing to scroll to see it. */
async function atTop(page: Page) {
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
  const card = (await page.locator('.import-card').boundingBox())!;
  expect(card.y).toBeGreaterThanOrEqual(0);
  expect(card.y).toBeLessThan(400);
}

/** Every button and file label inside the card is a 44 px target. */
async function targets(page: Page) {
  const sizes = await page.locator('.import-card button, .import-card summary').evaluateAll((els) =>
    els.map((el) => {
      const r = el.getBoundingClientRect();
      return { name: el.textContent?.trim(), w: Math.round(r.width), h: Math.round(r.height) };
    }),
  );
  for (const size of sizes) expect(Math.min(size.w, size.h), size.name).toBeGreaterThanOrEqual(44);
}

for (const size of [
  { name: 'tablet', width: 1180, height: 820 },
  { name: 'pc', width: 1440, height: 900 },
  { name: 'phone', width: 375, height: 812 },
] as const) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`the import's card (${size.name}, ${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme });

      // Purpose (72-H1, B11, 10a; #1341): while the maps save, the card stands at the screen's top with the step line
      // and its bar; Import a file is not the accent; a second import is refused in the pop-up from Import a file.
      test('running: the step, the bar, one import at a time (said from Import a file)', async ({ page }) => {
        // The browser's picture reader answers the first three pictures, then waits: the card is read mid-run.
        await page.addInitScript(() => {
          const real = window.createImageBitmap.bind(window);
          let calls = 0;
          window.createImageBitmap = ((...args: Parameters<typeof createImageBitmap>) => {
            calls += 1;
            return calls > 3 ? new Promise(() => {}) : real(...args);
          }) as typeof createImageBitmap;
        });
        await importIt(page, await zip());
        const card = page.locator('.import-card');
        await expect(card.getByText('Saving its maps: 3 of 5.')).toBeVisible();
        await expect(card.getByRole('heading', { name: 'Importing The Sunken Mill…' })).toBeVisible();
        await atTop(page);
        const bar = (await card.getByRole('progressbar').boundingBox())!;
        const fill = (await card.locator('.import-card__fill').boundingBox())!;
        expect(Math.abs(fill.width / bar.width - 0.6)).toBeLessThan(0.02);
        await expect(page.locator('.button-primary')).toHaveCount(0);
        await page.getByText('Import a file', { exact: true }).click();
        await expect(page.locator('.button-tip').filter({ hasText: 'One import at a time: The Sunken Mill is still saving its maps.' })).toBeVisible();
        await expect(page.locator('.toast')).toHaveCount(0);
        expect(await layoutProblems(page)).toEqual([]);
        await page.screenshot({ path: `test-results/layout-screens/72-H1-importing-${size.width}-${scheme}.png` });
      });

      // Purpose (72-H2, P7, B30): done, the card at the top says what came in, the fold closed, Close and Browse it the
      // one accent, 44 px targets; the new pack's row is marked and reads "New, version 1".
      test('done: what came in, the new row marked', async ({ page }) => {
        await importIt(page, await zip({ extra: { gizmos: [], machinery: [], levers: [] } }));
        const card = page.locator('.import-card');
        await expect(card.getByRole('heading', { name: 'The Sunken Mill is in your library.' })).toBeVisible();
        await atTop(page);
        await expect(card.getByText('An adventure: 14 places and 5 maps.')).toBeVisible();
        await expect(card.getByText("3 things the pack didn't say clearly")).toBeVisible();
        await expect(card.locator('details')).not.toHaveAttribute('open');
        await expect(page.locator('.button-primary')).toHaveCount(1);
        await expect(card.getByRole('button', { name: 'Browse it' })).toHaveClass(/button-primary/);
        const row = page.locator('.pack-row--new');
        await expect(row).toHaveCount(1);
        await expect(row.getByText('New, version 1')).toBeVisible();
        await targets(page);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page, '.library')).toEqual([]);
        const shot = size.name === 'phone' ? '72-P7-imported' : '72-H2-imported';
        await page.screenshot({ path: `test-results/layout-screens/${shot}-${size.width}-${scheme}.png` });

        // Purpose (72-H3): the fold opened, each of the importer's notes inside the card.
        await card.getByText("3 things the pack didn't say clearly").click();
        await expect(card.locator('details li')).toHaveCount(3);
        await expect(card.locator('details li').first()).toBeVisible();
        expect(await layoutProblems(page)).toEqual([]);
        await page.screenshot({ path: `test-results/layout-screens/72-H3-notes-open-${size.width}-${scheme}.png` });
      });

      // Purpose (messy data): a 45-letter pack name and 999 places stay inside the card and the row; nothing scrolls
      // sideways.
      test('a 45-letter name and 999 places stay inside', async ({ page }) => {
        await importIt(page, await zip({ name: LONG, places: 999 }));
        const card = page.locator('.import-card');
        await expect(card.getByRole('heading', { name: `${LONG} is in your library.` })).toBeVisible();
        await expect(card.getByText('An adventure: 999 places and 5 maps.')).toBeVisible();
        expect(await card.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
        await targets(page);
        expect(await layoutProblems(page)).toEqual([]);
        await page.screenshot({ path: `test-results/layout-screens/72-H2-messy-${size.width}-${scheme}.png` });
      });
    });
  }
}
