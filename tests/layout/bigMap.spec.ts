// The GM's big map on a dungeon level (dungeon-maps DM4, DM5, DM9; #957 and #958, the screen halves; frames 82-2,
// 82-2 W, 82-2 D, 82-2 K, 82-12 of december/82, redrawn 17 Dec 2026), in a real browser on the layout page's invented
// Gull Tower (`?bigMap=plain|past|split|long|large|nogrid`, src/testing/bigMapLayout.tsx). The picture is a plain
// drawing of rooms on a grid, made here. What it checks, in plain words:
//   1. 82-2 (82-2 D in dark): the dungeon over the level, the levels as buttons with the shown one pressed, Key at the
//      right, the map with the party's marker, the legend, the foot line "Moved 40 ft, 60 of 100 ft left this turn",
//      Zoom and Fit; every button a 44 px target.
//   2. A drag of the marker into room 2 moves the party there: the toast says the move, with Undo.
//   3. 82-2 W: past the turn's distance the foot line warns ("20 ft past this turn"), and nothing is blocked.
//   4. 82-2 K: Key opens the level's key as a pop-up over the map.
//   5. 82-12: a second group's marker shows its number.
//   6. A long dungeon name, a long level name and six levels wrap in the head; a 40 by 30 grid fits; a level with no
//      map file says so.
//   7. Everywhere: nothing runs past the screen, no target under 44 px, nothing too small (layoutProblems), and no
//      serious accessibility problem; at 1180 × 820 and 375 px, light and dark.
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

/** The ground floor's picture: grey rock, pale rooms and a corridor, drawn at 50 px a square. */
function picture(width: number, height: number) {
  const rect = (x1: number, y1: number, x2: number, y2: number, fill: string) =>
    `<rect x="${x1 * PX}" y="${y1 * PX}" width="${(x2 - x1) * PX}" height="${(y2 - y1) * PX}" fill="${fill}" stroke="#2a2620" stroke-width="6"/>`;
  const rooms = [
    [2, 6, 8, 12],
    [14, 2, 20, 8],
    [14, 10, 20, 16],
    [20, 6, 23, 12],
    [2, 2, 7, 6],
  ].map(([a, b, c, d]) => rect(a!, b!, c!, d!, '#e9e1cf'));
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width * PX}" height="${height * PX}" viewBox="0 0 ${width * PX} ${height * PX}"><rect width="100%" height="100%" fill="#9b948a"/>${rooms.join('')}${rect(8, 8, 14, 10, '#e9e1cf')}</svg>`;
}

async function openMap(page: Page, state: string) {
  const size = state === 'large' ? { width: 40, height: 30 } : { width: 24, height: 16 };
  await page.route('https://files.example/**', (route) => route.fulfill({ contentType: 'image/svg+xml', body: picture(size.width, size.height) }));
  await page.goto(`/layout.html?as=gm&bigMap=${state}`);
  await page.getByRole('dialog').waitFor();
  await page.evaluate(() => document.fonts.ready);
}

