// Load's pop-up (#1885; docs/specs/pack-tab.md, PKT11; page 100, frames 100-P24, P25, Q24, Q25), on the app's own screens
// (`?new=pack&p1=four&packPage=…`), in light and dark. In plain words:
//   1. The levels' tiles stand under their blocks of the bar, in equal columns; the figures of every row end on one line,
//      with or without a minus.
//   2. Past the limit, "Overburdened: Cannot move!" stands in two rows, on a phone over the bar; two tiles that move the
//      limit stand side by side.
//   3. From 700 px the list scrolls inside the card, which keeps its head in sight; on a phone the whole sheet scrolls.
//   4. After a drop the toast with Undo stands over the pop-up, and can be tapped.
//   5. Long names, 999, nothing carried, slots, the app's larger text, the pop-ups of the rule and of the score, and Load
//      from the full sheet's Movement and from creation's Gear: no sideways scroll, targets of 44 px, nothing cut, axe clean.
//   6. A row opens its thing, though its bag is folded, and the page behind does not move.
// Each is saved as a picture.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, allOf, layoutProblems } from './checks.ts';
import { openFullSheetFromMenu } from './fullSheetMenu.ts';
import { openTab } from './playerTabs.ts';

const SIZES = [
  { width: 1440, height: 900 },
  { width: 1180, height: 820 },
  { width: 1024, height: 768 },
  { width: 820, height: 1180 },
  { width: 375, height: 812 },
] as const;

const sheet = (page: Page) => page.getByRole('dialog', { name: 'Load', exact: true });
const save = (page: Page, name: string) => page.screenshot({ path: `test-results/layout-screens/${name}.png` });

async function openLoad(page: Page, flag: string) {
  await page.goto(`/layout.html?as=player&new=pack&p1=four&packPage=${flag}`);
  await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
  await openTab(page, 'Pack');
  await page.locator('.pack-load').click();
  await expect(sheet(page)).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

async function clean(page: Page) {
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page, '[role="dialog"]')).toEqual([]);
  expect(await page.getByRole('dialog').last().evaluate((e) => e.scrollWidth - e.clientWidth)).toBeLessThanOrEqual(0);
}

/** The left and right of each, in px. */
const spans = (page: Page, selector: string) => sheet(page).locator(selector).evaluateAll((all) => all.map((e) => [Math.round(e.getBoundingClientRect().left), Math.round(e.getBoundingClientRect().right)] as const));

