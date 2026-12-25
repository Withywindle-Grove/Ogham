// The GM's patron pop-up (loop 9b, MP-6 #994; spec magic-tab-memorise-and-pray, Solution: The patron's standing; page
// 84, frames 84-N2, 84-N2b and 84-N3, approved 2026-12-10). The world is layout.html's
// ?as=gm&magic=1&embers=divine&magicTab=1: the GM opens Wren's Magic tab from Players; Wren serves the Lantern Saint
// of the Drowned Abbey Bells, a 44-letter name, in favour (84-N2b); with &patron=displeased, displeased, −1 to attack,
// level 2 withheld, the GM's why and a long line to atone (84-N2). At 1180 and 375 px, light and dark. Purposes, each
// a plain sentence:
//   1. The GM's pop-up, opened from the standing on the patron's page (#2136), shows "Favoured" with its switch (on and glowing gold in favour, off in disfavour); in disfavour
//      Penalty's three picks, the stepper "−1", the row "Level 2 spells withheld", Why and To atone with the words.
//   2. The switch, the picks, the stepper's − and +, the row and ✕ are 44 px targets; the long name and lines
//      wrap inside the card, nothing spills sideways, and the layout and accessibility checks find nothing.
//   3. The row opens Reduced spellcasting (84-N3) as a card of its own, never the phone's sheet from the foot (it keeps
//      its own form inside the pop-up: `SheetScope.Provider value={false}`), a level a row with its stepper, and Done.
// Each run saves the frame's picture (`layout-screens/84-<frame>-gm-patron-<size>-<scheme>.png`).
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
  { frame: 'N2b', flag: '', favoured: true },
  { frame: 'N2', flag: '&patron=displeased', favoured: false },
] as const;

async function openPopUp(page: Page, scheme: 'light' | 'dark', flag: string) {
  if (scheme === 'dark') await page.addInitScript(() => localStorage.setItem('grimoire.theme', 'dark'));
  await page.goto(`/layout.html?as=gm&magic=1&embers=divine&magicTab=1${flag}`);
  await page.getByRole('button', { name: /The Drowned Marches/ }).click();
  await page.evaluate(() => document.fonts.ready);
  await openTab(page, 'Players');
  await page.getByRole('button', { name: /^Open Wren.*magic$/ }).click();
  await expect(page.getByRole('group', { name: 'Magic today' })).toBeVisible();
  await page.getByRole('group', { name: 'Magic today' }).getByRole('button', { name: /^Serves/ }).click();
  await page.getByRole('dialog', { name: NAME }).getByRole('button', { name: /^(Favoured|Disfavoured)$/ }).click();
  const card = page.getByRole('dialog', { name: /^(Favoured|Disfavoured)$/ });
  await expect(card).toBeVisible();
  await settle(card);
  return card;
}

const settle = (card: Locator) => card.evaluate((el) => Promise.all(el.getAnimations({ subtree: true }).map((a) => a.finished)));

async function expectTarget(button: Locator, what: string) {
  const box = (await button.boundingBox())!;
  expect(Math.round(box.height), `${what} is 44 px tall`).toBeGreaterThanOrEqual(44);
  expect(Math.round(box.width), `${what} is 44 px wide`).toBeGreaterThanOrEqual(44);
}

async function expectInside(page: Page, card: Locator, width: number) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  const spill = await card.evaluate((el) => {
    const edge = el.getBoundingClientRect().right + 1;
    return [...el.querySelectorAll('*')].filter((child) => child.getBoundingClientRect().right > edge).map((child) => child.className || child.tagName);
  });
  expect(spill, 'nothing spills past the card').toEqual([]);
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page, '[role="dialog"]')).toEqual([]);
}

for (const size of SIZES) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`${size.name} ${scheme}`, () => {
      test.use({ viewport: { width: size.width, height: size.height } });

      for (const state of STATES) {
        test(`1-2. 84-${state.frame}: the GM's patron pop-up (${size.name}, ${scheme})`, async ({ page }) => {
          const card = await openPopUp(page, scheme, state.flag);

          // 1. The switch, and in disfavour the penalty and the words.
          const toggle = card.getByRole('switch', { name: 'Favoured' });
          await expect(toggle).toHaveAttribute('aria-checked', String(state.favoured));
          const glow = await toggle.locator('.switch__track').evaluate((el) => getComputedStyle(el).boxShadow);
          if (state.favoured) expect(glow, 'the switch glows').not.toBe('none');
          await expectTarget(toggle, 'the Favoured switch');
          if (!state.favoured) {
            for (const pick of ['−1 to attack','Reduced spellcasting', 'Other']) await expectTarget(card.getByRole('button', { name: pick, exact: true }), pick);
            const stepper = card.getByRole('group', { name: 'Penalty to attack' });
            await expect(stepper).toContainText('−1');
            await expectTarget(stepper.getByRole('button', { name: 'Less Penalty to attack' }), 'the stepper −');
            await expectTarget(stepper.getByRole('button', { name: 'More Penalty to attack' }), 'the stepper +');
            await expectTarget(card.getByRole('button', { name: /^Reduced spellcasting: Level 2 spells withheld/ }), 'the reduced row');
            await expect(card.getByLabel('Why')).toHaveValue('Left the shrine burning.');
            await expect(card.getByLabel('To atone')).toHaveValue(/^Rekindle the shrine lamp/);
          } else {
            await expect(card.getByRole('group', { name: 'Penalty' })).toHaveCount(0);
          }

          // 2. Targets, no spill, the checks.
          await expectTarget(card.getByRole('button', { name: 'Close' }), 'the ✕');
          await expect(card.getByRole('button', { name: 'Done' }), 'the ✕ closes it, with no Done (104-F7)').toHaveCount(0);
          await expectInside(page, card, size.width);
          await page.screenshot({ path: `test-results/layout-screens/84-${state.frame}-gm-patron-${size.name}-${scheme}.png`, fullPage: true });
        });
      }

      test(`3. 84-N3: Reduced spellcasting, a card of its own (${size.name}, ${scheme})`, async ({ page }) => {
        const card = await openPopUp(page, scheme, '&patron=displeased');
        await card.getByRole('button', { name: /^Reduced spellcasting: / }).click();
        const sheet = page.getByRole('dialog', { name: 'Reduced spellcasting' });
        await expect(sheet).toBeVisible();
        await settle(sheet);
        await expect(sheet).not.toHaveClass(/\bdialog--sheet\b/);
        await expect(sheet).toContainText('Wren');
        await expect(sheet.getByRole('group', { name: 'Level 2 spells a day' })).toContainText('0');
        await expect(sheet).toContainText('withheld');
        await expectTarget(sheet.getByRole('button', { name: 'Less Level 1 spells a day' }), 'the stepper −');
        await expectTarget(sheet.getByRole('button', { name: 'Done' }), 'Done');
        await expectInside(page, sheet, size.width);
        await page.screenshot({ path: `test-results/layout-screens/84-N3-reduced-${size.name}-${scheme}.png`, fullPage: true });
        await sheet.getByRole('button', { name: 'Done' }).click();
        await expect(sheet).toHaveCount(0);
        await expect(card).toBeVisible();
      });
    });
  }
}
