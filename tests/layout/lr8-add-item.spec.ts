// Add item rebuilt (LR-8, #1029; spec 10a; page 85, frames 85-C1, 85-G3 and 85-P2, approved 2026-12-10, pt-53), on
// Wren's Pack with ?lr7=1 (a worn backpack, a belt pouch, a quiver) and the layout page's two packs. In a real browser
// at 1180 × 820 and 375 px, light and dark. Purposes, in plain words:
//   1. 85-C1, 85-P2: the search with "All packs ▾" at its right end, the type group, the table and the foot with the
//      place button and the accent: no sideways scrolling, every target at least 44 px, no serious accessibility
//      problem; a lantern chosen shows its stepper and "Add 1 Storm lantern".
//   2. 85-G3: the packs sheet, a tick a pack, over Add item: the same checks; each count under its pack's name, beside
//      the tick, and no rule over the first pack (ruling 13 of sitting C on PR 1053).
//   3. A 45-letter name and a weight of 999 (?lr8=messy), and a search that finds nothing ("Nothing found"), break
//      nothing at either width.
// Each run saves a picture of the frame into layout-screens, for the side-by-side with the mockup.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, allOf, layoutProblems } from './checks.ts';
import { openTab } from './playerTabs.ts';

const SIZES = [
  { name: 'tablet', width: 1180, height: 820 },
  { name: 'phone', width: 375, height: 812 },
] as const;
const SCHEMES = ['light', 'dark'] as const;

async function openAddItem(page: Page, flags = '&lr8=1') {
  await page.goto(`/layout.html?as=player&lr7=1${flags}`);
  await page.getByRole('button', { name: /The Drowned Marches/ }).click();
  await openTab(page, 'Pack');
  await page.getByRole('button', { name: 'Add item' }).click();
  await expect(page.getByRole('dialog', { name: 'Add item' })).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

const noSidewaysScroll = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);

/** Every button in the open pop-up is a 44 px target. */
async function smallTargets(page: Page, dialog: string): Promise<string[]> {
  const buttons = page.getByRole('dialog', { name: dialog }).getByRole('button');
  const small: string[] = [];
  for (const button of await allOf(buttons, { atLeast: 1 })) {
    const box = await button.boundingBox();
    if (box && (box.height < 44 || box.width < 44)) small.push(`${(await button.getAttribute('aria-label')) ?? (await button.innerText())}: ${box.width}×${box.height}`);
  }
  return small;
}

