// The speed tile (lsc-5; docs/specs/light-speed-charge.md, "The speed tile"; page 91, frames 91-P (1180, 1024, 375),
// 91-S2, 91-S2s and 91-S2d, approved 2026-12-17; ticket #1323), on the shared P1-like character
// (`layout.html?as=player&new=player&p1=1`: 120 paces, 40 paces in a fight). The new Player tab has one Movement figure in
// place of the two boxes (page 99, 99-P1; playerPage.spec.ts, "the vitals, scores, saves and load stand as page 99 draws
// them"), so the two boxes are checked where they still stand, on the full sheet's own page. Purposes:
//   1. Movement holds two boxes side by side, "In a fight" then "Out of a fight", each its figure over "paces", the two
//      figures the same size, on an upright tablet (820) and a phone (375), light and dark.
//   2. Movement takes the whole row and Encumbrance goes under it, on both: the upright tablet's sheet has two columns,
//      each too narrow for the two side by side. (Side by side was the Player tab's; there Load is now a tile by the
//      level, 99-P1.)
//   3. The card stays a 44 px tap that opens how the speed is worked out; no text under 14 px, no sideways scroll, no
//      serious accessibility problem.
//   4. Messy figures (999 and 9,999, the gallery's Tile grid specimen) fit their boxes at 375 and on a tablet.
// Named pictures go to test-results/layout-screens for sitting C, beside 91-P.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';
import { openFullSheetFromMenu } from './fullSheetMenu.ts';

/** The widths with a full sheet's page of its own: held sideways, a tablet's menu has no row for it. */
const SIZES = [
  { name: 'tablet upright', width: 820, height: 1180 },
  { name: 'phone', width: 375, height: 812 },
] as const;
const SCHEMES = ['light', 'dark'] as const;
const shot = (name: string) => `test-results/layout-screens/${name}.png`;

async function openSheet(page: Page) {
  await page.goto('/layout.html?as=player&new=player&p1=1');
  await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
  await expect(page.locator('.player-page .page-movement')).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  await openFullSheetFromMenu(page);
  await expect(page.locator('section[aria-label="Movement"]:visible .sheet__speed').first()).toBeVisible();
}

const noSidewaysScroll = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);

for (const scheme of SCHEMES) {
  test.describe(`the speed tile (${scheme})`, () => {
    test.use({ colorScheme: scheme });

    for (const size of SIZES) {
      test(`the full sheet: two boxes, the same size figures, Encumbrance under them (${size.name}, ${size.width} px, ${scheme})`, async ({ page }) => {
        await page.setViewportSize({ width: size.width, height: size.height });
        await openSheet(page);
        const movement = page.locator('section[aria-label="Movement"]:visible');
        const speed = movement.getByRole('button', { name: /^Speed 120.*: how it's worked out$/ });

        // Purpose 1: the words, in order, and the boxes side by side with the same size figures.
        const boxes = speed.locator('.sheet__speed');
        await expect(boxes).toHaveText(['In a fight40paces', 'Out of a fight120paces']);
        const [fight, out] = [await boxes.nth(0).boundingBox(), await boxes.nth(1).boundingBox()];
        expect(Math.abs((fight?.y ?? 0) - (out?.y ?? 1))).toBeLessThan(1);
        expect(out!.x).toBeGreaterThan(fight!.x + fight!.width - 1);
        const sizes = await speed.locator('.sheet__speed-figure').evaluateAll((els) => els.map((el) => getComputedStyle(el).fontSize));
        expect(new Set(sizes).size).toBe(1);

        // Purpose 2: the load is under Movement, each card the whole row.
        const load = movement.locator('.sheet__pair-col').nth(1);
        const [moveCol, loadCol] = [await movement.locator('.sheet__pair-col').nth(0).boundingBox(), await load.boundingBox()];
        expect(loadCol!.y).toBeGreaterThanOrEqual(moveCol!.y + moveCol!.height - 1);
        expect(Math.abs(loadCol!.width - moveCol!.width)).toBeLessThan(1);

        // Purpose 3.
        expect((await speed.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await noSidewaysScroll(page)).toBe(true);
        expect(await accessibilityProblems(page, 'section[aria-label="Movement"]')).toEqual([]);
        await movement.screenshot({ path: shot(`lsc5-full-sheet-movement-${size.width}-${scheme}`) });

        // The tap still opens how the speed is worked out.
        await speed.click();
        await expect(page.getByRole('dialog')).toBeVisible();
      });
    }

    for (const width of [1180, 375]) {
      test(`messy figures, 999 and 9,999, fit their boxes (gallery, ${width} px, ${scheme})`, async ({ page }) => {
        await page.setViewportSize({ width, height: 820 });
        await page.goto('/gallery.html');
        await expect(page.getByRole('heading', { name: 'Component gallery' })).toBeVisible();
        await page.evaluate(() => document.fonts.ready);
        const messy = page.locator('#tile-grid .sheet__speeds').filter({ hasText: '9,999' });
        await expect(messy.locator('.sheet__speed-figure')).toHaveText(['999', '9,999']);
        // Purpose 4: no figure is wider than its box.
        const overflowing = await messy.locator('.sheet__speed').evaluateAll((els) => els.filter((el) => el.scrollWidth > el.clientWidth).length);
        expect(overflowing).toBe(0);
        // Nor does a figure or its unit break over two lines inside it.
        const broken = await messy
          .locator('.sheet__speed-figure, .sheet__speed-unit')
          .evaluateAll((els) => els.filter((el) => el.getBoundingClientRect().height > parseFloat(getComputedStyle(el).fontSize) * 1.6).length);
        expect(broken).toBe(0);
        expect(await noSidewaysScroll(page)).toBe(true);
        await messy.screenshot({ path: shot(`lsc5-91-S2s-messy-${width}-${scheme}`) });
      });
    }
  });
}
