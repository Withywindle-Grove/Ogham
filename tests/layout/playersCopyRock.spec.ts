// The whole level shown on a map with open rock and a hidden room (#1816; hard rule 5; Francis, 23 Dec 2026: "Copy the
// map's own rock"), in a real browser, since only a real canvas paints. The picture is an invented printed map of the
// layout page's Gull Tower (`?bigMap=rock`, src/testing/bigMapLayout.tsx): thick walls, hatching round them on white
// paper, a grid. The cistern (room 5) lies behind a secret door not found yet. What it checks, in plain words:
//   1. The players' copy has nothing of the cistern: no dark box, no floor, no wall of its own. Its place is as light as
//      open rock, and the gate hall's wall, which it shared, is still whole.
//   2. What players could see before is untouched: every square not covered is the printed picture's own, pixel by pixel.
//   3. The Players' view on the GM's map shows that same copy, with nothing darkened over it, and the player's own map
//      too, at 1180 × 820 and 375 px, light and dark.
//   4. On a map drawn with dark rock the cover is dark rock.
//   5. The grid's lines in the gate hall run on to its wall where the secret door is, as they do all along it.
// Pictures go to test-results/layout-screens. A map with no open rock stays dark: rockCover.test.ts.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

// Node's Buffer, which the picture's bytes are served with (the tests' types leave Node's out).
declare const Buffer: { from(text: string, encoding: 'base64'): never };

const PX = 50;
const [W, H] = [24, 16];
/** The tower's rooms and its corridor, in squares; the cistern is last. */
const PARTS = [[2, 6, 8, 12], [14, 2, 20, 8], [14, 10, 20, 16], [20, 6, 23, 12], [8, 8, 17, 10], [2, 2, 7, 6]];
/** Its doors as printed: the one onto the rock, and those between rooms; the secret one is printed as an S. */
const DOORS = [[2, 9, 2, 10], [8, 8, 8, 9], [15, 8, 16, 8], [16, 10, 17, 10], [20, 7, 20, 8]];

/** The printed map: `hatched` white paper with hatching round the rooms, or `dark` rock filled in. */
function printed(kind: 'hatched' | 'dark', withCistern = true): string {
  const parts = withCistern ? PARTS : PARTS.slice(0, -1);
  // The same scratches each time (a small mixing of a counter), so two pictures can be compared.
  let n = 7;
  const chance = () => {
    n = (n * 16807) % 2147483647;
    return n / 2147483647;
  };
  const hatch: string[] = [];
  const inside = (x: number, y: number) => parts.some(([a, b, c, d]) => x > a! && x < c! && y > b! && y < d!);
  const near = (x: number, y: number) => Math.min(...parts.map(([a, b, c, d]) => Math.hypot(Math.max(a! - x, 0, x - c!), Math.max(b! - y, 0, y - d!))));
  for (let y = 0.15; y < H; y += 0.34)
    for (let x = 0.15; x < W; x += 0.34) {
      const [turn, a, b] = [chance() * Math.PI, chance(), chance()];
      if (inside(x, y) || near(x, y) > 0.55 + a * 0.2) continue;
      for (const off of [-0.09, 0, 0.09]) {
        const [cx, cy] = [(x + b * 0.08 - Math.sin(turn) * off) * PX, (y + Math.cos(turn) * off) * PX];
        const [dx, dy] = [Math.cos(turn) * 0.17 * PX, Math.sin(turn) * 0.17 * PX];
        hatch.push(`M${(cx - dx).toFixed(1)} ${(cy - dy).toFixed(1)}L${(cx + dx).toFixed(1)} ${(cy + dy).toFixed(1)}`);
      }
    }
  const paper = kind === 'hatched' ? '#fbfaf6' : '#3d3a38';
  const floors = parts.map(([a, b, c, d]) => `<rect x="${a! * PX}" y="${b! * PX}" width="${(c! - a!) * PX}" height="${(d! - b!) * PX}" fill="#fbfaf6"/>`).join('');
  const walls = parts.map(([a, b, c, d]) => `<rect x="${a! * PX}" y="${b! * PX}" width="${(c! - a!) * PX}" height="${(d! - b!) * PX}" fill="none" stroke="#1d1b19" stroke-width="8"/>`).join('');
  const grid = Array.from({ length: W + 1 }, (_, i) => `M${i * PX} 0V${H * PX}`).join('') + Array.from({ length: H + 1 }, (_, i) => `M0 ${i * PX}H${W * PX}`).join('');
  const doors = DOORS.map(([a, b, c, d]) => {
    const upright = a === c;
    const [x, y] = [((a! + c!) / 2) * PX, ((b! + d!) / 2) * PX];
    const [w, h] = upright ? [14, 40] : [40, 14];
    return `<rect x="${x - w / 2}" y="${y - h / 2}" width="${w}" height="${h}" fill="#fbfaf6" stroke="#1d1b19" stroke-width="3"/>`;
  }).join('');
  const secret = withCistern ? `<rect x="202" y="288" width="46" height="24" fill="#fbfaf6"/><text x="225" y="312" font-size="34" font-family="serif" font-weight="bold" text-anchor="middle" fill="#1d1b19">S</text><text x="225" y="215" font-size="44" font-family="serif" text-anchor="middle" fill="#1d1b19">5</text>` : '';
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${W * PX}" height="${H * PX}" viewBox="0 0 ${W * PX} ${H * PX}"><rect width="100%" height="100%" fill="${paper}"/>` +
    (kind === 'hatched' ? `<path d="${hatch.join('')}" stroke="#1d1b19" stroke-width="1.6" stroke-linecap="round" fill="none"/>` : '') +
    `${floors}<path d="${grid}" stroke="#8a8478" stroke-opacity="0.45" stroke-width="1"/>${walls}${doors}${secret}</svg>`
  );
}

