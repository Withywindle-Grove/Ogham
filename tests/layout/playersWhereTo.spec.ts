// A player's Move on on the Scene (sl-1, sl-3; docs/specs/scene-loop.md SC2, #914; page 81, 81-1 head, 81-2, 81-3 A,
// 81-P1 head, 81-P2, approved 2026-12-09), which replaced the players' "Where to?" list (plan dec-9-the-players-scene,
// row P2), in a real browser on the layout page's invented harbour (?placePage=spot&ways=…). Sam plays Wren, the caller.
// What it checks, in plain words:
//   * Move on stands in the place's head as the accent with its icon, 44 px high, its word on one line, inside the
//     place's tile; no "Where to?" list is left on the Scene;
//   * once a piece of the jetty is shown (&ways=1): the sheet "From The jetty, where to?" lists a row a destination,
//     each with its map number, each way a button with its picture, word and time, at least 44 px; the far end not shown
//     reads "4. Unexplored", its way under it; the hidden way to the sea cave is nowhere; Wren's tap closes the sheet
//     and the "Sent to the GM" card shows the ask, with no toast (page 92 part 2);
//   * a way into an Area nobody has been to (&ways=areas): "Elsewhere" over its row, last, "Unexplored" with no number;
//   * before anything is shown: Move on still opens, and says there is no way on that the player knows of;
//   * each way button the GM sheet's (81-2), at least 44 px, its word whole inside it;
//   * messy data (&ways=messy): a long far end's name and 999 turns keep inside the row at 375 px;
//   * nothing scrolls sideways, every tap is 44 px, no text is under 14 px, and axe finds no serious problem, at 375,
//     834 and 1180 px, in light and dark. Each test saves its picture.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { openTab } from './playerTabs.ts';
import { accessibilityProblems, allOf, layoutProblems } from './checks.ts';

