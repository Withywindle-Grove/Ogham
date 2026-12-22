// The players' copy of a level's picture and a printed secret door (#1593; hard rule 5; dungeon-maps story 30), in a real
// browser, since only a real canvas paints. The picture is invented: a wall across a pale floor, and a red mark printed
// where the secret door is. What it checks, in plain words:
//   1. While the door is not found, no red pixel is left in the copy, and the wall runs on across the door's place.
//   2. Once it is found, the copy keeps the picture as it is there.
//   3. The dark squares are still dark: the patch is painted before them.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';

/** Makes the copy of the invented picture on the page and reads it back: the red pixels, and three colours. */
async function copyOf(page: Page, unfound: boolean) {
  await page.goto('/layout.html?as=gm&bigMap=plain');
  await page.locator('main').waitFor();
  return page.evaluate(async (hide) => {
    const path = '/src/modules/expedition/playersMap.ts';
    const { makePlayersCopy } = (await import(/* @vite-ignore */ path)) as { makePlayersCopy: (...given: unknown[]) => Promise<Blob | null> };
    const canvas = document.createElement('canvas');
    canvas.width = 400;
    canvas.height = 200;
    const pen = canvas.getContext('2d')!;
    const box = (colour: string, x: number, y: number, w: number, h: number) => {
      pen.fillStyle = colour;
      pen.fillRect(x, y, w, h);
    };
    box('rgb(240, 235, 220)', 0, 0, 400, 200);
    box('rgb(90, 80, 60)', 0, 88, 400, 24);
    // The mark: over the wall from (1, 1) to (2, 1), 50 px a square, as wide as a printed door.
    box('rgb(255, 0, 0)', 100, 86, 50, 28);
    const picture = await new Promise<Blob>((done) => canvas.toBlob((b) => done(b!), 'image/png'));
    const doors = hide ? [{ line: [[2, 2], [3, 2]] }] : [];
    const grid = { width: 8, height: 4, pixels: 50 };
    const cleared = [[1, 1], [2, 1], [3, 1], [1, 2], [2, 2], [3, 2]];
    const copy = await makePlayersCopy(picture, grid, cleared, 'rgb(0, 0, 40)', doors);
    if (!copy) return null;
    const image = await createImageBitmap(copy);
    pen.drawImage(image, 0, 0);
    const pixels = pen.getImageData(0, 0, 400, 200).data;
    let red = 0;
    for (let i = 0; i < pixels.length; i += 4) if (pixels[i]! > 150 && pixels[i + 1]! < 60 && pixels[i + 2]! < 60) red += 1;
    const at = (x: number, y: number) => [...pixels.slice((y * 400 + x) * 4, (y * 400 + x) * 4 + 3)];
    return { red, door: at(125, 100), floor: at(125, 70), dark: at(20, 20) };
  }, unfound);
}

// Purpose 1 and 3: nothing of the mark reaches the players' copy, and the rest of the copy is as before.
test.fails('a printed secret door not found yet is wall in the players’ copy', async ({ page }) => {
  expect(await copyOf(page, true)).toEqual({ red: 0, door: [90, 80, 60], floor: [240, 235, 220], dark: [0, 0, 40] });
});

// Purpose 2: a found door is not painted over.
test('a found secret door stays as the picture prints it', async ({ page }) => {
  expect(await copyOf(page, false)).toMatchObject({ door: [255, 0, 0], dark: [0, 0, 40] });
});