/** The drawing as a PNG's base64: a canvas reads no SVG file. */
async function png(page: Page, svg: string): Promise<string> {
  return page.evaluate(async (text) => {
    const image = new Image();
    image.src = `data:image/svg+xml;base64,${btoa(text)}`;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = image.width;
    canvas.height = image.height;
    canvas.getContext('2d')!.drawImage(image, 0, 0);
    return canvas.toDataURL('image/png').split(',')[1]!;
  }, svg);
}

const serve = (page: Page, base64: string) =>
  page.route('https://files.example/**', (route) => route.fulfill({ contentType: 'image/png', headers: { 'access-control-allow-origin': '*' }, body: Buffer.from(base64, 'base64') }));

/** Opens the GM's map on the printed picture, shows the whole level, and gives the Players' view's picture. */
async function shownWhole(page: Page, base64: string): Promise<string> {
  await serve(page, base64);
  await page.goto('/layout.html?as=gm&bigMap=rock');
  const map = page.getByRole('dialog').first();
  await map.getByRole('button', { name: 'Reveal' }).click();
  const popup = page.getByRole('dialog', { name: /Reveal to the players/ });
  await popup.getByRole('checkbox', { name: /The whole Ground floor/ }).check();
  await popup.getByRole('button', { name: 'Reveal', exact: true }).click();
  await expect(page.getByText('Shown to the players: Ground floor')).toBeVisible();
  await map.getByRole('switch', { name: 'Players’ view' }).click();
  const picture = map.locator('img[alt$=", the map"]');
  await expect(picture).toHaveAttribute('src', /^blob:/);
  return page.evaluate(async (src) => {
    const bytes = new Uint8Array(await (await fetch(src)).arrayBuffer());
    let text = '';
    for (const b of bytes) text += String.fromCharCode(b);
    return btoa(text);
  }, (await picture.getAttribute('src'))!);
}

/** Per square, row by row: its mean light, and how many of its pixels differ from the other picture's. */
async function compared(page: Page, one: string, other: string) {
  return page.evaluate(async ([a, b]) => {
    const read = async (data: string) => {
      const image = await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob());
      const canvas = document.createElement('canvas');
      canvas.width = image.width;
      canvas.height = image.height;
      const pen = canvas.getContext('2d')!;
      pen.drawImage(image, 0, 0);
      return pen.getImageData(0, 0, image.width, image.height).data;
    };
    const [p, q] = [await read(a!), await read(b!)];
    const out: { light: number; changed: number }[] = [];
    for (let y = 0; y < 16; y += 1)
      for (let x = 0; x < 24; x += 1) {
        let [light, changed] = [0, 0];
        for (let v = 0; v < 50; v += 1)
          for (let u = 0; u < 50; u += 1) {
            const i = ((y * 50 + v) * 1200 + x * 50 + u) * 4;
            light += p[i]!;
            if ([0, 1, 2].some((c) => Math.abs(p[i + c]! - q[i + c]!) > 8)) changed += 1;
          }
        out.push({ light: light / 2500, changed });
      }
    return out;
  }, [one, other]);
}
const at = <T>(squares: T[], x: number, y: number) => squares[y * W + x]!;

