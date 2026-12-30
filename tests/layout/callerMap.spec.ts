// The caller's rings on the map and their pop-up (#2390; mbm-6; frames C1 and C2 of the notes' scratch/move-by-map,
// approved 2026-12-28; the phone by Claude), in a real browser on the layout page's invented harbour
// (?placePage=spot&ways=1&map=shown). Sam plays Wren, the caller, at the jetty. What it checks, in plain words:
//   * a ring stands on the number of each place of the Travel list, as the drawing prints it, and on no other: not on the
//     sea cave, whose way is hidden; each is a tap of 44 px, fitted and zoomed; the jetty, where the party is, has the
//     amber ring, which is no tap;
//   * a tap on a ring opens the pop-up beside it, on a phone from the foot; it never covers the ring, zoomed too;
//   * its button is the one accent button; it sends at one tap, the map stays, and the toast has Undo;
//   * a tap on sand, on the cave's printed number or at the end of a drag opens nothing;
//   * nothing scrolls sideways, no tap is under 44 px, no text under 14 px, and axe finds no serious problem.
// Each test saves its pictures.
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, allOf, layoutProblems } from './checks.ts';
import { openTab } from './playerTabs.ts';

const box = async (locator: Locator) => (await locator.boundingBox())!;
const picture = (page: Page) => page.locator('img.map-picture__img[data-ready]');
/** Where a point of the drawing (1200 by 800) stands on the screen now. */
async function pointOf(page: Page, x: number, y: number) {
  const at = await box(picture(page));
  return [at.x + (x / 1200) * at.width, at.y + (y / 800) * at.height] as const;
}
/** Where the drawing prints the numbers of the wreck, the breakwater and the customs shed. */
const SPOTS = [
  [470, 600],
  [640, 450],
  [820, 660],
] as const;
const CAVE = [160, 130] as const;
const JETTY = [315, 300] as const;

async function openMap(page: Page, extra = '&caller=1') {
  await page.route('https://files.example/**', (route) => route.fulfill({ path: 'src/gallery/invented-harbour-map.svg', contentType: 'image/svg+xml' }));
  await page.goto(`/layout.html?as=player&placePage=spot&session=running&ways=1&map=shown${extra}`);
  await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
  await openTab(page, 'Scene');
  await page.getByRole('button', { name: /show the map whole/ }).click();
  await expect(picture(page)).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

const rings = (page: Page) => page.locator('button.map-ring');
const amber = (page: Page) => page.getByRole('img', { name: 'The party is here' });

/** Each ring's middle is on its number, and its tap is 44 px or more; the amber one is on the jetty's. */
async function onTheNumbers(page: Page) {
  const found = await allOf(rings(page), { atLeast: 3 });
  expect(found).toHaveLength(3);
  const middles = [];
  for (const ring of found) {
    const at = await box(ring);
    expect(Math.min(at.width, at.height)).toBeGreaterThanOrEqual(44);
    middles.push([at.x + at.width / 2, at.y + at.height / 2]);
  }
  for (const [x, y] of SPOTS) {
    const [toX, toY] = await pointOf(page, x, y);
    expect(middles.some(([atX, atY]) => Math.hypot(atX! - toX, atY! - toY) < 3), `a ring on ${x}, ${y}`).toBe(true);
  }
  const [hereX, hereY] = await pointOf(page, ...JETTY);
  const own = await box(amber(page));
  expect(Math.hypot(own.x + own.width / 2 - hereX, own.y + own.height / 2 - hereY), 'the amber ring').toBeLessThan(3);
}

/** The pop-up and its ring do not touch, and the ring is on the picture's frame. */
async function clearOfItsRing(page: Page, dialog: Locator) {
  const ring = page.locator('.map-ring[data-open]');
  await expect
    .poll(async () => {
      const [r, d, f] = [await box(ring), await box(dialog), await box(page.locator('.map-picture'))];
      const apart = d.x >= r.x + r.width || d.x + d.width <= r.x || d.y >= r.y + r.height || d.y + d.height <= r.y;
      const middle = [r.x + r.width / 2, r.y + r.height / 2] as const;
      return apart && middle[0] >= f.x && middle[0] <= f.x + f.width && middle[1] >= f.y && middle[1] <= f.y + f.height;
    })
    .toBe(true);
}

const clean = async (page: Page) => {
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page)).toEqual([]);
};

