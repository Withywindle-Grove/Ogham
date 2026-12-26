// The new Pack tab (#1873; docs/specs/pack-tab.md, PKT4; page 100, frames 100-P1, P3, P4, U1, W1, Q1, Q3, Q4, Q28), the
// app's own screen on the layout page (`?new=pack&p1=four&packPage=…`, src/testing/layoutPackPage.ts), in light and dark.
// In plain words:
//   1. The places stand in two columns, 12 px apart, that never balance: worn, in hand and loose at the left, the bags at
//      the right, each column with its own height; a phone has one column, the bags last.
//   2. Every row has one shape: the star, the icon, the words, the weight at one right edge; the weights line up.
//   3. A bag folds, and what is under it comes up. A bag past its most is red.
//   4. Long names, 0 and 999, larger text, slots, no load, marks, armour and an empty pack keep inside the screen: no
//      sideways scroll, targets of 44 px, nothing cut, axe clean. Each is saved as a picture.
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

async function openPage(page: Page, query: string) {
  await page.goto(`/layout.html?as=player&new=pack&${query}`);
  await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
  await openTab(page, 'Pack');
  await expect(page.locator('.pack-page .pack-place').first()).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}
// The shared character's rules have an armour mode only with `p1=armour`.
const packed = (flag: string) => `p1=${flag === 'armour' ? 'armour' : 'four'}&packPage=${flag}`;

const save = (page: Page, name: string, fullPage = true) => page.screenshot({ path: `test-results/layout-screens/${name}.png`, fullPage });

async function clean(page: Page) {
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page)).toEqual([]);
}

const rects = (page: Page, selector: string) =>
  page.locator(`.pack-page ${selector}`).evaluateAll((all) =>
    all.map((e) => {
      const r = e.getBoundingClientRect();
      return { x: Math.round(r.x), right: Math.round(r.right), top: r.top, bottom: r.bottom, height: r.height };
    }),
  );
const gaps = (boxes: { top: number; bottom: number }[]) => boxes.slice(1).map((b, i) => Math.round(b.top - boxes[i]!.bottom));

