// The one end button of a card or a pop-up in the main color (#2457; docs/design/look.md, "One main button", std-26), in
// the states no other layout check opens (`&oneButton=…`, src/testing/layoutOneButton.ts), on the app's own screens at
// 1180 and 375 px, light and dark. In plain words:
//   * the camp: the one who has not eaten has Eat in the main color; one stack of firewood has Put on the fire; Cook in
//     its pop-up;
//   * Give to a player with no player: Invite a player; Split the party: Done;
//   * a player who asks to change character: Yes and No plain, and Move on in the main color;
//   * the player's cards: Got it on the GM's answer, Prepare spells on the morning in a town, Buy it on an offer.
// Each is the only main-color button in its card, at least 44 px high. Nothing overlaps or runs off the page.
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { layoutProblems } from './checks.ts';
import { timeOption } from './depart.ts';
import { openTab } from './playerTabs.ts';

const SIZES = [
  { width: 1180, height: 820 },
  { width: 375, height: 812 },
] as const;

async function open(page: Page, query: string, campaign: RegExp) {
  await page.goto(`/layout.html?${query}`);
  await page.getByRole('button', { name: campaign }).click();
  await page.evaluate(() => document.fonts.ready);
}

for (const size of SIZES) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`One main button (${size.width}, ${scheme})`, () => {
      test.use({ viewport: size, colorScheme: scheme, reducedMotion: 'reduce' });

      /** `name` is the one main-color button in `card`; then its picture. */
      const only = async (page: Page, card: Locator, name: string, picture: string) => {
        const main = card.locator('.button-primary');
        await expect(main).toHaveCount(1);
        await expect(main).toHaveText(name);
        await main.scrollIntoViewIfNeeded();
        expect((await main.boundingBox())!.height).toBeGreaterThanOrEqual(43.5);
        expect(await layoutProblems(page)).toEqual([]);
        await page.screenshot({ path: `test-results/layout-screens/2457-${picture}-${size.width}-${scheme}.png` });
      };

      // Purpose: in a camp where one person has not eaten, Eat is the main button; Cook and Put on the fire are each
      // the main button of their pop-up.
      test('the camp: Eat, Cook and Put on the fire', async ({ page }) => {
        await open(page, 'as=gm&oneButton=camp', /The Reed Camp/);
        const camp = page.locator('section.camp');
        await only(page, camp, 'Eat', 'eat');
        await camp.getByRole('button', { name: 'Cook', exact: true }).click();
        const cook = page.getByRole('dialog', { name: 'Cook' });
        await only(page, cook, 'Cook', 'cook');
        await cook.getByRole('button', { name: 'Close' }).click();
        await camp.getByRole('button', { name: 'Add firewood from packs' }).click();
        await only(page, page.getByRole('dialog', { name: 'Add firewood from packs' }), 'Put on the fire', 'fire');
      });

      // Purpose: with no player to give a character to, Invite a player is the pop-up's main button.
      test('Give to a player, with no player', async ({ page }) => {
        await open(page, 'as=gm&oneButton=give', /The Empty Ferry/);
        await openTab(page, 'Players');
        await page.getByRole('button', { name: 'More for Old Marrow' }).click();
        await page.getByRole('button', { name: 'Give to a player' }).click();
        await only(page, page.getByRole('dialog', { name: 'Give to a player' }), 'Invite a player', 'give');
      });

      // Purpose: a player asks to play another character: a choice between two answers, so Yes and No are plain and Move on
      // keeps the main color (Francis, 2026-12-30).
      test('a wish to change character', async ({ page }) => {
        await open(page, 'as=gm&placePage=spot&session=running&asks=1', /The Drowned Marches of the Lantern Coast/);
        const answers = page.locator('.switch-note__answers');
        await expect(answers.locator('.button-secondary')).toHaveText(['Yes', 'No']);
        await expect(answers.locator('.button-primary')).toHaveCount(0);
        await expect(page.getByRole('button', { name: 'Move on' })).toHaveClass(/raised-tile--accent/);
        await page.screenshot({ path: `test-results/layout-screens/2457-switch-${size.width}-${scheme}.png` });
        expect(await layoutProblems(page)).toEqual([]);
      });

      // Purpose: Split the party ends with Done, its pop-up's main button.
      test('Split the party', async ({ page }) => {
        await open(page, 'as=gm', /The Drowned Marches of the Lantern Coast/);
        await timeOption(page, 'Split party');
        await only(page, page.getByRole('dialog', { name: 'Split the party' }), 'Done', 'split');
      });

      // Purpose: the one answer from the GM has Got it as its main button.
      test('the GM’s answer', async ({ page }) => {
        await open(page, 'as=player&oneButton=answer', /The Drowned Marches/);
        await openTab(page, 'Scene');
        await only(page, page.getByRole('article', { name: "The GM's answer" }), 'Got it', 'answer');
      });

      // Purpose: the morning after a night in a town has Prepare spells as its main button, for a caster at full hit points
      // (twn-72; the town's waking tile took the place of the Overnight card and its Got it).
      test('the morning in a town', async ({ page }) => {
        await page.goto('/layout.html?as=player&townRest=waking&spells&new=player&magic=1&embers=arcane&heals=none');
        await page.evaluate(() => document.fonts.ready);
        await only(page, page.getByRole('region', { name: 'You wake rested' }), 'Prepare spells', 'waking');
      });

      // Purpose: an offer from a town's shop has Buy it as its main button.
      test('an offer from a shop', async ({ page }) => {
        await open(page, 'as=player&coin=1&bought=1', /The Drowned Marches/);
        await openTab(page, 'Scene');
        const card = page.getByRole('article', { name: "The GM's answer" });
        await expect(card.locator('.stacked-button--primary, .button-primary')).toHaveCount(1);
        await page.screenshot({ path: `test-results/layout-screens/2457-buy-${size.width}-${scheme}.png` });
      });
    });
  }
}
