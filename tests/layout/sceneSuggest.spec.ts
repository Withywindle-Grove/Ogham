// A player's suggestions on the Scene (scene-build SB16; #1690; page 97, 97-P13 to 97-P17 and 97-G39, approved
// 2026-12-21; the phone's 97-Q5 and 97-Q8 by Claude), which took the place of the players' "where to?" sheet (SC2, #914),
// in a real browser on the layout page's invented harbour (?placePage=spot&ways=…). Sam plays Wren. What it checks, in
// plain words:
//   * Move on opens Rest, Wait and Travel under its row, three of one size on one line, their words whole;
//   * Wait: each time a row; Rest: the setting's rule and the one accent button, which says who gets it; Travel: a row a
//     way, a place not known as "Unexplored", no map number (#2045), a hidden way nowhere; before anything is shown, a line says so;
//   * a row sends at one tap: the sheet closes and "Sent to …" has Undo;
//   * the caller's tile has the player's words over the place's card, first on a phone; its tap opens the sheet, where
//     the row glows with who asks, and one tap passes it on;
//   * the GM's line, "Party will travel to the wreck.", its tap Travel;
//   * a long name, a long place, 999 turns and two suggestions at once stay inside their rows;
//   * nothing scrolls sideways, every tap is 44 px, no text is under 14 px, and axe finds no serious problem.
// Each test saves its pictures.
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, allOf, layoutProblems } from './checks.ts';
import { openTab } from './playerTabs.ts';

async function openScene(page: Page, extra: string, as: 'player' | 'gm' = 'player') {
  await page.goto(`/layout.html?as=${as}&placePage=spot&session=running${extra}`);
  await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
  await openTab(page, 'Scene');
  await expect(page.getByRole('button', { name: 'Move on' }).first()).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

const box = async (locator: Locator) => (await locator.boundingBox())!;

/** Move on's three, opened. */
async function moveOn(page: Page) {
  await page.getByRole('button', { name: 'Move on' }).click();
  const row = page.getByRole('group', { name: 'Move on' });
  await expect(row).toBeVisible();
  return row;
}

/** One of the three's sheet. */
async function sheet(page: Page, word: 'Rest' | 'Wait' | 'Travel') {
  await (await moveOn(page)).getByRole('button', { name: word }).click();
  const dialog = page.getByRole('dialog', { name: new RegExp(`^${word}`) });
  await expect(dialog).toBeVisible();
  return dialog;
}

/** Every row a tap's height, and nothing of it past its sheet's edge. */
async function rowsFit(dialog: Locator, atLeast: number) {
  const edge = await box(dialog);
  for (const row of await allOf(dialog.locator('.travel-row'), { atLeast })) {
    const at = await box(row);
    expect(at.height).toBeGreaterThanOrEqual(44);
    expect(at.x + at.width).toBeLessThanOrEqual(edge.x + edge.width);
    expect(await row.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  }
}

const clean = async (page: Page) => {
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page)).toEqual([]);
};

