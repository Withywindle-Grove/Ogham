// The new Pack tab's top row (#1874; docs/specs/pack-tab.md, PKT4; page 100, frames 100-P1, P2, P29, G1, U1, W1, Q1, Q2,
// Q29, H1), the app's own screen on the layout page (`?new=pack&p1=four&packPage=…`), in light and dark. In plain words:
//   1. From 600 px the portrait, Load, Purse, Stash, Equipment and Add item stand in one line of one height; on a phone
//      Load is beside the portrait, three tiles under it, then Add item across. The places start 12 px under the row.
//   2. Equipment opens Rules and Lists under the row, on a phone above Add item.
//   3. Past the limit the words and every block of the bar are red.
//   4. The app's larger text gives the row two lines, and no word of a tile is cut.
//   5. The GM's view and "Whose pack" have the same row, under their own band and row of names.
//   6. Long names, 0 and 999, slots, no load and armour keep inside the screen: no sideways scroll, targets of 44 px,
//      nothing cut, axe clean. Each is saved as a picture.
//   7. "Brannoch Fenward is now Laden" stands 12 px under the row; from "Whose pack" Load's pop-up has the treasure switch.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, allOf, layoutProblems } from './checks.ts';
import { openTab } from './playerTabs.ts';

const SIZES = [
  { width: 1440, height: 900 },
  { width: 1180, height: 820 },
  { width: 1024, height: 768 },
  { width: 820, height: 1180 },
  { width: 375, height: 812 },
] as const;

// The shared character's rules have an armour mode only with `p1=armour`.
const packed = (flag: string) => `p1=${flag === 'armour' ? 'armour' : 'four'}&packPage=${flag}`;

async function openPage(page: Page, flag: string, as: 'player' | 'view' | 'whose' = 'player') {
  await page.goto(`/layout.html?as=${as === 'player' ? 'player' : 'gm'}&new=pack&${packed(flag)}`);
  await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
  if (as !== 'player') await openTab(page, 'Players');
  if (as === 'view') await page.getByRole('button', { name: /^View .*sheet$/ }).first().click();
  if (as === 'whose') {
    await page.getByRole('button', { name: 'Inventory' }).click();
    await page.getByRole('group', { name: 'Whose pack' }).getByRole('button', { name: 'Brannoch Fenward' }).click();
  } else await openTab(page, 'Pack');
  await expect(page.locator('.pack-top')).toBeVisible();
  await expect(page.locator('.pack-page .pack-place').first()).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

const save = (page: Page, name: string, fullPage = true) => page.screenshot({ path: `test-results/layout-screens/${name}.png`, fullPage });

async function clean(page: Page) {
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page)).toEqual([]);
}

const boxOf = async (page: Page, selector: string) => {
  const box = (await page.locator(selector).first().boundingBox())!;
  return { left: box.x, right: box.x + box.width, top: box.y, bottom: box.y + box.height, height: box.height };
};

/** Each tile's word stands on one line, inside its tile. */
async function wordsWhole(page: Page) {
  for (const word of await allOf(page.locator('.pack-top > .raised-tiles .raised-tile__word'), { atLeast: 3 })) {
    const cut = await word.evaluate((e) => {
      const range = document.createRange();
      const texts = document.createTreeWalker(e, NodeFilter.SHOW_TEXT);
      const tile = e.closest('.raised-tile')!.getBoundingClientRect();
      const tops = new Set<number>();
      let out = false;
      while (texts.nextNode()) {
        range.selectNodeContents(texts.currentNode);
        for (const r of range.getClientRects()) {
          tops.add(Math.round(r.top));
          out ||= r.left < tile.left || r.right > tile.right;
        }
      }
      return { lines: tops.size, out };
    });
    expect(cut, (await word.textContent()) ?? '').toEqual({ lines: 1, out: false });
  }
}

