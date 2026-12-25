// The patron's icon and the player's patron pop-up (loop 9b, MP-5 #993; spec magic-tab-memorise-and-pray, Solution: The
// patron's standing; page 84, frames 84-N1 and 84-N1b, approved 2026-12-10). The world is layout.html's
// ?magic=1&embers=divine&magicTab=1 (84-N1b: Wren serves the Lantern Saint of the Drowned Abbey Bells, a 44-letter
// name, in favour) and &patron=displeased (84-N1: displeased, −1 to rolls, level 2 withheld, the GM's why and a long
// line to atone). At 1180 and 375 px, light and dark. Purposes, each a plain sentence:
//   1. The Serves tile shows the patron's name with its icon, read "Patron, favoured" or "Patron, in disfavour", gold or
//      red (MGT12 #2134; page 104, 104-A2 and 104-A4).
//   2. The tile opens the pop-up named for the patron, the icon beside the name in its heading; in favour only the
//      facts and the links, displeased the penalty, Why and To atone too.
//   3. The ✕ and the two links are 44 px targets; the long name and lines wrap inside the card, nothing spills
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
  { frame: 'N1b', flag: '', icon: 'Patron, favoured', colour: '--light-glow' },
  { frame: 'N1', flag: '&patron=displeased', icon: 'Patron, in disfavour', colour: '--disfavour' },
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

        test(`1-3. 84-${state.frame}: the Serves tile's icon and the patron's pop-up (${size.name}, ${scheme})`, async ({ page }) => {
          await openMagic(page, scheme, state.flag);

          // 1. The tile: the name and its icon, in the standing's colour.
          const tile = page.getByRole('group', { name: 'Magic today' }).getByRole('button', { name: /^Serves/ });
          await expect(tile).toContainText(NAME);
          const tileIcon = tile.getByRole('img', { name: state.icon });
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
          await expectTarget(tile, 'the Serves tile');

          // 2. The pop-up, named for the patron, the icon in its heading.
          await tile.click();
          const card = page.getByRole('dialog', { name: NAME });
          await expect(card).toBeVisible();
          await card.evaluate((el) => Promise.all(el.getAnimations({ subtree: true }).map((a) => a.finished)));
          await expect(card.getByRole('heading', { name: new RegExp(NAME) }).getByRole('img', { name: state.icon })).toBeVisible();
          await expect(card).toContainText('Served by');
          if (state.frame === 'N1') {
            await expect(card).toContainText('Penalty −1 to rolls, level 2 spells withheld');
            await expect(card.getByRole('heading', { name: 'Why' })).toBeVisible();
            await expect(card.getByRole('heading', { name: 'To atone' })).toBeVisible();
            await expect(card).toContainText('Set by your GM.');
          } else {
            await expect(card).toContainText('Standing favoured');
            await expect(card.getByRole('heading', { name: 'Why' })).toHaveCount(0);
          }

          // 3. Targets, no spill, the checks.
          await expectTarget(card.getByRole('button', { name: 'Close' }), 'the ✕');
          await expectTarget(card.getByRole('button', { name: 'Full entry ›' }), 'Full entry');
          // The rules link by its place, the foot's last link (a button named "Rules…" reads to the lint as a tab).
          const rulesLink = card.locator('.patron-sheet__link').last();
          await expect(rulesLink).toHaveText('Rules: Deity disfavour ›');
          await expectTarget(rulesLink, 'Rules: Deity disfavour');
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
