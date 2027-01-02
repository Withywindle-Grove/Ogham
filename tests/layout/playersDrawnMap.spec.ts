// A player's map and map tile on a level that the app draws (#1865; docs/specs/crosshatch-maps.md, CM5; 98-2, 98-3 and 98-5
// of december/98, approved 22 Dec 2026; the phone's 98-P2 by Claude), in a real browser on the layout page's invented
// cellars (src/testing/drawnMapLayout.tsx). In plain words:
//   1. 98-5: the tile is the part round the group's own marker, at 24 px a square, on the players' dark ground.
//   2. 98-2, 98-P2: the map is the drawing on that ground in both themes, with the marker and no dark laid over squares; no
//      number and no S, here as on a picture (sfm-3).
//   3. 98-3: after "the whole level" the map is whole and nothing marks the room that was left out.
//   4. While no drawing is there the tile and the map wait, with nothing drawn.
//   5. Messy data: a long name, one room, a cave with three ways in, 100 by 100 squares.
//   6. Everywhere: nothing runs past the screen, no target under 44 px (layoutProblems), and no serious accessibility problem;
//      at 1180, 1024, 1440 and 375 px, light and dark. Named pictures go to test-results/layout-screens.
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';
import { box } from './gmMap.ts';

const SIZES = [
  { name: 'tablet', width: 1180, height: 820 },
  { name: 'tablet-1024', width: 1024, height: 768 },
  { name: 'pc', width: 1440, height: 900 },
  { name: 'phone', width: 375, height: 812 },
] as const;
const HARD = ['Long', 'One', 'Ways', 'Large'] as const;
/** The players' ground: dark in both themes. */
const GROUND = { light: 'rgb(60, 52, 43)', dark: 'rgb(31, 27, 22)' } as const;

const style = (of: Locator, property: string) => of.evaluate((el, name) => getComputedStyle(el).getPropertyValue(name), property);
const tileOf = (page: Page) => page.getByRole('region', { name: 'The map' }).getByRole('button');

async function pictured(page: Page, name: string) {
  await page.screenshot({ path: `test-results/layout-screens/${name}.png` });
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page)).toEqual([]);
}
async function openScene(page: Page, state: string): Promise<Locator> {
  await page.goto(`/layout.html?as=gm&bigMap=drawnPlayers${state}`);
  const tile = tileOf(page);
  await tile.waitFor();
  await page.evaluate(() => document.fonts.ready);
  return tile;
}
async function openMap(page: Page, state: string): Promise<Locator> {
  await (await openScene(page, state)).click();
  const map = page.getByRole('dialog', { name: 'Dungeon map' });
  await map.waitFor();
  if (state !== 'Wait') await expect(map.locator('.crosshatch__hatch path')).not.toHaveCount(0);
  return map;
}

for (const size of SIZES)
  for (const scheme of ['light', 'dark'] as const)
    test.describe(`a player's drawn level (${size.name}, ${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme, reducedMotion: 'reduce' });
      const phone = size.name === 'phone';
      const shot = (frame: string) => `${frame}-${size.name}-${scheme}`;

      // Purpose 1 (98-5).
      test('98-5: the tile shows the part round their own marker', async ({ page }) => {
        const tile = await openScene(page, '');
        await expect(tile.locator('.crosshatch--players .crosshatch__hatch path')).not.toHaveCount(0);
        await expect(tile.locator('.gm-map__room, .door-mark--secret')).toHaveCount(0);
        expect(await style(tile, 'background-color')).toBe(GROUND[scheme]);
        const [frame, marker] = [await box(tile), await box(tile.locator('.gm-map__marker--own'))];
        expect(Math.abs(marker.x + marker.width / 2 - (frame.x + frame.width / 2))).toBeLessThanOrEqual(2);
        expect(Math.abs(marker.y + marker.height / 2 - (frame.y + frame.height / 2))).toBeLessThanOrEqual(2);
        await pictured(page, shot('98-5-players-tile'));
      });

      // Purpose 1, on the Player tab (99-P1, 99-Q2): the same tile at the portrait's height.
      test('the Player tab’s tile shows that part too', async ({ page }) => {
        const tile = await openScene(page, 'Tab');
        await expect(tile.locator('.crosshatch--players .crosshatch__hatch path')).not.toHaveCount(0);
        await expect(tile.locator('.gm-map__marker--own')).toBeVisible();
        expect(await style(tile, 'background-color')).toBe(GROUND[scheme]);
        await pictured(page, shot('players-drawn-tab'));
      });

      // Purpose 2 (98-2, 98-P2).
      test('98-2, 98-P2: the map is what was sent, on the dark ground', async ({ page }) => {
        const map = await openMap(page, '');
        await expect(map.locator('.crosshatch--players')).toBeVisible();
        await expect(map.locator('.big-map__img, .big-map__dim, .gm-map__room, .gm-map__secret, .door-mark--secret')).toHaveCount(0);
        await expect(map.getByRole('img', { name: /^The party’s marker/ })).toBeVisible();
        expect(await style(map.locator('.gm-map__frame'), 'background-color')).toBe(GROUND[scheme]);
        await pictured(page, shot(phone ? '98-P2-players-map' : '98-2-players-map'));
      });

      // Purpose 3 (98-3; hard rule 5).
      test('98-3: the whole level, with no mark of the room left out', async ({ page }) => {
        const map = await openMap(page, 'Whole');
        await expect(map.locator('.big-map__dim, .gm-map__room, .door-mark--secret')).toHaveCount(0);
        expect(await map.innerText()).not.toMatch(/whole|hidden|secret|found/i);
        await pictured(page, shot('98-3-players-whole'));
      });

      // Purpose 4 (HO-1).
      test('waits while no drawing is there', async ({ page }) => {
        const map = await openMap(page, 'Wait');
        await expect(page.locator('.crosshatch')).toHaveCount(0);
        await expect(map.getByRole('img', { name: /marker/ })).toHaveCount(0);
        await pictured(page, shot('players-drawn-wait'));
      });

      // Purpose 5: the hard cases.
      for (const state of HARD)
        test(`${state}: messy data`, async ({ page }) => {
          const map = await openMap(page, state);
          await expect(map.getByRole('img', { name: /^The party’s marker/ })).toBeVisible();
          await pictured(page, shot(`players-drawn-${state.toLowerCase()}`));
        });
    });
