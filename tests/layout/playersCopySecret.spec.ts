// The players' copy of a level's picture and a printed secret door (#1593; hard rule 5; dungeon-maps stories 30 and 32),
// in a real browser, since only a real canvas paints. The pictures are invented: dark walls on a pale floor, and a red
// mark printed where the secret door is. What it checks, in plain words:
//   1. While the door is not found, no red pixel is left in the copy, and the wall runs on across the door's place.
//   2. Once it is found, the copy keeps the picture as it is there.
//   3. The dark squares are still dark, also where the patch reaches into one: the patch is painted before them.
//   4. The same where the wall runs on past one end only: at a room's corner, at the picture's edge, and beside another
//      printed door. Where it runs on past neither end (across a corridor's end), a side wall, turned, closes it.
//   5. The Players' view on the GM's map shows the picture painted the same way, not the mark.
// The invented pictures before and after, and the Players' view, are saved to test-results/layout-screens for the pull request.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { SOURCE_PAGES } from './sourcePages.ts';

test.use({ baseURL: SOURCE_PAGES });

// Node's Buffer, which the picture's bytes are served with (the tests' types leave Node's out).
declare const Buffer: { from(text: string, encoding: 'base64'): never };

const FLOOR =[240, 235, 220];
const WALL = [90, 80, 60];
const DARK = [0, 0, 40];
const RED = [255, 0, 0];

type Box = [x: number, y: number, w: number, h: number];
type Line = number[][];
interface Scene {
  /** The walls drawn, in pixels (50 a square, on a picture of 8 by 4 squares), and the same as the file's lines. */
  drawn: Box[];
  walls: Line[];
  /** The printed marks, in pixels, one a door. */
  marks: Box[];
  doors: Line[];
  /** The indexes of the doors not found yet. */
  unfound: number[];
  cleared: number[][];
}
/** Every square of the picture. */
const ALL = Array.from({ length: 32 }, (_, i) => [i % 8, Math.floor(i / 8)]);

/** A wall across the picture's middle, and the secret door from (2, 2) to (3, 2) in it; only the squares over it clear. */
const STRAIGHT: Scene = {
  drawn: [[0, 88, 400, 24]],
  walls: [[[0, 2], [8, 2]]],
  marks: [[100, 86, 50, 28]],
  doors: [[[2, 2], [3, 2]]],
  unfound: [0],
  cleared: [[1, 1], [2, 1], [3, 1]],
};

/** Makes the copy of the scene's picture on the page and reads it back: the red pixels, and the colour at each place. */
async function copyOf(page: Page, scene: Scene, places: [number, number][], saved?: string) {
  await page.goto('/layout.html?as=gm&bigMap=plain');
  await page.locator('main').waitFor();
  const read = await page.evaluate(async ({ scene, places }) => {
    const path = '/src/modules/expedition/playersMap.ts';
    const { makePlayersCopy } = (await import(/* @vite-ignore */ path)) as { makePlayersCopy: (...given: unknown[]) => Promise<Blob | null> };
    const canvas = document.createElement('canvas');
    canvas.width = 400;
    canvas.height = 200;
    const pen = canvas.getContext('2d')!;
    const fill = (colour: string, boxes: number[][]) => {
      pen.fillStyle = colour;
      for (const [x, y, w, h] of boxes) pen.fillRect(x!, y!, w!, h!);
    };
    fill('rgb(240, 235, 220)', [[0, 0, 400, 200]]);
    fill('rgb(90, 80, 60)', scene.drawn);
    fill('rgb(255, 0, 0)', scene.marks);
    const before = canvas.toDataURL('image/png');
    const picture = await new Promise<Blob>((done) => canvas.toBlob((b) => done(b!), 'image/png'));
    const grid = { width: 8, height: 4, pixels: 50, walls: scene.walls.map((line) => ({ line })), doors: scene.doors.map((line) => ({ line })) };
    const copy = await makePlayersCopy(picture, grid, scene.cleared, 'rgb(0, 0, 40)', new Set(scene.unfound));
    if (!copy) return null;
    pen.drawImage(await createImageBitmap(copy), 0, 0);
    const pixels = pen.getImageData(0, 0, 400, 200).data;
    let red = 0;
    for (let i = 0; i < pixels.length; i += 4) if (pixels[i]! > 150 && pixels[i + 1]! < 60 && pixels[i + 2]! < 60) red += 1;
    return { red, at: places.map(([x, y]) => [...pixels.slice((y * 400 + x) * 4, (y * 400 + x) * 4 + 3)]), before, after: canvas.toDataURL('image/png') };
  }, { scene, places });
  if (!read) return null;
  if (saved) {
    await page.goto('about:blank');
    await page.setContent(`<p>Before</p><img src="${read.before}"><p>After: the players’ copy</p><img src="${read.after}">`);
    await page.screenshot({ path: `test-results/layout-screens/${saved}.png` });
  }
  return { red: read.red, at: read.at };
}

