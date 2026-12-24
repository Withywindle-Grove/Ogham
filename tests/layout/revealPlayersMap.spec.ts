// The eyes and the Players' view on the GM's dungeon map (#1792; spec scene-build, SB20; pts-22, pts-25; 97-G60), and the
// players' map (dungeon-maps DM6; #959; frame 82-6 of december/82), in a real browser on the layout page's invented Gull
// Tower (`?bigMap=plain|secrets`, `?playersMap=plain|long`, src/testing/bigMapLayout.tsx). What it checks, in plain words:
//   1. An eye on a row of the key shows that room to the players at once, and a second tap hides it; no list and no
//      toast. A tap on the eye of a room that the party explored changes nothing, and a pop-up says why.
//   2. The Players' view switch draws the map as players see it: the rest dark, no number, no S, no plan; the foot says
//      how to move the party again.
//   3. 97-P31: the players' map card opens the players' map: the levels they know as buttons, the fog dark, the marker,
//      no key and no foot (a line to suggest: playersMapLine.spec.ts).
//   4. Everywhere: nothing runs past the screen, no target under 44 px, nothing too small (layoutProblems), and no
//      serious accessibility problem; at 1180 × 820 and 375 px, light and dark; a long level name and a long place.
//   5. #1785 (pts-22): the eye at the top shows the whole level but for the room behind the unfound secret door. On a
//      level with a hidden way in only, the eye stays shut and a pop-up says why.
// Named pictures go to test-results/layout-screens for the pull request's pictures beside the frames.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, allOf, layoutProblems } from './checks.ts';
import { box, groundFloor, openGmMap } from './gmMap.ts';

const SIZES = [
  { name: 'tablet', width: 1180, height: 820 },
  { name: 'phone', width: 375, height: 812 },
] as const;
const SCHEMES = ['light', 'dark'] as const;

async function openPlayers(page: Page, state: string) {
  await page.route('https://files.example/**', (route) => route.fulfill({ contentType: 'image/svg+xml', body: groundFloor() }));
  await page.goto(`/layout.html?as=gm&playersMap=${state}`);
  await page.locator('main').waitFor();
  await page.evaluate(() => document.fonts.ready);
}

async function checked(page: Page) {
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page)).toEqual([]);
}

const LEVEL_EYE = 'This level shown to the players';