for (const scheme of ['light', 'dark'] as const) {
  for (const size of SIZES) {
    const at = `${size.width}-${scheme}`;
    const wide = size.width >= 600;

    test.describe(`the new Pack tab (${size.width} px, ${scheme})`, () => {
      test.use({ viewport: size, colorScheme: scheme, reducedMotion: 'reduce' });

      // Purpose 1 and 2: 100-P1's places and rows.
      test('places in two columns, rows in one shape', async ({ page }) => {
        await openPage(page, packed('1'));
        await expect(page.locator('.pack-page .pack-place')).toHaveCount(5);
        await expect(page.locator('.pack-page .thing-row')).toHaveCount(12);
        await save(page, `pack-page-${at}`);
        const columns = await rects(page, '.pack-page__column');
        expect(columns).toHaveLength(2);
        if (wide) {
          expect(columns[1]!.x - columns[0]!.right).toBe(12);
          expect(Math.round(columns[0]!.top)).toBe(Math.round(columns[1]!.top));
        } else {
          expect(columns[0]!.x).toBe(columns[1]!.x);
          expect(gaps(columns)).toEqual([12]);
        }
        for (const column of await allOf(page.locator('.pack-page__column'), { atLeast: 2 })) {
          const places = await column.locator('.pack-place').evaluateAll((all) => all.map((e) => e.getBoundingClientRect()).map((r) => ({ top: r.top, bottom: r.bottom })));
          expect(new Set(gaps(places))).toEqual(new Set([12]));
        }
        for (const row of await allOf(page.locator('.pack-page .thing-row'), { atLeast: 12 })) {
          const box = async (part: string) => (await row.locator(part).boundingBox())!;
          const [star, icon, words] = [await box('.thing-row__star'), await box('.thing-row__icon'), await box('.thing-row__words')];
          expect(star.x + star.width).toBeLessThanOrEqual(icon.x + 1);
          expect(icon.x + icon.width).toBeLessThanOrEqual(words.x);
        }
        for (const place of await allOf(page.locator('.pack-page .pack-place').filter({ has: page.locator('.thing-row__weight') }), { atLeast: 3 })) {
          const edges = await place.locator('.thing-row__weight').evaluateAll((all) => all.map((e) => Math.round(e.getBoundingClientRect().right)));
          expect(new Set(edges).size).toBe(1);
        }
        await clean(page);
      });

      // Purpose 3: the fold (100-Q4): the bag under it comes up, the other column stays.
      test('a folded bag leaves its head alone', async ({ page }) => {
        await openPage(page, packed('1'));
        const before = await rects(page, '.pack-place');
        await page.getByRole('button', { name: 'What is in Backpack' }).click();
        await expect(page.getByRole('region', { name: 'Backpack' }).locator('.thing-row')).toHaveCount(0);
        await save(page, `pack-page-folded-${at}`);
        const after = await rects(page, '.pack-place');
        expect(after[3]!.top).toBeLessThan(before[3]!.top - 100);
        expect([after[0]!.height, after[1]!.height]).toEqual([before[0]!.height, before[1]!.height]);
        await clean(page);
      });

      // Purpose 3 and 4: 100-P3: long names, ×999, a bag past its most, a quiver.
      test('long names, 999 and a bag past its most', async ({ page }) => {
        await openPage(page, packed('long'));
        const over = page.locator('.pack-page .pack-place__meta--over');
        await expect(over).toHaveCount(1);
        await save(page, `pack-page-long-${at}`);
        const colour = (selector: string) => page.locator(`.pack-page ${selector}`).first().evaluate((e) => getComputedStyle(e).color);
        expect(await colour('.pack-place__meta--over')).not.toBe(await colour('.pack-place__meta:not(.pack-place__meta--over)'));
        await clean(page);
      });

      // Purpose 4: the app's larger text on the longest names and on the marks.
      test('larger text', async ({ page }) => {
        await page.addInitScript(() => localStorage.setItem('grimoire.textSize', 'larger'));
        await openPage(page, packed('long'));
        await save(page, `pack-page-larger-${at}`);
        await clean(page);
        await openPage(page, packed('marks'));
        await clean(page);
      });

      // Purpose 4: the load in slots, not tracked, by armour worn; and what a row says besides.
      for (const flag of ['slots', 'none', 'armour', 'marks']) {
        test(`the load and the marks: ${flag}`, async ({ page }) => {
          await openPage(page, packed(flag));
          await save(page, `pack-page-${flag}-${at}`);
          const weights = page.locator('.pack-page .thing-row__weight');
          if (flag === 'none') await expect(weights).toHaveCount(0);
          else await expect(weights.first()).toBeVisible();
          await clean(page);
        });
      }

      // Purpose 4: 100-P4.
      test('an empty pack', async ({ page }) => {
        await openPage(page, 'p1=packless');
        await expect(page.locator('.pack-page').getByText('Nothing yet')).toHaveCount(2);
        await save(page, `pack-page-empty-${at}`);
        await clean(page);
      });

      // Purpose 2: a row and a bag's head open the one pop-up over the page (packPopUp.spec.ts holds its layout).
      test('the pop-ups of a thing and of a bag', async ({ page }) => {
        await openPage(page, packed('1'));
        await page.locator('.pack-page .thing-row__open').filter({ hasText: 'Waterskin' }).click();
        await expect(page.getByRole('dialog', { name: 'Waterskin' })).toBeVisible();
        await save(page, `pack-page-thing-${at}`, false);
        await clean(page);
        await page.keyboard.press('Escape');
        await page.getByRole('button', { name: /^Backpack holds/ }).click();
        await expect(page.getByRole('dialog', { name: 'Backpack' }).getByRole('button', { name: 'Empty Backpack' })).toBeVisible();
        await save(page, `pack-page-bag-${at}`, false);
        await clean(page);
      });
    });
  }
}