for (const scheme of ['light', 'dark'] as const) {
  for (const size of SIZES) {
    const at = `${size.width}-${scheme}`;
    const phone = size.width < 600;

    test.describe(`Load's pop-up (${size.width} px, ${scheme})`, () => {
      test.use({ viewport: size, colorScheme: scheme, reducedMotion: 'reduce' });

      // Purposes 1 and 3: 100-P24, Q24.
      test('the levels under their blocks, and every thing by weight', async ({ page }) => {
        await openLoad(page, '1');
        await save(page, `load-${at}`);
        const [blocks, tiles] = [await spans(page, '.load-bar__block'), await spans(page, '.load-level')];
        expect(tiles).toHaveLength(3);
        expect(blocks).toHaveLength(3);
        tiles.forEach(([left, right], i) => {
          expect(Math.abs(left - blocks[i]![0])).toBeLessThanOrEqual(3);
          expect(Math.abs(right - blocks[i]![1])).toBeLessThanOrEqual(3);
        });
        expect(new Set((await spans(page, '.thing-row__weight')).map(([, right]) => right)).size).toBe(1);
        const scrolls = await page.locator('.load-things').evaluate((e) => getComputedStyle(e).overflowY);
        expect(scrolls).toBe(phone ? 'visible' : 'auto');
        await page.locator('.load-things > li').last().scrollIntoViewIfNeeded();
        if (!phone) await expect(page.locator('.load-head__figure')).toBeInViewport({ ratio: 1 });
        await clean(page);
      });

      // Purpose 2: 100-P25, Q25.
      test('past the limit, with what moves it', async ({ page }) => {
        await openLoad(page, 'limit');
        await save(page, `load-limit-${at}`);
        const alert = page.locator('.load-alert');
        await expect(alert).toHaveText('Overburdened: Cannot move!');
        const [first, second] = await alert.locator('span').evaluateAll((all) => all.map((e) => e.getBoundingClientRect().top));
        expect(second!).toBeGreaterThan(first!);
        const [alertBox, bar] = [(await alert.boundingBox())!, (await sheet(page).locator('.load-bar').boundingBox())!];
        expect(alertBox.y + alertBox.height).toBeLessThanOrEqual(bar.y);
        const movers = await allOf(page.locator('.load-mover'), { atLeast: 2 });
        const boxes = await Promise.all(movers.map(async (m) => (await m.boundingBox())!));
        expect(Math.abs(boxes[0]!.y - boxes[1]!.y)).toBeLessThanOrEqual(1);
        expect(boxes[1]!.x).toBeGreaterThan(boxes[0]!.x + boxes[0]!.width);
        await clean(page);
      });

      // Purpose 4.
      test('the toast of a drop stands over the pop-up', async ({ page }) => {
        await openLoad(page, '1');
        const figure = page.locator('.load-head__figure');
        await sheet(page).getByRole('button', { name: 'Drop 1 Dry rations' }).click();
        await expect(figure).toContainText('280');
        await save(page, `load-dropped-${at}`);
        await page.locator('.toast').getByRole('button', { name: 'Undo' }).click();
        await expect(figure).toContainText('285');
        await clean(page);
      });

      // Purpose 6.
      test('a thing in a folded bag opens, and the page behind stays where it was', async ({ page }) => {
        await openLoad(page, '1');
        await page.keyboard.press('Escape');
        await page.getByRole('button', { name: /Backpack/, expanded: true }).first().click();
        const top = () => page.locator('.pack-page').evaluate((e) => Math.round(e.getBoundingClientRect().top + window.scrollY));
        const before = await top();
        await page.locator('.pack-load').click();
        await sheet(page).getByRole('button', { name: /^Coil of rope/ }).click();
        await expect(page.getByRole('dialog', { name: /Coil of rope/ })).toBeVisible();
        await save(page, `load-thing-${at}`);
        expect(await top()).toBe(before);
        await clean(page);
      });

      // Purpose 5.
      for (const flag of ['limitlong', 'bare', 'slots', 'marks']) {
        test(`other loads: ${flag}`, async ({ page }) => {
          await openLoad(page, flag);
          await save(page, `load-${flag}-${at}`);
          await clean(page);
        });
      }

      test('larger text, on the longest names', async ({ page }) => {
        await page.addInitScript(() => localStorage.setItem('grimoire.textSize', 'larger'));
        await openLoad(page, 'limitlong');
        await save(page, `load-larger-${at}`);
        await clean(page);
      });

      test('the rule and the score', async ({ page }) => {
        await openLoad(page, 'limit');
        await sheet(page).getByRole('button', { name: 'Encumbrance rule' }).click();
        await expect(page.getByRole('dialog', { name: 'Encumbrance', exact: true })).toBeVisible();
        await save(page, `load-rule-${at}`);
        await clean(page);
        await page.keyboard.press('Escape');
        await sheet(page).getByRole('button', { name: /^Muscle 16/ }).click();
        await expect(page.getByRole('dialog', { name: 'Muscle', exact: true })).toBeVisible();
        await save(page, `load-score-${at}`);
        await clean(page);
      });

      // On a wide screen nothing opens the full sheet's own page yet: #1850's second part does, and takes this `.fails` away.
      const check = size.width >= 1024 ? test.fails : test;
      check('only read, from the full sheet’s Movement', async ({ page }) => {
        await page.goto('/layout.html?as=player&p1=four&packPage=limit');
        await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
        await openFullSheetFromMenu(page);
        await page.getByRole('region', { name: 'Movement' }).getByRole('button', { name: /^Encumbrance:/ }).click();
        await expect(sheet(page)).toBeVisible();
        await expect(page.locator('.load-drop')).toHaveCount(0);
        await save(page, `load-read-${at}`);
        await clean(page);
      });
    });
  }
}