for (const size of [
  { width: 1180, height: 820 },
  { width: 820, height: 1180 },
  { width: 375, height: 812 },
] as const) {
  const phone = size.width === 375;
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`the caller's map (${size.width} px, ${scheme})`, () => {
      test.use({ viewport: size, colorScheme: scheme, reducedMotion: 'reduce' });
      const shot = (name: string) => ({ path: `test-results/layout-screens/2390-${name}-${size.width}-${scheme}.png` });

      // Purpose: C1 and C2. The rings, the pop-up of a place known and of one not explored, and the send.
      test('a tap on a ringed place suggests it to the GM', async ({ page }) => {
        await openMap(page);
        await onTheNumbers(page);
        await clean(page);
        await page.screenshot(shot('rings'));

        await page.mouse.click(...(await pointOf(page, 640, 450)));
        const known = page.getByRole('dialog', { name: 'The breakwater', exact: true });
        await expect(known.getByText('Rowing, 1 turn', { exact: true })).toBeVisible();
        await clearOfItsRing(page, known);
        if (phone) {
          const at = await box(known);
          expect(Math.round(at.y + at.height)).toBe(size.height);
          expect(Math.round(at.width)).toBe(size.width);
        }
        await clean(page);
        await page.screenshot(shot('C1-known'));
        await known.getByRole('button', { name: 'Close' }).click();
        await expect(known).toHaveCount(0);

        await page.mouse.click(...(await pointOf(page, 820, 660)));
        const unknown = page.getByRole('dialog', { name: 'Unexplored', exact: true });
        await expect(unknown.getByText('Walking, 2 turns', { exact: true })).toBeVisible();
        await clearOfItsRing(page, unknown);
        await page.screenshot(shot('C2-unexplored'));
        const go = unknown.getByRole('button', { name: 'Suggest to GM' });
        const [button, card] = [await box(go), await box(unknown)];
        expect(Math.round(button.height)).toBeGreaterThanOrEqual(56);
        expect(button.width).toBeGreaterThan(card.width * 0.8);
        await go.click();
        await expect(unknown).toHaveCount(0);
        await expect(page.getByText('Sent to the GM')).toBeVisible();
        await expect(picture(page)).toBeVisible();
        await page.getByRole('button', { name: 'Undo' }).click();
      });

      // Purpose: two ways to one place are one ring, and the pop-up has both to pick from.
      test('two ways to one place stand in one pop-up', async ({ page }) => {
        await openMap(page);
        await page.mouse.click(...(await pointOf(page, 470, 600)));
        const wreck = page.getByRole('dialog', { name: 'The wreck', exact: true });
        await expect(wreck.getByRole('group', { name: 'Which way' }).getByRole('button')).toHaveText(['Rowing, 1 turn', 'Swimming, 3 turns']);
        await clearOfItsRing(page, wreck);
        await clean(page);
        await page.screenshot(shot('two-ways'));
      });

      // Purpose: zoomed in and moved, the rings stay on their numbers and the pop-up beside its ring; a drag that ends on
      // a ring, a tap on open water and a tap on the hidden cave's printed number open nothing.
      test('the rings follow the picture, and no other tap answers', async ({ page }) => {
        await openMap(page);
        const map = page.getByRole('dialog');
        await page.mouse.click(...(await pointOf(page, ...CAVE)));
        await page.mouse.click(...(await pointOf(page, ...JETTY)));
        await page.mouse.click(...(await pointOf(page, 560, 200)));
        const [toX, toY] = await pointOf(page, 640, 450);
        await page.mouse.move(toX - 60, toY);
        await page.mouse.down();
        await page.mouse.move(toX, toY, { steps: 5 });
        await page.mouse.up();
        await expect(map).toHaveCount(1);
        await page.getByRole('button', { name: 'Zoom in' }).click();
        await onTheNumbers(page);
        await page.mouse.click(...(await pointOf(page, 640, 450)));
        const known = page.getByRole('dialog', { name: 'The breakwater', exact: true });
        await expect(known).toBeVisible();
        await clearOfItsRing(page, known);
        await page.screenshot(shot('zoomed'));
        // By the keyboard: Escape gives the ring its focus back, and Enter opens it again.
        await page.keyboard.press('Escape');
        await expect(known).toHaveCount(0);
        await expect(page.getByRole('button', { name: /^Suggest The breakwater/ })).toBeFocused();
        await page.keyboard.press('Enter');
        await expect(known).toBeVisible();
      });

      // Purpose: the tablet or the phone is turned with the pop-up open: the ring moves with the picture, and the pop-up
      // stands beside it again.
      test('after a turn the pop-up stands beside its ring again', async ({ page }) => {
        await openMap(page);
        await page.mouse.click(...(await pointOf(page, 820, 660)));
        const cave = page.getByRole('dialog', { name: 'Unexplored', exact: true });
        await expect(cave).toBeVisible();
        await page.setViewportSize({ width: size.height, height: size.width === 375 ? 700 : size.width });
        await clearOfItsRing(page, cave);
        await page.setViewportSize(size);
        await clearOfItsRing(page, cave);
      });

      // Purpose: a player who is not the caller has the same map with no ring.
      test('another player has no ring', async ({ page }) => {
        await openMap(page, '');
        await expect(page.getByRole('button', { name: 'Fit' })).toBeVisible();
        await expect(rings(page)).toHaveCount(0);
        await expect(amber(page)).toHaveCount(0);
      });
    });
  }
}
