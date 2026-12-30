// The roll on an ability's row and in its pop-up (ticket #253; page 53, frames 53-1 and 53-2, approved 2026-11-29 with
// findings 1, 4 and 6; plf-8, plf-9, pfb-2, pfb-3), on the shared P1-like character with abilities that carry a roll
// (`layout.html?as=player&p1=rolls`), on a tablet and at 375 px, light and dark. Invented names only.
// Purposes, each a plain sentence (1, 2, 4 and 5 were of the old page's pinned list, gone with #1850):
//   3. The full sheet's Abilities and Traits rows show the figure where "at level N" sits; Ward of light, not gained
//      yet, reads "at level 5"; Lantern oath reads "35%" alone.
//   6. Nothing spills sideways, and the page's own layout checks find nothing.
//   7. On the Player tab (page 99, 99-P1, P10, approved 2026-12-22) a pinned ability with uses shows its figure in its
//      row at the left; its pop-up carries the Roll line, and so does the open book of Abilities, but for a target, whose
//      whole roll stands there as its check (#2532).
//   8. A roll that holds in one situation says it after the number, in the row and in the book; a pinned ability to read
//      keeps its name alone on its tile at the right (#2555; Francis, 30 Dec 2026).
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { allOf, layoutProblems, waitForSettled } from './checks.ts';
import { openFullSheetFromMenu } from './fullSheetMenu.ts';

const SIZES = [
  { name: 'tablet', width: 1180, height: 820 },
  { name: 'phone', width: 375, height: 812 },
] as const;

const LONG = 'Sense of the deep and drowned stonework of the elder weir';

/** The Player tab, its pinned ability shown. */
async function openPlayer(page: Page) {
  await page.goto('/layout.html?as=player&p1=rolls');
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

      test(`3, 6. the full sheet's rows (${size.name}, ${scheme})`, async ({ page }) => {
        // The full sheet's own page is reached from the menu on a phone and a portrait tablet (fullSheetMenu.ts).
        await page.setViewportSize(size.name === 'tablet' ? { width: 768, height: 1024 } : { width: size.width, height: size.height });
        await openPlayer(page);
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

      test(`7. the Player tab: the figure in the row, the Roll line in its pop-up and in the book (${size.name}, ${scheme})`, async ({ page }) => {
        await page.setViewportSize({ width: size.width, height: size.height });
        await openPlayer(page);
        const row = page.locator('.player-page .hand-row').filter({ hasText: 'Lantern oath' });
        const figure = row.locator('.list-row__value');
        await expect(figure).toHaveText('35%');
        const [f, words] = [(await figure.boundingBox())!, (await row.locator('.hand-row__words').boundingBox())!];
        expect(f.height).toBeLessThanOrEqual(40);
        expect(f.x + f.width).toBeLessThanOrEqual(words.x + words.width + 1);
        expect(await layoutProblems(page)).toEqual([]);
        await expect(row.locator('.hand-row__line')).toHaveText('35% when underground, Back each day');

        // 8. A pinned ability to read keeps its name alone.
        await expect(page.locator('.pinned-tile').filter({ hasText: LONG })).toHaveText(LONG);
        // On a phone the row stands below the first screen, so its picture is of the row itself.
        const rowPicture = { path: `test-results/layout-screens/player-ability-roll-row-${size.name}-${scheme}.png` };
        if (size.name === 'phone') await row.screenshot(rowPicture);
        else await page.screenshot(rowPicture);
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
        for (const [picture, name, check, line] of [
          ['low', 'Water sense', '2-in-6', 'Roll d6: 2 or lower succeeds.'],
          // A chance in one situation, with its Roll line (#2555).
          ['situation', 'Lantern oath', '35% or lower when underground', 'Roll d100: 35 or lower succeeds.'],
          // A target's check is its whole roll, so no line says it again (#2532).
          ['target', LONG, '5+ on 1d6 when in tall reeds or thick undergrowth', null],
        ] as const) {
          await book.getByRole('button', { name, exact: true }).click();
          await expect(book.getByRole('heading', { name })).toBeVisible();
          await expect(book.locator('.book-page__chance')).toHaveText(check);
          if (line) await expect(rollOf(book).locator('.roll-row')).toHaveText(line);
          else await expect(rollOf(book)).toHaveCount(0);
          await waitForSettled(page, 'the open book');
          await page.screenshot({ path: `test-results/layout-screens/player-ability-roll-book-${picture}-${size.name}-${scheme}.png` });
          expect(await layoutProblems(page)).toEqual([]);
          if (size.name === 'phone') await book.getByRole('button', { name: 'Back to Abilities' }).click();
        }
      });
    });
  }
}
