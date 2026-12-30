// The GM's stock as the book's table, in a shop's sheet (loop 5b piece J, TC10; spec docs/specs/town-rest.md "Piece J"
// and seam 4; page 19 TW8, TW8j and TW8k form (B), TW3, approved ap-13), in a real browser on the layout page's invented
// river town (`?gmTown=under&townPlaces=8&stock=3|60`; the Reed Market is the pack's shop). What it checks, in plain words:
//   * the book's table: the title bar, the heads, rows 52 px high on a tablet; a short shop's every thing, "In stock today";
//   * sixty things: the find field, "To decide today", the two folds; a fold opens its rows;
//   * at 375 px the stacked rows: the name on its own line, then availability, price and the toggle on one line, the
//     prices and the toggles in their columns down the list; a wrapped name's tap never covers the toggle above;
//   * at 375 px with Larger text availability takes the line under the name;
//   * a thing's entry opened from the sheet keeps its own form (a pop-up, not placed in the sheet);
//   * light and dark: nothing scrolls sideways, every tap is 44 px, and axe finds no serious problem.
// It saves pictures in test-results/layout-screens (CI keeps them) for a person to set against TW8, TW8k and TW3.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

async function openMarket(page: Page, stock: '3' | '60') {
  await page.goto(`/layout.html?as=gm&gmTown=under&townPlaces=8&stock=${stock}`);
  await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
  await expect(page.locator('.place-page__name')).toBeVisible();
  const places = page.getByRole('region', { name: 'In town' }).getByRole('group', { name: 'Places in town' });
  // The list is read first (skeleton rows): wait for its first row, or isVisible() below, which doesn't wait, skips Show all.
  await expect(places.getByRole('button', { name: 'Open 1. The Lantern Chapel' })).toBeVisible();
  const all = places.getByRole('button', { name: 'Show all 8' });
  if (await all.isVisible()) await all.click();
  await places.getByRole('button', { name: 'Open 3. The Reed Market' }).click();
  await expect(page.getByRole('table', { name: 'Market goods' })).toBeVisible();
}

const shot = (page: Page, name: string) => page.screenshot({ path: `test-results/layout-screens/stock-table-${name}.png` });
const LONG = 'A very long name for a thing the market sometimes has, when the barges are in from upriver';
const rowOf = (page: Page, name: string) => page.getByRole('table', { name: 'Market goods' }).getByRole('row').filter({ has: page.getByRole('button', { name, exact: true }) });

