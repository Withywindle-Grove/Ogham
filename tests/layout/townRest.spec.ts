// The screens of a rest in a town (#2273, #2274; docs/specs/town.md, TWN11; mockups M124 to M129, approved 2026-12-27, M145
// and M146, approved 2026-12-28; the phone's by Claude), in a real browser on their own test page
// (src/testing/townRestScenes.tsx), at 1180 and 375 px, light and dark. What it checks, in plain words:
//   * Rest here: the two choices share the ✕'s line, with the end of each; the book's words of a full day; one button;
//   * the resting tile is one line of words; the waking tile has its rows, the roll, Heal and Prepare spells;
//   * Heal and − + keep their place and size with the roll; Prepare spells opens Memorise or Pray over the page;
//   * the GM's rows, the pop-up that changes an end, and its refusal beside Save;
//   * no room, resting already, the wait, the failed read; long words, 0, 99 and 999;
//   * nothing scrolls sideways, every tap is 44 px, no text is under 14 px, and axe finds no serious problem.
// Each test saves its picture.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

const open = (page: Page, query: string) => page.goto(`/layout.html?as=${query.startsWith('gm') ? 'gm' : 'player'}&townRest=${query}`);
const CASTER = 'waking&spells&new=player&magic=1&embers=';

async function clean(page: Page) {
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page)).toEqual([]);
}

