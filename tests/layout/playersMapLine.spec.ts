// A line to suggest on the players' dungeon map (#1794; spec scene-build, SB23; page 97, 97-P32 to P34, approved
// 2026-12-22; the phone's 97-Q15 and Q16 by Claude), in a real browser on the layout page's invented Gull Tower
// (`?playersMap=line|asked`, src/testing/playersLineLayout.tsx). What it checks, in plain words:
//   1. A player drags the marker: the line goes into the dark, the marker stays, the map stays still under the finger, and
//      the foot comes when the finger lets go. Clear takes the line away.
//   2. "Suggest to Caller" sends it: the foot says so, with Take back alone.
//   3. The caller taps the player's tile: the map opens on their line, in the warning colour with their letter at its end.
//      "Suggest to GM" passes it on, "Not now" puts it away.
//   4. Everywhere: every button 44 px or more and whole on the screen, nothing past the edge (layoutProblems) and no
//      serious accessibility problem; at 1180 × 820, 1440 × 900 and 375 px, light and dark.
// Named pictures go to test-results/layout-screens for the pull request's pictures beside the frames.
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, allOf, layoutProblems } from './checks.ts';
import { box, dragMarker, groundFloor, playersMarker, squareOnScreen } from './gmMap.ts';

const SIZES = [
  { name: '1180', width: 1180, height: 820 },
  { name: '1440', width: 1440, height: 900 },
  { name: '375', width: 375, height: 812 },
] as const;
const SCHEMES = ['light', 'dark'] as const;
/** Along the corridor, then north into the dark: 80 ft, where a turn takes 60. */
const INTO_THE_DARK = [[14, 8], [14, 3]] as const;

async function openPage(page: Page, state: 'line' | 'asked') {
  await page.route('https://files.example/**', (route) => route.fulfill({ contentType: 'image/svg+xml', body: groundFloor() }));
  await page.goto(`/layout.html?as=gm&playersMap=${state}`);
  await page.locator('main').waitFor();
  await page.evaluate(() => document.fonts.ready);
}

const theMap = (page: Page) => page.getByRole('dialog', { name: 'Dungeon map' });

/** The map open and its picture drawn. */
async function drawn(page: Page): Promise<Locator> {
  const map = theMap(page);
  await expect(map.locator('.big-map__img')).toBeVisible();
  await expect(playersMarker(page)).toBeVisible();
  // In the book's letters, as the players' Scene opens it: a picture in plain letters is not the app's (#2191).
  const letters = (part: Locator) => part.evaluate((el) => getComputedStyle(el).fontFamily);
  expect(await letters(map)).toMatch(/^"?Bitter/);
  return map;
}

/** Every button whole on the screen and a tap high, no problem on the page, and its picture. */
async function pictured(page: Page, name: string, atLeast: number) {
  const { width, height } = page.viewportSize()!;
  for (const button of await allOf(theMap(page).getByRole('button'), { atLeast })) {
    const at = await box(button);
    expect(at.height).toBeGreaterThanOrEqual(44);
    expect(at.x).toBeGreaterThanOrEqual(0);
    expect(at.x + at.width).toBeLessThanOrEqual(width);
    expect(at.y + at.height).toBeLessThanOrEqual(height);
  }
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page)).toEqual([]);
  await page.screenshot({ path: `test-results/layout-screens/${name}.png` });
}

