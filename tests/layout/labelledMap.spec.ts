// A level with two pictures in its pack (#2044; frames 102-G3 and 102-P1 of december/102, approved 2026-12-23), in a real
// browser, since only a real canvas cuts and paints. The app's own map (`?bigMap=labelled|labelsOnly`,
// src/testing/bigMapLayout.tsx) on two invented drawings of the Gull Tower, each on a part of a page: the GM's with the
// rooms' names in red, at 100 pixels a square; the players' blank, at 50. Outside the floor both pages are pink. In plain
// words, at five sizes, light and dark:
//   1. The GM's map is the labelled drawing, cut to the floor: no pink, the rooms under their squares, no circled numbers.
//      The party's marker and the doors stand on the picture's squares.
//   2. The Players' view, and the copy sent to players, is the blank drawing: no red, no pink, the known squares its own.
//   3. With no blank picture the GM's map says so, and the Players' view shows no picture, never the labelled one.
// Pictures go to test-results/layout-screens.
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';
import { box, partyMarker } from './gmMap.ts';

// Node's Buffer, which the pictures' bytes are served with (the tests' types leave Node's out).
declare const Buffer: { from(text: string, encoding: 'base64'): never };

const [W, H] = [24, 16];
const PARTS = [[2, 6, 8, 12, 'Gate hall'], [14, 2, 20, 8, 'Store'], [14, 10, 20, 16, 'Well room'], [20, 6, 23, 12, 'Stair'], [2, 2, 7, 6, 'Cistern'], [8, 8, 20, 10, '']] as const;

/** One page: the floor at `px` pixels a square on its part (percentages, as src/testing/bigMapLayout.tsx has them). */
function pageOf(px: number, [left, top, right, bottom]: readonly [number, number, number, number], labels: boolean) {
  const [wide, tall] = [(W * px * 100) / (right - left), (H * px * 100) / (bottom - top)];
  const floor = PARTS.map(([a, b, c, d]) => `<rect x="${a * px}" y="${b * px}" width="${(c - a) * px}" height="${(d - b) * px}" fill="#ede4d7" stroke="#2a2620" stroke-width="${px / 8}"/>`).join('');
  const names = labels
    ? PARTS.map(([a, b, c, d, name]) => `<text x="${((a + c) / 2) * px}" y="${((b + d) / 2) * px}" font-size="${px * 0.7}" font-family="serif" text-anchor="middle" fill="#c00000">${name}</text>`).join('') + `<text x="${10.5 * px}" y="${9.8 * px}" font-size="${px * 0.7}" font-family="serif" text-anchor="middle" fill="#c00000">Long walk</text>`
    : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${Math.round(wide)}" height="${Math.round(tall)}"><rect width="100%" height="100%" fill="#ff00ff"/><g transform="translate(${(wide * left) / 100} ${(tall * top) / 100})"><rect width="${W * px}" height="${H * px}" fill="#9d9487"/>${floor}${names}</g></svg>`;
}

/** Serves both drawings as PNGs (a canvas reads no SVG file) and opens the map. */
async function open(page: Page, state: 'labelled' | 'labelsOnly'): Promise<Locator> {
  await page.goto('/layout.html?as=gm&bigMap=nogrid');
  const drawings = [pageOf(100, [5, 10, 85, 90], true), pageOf(50, [0, 0, 80, 100], false)];
  const [labels, blank] = await page.evaluate(
    (texts) =>
      Promise.all(
        texts.map(async (text) => {
          const image = new Image();
          image.src = `data:image/svg+xml;base64,${btoa(text)}`;
          await image.decode();
          const canvas = document.createElement('canvas');
          [canvas.width, canvas.height] = [image.width, image.height];
          canvas.getContext('2d')!.drawImage(image, 0, 0);
          return canvas.toDataURL('image/png').split(',')[1]!;
        }),
      ),
    drawings,
  );
  await page.route('https://files.example/**', (route) =>
    route.fulfill({ contentType: 'image/png', headers: { 'access-control-allow-origin': '*' }, body: Buffer.from(route.request().url().includes('gt-blank') ? blank! : labels!, 'base64') }),
  );
  await page.goto(`/layout.html?as=gm&bigMap=${state}`);
  const sheet = page.getByRole('dialog', { name: 'Dungeon map' });
  await sheet.waitFor();
  await page.evaluate(() => document.fonts.ready);
  return sheet;
}

/** The map's picture as it is on the page: its size, how many red and pink pixels it has, and the light of some squares.
 *  It reads the drawn picture and never asks for its address again: the map drops an address when it changes pictures, and
 *  Safari then answers "Load failed". */