for (const width of [1180, 375] as const) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`a rest in a town (${width} px, ${scheme})`, () => {
      test.use({ viewport: { width, height: width === 1180 ? 820 : 812 }, colorScheme: scheme });
      const shot = (page: Page, name: string) => page.screenshot({ path: `test-results/layout-screens/town-rest-${name}-${width}-${scheme}.png` });
      const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name });

      // Purpose (M124, M125): Sleep first, then a full day with the book's words; the cards are as high as each other and
      // stand on the ✕'s line; Rest here closes the pop-up, says until when, and the tile is there.
      test('Rest here, and the tile after it', async ({ page }) => {
        await open(page, 'here');
        const sheet = page.getByRole('dialog', { name: 'Rest here' });
        await expect(sheet.getByRole('radio')).toHaveCount(2);
        await shot(page, 'sleep');
        await clean(page);
        await sheet.getByText('A full day', { exact: true }).click();
        await expect(sheet.getByText(/^Lie still/)).toBeVisible();
        const [one, two, close] = [...(await sheet.locator('label').evaluateAll((all) => all.map((l) => l.getBoundingClientRect().toJSON() as DOMRect))), (await button(page, 'Close').boundingBox())!];
        expect(one!.height).toBe(two!.height);
        expect(close!.y).toBeGreaterThanOrEqual(one!.y);
        expect(close!.y + close!.height).toBeLessThanOrEqual(one!.y + one!.height);
        await shot(page, 'day');
        await clean(page);
        await button(page, 'Rest here').click();
        await expect(sheet).toHaveCount(0);
        await expect(page.getByRole('group', { name: 'You rest until dawn, day 16' })).toBeVisible();
        await expect(button(page, 'Undo')).toBeVisible();
        await shot(page, 'here-done');
      });

      // Purpose: Sleep alone, no room, a rest under way, and long words of the book each keep the pop-up whole.
      test('Rest here in its other states', async ({ page }) => {
        for (const [state, words] of [['sleep', 'Sleep'], ['none', 'You have no room in this town.'], ['on', 'You rest until dawn, day 16.'], ['long', 'A full day']] as const) {
          await open(page, `here&rest=${state}`);
          const sheet = page.getByRole('dialog', { name: 'Rest here' });
          await expect(sheet.getByText(words, { exact: true })).toBeVisible();
          if (state === 'long') await sheet.getByText('A full day', { exact: true }).click();
          await shot(page, `here-${state}`);
          await clean(page);
        }
      });

      // Purpose: grey bars while it is read; a read that fails says so, and Try again reads it.
      test('Rest here waits, and fails', async ({ page }) => {
        await open(page, 'here&read=wait');
        await expect(page.getByRole('status', { name: 'Reading the ways to rest' })).toBeVisible();
        await shot(page, 'wait');
        await open(page, 'here&read=fail');
        await expect(page.getByText(/Couldn’t read the ways to rest\./)).toBeVisible();
        await shot(page, 'fail');
        await clean(page);
        await page.evaluate(() => Object.assign(window, { __restReads: true }));
        await button(page, 'Try again').click();
        await expect(page.getByRole('radio')).toHaveCount(2);
      });

      // Purpose (M126): one line of words, and nothing to tap in the tile.
      test('the resting tile', async ({ page }) => {
        await open(page, 'resting');
        const tile = page.getByRole('group', { name: 'You rest until dawn, day 16' });
        await expect(tile).toBeVisible();
        await expect(tile.getByRole('button')).toHaveCount(0);
        await shot(page, 'resting');
        await clean(page);
        await open(page, 'resting&end=hour');
        await expect(page.getByRole('group', { name: 'You rest until 10:00, day 16' })).toBeVisible();
      });

      // Purpose (M146): the rows, the roll and one Heal, which stays where it is as the roll changes; then Prepare spells
      // alone, which takes the main color.
      test('waking, with a roll and spells', async ({ page }) => {
        await open(page, `${CASTER}arcane`);
        const tile = page.getByRole('region', { name: 'You wake rested' });
        await expect(button(page, 'Heal')).toBeVisible();
        const before = (await button(page, /^Heal/).boundingBox())!;
        await shot(page, 'waking-empty');
        const roll = page.getByRole('textbox', { name: 'The roll of 1d3, The day of rest' });
        expect((await roll.boundingBox())!.height).toBeGreaterThanOrEqual(44);
        await roll.fill('2');
        await expect(button(page, 'Heal 3 HP')).toBeVisible();
        // The hit points stay on one line beside it.
        expect((await page.getByText('18 of 24 HP').boundingBox())!.height).toBeLessThan(32);
        await roll.blur();
        const after = (await button(page, /^Heal/).boundingBox())!;
        expect(after.y).toBe(before.y);
        expect(Math.abs(after.x + after.width - before.x - before.width)).toBeLessThan(1);
        await page.mouse.move(0, 0);
        await shot(page, 'waking');
        await clean(page);
        await button(page, /^Heal/).click();
        await expect(page.getByText('Healed 3 HP')).toBeVisible();
        await expect(button(page, /^Heal/)).toHaveCount(0);
        await expect(tile.getByRole('button', { name: 'Prepare spells' })).toHaveClass(/button-primary/);
        await shot(page, 'waking-healed');
      });

      // Purpose: Heal with no roll says what to roll; a refused Heal says why.
      test('waking, no roll and a refusal', async ({ page }) => {
        await open(page, 'waking&refuse');
        await button(page, 'Heal').click();
        await expect(page.getByText('Type the roll first.')).toBeVisible();
        await shot(page, 'waking-asks');
        await clean(page);
        await page.keyboard.press('Escape');
        await page.getByRole('textbox', { name: /^The roll of/ }).fill('2');
        await button(page, /^Heal/).click();
        await expect(page.getByText('That time is past. Nothing changed.')).toBeVisible();
        await shot(page, 'waking-refused');
      });

      // Purpose: a refused Rest here and a refused tap on a circle each say why, and the pop-up stays.
      test('a refused rest, and a refused end', async ({ page }) => {
        await open(page, 'here&refuse');
        await button(page, 'Rest here').click();
        await expect(page.getByText('That time is past. Nothing changed.')).toBeVisible();
        await expect(page.getByRole('dialog', { name: 'Rest here' })).toBeVisible();
        await shot(page, 'here-refused');
        await open(page, 'gm&refuse');
        await button(page, 'End the rest of Briar').click();
        await expect(page.getByText('That time is past. Nothing changed.')).toBeVisible();
        await expect(button(page, 'End the rest of Briar')).toBeVisible();
        await shot(page, 'gm-end-refused');
      });

      // Purpose (M146, at full hit points): the tile has its name and Prepare spells, and no roll.
      test('waking at full hit points', async ({ page }) => {
        await open(page, `${CASTER}arcane&heals=none`);
        await expect(button(page, 'Prepare spells')).toBeVisible();
        await expect(button(page, /^Heal|roll/)).toHaveCount(0);
        await shot(page, 'waking-full');
        await clean(page);
      });

      // Purpose: one night; nights and days with 99 and 999; words in place of dice: every row keeps its number or its box, with a long roll typed.
      test('waking with other rows', async ({ page }) => {
        for (const [heals, dice] of [['night', 0], ['many', 2], ['words', 1]] as const) {
          await open(page, `waking&heals=${heals}`);
          await expect(button(page, /^Heal/)).toBeVisible();
          const rolls = page.getByRole('textbox', { name: /^The roll of/ });
          await expect(rolls).toHaveCount(dice);
          for (let at = 0; at < dice; at++) await rolls.nth(at).fill('99');
          await shot(page, `waking-${heals}`);
          await clean(page);
        }
      });

      // Purpose (twn-51): Prepare spells opens Memorise for an arcane caster and Pray for a divine one; its ✕ prepares.
      for (const [kind, name] of [['arcane', 'Memorise'], ['divine&pray=1&levels=pray', 'Pray']] as const)
        test(`Prepare spells opens ${name}`, async ({ page }) => {
          await open(page, `${CASTER}${kind}&heals=none`);
          await button(page, 'Prepare spells').click();
          const sheet = page.getByRole('dialog', { name });
          await expect(sheet.getByRole('group', { name: 'Spell levels' })).toBeVisible();
          await shot(page, name.toLowerCase());
          await clean(page);
          await sheet.getByRole('button', { name: 'Close' }).first().click();
          await expect(page.getByText('Spells prepared')).toBeVisible();
          await shot(page, `${name.toLowerCase()}-done`);
        });

      // Purpose (M145): a circle, "Until" and the end in one line for each; the pop-up of an end; a refusal stands over Save.
      test('the GM’s rows and an end', async ({ page }) => {
        await open(page, 'gm');
        await expect(page.getByText('Resting for a full day')).toBeVisible();
        const [circle, end] = [(await button(page, 'End the rest of Briar').boundingBox())!, (await button(page, /^Briar rests until/).boundingBox())!];
        expect(Math.abs(circle.y + circle.height / 2 - end.y - end.height / 2)).toBeLessThan(1);
        await shot(page, 'gm');
        await clean(page);
        await button(page, /^Wren.* rests until/).click();
        const sheet = page.getByRole('dialog', { name: /rests until$/ });
        await expect(sheet.getByText('06:00')).toBeVisible();
        await shot(page, 'gm-end');
        await clean(page);
        await button(page, 'More hour').click();
        await button(page, 'Save').click();
        await expect(sheet).toHaveCount(0);
        await expect(button(page, 'Undo')).toBeVisible();
        await shot(page, 'gm-saved');
        await button(page, 'End the rest of Briar').click();
        await expect(button(page, 'End the rest of Briar')).toHaveCount(0);
        await shot(page, 'gm-ended');
        await open(page, 'gm&refuse');
        await button(page, /^Briar rests until/).click();
        await button(page, 'More hour').click();
        await button(page, 'Save').click();
        const [why, save] = [(await page.getByRole('alert').boundingBox())!, (await button(page, 'Save').boundingBox())!];
        expect(why.y + why.height).toBeLessThanOrEqual(save.y);
        await shot(page, 'gm-refused');
        await clean(page);
        await open(page, 'gm&rests=sleep');
        await expect(page.getByText('Until dawn, day 15')).toBeVisible();
        await shot(page, 'gm-sleep');
        await clean(page);
      });
    });
  }
}
