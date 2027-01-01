// The GM's dungeon map and its tile on a level that the app draws (#1864; docs/specs/crosshatch-maps.md, CM4; 98-1 and 98-4
// of december/98; the map page and the door's pop-up as approved on 29 Dec 2026), in a real browser on the layout page's
// invented cellars (src/testing/drawnMapLayout.tsx). In plain words:
//   1. 98-1, 98-P1: the drawing fills the frame, with the marker, the plan, the numbers, the S and the doors on it; the key
//      is one raised tile with no line under its last row; Clear and Next turn are 56 px high; the words are in Bitter.
//   2. Players' view: the players' drawing, on a dark ground in both themes, with no number and no S.
//   3. The door's pop-up: its state a red title of 24 px, its buttons 56 px high.
//   4. Messy data: long names and a room 999, one room, a cave with three ways in, 100 by 100 squares, a level with no map.
//   5. 98-4: the tile shows the part round the marker at 24 px a square; on a first visit, the part round the room.
//   6. Everywhere: nothing runs past the screen, no target under 44 px, nothing too small (layoutProblems), and no serious
//      accessibility problem; at 1180, 1024, 1440 and 375 px, light and dark. Named pictures go to test-results/layout-screens.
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
const HARD = ['drawnLong', 'drawnOne', 'drawnWays', 'drawnLarge', 'drawnNone'] as const;
const PLAYERS_GROUND = 'rgb(60, 52, 43)';

async function pictured(page: Page, name: string) {
  await page.screenshot({ path: `test-results/layout-screens/${name}.png` });
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page)).toEqual([]);
}

async function openDrawn(page: Page, state: string): Promise<Locator> {
  await page.goto(`/layout.html?as=gm&bigMap=${state}`);
  const sheet = page.getByRole('dialog', { name: 'Dungeon map' });
  await sheet.waitFor();
  await page.evaluate(() => document.fonts.ready);
  if (state !== 'drawnNone') await expect(sheet.locator('.crosshatch__hatch path')).not.toHaveCount(0);
  return sheet;
}
const style = (of: Locator, property: string) => of.evaluate((el, name) => getComputedStyle(el).getPropertyValue(name), property);

