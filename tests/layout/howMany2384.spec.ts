// How many to give or destroy, on a treasure's own sheet (#2384; approved by Francis, 28 Dec 2026), on the layout page's
// invented chest of stacks (`&bookRows=stack&coin=1`; src/testing/stackPlace.ts), in a real browser at 1180 × 820 and
// 375 × 812, light and dark. In plain words:
//   * the sheet's title is red, bold and 24 px (std-5), with the worth under it;
//   * "How many" is bold, then −, the number and + in one line of 44 px targets, and what so many are worth at the right
//     end of the line; on a phone it stands under them;
//   * the foot says the number: Destroy 3, Give 3;
//   * 12,000 of a thing with long words fits, its number not cut;
//   * coin has the number and no Destroy; a magic item's rows stand over the number;
//   * a number that can't be says why; Destroy leaves the sheet open on the rest, the toast clear of its foot.
// Each: nothing scrolls sideways, no tap target under 44 px, no text under 14 px, and axe finds no serious problem.
// Pictures: test-results/layout-screens/how-many-2384-<state>-<width>-<scheme>.png.
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems, waitForSettled } from './checks.ts';

/** The sheet of a stack in the chest, opened from Treasure here by its row's first words. */
async function openStack(page: Page, row: RegExp, name: string | RegExp): Promise<Locator> {
  await page.goto('/layout.html?as=gm&session=running&placePage=spot&map=added&party=six&caller=1&check=none&coin=1&bookRows=stack');
  await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
  await page.getByRole('button', { name: 'Open the treasure: Boat chest' }).click();
  await page.getByRole('dialog', { name: 'Treasure here' }).getByRole('button', { name: row }).click();
  const sheet = page.getByRole('dialog', { name });
  await expect(sheet).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  return sheet;
}

async function drawn(page: Page, name: string) {
  await waitForSettled(page, name);
  await page.screenshot({ path: `test-results/layout-screens/${name}.png` });
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page, '[role="dialog"]')).toEqual([]);
}

/** The colour a token stands for here, as the browser computes it. */
const colourOf = (page: Page, token: string) =>
  page.evaluate((name) => {
    const el = document.body.appendChild(document.createElement('i'));
    el.style.color = `var(${name})`;
    const colour = getComputedStyle(el).color;
    el.remove();
    return colour;
  }, token);

const boxOf = async (one: Locator) => (await one.boundingBox())!;

