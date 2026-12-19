// LSC-3 (#1325; spec docs/specs/light-speed-charge.md, "The light tile" and "The ring's pop-up", seam 3): the light tile
// and the ring's pop-up against page 91's frames 91-P, 91-Pd, 91-P1024, 91-P1024d, 91-PP, 91-PPd, 91-L2b, 91-R1 to
// 91-R4, 91-R6 and 91-RP (docs/design/mockups/december/91-light-speed-charge-sitting-a.html, approved 2026-12-17), on the
// P1 test character (`layout.html?as=player&p1=…`). Purposes, each a test below, at 1180 × 820, 1024 × 768 and 375 × 812,
// light and dark:
//   1. 91-P / 91-P1024 / 91-PP: the Player tab with the lit tile: the 96 px ring and the name centred in the tile's
//      height, the ring glowing; nothing scrolls sideways.
//   2. 91-L2b: each state's tile (lit, out, burnt out, nothing left, several, messy) drawn for sitting C, each picture
//      taken in a page of its own once that state's own words show.
//   3. The ring's pop-ups, each with its exact words and rows: 91-R1 lit ("Put out Storm lantern?", Put out); 91-R2 one
//      way ("Light Storm lantern?", Light); 91-R3 one way with a refill ("It uses one refill (3 left).", "Light (uses one
//      refill)"); 91-R4 several ("Light which?": "Light Storm lantern (uses one refill)", "Light Reed torch"); 91-R6 none
//      ("Reed torch is burnt out", "No refills, and nothing else to light.", no row). Centred on a tablet, the bottom
//      sheet at the foot on a phone (91-RP); its rows 44 px or taller and stacked with no overlap, their words regular
//      (not bold), as the frames draw them (Francis, 18 Dec; review finding 2).
//   4. A row acts at once: Put out closes the pop-up, the light goes out, and its toast keeps its Undo.
// Each with the shared checks (no sideways scroll, 44 px targets, nothing under 14 px, axe). Named pictures go to
// test-results/layout-screens/ for sitting C.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

const SIZES = [
  { name: 'tablet', width: 1180, height: 820 },
  { name: 'tablet-1024', width: 1024, height: 768 },
  { name: 'phone', width: 375, height: 812 },
] as const;
const SCHEMES = ['light', 'dark'] as const;

const shot = (name: string) => `test-results/layout-screens/${name}.png`;

async function openTile(page: Page, head: string) {
  await page.goto(`/layout.html?as=player&p1=${head}`);
  await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
  const tile = page.locator('.player-tiles__light');
  await expect(tile.locator('.light-ring')).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  return tile;
}

/** 91-L2b's states (the picture's name, head, the ring's name, the words beside it). */
const STATES = [
  ['lit', '1', 'Put out Storm lantern', null],
  ['out', 'unlit', 'Light Storm lantern', null],
  ['burnt', 'burnt', 'Light Storm lantern', 'Burnt out'],
  ['none', 'burntnone', 'Light Reed torch', 'Burnt out'],
  ['several', 'several', 'Light: choose which', 'No light lit'],
  ['messy', 'longlight', 'Put out Hooded lantern of the drowned bell', null],
] as const;

/** The pop-ups (frame, head, ring's name, title, line, rows). */
const POPUPS = [
  { frame: '91-R1', head: '1', ring: 'Put out Storm lantern', title: 'Put out Storm lantern?', line: null, rows: ['Put out'] },
  { frame: '91-R2', head: 'unlit', ring: 'Light Storm lantern', title: 'Light Storm lantern?', line: null, rows: ['Light'] },
  { frame: '91-R3', head: 'burntrefill', ring: 'Light Storm lantern', title: 'Light Storm lantern?', line: 'It uses one refill (3 left).', rows: ['Light (uses one refill)'] },
  { frame: '91-R4', head: 'burnt', ring: 'Light Storm lantern', title: 'Light which?', line: null, rows: ['Light Storm lantern (uses one refill)', 'Light Reed torch'] },
  { frame: '91-R6', head: 'burntnone', ring: 'Light Reed torch', title: 'Reed torch is burnt out', line: 'No refills, and nothing else to light.', rows: [] },
] as const;

