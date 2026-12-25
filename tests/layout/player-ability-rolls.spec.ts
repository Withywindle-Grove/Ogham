// The roll on an ability's row and in its pop-up (ticket #253; page 53, frames 53-1 and 53-2, approved 2026-11-29 with
// findings 1, 4 and 6; plf-8, plf-9, pfb-2, pfb-3), on the shared P1-like character with abilities that carry a roll
// (`layout.html?as=player&p1=rolls`), on a tablet and at 375 px, light and dark. Invented names only.
// Purposes, each a plain sentence:
//   1. A pinned row's figure sits at the right before the chevron, on one line, never overlapping the name or the
//      chevron, even beside a 57-character name, which wraps instead; every tap is 44 px, 8 px apart.
//   2. A pinned block's figure sits at the end of its second line, on one line, inside the block; its uses are plain
//      embers beside its name, heard in the name (lsc-6).
//   3. The full sheet's Abilities and Traits rows show the figure where "at level N" sits; Ward of light, not gained
//      yet, reads "at level 5"; Lantern oath reads "35%" alone.
//   4. The pop-up's Roll line sits between the ability's words and "From", its figure and words whole in a 343 px
//      pop-up, the long name's included; the block's own pop-up carries it after the words.
//   5. Reached with Tab, a row with a figure shows the app's own focus ring (finding 6).
//   6. Nothing spills sideways, and the page's own layout checks find nothing.
//   7. On the new page (`new=player`; page 99, 99-P1, P10, approved 2026-12-22) a pinned ability with uses shows its
//      figure in its row at the left; its pop-up and the open book of Abilities carry the Roll line.
// Purposes 1, 2, 4 and 5 are of today's pinned list, which goes with #1850; 3 and 7 open the new page.
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { allOf, layoutProblems, waitForSettled } from './checks.ts';
import { openFullSheetFromMenu } from './fullSheetMenu.ts';

const SIZES = [
  { name: 'tablet', width: 1180, height: 820 },
  { name: 'phone', width: 375, height: 812 },
] as const;

const LONG = 'Sense of the deep and drowned stonework of the elder weir';
const list = (page: Page) => page.getByRole('region', { name: 'Abilities and traits' });

