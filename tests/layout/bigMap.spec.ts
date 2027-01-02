// The GM's dungeon map (#1792; spec scene-build, SB20 and SB22; page 97, 97-G60 to G64, G100, G103, 97-H21 to H25, H50,
// H52, approved 2026-12-22), in a real browser on the layout page's invented Gull Tower (`?bigMap=<state>`,
// src/testing/bigMapLayout.tsx). The picture is a plain drawing of rooms on a grid (gmMap.ts). What it checks, in plain words:
//   1. 97-G60, 97-H21: no title; the levels, the level's eye and the ✕ on one line, 8 px or more apart; an eye a room; the
//      feet, Clear and Next turn at the foot; no Key, no Reveal, no legend. On a tablet the switches stand at the foot of
//      the key's column; on a phone the map and the key scroll between the head and the foot, two rows of the key in view.
//   2. Numbers, the S and the marker keep one size at any zoom, never under 14 px; at Fit on a phone no part of the
//      level lies under the zoom buttons.
//   3. 97-G61, 97-H23: the caller's line is a guide with the caller's letter at its end.
//   4. 97-G62: a drag draws the finger's own line; it ends at a wall or a shut door, the foot says so, the marker stays.
//   5. 97-G100, 97-H50: with no plan, all the turn's feet left, and no Clear. (The foot's other states: mapFeet.spec.ts.)
//   6. 97-G64, 97-H25: the stair's group stands clear of the stair and of the zoom buttons.
//   7. 97-G103, 97-H52: levels that don't fit slide, open on the level shown, and leave the eye and the ✕ in place.
//   8. Messy data: a split party, long names and six levels, a 40 by 30 grid, a level with no map file.
//   9. Everywhere: nothing runs past the screen, no target under 44 px, nothing too small (layoutProblems), and no
//      serious accessibility problem; at 1180 × 820 and 375 px, light and dark.
// Named pictures go to test-results/layout-screens, to be set beside the frames.
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, allOf, layoutProblems } from './checks.ts';
import { box, dragMarker, openGmMap, partyMarker, squareOnScreen } from './gmMap.ts';

const SIZES = [
  { name: 'tablet', width: 1180, height: 820 },
  { name: 'phone', width: 375, height: 812 },
] as const;
const SCHEMES = ['light', 'dark'] as const;

async function pictured(page: Page, name: string) {
  await page.screenshot({ path: `test-results/layout-screens/${name}.png` });
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page)).toEqual([]);
}

/** Whether two boxes share any place. */
const meet = (a: Awaited<ReturnType<typeof box>>, b: Awaited<ReturnType<typeof box>>) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

const levelsOf = (sheet: Locator) => sheet.getByRole('group', { name: 'Levels' });
const zoomOf = (sheet: Locator) => sheet.getByRole('group', { name: 'Zoom' });
/** The foot: the feet left, and what stands beside them (tsr-55, #2454). */
const feetOf = (sheet: Locator) => sheet.locator('.gm-map__feet');

