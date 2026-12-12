// #842 (SP4, one builder of rule sources; Francis, 9 Dec: "Each pack's own, everywhere"): its two visible changes, in
// a real browser on the layout page. Purposes:
//   Rules for this campaign lists a pack's own presets even when another pack's rules set of the same id wins the
//   stack (`&presets=lost`: River Rules' presets, Fen Rules' rules set above it).
//   Set-up's step 3 names a rule's book by its title, never its code (`&titled=1`: River Rules' "rr" is "The
//   Ferryman's Book").
//   At 375 px and on a tablet held sideways (1180 px), light: nothing scrolls sideways, every tap is 44 px, axe finds no
//   serious problem. Saves `test-results/layout-screens/rule-sources-presets-*.png` and `rule-sources-titled-*.png`.
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';
import { openTab } from './playerTabs.ts';

/** The checks, then the picture of the part, in a window as tall as it needs. */
async function picture(page: Page, part: Locator, name: string) {
  await page.evaluate(() => document.fonts.ready);
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page)).toEqual([]);
  const size = page.viewportSize()!;
  await page.setViewportSize({ width: size.width, height: 2400 });
  await part.screenshot({ path: `test-results/layout-screens/rule-sources-${name}-${size.width}.png` });
  await page.setViewportSize(size);
}

for (const size of [
  { width: 375, height: 812 },
  { width: 1180, height: 820 },
]) {
  test.describe(`one builder of rule sources (${size.width} px, light)`, () => {
    test.use({ viewport: size, colorScheme: 'light' });

    test("Rules for this campaign: a pack's presets when its rules set loses the stack", async ({ page }) => {
      await page.addInitScript(() => localStorage.setItem('grimoire.navCollapsed', 'yes'));
      await page.goto('/layout.html?as=gm&presets=lost');
      await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
      await openTab(page, 'Rules');
      await page.getByRole('button', { name: 'Optional rules, 1 changed' }).click();
      await page.getByRole('button', { name: 'Change rules for this campaign' }).click();
      const presets = page.getByRole('group', { name: 'Presets' });
      await expect(presets.getByRole('button', { name: 'Gentle river' })).toBeVisible();
      await expect(presets.getByRole('button', { name: 'Hard river' })).toBeVisible();
      await picture(page, page.locator('.campaign-rules').first(), 'presets');
    });

    test("set-up's step 3: a rule's book named by its title", async ({ page }) => {
      await page.goto('/layout.html?as=gm&titled=1');
      await page.getByRole('button', { name: '+ Start a new campaign (as GM)' }).click();
      await page.getByLabel('Campaign name').fill('The Lantern Road');
      await page.getByRole('button', { name: 'Next: setting rules' }).click();
      await page.getByRole('checkbox', { name: 'Pick River Rules' }).click();
      await page.getByRole('button', { name: 'Next', exact: true }).click();
      await expect(page.getByText(/The Ferryman’s Book, p\. 12/).first()).toBeVisible();
      await expect(page.getByText(/\brr p\. 12/)).toHaveCount(0);
      await picture(page, page.locator('main').first(), 'titled');
    });
  });
}
