// Lodgings and food, the player's and the GM's (#2269; docs/specs/town.md, TWN11; mockups M90 to M92 with twn-44 and
// twn-64, approved 2026-12-27 and 28; the phone's by Claude), in a real browser on the layout page's invented lake town
// (src/testing/innScenes.tsx), at 1180 and 375 px, light and dark. What it checks, in plain words:
//   * wide, a row is one line; on a phone the name has its own line, and the price or the count stands beside the button;
//   * the buttons of a list have one width, also with a long price;
//   * the button that pays keeps its width when the nights change;
//   * each state: loading, not read, offline, no rooms, no food, a room taken, paid ahead, shared, in another inn;
//   * nothing scrolls sideways, every tap is 44 px, no text is under 14 px, and axe finds no serious problem.
// Each test saves its picture.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

async function open(page: Page, query: string) {
  await page.goto(`/layout.html?${query}`);
  await expect(page.getByRole('dialog', { name: 'Lodgings and food' })).toBeVisible();
}
async function clean(page: Page) {
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page)).toEqual([]);
}
const widths = async (page: Page, list: string) =>
  [...new Set(await page.getByRole('table', { name: list }).locator('.inn-list__cell > button').evaluateAll((all) => all.map((one) => Math.round(one.getBoundingClientRect().width))))];

