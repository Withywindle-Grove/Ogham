// The patron's icon on the tile, and the player's standing pop-up opened from the patron's page (specs/magic-tab.md,
// MGT12, #2136; page 104, frames 104-F3 and F4, which replace 84-N1 and 84-N1b). The world is layout.html's
// ?magic=1&embers=divine&magicTab=1 (84-N1b: Wren serves the Lantern Saint of the Drowned Abbey Bells, a 44-letter
// name, in favour) and &patron=displeased (84-N1: displeased, −1 to rolls, level 2 withheld, the GM's why and a long
// line to atone). At 1180 and 375 px, light and dark. Purposes, each a plain sentence:
//   1. The Patron tile shows its word and the standing's icon, read "Patron, favoured" or "Patron, in disfavour", gold or
//      red (MGT12 #2134, MGT6 #2141; page 104, 104-A2 and 104-A4).
//   2. The standing on the patron's page opens its pop-up: displeased, Why, Penalty and To atone; in favour, in a setting
//      with no rule on disfavour, one line that says so.
//   3. The standing and the pop-up's ✕ are 44 px targets; the long name and lines wrap inside the card, nothing spills
//      sideways, and the layout and accessibility checks find nothing.
// Each run saves the frame's picture (`layout-screens/84-<frame>-patron-<size>-<scheme>.png`).
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';
import { openTab } from './playerTabs.ts';

const NAME = 'The Lantern Saint of the Drowned Abbey Bells';

const SIZES = [
  { name: '1180', width: 1180, height: 820 },
  { name: '375', width: 375, height: 812 },
] as const;

const STATES = [
  { frame: 'N1b', flag: '', icon: 'Patron, favoured', word: 'Favoured', colour: '--light-glow' },
  { frame: 'N1', flag: '&patron=displeased', icon: 'Patron, in disfavour', word: 'Disfavoured', colour: '--disfavour' },
] as const;

async function openMagic(page: Page, scheme: 'light' | 'dark', flag: string) {
  if (scheme === 'dark') await page.addInitScript(() => localStorage.setItem('grimoire.theme', 'dark'));
  await page.goto(`/layout.html?as=player&magic=1&embers=divine&magicTab=1${flag}`);
  await page.getByRole('button', { name: /The Drowned Marches/ }).click();
  await page.evaluate(() => document.fonts.ready);
  await openTab(page, 'Magic');
  await expect(page.getByRole('group', { name: 'Magic today' })).toBeVisible();
}

async function expectTarget(button: Locator, what: string) {
  const box = (await button.boundingBox())!;
  expect(Math.round(box.height), `${what} is 44 px tall`).toBeGreaterThanOrEqual(44);
  expect(Math.round(box.width), `${what} is 44 px wide`).toBeGreaterThanOrEqual(44);
}

for (const size of SIZES) {
  for (const scheme of ['light', 'dark'] as const) {
    for (const state of STATES) {
      test.describe(`${size.name} ${scheme}`, () => {
        test.use({ viewport: { width: size.width, height: size.height } });

        test(`1-3. 84-${state.frame}: the Patron tile's icon and the standing's pop-up (${size.name}, ${scheme})`, async ({ page }) => {
          await openMagic(page, scheme, state.flag);

          // 1. The tile: its word, the standing in its spoken name, and its icon in the standing's colour.
          const tile = page.getByRole('group', { name: 'Magic today' }).getByRole('button', { name: state.icon, exact: true });
          await expect(tile).toHaveText('Patron');
          const tileIcon = tile.locator('.raised-tile__icon');
          await expect(tileIcon).toBeVisible();
          const [drawn, wanted] = await tileIcon.evaluate((el, token) => {
            const probe = document.createElement('span');
            probe.style.color = `var(${token})`;
            el.append(probe);
            const colours = [getComputedStyle(el).color, getComputedStyle(probe).color];
            probe.remove();
            return colours;
          }, state.colour);
          expect(drawn, `the icon's colour is ${state.colour}`).toBe(wanted);
          await expectTarget(tile, 'the Patron tile');

          // 2. The pop-up, named for the standing, from the patron's page.
          await tile.click();
          const standing = page.getByRole('dialog', { name: NAME }).getByRole('button', { name: state.word, exact: true });
          await expectTarget(standing, 'the standing');
          await standing.click();
          const card = page.getByRole('dialog', { name: state.word, exact: true });
          await expect(card).toBeVisible();
          await card.evaluate((el) => Promise.all(el.getAnimations({ subtree: true }).map((a) => a.finished)));
          if (state.frame === 'N1') {
            await expect(card.getByRole('heading')).toHaveText(['Disfavoured', 'Why', 'Penalty', 'To atone']);
            await expect(card).toContainText('−1 to attack. Level 2 spells are withheld.');
          } else {
            await expect(card.getByRole('heading')).toHaveText(['Favoured']);
            await expect(card).toContainText('Your setting has no rule on this patron’s disfavour to read here.');
          }

          // 3. Targets, no spill, the checks.
          await expectTarget(card.getByRole('button', { name: 'Close' }), 'the ✕');
          expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(size.width);
          const spill = await card.evaluate((el) => {
            const edge = el.getBoundingClientRect().right + 1;
            return [...el.querySelectorAll('*')].filter((child) => child.getBoundingClientRect().right > edge).map((child) => child.className || child.tagName);
          });
          expect(spill, 'nothing spills past the card').toEqual([]);
          expect(await layoutProblems(page)).toEqual([]);
          expect(await accessibilityProblems(page, '[role="dialog"]')).toEqual([]);
          await page.screenshot({ path: `test-results/layout-screens/84-${state.frame}-patron-${size.name}-${scheme}.png`, fullPage: true });
        });
      });
    }
  }
}
