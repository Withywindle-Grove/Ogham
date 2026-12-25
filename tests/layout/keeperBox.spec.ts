// The keeper's box on a place's sheet (loop 5b piece H, TC4; spec docs/specs/town-rest.md "Piece H"; page 19 TW2,
// TW2 at 375, TW3, approved ap-8; np-1, ap-15; ap-22), in a real browser on the layout page's invented river town
// (`?gmTown=under&townPlaces=8&people=1`). What it checks, in plain words:
//   * each person in a box: "Name—Role", the description, the lines; the keeper first, as the pack lists her;
//   * the dash never starts a line, a very long name and role included;
//   * from 960 px the boxes stand in the left column under the picture (at the top with none); under it they come last;
//   * people stack one under the other at every width;
//   * at each width, light and dark, and with Larger text at 375 px: nothing scrolls sideways, every tap is 44 px, and
//     axe finds no serious problem.
// It saves pictures in test-results/layout-screens (CI keeps them as the layout-screens artifact) for a person to set
// against TW2, TW2 at 375 and TW2c; not compared pixel by pixel.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

async function openTown(page: Page, extra = '') {
  await page.route('https://files.example/**', (route) => route.fulfill({ path: 'src/gallery/invented-harbour-map.svg', contentType: 'image/svg+xml' }));
  await page.goto(`/layout.html?as=gm&gmTown=under&townPlaces=8&people=1${extra}`);
  await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
  await expect(page.locator('.place-page__name')).toBeVisible();
}

const places = (page: Page) => page.getByRole('region', { name: 'In town' }).getByRole('group', { name: 'Places in town' });
const sheet = (page: Page) => page.getByRole('dialog');
const people = (page: Page) => sheet(page).getByRole('group', { name: 'People' });
const shot = (page: Page, name: string) => page.screenshot({ path: `test-results/layout-screens/keeper-box-${name}.png` });

/** Opens a row's place; on a phone the list shows three rows until "Show all 8". */
async function openRow(page: Page, name: string) {
  // The list is read first (skeleton rows): wait for its first row, or isVisible() below, which doesn't wait, skips Show all.
  await expect(places(page).getByRole('button', { name: 'Open 1. The Lantern Chapel' })).toBeVisible();
  const all = places(page).getByRole('button', { name: 'Show all 8' });
  if (await all.isVisible()) await all.click();
  await places(page).getByRole('button', { name: `Open ${name}` }).click();
  await expect(people(page)).toBeVisible();
}

/** For each box's heading, whether the dash sits on the same line as the letter before it (never starting a line). */
function dashesOnNameLine(page: Page) {
  return people(page)
    .locator('.keeper-box__heading')
    .evaluateAll((headings) =>
      headings.map((h) => {
        const node = h.firstChild as Text;
        const at = node.data.indexOf('—');
        if (at < 0) return true;
        const rect = (from: number) => {
          const range = document.createRange();
          range.setStart(node, from);
          range.setEnd(node, from + 1);
          return range.getBoundingClientRect();
        };
        // The letter before the word joiner, and the dash.
        return Math.abs(rect(at - 2).top - rect(at).top) < 2;
      }),
    );
}

/** The boxes' rectangles, top to bottom as drawn. */
const boxes = (page: Page) => people(page).locator('.keeper-box').evaluateAll((els) => els.map((e) => e.getBoundingClientRect().toJSON() as DOMRect));

for (const size of [
  { name: 'phone', width: 375, height: 812 },
  { name: 'upright', width: 820, height: 1180 },
  { name: 'tablet', width: 1024, height: 768 },
] as const) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`the keeper's box (${size.name}, ${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme });

      // Purpose (TW2): the chapel's two people, the keeper first; the boxes under the picture in the left column from
      // 960 px, and last (after Open today) under it; the alignment after Demeanour; the page passes the checks.
      test('the chapel: the keeper first, under the picture', async ({ page }) => {
        await openTown(page, '&placePicture=1');
        await openRow(page, '1. The Lantern Chapel');
        const headings = await people(page).locator('.keeper-box__heading').allTextContents();
        expect(headings).toEqual(['Sister Orla⁠—Keeper of the Lantern Chapel', 'Anse⁠—Verger']);
        await expect(people(page).getByText('Demeanour (Lantern):')).toBeVisible();
        await expect(people(page).getByText('Carries')).toHaveCount(0);
        expect(await dashesOnNameLine(page)).toEqual([true, true]);
        const picture = (await sheet(page).locator('.town-sheet__left').boundingBox())!;
        const words = (await sheet(page).locator('.town-sheet__part').first().boundingBox())!;
        const open = (await sheet(page).locator('.town-sheet__open').boundingBox())!;
        const [first, second] = await boxes(page);
        if (size.width >= 960) {
          expect(first!.x + first!.width).toBeLessThanOrEqual(words.x);
          expect(first!.top).toBeGreaterThanOrEqual(picture.y + picture.height);
          // Right under the picture, not pushed down by the words' height.
          expect(first!.top - (picture.y + picture.height)).toBeLessThan(40);
        } else expect(first!.top).toBeGreaterThanOrEqual(open.y + open.height);
        // Stacked: one under the other, the same left edge.
        expect(second!.top).toBeGreaterThanOrEqual(first!.bottom);
        expect(second!.left).toBeCloseTo(first!.left, 0);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page, '[role="dialog"]')).toEqual([]);
        await shot(page, `chapel-${size.name}-${scheme}`);
      });

      // Purpose (TW2c, ap-22): the market's three people with no picture: the boxes at the top of the left column
      // from 960 px, stacked; the very long name and role wrap with the dash on the name's line.
      test('the market: three people, a long name, no picture', async ({ page }) => {
        await openTown(page);
        await openRow(page, '3. The Reed Market');
        await expect(people(page).locator('.keeper-box')).toHaveCount(3);
        expect(await dashesOnNameLine(page)).toEqual([true, true, true]);
        const words = (await sheet(page).locator('.town-sheet__part').first().boundingBox())!;
        const all = await boxes(page);
        if (size.width >= 960) {
          expect(all[0]!.right).toBeLessThanOrEqual(words.x);
          expect(Math.abs(all[0]!.top - words.y)).toBeLessThan(24);
        }
        for (let i = 1; i < all.length; i++) expect(all[i]!.top).toBeGreaterThanOrEqual(all[i - 1]!.bottom);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page, '[role="dialog"]')).toEqual([]);
        await shot(page, `market-${size.name}-${scheme}`);
      });
    });
  }
}

// Purpose: at 375 px with Larger text the boxes and the long name wrap inside the sheet, the dash on the name's line.
test.describe("the keeper's box (375 px, Larger text)", () => {
  test.use({ viewport: { width: 375, height: 812 } });
  test('Larger text', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('grimoire.textSize', 'larger'));
    await openTown(page);
    await openRow(page, '3. The Reed Market');
    expect(await dashesOnNameLine(page)).toEqual([true, true, true]);
    expect(await layoutProblems(page)).toEqual([]);
    await shot(page, 'market-larger-375');
  });
});
