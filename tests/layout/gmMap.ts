// The GM's dungeon map on the layout page (`?as=gm&bigMap=<state>`, src/testing/bigMapLayout.tsx), for the specs that
// open it (#1792): the picture it is served, and a finger on its squares.
import { expect, type Locator, type Page } from '@playwright/test';

/** The picture's pixels a square, and the ground floor's size in squares. */
export const PX = 50;
const [WIDE, TALL] = [24, 16];

export const box = async (l: Locator) => {
  const b = await l.boundingBox();
  if (!b) throw new Error('not drawn');
  return b;
};

/** The ground floor's picture: grey rock, five pale rooms and the corridor to the stair's room. */
export function groundFloor(width = WIDE, height = TALL) {
  const parts = [[2, 6, 8, 12], [14, 2, 20, 8], [14, 10, 20, 16], [20, 6, 23, 12], [2, 2, 7, 6], [8, 8, 20, 10]] as const;
  const drawn = parts.map(([a, b, c, d]) => `<rect x="${a * PX}" y="${b * PX}" width="${(c - a) * PX}" height="${(d - b) * PX}" fill="#ede4d7" stroke="#2a2620" stroke-width="6"/>`);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width * PX}" height="${height * PX}" viewBox="0 0 ${width * PX} ${height * PX}"><rect width="100%" height="100%" fill="#9d9487"/>${drawn.join('')}</svg>`;
}

/** Opens the GM's map in a state, its picture drawn. */
export async function openGmMap(page: Page, state: string): Promise<Locator> {
  const body = state === 'large' ? groundFloor(40, 30) : groundFloor();
  await page.route('https://files.example/**', (route) => route.fulfill({ contentType: 'image/svg+xml', body }));
  await page.goto(`/layout.html?as=gm&bigMap=${state}`);
  const sheet = page.getByRole('dialog', { name: 'Dungeon map' });
  await sheet.waitFor();
  await page.evaluate(() => document.fonts.ready);
  await expect(sheet.locator('.big-map__img')).toBeVisible();
  return sheet;
}

export const partyMarker = (page: Page) => page.getByRole('img', { name: 'The party’s marker: drag it to draw a plan' });

/** A square's middle on the screen. */
export async function squareOnScreen(page: Page, x: number, y: number) {
  const img = await box(page.locator('.big-map__img'));
  const scale = img.width / (WIDE * PX);
  return { x: img.x + (x + 0.5) * PX * scale, y: img.y + (y + 0.5) * PX * scale };
}

/** The marker on the players' map, where a drag draws a way to suggest (#1794). */
export const playersMarker = (page: Page) => page.getByRole('img', { name: 'The party’s marker: drag it to draw a way to suggest' });

/** Drags the party's marker over these squares' middles; `hold`: held still past the hold time first, so it is put down. */
export async function dragMarker(page: Page, over: readonly (readonly [number, number])[], hold = false, marker = partyMarker(page)) {
  const from = await box(marker);
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  if (hold) await page.waitForTimeout(700);
  for (const [x, y] of over) {
    const to = await squareOnScreen(page, x, y);
    await page.mouse.move(to.x, to.y, { steps: 8 });
  }
  await page.mouse.up();
}