for (const size of SIZES) {
  for (const scheme of SCHEMES) {
    test.describe(`the GM's big map (${size.name}, ${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme, reducedMotion: 'reduce' });
      const frame = scheme === 'dark' ? '82-2-D' : '82-2';

      // Purpose 1 (82-2, 82-2 D): the head, the map, the marker, the foot.
      test(`${frame}: the levels, Key, the marker and the foot line`, async ({ page }) => {
        await openMap(page, 'plain');
        const dialog = page.getByRole('dialog');
        await expect(dialog).toContainText('The Gull Tower');
        const levels = dialog.getByRole('group', { name: 'Levels' });
        await expect(levels.getByRole('button')).toHaveText(['Cellar', 'Ground floor', 'Upper hall', 'Roof']);
        await expect(levels.getByRole('button', { name: 'Ground floor' })).toHaveAttribute('aria-pressed', 'true');
        const marker = dialog.getByRole('img', { name: 'The party’s marker: drag it to move' });
        await expect(marker).toBeVisible();
        await expect(dialog.locator('.big-map__img')).toBeVisible();
        await expect(dialog.getByRole('status')).toHaveText('Moved 40 ft, 60 of 100 ft left this turn');
        await expect(dialog.getByText('S Secret, not found')).toBeVisible();
        const picture = await box(dialog.locator('.big-map__frame'));
        const at = await box(marker);
        expect(at.x).toBeGreaterThanOrEqual(picture.x - 1);
        expect(at.x + at.width).toBeLessThanOrEqual(picture.x + picture.width + 1);
        for (const button of await allOf(dialog.getByRole('button'), { atLeast: 7 })) expect((await box(button)).height).toBeGreaterThanOrEqual(44);
        await page.screenshot({ path: `test-results/layout-screens/${frame}-big-map-${size.name}-${scheme}.png` });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });

      // Purpose 2 (82-2): a drag into room 2 moves the party, with Undo on the toast.
      test('82-2: dragging the marker into a room moves the party there', async ({ page }) => {
        test.skip(size.name === 'phone', 'the drag is the same at every width; the phone pictures the rest');
        await openMap(page, 'plain');
        const dialog = page.getByRole('dialog');
        const marker = dialog.getByRole('img', { name: 'The party’s marker: drag it to move' });
        await expect(dialog.locator('.big-map__img')).toBeVisible();
        const from = await box(marker);
        const picture = await box(dialog.locator('.big-map__frame'));
        const img = await box(dialog.locator('.big-map__img'));
        const scale = img.width / (24 * PX);
        // Room 2's square (16, 4), in the screen's points.
        const to = { x: img.x + 16.5 * PX * scale, y: img.y + 4.5 * PX * scale };
        expect(to.y).toBeLessThan(picture.y + picture.height);
        await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
        await page.mouse.down();
        await page.mouse.move(to.x, to.y, { steps: 8 });
        await page.mouse.up();
        await expect(page.getByText(/^Moved \d+ ft to 2\. Store$/)).toBeVisible();
        await expect(page.getByRole('button', { name: 'Undo' })).toBeVisible();
        await page.screenshot({ path: `test-results/layout-screens/82-2-big-map-moved-${size.name}-${scheme}.png` });
        expect(await layoutProblems(page)).toEqual([]);
      });

      // Purpose 3 (82-2 W): past the turn's distance.
      test('82-2 W: past the turn, the foot line warns', async ({ page }) => {
        await openMap(page, 'past');
        const dialog = page.getByRole('dialog');
        await expect(dialog.getByRole('status')).toContainText('Moved 120 ft, 20 ft past this turn. Tap Next turn when the party stops.');
        await expect(dialog.getByRole('img', { name: 'The party’s marker: drag it to move' })).toBeVisible();
        await page.screenshot({ path: `test-results/layout-screens/82-2-W-big-map-past-${size.name}-${scheme}.png` });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });

      // Purpose 4 (82-2 K): the key as a pop-up.
      test('82-2 K: Key opens the level’s key', async ({ page }) => {
        await openMap(page, 'plain');
        await page.getByRole('button', { name: 'Key' }).click();
        const key = page.getByRole('dialog', { name: 'Ground floor: Key' });
        await expect(key).toBeVisible();
        await expect(key).toContainText('Gate hall');
        await expect(key).toContainText('Cistern');
        await page.screenshot({ path: `test-results/layout-screens/82-2-K-big-map-key-${size.name}-${scheme}.png` });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });

      // Purpose 5 (82-12): a split party.
      test('82-12: the second group’s marker shows its number', async ({ page }) => {
        await openMap(page, 'split');
        const dialog = page.getByRole('dialog');
        await expect(dialog.getByRole('img', { name: 'The party’s marker: drag it to move' })).toBeVisible();
        const second = dialog.getByRole('img', { name: 'Group 2’s marker: drag it to move' });
        await expect(second).toBeVisible();
        await expect(second).toContainText('2');
        await page.screenshot({ path: `test-results/layout-screens/82-12-big-map-split-${size.name}-${scheme}.png` });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });

      // Purpose 6: messy data.
      test('a long dungeon and level name, six levels, wrap in the head', async ({ page }) => {
        await openMap(page, 'long');
        const dialog = page.getByRole('dialog');
        await expect(dialog).toContainText('The Ground Floor and the Flooded Cistern Beneath It');
        const levels = dialog.getByRole('group', { name: 'Levels' });
        await expect(levels.getByRole('button')).toHaveCount(6);
        const head = await box(dialog.locator('.big-map__head'));
        for (const button of await levels.getByRole('button').all()) {
          const at = await box(button);
          expect(at.x + at.width).toBeLessThanOrEqual(head.x + head.width + 1);
        }
        await page.screenshot({ path: `test-results/layout-screens/big-map-long-${size.name}-${scheme}.png` });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });

      test('a 40 by 30 grid opens fitted', async ({ page }) => {
        await openMap(page, 'large');
        const dialog = page.getByRole('dialog');
        await expect(dialog.locator('.big-map__img')).toBeVisible();
        const picture = await box(dialog.locator('.big-map__frame'));
        const img = await box(dialog.locator('.big-map__img'));
        expect(img.width).toBeLessThanOrEqual(picture.width + 1);
        expect(img.height).toBeLessThanOrEqual(picture.height + 1);
        await page.screenshot({ path: `test-results/layout-screens/big-map-40x30-${size.name}-${scheme}.png` });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });

      test('a level with no map file says so', async ({ page }) => {
        await page.goto('/layout.html?as=gm&bigMap=nogrid');
        const dialog = page.getByRole('dialog');
        await expect(dialog.getByText('This level has no map file yet. Add it on the level’s place page.')).toBeVisible();
        await page.screenshot({ path: `test-results/layout-screens/big-map-nogrid-${size.name}-${scheme}.png` });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });
    });
  }
}
