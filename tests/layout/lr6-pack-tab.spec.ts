// The Pack tab rebuilt (LR-6, #1027; spec 10a; page 85, frames 85-A1, 85-A2 and 85-P1, approved 2026-12-10, pt-53,
// pt-54), on Wren's Pack with ?lr7=1 (a worn backpack with things in it, a belt pouch, a quiver; the stash). In a real
// browser at 1180 × 820 and 375 px, light and dark. Purposes, in plain words:
//   1. 85-A1, 85-P1: the head of the list (Name, Weight), the groups, a box per container with "Holds X of Y" and its
//      bar, and the tiles (Load and movement first; on a tablet in the right column, on a phone above the list): no
//      sideways scrolling, every target at least 44 px, readable text, no serious accessibility problem.
//   2. 85-A2: Weight tapped, the list heaviest first inside each group, the head pressed; the same checks, dark.
//   3. On a tablet the tiles scroll with the list, as one page (ps-scroll-1, Francis 20 Dec 2026; LR-6 kept them in
//      view); the list's column is about 1.15 times the tiles', with
//      no rule between them, and "In use ✓" stays on its name's line (ruling 15 of sitting C on PR 1053).
//   4. A 45-letter name and 999 rations (?lr7=messy) and an empty pack (?p1=packless) break nothing at either width.
// Each run saves a picture of the frame into layout-screens, for the side-by-side with the mockup.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';
import { openTab } from './playerTabs.ts';

const SIZES = [
  { name: 'tablet', width: 1180, height: 820 },
  { name: 'phone', width: 375, height: 812 },
] as const;
const SCHEMES = ['light', 'dark'] as const;

async function openPack(page: Page, flags = '&lr7=1', campaign = /The Drowned Marches/) {
  await page.goto(`/layout.html?as=player&stash=1${flags}`);
  await page.getByRole('button', { name: campaign }).click();
  await openTab(page, 'Pack');
  await expect(page.getByRole('group', { name: 'Pack at a glance' })).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

const noSidewaysScroll = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);

/** The rows' names in a group, in the order drawn. */
const rowNames = (page: Page, group: string) => page.getByRole('region', { name: group }).locator('.pack__name').allInnerTexts();