for (const width of [1180, 375] as const) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`lodgings and food (${width} px, ${scheme})`, () => {
      test.use({ viewport: { width, height: 820 }, colorScheme: scheme, deviceScaleFactor: 2 });
      const shot = (page: Page, name: string) => page.screenshot({ path: `test-results/layout-screens/inn-${name}-${width}-${scheme}.png` });

      // Purpose (M90): the rooms and the food, each list with buttons of one width, the name beside them or over them.
      test('the rooms and the food', async ({ page }) => {
        await open(page, 'inn=player');
        await expect(page.getByRole('button', { name: 'Take The attic' })).toBeVisible();
        expect(await widths(page, 'Rooms')).toHaveLength(1);
        expect(await widths(page, 'Food and more')).toHaveLength(1);
        const name = (await page.getByRole('button', { name: 'The attic', exact: true }).boundingBox())!;
        const take = (await page.getByRole('button', { name: 'Take The attic' }).boundingBox())!;
        if (width === 375) expect(take.y).toBeGreaterThanOrEqual(name.y + name.height - 1);
        else expect(Math.abs(take.y + take.height / 2 - name.y - name.height / 2)).toBeLessThanOrEqual(2);
        await clean(page);
        await shot(page, 'player');
        await page.getByRole('button', { name: 'Take Well water ×1, free' }).scrollIntoViewIfNeeded();
        await shot(page, 'player-foot');
      });

      // Purpose (M90, twn-64): the ways to pay and the nights under the rooms; the button that pays holds the sum and one width.
      test('paying in advance', async ({ page }) => {
        await open(page, 'inn=player');
        await page.getByRole('button', { name: 'Take The attic' }).click();
        await clean(page);
        await shot(page, 'by-the-day');
        await page.getByRole('button', { name: 'In advance' }).click();
        const pay = page.getByRole('button', { name: /^Pay / });
        const one = (await pay.boundingBox())!.width;
        for (let n = 1; n < 4; n++) await page.getByRole('button', { name: 'More nights' }).click();
        await expect(pay).toHaveAccessibleName('Pay 4 nights in The attic, 32 herons');
        expect((await pay.boundingBox())!.width).toBe(one);
        await expect(pay).toBeInViewport();
        await clean(page);
        await shot(page, 'in-advance');
      });

      for (const [state, button] of [['taken', 'Taken: Shared room'], ['ahead', 'Taken: Shared room'], ['shared', 'Leave the room']] as const) {
        // Purpose (M90, M92): the room that the character has or shares is marked in its row.
        test(`a room: ${state}`, async ({ page }) => {
          await open(page, `inn=player&state=${state}`);
          await expect(page.getByRole('button', { name: button })).toBeVisible();
          await clean(page);
          await shot(page, state);
        });
      }

      // Purpose: a room that is taken shows Taken in its row and what was paid; Undo gives the room back.
      test('taking a room, and Undo', async ({ page }) => {
        await open(page, 'inn=player');
        await page.getByRole('button', { name: 'Take The attic' }).click();
        await page.getByRole('button', { name: 'In advance' }).click();
        await page.getByRole('button', { name: /^Pay / }).click();
        await expect(page.getByText('Wren paid 8 herons for 1 night in The attic.')).toBeVisible();
        await expect(page.getByRole('button', { name: 'Taken: The attic' })).toBeFocused();
        await clean(page);
        await shot(page, 'took');
        await page.getByRole('button', { name: 'Undo' }).click();
        await expect(page.getByRole('button', { name: 'Take The attic' })).toBeVisible();
      });

      // Purpose: a tap on Taken offers the other ways to pay; paid in advance, it says what is paid.
      test('a tap on Taken', async ({ page }) => {
        await open(page, 'inn=player&state=taken');
        await page.getByRole('button', { name: 'Taken: Shared room' }).click();
        await expect(page.getByRole('group', { name: 'How to pay' })).toBeVisible();
        await clean(page);
        await shot(page, 'other-way');
        await open(page, 'inn=player&state=ahead');
        await page.getByRole('button', { name: 'Taken: Shared room' }).click();
        await expect(page.getByText('Wren has this room.')).toBeVisible();
        await shot(page, 'has-room');
      });

      // Purpose: Leave the room says which room was left.
      test('leaving the room', async ({ page }) => {
        await open(page, 'inn=player&state=shared');
        await page.getByRole('button', { name: 'Leave the room' }).click();
        await expect(page.getByText('Wren left Shared room.')).toBeVisible();
        await clean(page);
        await shot(page, 'left');
      });

      // Purpose: what a refused request says, and the row as it is now: gone, at another price, or an Ask.
      test('a row that changed', async ({ page }) => {
        const attic = page.getByRole('button', { name: 'Take The attic' });
        for (const [refuse, says] of [['gone', "That isn't here now."], ['price', 'The price is different now.'], ['asked', 'Ask your GM about the price.']] as const) {
          await open(page, `inn=player&refuse=${refuse}`);
          await attic.click();
          await page.getByRole('group', { name: 'Take The attic' }).getByRole('button', { name: 'Take', exact: true }).click();
          await expect(page.getByText(says)).toBeVisible();
          await expect(attic).toHaveCount(refuse === 'price' ? 1 : 0);
          await shot(page, `refused-${refuse}`);
        }
      });

      // Purpose: a price that the GM names is asked of the GM.
      test('a price to ask for', async ({ page }) => {
        await open(page, 'inn=player');
        await page.getByRole('button', { name: 'Ask about The end room' }).click();
        await expect(page.getByText('Your GM names the price of The end room.')).toBeVisible();
        await clean(page);
        await shot(page, 'ask');
      });

      // Purpose: a room in another inn has its line, and what a new room ends is said before the button.
      test('a room in another inn', async ({ page }) => {
        await open(page, 'inn=player&state=elsewhere');
        await expect(page.getByText('Wren has a room in another inn: Hammock by the stove.')).toBeVisible();
        await page.getByRole('button', { name: 'Take The attic' }).click();
        await expect(page.getByText('The coins for 3 nights not slept there don’t come back.')).toBeVisible();
        await clean(page);
        await shot(page, 'elsewhere');
        await open(page, 'inn=player&state=away');
        await expect(page.getByText(/^Wren stays in Hammock by the stove in another inn, paid by Briar/)).toBeVisible();
        await clean(page);
        await shot(page, 'away');
      });

      // Purpose: too little coin is said at the button that was tapped, and after a purchase the toast has Undo.
      test('too little coin, and a purchase', async ({ page }) => {
        await open(page, 'inn=player&state=short');
        await page.getByRole('button', { name: /^Buy Smoked perch/ }).click();
        await expect(page.getByText(/^You need .+ more\.$/)).toBeVisible();
        await shot(page, 'short');
        await open(page, 'inn=player');
        await page.getByRole('button', { name: /^Buy Smoked perch/ }).click();
        await expect(page.getByRole('button', { name: 'Undo' })).toBeVisible();
        await shot(page, 'bought');
      });

      // Purpose: long names and high prices wrap in their own column, 99 of a thing too, and push nothing off the page.
      test('long names and high prices', async ({ page }) => {
        await open(page, 'inn=player&state=long');
        await expect(page.getByRole('button', { name: /^Take The long loft/ })).toBeVisible();
        for (let n = 1; n < 99; n++) await page.getByRole('button', { name: 'More Cup' }).click();
        await expect(page.getByRole('button', { name: 'Buy Cup ×99, 99 bits' })).toBeVisible();
        expect(await widths(page, 'Rooms')).toHaveLength(1);
        expect(await widths(page, 'Food and more')).toHaveLength(1);
        await clean(page);
        await shot(page, 'long');
      });

      for (const [state, words] of [
        ['state=food', 'Food and more'],
        ['state=rooms', 'A night'],
        ['state=empty', 'Nothing is offered here now.'],
        ['read=closed', 'Nothing is offered here now.'],
        ['read=fail', 'Couldn’t read what this inn offers.'],
        ['read=offline', 'You’re offline. Lodgings and food needs a connection.'],
      ] as const) {
        // Purpose: a part that the inn does not have is not drawn, and a read that gave nothing says so.
        test(`the player's, ${state}`, async ({ page }) => {
          await open(page, `inn=player&${state}`);
          await expect(page.getByText(words).last()).toBeVisible();
          await expect(page.getByRole('table')).toHaveCount(state === 'state=food' || state === 'state=rooms' ? 1 : 0);
          await clean(page);
          await shot(page, state.replace('=', '-'));
        });
      }

      // Purpose: grey bars stand until the inn is read.
      test('while it is read', async ({ page }) => {
        await open(page, 'inn=player&read=wait');
        await expect(page.getByRole('status', { name: 'Reading the inn' })).toBeVisible();
        await clean(page);
        await shot(page, 'read-wait');
      });

      // Purpose: the words of a row open over the pop-up, in a pop-up of their own form.
      test('the words of a row', async ({ page }) => {
        await open(page, 'inn=player');
        await page.getByRole('button', { name: 'The attic', exact: true }).click();
        await expect(page.getByRole('dialog', { name: 'The attic' })).toBeVisible();
        await clean(page);
        await shot(page, 'words');
      });

      // Purpose (M91): the GM's rows with who sleeps where, and an eye at the right of the special lines alone.
      test("the GM's", async ({ page }) => {
        await open(page, 'inn=gm');
        await expect(page.getByRole('switch')).toHaveCount(2);
        await expect(page.getByRole('img', { name: 'Briar of the Nine Wet Steps' })).toBeVisible();
        await clean(page);
        await shot(page, 'gm');
        await page.getByRole('switch', { name: 'Players see Black bell brandy' }).click();
        await expect(page.getByRole('switch', { name: 'Players see Black bell brandy' })).toBeChecked();
        await page.getByRole('switch', { name: 'Players see Drowner’s green' }).scrollIntoViewIfNeeded();
        await shot(page, 'gm-eye');
        await page.getByRole('button', { name: 'Black bell brandy', exact: true }).click();
        await expect(page.getByText('It tastes of smoke and bells.')).toBeVisible();
        await shot(page, 'gm-words');
      });
      for (const state of ['long', 'food', 'empty'] as const) {
        // Purpose: the GM's lists with long names, with food alone, and with nothing.
        test(`the GM's, ${state}`, async ({ page }) => {
          await open(page, `inn=gm&state=${state}`);
          await expect(state === 'empty' ? page.getByText('The pack gives this inn no rooms and no food.') : page.getByRole('table', { name: 'Food and more' })).toBeVisible();
          await clean(page);
          await shot(page, `gm-${state}`);
        });
      }
    });
  }
}
