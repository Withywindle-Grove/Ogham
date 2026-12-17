// LSC-2 (#1322; lsc-3, answered as drawn; page 91, frames 91-R5 and 91-RP's R5, approved 2026-12-17): the light's own
// pop-up, opened from its name in the light tile, gains Refill and Use a charge as its first rows, in a real browser, on
// the shared P1-like character (`layout.html?as=player&p1=lituse|lituselong`). Purposes:
//   The rows read "Refill (3 left)", "Use a charge (2 left)", then Give to and Drop, each with its icon at the left and a
//   44 px target; the rows stack with no overlap; the counts are words, with no embers.
//   At 1180 px (a tablet held sideways) it is the pop-up; at 375 px (a phone) the bottom sheet, its foot at the screen's.
//   With 999 refills and 999 charges and a long name, the rows' words stay inside the pop-up.
//   Nothing in it is under 14 px, nothing passes its edges, and the page never scrolls sideways.
// Named pictures go to test-results/layout-screens for sitting C, beside 91-R5 (1180 light) and 91-RP's R5 (375 dark):
// lsc-1322-light-popup-<width>-<scheme>.png and lsc-1322-light-popup-messy-<width>-<scheme>.png.
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { allOf } from './checks.ts';

const SIZES = [
  { name: 'tablet held sideways', width: 1180, height: 820 },
  { name: 'phone', width: 375, height: 812 },
] as const;

const LONG = 'Hooded lantern of the drowned bell';

async function openPopup(page: Page, head: string, name: string) {
  await page.goto(`/layout.html?as=player&p1=${head}`);
  await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
  await expect(page.getByRole('region', { name: 'Vitals' })).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  await page.locator('.player-tiles__light').getByRole('button', { name, exact: true }).click();
  const dialog = page.getByRole('dialog', { name });
  await expect(dialog).toBeVisible();
  return dialog;
}

/** Every text in the pop-up is 14 px or more; nothing passes its edges; the page does not scroll sideways. */
async function fits(page: Page, dialog: Locator) {
  const smallest = await dialog.evaluate((root) =>
    Math.min(...[...root.querySelectorAll('*')].filter((el) => [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim())).map((el) => parseFloat(getComputedStyle(el).fontSize))),
  );
  expect(smallest).toBeGreaterThanOrEqual(14);
  const outer = (await dialog.boundingBox())!;
  for (const inner of await allOf(dialog.locator('button, .list-row, .list-row__title'), { atLeast: 1 })) {
    const box = await inner.boundingBox();
    if (!box) continue;
    expect(box.x).toBeGreaterThanOrEqual(outer.x - 0.5);
    expect(box.x + box.width).toBeLessThanOrEqual(outer.x + outer.width + 0.5);
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth)).toBe(false);
}

/** The rows' buttons: each 44 px tall at least, none over the one before (read in one go, as a sheet may still slide). */
async function rowsStack(dialog: Locator) {
  const boxes = await dialog.evaluate((root) => [...root.querySelectorAll('.at-hand-popup .list-row--icon button')].map((b) => b.getBoundingClientRect()).map((r) => ({ y: r.y, height: r.height })));
  for (const box of boxes) expect(box.height).toBeGreaterThanOrEqual(44 - 0.5);
  for (const [a, b] of boxes.slice(1).map((b, i) => [boxes[i]!, b] as const)) expect(b.y).toBeGreaterThanOrEqual(a.y + a.height - 0.5);
}

for (const size of SIZES) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`${size.name} (${size.width} px), ${scheme}`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme });

      test('the light’s pop-up has Refill and Use a charge first, with their icons, above Give to and Drop', async ({ page }) => {
        const dialog = await openPopup(page, 'lituse', 'Storm lantern');
        const rows = dialog.locator('.at-hand-popup .list-row--icon');
        await expect(rows.locator('.list-row__title')).toHaveText(['Refill (3 left)', 'Use a charge (2 left)', 'Give to', 'Drop']);
        await expect(rows.locator('.list-row__icon svg')).toHaveCount(4);
        // The counts are words, as drawn: no embers here.
        await expect(dialog.locator('.embers')).toHaveCount(0);
        await rowsStack(dialog);
        await fits(page, dialog);
        if (size.width === 375) {
          // The bottom sheet: its foot at the screen's foot.
          const box = (await dialog.boundingBox())!;
          expect(Math.abs(box.y + box.height - size.height)).toBeLessThanOrEqual(1);
        }
        // Let a sheet finish sliding before the picture.
        await page.waitForTimeout(400);
        await page.screenshot({ path: `test-results/layout-screens/lsc-1322-light-popup-${size.width}-${scheme}.png` });
      });

      test('999 refills, 999 charges and a long name keep the rows inside the pop-up', async ({ page }) => {
        const dialog = await openPopup(page, 'lituselong', LONG);
        await expect(dialog.locator('.at-hand-popup .list-row--icon .list-row__title')).toHaveText(['Refill (999 left)', 'Use a charge (999 left)', 'Give to', 'Drop']);
        await rowsStack(dialog);
        await fits(page, dialog);
        await page.waitForTimeout(400);
        await page.screenshot({ path: `test-results/layout-screens/lsc-1322-light-popup-messy-${size.width}-${scheme}.png` });
      });
    });
  }
}
