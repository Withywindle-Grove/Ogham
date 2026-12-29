// The player's "!" (spec docs/specs/notices-for-the-gm.md, ticket #1335; page 92, frames 92-11 and 92-P4), on the
// layout page as a player: The Weary Causeway with a torch to light and no light lit (`torch=1`: "No light" stands), and
// The Wet Road with the weather due (a roll the GM asks for now). What it checks, in plain words:
//   * on the new Player tab (page 99; `?new=player`) the "!" stands last at the right of the bar, after ⋯, with no ✉ there
//     (99-P1, 99-Q2);
//   * 1180 px: the "!" is a 44 px circle in the danger colour while something is
//     urgent, named "Urgent, N waiting"; the Player tab's head holds no "No light" (the columns start level);
//   * a tap opens the Urgent pop-up in the middle (92-11): "Urgent", "N waiting" and ✕ in its head, each item's source
//     line ("Your light", "The GM asks") over its words and its action;
//   * 375 px: the "!" stands in the phone's top row, and the pop-up is the whole screen (92-P4): every button
//     44 px, nothing scrolls sideways;
//   * in light and dark, axe finds no problem.
// Named pictures go to test-results/layout-screens for sitting C.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, allOf, layoutProblems } from './checks.ts';

async function open(page: Page, url: string, campaign: RegExp) {
  await page.goto(url);
  await page.getByRole('button', { name: campaign }).click();
  await expect(page.getByRole('region', { name: 'Vitals' })).toBeVisible();
  await expect(page.getByText('Opening…')).toHaveCount(0);
  await page.evaluate(() => document.fonts.ready);
}

const urgent = (page: Page) => page.getByRole('button', { name: /^Urgent, / });

/** The colour `--danger` resolves to on this page. */
const dangerColour = (page: Page) =>
  page.evaluate(() => {
    const probe = document.createElement('span');
    probe.style.color = 'var(--danger)';
    document.body.append(probe);
    const colour = getComputedStyle(probe).color;
    probe.remove();
    return colour;
  });

for (const scheme of ['light', 'dark'] as const) {
  test.describe(`the player's "!" (1180 px, ${scheme})`, () => {
    test.use({ viewport: { width: 1180, height: 820 }, colorScheme: scheme });

    // Purpose (92-11, 99-P1): the "!" right of ⋯, 44 px, in the danger colour with "No light" standing; no "No light" in
    // the head.
    test('the Menu bar with the "!" on, and no "No light" beside the portrait', async ({ page }) => {
      await open(page, '/layout.html?as=player&new=player&torch=1', /The Weary Causeway/);
      const bar = page.locator('.top-row--menu-bar');
      const mark = bar.getByRole('button', { name: /^Urgent, / });
      await expect(mark).toHaveAccessibleName('Urgent, 1 waiting');
      const box = (await mark.boundingBox())!;
      expect(box.width).toBeGreaterThanOrEqual(43.5);
      expect(box.height).toBeGreaterThanOrEqual(43.5);
      const options = (await bar.getByRole('button', { name: 'Character options' }).boundingBox())!;
      expect(options.x + options.width).toBeLessThanOrEqual(box.x + 0.5);
      await expect(bar.getByRole('button', { name: /^Messages/ })).toHaveCount(0);
      expect(await mark.evaluate((el) => getComputedStyle(el).backgroundColor)).toBe(await dangerColour(page));
      await expect(page.locator('.player-head').getByText('No light')).toHaveCount(0);
      await expect(page.locator('.notice-strip')).toHaveCount(0);
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page, '.top-row--menu-bar')).toEqual([]);
      await page.screenshot({ path: `test-results/layout-screens/1335-92-11-bar-1180-${scheme}.png` });
    });

    // Purpose (92-11): the pop-up in the middle, its head, and the "No light" item with its source line and its light.
    test('the Urgent pop-up with "No light"', async ({ page }) => {
      await open(page, '/layout.html?as=player&new=player&torch=1', /The Weary Causeway/);
      await urgent(page).click();
      const pop = page.getByRole('dialog', { name: 'Urgent' });
      await expect(pop.locator('.waiting-pop__count')).toHaveText('1 waiting');
      const item = pop.getByRole('region', { name: 'Your light' });
      await expect(item.locator('.waiting-pop__source')).toHaveText('Your light');
      await expect(item.getByText('No light', { exact: true })).toBeVisible();
      await expect(item.getByRole('button', { name: /^Light a .+ \(\d+ left\)$/ })).toBeVisible();
      const b = (await pop.boundingBox())!;
      expect(Math.abs(b.x + b.width / 2 - 1180 / 2)).toBeLessThanOrEqual(2);
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page, '[role="dialog"]')).toEqual([]);
      await page.screenshot({ path: `test-results/layout-screens/1335-92-11-no-light-1180-${scheme}.png` });
    });

    // Purpose (92-11): a roll the GM asks for now is behind the "!" under "The GM asks", with its box and Enter roll.
    test('the Urgent pop-up with the weather roll', async ({ page }) => {
      await open(page, '/layout.html?as=player&new=player', /The Wet Road/);
      await urgent(page).click();
      const pop = page.getByRole('dialog', { name: 'Urgent' });
      const item = pop.getByRole('region', { name: 'The GM asks' });
      await expect(item.getByLabel(/^Roll 1d6 for the weather/)).toBeVisible();
      await expect(item.getByRole('button', { name: 'Enter roll' })).toBeVisible();
      // One roll, one look (#2452): its title and its button keep the book's face here too.
      for (const part of [item.locator('.weather-roll-title'), item.getByRole('button', { name: 'Enter roll' })]) await expect(part).toHaveCSS('font-family', /Bitter/);
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page, '[role="dialog"]')).toEqual([]);
      await page.screenshot({ path: `test-results/layout-screens/1335-92-11-roll-1180-${scheme}.png` });
    });
  });

  test.describe(`the player's "!" (375 px, ${scheme})`, () => {
    test.use({ viewport: { width: 375, height: 812 }, colorScheme: scheme });

    // Purpose (92-P4, 99-Q2): the "!" in the phone's top row after ⋯; its pop-up the whole screen, 44 px buttons, no
    // sideways scroll.
    test('the phone: the "!" after ⋯, the pop-up the whole screen', async ({ page }) => {
      await open(page, '/layout.html?as=player&new=player&torch=1', /The Weary Causeway/);
      const mark = urgent(page);
      await expect(mark).toHaveAccessibleName('Urgent, 1 waiting');
      const box = (await mark.boundingBox())!;
      const row = page.locator('.top-row').first();
      const options = (await row.getByRole('button', { name: 'Character options' }).boundingBox())!;
      expect(options.x + options.width).toBeLessThanOrEqual(box.x + 0.5);
      await expect(row.getByRole('button', { name: /^Messages/ })).toHaveCount(0);
      expect(box.height).toBeGreaterThanOrEqual(43.5);
      await mark.click();
      const pop = page.getByRole('dialog', { name: 'Urgent' });
      await expect(pop.getByRole('region', { name: 'Your light' })).toBeVisible();
      const b = (await pop.boundingBox())!;
      expect(b.width).toBeGreaterThanOrEqual(374);
      for (const button of await allOf(pop.getByRole('button'), { atLeast: 2 })) expect((await button.boundingBox())!.height).toBeGreaterThanOrEqual(43.5);
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page, '[role="dialog"]')).toEqual([]);
      await page.screenshot({ path: `test-results/layout-screens/1335-92-P4-urgent-375-${scheme}.png` });
    });
  });
}