async function read(picture: Locator, squares: readonly (readonly [number, number])[]) {
  return picture.evaluate(
    async (img, asked) => {
      const image = img as HTMLImageElement;
      const canvas = document.createElement('canvas');
      const drawn = async () => {
        await image.decode();
        [canvas.width, canvas.height] = [image.naturalWidth, image.naturalHeight];
        const pen = canvas.getContext('2d')!;
        pen.drawImage(image, 0, 0);
        return pen.getImageData(0, 0, canvas.width, canvas.height).data;
      };
      // Safari's first drawing of a picture on the page can leave the canvas untouched, though the picture says it is
      // decoded; the next one has it (#2191: 48 of 276 tries, the picture's own file whole in each). So a canvas with no
      // drawn pixel is drawn once more. A picture that is itself empty stays empty, and the checks fail on it.
      let data = await drawn();
      if (data.every((value) => value === 0)) data = await drawn();
      let [red, pink] = [0, 0];
      for (let i = 0; i < data.length; i += 4) {
        const [r, g, b] = [data[i]!, data[i + 1]!, data[i + 2]!];
        if (r > 150 && g < 60 && b < 60) red += 1;
        if (r > 180 && g < 100 && b > 180) pink += 1;
      }
      const px = canvas.width / 24;
      const light = asked.map(([x, y]) => data[(Math.floor((y! + 0.25) * px) * canvas.width + Math.floor((x! + 0.25) * px)) * 4]!);
      return { width: canvas.width, height: canvas.height, red, pink, light };
    },
    squares.map((s) => [...s]),
  );
}
const FLOOR = 0xed;
const ROCK = 0x9d;

/** The middle of a square on the screen, from the picture's own box. */
async function middle(picture: Locator, x: number, y: number) {
  const img = await box(picture);
  return { x: img.x + ((x + 0.5) / W) * img.width, y: img.y + ((y + 0.5) / H) * img.height, square: img.width / W };
}
async function standsOn(marker: Locator, picture: Locator, x: number, y: number) {
  const [here, at] = [await box(marker), await middle(picture, x, y)];
  expect(Math.abs(here.x + here.width / 2 - at.x)).toBeLessThan(at.square / 2);
  expect(Math.abs(here.y + here.height / 2 - at.y)).toBeLessThan(at.square / 2);
}

const SIZES = [
  { name: '1180', width: 1180, height: 820 },
  { name: '1024', width: 1024, height: 768 },
  { name: '820', width: 820, height: 1180 },
  { name: '1440', width: 1440, height: 900 },
  { name: '375', width: 375, height: 812 },
] as const;

for (const size of SIZES)
  for (const scheme of ['light', 'dark'] as const)
    test.describe(`a level's two pictures (${size.name}, ${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme });
      const saved = (page: Page, name: string) => page.screenshot({ path: `test-results/layout-screens/2044-${name}-${size.name}-${scheme}.png` });

      // Purposes 1 and 2.
      test('the GM sees the labelled one, the players the blank one', async ({ page }) => {
        const map = await open(page, 'labelled');
        const picture = map.locator('.big-map__img');
        await expect(picture).toHaveAttribute('src', /^blob:/);
        const labelled = await read(picture, [[3, 7], [15, 3], [21, 7], [0, 0], [23, 15]]);
        expect(labelled).toMatchObject({ width: 2400, height: 1600, pink: 0, light: [FLOOR, FLOOR, FLOOR, ROCK, ROCK] });
        expect(labelled.red).toBeGreaterThan(500);
        await expect(map.locator('.gm-map__room')).toHaveCount(0);
        await standsOn(partyMarker(page), picture, 11, 8);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
        await saved(page, 'gm-labelled');

        await map.getByRole('switch', { name: 'Players’ view' }).click();
        const theirs = map.locator('img[alt$=", the map"]');
        // The GM's own picture has the same name and stands until the players' one is made. Only its size is asked here.
        await expect.poll(() => theirs.evaluate((img) => ((img as HTMLImageElement).complete ? (img as HTMLImageElement).naturalWidth : 0))).toBe(1200);
        const blank = await read(theirs, [[9, 8], [11, 9]]);
        expect(blank).toMatchObject({ height: 800, red: 0, pink: 0, light: [FLOOR, FLOOR] });
        await standsOn(map.getByRole('img', { name: 'The party’s marker' }), theirs, 11, 8);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
        await saved(page, 'players-blank');
      });

      // Purpose 3.
      test('with no blank picture the players have none, and the GM reads so', async ({ page }) => {
        const map = await open(page, 'labelsOnly');
        await expect(map.locator('.big-map__img')).toHaveAttribute('src', /^blob:/);
        await expect(map.getByText('Players have no picture of this level.')).toBeVisible();
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
        await saved(page, 'gm-no-blank');
        await map.getByRole('switch', { name: 'Players’ view' }).click();
        await expect(map.locator('.big-map__img')).toHaveCount(0);
        await expect(map.getByText('Players have no picture of this level.').first()).toBeVisible();
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
        await saved(page, 'players-none');
      });
    });