// Purpose 1 and 3: nothing of the mark reaches the players' copy; the wall is there in the door's clear half, the floor
// is untouched, and the patch's other half, on a dark square, is dark.
test('a printed secret door not found yet is wall in the players’ copy', async ({ page }) => {
  expect(await copyOf(page, STRAIGHT, [[125, 95], [125, 70], [125, 105], [20, 20]], '1593-players-copy-before-after')).toEqual({ red: 0, at: [WALL, FLOOR, DARK, DARK] });
});

// Purpose 2: a found door is not painted over.
test('a found secret door stays as the picture prints it', async ({ page }) => {
  expect((await copyOf(page, { ...STRAIGHT, unfound: [] }, [[125, 95], [20, 20]]))?.at).toEqual([RED, DARK]);
});

// Purpose 4: past one end of the door there is no wall to take (a room's corner: the wall turns down there; the
// picture's edge: nothing at all; another door: its own print), so the whole door is painted from the other end.
const ONE_END: { name: string; scene: Scene }[] = [
  { name: 'at a room’s corner', scene: { ...STRAIGHT, drawn: [[100, 88, 300, 24], [88, 88, 24, 112]], walls: [[[2, 2], [8, 2]], [[2, 2], [2, 4]]], cleared: ALL } },
  { name: 'at the picture’s edge', scene: { ...STRAIGHT, marks: [[0, 86, 50, 28]], doors: [[[0, 2], [1, 2]]], cleared: ALL } },
  { name: 'beside another printed door', scene: { ...STRAIGHT, marks: [[100, 86, 50, 28], [150, 86, 50, 28]], doors: [[[2, 2], [3, 2]], [[3, 2], [4, 2]]], unfound: [0, 1], cleared: ALL } },
];
for (const { name, scene } of ONE_END) {
  test(`a printed secret door ${name} is wall all along`, async ({ page }) => {
    const places = scene.doors.flatMap(([a]): [number, number][] => [[a![0]! * 50 + 15, 100], [a![0]! * 50 + 35, 100]]);
    expect(await copyOf(page, scene, places)).toEqual({ red: 0, at: places.map(() => WALL) });
  });
}

// Purpose 4: where another wall meets the door's end (a corner, or a thin wall that ends on the door's wall), that wall
// stays whole up to the door's own wall, on both its sides.
test('a wall that meets a printed secret door’s end stays whole', async ({ page }) => {
  expect(await copyOf(page, ONE_END[0]!.scene, [[92, 113], [102, 113]], '1593-players-copy-corner')).toEqual({ red: 0, at: [WALL, WALL] });
  const thin: Scene = { ...STRAIGHT, drawn: [[0, 98, 400, 4], [98, 100, 4, 100]], walls: [[[0, 2], [8, 2]], [[2, 2], [2, 4]]], cleared: ALL };
  expect(await copyOf(page, thin, [[99, 108], [101, 113], [92, 108], [110, 108], [125, 100]], '1593-players-copy-thin-wall-beside')).toEqual({ red: 0, at: [WALL, WALL, FLOOR, FLOOR, WALL] });
});

// Purpose 4: across a corridor's end the walls only run away from the door. One of them, turned, closes the corridor:
// as a line where walls are lines, and as rock on the far side where the picture fills the rock. Where the corridor
// runs on past the door, both halves of the door take the same side.
test('a printed secret door across a corridor is wall, not an opening', async ({ page }) => {
  const scene: Scene = { ...STRAIGHT, drawn: [[96, 100, 8, 100], [146, 100, 8, 100]], walls: [[[2, 2], [2, 4]], [[3, 2], [3, 4]]], cleared: ALL };
  expect(await copyOf(page, scene, [[115, 100], [135, 100], [125, 110], [98, 113], [102, 110]], '1593-players-copy-corridor-end')).toEqual({ red: 0, at: [WALL, WALL, FLOOR, WALL, WALL] });
  const rock: Scene = { ...scene, drawn: [[0, 0, 400, 100], [0, 100, 100, 100], [150, 100, 250, 100]] };
  expect(await copyOf(page, rock, [[115, 95], [135, 95], [125, 105]])).toEqual({ red: 0, at: [WALL, WALL, FLOOR] });
  const through: Scene = { ...scene, drawn: [[0, 0, 100, 200], [150, 0, 250, 200]], walls: [[[2, 0], [2, 4]], [[3, 0], [3, 4]]] };
  // Wall from one side of the corridor to the other, with no gap at its ends.
  const across: [number, number][] = [[102, 93], [115, 93], [135, 93], [148, 93]];
  expect(await copyOf(page, through, [...across, [115, 107], [135, 107]], '1593-players-copy-corridor-through')).toEqual({ red: 0, at: [WALL, WALL, WALL, WALL, FLOOR, FLOOR] });
});

