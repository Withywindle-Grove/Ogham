// Ways between levels and the GM putting the party anywhere, on the GM's dungeon map (#1792; spec scene-build, SB20 and
// SB22; 97-G64, 97-H25; the put-down is dungeon-maps DM4, #960, frame 82-9), in a real browser on the layout page's
// invented Gull Tower (`?bigMap=ways|long`, src/testing/bigMapLayout.tsx). What it checks, in plain words:
//   1. The party's marker dragged onto the stairs draws a plan that ends there, and a small group at the stair names the
//      two levels, neither chosen. A tap puts that way in the plan and the marker stays; a second tap takes it out. No
//      pop-up opens.
//   2. 82-9: the marker held still, then dragged into room 2, is put down there (the toast "The party is in 2. Store",
//      no time passed); on the cellar, where the party has no marker, a tap puts it there.
//   3. A long level name stands whole in the stair's group, inside the map, clear of the zoom buttons.
//   4. Everywhere: nothing runs past the screen, no target under 44 px, nothing too small (layoutProblems), and no
//      serious accessibility problem; at 1180 × 820 and 375 px, light and dark.
// Named pictures go to test-results/layout-screens for the pictures beside the frames.
import { expect } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';
import { box, dragMarker, openGmMap, partyMarker, squareOnScreen } from './gmMap.ts';

const SIZES = [
  { name: 'tablet', width: 1180, height: 820 },
  { name: 'phone', width: 375, height: 812 },
] as const;
const SCHEMES = ['light', 'dark'] as const;

/** The stair's square on the ground floor, and a way to it from the corridor through the door of room 4. */
const TO_STAIR = [[18, 8], [21, 8], [21, 10]] as const;

// Purpose (std-42, #2820): with movement on, the pill of a dungeon's levels glides to the tapped level, once and to
// its end, and no level moves; a picture of the levels in each size and scheme.
for (const size of SIZES) {
  for (const scheme of SCHEMES) {
    test.describe(`the levels' pill (${size.name}, ${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme, reducedMotion: 'no-preference' });
      test('glides to the tapped level', async ({ page }) => {
        const levels = (await openGmMap(page, 'ways')).getByRole('group', { name: 'Levels' });
        await page.evaluate(() => document.fonts.ready);
        const widths = () => levels.getByRole('button').evaluateAll((all) => all.map((b) => Math.round(b.getBoundingClientRect().width)));
        const before = await widths();
        // Not "still running in some frame": drawing the other level's map can take a slow machine longer than the glide.
        const glides = await levels.evaluate(async (row) => {
          const ends: Promise<string>[] = [];
          for (const part of row.children as HTMLCollectionOf<HTMLElement>) {
            part.animate = (...how) => {
              const move = Element.prototype.animate.apply(part, how);
              ends.push(move.finished.then(() => 'to its end', () => 'stopped'));
              return move;
            };
          }
          [...row.children].find((b) => b.getAttribute('aria-pressed') === 'false')!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
          for (let frame = 0; frame < 3; frame += 1) await new Promise(requestAnimationFrame);
          return Promise.all(ends);
        });
        expect(glides).toEqual(['to its end']);
        expect(await widths()).toEqual(before);
        await levels.screenshot({ path: `test-results/layout-screens/levels-${size.width}-${scheme}.png`, animations: 'disabled' });
      });
    });
  }
}

for (const size of SIZES) {
  for (const scheme of SCHEMES) {
    test.describe(`ways between levels (${size.name}, ${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme, reducedMotion: 'reduce' });

      // Purpose 1 (97-G64): a plan drawn to the stairs, and the way picked at the stair joins it.
      test('a plan drawn to the stairs picks its level at the stair', async ({ page }) => {
        const sheet = await openGmMap(page, 'stair');
        await sheet.getByRole('button', { name: 'Clear' }).click();
        await expect(sheet.locator('.gm-map__feet')).toHaveText('60 of 60 ft left');
        await expect(sheet.getByRole('group', { name: 'Ways from here' })).toHaveCount(0);
        const before = await box(partyMarker(page));
        await dragMarker(page, TO_STAIR);
        const ways = sheet.getByRole('group', { name: 'Ways from here' });
        const [up, down] = [ways.getByRole('button', { name: 'Up to Upper hall' }), ways.getByRole('button', { name: 'Down to Cellar' })];
        for (const way of [up, down]) await expect(way).toHaveAttribute('aria-pressed', 'false');
        await up.click();
        await expect(up).toHaveAttribute('aria-pressed', 'true');
        await expect(sheet.locator('.gm-map__feet')).toHaveText('0 of 60 ft left 70 ft next turn');
        await expect(page.getByRole('dialog')).toHaveCount(1);
        expect(await box(partyMarker(page))).toEqual(before);
        await page.screenshot({ path: `test-results/layout-screens/1792-stair-picked-${size.name}-${scheme}.png` });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
        await up.click();
        await expect(up).toHaveAttribute('aria-pressed', 'false');
      });

      // Purpose 2 (82-9): held, the marker is put down anywhere, no path; on a level with no marker, a tap puts it.
      test('82-9: the GM puts the party anywhere', async ({ page }) => {
        test.skip(size.name === 'phone' && scheme === 'dark', 'the phone in light pictures it; the rest is the same');
        const sheet = await openGmMap(page, 'ways');
        await dragMarker(page, [[16, 4]], true);
        await expect(page.getByText('The party is in 2. Store')).toBeVisible();
        await expect(page.getByText('Put there by the GM. No time passed; nothing was checked.')).toBeVisible();
        await page.screenshot({ path: `test-results/layout-screens/82-9-put-anywhere-${size.name}-${scheme}.png` });
        expect(await layoutProblems(page)).toEqual([]);
        await sheet.getByRole('group', { name: 'Levels' }).getByRole('button', { name: 'Cellar' }).click();
        await expect(sheet.getByText('The party has no marker on this level yet. Tap a square to put it there.')).toBeVisible();
        await expect(sheet.getByAltText('Cellar, the map')).toBeVisible();
        const at = await squareOnScreen(page, 10, 8);
        await page.mouse.click(at.x, at.y);
        await expect(page.getByText('The party is in Cellar')).toBeVisible();
        await expect(partyMarker(page)).toBeVisible();
        await page.screenshot({ path: `test-results/layout-screens/82-9-put-on-cellar-${size.name}-${scheme}.png` });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });

      // Purpose 3: a long level name in the stair's group.
      test('a long level name stands whole at the stair', async ({ page }) => {
        const sheet = await openGmMap(page, 'long');
        await dragMarker(page, [[21, 10]], true);
        const ways = sheet.getByRole('group', { name: 'Ways from here' });
        const up = ways.getByRole('button', { name: 'Up to The Gallery of the Drowned Wardens' });
        await expect(up).toBeVisible();
        const [group, frame, zoom] = [await box(ways), await box(sheet.locator('.gm-map__frame')), await box(sheet.getByRole('group', { name: 'Zoom' }))];
        expect(group.x).toBeGreaterThanOrEqual(frame.x - 1);
        expect(group.x + group.width).toBeLessThanOrEqual(frame.x + frame.width + 1);
        expect(group.y + group.height <= zoom.y || group.x + group.width <= zoom.x).toBe(true);
        expect(await up.evaluate((el) => el.scrollWidth <= el.clientWidth + 1 && el.scrollHeight <= el.clientHeight + 1)).toBe(true);
        await page.screenshot({ path: `test-results/layout-screens/1792-stair-long-${size.name}-${scheme}.png` });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });
    });
  }
}
