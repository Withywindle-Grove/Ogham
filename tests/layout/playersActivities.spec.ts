// The players' Activities tile (SC5 of docs/specs/scene-loop.md, #915; rulings sl-5 to sl-8, sb-2; frames 81-1, 81-5
// and 81-P1 of docs/design/mockups/december/81-scene-loop-sitting-a.html, approved 2026-12-09; was P6's card, mc-45a,
// frames 01-08 and 01-08j), in a real browser on the layout page's invented harbour with invented actions
// (?activities=1, =long, =blocks: the setting's common ones; &own=1, =long: the jetty's own). What it checks, in plain
// words:
//   * with something of the place shown, the tile stands in the left column under the place's card; on a phone, in the
//     one column, before the marching order (PL5's order);
//   * beside the heading "Activities" a bare open book (no box, no fill), a 44 px target named "Common activities";
//     under them the place's own activities as buttons, each at least 44 px tall, a long name wrapping inside its button
//     and never past the tile's edge; no button for the common ones;
//   * the book opens one pop-up, "What anyone can do anywhere", the common activities grouped as the pack groups them,
//     each a row of at least 44 px;
//   * a row opens the activity's words over the pop-up, in the same form as the pop-up (CLAUDE.md: a pop-up opened from
//     inside another keeps its own form), on top of it; closing them goes back to the list;
//   * an own activity's button opens its rule's sheet: "Activities", the name, the words, the source, and no button but
//     the ✕; a rule the pack sets out in blocks (d5-16) is drawn block by block as 01-08j;
//   * before anything is shown the tile is there too, the heading and the book, under "Somewhere new" (d5-18);
//   * nothing scrolls sideways, no text is under 14 px, and axe finds no serious problem, at 375, 834 and 1024 px, in
//     light and dark. Each test saves its picture.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { openTab } from './playerTabs.ts';
import { accessibilityProblems, allOf, layoutProblems } from './checks.ts';

async function openScene(page: Page, state: 'spots' | 'spot', activities: '1' | 'long' | 'blocks' = '1', own: '' | '1' | 'long' = '1') {
  await page.goto(`/layout.html?as=player&placePage=${state}&session=running&activities=${activities}${own ? `&own=${own}` : ''}`);
  await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
  await openTab(page, 'Scene');
  await expect(page.getByRole('heading', { name: 'Marching order' })).toBeVisible();
}

