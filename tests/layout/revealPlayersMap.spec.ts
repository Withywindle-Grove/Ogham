// Reveal, the Players' view and the players' map (dungeon-maps DM6; sb-1; #959; frames 82-2 P, 82-4 and 82-6 of
// december/82, redrawn 17 Dec 2026), in a real browser on the layout page's invented Gull Tower
// (`?bigMap=plain|long`, `?playersMap=plain|long`, src/testing/bigMapLayout.tsx). What it checks, in plain words:
//   1. 82-4: Reveal in the head opens "Reveal to the players" over the level: the rooms by number, the whole level, the
//      other levels; Hide again and the accent Reveal as one group; every target 44 px; ticking two rooms and tapping
//      Reveal shows them, and the toast names them with Undo.
//   2. 82-2 P: the Players' view switch in the foot draws the map as players see it: the rest dark, the foot's line
//      says how to see the key and the S, nothing else changes in the head.
//   3. 82-6: the players' map card opens the players' map: the levels they know as buttons, the fog dark, the marker,
//      no key, no legend, where the party is in the foot.
//   5. #1785 (pts-22): the whole level shown leaves the room behind the unfound secret door dark;
//      Reveal's ⓘ note has no title, and its first line stands beside the ✕.
//   4. Everywhere: nothing runs past the screen, no target under 44 px, nothing too small (layoutProblems), and no
//      serious accessibility problem; at 1180 × 820 and 375 px, light and dark; a long level name and a long place.
// Named pictures go to test-results/layout-screens for the pull request's pictures beside the frames.
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, allOf, layoutProblems } from './checks.ts';

const SIZES = [
  { name: 'tablet', width: 1180, height: 820 },
  { name: 'phone', width: 375, height: 812 },
] as const;
const SCHEMES = ['light', 'dark'] as const;
const PX = 50;

const box = async (l: Locator) => {
  const b = await l.boundingBox();
  if (!b) throw new Error('not drawn');
  return b;
};

/** The level's picture: grey rock and pale rooms, at 50 px a square (the copy is drawn the same here). */
function picture(width: number, height: number) {
  const rect = (x1: number, y1: number, x2: number, y2: number) =>
    `<rect x="${x1 * PX}" y="${y1 * PX}" width="${(x2 - x1) * PX}" height="${(y2 - y1) * PX}" fill="#e9e1cf" stroke="#2a2620" stroke-width="6"/>`;
  const rooms = [[2, 6, 8, 12], [14, 2, 20, 8], [14, 10, 20, 16], [20, 6, 23, 12], [2, 2, 7, 6], [8, 8, 14, 10]].map(([a, b, c, d]) => rect(a!, b!, c!, d!));
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width * PX}" height="${height * PX}" viewBox="0 0 ${width * PX} ${height * PX}"><rect width="100%" height="100%" fill="#9b948a"/>${rooms.join('')}</svg>`;
}

async function open(page: Page, query: string) {
  await page.route('https://files.example/**', (route) => route.fulfill({ contentType: 'image/svg+xml', body: picture(24, 16) }));
  await page.goto(`/layout.html?as=gm&${query}`);
  await page.locator('main').waitFor();
  await page.evaluate(() => document.fonts.ready);
}

async function checked(page: Page) {
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page)).toEqual([]);
}