for (const scheme of SCHEMES) {
  test.describe(`Add item (${scheme})`, () => {
    test.use({ colorScheme: scheme });

    for (const size of SIZES) {
      const frame = size.name === 'phone' ? '85-P2' : '85-C1';

      test(`${frame}: the search, packs, type, table and foot (${size.width} px, ${scheme})`, async ({ page }) => {
        await page.setViewportSize({ width: size.width, height: size.height });
        await openAddItem(page);
        const sheet = page.getByRole('dialog', { name: 'Add item' });
        await sheet.getByLabel('Search items').fill('lantern');
        await sheet.getByRole('button', { name: 'Choose Storm lantern' }).click();
        await expect(sheet.getByRole('button', { name: 'Add 1 Storm lantern' })).toBeVisible();
        await expect(sheet.getByRole('group', { name: 'Storm lantern' })).toBeVisible();
        // "All packs ▾" at the right end of the search row (pt-44).
        const search = (await sheet.getByLabel('Search items').boundingBox())!;
        const packs = (await sheet.getByRole('button', { name: 'All packs ▾' }).boundingBox())!;
        expect(packs.x).toBeGreaterThanOrEqual(search.x + search.width);
        await page.screenshot({ path: `test-results/layout-screens/${frame}-add-item-${size.width}-${scheme}.png` });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await noSidewaysScroll(page)).toBe(true);
        expect(await smallTargets(page, 'Add item')).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });

      test(`85-G3: the packs sheet over Add item (${size.width} px, ${scheme})`, async ({ page }) => {
        await page.setViewportSize({ width: size.width, height: size.height });
        await openAddItem(page);
        await page.getByRole('dialog', { name: 'Add item' }).getByRole('button', { name: 'All packs ▾' }).click();
        const packs = page.getByRole('dialog', { name: 'Packs' });
        await expect(packs.getByRole('checkbox')).toHaveCount(2);
        // Ruling 13 of sitting C on PR 1053 (85-G3): each pack's count sits under its name, beside the tick (its left
        // edge the name's, right of the tick), and no rule is drawn over the first pack.
        const row = packs.locator('.list-row').first();
        const tick = (await row.getByRole('checkbox').boundingBox())!;
        const name = (await row.getByText('River Rules', { exact: true }).boundingBox())!;
        const count = (await row.getByText(/^\d+ items?$/).boundingBox())!;
        expect(Math.abs(count.x - name.x)).toBeLessThanOrEqual(1);
        expect(count.x).toBeGreaterThanOrEqual(tick.x + tick.width);
        expect(count.y).toBeGreaterThan(name.y);
        expect(await packs.locator('.row-list').evaluate((el) => getComputedStyle(el).borderTopStyle)).toBe('none');
        // 85-G3's faces: the name in the folio's heading face, bold, at 20 px; the count in the folio's body face at 14 px
        // (delta review of PR 1053 at dc4eac59, finding 1).
        const faces = await row.evaluate((el) => {
          const probe = document.body.appendChild(Object.assign(document.createElement('span'), { style: 'font-family: var(--font-folio-heading); font-weight: var(--weight-bold)' }));
          const body = document.body.appendChild(Object.assign(document.createElement('span'), { style: 'font-family: var(--font-folio-body)' }));
          const n = getComputedStyle(el.querySelector('.packs-sheet__name')!);
          const c = getComputedStyle(el.querySelector('.packs-sheet__count')!);
          const out = { name: [n.fontFamily, n.fontWeight, n.fontSize], count: [c.fontFamily, c.fontSize], drawn: [getComputedStyle(probe).fontFamily, getComputedStyle(probe).fontWeight, getComputedStyle(body).fontFamily] };
          probe.remove();
          body.remove();
          return out;
        });
        expect(faces.name).toEqual([faces.drawn[0], faces.drawn[1], '20px']);
        expect(faces.count).toEqual([faces.drawn[2], '14px']);
        await page.screenshot({ path: `test-results/layout-screens/85-G3-packs-sheet-${size.width}-${scheme}.png` });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await noSidewaysScroll(page)).toBe(true);
        expect(await smallTargets(page, 'Packs')).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });

      test(`a 45-letter name, 999 and nothing found break nothing (${size.width} px, ${scheme})`, async ({ page }) => {
        await page.setViewportSize({ width: size.width, height: size.height });
        await openAddItem(page, '&lr8=messy');
        const sheet = page.getByRole('dialog', { name: 'Add item' });
        await sheet.getByLabel('Search items').fill('lantern');
        await sheet.getByRole('button', { name: 'Choose Long hooded lantern of the drowned ferrymen' }).click();
        await expect(sheet.getByRole('row', { name: /Iron lighthouse lantern/ })).toContainText('999');
        await page.screenshot({ path: `test-results/layout-screens/lr8-add-item-messy-${size.width}-${scheme}.png` });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await noSidewaysScroll(page)).toBe(true);
        expect(await smallTargets(page, 'Add item')).toEqual([]);

        await sheet.getByLabel('Search items').fill('nothing by this name');
        await expect(sheet.getByRole('status').filter({ hasText: 'Nothing found for “nothing by this name”.' })).toBeVisible();
        expect(await layoutProblems(page)).toEqual([]);
        expect(await noSidewaysScroll(page)).toBe(true);
      });
    }
  });
}