async function openScene(page: Page, ways: '1' | 'messy' | 'areas' | null) {
  await page.goto(`/layout.html?as=player&placePage=spot&session=running&caller=1${ways ? `&ways=${ways}` : ''}`);
  await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
  await openTab(page, 'Scene');
  await expect(page.getByRole('button', { name: 'Move on' })).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

/** Taps Move on and gives its sheet. */
async function sheet(page: Page) {
  await page.getByRole('button', { name: 'Move on' }).click();
  const where = page.getByRole('dialog', { name: /^Move on: .*[Ww]here to\?$/ });
  await expect(where).toBeVisible();
  return where;
}

for (const width of [375, 834, 1180] as const) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`a player's Move on (${width} px, ${scheme})`, () => {
      test.use({ viewport: { width, height: 1000 }, colorScheme: scheme, reducedMotion: 'reduce' });

      // Purpose (SC2; 81-1 head, 81-P1 head): Move on is the accent in the place's head, 44 px high, its icon left of
      // its word on one line, inside the place's tile; the old list is gone; the page passes the checks.
      test('Move on in the place tile', async ({ page }) => {
        await openScene(page, '1');
        const button = page.getByRole('button', { name: 'Move on' });
        const [box, tile] = await Promise.all([button.boundingBox(), page.locator('.players-place').first().boundingBox()]);
        expect(box!.height).toBeGreaterThanOrEqual(44);
        expect(box!.x).toBeGreaterThanOrEqual(tile!.x);
        expect(box!.x + box!.width).toBeLessThanOrEqual(tile!.x + tile!.width + 1);
        expect(await button.evaluate((el) => el.classList.contains('button-primary') && el.scrollWidth <= el.clientWidth)).toBe(true);
        const icon = await button.locator('svg').first().boundingBox();
        expect(icon!.x + icon!.width / 2).toBeLessThan(box!.x + box!.width / 2);
        await expect(page.getByRole('region', { name: 'Where to?' })).toHaveCount(0);
        await page.screenshot({ path: `test-results/layout-screens/players-move-on-${width}-${scheme}.png`, fullPage: true });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });

      // Purpose (81-2, 81-3 A; mc-28, mc-36; hard rule 5): the sheet's rows, each way a button of a tap's size; the
      // unexplored far end said so; the hidden way nowhere; the caller's tap closes the sheet and the "Sent to the GM"
      // card says the GM was asked, with no toast (page 92 part 2).
      test('the sheet with the jetty shown, and the caller’s tap', async ({ page }) => {
        await openScene(page, '1');
        const where = await sheet(page);
        const wreck = where.getByRole('group', { name: '2. The wreck' });
        await expect(wreck.getByRole('button', { name: 'Swimming, 3 turns, to 2. The wreck' })).toBeVisible();
        // #1133 B, S1: no "Walking." line under the row; its way's button says it.
        await expect(where.getByRole('group', { name: '4. Unexplored' }).getByText('Walking.')).toHaveCount(0);
        await expect(where.getByRole('group', { name: '4. Unexplored' }).locator('.way-button')).toHaveCount(1);
        await expect(page.locator('body')).not.toContainText(/sea cave|customs shed|Somewhere else|End expedition/i);
        for (const button of await allOf(where.locator('.way-button'), { atLeast: 1 })) expect((await button.boundingBox())!.height).toBeGreaterThanOrEqual(44);
        await page.screenshot({ path: `test-results/layout-screens/players-move-on-sheet-${width}-${scheme}.png` });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
        await wreck.getByRole('button', { name: 'Rowing, 1 turn, to 2. The wreck' }).click();
        await expect(where).toHaveCount(0);
        // No toast (page 92 part 2, 92-T): the player's "Sent to the GM" card shows the ask.
        await expect(page.getByRole('article', { name: 'Sent to the GM' })).toBeVisible();
        await expect(page.locator('.toast')).toHaveCount(0);
        await page.screenshot({ path: `test-results/layout-screens/players-move-on-asked-${width}-${scheme}.png` });
      });

      // Purpose (81-2: the GM's sheet, less its two GM rows): every way button in the sheet is the GM's sheet's, at
      // least 44 px, its word whole inside it.
      test('the way buttons are the GM sheet’s, their words whole', async ({ page }) => {
        await openScene(page, '1');
        const where = await sheet(page);
        const buttons = await where.locator('.way-button').all();
        expect(buttons.length).toBeGreaterThan(2);
        for (const b of buttons) {
          const box = (await b.boundingBox())!;
          expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
          expect(await b.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
        }
      });

      // Purpose (sf-9; WT1 B): a way into an Area nobody has been to stands under "Elsewhere", last, its row
      // "Unexplored" with no number; nothing of that Area or its place is on the page; the page passes the checks.
      test('a way that leads elsewhere', async ({ page }) => {
        await openScene(page, 'areas');
        const where = await sheet(page);
        await expect(where.getByRole('heading', { name: 'Elsewhere' })).toBeVisible();
        const labels = await where.locator('.destination-row').evaluateAll((rows) => rows.map((r) => r.getAttribute('aria-label')));
        expect(labels).toEqual(['2. The wreck', '3. The breakwater', '4. Unexplored', 'Unexplored']);
        // #1133 B, S1: no "Rowing." line under the last row; its way's button names it.
        await expect(where.locator('.destination-row').last().getByText('Rowing.')).toHaveCount(0);
        await expect(where.locator('.destination-row').last().locator('.way-button')).toHaveCount(1);
        await expect(page.locator('body')).not.toContainText(/landing|shingle|sea cave/i);
        await page.screenshot({ path: `test-results/layout-screens/players-move-on-areas-${width}-${scheme}.png` });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });

      // Purpose (SC2, mc-50; mc-28b): before anything is shown, Move on still opens and says there is no way on that the
      // player knows of, with no way at all.
      test('before anything is shown', async ({ page }) => {
        await openScene(page, null);
        const where = await sheet(page);
        await expect(where.getByText('No way on from here that you know of.')).toBeVisible();
        await expect(page.locator('.way-button')).toHaveCount(0);
        await page.screenshot({ path: `test-results/layout-screens/players-move-on-before-${width}-${scheme}.png` });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });
    });
  }
}

test.describe('a player’s Move on with messy data (375 px)', () => {
  test.use({ viewport: { width: 375, height: 1000 }, colorScheme: 'light', reducedMotion: 'reduce' });

  // Purpose (PL10; P13): a far end named at length wraps inside its row and 999 turns keeps its button's shape.
  test('a long name and 999 turns stay inside the row', async ({ page }) => {
    await openScene(page, 'messy');
    const where = await sheet(page);
    const row = where.getByRole('group', { name: '4. The water stair under the customs house, by the tarred door' });
    await expect(row.getByRole('button', { name: 'Climbing, 999 turns, to 4. The water stair under the customs house, by the tarred door' })).toBeVisible();
    const [rowBox, buttons] = await Promise.all([row.boundingBox(), row.locator('.way-button').all()]);
    for (const b of buttons) {
      const box = (await b.boundingBox())!;
      expect(box.x + box.width).toBeLessThanOrEqual(rowBox!.x + rowBox!.width);
    }
    await page.screenshot({ path: 'test-results/layout-screens/players-move-on-messy-375.png' });
    expect(await layoutProblems(page)).toEqual([]);
  });
});
