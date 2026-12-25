// Temporary (#2191, line 19): which step leaves the labelled map's picture empty in WebKit. It goes with the repair.
// Each try makes the two drawings as labelledMap.spec.ts does, opens the map, reads its picture three times and then the
// picture's own file; a try that reads an empty picture fails and prints all of it.
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';

// Node's Buffer, which the pictures' bytes are served with (the tests' types leave Node's out).
declare const Buffer: { from(text: string, encoding: 'base64'): never };

const [W, H] = [24, 16];
const PARTS = [[2, 6, 8, 12, 'Gate hall'], [14, 2, 20, 8, 'Store'], [14, 10, 20, 16, 'Well room'], [20, 6, 23, 12, 'Stair'], [2, 2, 7, 6, 'Cistern'], [8, 8, 20, 10, '']] as const;

function pageOf(px: number, [left, top, right, bottom]: readonly [number, number, number, number], labels: boolean) {
  const [wide, tall] = [(W * px * 100) / (right - left), (H * px * 100) / (bottom - top)];
  const floor = PARTS.map(([a, b, c, d]) => `<rect x="${a * px}" y="${b * px}" width="${(c - a) * px}" height="${(d - b) * px}" fill="#ede4d7" stroke="#2a2620" stroke-width="${px / 8}"/>`).join('');
  const names = labels ? PARTS.map(([a, b, c, d, name]) => `<text x="${((a + c) / 2) * px}" y="${((b + d) / 2) * px}" font-size="${px * 0.7}" font-family="serif" text-anchor="middle" fill="#c00000">${name}</text>`).join('') : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${Math.round(wide)}" height="${Math.round(tall)}"><rect width="100%" height="100%" fill="#ff00ff"/><g transform="translate(${(wide * left) / 100} ${(tall * top) / 100})"><rect width="${W * px}" height="${H * px}" fill="#9d9487"/>${floor}${names}</g></svg>`;
}

async function open(page: Page): Promise<{ sheet: Locator; drawings: string[] }> {
  await page.goto('/layout.html?as=gm&bigMap=nogrid');
  const made = await page.evaluate(
    (texts) =>
      Promise.all(
        texts.map(async (text) => {
          const image = new Image();
          image.src = `data:image/svg+xml;base64,${btoa(text)}`;
          await image.decode();
          const canvas = document.createElement('canvas');
          [canvas.width, canvas.height] = [image.width, image.height];
          const pen = canvas.getContext('2d')!;
          pen.drawImage(image, 0, 0);
          const png = canvas.toDataURL('image/png').split(',')[1]!;
          const middle = () => pen.getImageData(canvas.width / 2, canvas.height / 2, 1, 1).data[3];
          const first = middle();
          pen.drawImage(image, 0, 0);
          return { png, seen: `${canvas.width}x${canvas.height}, png ${png.length}, alpha ${first}, drawn again ${middle()}` };
        }),
      ),
    [pageOf(100, [5, 10, 85, 90], true), pageOf(50, [0, 0, 80, 100], false)],
  );
  await page.route('https://files.example/**', (route) =>
    route.fulfill({ contentType: 'image/png', headers: { 'access-control-allow-origin': '*' }, body: Buffer.from(made[route.request().url().includes('gt-blank') ? 1 : 0]!.png, 'base64') }),
  );
  await page.goto('/layout.html?as=gm&bigMap=labelled');
  const sheet = page.getByRole('dialog', { name: 'Dungeon map' });
  await sheet.waitFor();
  await page.evaluate(() => document.fonts.ready);
  return { sheet, drawings: made.map((m) => m.seen) };
}

/** The light of a floor square and a rock square of the picture as it is on the page, with its size. */
const read = (picture: Locator) =>
  picture.evaluate(async (img) => {
    const image = img as HTMLImageElement;
    await image.decode();
    const canvas = document.createElement('canvas');
    [canvas.width, canvas.height] = [image.naturalWidth, image.naturalHeight];
    const pen = canvas.getContext('2d')!;
    pen.drawImage(image, 0, 0);
    const { data } = pen.getImageData(0, 0, canvas.width, canvas.height);
    const px = canvas.width / 24;
    return [`${canvas.width}x${canvas.height}`, ...[[3, 7], [0, 0]].map(([x, y]) => data[(Math.floor((y! + 0.25) * px) * canvas.width + Math.floor((x! + 0.25) * px)) * 4])].join(' ');
  });

for (let n = 0; n < 240; n++)
  test(`probe ${n}`, async ({ page }) => {
    await page.setViewportSize({ width: 1024, height: 768 });
    const { sheet, drawings } = await open(page);
    const picture = sheet.locator('.big-map__img');
    await expect(picture).toHaveAttribute('src', /^blob:/);
    const src = await picture.getAttribute('src');
    const [first, second] = [await read(picture), await read(picture)];
    await page.waitForTimeout(400);
    const third = await read(picture);
    const later = await picture.getAttribute('src');
    const file = await page.evaluate(async (url) => {
      try {
        const blob = await (await fetch(url!)).blob();
        const image = await createImageBitmap(blob);
        const canvas = document.createElement('canvas');
        [canvas.width, canvas.height] = [image.width, image.height];
        const pen = canvas.getContext('2d')!;
        pen.drawImage(image, 0, 0);
        return `${blob.size} bytes, floor ${[...pen.getImageData(325, 725, 1, 1).data].join(',')}`;
      } catch (error) {
        return String(error);
      }
    }, later);
    if (first !== '2400x1600 237 157') await page.screenshot({ path: `test-results/layout-screens/probe-${n}.png` });
    expect(first, JSON.stringify({ drawings, sameSrc: src === later, first, second, third, file })).toBe('2400x1600 237 157');
  });
