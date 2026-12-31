// The camp's refusal as the pop-up from the tapped button (page 92 part 2, frames 92-8 and 92-P3; ticket #1342), on the
// app's own Scene (The Reed Camp, as the GM), at a landscape tablet's width (1180) and a phone's (375), in both themes:
//   1. Cook's sheet, Cook with an empty pack: the real reason, "Nothing to cook in <cook>'s pack." (review of c6ad5cef,
//      nit 2; never "Pick what to cook first." while there is nothing to pick), stands beside Cook, pointing at it,
//      inside the margins, 44 px or taller; at 375 it takes the width between the margins; no toast shows; the layout
//      checks pass. Its picture stands beside frame 92-8 (tablet) and 92-P3's pop-up (phone).
//   2. A tap outside the sheet closes it alone, and the sheet stays open; a tap on the sheet's ✕ closes both (#2755).
// The frame's own words ("Only someone in the camp can cook.") are a player's with none of their characters in the
// camp; the layout page's camp has only the GM's view of it, where every camper is the GM's to move.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { layoutProblems } from './checks.ts';

const SIZES = [
  { width: 1180, height: 820 },
  { width: 375, height: 812 },
] as const;
const THEMES = ['light', 'dark'] as const;

async function openCook(page: Page, theme: string) {
  await page.emulateMedia({ colorScheme: theme === 'dark' ? 'dark' : 'light' });
  await page.goto('/layout.html?as=gm');
  await page.evaluate(() => document.fonts.ready);
  await page.getByRole('button', { name: /The Reed Camp/ }).click();
  const camp = page.locator('section.camp');
  await camp.getByRole('button', { name: 'Cook', exact: true }).click();
  const sheet = page.getByRole('dialog', { name: 'Cook' });
  await expect(sheet).toBeVisible();
  const cook = sheet.getByRole('button', { name: 'Cook', exact: true });
  await cook.scrollIntoViewIfNeeded();
  await cook.click();
  const tip = page.locator('body > .button-tip');
  await expect(tip).toBeVisible();
  return { sheet, cook, tip };
}

for (const size of SIZES) {
  for (const theme of THEMES) {
    test.describe(`the camp's refusal at ${size.width} px, ${theme}`, () => {
      test.use({ viewport: size });

      // Purpose 1: with an empty pack the refusal says so ("Nothing to cook in …'s pack."), stands beside the tapped
      // Cook, points at it, keeps inside the margins, is 44 px or taller, and no toast shows.
      test('Cook with an empty pack: the pop-up from Cook says the pack is empty, no toast', async ({ page }) => {
        const { cook, tip } = await openCook(page, theme);
        await expect(tip.getByRole('status')).toHaveText(/^Nothing to cook in .+ pack\.$/);
        await expect(page.locator('.toast')).toHaveCount(0);
        const at = (await tip.boundingBox())!;
        const button = (await cook.boundingBox())!;
        const side = await tip.getAttribute('data-side');
        if (side === 'above') expect(at.y + at.height).toBeLessThanOrEqual(button.y);
        else expect(at.y).toBeGreaterThanOrEqual(button.y + button.height);
        expect(at.height).toBeGreaterThanOrEqual(44);
        const gutter = await page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--gutter')));
        expect(at.x).toBeGreaterThanOrEqual(gutter - 0.5);
        expect(at.x + at.width).toBeLessThanOrEqual(size.width - gutter + 0.5);
        if (size.width < 700) expect(Math.round(at.width)).toBe(size.width - 2 * gutter);
        expect(await layoutProblems(page)).toEqual([]);
        await page.screenshot({ path: `test-results/layout-screens/1342-92-8-cook-refusal-${size.width}-${theme}.png` });
      });

      // Purpose 2: a tap on the dimmed page closes the pop-up alone, and Cook's sheet stays open; one tap on the sheet's
      // own ✕ closes the pop-up and the sheet (#2755).
      test('a tap outside closes it alone, and ✕ closes the sheet with it', async ({ page }) => {
        const { sheet, cook, tip } = await openCook(page, theme);
        await page.mouse.click(2, 2);
        await expect(tip).toHaveCount(0);
        await expect(sheet).toBeVisible();
        await cook.click();
        await expect(tip).toBeVisible();
        await sheet.getByRole('button', { name: 'Close' }).click();
        await expect(tip).toHaveCount(0);
        await expect(sheet).toHaveCount(0);
      });
    });
  }
}
