// PR 1182 review, finding 7 (#1168, #1169; rulings mpd-1, mpd-3, mpd-6; frames 89-D1 and 89-D5, approved 2026-12-11):
// the GM's view of a player's sheet on a tablet held upright (820 px) and sideways (1180 px), light and dark, on P1's
// Brannoch (Sam's), on the new Player tab of page 99 (layout.html?as=gm&new=player&p1=finish). Purposes, in plain words:
//   1. The view's Menu bar holds ≡, then "‹ Players", then Notices on the left, the clock in the middle and ⋯ at the
//      right (99-G1); it shows no name of its own, for the band and the level tile name the character (ptb-27);
//      "‹ Players" goes back to the Players list. Nothing runs off the page. The 820 pictures go to
//      test-results/layout-screens (gm-view-bar-820-<scheme>.png) for sitting C; gm-view-popups.spec.ts draws the
//      1180 ones (gm-view-bar-1180-<scheme>.png).
//   2. While the sheet can't be read (PR 1182 delta review, Important 3; the harness's `&actors=live`), the view keeps
//      the same bar: ≡, then "‹ Players", then the name, every target at least 44 px, nothing cut, and "Try again"
//      below. Pictures: gm-view-bar-error-<width>-<scheme>.png.
//   Both: the "Sam's view of …" band sits 8 px (--space-2) under the bar's groups, never touching them (round 3).
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { layoutProblems } from './checks.ts';
import { openTab } from './playerTabs.ts';

async function openView(page: Page, width: number, height: number, scheme: 'light' | 'dark') {
  await page.emulateMedia({ colorScheme: scheme });
  await page.setViewportSize({ width, height });
  await page.goto('/layout.html?as=gm&new=player&p1=finish');
  await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
  await openTab(page, 'Players');
  await page.getByRole('button', { name: "View Brannoch Fenward’s sheet" }).click();
  await expect(page.locator('.player-page .level-tile')).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

// Review of PR 1182 round 3, Important 3: the "Sam's view of …" band never touches the Menu bar; a --space-2 (8 px)
// gap stands between the bar's groups and the band, loaded and can't-read alike.
async function bandGap(page: Page) {
  const groups = await page.locator('.top-row--menu-bar .top-row__group').all();
  let bottom = 0;
  for (const g of groups) {
    const b = await g.boundingBox();
    if (b) bottom = Math.max(bottom, b.y + b.height);
  }
  const band = (await page.locator('.top-row--menu-bar .view-band').boundingBox())!;
  return band.y - bottom;
}

for (const size of [
  { width: 820, height: 1180 },
  { width: 1180, height: 820 },
]) {
  for (const scheme of ['light', 'dark'] as const) {
    test(`1. the view's Menu bar: ≡, ‹ Players, Notices, the clock, ⋯ (${size.width}, ${scheme})`, async ({ page }) => {
      await openView(page, size.width, size.height, scheme);
      const bar = page.locator('.top-row--menu-bar');
      const menu = (await bar.getByRole('button', { name: 'Menu' }).boundingBox())!;
      const back = (await bar.getByRole('button', { name: '‹ Players' }).boundingBox())!;
      const notices = (await bar.getByRole('button', { name: /^Notices/ }).boundingBox())!;
      const clock = (await bar.getByRole('img', { name: 'Night, 00:20' }).boundingBox())!;
      const options = (await bar.getByRole('button', { name: 'Character options' }).boundingBox())!;
      expect(menu.x).toBeLessThan(back.x);
      expect(back.x).toBeLessThan(notices.x);
      expect(notices.x + notices.width).toBeLessThanOrEqual(clock.x + 0.5);
      expect(clock.x + clock.width).toBeLessThanOrEqual(options.x + 0.5);
      // The bar shows no name of its own (ptb-27): the band says whose page it is, and the page names the character.
      await expect(bar.locator('.top-row__title')).toHaveCount(0);
      await expect(bar.locator('.view-band')).toContainText('Sam’s view of Brannoch Fenward');
      await expect(page.locator('.player-page .level-tile')).toContainText('Brannoch Fenward');
      expect(await bandGap(page)).toBeGreaterThanOrEqual(7.5);
      expect(await bandGap(page)).toBeLessThanOrEqual(8.5);
      expect(await layoutProblems(page)).toEqual([]);
      // gm-view-popups.spec.ts draws the 1180 picture under the same name; this spec adds the 820 one.
      if (size.width === 820) await page.screenshot({ path: `test-results/layout-screens/gm-view-bar-820-${scheme}.png`, fullPage: false });
      await bar.getByRole('button', { name: '‹ Players' }).click();
      await expect(page.getByRole('heading', { name: 'Players and characters' })).toBeVisible();
    });

    test(`2. the view's Menu bar while the sheet can't be read: ≡, ‹ Players, the name; Try again (${size.width}, ${scheme})`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme });
      await page.setViewportSize(size);
      await page.goto('/layout.html?as=gm&new=player&p1=finish&actors=live');
      await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
      await openTab(page, 'Players');
      const view = page.getByRole('button', { name: "View Brannoch Fenward’s sheet" });
      await expect(view).toBeVisible();
      await page.evaluate(() => {
        (window as unknown as { harnessActors?: string }).harnessActors = 'fail';
      });
      await view.click();
      await expect(page.getByRole('alert')).toContainText('Couldn’t load');
      await page.evaluate(() => document.fonts.ready);
      const bar = page.locator('.top-row--menu-bar');
      const menu = (await bar.getByRole('button', { name: 'Menu' }).boundingBox())!;
      const back = (await bar.getByRole('button', { name: '‹ Players' }).boundingBox())!;
      const title = (await bar.locator('.top-row__title').boundingBox())!;
      const again = (await page.getByRole('button', { name: 'Try again' }).boundingBox())!;
      expect(menu.x).toBeLessThan(back.x);
      expect(back.x + back.width).toBeLessThanOrEqual(title.x + 0.5);
      await expect(bar.locator('.top-row__title')).toContainText('Brannoch');
      for (const target of [menu, back, again]) {
        expect(target.width).toBeGreaterThanOrEqual(43.5);
        expect(target.height).toBeGreaterThanOrEqual(43.5);
      }
      expect(await bandGap(page)).toBeGreaterThanOrEqual(7.5);
      expect(await bandGap(page)).toBeLessThanOrEqual(8.5);
      expect(await layoutProblems(page)).toEqual([]);
      await page.screenshot({ path: `test-results/layout-screens/gm-view-bar-error-${size.width}-${scheme}.png`, fullPage: false });
    });
  }
}
