// Batch D of plan dec-14-player-audit-fixes, row 3 (page 38 of december, frame 38-3, approved 2026-11-24): a long name
// no longer squeezes the bar. From mpa2 (#1168; ruling mpd-1, frames 89-D1 and 89-D3, approved 2026-12-11) a tablet,
// upright or sideways, has the Menu bar.
// (3a to 3h were of the Player tab's own bar and head, gone with #1850: the name is on the level's tile, ptb-27.)
// Purpose, a plain sentence:
//   3i. From the Player tab (page 99, approved 2026-12-22), whose bar has no name: the new Pack page's bar (page 100,
//       `new=pack`) holds no name either, and keeps its 44 px targets; the heading and the portrait's label say the
//       whole name; the Scene's bar holds no name.
//   In light and dark, with the shared checks (no sideways scroll, 44 px targets, nothing under 14 px).
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { layoutProblems } from './checks.ts';
import { openTab } from './playerTabs.ts';
import { P1_LONG_NAME } from '../../src/testing/layoutP1Character.ts';

const UPRIGHT = { width: 820, height: 1180 };
const NARROW_TABLET = { width: 600, height: 960 };
const SIDEWAYS = { width: 1180, height: 820 };
const TABLETS = [UPRIGHT, NARROW_TABLET, SIDEWAYS] as const;

const bar = (page: Page) => page.locator('.top-row--menu-bar');
const barTitle = (page: Page) => page.locator('.top-row__title').first();

for (const scheme of ['light', 'dark'] as const) {
  test.describe(`a long name and the bar (${scheme})`, () => {
    test.use({ colorScheme: scheme });

    for (const size of TABLETS) {
      test(`tablet ${size.width}×${size.height}, long name, from the Player tab: the Pack tab's bar and the Scene's hold no name, and the Pack's portrait says it whole (${scheme})`, async ({ page }) => {
        // 3i.
        await page.setViewportSize(size);
        await page.goto('/layout.html?as=player&new=pack&p1=messy');
        await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
        await expect(page.locator('.player-page .score-row').first()).toBeVisible();
        await page.evaluate(() => document.fonts.ready);
        await expect(barTitle(page)).toHaveCount(0);
        await openTab(page, 'Pack');
        await expect(page.getByRole('heading', { level: 1, name: `${P1_LONG_NAME}’s pack` })).toHaveCount(1);
        await expect(barTitle(page)).toHaveCount(0);
        for (const name of ['Menu', /^Notices/, 'Character options']) {
          const box = (await bar(page).getByRole('button', { name }).first().boundingBox())!;
          expect(box.width).toBeGreaterThanOrEqual(44);
          expect(box.height).toBeGreaterThanOrEqual(44);
          expect(box.x + box.width).toBeLessThanOrEqual(size.width);
        }
        // Who the pack is of: the portrait's label has the whole name.
        await expect(page.getByRole('button', { name: `${P1_LONG_NAME}, open the Player tab` })).toBeVisible();
        expect(await layoutProblems(page)).toEqual([]);
        await openTab(page, 'Scene');
        await expect(bar(page).locator('.scene-bar__date')).toBeVisible();
        await expect(barTitle(page)).toHaveCount(0);
        expect(await layoutProblems(page)).toEqual([]);
      });
    }
  });
}
