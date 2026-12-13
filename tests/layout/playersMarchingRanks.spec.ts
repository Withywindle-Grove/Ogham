// The players' marching order as ranks left to right (LA-T7 #899; la-13, frame 79-12, approved 2026-12-09), in a real
// browser on the layout page's invented harbour, as a player sees it on their Scene. What it checks, in plain words:
//   * six characters in three ranks (`&party=six`): one column per rank, front first from left to right; a rank's
//     characters stacked in their order, each the circle alone (#1128), centred in its column;
//     "Front → Rear" on the title line; the card no taller than its bound, and nothing outside it;
//   * six ranks of one (`&ranks=single`): the ranks wrap onto a second line on a phone, still in order;
//   * the GM's own card keeps its ranks top to bottom;
//   * nothing scrolls sideways, every tap is 44 px, no text is under 14 px, and axe finds no serious problem, at 1180,
//     1440 and 375 px, in light and dark. Each test saves its picture (test-results/layout-screens).
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

async function openScene(page: Page, extra: string) {
  await page.goto(`/layout.html?as=player&placePage=spots&session=running&party=six${extra}`);
  await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
  await page.getByRole('navigation', { name: 'Main' }).getByRole('button', { name: 'Scene' }).click();
  await expect(page.getByRole('list', { name: 'Marching order, front to back' })).toBeVisible();
}

const card = (page: Page) => page.locator('section.marching');
const ranks = (page: Page) => page.getByRole('list', { name: 'Marching order, front to back' }).getByRole('listitem');
/** Each rank's circles' names, front first: the start of each circle's label ("Ash, 12 of 12 hit points. Details"). */
const namesByRank = async (page: Page) =>
  Promise.all((await ranks(page).all()).map(async (r) => (await r.locator('.party-circle').evaluateAll((els) => els.map((el) => el.getAttribute('aria-label') ?? ''))).map((l) => l.split(/[,.]/)[0]!)));