for (const size of SIZES)
  for (const scheme of ['light', 'dark'] as const)
    test.describe(`a drawn level (${size.name}, ${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme, reducedMotion: 'reduce' });
      const phone = size.name === 'phone';
      const shot = (frame: string) => `${frame}-${size.name}-${scheme}`;

      // Purpose 1 (98-1, 98-P1; the page's new look).
      test('98-1, 98-P1: the map, its marks and the key', async ({ page }) => {
        const sheet = await openDrawn(page, 'drawn');
        await expect(sheet.locator('.big-map__img')).toHaveCount(0);
        await expect(sheet.locator('.gm-map__room')).toHaveCount(6);
        await expect(sheet.locator('.gm-map__secret')).toHaveCount(1);
        await expect(sheet.locator('.gm-map__line--now')).toHaveCount(1);
        await expect(sheet.getByRole('img', { name: /The party’s marker/ })).toBeVisible();
        // The level lies inside the frame.
        const [frame, level] = [await box(sheet.locator('.gm-map__frame')), await box(sheet.locator('.crosshatch'))];
        expect(level.x).toBeGreaterThanOrEqual(frame.x - 1);
        expect(level.x + level.width).toBeLessThanOrEqual(frame.x + frame.width + 1);
        const rows = sheet.locator('.gm-map__key .place-rows');
        expect(await style(rows, 'box-shadow')).not.toBe('none');
        expect(await style(rows.locator('.place-row').last(), 'border-bottom-width')).toBe('0px');
        expect(await style(rows.locator('.place-row').first(), 'border-bottom-width')).not.toBe('0px');
        for (const name of ['Clear', 'Next turn']) {
          const button = sheet.getByRole('button', { name });
          expect((await box(button)).height).toBeGreaterThanOrEqual(56);
          expect(await style(button, 'font-family')).toContain('Bitter');
        }
        for (const words of [rows, sheet.locator('.gm-map__feet'), sheet.getByText('Players’ view')]) expect(await style(words, 'font-family')).toContain('Bitter');
        await pictured(page, shot(phone ? '98-P1-drawn-map' : '98-1-drawn-map'));
      });

      // Purpose 2 (98-2's ground; hard rule 5).
      test('Players’ view: the players’ part on their dark ground', async ({ page }) => {
        const sheet = await openDrawn(page, 'drawn');
        await sheet.getByRole('switch', { name: 'Players’ view' }).press('Enter');
        await expect(sheet.locator('.crosshatch--players')).toBeVisible();
        await expect(sheet.locator('.gm-map__room, .gm-map__secret, .door-mark--secret')).toHaveCount(0);
        if (scheme === 'light') expect(await style(sheet.locator('.gm-map__frame'), 'background-color')).toBe(PLAYERS_GROUND);
        await pictured(page, shot('drawn-players-view'));
      });

      // Purpose 3 (the door's pop-up, approved 29 Dec 2026).
      test('the door’s pop-up on a drawn level', async ({ page }) => {
        const sheet = await openDrawn(page, 'drawn');
        await sheet.getByRole('button', { name: 'The door of Stair foot, open' }).press('Enter');
        const state = page.locator('.door-pop__state');
        await expect(state).toHaveText('Open');
        expect(await style(state, 'font-size')).toBe('24px');
        expect(await style(state, 'color')).not.toBe(await style(state.locator('.icon'), 'color'));
        for (const name of ['Stuck', 'Block']) expect((await box(page.getByRole('button', { name, exact: true }))).height).toBeGreaterThanOrEqual(56);
        await pictured(page, shot('drawn-door'));
      });

      // Purpose 4: the hard cases.
      for (const state of HARD)
        test(`${state}: messy data`, async ({ page }) => {
          const sheet = await openDrawn(page, state);
          if (state === 'drawnNone') await expect(sheet.getByText('This level has no map.')).toBeVisible();
          if (state === 'drawnLong') await expect(sheet.locator('.gm-map__room', { hasText: '999' })).toBeVisible();
          await pictured(page, shot(state));
          if (state !== 'drawnLarge') return;
          const scale = async () => parseInt(await sheet.locator('.gm-map__zoom').innerText(), 10);
          const fitted = await scale();
          for (let i = 0; i < 4; i += 1) await sheet.getByRole('button', { name: 'Zoom in' }).press('Enter');
          expect(await scale()).toBeGreaterThan(fitted * 2);
          await pictured(page, shot('drawnLarge-near'));
        });

      // Purpose 4: a stair to a level that has no map says why the way is not taken, and what to do.
      test('a stair to a level with no map', async ({ page }) => {
        const sheet = await openDrawn(page, 'drawnStair');
        await sheet.getByRole('button', { name: /Ground floor/ }).last().press('Enter');
        await expect(page.getByText('Ground floor has no map. Use Relocate to put the party there.')).toBeVisible();
        await pictured(page, shot('drawn-stair-no-map'));
      });

      // Purpose 5: the level's own page: the file that the pack names can still be added; a size that it leaves out is 5 ft.
      for (const [level, words] of [['file', 'This level’s map file'], ['feet', 'Feet in one square']] as const)
        test(`the page of a drawn level: ${words}`, async ({ page }) => {
          await page.goto(`/layout.html?as=gm&placePage=spot&session=running&check=none&dungeon=drawn&level=${level}`);
          await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
          await page.locator('.drawn-tile').waitFor(); // the page's first opening can take longer than an expect waits
          await expect(page.locator('.drawn-tile .crosshatch__hatch path')).not.toHaveCount(0);
          await expect(page.locator('.drawn-tile .gm-map__room')).toHaveCount(0); // shown whole, so small: a number would cover its room
          const row = page.getByText(words, { exact: true });
          await expect(row).toBeVisible();
          await expect(page.getByText(level === 'feet' ? 'This level’s map file' : 'Feet in one square')).toHaveCount(0);
          await row.scrollIntoViewIfNeeded();
          await pictured(page, shot(`drawn-level-${level}`));
        });

      // Purpose 5 (98-4): the marker holds its room's number, and the tile is drawn with no map file and no picture.
      for (const [visit, marker] of [['first', false], ['later', true]] as const)
        test(`98-4: the tile, on a ${visit} visit`, async ({ page }) => {
          await page.goto(`/layout.html?as=gm&placePage=spot&session=running&check=none&dungeon=drawn${marker ? '&marker=1' : ''}`);
          await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
          const tile = page.getByRole('button', { name: 'Cellar, the map: show the map whole' });
          await expect(tile.locator('.crosshatch__hatch path')).not.toHaveCount(0);
          await page.evaluate(() => document.fonts.ready);
          if (marker) await expect(tile.locator('.gm-map__marker')).toHaveText('2');
          else await expect(tile.locator('.gm-map__marker')).toHaveCount(0);
          // Room 2 is 6 squares wide: its number stands in the tile's middle.
          const [whole, number] = [await box(tile), await box(marker ? tile.locator('.gm-map__marker') : tile.locator('.gm-map__room', { hasText: '2' }))];
          expect(Math.abs(number.x + number.width / 2 - whole.x - whole.width / 2)).toBeLessThanOrEqual(2);
          expect(await tile.locator('.crosshatch').evaluate((svg) => svg.clientWidth / ((svg as SVGSVGElement).viewBox.baseVal.width / 40))).toBeCloseTo(24, 0);
          await expect(page.getByText('This level’s map file')).toHaveCount(0);
          await tile.scrollIntoViewIfNeeded();
          await pictured(page, shot(marker ? '98-4-drawn-tile' : '98-4-drawn-tile-first'));
          await tile.press('Enter');
          await expect(page.getByRole('dialog', { name: 'Dungeon map' }).locator('.crosshatch')).toBeVisible();
        });
    });
