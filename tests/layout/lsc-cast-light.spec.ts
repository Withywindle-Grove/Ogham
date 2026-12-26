// LSC-4 (#1326; spec docs/specs/light-speed-charge.md, "The ring's pop-up", seam 3): the ring's Cast row against page
// 91's frame 91-R4 and 91-RP's R4 (docs/design/mockups/december/91-light-speed-charge-sitting-a.html, approved
// 2026-12-17). The world is layout.html's ?magic=1&glimmers=lightended: Wren's glimmer Spark of the Fen makes light,
// is ready at will, and its light has ended; her rushlights are still in the pack. On the new Player tab (page 99;
// `?new=player`), at 1180 × 820 and 375 × 812, light and dark. Purposes, each a plain sentence:
//   1. The ring opens "Light which?" with the rushlight's row, "4 left" under it, then "Cast Spark of the Fen" last, "At
//      will" under it (97-P9's rows, a title and a line), each row 44 px or taller and stacked with no overlap; centred on a tablet, the bottom sheet at the foot on a phone (91-RP).
//   2. A tap on Cast casts the spell as the Magic tab does: the pop-up closes, the ring reads "Put out Spark of the
//      Fen", and the toast "Spark of the Fen cast" keeps its Undo, which puts the spell's light out again.
// Each with the shared checks (no sideways scroll, 44 px targets, nothing under 14 px, axe). Named pictures go to
// test-results/layout-screens/ for sitting C.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';
import { openTab } from './playerTabs.ts';

const SIZES = [
  { name: 'tablet', width: 1180, height: 820 },
  { name: 'phone', width: 375, height: 812 },
] as const;
const SPARK = 'Spark of the Fen';

async function openTile(page: Page, scheme: 'light' | 'dark') {
  if (scheme === 'dark') await page.addInitScript(() => localStorage.setItem('grimoire.theme', 'dark'));
  await page.goto('/layout.html?as=player&new=player&magic=1&glimmers=lightended');
  await page.getByRole('button', { name: /The Drowned Marches/ }).click();
  await openTab(page, 'Player');
  const tile = page.locator('.player-tiles__light');
  await expect(tile.locator('.light-ring')).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  return tile;
}

for (const size of SIZES) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`the ring's Cast row, ${size.name} (${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height } });

      test(`1. 91-R4: "Light which?" with the rushlight, then Cast last (${size.width}, ${scheme})`, async ({ page }) => {
        const tile = await openTile(page, scheme);
        await tile.getByRole('button', { name: `Light ${SPARK}`, exact: true }).click();
        const dialog = page.getByRole('dialog', { name: 'Light which?', exact: true });
        await expect(dialog).toBeVisible();
        const rows = dialog.locator('.list-row__body');
        await expect(rows).toHaveCount(2);
        await expect(rows.locator('.list-row__title')).toHaveText(['Light Rushlight', `Cast ${SPARK}`]);
        await expect(rows.locator('.list-row__sub')).toHaveText(['4 left', 'At will']);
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
        else expect(Math.abs(box.x + box.width / 2 - size.width / 2)).toBeLessThanOrEqual(1);
        await page.screenshot({ path: `test-results/layout-screens/lsc-1326-91-R4-cast-${size.width}-${scheme}.png` });
        expect(await page.evaluate(() => document.documentElement.scrollWidth), 'no sideways scroll').toBeLessThanOrEqual(size.width);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page, '[role="dialog"]')).toEqual([]);
      });

      // Purpose: Cast from the ring's pop-up acts at once: the pop-up closes and the spell's light shows lit in
      // the tile, with no toast (Undo is the log's now, so the tap-the-toast-Undo part is dropped).
      test(`2. Cast acts at once: the pop-up closes, the spell's light is lit, no toast (${size.width}, ${scheme})`, async ({ page }) => {
        const tile = await openTile(page, scheme);
        await tile.getByRole('button', { name: `Light ${SPARK}`, exact: true }).click();
        await page.getByRole('dialog', { name: 'Light which?' }).getByRole('button', { name: `Cast ${SPARK}` }).click();
        await expect(page.getByRole('dialog')).toHaveCount(0);
        await expect(tile.getByRole('button', { name: `Put out ${SPARK}` })).toBeVisible();
        await expect(page.getByText(`${SPARK} cast`)).toHaveCount(0);
        await expect(page.locator('.toast').getByRole('button', { name: 'Undo' })).toHaveCount(0);
      });
    });
  }
}