for (const scheme of ['light', 'dark'] as const) {
  for (const size of SIZES) {
    const at = `${size.width}-${scheme}`;
    const wide = size.width >= 600;

    test.describe(`the Pack tab's top row (${size.width} px, ${scheme})`, () => {
      test.use({ viewport: size, colorScheme: scheme, reducedMotion: 'reduce' });

      // Purpose 1: 100-P1, U1, W1, Q1.
      test('one line of one height, 12 px over the places', async ({ page }) => {
        await openPage(page, '1');
        await save(page, `pack-top-${at}`);
        const [load, tiles, portrait, places] = [await boxOf(page, '.pack-load'), await boxOf(page, '.pack-top > .raised-tiles'), await boxOf(page, '.pack-top__portrait'), await boxOf(page, '.pack-page')];
        expect(portrait.right).toBeLessThan(load.left);
        const accent = await boxOf(page, '.pack-top .raised-tile--accent');
        if (wide) {
          expect(Math.abs(load.top - tiles.top)).toBeLessThanOrEqual(1);
          expect(Math.abs(load.bottom - tiles.bottom)).toBeLessThanOrEqual(1);
          expect(tiles.left).toBeGreaterThan(load.right);
          expect(Math.abs(accent.right - places.right)).toBeLessThanOrEqual(1);
          expect(Math.round(places.top - tiles.bottom)).toBe(12);
        } else {
          expect(tiles.top).toBeGreaterThan(load.bottom);
          expect(accent.top).toBeGreaterThan(tiles.bottom);
          expect(Math.round(accent.right - accent.left)).toBe(Math.round(places.right - places.left));
          expect(Math.round(places.top - accent.bottom)).toBe(12);
        }
        await wordsWhole(page);
        await clean(page);
      });

      // Purpose 2: 100-P2, Q2.
      test('Equipment opens Rules and Lists under the row', async ({ page }) => {
        await openPage(page, '1');
        await page.getByRole('button', { name: 'Equipment', exact: true }).click();
        await save(page, `pack-top-equipment-${at}`);
        const [tiles, open, places, accent] = [await boxOf(page, '.pack-top > .raised-tiles'), await boxOf(page, '.pack-top .open-tiles'), await boxOf(page, '.pack-page'), await boxOf(page, '.pack-top .raised-tile--accent')];
        expect(open.top).toBeGreaterThan(tiles.bottom);
        expect(open.bottom).toBeLessThan(wide ? places.top : accent.top);
        await clean(page);
        await page.getByRole('button', { name: 'Equipment', exact: true }).click();
        await expect(page.locator('.pack-top .open-tiles')).toHaveCount(0);
      });

      // Purpose 3: 100-P29, Q29.
      test('past the limit all is red', async ({ page }) => {
        await openPage(page, 'over');
        await save(page, `pack-top-over-${at}`);
        const style = (selector: string, what: 'color' | 'backgroundColor') => page.locator(selector).evaluateAll((all, w) => [...new Set(all.map((e) => getComputedStyle(e)[w]))], what);
        const red = await style('.pack-load__level', 'color');
        expect(red).toHaveLength(1);
        expect(red).not.toEqual(await style('.pack-page .pack-place__name', 'color'));
        expect(await style('.pack-load__line', 'color')).toEqual(red);
        expect(await style('.pack-load .load-bar__fill', 'backgroundColor')).toEqual(red);
        await clean(page);
      });

      // Purpose 4: the app's larger text, on the longest names and on the most coin, with Rules and Lists open.
      test('larger text takes two lines', async ({ page }) => {
        await page.addInitScript(() => localStorage.setItem('grimoire.textSize', 'larger'));
        await openPage(page, 'long');
        await page.getByRole('button', { name: 'Equipment', exact: true }).click();
        await save(page, `pack-top-larger-${at}`);
        expect((await boxOf(page, '.pack-top > .raised-tiles')).top).toBeGreaterThan((await boxOf(page, '.pack-load')).bottom);
        await wordsWhole(page);
        await clean(page);
      });

      // Purpose 5: 100-G1, H1, and the GM's own way in.
      test('the GM’s view and Whose pack', async ({ page }) => {
        await openPage(page, '1', 'view');
        await expect(page.getByRole('note')).toContainText('What you do here is logged as yours.');
        await save(page, `pack-top-gm-view-${at}`);
        expect((await boxOf(page, '.pack-top')).top).toBeGreaterThan((await page.getByRole('note').boundingBox())!.y);
        await clean(page);
        await openPage(page, 'marks', 'whose');
        await save(page, `pack-top-whose-${at}`);
        await clean(page);
      });

      // Purpose 7: the line under the row, after a heavy thing is added; and the GM's treasure switch on Load's pop-up.
      test('the new level’s line, and the treasure switch', async ({ page }) => {
        await openPage(page, '1');
        await page.getByRole('button', { name: 'Add item', exact: true }).click();
        await page.getByLabel('Search items').fill('Bog-iron');
        await page.getByRole('button', { name: 'Choose Bog-iron coat' }).click();
        await page.getByRole('button', { name: 'Add 1 Bog-iron coat' }).click();
        const line = page.locator('.pack-top__note .pack__banner');
        await expect(line).toHaveText('Brannoch Fenward is now Laden');
        await save(page, `pack-top-laden-${at}`, false);
        const [row, note, places] = [await boxOf(page, '.pack-top'), (await line.boundingBox())!, await boxOf(page, '.pack-page')];
        expect(Math.round(note.y - row.bottom)).toBe(12);
        expect(Math.round(places.top - (note.y + note.height))).toBe(12);
        await clean(page);
        await openPage(page, 'armour', 'whose');
        await page.locator('.pack-load').click();
        await expect(page.getByRole('button', { name: 'Switch off' })).toBeVisible();
        await save(page, `pack-top-switch-${at}`, false);
        await clean(page);
      });

      // Purpose 6: 999 of each coin, no coin, no load, armour.
      for (const flag of ['long', 'slots', 'none', 'armour']) {
        test(`the row with other loads and coin: ${flag}`, async ({ page }) => {
          await openPage(page, flag);
          await save(page, `pack-top-${flag}-${at}`, false);
          await expect(page.locator('.pack-load')).toHaveCount(flag === 'none' ? 0 : 1);
          await wordsWhole(page);
          await clean(page);
        });
      }
    });
  }
}
