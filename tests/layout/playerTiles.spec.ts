// The Player tab's tiles and head band (LA-T4, #900; la-5, la-11; page 79, 79-11 and 79-7 B1, approved 2026-12-09), in
// a real browser on the layout page (`?as=player&p1=…`, src/testing/layoutP1Character.ts). What it checks, in plain
// words, in light and dark:
//   1. On a landscape tablet the head is one band across both columns, and both columns start level under it (from
//      mpa2, #1168, mpd-3: the notices box has left the band for the bar's Notices button).
//   2. The left column is a four-column grid, 12 px apart: hit points two columns wide beside AC and Attack stacked,
//      the weapon in hand across, the light and the level side by side, then At hand, in that order.
//   3. On a phone: the head, then the notices box on its own row, then the tiles two across (hit points across, AC
//      and Attack side by side), no band.
//   4. The states keep inside the screen at 1180 and 375 px: no weapon in hand and 0 hit points (`bare`), no light at
//      all and 999 of 999 (`packless`), Down with a long name (`messy&down=1`): no sideways scroll, nothing cut, every
//      target 44 px, each saved as a picture for the status text.
//   5. At 1180 px landscape, for a two-figure character ("11 of 16"), the − and + stand on the figure's row, at its
//      right and inside the tile, each 44 px or more (Francis, sitting C, 11 Dec 2026; #900's flag, 79-11).
//   6. At 1024 px landscape the hit points tile takes three fifths of the row (Armour class and Attack the rest), so the
//      − and + stand on the figure's row, at its right and inside the tile, each 44 px or more (mpa-6, #1170, frame
//      89-R3); saved as a picture for the status text.
//   7. The weapon in hand's Attack carries its icon at the left of its word, on one line, still 44 px high and 88 px
//      wide, on a tablet and a phone (the stacked button's Beside variant; sitting C). The light's tile has no Refill
//      of its own any more: it is a row in the ring's pop-up (lsc-4, #1325).
//   8. On an upright 820 px tablet, where the halves already hold "11 of 16" and both buttons, the hit points tile stays
//      half the vitals' width, as 79-11 draws it, and the − and + stand on the figure's row, at its right, inside the
//      tile (the share applies only where the halves do not hold the row; review of round 3, B1); saved as a picture.
//   9. At 1024 px, 999 of 999 (`packless`) is too wide for the share: the − and + go under the figure, inside the tile,
//      each 44 px or more, the figure not cut (mpa-6, #1170); saved as a picture.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { layoutProblems } from './checks.ts';