for (const size of [
  { width: 1180, height: 820 },
  { width: 375, height: 812 },
] as const) {
  const phone = size.width === 375;
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`the Scene's suggestions (${size.width} px, ${scheme})`, () => {
      test.use({ viewport: size, colorScheme: scheme, reducedMotion: 'reduce' });
      const shot = (page: Page, name: string) => page.screenshot({ path: `test-results/layout-screens/suggest-${name}-${size.width}-${scheme}.png` });

      // Purpose (97-P13, 97-Q5): Move on is a raised tile, the page's accent, and its tap opens three small tiles under
      // its row, of one size on one line, each word whole; a second tap shuts them.
      test('Move on’s three tiles', async ({ page }) => {
        await openScene(page, '&caller=other&ways=1');
        const button = page.getByRole('button', { name: 'Move on' });
        await expect(button).toHaveClass(/raised-tile--accent/);
        const row = await moveOn(page);
        const three = await allOf(row.getByRole('button'), { atLeast: 3 });
        expect(three).toHaveLength(3);
        await expect(row.locator('.raised-tile__word')).toHaveText(['Rest', 'Wait', 'Travel']);
        const boxes = await Promise.all(three.map((b) => box(b)));
        const over = await box(button);
        for (const [at, b] of boxes.entries()) {
          expect(Math.abs(b.y - boxes[0]!.y)).toBeLessThanOrEqual(1);
          expect(Math.abs(b.width - boxes[0]!.width)).toBeLessThanOrEqual(1);
          expect(b.y).toBeGreaterThanOrEqual(over.y + over.height + 8);
          expect(await three[at]!.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
        }
        // Both lines' words are one size (97-Q5: a phone's "Adventure" sets it).
        const sizes = await page.locator('.raised-tile__word').filter({ hasText: /^(Quest|Adventure|Move on|Rest|Wait|Travel)$/ }).evaluateAll((words) => words.map((w) => getComputedStyle(w).fontSize));
        expect(sizes).toHaveLength(6);
        expect(new Set(sizes).size).toBe(1);
        // On a phone the three stand over the marching order too, as Move on does (97-Q5).
        const order = await box(page.locator('section.marching'));
        if (phone) expect(boxes[0]!.y + boxes[0]!.height).toBeLessThanOrEqual(order.y);
        else expect(over.y).toBeGreaterThanOrEqual(order.y + order.height);
        await row.scrollIntoViewIfNeeded();
        await shot(page, 'three');
        await clean(page);
        await button.click();
        await expect(row).toHaveCount(0);
      });

      // Purpose (97-P15): Wait's rows, dusk and dawn in turns by the campaign's own hours (#2431), and one tap sends: the sheet closes,
      // and the toast says who has it, with Undo.
      test('Wait, and one tap sends it', async ({ page }) => {
        await openScene(page, '&caller=other&ways=1&daylight=1');
        const dialog = await sheet(page, 'Wait');
        await expect(dialog.locator('.travel-row')).toHaveText(['A turn', 'An hour – 6 turns', 'Until dusk – about 12 turns', 'Until dawn – about 84 turns']);
        await rowsFit(dialog, 4);
        await shot(page, 'wait');
        await clean(page);
        await dialog.getByRole('button', { name: /^A turn/ }).click();
        await expect(dialog).toHaveCount(0);
        const toast = page.locator('.toast');
        await expect(toast).toContainText('Sent to Ash');
        await expect(toast.getByRole('button', { name: 'Undo' })).toBeVisible();
        await shot(page, 'sent');
        await clean(page);
      });

      // Purpose (97-P14): Rest has the setting's rule and one accent button, which says who gets it.
      test('Rest, its rule, and who gets it', async ({ page }) => {
        await page.goto('/layout.html?as=player');
        await page.getByRole('button', { name: /The Weary Causeway/ }).click();
        await openTab(page, 'Scene');
        await page.evaluate(() => document.fonts.ready);
        const dialog = await sheet(page, 'Rest');
        await expect(dialog.getByText('Sit a turn in every three, or grow weary and slow on the long causeway.')).toBeVisible();
        await expect(dialog.getByRole('button', { name: 'Suggest to the GM' })).toBeVisible();
        await expect(dialog.locator('.button-primary')).toHaveCount(1);
        await shot(page, 'rest');
        await clean(page);
      });

      // Purpose (SB26: Rest with nothing to read): with no rule for a rest the night is the one choice, across the ✕'s
      // line, and the button stands right under it, with no empty line between.
      test('Rest with no rule', async ({ page }) => {
        await openScene(page, '&caller=other&ways=1');
        const dialog = await sheet(page, 'Rest');
        await expect(dialog.locator('.rest-length')).toHaveCount(1);
        const [night, send, close] = await Promise.all([box(dialog.locator('.rest-length')), box(dialog.getByRole('button', { name: 'Suggest to Ash' })), box(dialog.getByRole('button', { name: 'Close' }))]);
        expect(close.y).toBeGreaterThanOrEqual(night.y - 1);
        expect(close.y + close.height).toBeLessThanOrEqual(night.y + night.height + 1);
        expect(send.y - (night.y + night.height)).toBeLessThanOrEqual(32);
        await shot(page, 'rest-no-rule');
        await clean(page);
      });

      // Purpose (97-P16, 97-Q8; hard rule 5): Travel has a row a way, a place the group does not know as
      // "Unexplored" alone, with no map number (#2045); a hidden way, and a place's name not known, are nowhere on the page.
      test('Travel’s rows', async ({ page }) => {
        await openScene(page, '&caller=other&ways=1');
        const dialog = await sheet(page, 'Travel');
        await expect(dialog.getByRole('button', { name: /^Unexplored/ })).toBeVisible();
        await rowsFit(dialog, 4);
        await expect(page.locator('body')).not.toContainText(/sea cave|customs shed/i);
        await shot(page, 'travel');
        await clean(page);
      });

      // Purpose (sf-9; hard rule 5): a way into an Area nobody has been to says "Elsewhere", and nothing of it is on the
      // page.
      test('a way that leads elsewhere', async ({ page }) => {
        await openScene(page, '&caller=other&ways=areas');
        const dialog = await sheet(page, 'Travel');
        await expect(dialog.getByRole('button', { name: /^Elsewhere/ })).toBeVisible();
        await expect(page.locator('body')).not.toContainText(/landing|shingle|sea cave|customs shed/i);
        await shot(page, 'elsewhere');
        await clean(page);
      });

      // Purpose (mc-28b): before anything of the place is shown, Travel still opens, and says so.
      test('before anything is shown', async ({ page }) => {
        await openScene(page, '&caller=other');
        const dialog = await sheet(page, 'Travel');
        await expect(dialog.getByText('No way on from here that you know of.')).toBeVisible();
        await expect(dialog.locator('.travel-row')).toHaveCount(0);
        await shot(page, 'none');
        await clean(page);
      });

      // Purpose (97-P17): the caller's tile stands over the place's card, on one line, in the player's words; its tap
      // opens Travel with that row glowing, and one tap passes it on: the tile goes, and the toast names the GM.
      test('the caller’s tile, its row, and passing it on', async ({ page }) => {
        await openScene(page, '&caller=1&ways=1&suggest=way');
        const tile = page.getByRole('group', { name: 'Briar: “Let’s go to the wreck.”' });
        await expect(tile).toBeVisible();
        const [at, place] = await Promise.all([box(tile), box(page.locator('.players-place').first())]);
        expect(at.y + at.height).toBeLessThanOrEqual(place.y);
        await tile.scrollIntoViewIfNeeded();
        await shot(page, 'tile');
        await clean(page);
        await tile.getByRole('button').first().click();
        const dialog = page.getByRole('dialog', { name: 'Travel: suggest to the GM' });
        const marked = dialog.locator('.travel-row').filter({ hasText: 'Briar' });
        await expect(marked).toHaveCount(1);
        await expect(marked).toContainText('The wreck – rowing, 1 turn');
        await rowsFit(dialog, 4);
        await shot(page, 'marked');
        await clean(page);
        await marked.click();
        await expect(page.locator('.toast')).toContainText('Sent to the GM');
        await expect(tile).toHaveCount(0);
      });

      // Purpose (97-P17 with messy data): a very long name's rest and two suggestions at once keep inside their tiles.
      test('two suggestions, and a very long name', async ({ page }) => {
        await openScene(page, '&caller=1&ways=1&suggest=several');
        await expect(page.locator('.notice-tile--line')).toHaveCount(2);
        await shot(page, 'several');
        await clean(page);
        await openScene(page, '&caller=1&ways=1&suggest=long');
        await page.getByRole('group', { name: /^Fenna of the Long Causeway/ }).getByRole('button').first().click();
        const dialog = page.getByRole('dialog', { name: 'Rest' });
        await expect(dialog.getByRole('button', { name: 'Suggest to the GM' })).toBeVisible();
        await shot(page, 'long');
        await clean(page);
      });

      // Purpose (97-G39): with no caller a player's suggestion is the GM's line; its tap opens the GM's ways on (#2357).
      test('the GM’s line', async ({ page }) => {
        await openScene(page, '&ways=1&suggest=way', 'gm');
        const line = page.getByRole('button', { name: /Party will travel to the wreck\./ }).first();
        await expect(line).toBeVisible();
        await line.scrollIntoViewIfNeeded();
        await shot(page, 'gm');
        await clean(page);
        await line.click();
        await expect(page.getByRole('dialog', { name: 'Move on', exact: true })).toBeVisible();
        await shot(page, 'gm-travel');
      });
    });
  }
}

test.describe('a player’s Travel with messy data (375 px)', () => {
  test.use({ viewport: { width: 375, height: 812 }, colorScheme: 'light', reducedMotion: 'reduce' });

  // Purpose (messy data): a place named at length wraps inside its row, and 999 turns are said in days.
  test('a long place and 999 turns', async ({ page }) => {
    await openScene(page, '&caller=other&ways=messy');
    const dialog = await sheet(page, 'Travel');
    await expect(dialog.getByRole('button', { name: /The water stair under the customs house.*climbing, 6 days/ })).toBeVisible();
    await rowsFit(dialog, 3);
    await page.screenshot({ path: 'test-results/layout-screens/suggest-messy-375-light.png' });
    await clean(page);
  });
});
