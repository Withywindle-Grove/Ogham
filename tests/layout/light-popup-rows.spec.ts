// The light's own pop-up with Refill and Use a charge first (#1322, LSC-2; lsc-3's R5; page 91, frame 91-R5 and 91-RP's
// R5, approved 2026-12-17), on the shared P1-like character (`layout.html?as=player&p1=lituse|lituselong`,
// src/testing/layoutP1Character.ts). Purposes, in a real browser:
//   On a tablet held sideways (1180, light), a tap on the lit light's name opens its pop-up centred, its rows Refill
//   (3 left), Use a charge (2 left), Give to and Drop, in that order, each with its icon, 44 px tall, one under another.
//   On a phone (375, dark) the same rows in the bottom sheet, the screen's width, at the screen's bottom.
//   With 999 refills and 999 charges and a long name, the rows still fit the pop-up and nothing is under 14 px.
//   The page never scrolls sideways. Pictures: 1322-light-popup-rows-<width>-<scheme>, beside 91-R5.
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';

const LONG = 'Hooded lantern of the drowned bell';

async function openLightPopup(page: Page, p1: string, name: string) {
  await page.goto(`/layout.html?as=player&p1=${p1}`);
  await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
  await expect(page.getByRole('region', { name: 'Vitals' })).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  await page.locator('.player-tiles__light').getByRole('button', { name, exact: true }).click();
  const dialog = page.getByRole('dialog', { name });
  await expect(dialog).toBeVisible();
  // The phone's sheet slides up (200 ms): measured once it has come to rest.
  await dialog.evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)));
  return dialog;
}

/** The rows' words in order, each 44 px tall at least, one under another; nothing past the pop-up; no sideways scroll. */
async function rowsFit(page: Page, dialog: Locator, words: string[]) {
  const rows = dialog.locator('.at-hand-popup .list-row--icon');
  await expect(rows.locator('.list-row__title')).toHaveText(words);
  await expect(rows.locator('.list-row__icon svg')).toHaveCount(words.length);
  const boxes = await dialog.evaluate((root) => [...root.querySelectorAll('.at-hand-popup .list-row--icon button')].map((b) => b.getBoundingClientRect()).map((r) => ({ x: r.x, y: r.y, width: r.width, height: r.height })));
  const outer = (await dialog.boundingBox())!;
  for (const box of boxes) {
    expect(box.height).toBeGreaterThanOrEqual(44 - 0.5);
    expect(box.x).toBeGreaterThanOrEqual(outer.x - 0.5);
    expect(box.x + box.width).toBeLessThanOrEqual(outer.x + outer.width + 0.5);
  }
  for (const [a, b] of boxes.slice(1).map((b, i) => [boxes[i]!, b] as const)) expect(b.y).toBeGreaterThanOrEqual(a.y + a.height - 0.5);
  const smallest = await dialog.evaluate((root) =>
    Math.min(...[...root.querySelectorAll('*')].filter((el) => [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim())).map((el) => parseFloat(getComputedStyle(el).fontSize))),
  );
  expect(smallest).toBeGreaterThanOrEqual(14);
  expect(await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth)).toBe(false);
}

test.describe('a tablet held sideways (1180 px), light', () => {
  test.use({ viewport: { width: 1180, height: 820 }, colorScheme: 'light' });

  test('the lit light’s name opens its pop-up, centred, with Refill and Use a charge first (91-R5)', async ({ page }) => {
    const dialog = await openLightPopup(page, 'lituse', 'Storm lantern');
    await rowsFit(page, dialog, ['Refill (3 left)', 'Use a charge (2 left)', 'Give to', 'Drop']);
    const b = (await dialog.boundingBox())!;
    expect(Math.abs(b.x + b.width / 2 - 1180 / 2)).toBeLessThanOrEqual(1);
    await page.screenshot({ path: 'test-results/layout-screens/1322-light-popup-rows-1180-light.png' });
  });

  test('a long name with 999 refills and 999 charges: the rows still fit', async ({ page }) => {
    const dialog = await openLightPopup(page, 'lituselong', LONG);
    await rowsFit(page, dialog, ['Refill (999 left)', 'Use a charge (999 left)', 'Give to', 'Drop']);
  });
});

test.describe('a phone (375 px), dark', () => {
  test.use({ viewport: { width: 375, height: 812 }, colorScheme: 'dark' });

  test('the same rows in the bottom sheet, the screen’s width, at its bottom (91-RP’s R5)', async ({ page }) => {
    const dialog = await openLightPopup(page, 'lituse', 'Storm lantern');
    await rowsFit(page, dialog, ['Refill (3 left)', 'Use a charge (2 left)', 'Give to', 'Drop']);
    const b = (await dialog.boundingBox())!;
    expect(b.width).toBeGreaterThanOrEqual(375 - 1);
    expect(Math.abs(b.y + b.height - 812)).toBeLessThanOrEqual(1);
    await page.screenshot({ path: 'test-results/layout-screens/1322-light-popup-rows-375-dark.png' });
  });

  test('a long name with 999 refills and 999 charges: the rows still fit the sheet', async ({ page }) => {
    const dialog = await openLightPopup(page, 'lituselong', LONG);
    await rowsFit(page, dialog, ['Refill (999 left)', 'Use a charge (999 left)', 'Give to', 'Drop']);
  });
});
