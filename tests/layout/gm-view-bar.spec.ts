// PR 1182 review, finding 7 (#1168, #1169; rulings mpd-1, mpd-3, mpd-6; frames 89-D1 and 89-D5, approved 2026-12-11):
// the GM's view of a player's sheet on a tablet held upright (820 px) and sideways (1180 px), light and dark, on P1's
// Brannoch (Sam's) (layout.html?as=gm&p1=finish). Purposes, in plain words:
//   1. The view's Menu bar holds ≡, then "‹ Players", then Notices on the left, the character's name in the middle and
//      ✉ alone at the right; "‹ Players" goes back to the Players list. Nothing runs off the page. The 820 pictures go to
//      test-results/layout-screens (gm-view-bar-820-<scheme>.png) for sitting C; gm-view-popups.spec.ts draws the
//      1180 ones (gm-view-bar-1180-<scheme>.png).
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { layoutProblems } from './checks.ts';
import { openTab } from './playerTabs.ts';

async function openView(page: Page, width: number, height: number, scheme: 'light' | 'dark') {
  await page.emulateMedia({ colorScheme: scheme });
  await page.setViewportSize({ width, height });
  await page.goto('/layout.html?as=gm&p1=finish');
  await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
  await openTab(page, 'Players');
  await page.getByRole('button', { name: "View Brannoch Fenward’s sheet" }).click();
  await expect(page.getByRole('region', { name: 'Vitals' })).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

for (const size of [
  { width: 820, height: 1180 },
  { width: 1180, height: 820 },
]) {
  for (const scheme of ['light', 'dark'] as const) {
    test(`1. the view's Menu bar: ≡, ‹ Players, Notices, the name, ✉ (${size.width}, ${scheme})`, async ({ page }) => {
      await openView(page, size.width, size.height, scheme);
      const bar = page.locator('.top-row--menu-bar');
      const menu = (await bar.getByRole('button', { name: 'Menu' }).boundingBox())!;
      const back = (await bar.getByRole('button', { name: '‹ Players' }).boundingBox())!;
      const notices = (await bar.getByRole('button', { name: /^Notices/ }).boundingBox())!;
      const title = (await bar.locator('.top-row__title').boundingBox())!;
      const messages = (await bar.getByRole('button', { name: /^Messages/ }).boundingBox())!;
      expect(menu.x).toBeLessThan(back.x);
      expect(back.x).toBeLessThan(notices.x);
      expect(notices.x + notices.width).toBeLessThanOrEqual(title.x + 0.5);
      expect(title.x + title.width).toBeLessThanOrEqual(messages.x + 0.5);
      await expect(bar.locator('.top-row__title')).toContainText('Brannoch');
      expect(await layoutProblems(page)).toEqual([]);
      // gm-view-popups.spec.ts draws the 1180 picture under the same name; this spec adds the 820 one.
      if (size.width === 820) await page.screenshot({ path: `test-results/layout-screens/gm-view-bar-820-${scheme}.png`, fullPage: false });
      await bar.getByRole('button', { name: '‹ Players' }).click();
      await expect(page.getByRole('heading', { name: 'Players and characters' })).toBeVisible();
    });
  }
}