// Purpose 4: where a thin wall crosses the door's thin wall at the door's end, both walls stay whole.
test('two thin walls that cross at a printed secret door’s end stay whole', async ({ page }) => {
  const scene: Scene = { ...STRAIGHT, drawn: [[0, 98, 400, 4], [98, 0, 4, 200]], walls: [[[0, 2], [8, 2]], [[2, 0], [2, 4]]], cleared: ALL };
  const onWalls: [number, number][] = [[93, 100], [97, 100], [103, 100], [106, 100], [125, 100], [100, 90], [100, 96], [100, 104], [100, 110]];
  expect(await copyOf(page, scene, onWalls, '1593-players-copy-crossing')).toEqual({ red: 0, at: onWalls.map(() => WALL) });
});

// Purpose 5 (story 32): the GM's Players' view is what players see, so the printed mark is painted over there too, and
// the GM's own map keeps the picture as it is.
test('the Players’ view shows the picture with the secret door painted over', async ({ page }) => {
  await page.goto('/layout.html?as=gm&bigMap=plain');
  const png = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 24 * 50;
    canvas.height = 16 * 50;
    const pen = canvas.getContext('2d')!;
    pen.fillStyle = 'rgb(240, 235, 220)';
    pen.fillRect(0, 0, canvas.width, canvas.height);
    // The mark at the layout page's secret door, from (4, 6) to (5, 6).
    pen.fillStyle = 'rgb(255, 0, 0)';
    pen.fillRect(200, 286, 50, 28);
    return canvas.toDataURL('image/png').split(',')[1]!;
  });
  await page.route('https://files.example/**', (route) => route.fulfill({ contentType: 'image/png', headers: { 'access-control-allow-origin': '*' }, body: Buffer.from(png, 'base64') }));
  await page.reload();
  const dialog = page.getByRole('dialog');
  const map = dialog.locator('img[alt$=", the map"]');
  await expect(map).toBeVisible();
  await dialog.getByRole('switch', { name: 'Players’ view' }).click();
  // Three pieces: the door's two halves, and over them the wall's own on the side where no other wall turns away.
  await expect(dialog.locator('.big-map__painted')).toHaveCount(3);
  await page.screenshot({ path: 'test-results/layout-screens/1593-players-view.png' });
  await dialog.getByRole('switch', { name: 'Players’ view' }).click();
  // The dark, the grid lines, the doors, the lines, the numbers and the markers lie over the picture: taken away, so only
  // the picture shows.
  await page.addStyleTag({ content: '.big-map__dim, .big-map__over > rect, .door-mark, .door-mark__gap, .gm-map__marks, .gm-map__marker { display: none !important; }' });
  /** How many red pixels the screen shows of the map. */
  const redShown = async () => {
    const shot = (await map.screenshot()).toString('base64' as never);
    return page.evaluate(async (data) => {
      const image = await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob());
      const canvas = document.createElement('canvas');
      canvas.width = image.width;
      canvas.height = image.height;
      const pen = canvas.getContext('2d')!;
      pen.drawImage(image, 0, 0);
      const pixels = pen.getImageData(0, 0, image.width, image.height).data;
      let red = 0;
      for (let i = 0; i < pixels.length; i += 4) if (pixels[i]! > 150 && pixels[i + 1]! < 60 && pixels[i + 2]! < 60) red += 1;
      return red;
    }, shot);
  };
  const toggle = dialog.getByRole('switch', { name: 'Players’ view' });
  expect(await redShown()).toBeGreaterThan(50);
  await toggle.click();
  await expect(dialog.locator('.big-map__painted')).toHaveCount(3);
  expect(await redShown()).toBe(0);
  await toggle.click();
  await expect(dialog.locator('.big-map__painted')).toHaveCount(0);
  expect(await redShown()).toBeGreaterThan(50);
});