for (const size of [
  { name: 'tablet', width: 1180, height: 820, phone: false, tallest: 360 },
  { name: 'pc', width: 1440, height: 900, phone: false, tallest: 360 },
  { name: 'phone', width: 375, height: 812, phone: true, tallest: 420 },
] as const) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`the players' marching order as ranks (${size.name}, ${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme, reducedMotion: 'reduce' });

      // Purpose (la-13; 79-12; #1128): six in three ranks read front to rear from left to right, a rank's circles stacked in order and centred in its column, "Front → Rear" on the title line, and the card fits.
      test('six in three ranks, left to right', async ({ page }) => {
        await openScene(page, '');
        expect(await namesByRank(page)).toEqual([['Wren of the Lantern Wardens', 'Tam'], ['Ash'], ['Pell', 'Orrin', 'Briar']]);
        // The direction on the title line: level with the heading.
        const [head, way] = await Promise.all([card(page).getByRole('heading', { name: 'Marching order', exact: true }).boundingBox(), card(page).locator('.marching__direction').boundingBox()]);
        await expect(card(page).locator('.marching__direction')).toHaveText(/^Front\s*→\s*to\s*Rear$/);
        expect(Math.abs(way!.y + way!.height / 2 - (head!.y + head!.height / 2))).toBeLessThan(12);
        expect(way!.x).toBeGreaterThan(head!.x + head!.width);
        await expect(card(page).locator('p.marching__way')).toHaveCount(0);
        // One column per rank, on one line, front first from left to right.
        const boxes = await Promise.all((await ranks(page).all()).map(async (r) => (await r.boundingBox())!));
        for (let i = 1; i < boxes.length; i += 1) {
          expect(Math.abs(boxes[i]!.y - boxes[0]!.y)).toBeLessThan(1);
          expect(boxes[i]!.x).toBeGreaterThanOrEqual(boxes[i - 1]!.x + boxes[i - 1]!.width - 0.5);
        }
        // A rank's circles stacked in order, each centred in its rank's column (#1128: the circle alone).
        for (const rank of await ranks(page).all()) {
          const column = (await rank.boundingBox())!;
          const places = await rank.locator('.party-circle').all();
          let below = -Infinity;
          for (const place of places) {
            const box = (await place.boundingBox())!;
            expect(box.y).toBeGreaterThanOrEqual(below - 0.5);
            below = box.y + box.height;
            expect(Math.abs(box.x + box.width / 2 - (column.x + column.width / 2))).toBeLessThan(1);
          }
        }
        // The ranks fit: no taller than their bound (the caller's banner over them moves to its own tile in LA-T6
        // #902, so the ranks alone are measured), every circle and its figures inside the card.
        const ranksBox = (await page.getByRole('list', { name: 'Marching order, front to back' }).boundingBox())!;
        expect(ranksBox.height).toBeLessThanOrEqual(size.tallest);
        const outer = (await card(page).boundingBox())!;
        for (const part of await card(page).locator('.party-circle').all()) {
          const inner = (await part.boundingBox())!;
          expect(inner.x).toBeGreaterThanOrEqual(outer.x - 0.5);
          expect(inner.x + inner.width).toBeLessThanOrEqual(outer.x + outer.width + 0.5);
        }
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
        await page.setViewportSize({ width: size.width, height: 3000 });
        await card(page).screenshot({ path: `test-results/layout-screens/players-marching-ranks-${size.name}-${size.width}-${scheme}.png` });
      });

      // Purpose: six ranks of one stay in order, front first; on a phone they wrap onto a second line rather than run off the card.
      test('six ranks of one, in order, wrapping on a phone', async ({ page }) => {
        await openScene(page, '&ranks=single');
        expect(await namesByRank(page)).toEqual([['Wren of the Lantern Wardens'], ['Tam'], ['Ash'], ['Pell'], ['Orrin'], ['Briar']]);
        const boxes = await Promise.all((await ranks(page).all()).map(async (r) => (await r.boundingBox())!));
        const lines = new Set(boxes.map((b) => Math.round(b.y)));
        if (size.phone) expect(lines.size).toBeGreaterThan(1);
        // Reading order: left to right on a line, then the next line.
        for (let i = 1; i < boxes.length; i += 1) {
          const sameLine = Math.abs(boxes[i]!.y - boxes[i - 1]!.y) < 1;
          if (sameLine) expect(boxes[i]!.x).toBeGreaterThan(boxes[i - 1]!.x);
          else expect(boxes[i]!.y).toBeGreaterThan(boxes[i - 1]!.y);
        }
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
        await page.setViewportSize({ width: size.width, height: 3000 });
        await card(page).screenshot({ path: `test-results/layout-screens/players-marching-ranks-single-${size.name}-${size.width}-${scheme}.png` });
      });

      // Purpose (#1128, point 4): a 45-letter name is its initials on the circle, inside the card; the screen reader hears it whole, and 0 of 999 is in a label, not on the card.
      test('a long name: initials in its rank, the whole name in the label', async ({ page }) => {
        await page.goto('/layout.html?as=player&placePage=spots&session=running&party=names');
        await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
        await page.getByRole('navigation', { name: 'Main' }).getByRole('button', { name: 'Scene' }).click();
        const long = card(page).getByRole('button', { name: /^Bartholomew Reedwater-Finch of the Lower Fens, / });
        await expect(long).toHaveText(/^\S{1,2}$/);
        const [outer, inner] = await Promise.all([card(page).boundingBox(), long.boundingBox()]);
        expect(inner!.x + inner!.width).toBeLessThanOrEqual(outer!.x + outer!.width + 0.5);
        await expect(card(page).getByRole('button', { name: /^Old Mother Heronfoot, 0 of 999 hit points/ })).toHaveCount(1);
        await expect(card(page).getByText('0 of 999')).toHaveCount(0);
        expect(await layoutProblems(page)).toEqual([]);
      });

      // Purpose: split, a player's own group alone keeps its built words ("Your group. Ash is elsewhere.") over ranks read left to right.
      test('split: their own group alone, as ranks', async ({ page }) => {
        await openScene(page, '&split=1');
        await expect(card(page).getByRole('heading', { name: 'Marching order', exact: true })).toBeVisible();
        await expect(card(page).getByText('Your group. Ash is elsewhere.')).toBeVisible();
        expect(await namesByRank(page)).toEqual([['Wren of the Lantern Wardens', 'Tam'], ['Pell', 'Orrin', 'Briar']]);
        expect(await layoutProblems(page)).toEqual([]);
        await page.setViewportSize({ width: size.width, height: 3000 });
        await card(page).screenshot({ path: `test-results/layout-screens/players-marching-ranks-split-${size.name}-${size.width}-${scheme}.png` });
      });
    });
  }
}

// Purpose: the GM's own card is unchanged: its ranks run top to bottom, between "↑ Front" and "Rear".
test.describe("the GM's marching order (1180, light)", () => {
  test.use({ viewport: { width: 1180, height: 820 }, colorScheme: 'light', reducedMotion: 'reduce' });
  test('ranks top to bottom', async ({ page }) => {
    await page.goto('/layout.html?as=gm&placePage=spots&session=running&party=six');
    await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
    await expect(page.getByRole('list', { name: 'Marching order, front to back' })).toBeVisible();
    await expect(page.locator('section.marching--across')).toHaveCount(0);
    await expect(page.locator('section.marching p.marching__way')).toHaveCount(2);
    const boxes = await Promise.all((await ranks(page).all()).map(async (r) => (await r.boundingBox())!));
    for (let i = 1; i < boxes.length; i += 1) expect(boxes[i]!.y).toBeGreaterThan(boxes[i - 1]!.y);
  });
});