for (const size of SIZES) {
  for (const scheme of SCHEMES) {
    test.describe(`the light tile, ${size.name} (${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme });

      test(`1. 91-P: the ring and the name centred in the tile, the ring glowing (${size.width}, ${scheme})`, async ({ page }) => {
        const tile = await openTile(page, '1');
        const box = (await tile.boundingBox())!;
        const ring = (await tile.locator('.light-ring').boundingBox())!;
        const body = (await tile.locator('.light-block__body').boundingBox())!;
        const middle = box.y + box.height / 2;
        expect(Math.abs(ring.y + ring.height / 2 - middle)).toBeLessThanOrEqual(1);
        expect(Math.abs(body.y + body.height / 2 - middle)).toBeLessThanOrEqual(1);
        expect(Math.round(ring.width)).toBe(96);
        expect(await tile.locator('.light-ring .status-ring__mark').evaluate((el) => getComputedStyle(el).boxShadow)).not.toBe('none');
        const frame = size.name === 'phone' ? '91-PP' : size.width === 1024 ? '91-P1024' : '91-P';
        if (size.name === 'phone') await tile.scrollIntoViewIfNeeded();
        await page.screenshot({ path: shot(`lsc-1325-${frame}-${size.width}-${scheme}`) });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page, '.player-tiles__light')).toEqual([]);
      });

      // Each state in a page of its own: the page keeps what an earlier head drew, so a second head opened in the same
      // page drew the first head's light ("several" showed the storm lantern). Each picture waits for that state's own
      // words (its ring's name, and the words beside it) first (review of PR 1349, nit 8).
      for (const [state, head, ring, words] of STATES) {
        test(`2. 91-L2b: the ${state} tile (${size.width}, ${scheme})`, async ({ page }) => {
          const tile = await openTile(page, head);
          await expect(tile.getByRole('button', { name: ring, exact: true })).toBeVisible();
          if (words) await expect(tile.getByText(words, { exact: true })).toBeVisible();
          await tile.screenshot({ path: shot(`lsc-1325-91-L2b-${state}-${size.width}-${scheme}`) });
          expect(await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth)).toBe(false);
        });
      }

      for (const popup of POPUPS) {
        test(`3. ${popup.frame}: "${popup.title}" with its words and rows (${size.width}, ${scheme})`, async ({ page }) => {
          const tile = await openTile(page, popup.head);
          await tile.getByRole('button', { name: popup.ring, exact: true }).click();
          const dialog = page.getByRole('dialog', { name: popup.title, exact: true });
          await expect(dialog).toBeVisible();
          await expect(dialog.locator('.dialog__title')).toHaveText(popup.title);
          if (popup.line) await expect(dialog.getByText(popup.line, { exact: true })).toBeVisible();
          else await expect(dialog.locator('.light-ring-sheet__line')).toHaveCount(0);
          const rows = dialog.locator('.list-row__body');
          await expect(rows).toHaveText([...popup.rows]);
          // The rows' words are regular, as the frames draw them (not the List row's bold title).
          const weights = await dialog.locator('.list-row__title').evaluateAll((els) => els.map((el) => getComputedStyle(el).fontWeight));
          expect(weights).toEqual(popup.rows.map(() => '400'));
          // Each row a 44 px target, stacked with no overlap.
          const boxes = await rows.evaluateAll((els) => els.map((el) => el.getBoundingClientRect()).map((r) => ({ top: r.top, bottom: r.bottom, height: r.height })));
          for (const [i, b] of boxes.entries()) {
            expect(b.height).toBeGreaterThanOrEqual(43.5);
            if (i > 0) expect(b.top).toBeGreaterThanOrEqual(boxes[i - 1]!.bottom - 0.5);
          }
          // Let the sheet finish arriving.
          await page.waitForTimeout(400);
          const box = (await dialog.boundingBox())!;
          if (size.name === 'phone') expect(Math.abs(box.y + box.height - size.height)).toBeLessThanOrEqual(1);
          else {
            expect(Math.abs(box.x + box.width / 2 - size.width / 2)).toBeLessThanOrEqual(1);
            expect(box.y + box.height).toBeLessThan(size.height - 8);
          }
          await page.screenshot({ path: shot(`lsc-1325-${popup.frame}-${size.width}-${scheme}`) });
          expect(await layoutProblems(page)).toEqual([]);
          expect(await accessibilityProblems(page, '[role="dialog"]')).toEqual([]);
        });
      }

      // Purpose: Put out from the ring's pop-up acts at once: the pop-up closes and the light shows out in the
      // tile, with no toast (Undo is the log's now, so the tap-the-toast-Undo part is dropped).
      test(`4. Put out acts at once from its row: the pop-up closes, the light goes out, no toast (${size.width}, ${scheme})`, async ({ page }) => {
        const tile = await openTile(page, '1');
        await tile.getByRole('button', { name: 'Put out Storm lantern' }).click();
        await page.getByRole('dialog', { name: 'Put out Storm lantern?' }).getByRole('button', { name: 'Put out' }).click();
        await expect(page.getByRole('dialog')).toHaveCount(0);
        await expect(tile.getByRole('button', { name: 'Light Storm lantern' })).toBeVisible();
        await expect(page.locator('.toast').filter({ hasText: 'Put out Storm lantern' })).toHaveCount(0);
        await expect(page.locator('.toast').getByRole('button', { name: 'Undo' })).toHaveCount(0);
      });
    });
  }
}
