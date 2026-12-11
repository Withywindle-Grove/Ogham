// The Player tab's tiles and head band (LA-T4, #900; la-5, la-11; page 79, 79-11 and 79-7 B1, approved 2026-12-09), in
// a real browser on the layout page (`?as=player&p1=…`, src/testing/layoutP1Character.ts). What it checks, in plain
// words, in light and dark:
//   1. On a landscape tablet the head and the notices box are one band across both columns, the head left, the box
//      right, and both columns start level under it.
//   2. The left column is a four-column grid, 12 px apart: hit points two columns wide beside AC and Attack stacked,
//      the weapon in hand across, the light and the level side by side, then At hand, in that order.
//   3. On a phone: the head, then the notices box on its own row, then the tiles two across (hit points across, AC
//      and Attack side by side), no band.
//   4. The states keep inside the screen at 1180 and 375 px: no weapon in hand and 0 hit points (`bare`), no light at
//      all and 999 of 999 (`packless`), Down with a long name (`messy&down=1`): no sideways scroll, nothing cut, every
//      target 44 px, each saved as a picture for the status text.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { layoutProblems } from './checks.ts';

const PHONE = { width: 375, height: 812 };
const TABLET = { width: 1180, height: 820 };

async function openPlayer(page: Page, p1: string, theme: 'light' | 'dark') {
  await page.emulateMedia({ colorScheme: theme });
  await page.goto(`/layout.html?as=player&p1=${p1}`);
  await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
  await expect(page.locator('.player-head')).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

const boxOf = async (page: Page, selector: string) => (await page.locator(selector).first().boundingBox())!;

for (const theme of ['light', 'dark'] as const) {
  test.describe(`the Player tab's tiles (${theme})`, () => {
    // Purpose 1.
    test('on a tablet the head and the notices box are one band, and the columns start level under it', async ({ page }) => {
      await page.setViewportSize(TABLET);
      await openPlayer(page, '1', theme);
      const band = await boxOf(page, '.player__band');
      const head = await boxOf(page, '.player__band .player-head');
      const notices = await boxOf(page, '.player__band .notices-box');
      expect(head.y).toBeGreaterThanOrEqual(band.y - 0.5);
      expect(notices.x).toBeGreaterThan(head.x);
      expect(notices.y + notices.height).toBeLessThanOrEqual(band.y + band.height + 0.5);
      await expect(page.locator('.player__right .player__notices')).toHaveCount(0);
      const hp = await boxOf(page, '.vitals__hp');
      const right = await boxOf(page, '.player__right .sheet__section');
      expect(hp.y).toBeGreaterThanOrEqual(band.y + band.height - 0.5);
      expect(right.y).toBeGreaterThanOrEqual(band.y + band.height - 0.5);
      await page.screenshot({ path: `test-results/layout-screens/la4-player-tablet-${theme}.png` });
      expect(await layoutProblems(page)).toEqual([]);
    });

    // Purpose 2.
    test('on a tablet the left column is the four-column grid in 79-11 order', async ({ page }) => {
      await page.setViewportSize(TABLET);
      await openPlayer(page, '1', theme);
      const grid = page.locator('.vitals__tiles');
      const cols = await grid.evaluate((el) => getComputedStyle(el).gridTemplateColumns.split(' ').length);
      expect(cols).toBe(4);
      expect(await grid.evaluate((el) => getComputedStyle(el).columnGap)).toBe('12px');
      const hp = await boxOf(page, '.vitals__hp');
      const tiles = page.locator('.vitals__tiles > .tile');
      const ac = (await tiles.nth(1).boundingBox())!;
      const attack = (await tiles.nth(2).boundingBox())!;
      // AC and Attack stacked beside the hit points, the three level at the top.
      expect(ac.x).toBeGreaterThan(hp.x + hp.width - 0.5);
      expect(Math.abs(ac.x - attack.x)).toBeLessThanOrEqual(1);
      expect(attack.y).toBeGreaterThan(ac.y + ac.height - 0.5);
      expect(Math.abs(ac.y - hp.y)).toBeLessThanOrEqual(1);
      // Then the weapon across, the light and the level side by side, then At hand.
      const weapon = await boxOf(page, '.player-tiles__in-hand');
      const light = await boxOf(page, '.player-tiles__light');
      const level = await boxOf(page, '.player-tiles__level');
      expect(weapon.y).toBeGreaterThanOrEqual(attack.y + attack.height - 0.5);
      expect(Math.abs(light.y - level.y)).toBeLessThanOrEqual(1);
      expect(level.x).toBeGreaterThan(light.x + light.width - 0.5);
      expect(light.y).toBeGreaterThanOrEqual(weapon.y + weapon.height - 0.5);
      const atHand = page.getByRole('region', { name: 'At hand' });
      if (await atHand.count()) expect((await atHand.boundingBox())!.y).toBeGreaterThanOrEqual(light.y + light.height - 0.5);
      expect(await layoutProblems(page)).toEqual([]);
    });

    // Purpose 3.
    test('on a phone the notices box has its own row under the head, and the tiles go two across', async ({ page }) => {
      await page.setViewportSize(PHONE);
      await openPlayer(page, '1', theme);
      await expect(page.locator('.player__band')).toHaveCount(0);
      const head = await boxOf(page, '.player-head');
      const notices = await boxOf(page, '.player__notices--phone .notices-box');
      const hp = await boxOf(page, '.vitals__hp');
      expect(notices.y).toBeGreaterThanOrEqual(head.y + head.height - 0.5);
      expect(hp.y).toBeGreaterThanOrEqual(notices.y + notices.height - 0.5);
      const grid = page.locator('.vitals__tiles');
      expect(await grid.evaluate((el) => getComputedStyle(el).gridTemplateColumns.split(' ').length)).toBe(2);
      const ac = (await page.locator('.vitals__tiles > .tile').nth(1).boundingBox())!;
      const attack = (await page.locator('.vitals__tiles > .tile').nth(2).boundingBox())!;
      expect(Math.abs(ac.y - attack.y)).toBeLessThanOrEqual(1);
      expect(hp.width).toBeGreaterThan(ac.width * 1.5);
      await page.screenshot({ path: `test-results/layout-screens/la4-player-phone-${theme}.png`, fullPage: true });
      expect(await layoutProblems(page)).toEqual([]);
    });

    // Purpose 4.
    for (const [state, p1] of [['no-weapon', 'bare'], ['no-light-999', 'packless'], ['down-long-name', 'messy&down=1']] as const) {
      for (const [size, viewport] of [['tablet', TABLET], ['phone', PHONE]] as const) {
        test(`${state} keeps inside the screen (${size})`, async ({ page }) => {
          await page.setViewportSize(viewport);
          await openPlayer(page, p1, theme);
          await expect(page.locator('.vitals__hp')).toBeVisible();
          await page.screenshot({ path: `test-results/layout-screens/la4-${state}-${size}-${theme}.png`, fullPage: size === 'phone' });
          expect(await layoutProblems(page)).toEqual([]);
        });
      }
    }
  });
}