for (const [width, height] of [[1180, 820], [375, 812]] as const) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`how many on a treasure's sheet (${width} px, ${scheme})`, () => {
      test.use({ viewport: { width, height }, colorScheme: scheme, reducedMotion: 'reduce', deviceScaleFactor: 2 });
      const phone = width < 700;

      // Purpose: 3 of 8 beads as approved: the red title, the worth, the bold word, one joined control, the worth of the
      // three, and the number on both buttons.
      test('3 of 8, with what they are worth', async ({ page }) => {
        const sheet = await openStack(page, /^8 glass beads/, '8 glass beads');
        await expect(sheet.getByText('50 herons each, 400 herons in all')).toBeVisible();
        await sheet.getByRole('textbox', { name: 'How many' }).fill('3');
        await expect(sheet.locator('.dialog__actions button')).toHaveText(['Destroy 3', 'Give 3']);
        const title = await sheet.getByRole('heading', { name: '8 glass beads' }).evaluate((el) => { const s = getComputedStyle(el); return [s.color, s.fontSize, s.fontWeight, s.textTransform]; });
        const word = sheet.locator('.treasure-item__count > label');
        const bold = await word.evaluate((el) => getComputedStyle(el).fontWeight);
        expect(title).toEqual([await colourOf(page, '--book-label'), '24px', bold, 'none']);
        expect(Number(bold)).toBeGreaterThanOrEqual(600);
        const control = await boxOf(sheet.locator('.treasure-item__count > .typed-stepper'));
        const [said, worth, card] = [await boxOf(word), await boxOf(sheet.getByText('150 herons', { exact: true })), await boxOf(sheet)];
        expect(Math.abs(said.y + said.height / 2 - (control.y + control.height / 2))).toBeLessThan(2);
        expect(control.x).toBeGreaterThan(said.x + said.width);
        if (phone) expect(worth.y).toBeGreaterThanOrEqual(control.y + control.height);
        else {
          const foot = await boxOf(sheet.getByRole('button', { name: 'Give 3' }));
          expect(worth.x).toBeGreaterThan(control.x + control.width);
          expect(Math.abs(worth.x + worth.width - (foot.x + foot.width))).toBeLessThan(2);
        }
        expect(control.x + control.width).toBeLessThanOrEqual(card.x + card.width);
        await drawn(page, `how-many-2384-three-${width}-${scheme}`);
      });

      // Purpose: the first give, all of them picked, and a lot whose price does not divide, with no worth in the row.
      test('all of them, and a lot that does not divide', async ({ page }) => {
        await openStack(page, /^8 glass beads/, '8 glass beads');
        await drawn(page, `how-many-2384-all-${width}-${scheme}`);
        const sheet = await openStack(page, /^3 odd pearls/, '3 odd pearls');
        await expect(sheet.getByText('100 herons in all')).toBeVisible();
        await expect(sheet.locator('.treasure-item__picked')).toHaveCount(0);
        await drawn(page, `how-many-2384-lot-${width}-${scheme}`);
      });

      // Purpose: 12,000 and long words: the number is whole in its box and nothing leaves the card.
      test('12,000 of a thing with long words', async ({ page }) => {
        const sheet = await openStack(page, /^12000 square iron nails/, /^12000 square iron nails/);
        const field = sheet.getByRole('textbox', { name: 'How many' });
        await expect(field).toHaveValue('12000');
        // WebKit gives a text box 1 px more to scroll than it has, at any width (105 in 104, 113 in 112); a number that is
        // cut is many px over. On a fault the message says the widths and the font.
        const fit = await field.evaluate((el) => {
          const s = getComputedStyle(el);
          return el.scrollWidth <= el.clientWidth + 1 ? 'fits' :`number ${el.scrollWidth}, box ${el.clientWidth}, pill ${el.parentElement!.clientWidth}, ${s.fontSize} ${s.fontFamily}, padding ${s.padding}`;
        });
        expect(fit).toBe('fits');
        await expect(sheet.locator('.dialog__actions button')).toHaveText(['Destroy 12,000', 'Give 12,000']);
        await drawn(page, `how-many-2384-large-${width}-${scheme}`);
      });

      // Purpose: coin has the number and no Destroy; two of a magic item keep their rows and eyes, the number under them.
      test('coin, and a magic item', async ({ page }) => {
        const coin = await openStack(page, /^240 herons/, '240 herons');
        await expect(coin.locator('.dialog__actions button')).toHaveText(['Give 240']);
        await drawn(page, `how-many-2384-coin-${width}-${scheme}`);
        const magic = await openStack(page, /^2 green glass dagger/, 'Tideglass dagger ×2');
        await expect(magic.getByRole('switch')).toHaveCount(3);
        const [rows, number] = [await boxOf(magic.locator('.magic-rows')), await boxOf(magic.locator('.treasure-item__count'))];
        expect(number.y).toBeGreaterThanOrEqual(rows.y + rows.height);
        await drawn(page, `how-many-2384-magic-${width}-${scheme}`);
      });

      // Purpose: one more than there is says why beside the button; 3 destroyed leave the sheet open on 5, and the toast with
      // its Undo does not cover the foot.
      test('too many, and 3 destroyed', async ({ page }) => {
        const sheet = await openStack(page, /^8 glass beads/, '8 glass beads');
        const field = sheet.getByRole('textbox', { name: 'How many' });
        await field.fill('9');
        await sheet.getByRole('button', { name: 'Destroy' }).click();
        await expect(page.getByText('8 at most.')).toBeInViewport();
        await drawn(page, `how-many-2384-too-many-${width}-${scheme}`);
        await page.keyboard.press('Escape');
        await field.fill('3');
        await sheet.getByRole('button', { name: 'Destroy 3' }).click();
        const rest = page.getByRole('dialog', { name: '5 glass beads' });
        await expect(rest.locator('.dialog__actions button')).toHaveText(['Destroy 5', 'Give 5']);
        const toast = page.locator('.toast').filter({ hasText: 'Destroyed 3 glass beads.' });
        await expect(toast.getByRole('button', { name: 'Undo' })).toBeVisible();
        await waitForSettled(page, `how-many-2384-rest-${width}-${scheme}`);
        const [told, foot] = [await boxOf(toast), await boxOf(rest.locator('.dialog__actions'))];
        expect(told.y + told.height <= foot.y || told.y >= foot.y + foot.height).toBe(true);
        await drawn(page, `how-many-2384-rest-${width}-${scheme}`);
      });
    });
  }
}
