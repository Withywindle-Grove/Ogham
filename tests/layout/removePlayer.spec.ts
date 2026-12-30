// The GM removes a player (#2453; the pictures remove-player-1-tablet, -1-phone, -2-no-character, -3-long-tablet and
// -3-long-phone, approved 2026-12-29), in a real browser, on a tablet held sideways (1180 px) and a phone (375 px), in
// light and dark. Test pictures: test-results/layout-screens/remove-player-<state>-<width>-<scheme>.png.
//   Purposes, in plain words:
//   1. The ⋯ of a character's row and of a player with no character yet opens inside the screen, on a phone to the right
//      of ⋯; every row of it is at least 44 px high.
//   2. The question, with one character and an open link, with no character, with no link, with long names, with several
//      characters, and with a refusal: its title is red, its two buttons are equal and 56 px high, side by side on a phone too, with no
//      sign (as drawn: with signs they would not fit there); the toggle is on; nothing is cut, too small, or scrolls sideways, and axe finds no serious problem.
//   3. After it: the toast with Undo, the character's row reads "Yours", and its party still names it; an archived character of a removed player is a
//      whole row of Archived characters.
//      An Undo that is refused, for the character was given on since, says why in a toast.
//   4. A player who is making a character when they are removed sees the emptied screen, as on the tabs.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';
import { openTab } from './playerTabs.ts';

const WREN = 'Wren of the Lantern Wardens';
const ASHWIN = 'Ashwin Thistlewood of the Long Stair, called the Lantern-Bearer';

