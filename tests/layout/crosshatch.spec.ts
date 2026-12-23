// A level that the app draws itself (crosshatch-maps CM2, #1861; frames 98-1, 98-2, 98-3, 98-4, 98-5, 98-P1 and 98-P2 of
// december/98, approved 2026-12-22), in a real browser: the drawing alone on the layout page (`?crosshatch=…`), because no
// screen draws one until #1864. The doors, numbers, marker and plan of the frames are the dungeon map's, not checked here.
//   * each frame's drawing at 1180, 1024 and 375 px and on a PC, in light and dark, with its picture for review;
//   * the hard cases: one room, a cave with three ways in, a party that knows nothing, 100 by 100 squares whole and zoomed in;
//   * every way into a cave and a round room is open: floor all along it, and no wall across.
import { expect } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

const SIZES = [
  { name: 'phone', width: 375, height: 812 },
  { name: 'tablet', width: 1180, height: 820 },
  { name: 'tablet-1024', width: 1024, height: 768 },
  { name: 'pc', width: 1440, height: 900 },
] as const;
const SCENES = ['98-1', '98-2', '98-3', '98-4', '98-5', 'oneRoom', 'threeWays', 'threeWaysPlayers', 'nothing', 'hundred', 'hundredNear'];
const FRAME_ON_PHONE: Record<string, string> = { '98-1': '98-P1', '98-2': '98-P2' };

for (const size of SIZES)
  for (const scheme of ['light', 'dark'] as const)
    test.describe(`a level the app draws (${size.name}, ${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme });

      for (const scene of SCENES)
        // Purpose: the drawing is one named picture that fits its frame, with no layout or accessibility problem.
        test(`${scene} is drawn whole, with its spoken name`, async ({ page }) => {
          const phone = size.name === 'phone';
          await page.goto(`/layout.html?crosshatch=${scene}${phone ? '&phone=1' : ''}`);
          const map = page.getByRole('img', { name: 'The Gull Tower, its cellar' });
          await expect(map).toBeVisible();
          const hatch = map.locator('.crosshatch__hatch path');
          if (scene === 'nothing') await expect(hatch).toHaveCount(0);
          else await expect(hatch).not.toHaveCount(0);
          const box = (await map.boundingBox())!;
          expect(box.width).toBeGreaterThan(100);
          expect(box.x + box.width).toBeLessThanOrEqual(size.width);
          const name = phone ? (FRAME_ON_PHONE[scene] ?? scene) : scene;
          await map.screenshot({ path: `test-results/layout-screens/${name}-crosshatch-${size.name}-${scheme}.png` });
          expect(await layoutProblems(page)).toEqual([]);
          expect(await accessibilityProblems(page)).toEqual([]);
        });
    });

// Purpose: a cave's wavy wall and a round room's round never close a way in: a walk from the corridor to the room's middle
// is on floor all the way and crosses no wall, at each of the cave's three ways in and the round room's two.
test('every way into a cave or a round room is open', async ({ page }) => {
  await page.goto('/layout.html?crosshatch=threeWays');
  await expect(page.locator('.crosshatch__hatch path')).not.toHaveCount(0);
  const shut = await page.evaluate(() => {
    const [floor, wall] = [document.querySelector<SVGPathElement>('.crosshatch__floor--unexplored')!, document.querySelector<SVGPathElement>('.crosshatch__line')!];
    // The walls between two floors, drawn over them: none may lie across a way.
    const over = document.querySelector<SVGPathElement>('.crosshatch__line--inner')!;
    const ways = [
      { from: [2.5, 5.2], to: [6.5, 5.2] },
      { from: [2.5, 6.8], to: [6.5, 6.8] },
      { from: [7.5, 1.5], to: [7.5, 5.5] },
      { from: [12.5, 5.2], to: [8.5, 5.2] },
      { from: [12.5, 6.8], to: [8.5, 6.8] },
      { from: [12.5, 5.2], to: [16.5, 5.2] },
      { from: [12.5, 6.8], to: [16.5, 6.8] },
      { from: [16.1, 10.5], to: [16.1, 6.5] },
      { from: [16.9, 10.5], to: [16.9, 6.5] },
    ];
    return ways.flatMap(({ from, to }) =>
      Array.from({ length: 41 }, (_, i) => {
        const [x, y] = [0, 1].map((k) => from[k]! + ((to[k]! - from[k]!) * i) / 40) as [number, number];
        const at = new DOMPoint(x * 40, y * 40);
        if (over.isPointInStroke(at)) return [`${x},${y} a wall over the floor`];
        // The other walls are drawn under the floor: they shut a way only where no floor lies over them.
        return floor.isPointInFill(at) ? [] : [`${x},${y} ${wall.isPointInStroke(at) ? 'wall' : 'rock'}`];
      }).flat(),
    );
  });
  expect(shut).toEqual([]);
});