for (const size of SIZES) {
  for (const scheme of SCHEMES) {
    test.describe(`the GM's dungeon map (${size.name}, ${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme, reducedMotion: 'reduce' });
      const phone = size.name === 'phone';
      const shot = (tablet: string, onPhone: string) => `${phone ? onPhone : tablet}-${size.name}-${scheme}`;

      // Purpose 1 (97-G60, 97-H21, 97-H22): the sheet's parts, and where they stand.
      test('97-G60, 97-H21: the plan, the key with its eyes, both switches', async ({ page }) => {
        const sheet = await openGmMap(page, 'plain');
        await expect(sheet.getByRole('heading')).toHaveCount(0);
        await expect(levelsOf(sheet).getByRole('button')).toHaveText(['Cellar', 'Ground floor', 'Upper hall']);
        await expect(levelsOf(sheet).getByRole('button', { name: 'Ground floor' })).toHaveAttribute('aria-pressed', 'true');
        for (const gone of ['Key', 'Reveal']) await expect(sheet.getByRole('button', { name: gone, exact: true })).toHaveCount(0);
        const levelEye = sheet.getByRole('switch', { name: 'This level shown to the players' });
        const [group, eye, close] = [await box(levelsOf(sheet)), await box(levelEye), await box(sheet.getByRole('button', { name: 'Close' }))];
        expect(eye.x - (group.x + group.width)).toBeGreaterThanOrEqual(8);
        expect(close.x - (eye.x + eye.width)).toBeGreaterThanOrEqual(8);
        await expect(sheet.getByRole('switch', { name: 'Gate hall shown to the players' })).toHaveAttribute('aria-checked', 'true');
        await expect(sheet.getByRole('switch', { name: 'Cistern shown to the players' })).toHaveAttribute('aria-checked', 'false');
        await expect(partyMarker(page)).toBeVisible();
        await expect(feetOf(sheet)).toHaveText('0 of 60 ft left 20 ft next turn');
        for (const name of ['Clear', 'Next turn']) await expect(sheet.getByRole('button', { name })).toBeInViewport();
        for (const target of await allOf(sheet.getByRole('button'), { atLeast: 8 })) expect((await box(target)).height).toBeGreaterThanOrEqual(44);
        const familiar = sheet.getByRole('switch', { name: 'Familiar ground' });
        const rows = sheet.getByRole('listitem');
        await expect(rows).toHaveCount(5);
        if (phone) {
          // Two rows of the key are whole in view over the foot, before any scroll.
          const second = await box(rows.nth(1));
          expect(second.y + second.height).toBeLessThanOrEqual((await box(sheet.locator('.gm-map__foot'))).y + 1);
        } else {
          const [last, lowest, map] = [await box(rows.last()), await box(familiar), await box(sheet.locator('.gm-map__frame'))];
          expect(lowest.y).toBeGreaterThan(last.y + last.height);
          expect(lowest.x).toBeGreaterThan(map.x + map.width);
          expect(Math.abs(lowest.y + lowest.height - (map.y + map.height))).toBeLessThanOrEqual(12);
        }
        await pictured(page, shot('97-G60-gm-map', '97-H21-gm-map'));
        if (!phone) return;
        // Scrolled, a hair rule parts the head line from the map under it (97-H22); before, there is none.
        const headRule = () => sheet.locator('.gm-map').evaluate((el) => getComputedStyle(el, '::before').borderTopStyle);
        expect(await headRule()).toBe('none');
        await familiar.scrollIntoViewIfNeeded();
        await expect.poll(headRule).toBe('solid');
        for (const still of [levelEye, sheet.getByRole('button', { name: 'Next turn' })]) await expect(still).toBeInViewport({ ratio: 1 });
        await pictured(page, `97-H22-gm-map-switches-${size.name}-${scheme}`);
      });

      // Purpose 2: one size at any zoom, and the whole level above the zoom buttons at Fit.
      test('the map’s words and marker keep their size at any zoom', async ({ page }) => {
        test.skip(scheme === 'dark', 'sizes are the same in the dark');
        const sheet = await openGmMap(page, 'plain');
        await expect(partyMarker(page)).toBeVisible();
        const marker = await box(partyMarker(page));
        const sizes = () => sheet.locator('.gm-map__marks text').evaluateAll((all) => all.map((el) => parseFloat(getComputedStyle(el).fontSize)));
        for (const one of await sizes()) expect(one).toBeGreaterThanOrEqual(14);
        if (phone) {
          const [img, zoom] = [await box(sheet.locator('.big-map__img')), await box(zoomOf(sheet))];
          expect(img.y + img.height).toBeLessThanOrEqual(zoom.y);
          for (const button of await allOf(zoomOf(sheet).getByRole('button'), { atLeast: 3 })) expect((await box(button)).height).toBeGreaterThanOrEqual(48);
        }
        for (let i = 0; i < 3; i += 1) await sheet.getByRole('button', { name: 'Zoom in' }).click();
        for (const one of await sizes()) expect(one).toBeGreaterThanOrEqual(14);
        expect(Math.abs((await box(partyMarker(page))).width - marker.width)).toBeLessThan(1);
        expect(await layoutProblems(page)).toEqual([]);
      });

      // Purpose 3 (97-G61, 97-H23): the caller's line beside the GM's plan.
      test('97-G61, 97-H23: the caller’s suggestion as a guide', async ({ page }) => {
        const sheet = await openGmMap(page, 'guide');
        await expect(feetOf(sheet)).toHaveText('0 of 60 ft left');
        await expect(sheet.locator('.gm-map__line--guide')).toHaveCount(1);
        await expect(sheet.locator('.gm-map__line--now')).toHaveCount(1);
        await expect(sheet.locator('.gm-map__caller text')).toHaveText('B');
        await pictured(page, shot('97-G61-gm-map-guide', '97-H23-gm-map-guide'));
      });

      // Purpose 4 (97-G62): the finger's own line, as far as a wall; the finger going on changes nothing.
      test('97-G62: the plan stops at a wall, and at a shut door', async ({ page }) => {
        const sheet = await openGmMap(page, 'wall');
        const before = await box(partyMarker(page));
        await dragMarker(page, [[11, 9], [13, 9], [13, 8], [13, 5]]);
        await expect(feetOf(sheet)).toHaveText('20 of 60 ft left Stops at a wall');
        expect(await box(partyMarker(page))).toEqual(before);
        await pictured(page, `97-G62-gm-map-wall-${size.name}-${scheme}`);
        await dragMarker(page, [[15, 8], [15, 5]]);
        await expect(feetOf(sheet)).toHaveText('20 of 60 ft left Stops at a door');
        await expect(sheet.locator('.gm-map__line--now')).toHaveCount(1);
      });

      // Purpose 5 (97-G100, 97-H50): no plan yet; Clear brings the map back to it.
      test('97-G100, 97-H50: no line drawn yet', async ({ page }) => {
        const sheet = await openGmMap(page, 'noplan');
        await expect(feetOf(sheet)).toHaveText('60 of 60 ft left');
        await expect(sheet.getByRole('button', { name: 'Clear' })).toHaveCount(0);
        await expect(sheet.getByRole('button', { name: 'Next turn' })).toBeVisible();
        await pictured(page, shot('97-G100-gm-map-no-plan', '97-H50-gm-map-no-plan'));
        await dragMarker(page, [[14, 8]]);
        await expect(feetOf(sheet)).toHaveText('30 of 60 ft left');
        await sheet.getByRole('button', { name: 'Clear' }).click();
        await expect(feetOf(sheet)).toHaveText('60 of 60 ft left');
      });

      // Purpose (Francis, 29 Dec 2026, #2424): while the group sleeps Next turn looks inactive, in the place and at the
      // height it has awake, and says why to a screen reader.
      test('Next turn waits for the night', async ({ page }) => {
        const next = (sheet: Locator) => sheet.getByRole('button', { name: 'Next turn', exact: true });
        const awake = await box(next(await openGmMap(page, 'plain')));
        const held = next(await openGmMap(page, 'asleep'));
        await expect(held).toHaveAttribute('aria-disabled', 'true');
        await expect(held).toHaveAccessibleDescription('End the night first.');
        await expect(held).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
        await expect(held).toHaveCSS('box-shadow', 'none');
        const asleep = await box(held);
        expect(Math.abs(asleep.y - awake.y) + Math.abs(asleep.height - awake.height)).toBeLessThanOrEqual(1);
        await pictured(page, `2424-map-asleep-${size.name}-${scheme}`);
      });

      // Purpose 6 (97-G64, 97-H25): the stair's group, clear of the stair and of the zoom buttons.
      test('97-G64, 97-H25: a stair in the plan: which level', async ({ page }) => {
        const sheet = await openGmMap(page, 'stair');
        const ways = sheet.getByRole('group', { name: 'Ways from here' });
        await expect(ways.getByRole('button')).toHaveText(['Upper hall', 'Cellar']);
        await expect(ways.getByRole('button', { name: 'Down to Cellar' })).toHaveAttribute('aria-pressed', 'true');
        const [group, zoom, stair] = [await box(ways), await box(zoomOf(sheet)), await squareOnScreen(page, 21, 10)];
        expect(meet({ x: group.x - 8, y: group.y - 8, width: group.width + 16, height: group.height + 16 }, zoom)).toBe(false);
        expect(meet(group, { x: stair.x - 4, y: stair.y - 4, width: 8, height: 8 })).toBe(false);
        for (const button of await allOf(ways.getByRole('button'), { atLeast: 2 })) expect((await box(button)).height).toBeGreaterThanOrEqual(44);
        await pictured(page, shot('97-G64-gm-map-stair', '97-H25-gm-map-stair'));
      });

      // Purpose 7 (97-G103, 97-H52): the levels slide; the one shown is whole in view.
      test('97-G103, 97-H52: more levels than fit', async ({ page }) => {
        const sheet = await openGmMap(page, 'levels');
        const levels = levelsOf(sheet);
        await expect(levels.getByRole('button')).toHaveCount(8);
        expect(await levels.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(true);
        await expect(levels).toHaveAttribute('data-cut-end', '');
        const [strip, shown] = [await box(levels), await box(levels.getByRole('button', { name: 'Ground floor' }))];
        expect(shown.x).toBeGreaterThanOrEqual(strip.x - 1);
        expect(shown.x + shown.width).toBeLessThanOrEqual(strip.x + strip.width + 1);
        for (const still of [sheet.getByRole('switch', { name: 'This level shown to the players' }), sheet.getByRole('button', { name: 'Close' })]) await expect(still).toBeInViewport({ ratio: 1 });
        await pictured(page, shot('97-G103-gm-map-levels', '97-H52-gm-map-levels'));
        // A level at the far end is brought to by a tap, and is then the one in view.
        await levels.getByRole('button', { name: 'Roof walk' }).click();
        await expect(levels.getByRole('button', { name: 'Roof walk' })).toBeInViewport({ ratio: 0.99 });
        await expect(levels).toHaveAttribute('data-cut-start', '');
        await expect(levels).not.toHaveAttribute('data-cut-end');
      });

      // Purpose 8 (82-12): a split party.
      test('the second group’s marker shows its number', async ({ page }) => {
        const sheet = await openGmMap(page, 'split');
        await expect(partyMarker(page)).toBeVisible();
        const second = sheet.getByRole('img', { name: 'Group 2’s marker: drag it to draw a plan' });
        await expect(second).toContainText('2');
        await pictured(page, `1792-gm-map-split-${size.name}-${scheme}`);
      });

      // Purpose 8: messy data.
      test('a long level name and six levels', async ({ page }) => {
        const sheet = await openGmMap(page, 'long');
        await expect(levelsOf(sheet).getByRole('button')).toHaveCount(6);
        // The shown level's name starts in view, clear of the faded edge, also where it is wider than the line.
        const [strip, shown] = [await box(levelsOf(sheet)), await box(levelsOf(sheet).getByRole('button', { pressed: true }))];
        expect(shown.x).toBeGreaterThanOrEqual(strip.x + 44 - 1);
        expect(shown.x).toBeLessThan(strip.x + strip.width / 2);
        for (const still of [sheet.getByRole('switch', { name: 'This level shown to the players' }), sheet.getByRole('button', { name: 'Close' })]) await expect(still).toBeInViewport({ ratio: 1 });
        await pictured(page, `1792-gm-map-long-${size.name}-${scheme}`);
      });

      test('a 40 by 30 grid opens fitted', async ({ page }) => {
        const sheet = await openGmMap(page, 'large');
        const [frame, img] = [await box(sheet.locator('.big-map__frame')), await box(sheet.locator('.big-map__img'))];
        expect(img.width).toBeLessThanOrEqual(frame.width + 1);
        expect(img.height).toBeLessThanOrEqual(frame.height + 1);
        await pictured(page, `1792-gm-map-40x30-${size.name}-${scheme}`);
      });

      test('a level with no map file says so', async ({ page }) => {
        await page.goto('/layout.html?as=gm&bigMap=nogrid');
        const sheet = page.getByRole('dialog', { name: 'Dungeon map' });
        await expect(sheet.getByText('This level has no map file yet. Add it on the level’s place page.')).toBeVisible();
        await expect(sheet.getByRole('button', { name: 'Next turn' })).toBeVisible();
        await pictured(page, `1792-gm-map-nogrid-${size.name}-${scheme}`);
      });
    });
  }
}