async function players(page: Page, query = '', campaign = /The Drowned Marches/) {
  await page.goto(`/layout.html?as=gm&magic=1${query}`);
  await page.getByRole('button', { name: campaign }).first().click();
  await openTab(page, 'Players');
  await expect(page.getByRole('heading', { name: 'Players and characters' })).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

async function menu(page: Page, name: string) {
  const more = page.getByRole('button', { name: `More for ${name}`, exact: true });
  await more.evaluate((e) => e.scrollIntoView({ block: 'center' }));
  await more.click();
  return { more, panel: page.locator('.more-menu__panel') };
}

async function ask(page: Page, row: string) {
  await (await menu(page, row)).panel.getByRole('button', { name: 'Remove player' }).click();
  await expect(page.getByRole('dialog', { name: /^Remove .*\?$/ })).toBeVisible();
}

const answer = (page: Page) => page.getByRole('dialog').getByRole('button', { name: 'Remove player' });

/** The GM removes Sam from another device. */
const removes = async (page: Page, campaign: string) => {
  const refused = await page.evaluate((name) => (window as unknown as { __gmRemoves: (campaign: string, person: string) => Promise<string | null> }).__gmRemoves(name, 'Sam'), campaign);
  expect(refused).toBeNull();
};

/** The GM gives a character to a player from another device; answers the refusal, or null. */
const gives = (page: Page, character: string, person: string) =>
  page.evaluate(
    ([name, to]) => (window as unknown as { __gmGives: (campaign: string, character: string, person: string) => Promise<string | null> }).__gmGives('The Drowned Marches', name!, to!),
    [character, person],
  );

const QUESTIONS:{ name: string; link: boolean; open: (page: Page) => Promise<void> }[] = [
  { name: 'question', link: true, open: async (page) => { await players(page); await ask(page, WREN); } },
  { name: 'question-no-character', link: true, open: async (page) => { await players(page); await ask(page, 'Jo'); } },
  { name: 'question-no-link', link: false, open: async (page) => { await players(page, '', /The Weary Causeway/); await ask(page, 'Tamsin'); } },
  { name: 'question-long', link: true, open: async (page) => { await players(page, '&view=long'); await ask(page, ASHWIN); } },
  {
    name: 'question-several',
    link: true,
    open: async (page) => {
      // The player with the long name has two characters more: the plural line.
      await players(page, '&view=long&removes=1');
      for (const name of [WREN, 'Ash']) expect(await gives(page, name, 'Bartholomew Featherstone')).toBeNull();
      await expect(page.locator('li.gm__character-row', { hasText: WREN }).getByText(/^Bartholomew Featherstone/)).toBeVisible();
      await ask(page, ASHWIN);
      await expect(page.getByRole('dialog').getByText(/ stay in the party and become yours\.$/)).toBeVisible();
    },
  },
  {
    name: 'question-refused',
    link: true,
    open: async (page) => {
      // Another of the GM's devices was first.
      await players(page, '&removes=1');
      await ask(page, WREN);
      await removes(page, 'The Drowned Marches');
      await answer(page).click();
      await expect(page.getByRole('dialog').getByRole('alert')).toBeVisible();
    },
  },
];

for (const size of [{ width: 1180, height: 820 }, { width: 375, height: 812 }]) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`the GM removes a player (${size.width} px, ${scheme})`, () => {
      test.use({ viewport: size, colorScheme: scheme, reducedMotion: 'reduce' });
      const shot = (page: Page, state: string, fullPage = false) => page.screenshot({ path: `test-results/layout-screens/remove-player-${state}-${size.width}-${scheme}.png`, fullPage });
      const clean = async (page: Page) => {
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      };

      for (const { state, row, words } of [
        { state: 'menu', row: WREN, words: ['Edit', 'Give to a player', 'Remove character', 'Remove player'] },
        { state: 'menu-no-character', row: 'Jo', words: ['Remove player'] },
      ]) {
        test(state, async ({ page }) => {
          await players(page);
          const { more, panel } = await menu(page, row);
          expect(await panel.getByRole('button').allTextContents()).toEqual(words);
          // "Jo, joined Oct 19" is as quiet as the same line of a row with a character.
          const lines = await page.getByText(/^(Sam|Jo), joined /).evaluateAll((all) => all.map((e) => `${getComputedStyle(e).fontSize} ${getComputedStyle(e).color}`));
          expect(lines.length).toBeGreaterThanOrEqual(2);
          expect(new Set(lines).size).toBe(1);
          const box = (await panel.boundingBox())!;
          const from = (await more.boundingBox())!;
          expect(box.x).toBeGreaterThanOrEqual(8);
          expect(box.x + box.width).toBeLessThanOrEqual(size.width - 8);
          // The tablet's menu ends where ⋯ ends; the phone's starts where ⋯ starts, or as near as the edge allows.
          if (size.width === 1180) expect(Math.abs(box.x + box.width - (from.x + from.width))).toBeLessThan(2);
          else expect(box.x + box.width).toBeGreaterThan(from.x + from.width);
          for (const height of await panel.getByRole('button').evaluateAll((all) => all.map((b) => b.getBoundingClientRect().height))) expect(height).toBeGreaterThanOrEqual(44);
          await clean(page);
          await shot(page, state);
        });
      }

      for (const { name, link, open } of QUESTIONS) {
        test(name, async ({ page }) => {
          await open(page);
          const popUp = page.getByRole('dialog');
          const look = await popUp.evaluate((el) => {
            const label = document.createElement('i');
            label.style.color = 'var(--book-label)';
            el.append(label);
            const red = getComputedStyle(label).color;
            label.remove();
            const buttons = [...el.querySelectorAll('.dialog__actions button')];
            const boxes = buttons.map((b) => b.getBoundingClientRect());
            return {
              titleRed: getComputedStyle(el.querySelector('h2')!).color === red,
              words: buttons.map((b) => b.textContent),
              signs: buttons.map((b) => b.querySelectorAll('svg').length),
              heights: boxes.map((b) => Math.round(b.height)),
              equal: Math.abs(boxes[0]!.width - boxes[1]!.width) < 1,
              sideBySide: Math.abs(boxes[0]!.top - boxes[1]!.top) < 1,
            };
          });
          expect(look).toEqual({ titleRed: true, words: ['Cancel', 'Remove player'], signs: [0, 0], heights: [56, 56], equal: true, sideBySide: true });
          await expect(popUp.getByRole('switch')).toHaveCount(link ? 1 : 0);
          if (link) await expect(popUp.getByRole('switch')).toHaveAttribute('aria-checked', 'true');
          await clean(page);
          await shot(page, name);
        });
      }

      test('after', async ({ page }) => {
        await players(page);
        await ask(page, WREN);
        await answer(page).click();
        await expect(page.getByText('Sam was removed.')).toBeVisible();
        const row = page.locator('li.gm__character-row').filter({ has: page.getByRole('button', { name: `More for ${WREN}` }) });
        await expect(row.getByText('Yours')).toBeVisible();
        // The character is still in its party.
        await expect(page.locator('.companies .gm__row', { hasText: 'The Sluice Gate Company' }).first()).toContainText(WREN);
        await clean(page);
        await shot(page, 'after');
        // Parties, with the character that is the GM's now, once the toast has gone.
        await expect(page.getByText('Sam was removed.')).toBeHidden({ timeout: 20_000 });
        await page.locator('.companies').evaluate((e) => e.scrollIntoView({ block: 'center' }));
        await expect(page.getByLabel(`Party for ${WREN}`)).toBeInViewport();
        await shot(page, 'party');
      });

      test('undo-refused', async ({ page }) => {
        await players(page, '&removes=1');
        await ask(page, WREN);
        await answer(page).click();
        await expect(page.getByText('Sam was removed.')).toBeVisible();
        // Another of the GM's devices gave the character on, so the removal cannot be undone.
        expect(await gives(page, WREN, 'Jo')).toBeNull();
        await page.getByRole('button', { name: 'Undo' }).click();
        const toast = page.locator('.toast-host');
        await expect(toast).not.toContainText('Sam was removed.');
        await expect(toast).toContainText(/changed/);
        await expect(page.locator('li.gm__character-row', { hasText: WREN }).getByText(/^Jo, joined /)).toBeVisible();
        await clean(page);
        await shot(page, 'undo-refused');
      });

      test('archived', async ({ page }) => {
        await players(page);
        await (await menu(page, WREN)).panel.getByRole('button', { name: 'Remove character' }).click();
        await page.getByRole('group', { name: /^Remove Wren/ }).getByRole('button', { name: 'Remove' }).click();
        const archived = page.locator('section, div').filter({ has: page.getByRole('heading', { name: 'Archived characters' }) }).last();
        await expect(archived).toBeVisible();
        // Sam's one row left: the character that was sent back.
        await ask(page, 'Moss of the Reed Ferry');
        await answer(page).click();
        await expect(page.getByText('Sam was removed.')).toBeVisible();
        await expect(page.getByText(/^Yours, level/)).toBeVisible();
        await clean(page);
        await page.getByRole('heading', { name: 'Archived characters' }).evaluate((e) => e.scrollIntoView({ block: 'center' }));
        await shot(page, 'archived');
      });

      test('gone-in-creation', async ({ page }) => {
        await page.goto('/layout.html?as=player&removes=1');
        await page.getByRole('button', { name: /The Long Night Ferry/ }).first().click();
        await page.getByRole('button', { name: 'Create your character' }).click();
        await expect(page.getByRole('button', { name: 'Create your character' })).toHaveCount(0);
        await removes(page, 'The Long Night Ferry');
        await expect(page.getByText('You can no longer see this.')).toBeVisible();
        await expect(page.getByRole('button', { name: 'See your campaigns' })).toBeVisible();
        await clean(page);
        await shot(page, 'gone-in-creation');
      });
    });
  }
}
