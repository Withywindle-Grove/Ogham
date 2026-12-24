// A creature's own hit points in an encounter (#2010; docs/design/rulings/creature-hit-points-2026-12-23.md, chp-1 to
// chp-6; the pictures creature-hit-points-*, the panel's chosen by Francis 2026-12-23) and two groups of one creature (#2096),
// in a real browser on the layout page's invented wreck (`&details=1&ownHp=1`). What it checks, in plain words:
//   1. Location (97-G12): crabs the pack gives in two entries are one box, "Mud crab ×3", with "9, 4, 4"; the eels that the
//      pack marks apart are two boxes.
//   2. The panel (97-G13): the same one box with "9, 4, 4", and a box for the one group of eels that was picked.
//   3. Everywhere: a long row of numbers wraps inside its box; nothing runs past the screen, no target under 44 px, no
//      serious accessibility problem; at 1180 and 375 px, light and dark.
// Named pictures go to test-results/layout-screens for sitting C.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

async function openLocation(page: Page, ownHp: string) {
  await page.goto(`/layout.html?as=gm&placePage=wreck&details=1&session=running&check=table&ownHp=${ownHp}`);
  await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
  await expect(page.locator('.place-page__name')).toBeVisible();
  await expect(page.getByText('Opening…')).toHaveCount(0);
  await page.getByRole('button', { name: 'Encounter', exact: true }).click();
  const sheet = page.getByRole('dialog', { name: 'Encounter' });
  await sheet.getByRole('button', { name: 'Location' }).click();
  await expect(sheet.getByRole('checkbox', { name: /^Mud crab/ })).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  return sheet;
}

for (const { width, height } of [{ width: 1180, height: 820 }, { width: 375, height: 812 }]) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`A creature's own hit points (${width} px, ${scheme})`, () => {
      test.use({ viewport: { width, height }, colorScheme: scheme, reducedMotion: 'reduce' });
      const shot = (page: Page, name: string) => page.screenshot({ path: `test-results/layout-screens/${name}-${width}-${scheme}.png` });

      // Purposes 1, 2 and 3 (chp-1, chp-2; #2096).
      test('one box with each number, and a box for each marked group', async ({ page }) => {
        const sheet = await openLocation(page, '1');
        const crabs = sheet.getByRole('checkbox', { name: /^Mud crab/ });
        await expect(crabs).toHaveCount(1);
        await expect(crabs).toContainText('×3');
        await expect(crabs).toContainText('9, 4, 4');
        const eels = sheet.getByRole('checkbox', { name: /^Eel/ });
        await expect(eels).toHaveCount(2);
        await crabs.scrollIntoViewIfNeeded();
        await shot(page, 'chp-location');
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page, '[role="dialog"]')).toEqual([]);
        await crabs.click();
        await eels.nth(1).click();
        await expect(sheet.getByRole('checkbox', { checked: true })).toHaveCount(2);
        await sheet.getByRole('button', { name: 'Start encounter' }).click();
        await expect(page.getByRole('dialog', { name: 'Surprise' })).toBeVisible();
        await page.keyboard.press('Escape');
        const panel = page.locator('.encounter-stage__panel');
        const boxes = panel.locator('.creature-box');
        await expect(boxes).toHaveCount(2);
        await expect(boxes.nth(0)).toContainText('×3');
        await expect(boxes.nth(0)).toContainText('9, 4, 4');
        await boxes.nth(1).scrollIntoViewIfNeeded();
        await shot(page, 'chp-panel');
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });

      // Purpose 3: 31 crabs, each with its number: the row wraps in its box, on the sheet and on the panel.
      test('a long row of numbers wraps in its box', async ({ page }) => {
        const sheet = await openLocation(page, 'messy');
        const crabs = sheet.getByRole('checkbox', { name: /^Mud crab/ });
        await expect(crabs).toContainText('9, 104, 104');
        await shot(page, 'chp-location-long');
        expect(await layoutProblems(page)).toEqual([]);
        await crabs.click();
        await sheet.getByRole('button', { name: 'Start encounter' }).click();
        await page.keyboard.press('Escape');
        const box = page.locator('.encounter-stage__panel .creature-box');
        await expect(box).toContainText('9, 104, 104');
        expect(await box.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
        await box.scrollIntoViewIfNeeded();
        await shot(page, 'chp-panel-long');
        expect(await layoutProblems(page)).toEqual([]);
      });
    });
  }
}