for (const size of [
  { name: 'phone', width: 375, height: 812 },
  { name: 'tablet', width: 1024, height: 768 },
] as const) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`the stock table (${size.name}, ${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme });

      // Purpose (TW3): a short shop: every thing in the book's table under "In stock today"; on a tablet the rows are
      // 52 px high with the heads in one row; at 375 px each row stacks, the name above, the toggle on the line under it.
      // A price of 1,000 or more has its comma (#571).
      test('a short shop', async ({ page }) => {
        await openMarket(page, '3');
        const dialog = page.getByRole('dialog');
        await expect(dialog.getByRole('heading', { name: 'In stock today' })).toBeVisible();
        await expect(rowOf(page, LONG)).toContainText('12,500 crown');
        await expect(dialog.getByRole('searchbox')).toHaveCount(0);
        const name = await rowOf(page, 'A coil of rope').getByRole('button', { name: 'A coil of rope' }).boundingBox();
        const toggle = await rowOf(page, 'A coil of rope').getByRole('radiogroup').boundingBox();
        if (size.name === 'tablet') {
          expect(Math.round(toggle!.y)).toBeLessThan(name!.y + name!.height);
          // 52 px between its rules. (The first row's box also holds half the heads' 1.5 px rule, which WebKit draws
          // at 1.5 px and Chromium rounds to 1 px, so its box is measured on the row under it.)
          const cell = rowOf(page, 'A coil of rope').locator('td').first();
          expect(await cell.evaluate((td) => td.clientHeight)).toBe(52);
          // 52 px, and its 1 px rule: a row between two rules.
          const row = await rowOf(page, 'Brass lantern').boundingBox();
          expect(Math.round(row!.height)).toBeGreaterThanOrEqual(52);
          expect(Math.round(row!.height)).toBeLessThanOrEqual(53);
        } else {
          expect(toggle!.y).toBeGreaterThanOrEqual(name!.y + name!.height - 1);
        }
        await dialog.getByRole('table', { name: 'Market goods' }).scrollIntoViewIfNeeded();
        await shot(page, `short-${size.name}-${scheme}`);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });

      // Purpose (TW8, TW8k, seam 4): sixty things: the find field, "To decide today", the folds; the prices and the
      // toggles keep their columns down the list; a wrapped name's tap never covers the toggle above; a fold opens.
      test('sixty things, folded', async ({ page }) => {
        await openMarket(page, '60');
        const dialog = page.getByRole('dialog');
        await expect(dialog.getByRole('searchbox', { name: 'Find something by name' })).toBeVisible();
        await expect(dialog.getByRole('heading', { name: 'To decide today' })).toBeVisible();
        await expect(dialog.getByText('Always to be had', { exact: true })).toBeVisible();
        await expect(dialog.getByText('Not sold in a town', { exact: true })).toBeVisible();
        const toggles = await page.getByRole('table', { name: 'Market goods' }).getByRole('radiogroup').evaluateAll((all) => all.map((t) => Math.round(t.getBoundingClientRect().right)));
        expect(new Set(toggles).size).toBe(1);
        // The toggle above wins where a wrapped name's tap area meets it.
        const above = rowOf(page, 'Brass lantern').getByRole('radiogroup');
        const box = (await above.boundingBox())!;
        const hit = await page.evaluate(({ x, y }) => document.elementFromPoint(x, y)?.closest('.stock-toggle') !== null, { x: box.x + box.width / 2, y: box.y + box.height - 2 });
        expect(hit).toBe(true);
        await expect(rowOf(page, LONG)).toHaveCount(1);
        await dialog.getByText('Always to be had', { exact: true }).click();
        await expect(dialog.getByRole('table', { name: 'Market goods: always to be had' }).getByRole('row')).toHaveCount(51);
        await dialog.getByRole('searchbox').scrollIntoViewIfNeeded();
        await shot(page, `sixty-${size.name}-${scheme}`);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });
    });
  }
}

test.describe('the stock table at 375 px with Larger text', () => {
  test.use({ viewport: { width: 375, height: 812 } });

  // Purpose (TW8k's third crop): availability takes the line under the name; the price and the toggle the next.
  test('availability under the name', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('grimoire.textSize', 'larger'));
    await openMarket(page, '3');
    const row = rowOf(page, 'A coil of rope');
    const name = (await row.getByRole('button', { name: 'A coil of rope' }).boundingBox())!;
    const chance = (await row.locator('.stock-table__chance').boundingBox())!;
    const toggle = (await row.getByRole('radiogroup').boundingBox())!;
    expect(chance.y).toBeGreaterThanOrEqual(name.y + name.height - 1);
    expect(toggle.y).toBeGreaterThanOrEqual(chance.y + chance.height - 1);
    await shot(page, 'larger-375');
    expect(await layoutProblems(page)).toEqual([]);
  });
});

test.describe("a thing's entry opened from the sheet", () => {
  test.use({ viewport: { width: 1024, height: 768 } });

  // Purpose (the sheet keeps its own form, SheetScope): the entry opens as its own pop-up over the sheet, with its rarity.
  test('keeps its own form', async ({ page }) => {
    await openMarket(page, '3');
    await rowOf(page, 'Brass lantern').getByRole('button', { name: 'Brass lantern' }).click();
    const entry = page.getByRole('dialog', { name: 'Brass lantern' });
    await expect(entry.getByText('Uncommon')).toBeVisible();
    const sheet = (await page.locator('.town-sheet').boundingBox())!;
    const box = (await entry.boundingBox())!;
    // Not placed inside the sheet's right column: its own pop-up, centred on the screen.
    expect(Math.abs(box.x + box.width / 2 - 512)).toBeLessThan(40);
    expect(box.x).toBeLessThan(sheet.x + sheet.width);
    await shot(page, 'entry-tablet');
    await page.keyboard.press('Escape');
    await expect(entry).toHaveCount(0);
    await expect(page.getByRole('table', { name: 'Market goods' })).toBeVisible();
  });
});