/** Saves the printed map and the players' copy, one above the other. */
async function saved(page: Page, before: string, after: string, name: string) {
  await page.unroute('https://files.example/**');
  await page.goto('about:blank');
  await page.setContent(`<p>The GM's picture</p><img src="data:image/png;base64,${before}"><p>What players get</p><img src="data:image/png;base64,${after}">`);
  await page.screenshot({ path: `test-results/layout-screens/${name}.png`, fullPage: true });
}

// Purposes 1 and 2: the hatched map.
test('the players’ copy of a level shown whole has open rock where the hidden room is', async ({ page }) => {
  await page.goto('/layout.html?as=gm&bigMap=plain');
  const before = await png(page, printed('hatched'));
  const after = await shownWhole(page, before);
  const copy = await compared(page, after, before);
  const clean = await compared(page, after, await png(page, printed('hatched', false)));
  // Two squares or more from every known room, the cistern's place is bare paper with its grid, as open rock is.
  for (const [x, y] of [[2, 2], [4, 2], [6, 2], [3, 3], [5, 4]] as const) expect(at(copy, x, y).light, `square ${x}, ${y}`).toBeGreaterThan(235);
  // Along the gate hall's wall it is hatched rock: darker than bare paper, far from the fog's dark.
  for (const x of [3, 4, 5]) {
    expect(at(copy, x, 5).light, `square ${x}, 5`).toBeGreaterThan(130);
    expect(at(copy, x, 5).light, `square ${x}, 5`).toBeLessThan(235);
  }
  // The gate hall's own squares are the clean map's to the pixel: the S is gone, and no grid line stops short (purpose 5).
  for (const [x, y] of [[2, 6], [3, 6], [4, 6], [5, 6], [6, 6], [4, 8]] as const) expect(at(clean, x, y).changed, `square ${x}, ${y}`).toBe(0);
  // Everything else is the printed picture's own: all but the cistern's squares, the rock round them, the secret door's
  // place, and the bit of rock closed in between rooms 2, 3 and 4, which nobody can reach (rock over rock).
  const covered = (x: number, y: number) => (x >= 1 && x <= 7 && y >= 1 && y <= 6) || (x >= 17 && x <= 19 && y >= 8 && y <= 9);
  const elsewhere = copy.flatMap((s, i) => (s.changed > 0 && !covered(i % W, Math.floor(i / W)) ? [`${i % W}, ${Math.floor(i / W)}`] : []));
  await saved(page, before, after, '1816-hatched-before-after');
  expect(elsewhere).toEqual([]);
});

// Purpose 4: rock filled in dark.
test('on a map with dark rock the hidden room is dark rock', async ({ page }) => {
  await page.goto('/layout.html?as=gm&bigMap=plain');
  const before = await png(page, printed('dark'));
  const after = await shownWhole(page, before);
  const clean = await compared(page, after, await png(page, printed('dark', false)));
  for (let y = 1; y < 6; y += 1) for (let x = 1; x < 8; x += 1) expect(at(clean, x, y).changed, `square ${x}, ${y}`).toBeLessThan(130);
  await saved(page, before, after, '1816-dark-before-after');
});

// Purpose 3: the two screens it is seen on. Nothing is darkened over the copy, which would show the hidden room's place.
for (const size of [{ name: 'tablet', width: 1180, height: 820 }, { name: 'phone', width: 375, height: 812 }] as const)
  for (const scheme of ['light', 'dark'] as const)
    test.describe(`the whole level on screen (${size.name}, ${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme });

      test('the Players’ view and the players’ own map show the copy, with nothing darkened over it', async ({ page }) => {
        await page.goto('/layout.html?as=gm&bigMap=plain');
        const copy = await shownWhole(page, await png(page, printed('hatched')));
        const bare = async () => {
          const map = page.getByRole('dialog').first();
          await expect(map.locator('img[alt$=", the map"]')).toBeVisible();
          await expect(map.locator('.big-map__dim--dark')).toHaveCount(1);
          await expect(map.locator('.big-map__dim--dark')).toHaveAttribute('d', '');
          await expect(map.locator('.big-map__painted')).toHaveCount(0);
          await expect(map.getByRole('img', { name: 'The party’s marker' })).toBeVisible();
          expect(await layoutProblems(page)).toEqual([]);
          expect(await accessibilityProblems(page)).toEqual([]);
        };
        await bare();
        await page.screenshot({ path: `test-results/layout-screens/1816-players-view-${size.name}-${scheme}.png` });
        await page.unroute('https://files.example/**');
        await serve(page, copy);
        await page.goto('/layout.html?as=gm&playersMap=rock');
        await page.getByRole('button', { name: /the map: show the map whole/ }).click();
        await bare();
        await page.screenshot({ path: `test-results/layout-screens/1816-players-map-${size.name}-${scheme}.png` });
      });
    });