for (const width of [375, 834, 1024] as const) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`the players' Activities (${width} px, ${scheme})`, () => {
      test.use({ viewport: { width, height: 1000 }, colorScheme: scheme, reducedMotion: 'reduce' });

      // Purpose (SC5; 81-1, 81-P1): the tile at the left under the place; the bare book beside the heading, a 44 px
      // target; the place's own activities as buttons in the pack's order, each a 44 px tap, the long name wrapped
      // inside its button; no button for the common ones; on a phone before the marching order.
      test('the tile under the place', async ({ page }) => {
        await openScene(page, 'spots', '1', 'long');
        const left = page.locator('.players-page__column[data-column="left"]');
        const tile = left.getByRole('region', { name: 'Activities' });
        await expect(tile).toBeVisible();
        const [placeBox, tileBox] = await Promise.all([left.getByRole('heading', { name: 'The Drowned Harbour' }).boundingBox(), tile.boundingBox()]);
        expect(tileBox!.y).toBeGreaterThan(placeBox!.y + placeBox!.height);
        const book = tile.getByRole('button', { name: 'Common activities' });
        const [headingBox, bookBox] = await Promise.all([tile.getByRole('heading', { name: 'Activities' }).boundingBox(), book.boundingBox()]);
        expect(bookBox!.width).toBeGreaterThanOrEqual(44);
        expect(bookBox!.height).toBeGreaterThanOrEqual(44);
        expect(bookBox!.x).toBeGreaterThan(headingBox!.x + headingBox!.width - 0.5);
        expect(Math.abs(bookBox!.y + bookBox!.height / 2 - (headingBox!.y + headingBox!.height / 2))).toBeLessThan(8);
        // Bare: no box and no fill.
        expect(await book.evaluate((el) => [getComputedStyle(el).borderTopStyle, getComputedStyle(el).backgroundColor])).toEqual(['none', 'rgba(0, 0, 0, 0)']);
        const own = tile.locator('.players-activities__button');
        await expect(own).toHaveText(['Haul up the skiff', 'Climb the end post', 'Sound the depth under the jetty with the ferryman’s weighted line']);
        await expect(tile.getByRole('button', { name: 'Search' })).toHaveCount(0);
        for (const box of await Promise.all((await allOf(own, { atLeast: 1 })).map((b) => b.boundingBox()))) {
          expect(box!.height).toBeGreaterThanOrEqual(44);
          expect(box!.x + box!.width).toBeLessThanOrEqual(tileBox!.x + tileBox!.width + 0.5);
        }
        if (width < 768) {
          const order = await page.getByRole('heading', { name: 'Marching order' }).boundingBox();
          expect(order!.y).toBeGreaterThan(tileBox!.y + tileBox!.height);
        }
        await page.screenshot({ path: `test-results/layout-screens/players-activities-${width}-${scheme}.png`, fullPage: true });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });

      // Purpose (SC5; 81-5): the book opens the common activities in one pop-up, grouped as the pack groups them, the
      // one without rule text left out, each a row of at least 44 px.
      test('the common activities', async ({ page }) => {
        await openScene(page, 'spots', 'long');
        await page.getByRole('region', { name: 'Activities' }).getByRole('button', { name: 'Common activities' }).click();
        const popUp = page.getByRole('dialog', { name: 'Activities: What anyone can do anywhere' });
        await expect(popUp).toBeVisible();
        await expect(popUp.getByRole('heading', { level: 4 })).toHaveText(['Searching', 'Doors']);
        const doors = popUp.getByRole('region', { name: 'Doors' }).getByRole('button');
        await expect(doors).toHaveText([/Listen/, /Force a door/, /Listen at the iron-bound door of the Drowned Customs House/]);
        await expect(popUp.getByRole('button', { name: /Shout/ })).toHaveCount(0);
        const popBox = await popUp.boundingBox();
        for (const box of await Promise.all((await allOf(popUp.locator('.list-row'), { atLeast: 1 })).map((b) => b.boundingBox()))) {
          expect(box!.height).toBeGreaterThanOrEqual(44);
          expect(box!.x + box!.width).toBeLessThanOrEqual(popBox!.x + popBox!.width + 0.5);
        }
        await page.screenshot({ path: `test-results/layout-screens/players-common-activities-${width}-${scheme}.png`, fullPage: false });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page, '[role="dialog"]')).toEqual([]);
      });

      // Purpose (CLAUDE.md, a pop-up opened from inside another keeps its own form; 81-5): a row opens its words over
      // the pop-up, in the pop-up's form and on top of it; closing them goes back to the list.
      test('a common activity’s words over the pop-up', async ({ page }) => {
        await openScene(page, 'spots');
        await page.getByRole('region', { name: 'Activities' }).getByRole('button', { name: 'Common activities' }).click();
        const popUp = page.getByRole('dialog', { name: 'Activities: What anyone can do anywhere' });
        await popUp.getByRole('button', { name: /Force a door/ }).click();
        const sheet = page.getByRole('dialog', { name: 'Force a door' });
        await expect(sheet.getByText('A stuck or barred door may be forced by one character at a time.')).toBeVisible();
        await expect(sheet.getByText('From your setting: Fen Rules, p. 88')).toBeVisible();
        // The same form as the pop-up under it (both cards, or both sheets), and on top: its middle is its own.
        const sheetForm = await sheet.evaluate((el) => el.classList.contains('dialog--sheet'));
        expect(sheetForm).toBe(await popUp.evaluate((el) => el.classList.contains('dialog--sheet')));
        await expect
          .poll(() =>
            sheet.evaluate((el) => {
              const r = el.getBoundingClientRect();
              return el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
            }),
          )
          .toBe(true);
        await page.screenshot({ path: `test-results/layout-screens/players-common-activity-rule-${width}-${scheme}.png`, fullPage: false });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page, '[role="dialog"]')).toEqual([]);
        await sheet.getByRole('button', { name: 'Close' }).click();
        await expect(sheet).toBeHidden();
        await expect(popUp).toBeVisible();
      });

      // Purpose (01-08j; mc-45a): an own activity's button opens its rule's sheet, a reading aid with no button but ✕.
      test('an activity’s rule', async ({ page }) => {
        await openScene(page, 'spots');
        await page.getByRole('region', { name: 'Activities' }).getByRole('button', { name: 'Climb the end post' }).click();
        const sheet = page.getByRole('dialog', { name: 'Climb the end post' });
        await expect(sheet.getByText('Activities', { exact: true })).toBeVisible();
        await expect(sheet.getByText('Slick with weed; from the top you see the whole bar.')).toBeVisible();
        await expect(sheet.getByText('From your setting: p. 38')).toBeVisible();
        await expect(sheet.getByRole('button')).toHaveCount(1);
        await page.screenshot({ path: `test-results/layout-screens/players-activity-rule-${width}-${scheme}.png`, fullPage: false });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });

      // Purpose (d5-16; 01-08j): a rule set out in blocks is drawn block by block on the same sheet: the roll line, the
      // titled table with its headings and rows inside the sheet, the bold lead-in, the source last, nothing to tap but ✕.
      test('an activity’s rule in blocks', async ({ page }) => {
        await openScene(page, 'spots', 'blocks');
        await page.getByRole('region', { name: 'Activities' }).getByRole('button', { name: 'Common activities' }).click();
        await page.getByRole('dialog', { name: 'Activities: What anyone can do anywhere' }).getByRole('button', { name: /Force a door/ }).click();
        const sheet = page.getByRole('dialog', { name: 'Force a door' });
        await expect(sheet.getByText('Roll a d6: the door opens on a 1 or a 2.')).toBeVisible();
        const table = sheet.getByRole('table');
        await expect(table.getByText('Modifiers')).toBeVisible();
        await expect(table.getByRole('columnheader')).toHaveText(['When', 'The door opens on']);
        await expect(table.getByRole('row')).toHaveCount(4);
        await expect(sheet.locator('strong', { hasText: 'Time and noise' })).toBeVisible();
        await expect(sheet.getByText('From your setting: Fen Rules, p. 88')).toBeVisible();
        const [sheetBox, tableBox, sourceBox] = await Promise.all([sheet.boundingBox(), table.boundingBox(), sheet.getByText('From your setting: Fen Rules, p. 88').boundingBox()]);
        expect(tableBox!.x + tableBox!.width).toBeLessThanOrEqual(sheetBox!.x + sheetBox!.width + 0.5);
        expect(sourceBox!.y).toBeGreaterThan(tableBox!.y + tableBox!.height);
        await expect(sheet.getByRole('button')).toHaveCount(1);
        await page.screenshot({ path: `test-results/layout-screens/players-activity-rule-blocks-${width}-${scheme}.png`, fullPage: false });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page, '[role="dialog"]')).toEqual([]);
      });

      // Purpose (d5-18, 2026-11-20; SC5): before anything of the place is shown the tile stands at the left under
      // "Somewhere new", the heading and the book only (the place's own come with the place), and the place's name is
      // still nowhere on the page.
      test('the tile before anything is shown', async ({ page }) => {
        await openScene(page, 'spot');
        const left = page.locator('.players-page__column[data-column="left"]');
        const somewhere = left.getByRole('heading', { name: 'Somewhere new' });
        const tile = left.getByRole('region', { name: 'Activities' });
        await expect(somewhere).toBeVisible();
        await expect(tile).toBeVisible();
        const [somewhereBox, tileBox] = await Promise.all([somewhere.boundingBox(), tile.boundingBox()]);
        expect(tileBox!.y).toBeGreaterThan(somewhereBox!.y + somewhereBox!.height);
        await expect(tile.getByRole('button')).toHaveCount(1);
        await expect(tile.getByRole('button', { name: 'Common activities' })).toBeVisible();
        await expect(page.locator('.players-page')).not.toContainText(/jetty|skiff/i);
        await page.screenshot({ path: `test-results/layout-screens/players-activities-before-shown-${width}-${scheme}.png`, fullPage: true });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });
    });
  }
}