for (const size of SIZES) {
  for (const scheme of SCHEMES) {
    test.describe(`Reveal and the players' map (${size.name}, ${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme, reducedMotion: 'reduce' });

      // Purpose 1 (82-4): Reveal's pop-up, its rows and its two buttons; a reveal of two rooms and its toast.
      test('82-4: Reveal to the players', async ({ page }) => {
        await open(page, 'bigMap=plain');
        await page.getByRole('dialog').getByRole('button', { name: 'Reveal' }).click();
        const popup = page.getByRole('dialog', { name: /Reveal to the players/ });
        await expect(popup).toContainText('Ground floor');
        await expect(popup.getByRole('checkbox')).toHaveCount(6);
        await popup.getByRole('checkbox', { name: /2\. Store/ }).check();
        await popup.getByRole('checkbox', { name: /3\. Well room/ }).check();
        await expect(popup.getByRole('button', { name: 'Reveal 2 rooms' })).toBeVisible();
        for (const target of await allOf(popup.getByRole('button'), { atLeast: 3 })) expect((await box(target)).height).toBeGreaterThanOrEqual(44);
        for (const row of await allOf(popup.locator('.reveal__check'), { atLeast: 6 })) expect((await box(row)).height).toBeGreaterThanOrEqual(44);
        await checked(page);
        await page.screenshot({ path: `test-results/layout-screens/82-4-reveal-${size.name}-${scheme}.png` });
        await popup.getByRole('button', { name: 'Reveal 2 rooms' }).click();
        await expect(page.getByText('Shown to the players: 2 and 3')).toBeVisible();
      });

      // Purpose 5 (#1785, pts-22): the whole level leaves the cistern behind the unfound secret door dark, on the GM's
      // map and in the Players' view; the row then says shown. This page makes no players' copy, so the view falls back
      // to the dark here; with a copy it shows the map's own rock (#1816, playersCopyRock.spec.ts).
      test('1785: the whole level without the room behind a secret door', async ({ page }) => {
        await open(page, 'bigMap=plain');
        const map = page.getByRole('dialog').first();
        await map.getByRole('button', { name: 'Reveal' }).click();
        const popup = page.getByRole('dialog', { name: /Reveal to the players/ });
        await popup.getByRole('checkbox', { name: /The whole Ground floor/ }).check();
        await popup.getByRole('button', { name: 'Reveal', exact: true }).click();
        await expect(page.getByText('Shown to the players: Ground floor')).toBeVisible();
        await map.getByRole('switch', { name: 'Players’ view' }).click();
        const dim = map.locator('.big-map__dim--dark');
        await expect(dim).toHaveCount(1);
        // Whether the middle of a square is dark: the cistern (4, 3) is, the store (16, 4) and the corridor (10, 8) aren't.
        const dark = await dim.evaluate((el, squares) => {
          const shapes = [el, ...el.querySelectorAll('*')].filter((s): s is SVGGeometryElement => s instanceof SVGGeometryElement);
          return squares.map(([x, y]) => shapes.some((s) => s.isPointInFill(new DOMPoint(x! * 50 + 25, y! * 50 + 25))));
        }, [[4, 3], [16, 4], [10, 8]]);
        expect(dark).toEqual([true, false, false]);
        await checked(page);
        await page.screenshot({ path: `test-results/layout-screens/1785-whole-level-players-view-${size.name}-${scheme}.png` });
        await map.getByRole('button', { name: 'Reveal' }).click();
        await expect(popup.locator('label', { hasText: 'The whole Ground floor' })).toContainText('a found map, shown');
        await popup.getByRole('button', { name: 'About Reveal' }).click();
        const words = page.getByText(/a whole level leaves out the rooms that only a secret door leads to/);
        await expect(words).toBeVisible();
        // No title (Francis's mark on PR 1809): the words begin on the ✕'s line and end before it.
        const about = page.getByRole('dialog', { name: 'What Reveal shows' });
        await expect(about.locator('h2')).toHaveCount(0);
        const close = await box(about.getByRole('button', { name: 'Close' }));
        // The words' own lines (their text node's rects, not the paragraph's box): the first one's middle is within
        // 4 px of the ✕'s middle, and no line runs under the ✕.
        const lines = await words.evaluate((el) => {
          const range = document.createRange();
          range.selectNodeContents(el.firstChild!);
          return [...range.getClientRects()].map((r) => ({ middle: r.top + r.height / 2, right: r.right }));
        });
        expect(Math.abs(lines[0]!.middle - (close.y + close.height / 2))).toBeLessThanOrEqual(4);
        for (const line of lines) expect(line.right).toBeLessThanOrEqual(close.x);
        await checked(page);
        await page.screenshot({ path: `test-results/layout-screens/1785-about-reveal-${size.name}-${scheme}.png` });
      });

      // Purpose 5 (#1785): a level a found secret door has opened further says "shown in part"; a level with a hidden way
      // in only is not revealed, and the line under the list says why, with a long level name above it.
      test('1785: shown in part, and why a level can’t be shown whole', async ({ page }) => {
        await open(page, 'bigMap=secrets');
        await page.getByRole('dialog').first().getByRole('button', { name: 'Reveal' }).click();
        const popup = page.getByRole('dialog', { name: /Reveal to the players/ });
        await expect(popup.locator('label', { hasText: 'The whole The Ground Floor' })).toContainText('a found map, shown in part');
        await popup.getByRole('checkbox', { name: /Cellar/ }).check();
        await popup.getByRole('button', { name: 'Reveal', exact: true }).click();
        await expect(popup.getByRole('status')).toHaveText('No open way into Cellar is known. Reveal its rooms one by one, or put the party on it first.');
        await checked(page);
        await popup.getByRole('status').scrollIntoViewIfNeeded();
        await page.screenshot({ path: `test-results/layout-screens/1785-reveal-why-${size.name}-${scheme}.png` });
      });

      // Purpose 2 (82-2 P): the Players' view.
      test("82-2 P: the Players' view", async ({ page }) => {
        await open(page, 'bigMap=plain');
        const dialog = page.getByRole('dialog');
        const toggle = dialog.getByRole('switch', { name: 'Players’ view' });
        await expect(toggle).toHaveAttribute('aria-checked', 'false');
        expect((await box(toggle)).height).toBeGreaterThanOrEqual(44);
        await toggle.click();
        await expect(dialog.getByText('Players’ view: switch off to see the key and the S')).toBeVisible();
        await expect(dialog.locator('.big-map__dim--dark')).toHaveCount(1);
        await expect(dialog.locator('.big-map__door--secret')).toHaveCount(0);
        await expect(dialog.getByRole('img', { name: 'The party’s marker' })).toBeVisible();
        await checked(page);
        await page.screenshot({ path: `test-results/layout-screens/82-2-P-players-view-${size.name}-${scheme}.png` });
      });

      // Purpose 3 (82-6): the players' map.
      for (const state of ['plain', 'long'] as const) {
        test(`82-6: the players' map (${state})`, async ({ page }) => {
          await open(page, `playersMap=${state}`);
          const card = page.getByRole('button', { name: /the map: show the map whole/ });
          await card.click();
          const dialog = page.getByRole('dialog');
          const levels = dialog.getByRole('group', { name: 'Levels' });
          await expect(levels.getByRole('button')).toHaveCount(2);
          // Players were never shown these levels' places, so they read "Level N" (dmr-7; review of PR 972, finding 3).
          await expect(levels.getByRole('button', { name: 'Level 1' })).toBeVisible();
          await expect(dialog.locator('.big-map__dim--dark')).toHaveCount(1);
          await expect(dialog.getByRole('img', { name: 'The party’s marker' })).toBeVisible();
          await expect(dialog.getByRole('button', { name: 'Key' })).toHaveCount(0);
          await expect(dialog.locator('.big-map__legend')).toHaveCount(0);
          await expect(dialog.getByText(/^The party: /)).toBeVisible();
          for (const target of await allOf(dialog.getByRole('button'), { atLeast: 4 })) expect((await box(target)).height).toBeGreaterThanOrEqual(44);
          await checked(page);
          const name = state === 'long' ? 'players-map-long' : '82-6-players-map';
          await page.screenshot({ path: `test-results/layout-screens/${name}-${size.name}-${scheme}.png` });
        });
      }
    });
  }
}