for (const size of SIZES) {
  for (const scheme of SCHEMES) {
    test.describe(`the eyes and the players' map (${size.name}, ${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme, reducedMotion: 'reduce' });

      // Purpose 1 (pts-25): a room's eye, open and shut again, and the eye that explains.
      test('97-G60: an eye shows a room at once, and hides it again', async ({ page }) => {
        const sheet = await openGmMap(page, 'plain');
        const store = sheet.getByRole('switch', { name: 'Store shown to the players' });
        await store.click();
        await expect(store).toHaveAttribute('aria-checked', 'true');
        await expect(sheet.getByRole('switch', { name: LEVEL_EYE })).toHaveAttribute('aria-checked', 'false');
        await expect(page.getByRole('dialog')).toHaveCount(1);
        await expect(page.getByText(/^Shown to the players/)).toHaveCount(0);
        // Its glow is drawn whole: the box that scrolls ends 4 px or more past the eye.
        const scrolls = await box(sheet.locator(size.name === 'phone' ? '.gm-map__scroll' : '.gm-map__key'));
        const eye = await box(store);
        expect(scrolls.x + scrolls.width - (eye.x + eye.width)).toBeGreaterThanOrEqual(4);
        await page.screenshot({ path: `test-results/layout-screens/1792-room-shown-${size.name}-${scheme}.png` });
        await store.click();
        await expect(store).toHaveAttribute('aria-checked', 'false');
        const hall = sheet.getByRole('switch', { name: 'Gate hall shown to the players' });
        await hall.click();
        await expect(page.getByText('What the party explored stays shown.')).toBeVisible();
        await expect(hall).toHaveAttribute('aria-checked', 'true');
        await checked(page);
        await page.screenshot({ path: `test-results/layout-screens/1792-eye-explains-${size.name}-${scheme}.png` });
      });

      // Purpose 5 (#1785, pts-22): the whole level leaves the cistern behind the unfound secret door dark in the Players'
      // view. This page makes no players' copy, so the view falls back to the dark here; with a copy it shows the map's
      // own rock (#1816, playersCopyRock.spec.ts).
      test('1785: the whole level without the room behind a secret door', async ({ page }) => {
        const sheet = await openGmMap(page, 'plain');
        const eye = sheet.getByRole('switch', { name: LEVEL_EYE });
        await eye.click();
        await expect(eye).toHaveAttribute('aria-checked', 'true');
        await expect(sheet.getByRole('switch', { name: 'Store shown to the players' })).toHaveAttribute('aria-checked', 'true');
        await expect(sheet.getByRole('switch', { name: 'Cistern shown to the players' })).toHaveAttribute('aria-checked', 'false');
        await sheet.getByRole('switch', { name: 'Players’ view' }).click();
        const dim = sheet.locator('.big-map__dim--dark');
        await expect(dim).toHaveCount(1);
        // Whether the middle of a square is dark: the cistern (4, 3) is, the store (16, 4) and the corridor (10, 8) aren't.
        const dark = await dim.evaluate((el, squares) => {
          const shape = el as SVGGeometryElement;
          return squares.map(([x, y]) => shape.isPointInFill(new DOMPoint(x! * 50 + 25, y! * 50 + 25)));
        }, [[4, 3], [16, 4], [10, 8]]);
        expect(dark).toEqual([true, false, false]);
        await checked(page);
        await page.screenshot({ path: `test-results/layout-screens/1785-whole-level-players-view-${size.name}-${scheme}.png` });
      });

      // Purpose 5 (#1785): a level that only a hidden way enters is not shown whole, and the pop-up says why.
      test('1785: why a level can’t be shown whole', async ({ page }) => {
        const sheet = await openGmMap(page, 'secrets');
        await sheet.getByRole('group', { name: 'Levels' }).getByRole('button', { name: 'Cellar' }).click();
        const eye = sheet.getByRole('switch', { name: LEVEL_EYE });
        await eye.click();
        await expect(page.getByText('No open way into Cellar is known. Show its rooms one by one, or put the party on it first.')).toBeVisible();
        await expect(eye).toHaveAttribute('aria-checked', 'false');
        await checked(page);
        await page.screenshot({ path: `test-results/layout-screens/1785-level-eye-why-${size.name}-${scheme}.png` });
      });

      // Purpose 2 (82-2 P): the Players' view.
      test("the Players' view", async ({ page }) => {
        const sheet = await openGmMap(page, 'plain');
        const toggle = sheet.getByRole('switch', { name: 'Players’ view' });
        await expect(toggle).toHaveAttribute('aria-checked', 'false');
        expect((await box(toggle)).height).toBeGreaterThanOrEqual(44);
        await toggle.click();
        await expect(sheet.getByText('Players’ view: switch it off to move the party.')).toBeVisible();
        await expect(sheet.locator('.big-map__dim--dark')).toHaveCount(1);
        await expect(sheet.locator('.door-mark--secret')).toHaveCount(0);
        await expect(sheet.locator('.gm-map__marks text')).toHaveCount(0);
        await expect(sheet.locator('.gm-map__line')).toHaveCount(0);
        await expect(sheet.getByRole('img', { name: 'The party’s marker', exact: true })).toBeVisible();
        await checked(page);
        await page.screenshot({ path: `test-results/layout-screens/1792-players-view-${size.name}-${scheme}.png` });
      });

      // Purpose 3 (97-P31, 97-Q14): the players' map, with no line on it.
      for (const state of ['plain', 'long'] as const) {
        test(`97-P31: the players' map (${state})`, async ({ page }) => {
          await openPlayers(page, state);
          const card = page.getByRole('button', { name: /the map: show the map whole/ });
          await card.click();
          const dialog = page.getByRole('dialog', { name: 'Dungeon map' });
          const levels = dialog.getByRole('group', { name: 'Levels' });
          await expect(levels.getByRole('button')).toHaveCount(2);
          // Players were never shown these levels' places, so they read "Level N" (dmr-7; review of PR 972, finding 3).
          await expect(levels.getByRole('button', { name: 'Level 1' })).toBeVisible();
          await expect(dialog.locator('.big-map__dim--dark')).toHaveCount(1);
          await expect(dialog.getByRole('img', { name: 'The party’s marker' })).toBeVisible();
          await expect(dialog.getByRole('button', { name: 'Key' })).toHaveCount(0);
          await expect(dialog.locator('.gm-map__foot')).toHaveCount(0);
          for (const target of await allOf(dialog.getByRole('button'), { atLeast: 4 })) expect((await box(target)).height).toBeGreaterThanOrEqual(44);
          await checked(page);
          const name = state === 'long' ? 'players-map-long' : size.name === 'phone' ? '97-Q14-players-map' : '97-P31-players-map';
          await page.screenshot({ path: `test-results/layout-screens/${name}-${size.name}-${scheme}.png` });
        });
      }
    });
  }
}
