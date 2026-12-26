// The review fixes of notices-for-the-gm (review of dfbc55be, Important 7 and 8), in a real browser on the layout page.
// What it checks, in plain words:
//   * "A new version is ready" (#1340, table 92-T): with a version held (`appUpdate=held`), the GM's Notices pop-up holds
//     its item with Reload, and on the new Player tab (page 99; `?new=player`) the top row's Notices counts it, "1 new", at
//     both sizes, and its pop-up holds it once, "A new version is ready." (one full stop) with Reload;
//   * the GM's light item (92-5): Wren's rushlight with two turns left (`lights=low`) is behind the GM's "!", "Rushlight:
//     Wren’s goes out next turn", with Got it;
//   * the quiet "Saved" stands beside the Setting rules heading (⚑ 11), on one line with it at a tablet, inside the
//     screen at 375 px;
//   * nothing scrolls sideways and axe finds no serious problem.
// At 1180 light and 375 dark. Named pictures go to test-results/layout-screens for sitting C.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';
import { openTab } from './playerTabs.ts';

const SIZES = [
  { name: 'tablet', width: 1180, height: 820, scheme: 'light' },
  { name: 'phone', width: 375, height: 812, scheme: 'dark' },
] as const;

async function openGmScene(page: Page, flags: string) {
  await page.goto(`/layout.html?as=gm&placePage=spot&session=running&${flags}`);
  await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
  await expect(page.locator('.place-page__name')).toBeVisible();
  await expect(page.getByText('Opening…')).toHaveCount(0);
  await page.evaluate(() => document.fonts.ready);
}

for (const size of SIZES) {
  test.describe(`notices review fixes (${size.width} px, ${size.scheme})`, () => {
    test.use({ viewport: { width: size.width, height: size.height }, colorScheme: size.scheme });

    // Purpose (Important 7; #1340, 92-T): a held version is an item in the GM's Notices with Reload, not a toast.
    test('"A new version is ready" in the GM’s Notices, with Reload', async ({ page }) => {
      await openGmScene(page, 'appUpdate=held');
      await page.getByRole('button', { name: /^Notices, \d+ waiting$/ }).first().click();
      const popUp = page.getByRole('dialog', { name: 'Notices' });
      await expect(popUp).toBeVisible();
      const item = popUp.getByRole('region', { name: 'A new version is ready' });
      await expect(item.getByRole('heading', { name: 'A new version is ready' })).toBeVisible();
      await expect(item.getByRole('button', { name: 'Reload' })).toBeVisible();
      await expect(page.locator('.toast')).toHaveCount(0);
      await item.scrollIntoViewIfNeeded();
      await page.screenshot({ path: `test-results/layout-screens/nfg-rf-app-update-gm-${size.width}-${size.scheme}.png` });
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page, '[role="dialog"]')).toEqual([]);
    });

    // Purpose (Important 7; #1340, 92-T, nit: one full stop): the player's Notices, in the top row at both sizes (99-P1,
    // 99-Q2), counts the held version and holds it as its one notice with Reload.
    test('"A new version is ready" in the player’s Notices, with Reload', async ({ page }) => {
      await page.goto('/layout.html?as=player&new=player&appUpdate=held');
      await page.getByRole('button', { name: /The Drowned Marches/ }).click();
      await expect(page.getByRole('region', { name: 'Vitals' })).toBeVisible();
      await expect(page.getByText('Opening…')).toHaveCount(0);
      const door = page.locator('.top-row').getByRole('button', { name: 'Notices, 1 new' });
      await expect(door).toBeVisible();
      await expect(page.locator('.toast')).toHaveCount(0);
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page)).toEqual([]);
      await door.click();
      const popUp = page.getByRole('dialog', { name: 'Notices' });
      await expect(popUp.getByText('A new version is ready.', { exact: true })).toBeVisible();
      const reload = popUp.getByRole('button', { name: 'Reload' });
      await expect(reload).toHaveCount(1);
      expect((await reload.boundingBox())!.height).toBeGreaterThanOrEqual(43.5);
      await page.screenshot({ path: `test-results/layout-screens/nfg-rf-app-update-player-${size.width}-${size.scheme}.png` });
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page, '[role="dialog"]')).toEqual([]);
    });

    // Purpose (Important 7, Important 1; 92-5): a light with two turns left is the GM's urgent item "… goes out next
    // turn", with Got it, from its time left.
    test('the GM’s light item behind the "!"', async ({ page }) => {
      await openGmScene(page, 'lights=low');
      await page.getByRole('button', { name: /^Urgent, [1-9]\d* waiting$/ }).first().click();
      const popUp = page.getByRole('dialog', { name: 'Urgent' });
      await expect(popUp).toBeVisible();
      const item = popUp.getByRole('region', { name: 'Rushlight: Wren of the Lantern Wardens’ goes out next turn' });
      await expect(item.getByRole('button', { name: 'Got it, Rushlight: Wren of the Lantern Wardens’ goes out next turn' })).toBeVisible();
      const got = (await item.getByRole('button', { name: /^Got it/ }).boundingBox())!;
      expect(got.height).toBeGreaterThanOrEqual(43.5);
      await page.screenshot({ path: `test-results/layout-screens/nfg-rf-92-5-light-item-${size.width}-${size.scheme}.png` });
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page, '[role="dialog"]')).toEqual([]);
    });

    // Purpose (Important 8, ⚑ 11): the quiet "Saved" is beside the Setting rules heading, on its line at a tablet and
    // inside the screen at 375 px. The word is put in its status here (a save needs a second pack in the library,
    // which the layout page has not); the place is the screen's own, which src/app/smoke.test.tsx shows after a save.
    test('the quiet "Saved" beside the Setting rules heading', async ({ page }) => {
      await page.goto('/layout.html?as=gm');
      await page.getByRole('button', { name: /The Drowned Marches/ }).click();
      await openTab(page, 'Rules');
      const head = page.locator('.setting-rules .quiet-saved__head');
      await expect(head.getByRole('heading', { name: 'Setting rules' })).toBeVisible();
      const saved = head.locator('.quiet-saved');
      await saved.evaluate((el) => (el.textContent = 'Saved'));
      await head.scrollIntoViewIfNeeded();
      const m = await saved.evaluate((el) => {
        const own = el.getBoundingClientRect();
        const heading = el.closest('.quiet-saved__head')!.querySelector('h2')!.getBoundingClientRect();
        return { right: own.right, sameLine: own.left >= heading.right && own.top < heading.bottom };
      });
      expect(m.right).toBeLessThanOrEqual(size.width);
      if (size.name === 'tablet') expect(m.sameLine, 'Saved on the heading’s line').toBe(true);
      await page.screenshot({ path: `test-results/layout-screens/nfg-rf-setting-rules-saved-${size.width}-${size.scheme}.png` });
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page)).toEqual([]);
    });
  });
}