for (const size of SIZES) {
  for (const scheme of SCHEMES) {
    test.describe(`a line on the players' map (${size.name}, ${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme, reducedMotion: 'reduce' });
      const phone = size.name === '375';
      const shot = (wide: string, narrow: string) => `${phone ? narrow : wide}-${size.name}-${scheme}`;

      // Purpose 1 and 2 (97-P32, 97-P34): the line drawn, cleared, drawn again and sent.
      test('97-P32, 97-Q15: a player draws a line and suggests it to the caller', async ({ page }) => {
        await openPage(page, 'line');
        await page.getByRole('button', { name: /the map: show the map whole/ }).click();
        const map = await drawn(page);
        const foot = map.locator('.gm-map__foot');
        await expect(foot).toHaveCount(0);

        // Half way, the finger still down: the line is there, the foot is not, and the map has not moved.
        const [still, marker] = [await box(map.locator('.big-map__img')), await box(playersMarker(page))];
        await page.mouse.move(marker.x + marker.width / 2, marker.y + marker.height / 2);
        await page.mouse.down();
        for (const [x, y] of INTO_THE_DARK) {
          const to = await squareOnScreen(page, x, y);
          await page.mouse.move(to.x, to.y, { steps: 8 });
        }
        await expect(map.locator('.gm-map__line--now')).toHaveCount(1);
        await expect(foot).toHaveCount(0);
        expect(await box(map.locator('.big-map__img'))).toEqual(still);
        await page.mouse.up();

        await expect(foot.getByText('60 ft this turn, 20 ft next turn', { exact: true })).toBeVisible();
        await expect(playersMarker(page)).toBeVisible();
        await expect(foot.getByRole('button')).toHaveText(['Clear', 'Suggest to Caller']);
        // The two stand side by side, their words on one line each.
        const [clear, suggest] = [await box(foot.getByRole('button').first()), await box(foot.getByRole('button').last())];
        expect(suggest.y).toBe(clear.y);
        expect(suggest.height).toBeLessThanOrEqual(56);
        const lines = await foot.getByRole('button').last().evaluate((el) => {
          const words = document.createRange();
          words.selectNodeContents(el.lastChild!);
          return new Set([...words.getClientRects()].map((r) => Math.round(r.top))).size;
        });
        expect(lines).toBe(1);
        await pictured(page, shot('97-P32-line-to-suggest', '97-Q15-line-to-suggest'), 7);

        await foot.getByRole('button', { name: 'Clear' }).click();
        await expect(foot).toHaveCount(0);
        await expect(map.locator('.gm-map__line--now')).toHaveCount(0);
        // The map takes the foot's place a moment after it goes, and the marker moves with it (30 px at 1440).
        await expect.poll(() => box(playersMarker(page))).toEqual(marker);

        await dragMarker(page, INTO_THE_DARK, false, playersMarker(page));
        await foot.getByRole('button', { name: 'Suggest to Caller' }).click();
        await expect(foot.getByText('Suggested to Caller', { exact: true })).toBeVisible();
        await expect(foot.getByRole('button')).toHaveText(['Take back']);
        // It has the warning colour of a suggestion now, and the player's own letter at its end.
        await expect(map.locator('.gm-map__line--guide')).toHaveCount(1);
        await expect(map.locator('.gm-map__caller text')).toHaveText('B');
        await pictured(page, `97-P34-suggested-to-caller-${size.name}-${scheme}`, 6);
      });

      // Purpose 3 (97-P33, 97-Q16, 97-P34): the caller reads the player's line, and passes it on.
      test('97-P33, 97-Q16: the caller opens a player’s line and suggests it to the GM', async ({ page }) => {
        await openPage(page, 'asked');
        await page.locator('.notice-tile__open').click();
        const map = await drawn(page);
        const foot = map.locator('.gm-map__foot');
        await expect(foot.getByText('60 ft this turn, 20 ft next turn', { exact: true })).toBeVisible();
        await expect(foot.getByRole('button')).toHaveText(['✕Not now', 'Suggest to GM']);
        const letter = map.locator('.gm-map__caller text');
        await expect(letter).toHaveText('B');
        // It fills its circle as the frame draws it: larger than the smallest words where the squares are.
        const letterPx = await letter.evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
        expect(letterPx).toBeGreaterThanOrEqual(phone ? 14 : 20);
        if (phone) {
          // The levels share the whole of their line (97-Q14 to Q16).
          const [track, last] = [await box(map.getByRole('group', { name: 'Levels' })), await box(map.getByRole('group', { name: 'Levels' }).getByRole('button').last())];
          expect(track.x + track.width - (last.x + last.width)).toBeLessThanOrEqual(8);
        }
        await pictured(page, shot('97-P33-callers-look', '97-Q16-callers-look'), 7);
        await foot.getByRole('button', { name: 'Suggest to GM' }).click();
        await expect(foot.getByText('Suggested to GM', { exact: true })).toBeVisible();
        await expect(foot.getByRole('button')).toHaveText(['Take back']);
        await pictured(page, `97-P34-suggested-to-gm-${size.name}-${scheme}`, 6);
      });

      // Purpose 3: Not now puts the line away and leaves the map open.
      test('the caller’s Not now puts a player’s line away', async ({ page }) => {
        test.skip(scheme === 'dark', 'the same in the dark');
        await openPage(page, 'asked');
        await page.locator('.notice-tile__open').click();
        const map = await drawn(page);
        await map.getByRole('button', { name: 'Not now' }).click();
        await expect(map.locator('.gm-map__foot')).toHaveCount(0);
        await expect(map.locator('.gm-map__line--guide')).toHaveCount(0);
        await expect(playersMarker(page)).toBeVisible();
      });
    });
  }
}