const PHONE = { width: 375, height: 812 };
const TABLET = { width: 1180, height: 820 };
const TABLET_SMALL = { width: 1024, height: 768 };
const TABLET_UPRIGHT = { width: 820, height: 1180 };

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
    test('on a tablet the head is one band, and the columns start level under it', async ({ page }) => {
      await page.setViewportSize(TABLET);
      await openPlayer(page, '1', theme);
      const band = await boxOf(page, '.player__band');
      const head = await boxOf(page, '.player__band .player-head');
      expect(head.y).toBeGreaterThanOrEqual(band.y - 0.5);
      // From mpa2 (#1168, mpd-3) the notices box has left the band: the bar's Notices button holds the notices.
      await expect(page.locator('.notices-box')).toHaveCount(0);
      await expect(page.locator('.top-row--menu-bar .notices-button')).toBeVisible();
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

    // Purpose 5.
    test("at 1180 px the − and + stand on the hit points figure's row, at its right, each a 44 px target", async ({ page }) => {
      await page.setViewportSize(TABLET);
      await openPlayer(page, '1', theme);
      const tile = await boxOf(page, '.vitals__hp');
      const figure = await boxOf(page, '.vitals__hp .hp-box__figure');
      const steps = page.locator('.vitals__hp .hp-box__step');
      await expect(steps).toHaveCount(2);
      for (const step of await steps.all()) {
        const box = (await step.boundingBox())!;
        expect(box.y).toBeGreaterThanOrEqual(figure.y - 0.5);
        expect(box.y).toBeLessThan(figure.y + figure.height);
        expect(box.x).toBeGreaterThanOrEqual(figure.x + figure.width - 0.5);
        expect(box.x + box.width).toBeLessThanOrEqual(tile.x + tile.width + 0.5);
        expect(box.width).toBeGreaterThanOrEqual(44);
        expect(box.height).toBeGreaterThanOrEqual(44);
      }
      expect(await layoutProblems(page)).toEqual([]);
    });

    // Purpose 6.
    test("at 1024 px the hit points tile takes three fifths of the row, the − and + on the figure's row", async ({ page }) => {
      await page.setViewportSize(TABLET_SMALL);
      await openPlayer(page, '1', theme);
      const vitals = await boxOf(page, '.vitals__tiles');
      const tile = await boxOf(page, '.vitals__hp');
      const ac = (await page.locator('.vitals__tiles > .tile').nth(1).boundingBox())!;
      // Hit points' two columns take three fifths of the four columns' width (the 36 px of gaps aside), AC the rest.
      expect(Math.abs(tile.width - ((vitals.width - 36) * 3) / 5 - 12)).toBeLessThanOrEqual(1);
      expect(tile.width).toBeGreaterThan(ac.width * 1.4);
      const figure = await boxOf(page, '.vitals__hp .hp-box__figure');
      const steps = page.locator('.vitals__hp .hp-box__step');
      await expect(steps).toHaveCount(2);
      for (const step of await steps.all()) {
        const box = (await step.boundingBox())!;
        expect(box.y).toBeGreaterThanOrEqual(figure.y - 0.5);
        expect(box.y).toBeLessThan(figure.y + figure.height);
        expect(box.x).toBeGreaterThanOrEqual(figure.x + figure.width - 0.5);
        expect(box.x + box.width).toBeLessThanOrEqual(tile.x + tile.width + 0.5);
        expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
      }
      await page.screenshot({ path: `test-results/layout-screens/la5-player-tablet-1024-${theme}.png` });
      expect(await layoutProblems(page)).toEqual([]);
    });

    // Purpose 9.
    test("at 1024 px 999 of 999 puts the − and + under the figure, inside the tile, nothing cut", async ({ page }) => {
      await page.setViewportSize(TABLET_SMALL);
      await openPlayer(page, 'packless', theme);
      const tile = await boxOf(page, '.vitals__hp');
      const figure = await boxOf(page, '.vitals__hp .hp-box__figure');
      await expect(page.locator('.vitals__hp .hp-box__figure')).toContainText('999');
      expect(figure.x + figure.width).toBeLessThanOrEqual(tile.x + tile.width + 0.5);
      const steps = page.locator('.vitals__hp .hp-box__step');
      await expect(steps).toHaveCount(2);
      for (const step of await steps.all()) {
        const box = (await step.boundingBox())!;
        expect(box.y).toBeGreaterThanOrEqual(figure.y + figure.height - 0.5);
        expect(box.x + box.width).toBeLessThanOrEqual(tile.x + tile.width + 0.5);
        expect(box.y + box.height).toBeLessThanOrEqual(tile.y + tile.height + 0.5);
        expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
      }
      await page.screenshot({ path: `test-results/layout-screens/mpa4-999-tablet-1024-${theme}.png` });
      expect(await layoutProblems(page)).toEqual([]);
    });

    // Purpose 8.
    test("at 820 px upright the hit points tile stays half the vitals, the − and + on the figure's row", async ({ page }) => {
      await page.setViewportSize(TABLET_UPRIGHT);
      await openPlayer(page, '1', theme);
      const vitals = await boxOf(page, '.vitals__tiles');
      const tile = await boxOf(page, '.vitals__hp');
      // Two of four equal columns and the 12 px between them: half the row less half a gap.
      expect(Math.abs(tile.width - (vitals.width - 12) / 2)).toBeLessThanOrEqual(1);
      const figure = await boxOf(page, '.vitals__hp .hp-box__figure');
      const steps = page.locator('.vitals__hp .hp-box__step');
      await expect(steps).toHaveCount(2);
      for (const step of await steps.all()) {
        const box = (await step.boundingBox())!;
        expect(box.y).toBeGreaterThanOrEqual(figure.y - 0.5);
        expect(box.y).toBeLessThan(figure.y + figure.height);
        expect(box.x).toBeGreaterThanOrEqual(figure.x + figure.width - 0.5);
        expect(box.x + box.width).toBeLessThanOrEqual(tile.x + tile.width + 0.5);
        expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
      }
      await page.screenshot({ path: `test-results/layout-screens/la5-player-tablet-820-${theme}.png` });
      expect(await layoutProblems(page)).toEqual([]);
    });

    // Purpose 7.
    for (const [size, viewport] of [['tablet', TABLET], ['phone', PHONE]] as const) {
      test(`the weapon's Attack carries its icon at the left of the word, one line; the light's tile has no Refill (${size})`, async ({ page }) => {
        await page.setViewportSize(viewport);
        await openPlayer(page, '1', theme);
        const attack = page.locator('.player-tiles__in-hand').getByRole('button', { name: /^Attack with / });
        await expect(page.locator('.player-tiles__light').getByRole('button', { name: 'Refill' })).toHaveCount(0);
        for (const button of [attack]) {
          await expect(button).toHaveClass(/stacked-button--beside/);
          const icon = (await button.locator('svg').boundingBox())!;
          const word = (await button.locator('span').first().boundingBox())!;
          const box = (await button.boundingBox())!;
          expect(icon.x + icon.width).toBeLessThanOrEqual(word.x + 0.5);
          // One line: the icon and the word share the button's middle.
          expect(Math.abs(icon.y + icon.height / 2 - (word.y + word.height / 2))).toBeLessThanOrEqual(2);
          expect(box.height).toBeGreaterThanOrEqual(44);
          expect(box.width).toBeGreaterThanOrEqual(88);
        }
        expect(await layoutProblems(page)).toEqual([]);
      });
    }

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