for (const scheme of SCHEMES) {
  test.describe(`the Pack tab (${scheme})`, () => {
    test.use({ colorScheme: scheme });

    for (const size of SIZES) {
      const frame = size.name === 'phone' ? '85-P1' : scheme === 'dark' ? '85-A2' : '85-A1';

      test(`${frame}: the list's head, the groups, the boxes and the tiles (${size.width} px, ${scheme})`, async ({ page }) => {
        await page.setViewportSize({ width: size.width, height: size.height });
        await openPack(page);
        const sortBy = page.getByRole('group', { name: 'Sort by' });
        if (frame === '85-A2') {
          await sortBy.getByRole('button', { name: /^Weight/ }).click();
          await expect(sortBy.getByRole('button', { name: 'Weight, heaviest first' })).toHaveAttribute('aria-pressed', 'true');
          const names = await rowNames(page, 'Backpack');
          expect(names[0]).toMatch(/^Coil of rope/);
        } else {
          await expect(sortBy.getByRole('button', { name: 'Name, A to Z' })).toHaveAttribute('aria-pressed', 'true');
        }
        const box = page.getByRole('region', { name: 'Backpack' });
        await expect(box.locator('.pack-box__room')).toHaveText(/^Holds \d+ of 400$/);
        await expect(box.locator('.load-bar')).toBeVisible();
        expect((await box.getByRole('button', { name: 'Open Backpack' }).boundingBox())!.height).toBeGreaterThanOrEqual(44);
        expect((await page.getByRole('button', { name: /^Pin Coil of rope$/ }).boundingBox())!.width).toBeGreaterThanOrEqual(44);
        // The tiles: Load first; on a phone above the list, on a tablet to its right.
        const tiles = (await page.getByRole('group', { name: 'Pack at a glance' }).boundingBox())!;
        const list = (await page.locator('.pack__list').boundingBox())!;
        if (size.name === 'phone') expect(tiles.y + tiles.height).toBeLessThanOrEqual(list.y + 1);
        else expect(tiles.x).toBeGreaterThanOrEqual(list.x + list.width);
        await expect(page.locator('.pack-tiles > .tile').first()).toHaveClass(/pack-tiles__load/);
        await page.screenshot({ path: `test-results/layout-screens/${frame}-pack-tab-${size.width}-${scheme}.png`, fullPage: true });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await noSidewaysScroll(page)).toBe(true);
        expect(await accessibilityProblems(page)).toEqual([]);
      });

      test(`a 45-letter name, 999 rations and an empty pack break nothing (${size.width} px, ${scheme})`, async ({ page }) => {
        await page.setViewportSize({ width: size.width, height: size.height });
        await openPack(page, '&lr7=messy');
        await expect(page.getByRole('button', { name: /^Long weighted eel net of the drowned ferrymen/ })).toBeVisible();
        await expect(page.getByRole('region', { name: 'Backpack' }).getByText('×999')).toBeVisible();
        // Story 67 (review of PR 1053, finding 5): a long name wraps beside its weight at both widths, never cut. Every
        // name in the list shows all of its words: none overflows its box or ends in "…".
        const cut = await page.locator('.pack-tab-list .pack__name').evaluateAll((names) =>
          names.filter((n) => n.scrollWidth > n.clientWidth + 1 || getComputedStyle(n).textOverflow === 'ellipsis').map((n) => n.textContent),
        );
        expect(cut).toEqual([]);
        await page.screenshot({ path: `test-results/layout-screens/lr6-pack-tab-messy-${size.width}-${scheme}.png`, fullPage: true });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await noSidewaysScroll(page)).toBe(true);

        await page.goto('/layout.html?as=player&p1=packless');
        await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
        await openTab(page, 'Pack');
        await expect(page.getByText('Nothing carried yet.', { exact: true })).toBeVisible();
        await expect(page.getByRole('group', { name: 'Sort by' })).toHaveCount(0);
        await page.screenshot({ path: `test-results/layout-screens/lr6-pack-tab-empty-${size.width}-${scheme}.png`, fullPage: true });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await noSidewaysScroll(page)).toBe(true);
        expect(await accessibilityProblems(page)).toEqual([]);
      });
    }

    // Finding 6 of the review of PR 1053 (pt-29; 85-A1): a bow and two kinds of arrow in the quiver (?lr7=quiver). The kind
    // the bow fires reads "In use ✓", the other offers "Fire these"; a tap on it makes the bow fire those, with no toast
    // (a pick the screen shows, page 92 part 2, 92-7; #1338), and the marks swap. At both widths: no sideways scrolling,
    // 44 px targets, no serious accessibility problem.
    for (const size of SIZES) {
      test(`the quiver's kind in use and Fire these (${size.width} px, ${scheme})`, async ({ page }) => {
        await page.setViewportSize({ width: size.width, height: size.height });
        await openPack(page, '&lr7=quiver');
        const quiver = page.getByRole('region', { name: 'Quiver' });
        const heron = quiver.locator('.pack__item', { hasText: 'Heron-fletched arrows' });
        const silver = quiver.locator('.pack__item', { hasText: 'Silver-tipped arrows' });
        await expect(heron.locator('.pack__in-use')).toHaveText(/In use/);
        if (size.name === 'tablet') {
          // With the list's column at 1.15 to the tiles' 1 (ruling 15 of sitting C on PR 1053), "In use ✓" still stands
          // on the name's line (85-A1), not wrapped under it.
          const [name, inUse] = await Promise.all([heron.locator('.pack__name').first().boundingBox(), heron.locator('.pack__in-use').boundingBox()]);
          expect(Math.abs(inUse!.y + inUse!.height / 2 - (name!.y + name!.height / 2))).toBeLessThanOrEqual(name!.height / 2);
        }
        await expect(silver.locator('.pack__in-use')).toHaveCount(0);
        const fire = silver.getByRole('button', { name: 'Fire Silver-tipped arrows instead' });
        await expect(fire).toBeVisible();
        expect((await fire.boundingBox())!.height).toBeGreaterThanOrEqual(44);
        await page.screenshot({ path: `test-results/layout-screens/lr6-quiver-in-use-${size.width}-${scheme}.png`, fullPage: true });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await noSidewaysScroll(page)).toBe(true);
        expect(await accessibilityProblems(page)).toEqual([]);
        await fire.click();
        await expect(silver.locator('.pack__in-use')).toHaveText(/In use/);
        await expect(heron.getByRole('button', { name: 'Fire Heron-fletched arrows instead' })).toBeVisible();
        await expect(page.locator('.toast')).toHaveCount(0);
      });
    }

    // Purpose (ruling 15 of sitting C on PR 1053; 85-A1): on a tablet the list's column is wider than the tiles', about
    // 1.15 to 1, and no rule stands between the two columns.
    test(`on a tablet the list is wider than the tiles, with no rule between (${scheme})`, async ({ page }) => {
      await page.setViewportSize({ width: 1180, height: 820 });
      await openPack(page);
      const [list, aside] = await Promise.all([page.locator('.player--pack > .player__pane').first().boundingBox(), page.locator('.player--pack > .player__aside:not([hidden])').boundingBox()]);
      const ratio = list!.width / aside!.width;
      expect(ratio).toBeGreaterThan(1.1);
      expect(ratio).toBeLessThan(1.2);
      expect(await page.locator('.player--pack > .player__aside:not([hidden])').evaluate((el) => getComputedStyle(el).borderLeftStyle)).toBe('none');
    });

    test(`on a tablet the tiles scroll with the list, as one page (${scheme})`, async ({ page }) => {
      await page.setViewportSize({ width: 1180, height: 600 });
      await openPack(page, '&lr7=messy');
      const tiles = page.getByRole('group', { name: 'Pack at a glance' });
      const list = page.locator('.pack__list');
      // Neither column is sticky, and neither scrolls inside itself.
      for (const column of [tiles, list]) {
        expect(await column.evaluate((el) => {
          for (let node: Element | null = el; node && node !== document.body; node = node.parentElement) {
            const style = getComputedStyle(node);
            if (style.position === 'sticky' || ['auto', 'scroll'].includes(style.overflowY)) return `${node.className}`;
          }
          return null;
        })).toBeNull();
      }
      const tilesBefore = (await tiles.boundingBox())!;
      const listBefore = (await list.boundingBox())!;
      await page.evaluate(() => window.scrollBy(0, 200));
      await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
      const moved = await page.evaluate(() => window.scrollY);
      const tilesAfter = (await tiles.boundingBox())!;
      const listAfter = (await list.boundingBox())!;
      // The list and the tiles moved up together, by the page's scroll.
      expect(Math.abs(listBefore.y - listAfter.y - moved)).toBeLessThanOrEqual(1);
      expect(Math.abs(tilesBefore.y - tilesAfter.y - moved)).toBeLessThanOrEqual(1);
      await page.screenshot({ path: `test-results/layout-screens/ps-scroll-1-pack-scrolled-${scheme}.png` });
    });
  });
}