async function openPlayer(page: Page) {
  await page.goto('/layout.html?as=player&p1=rolls');
  await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
  await expect(list(page).locator('.pinned-box--block')).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

/** The new page, its pinned ability shown. */
async function openNewPage(page: Page) {
  await page.goto('/layout.html?as=player&new=player&p1=rolls');
  await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
  await expect(page.locator('.player-page .hand-row').filter({ hasText: 'Lantern oath' })).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

/** The figure stays on one line, inside its row, clear of the words and of the chevron. */
async function figureClear(row: Locator) {
  const value = row.locator('.list-row__value');
  const [v, title, chevron, body] = [await value.boundingBox(), await row.locator('.list-row__title').boundingBox(), await row.locator('.list-row__chevron').boundingBox(), await row.boundingBox()];
  const lineHeight = await value.evaluate((el) => parseFloat(getComputedStyle(el).lineHeight) || el.getBoundingClientRect().height);
  expect(v!.height).toBeLessThanOrEqual(lineHeight + 1);
  expect(v!.x).toBeGreaterThanOrEqual(title!.x + title!.width - 1);
  if (chevron) expect(v!.x + v!.width).toBeLessThanOrEqual(chevron.x + 1);
  expect(v!.x + v!.width).toBeLessThanOrEqual(body!.x + body!.width + 1);
}

for (const scheme of ['light', 'dark'] as const) {
  for (const size of SIZES) {
    test.describe(`${size.name}, ${scheme}`, () => {
      test.use({ colorScheme: scheme });

      test(`1-2, 6. pinned rows and the block with their figures (${size.name}, ${scheme})`, async ({ page }) => {
        await page.setViewportSize({ width: size.width, height: size.height });
        await openPlayer(page);
        const sense = list(page).getByRole('button', { name: 'Water sense, 2-in-6, pinned' });
        await expect(sense.locator('.list-row__value')).toHaveText('2-in-6');
        await figureClear(sense);
        const long = list(page).getByRole('button', { name: `${LONG}, 5 or more on d6, pinned` });
        await expect(long.locator('.list-row__value')).toHaveText('5+ on d6');
        await figureClear(long);
        // The long name wraps; the figure does not.
        expect((await long.locator('.list-row__title').boundingBox())!.height).toBeGreaterThan((await long.locator('.list-row__value').boundingBox())!.height);
        await expect(list(page).getByRole('button', { name: 'Marsh sight, pinned' }).locator('.list-row__value')).toHaveCount(0);
        // A figure leaves the name its size: Water sense's name is drawn as Marsh sight's (frame 53-1).
        const nameSize = (name: string) => list(page).getByRole('button', { name }).locator('.list-row__title').evaluate((el) => getComputedStyle(el).fontSize);
        expect(await nameSize('Water sense, 2-in-6, pinned')).toBe(await nameSize('Marsh sight, pinned'));
        // The block holds one line (lsc-6, 91-E1 option B): the name, its uses as plain embers, then the figure, the
        // words heard in the name only; no second line.
        const block = list(page).locator('.pinned-box--block');
        await expect(block.locator('.list-row__sub')).toHaveCount(0);
        const line = block.locator('.list-row__title > .uses-title');
        const embers = line.locator(':scope > .embers--plain');
        await expect(embers.locator('.embers__ember')).toHaveCount(2);
        await expect(block.getByRole('button', { name: /^Lantern oath, .+, pinned, 2 of 3 left, back each day$/ })).toBeVisible();
        const figure = line.locator(':scope > .list-row__value');
        await expect(figure).toHaveText('35%');
        const [f, e, box] = [await figure.boundingBox(), await embers.boundingBox(), await block.boundingBox()];
        // The figure sits after the embers, inside the block; on a wide screen on the same line as the name.
        expect(f!.x + f!.width).toBeLessThanOrEqual(box!.x + box!.width);
        if (size.width >= 768) {
          expect(f!.x).toBeGreaterThanOrEqual(e!.x + e!.width - 1);
          expect(Math.abs((f!.y + f!.height / 2) - (e!.y + e!.height / 2))).toBeLessThanOrEqual(4);
        }
        // 44 px targets, 8 px apart: each pinned box's tap, and the block's Use.
        const boxes = list(page).locator('.pinned-box');
        await expect(boxes).toHaveCount(4);
        for (let n = 0; n < 4; n += 1) {
          const tap = await boxes.nth(n).getByRole('button').first().boundingBox();
          expect(tap!.height).toBeGreaterThanOrEqual(44);
          if (n > 0) {
            const above = await boxes.nth(n - 1).boundingBox();
            const here = await boxes.nth(n).boundingBox();
            expect(Math.round(here!.y - (above!.y + above!.height))).toBeGreaterThanOrEqual(8);
          }
        }
        const use = await block.getByRole('button', { name: 'Use Lantern oath' }).boundingBox();
        expect(Math.min(use!.width, use!.height)).toBeGreaterThanOrEqual(44);
        await list(page).screenshot({ path: `test-results/layout-screens/53-1-pinned-${size.name}-${scheme}.png` });
        const spill = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
        expect(spill).toBeLessThanOrEqual(0);
        expect(await layoutProblems(page)).toEqual([]);
      });

      test(`3, 6. the full sheet's rows (${size.name}, ${scheme})`, async ({ page }) => {
        // The full sheet's own page is reached from the menu on a phone and a portrait tablet (fullSheetMenu.ts).
        await page.setViewportSize(size.name === 'tablet' ? { width: 768, height: 1024 } : { width: size.width, height: size.height });
        await openNewPage(page);
        await openFullSheetFromMenu(page);
        const abilities = page.getByRole('region', { name: 'Abilities' });
        const traits = page.getByRole('region', { name: 'Traits' });
        await expect(abilities.getByRole('button', { name: /^Lantern oath/ }).locator('.list-row__value')).toHaveText('35%');
        await expect(abilities.getByRole('button', { name: /^Ward of light/ }).locator('.list-row__value')).toHaveText('at level 5');
        await expect(abilities.getByRole('button', { name: /^Ward of light/ }).locator('.die-glyph')).toHaveCount(0);
        await figureClear(traits.getByRole('button', { name: /^Water sense/ }));
        await figureClear(traits.getByRole('button', { name: new RegExp(`^${LONG}`) }));
        for (const row of await allOf(traits.locator('.list-row__body'), { atLeast: 1 })) expect((await row.boundingBox())!.height).toBeGreaterThanOrEqual(44);
        await page.locator('.sheet__layout').screenshot({ path: `test-results/layout-screens/53-1-full-sheet-${size.name}-${scheme}.png` });
        const spill = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
        expect(spill).toBeLessThanOrEqual(0);
        expect(await layoutProblems(page)).toEqual([]);
      });

      test(`4. the Roll line in the pop-ups (${size.name}, ${scheme})`, async ({ page }) => {
        await page.setViewportSize({ width: size.width, height: size.height });
        await openPlayer(page);
        // A pinned row's pop-up (its entry, in the book's labelled lines): "Roll" between the words and "From".
        for (const [name, figure, words] of [
          ['Water sense', '2-in-6', 'Roll d6: 2 or lower succeeds.'],
          [LONG, '5+ on d6', 'Roll d6: 5 or higher succeeds.'],
        ] as const) {
          await list(page).getByRole('button', { name: new RegExp(`^${name}, `) }).click();
          const dialog = page.getByRole('dialog', { name });
          const roll = dialog.locator('.book-line', { has: page.locator('.book-label', { hasText: /^Roll$/ }) });
          await expect(roll.locator('.list-row__value')).toHaveText(figure);
          await expect(roll.locator('.roll-row')).toHaveText(words);
          const from = dialog.locator('.book-line', { has: page.locator('.book-label', { hasText: /^From$/ }) });
          // In order (the sheet may still be sliding up on a phone, so not by position): Roll, then From.
          expect(await roll.evaluate((el, other) => !!(el.compareDocumentPosition(other!) & Node.DOCUMENT_POSITION_FOLLOWING), await from.elementHandle())).toBe(true);
          // The figure whole on one line; the words inside the pop-up.
          const f = await roll.locator('.list-row__value').boundingBox();
          expect(f!.height).toBeLessThanOrEqual(40);
          const card = await dialog.boundingBox();
          const w = await roll.locator('.roll-row').boundingBox();
          expect(w!.x + w!.width).toBeLessThanOrEqual(card!.x + card!.width);
          await dialog.screenshot({ path: `test-results/layout-screens/53-2-popup-${name === LONG ? 'long' : 'd6'}-${size.name}-${scheme}.png` });
          expect(await layoutProblems(page)).toEqual([]);
          await dialog.getByRole('button', { name: 'Close', exact: true }).click();
          await expect(dialog).toHaveCount(0);
        }
        // The block's own pop-up: the Roll line after the ability's words.
        await list(page).locator('.pinned-box--block').getByRole('button', { name: /^Lantern oath/ }).click();
        const sheet = page.getByRole('dialog', { name: 'Lantern oath' });
        const words = sheet.getByText('A Lantern Warden reads old weir-marks.');
        // Its Uses line is a labelled part too (#750), so the Roll line is found by its label.
        const roll = sheet.locator('.book-line--part', { has: page.locator('.book-label', { hasText: /^Roll$/ }) });
        await expect(roll.locator('.roll-row')).toHaveText('Roll d100: 35 or lower succeeds.');
        expect(await words.evaluate((el, other) => !!(el.compareDocumentPosition(other!) & Node.DOCUMENT_POSITION_FOLLOWING), await roll.elementHandle())).toBe(true);
        await sheet.screenshot({ path: `test-results/layout-screens/53-2-popup-block-${size.name}-${scheme}.png` });
        expect(await layoutProblems(page)).toEqual([]);
      });

      test(`7. the new page: the figure in the row, the Roll line in its pop-up and in the book (${size.name}, ${scheme})`, async ({ page }) => {
        await page.setViewportSize({ width: size.width, height: size.height });
        await openNewPage(page);
        const row = page.locator('.player-page .hand-row').filter({ hasText: 'Lantern oath' });
        const figure = row.locator('.list-row__value');
        await expect(figure).toHaveText('35%');
        const [f, words] = [(await figure.boundingBox())!, (await row.locator('.hand-row__words').boundingBox())!];
        expect(f.height).toBeLessThanOrEqual(40);
        expect(f.x + f.width).toBeLessThanOrEqual(words.x + words.width + 1);
        expect(await layoutProblems(page)).toEqual([]);
        const rollOf = (part: Locator) => part.locator('.book-line', { has: page.locator('.book-label', { hasText: /^Roll$/ }) });

        await row.locator('.hand-row__open').click();
        const popup = page.getByRole('dialog', { name: 'Lantern oath' });
        await expect(rollOf(popup).locator('.roll-row')).toHaveText('Roll d100: 35 or lower succeeds.');
        await waitForSettled(page, 'the pop-up');
        await page.screenshot({ path: `test-results/layout-screens/player-ability-roll-popup-${size.name}-${scheme}.png` });
        expect(await layoutProblems(page)).toEqual([]);
        await page.keyboard.press('Escape');
        await expect(popup).toHaveCount(0);

        await page.getByRole('button', { name: 'Character', exact: true }).click();
        await page.getByRole('button', { name: 'Abilities', exact: true }).click();
        const book = page.getByRole('dialog', { name: 'Abilities' });
        for (const [name, line] of [
          ['Water sense', 'Roll d6: 2 or lower succeeds.'],
          [LONG, 'Roll d6: 5 or higher succeeds.'],
        ] as const) {
          await book.getByRole('button', { name, exact: true }).click();
          await expect(book.getByRole('heading', { name })).toBeVisible();
          await expect(rollOf(book).locator('.roll-row')).toHaveText(line);
          await waitForSettled(page, 'the open book');
          expect(await layoutProblems(page)).toEqual([]);
          if (size.name === 'phone') await book.getByRole('button', { name: 'Back to Abilities' }).click();
        }
      });

      test(`5. a row with a figure shows the focus ring (${size.name}, ${scheme})`, async ({ page }) => {
        await page.setViewportSize({ width: size.width, height: size.height });
        await openPlayer(page);
        const sense = list(page).getByRole('button', { name: 'Water sense, 2-in-6, pinned' });
        await sense.focus();
        await page.keyboard.press('Shift+Tab');
        await page.keyboard.press('Tab');
        await expect(sense).toBeFocused();
        const ring = await sense.evaluate((el) => {
          const style = getComputedStyle(el);
          const probe = document.createElement('span');
          probe.style.color = 'var(--outline)';
          document.body.appendChild(probe);
          const outline = getComputedStyle(probe).color;
          probe.remove();
          return { focusVisible: el.matches(':focus-visible'), style: style.outlineStyle, width: style.outlineWidth, colour: style.outlineColor, outline };
        });
        expect(ring.focusVisible).toBe(true);
        expect(ring.style).toBe('solid');
        expect(ring.colour).toBe(ring.outline);
      });
    });
  }
}
