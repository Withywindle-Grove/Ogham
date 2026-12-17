// LR-4 (#1025): the load bar everywhere (M1, pt-43) and the Player tab's Load tile (page 85, frames 85-M and 85-N,
// approved 2026-12-10). Purposes, in plain words:
//   1. On the Player tab the Load tile shows the M1 load bar: one block a level, the load the dark fill, and under it
//      "260 of 1,200, Laden at 450" (85-N, its middle dot a comma by words rule 11), at 1180 and 375 px, light and dark, with a 44 px tap and nothing sideways.
//   2. With a 45-letter name, and with 999 things over the most, the tile still fits a 375 px phone; over the most the
//      bar is full in the warning colour and the words say it.
//   3. On the Pack tab the load bar names each level under its block, the one the load is in bold (85-A1's tile), and
//      every block is visible in both modes.
// Each run saves a picture of the frame it builds into layout-screens, for the pull request's side-by-side.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';
import { openTab } from './playerTabs.ts';
import { openFullSheetFromMenu } from './fullSheetMenu.ts';

const SIZES = [
  { name: 'tablet', width: 1180, height: 820 },
  { name: 'phone', width: 375, height: 812 },
] as const;
const SCHEMES = ['light', 'dark'] as const;

async function openPlayer(page: Page, flag: string) {
  await page.goto(`/layout.html?as=player&p1=${flag}`);
  await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
  await expect(page.getByRole('region', { name: 'Movement' })).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

async function openPack(page: Page) {
  await page.goto('/layout.html?as=player&stash=1');
  await page.getByRole('button', { name: /The Drowned Marches/ }).click();
  await openTab(page, 'Pack');
  // The Pack tab's own load, its Load tile (LR-6; the Player tab stays mounted, hidden, with its own).
  await expect(page.locator('.pack-tiles__load:visible .load-bar').first()).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

const noSidewaysScroll = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);

/** Each block's own box: drawn, with some width and its 14 px height. */
async function blocksDrawn(page: Page, scope: string) {
  const boxes = await page.locator(`${scope} .load-bar__block`).evaluateAll((els) => els.map((el) => el.getBoundingClientRect()).map((b) => ({ w: b.width, h: b.height })));
  expect(boxes.length).toBeGreaterThan(0);
  for (const b of boxes) {
    expect(b.w).toBeGreaterThan(0);
    expect(Math.round(b.h)).toBe(14);
  }
}

for (const scheme of SCHEMES) {
  test.describe(`the load bar (${scheme})`, () => {
    test.use({ colorScheme: scheme });

    for (const size of SIZES) {
      test(`85-N: the Player tab's Load tile takes the load bar (${size.name}, ${size.width} px, ${scheme})`, async ({ page }) => {
        await page.setViewportSize({ width: size.width, height: size.height });
        await openPlayer(page, '1');
        const movement = page.getByRole('region', { name: 'Movement' });
        await expect(movement.locator('.pack__tier')).toHaveText('Light');
        await expect(movement.locator('.load-bar')).toBeVisible();
        await blocksDrawn(page, 'section[aria-label="Movement"]');
        await expect(movement.locator('.load-bar__names')).toHaveCount(0);
        await expect(movement.locator('.pack__load > .auth__meta')).toHaveText('260 of 1,200, Laden at 450');
        expect((await movement.locator('.pack__tier').boundingBox())!.height).toBeGreaterThanOrEqual(44);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await noSidewaysScroll(page)).toBe(true);
        expect(await accessibilityProblems(page, 'section[aria-label="Movement"]')).toEqual([]);
        await movement.screenshot({ path: `test-results/layout-screens/85-N-load-tile-${size.name}-${scheme}.png` });
      });

      test(`85-M: the Pack tab's load bar names its levels (${size.name}, ${size.width} px, ${scheme})`, async ({ page }) => {
        await page.setViewportSize({ width: size.width, height: size.height });
        await openPack(page);
        const load = page.locator('.pack-tiles__load:visible').first();
        await blocksDrawn(page, '.pack-tiles__load:visible');
        const names = load.locator('.load-bar__name');
        expect(await names.count()).toBe(await load.locator('.load-bar__block').count());
        await expect(load.locator('.load-bar__name--on')).toHaveCount(1);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await noSidewaysScroll(page)).toBe(true);
        await load.screenshot({ path: `test-results/layout-screens/85-M-pack-load-bar-${size.name}-${scheme}.png` });
      });
    }

    // Finding 7 of the review of PR 1053: the full sheet's own page (CharacterSheet) draws the load as the M1 load bar
    // too (85-M): its blocks drawn, nothing sideways, and its own named picture for the side-by-side. The full sheet is its
    // own page on a phone only: on a tablet the menu has no "Full character sheet" row, and the sheet's rows, Movement
    // with its load included, stand in the Player tab (player-c12), which 85-N above draws at 1180 px.
    for (const size of SIZES.filter((s) => s.name === 'phone')) {
      test(`85-M: the full sheet's load takes the load bar (${size.name}, ${size.width} px, ${scheme})`, async ({ page }) => {
        await page.setViewportSize({ width: size.width, height: size.height });
        await openPlayer(page, '1');
        await openFullSheetFromMenu(page);
        const movement = page.locator('section[aria-label="Movement"]:visible').last();
        await expect(movement.locator('.load-bar')).toBeVisible();
        await blocksDrawn(page, 'section[aria-label="Movement"]:visible');
        expect(await layoutProblems(page)).toEqual([]);
        expect(await noSidewaysScroll(page)).toBe(true);
        await movement.screenshot({ path: `test-results/layout-screens/85-M-full-sheet-load-bar-${size.name}-${scheme}.png` });
      });
    }

    test(`a 45-letter name and 999 things over the most still fit 375 px (${scheme})`, async ({ page }) => {
      await page.setViewportSize({ width: SIZES[1].width, height: SIZES[1].height });
      for (const flag of ['messy', 'heavy']) {
        await openPlayer(page, flag);
        const movement = page.getByRole('region', { name: 'Movement' });
        await expect(movement.locator('.load-bar')).toBeVisible();
        expect(await layoutProblems(page)).toEqual([]);
        expect(await noSidewaysScroll(page)).toBe(true);
      }
      const movement = page.getByRole('region', { name: 'Movement' });
      await expect(movement.locator('.load-bar--over')).toBeVisible();
      await expect(movement.getByText('1,259 of 1,200', { exact: true })).toBeVisible();
      await movement.screenshot({ path: `test-results/layout-screens/85-N-load-tile-over-phone-${scheme}.png` });
    });
  });
}
