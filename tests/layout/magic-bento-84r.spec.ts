// What stays of 84-R's bento once the Magic tab is one row of tiles (specs/magic-tab.md, MGT6, #2141): two tiles under
// the row, kept as they were built until their own tickets (#2142 Turn the undead, #2145 Next rest for a class with no
// casting kind), the rest pop-up's names, and the caster's own spell lists. The world is layout.html's
// ?magic=1&embers=<kind>&magicTab=1&turning=1&spellSave=1: Wren, a level 3 Lantern Warden. At 1180, 1440 and 375 px,
// light and dark. Purposes, each a plain sentence:
//   1. Turn is 56 px high and 128 px wide, on a phone at least 96 px wide, and stays on the screen.
//   2. A class with no casting kind keeps Next rest, whose Memorise is 56 px high and opens Prepare.
//   3. Nothing spills sideways, and the page's layout and accessibility checks find nothing.
//   4. The contents of Spellcasting name only the lists Wren may use, not the two the world adds that Wren holds no
//      spell from (mgt-45).
//   5. Pray's spell names are bold, a spell not chosen too (84-D1).
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';
import { openTab } from './playerTabs.ts';

const SIZES = [
  { name: '1180', width: 1180, height: 820 },
  { name: '1440', width: 1440, height: 900 },
  { name: '375', width: 375, height: 812 },
] as const;

async function openMagic(page: Page, kind: 'arcane' | 'divine' | 'none', scheme: 'light' | 'dark') {
  if (scheme === 'dark') await page.addInitScript(() => localStorage.setItem('grimoire.theme', 'dark'));
  await page.goto(`/layout.html?as=player&magic=1&embers=${kind}&magicTab=1&turning=1&spellSave=1`);
  await page.getByRole('button', { name: /The Drowned Marches/ }).click();
  await page.evaluate(() => document.fonts.ready);
  await openTab(page, 'Magic');
  await expect(page.getByRole('group', { name: 'Magic today' })).toBeVisible();
}

const box = async (locator: Locator) => (await locator.boundingBox())!;

async function fits(page: Page, width: number) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page)).toEqual([]);
}

for (const size of SIZES) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`${size.name} ${scheme}`, () => {
      test.use({ viewport: { width: size.width, height: size.height } });

      test(`1, 3. Turn keeps its size under the row (${size.name}, ${scheme})`, async ({ page }) => {
        await openMagic(page, 'divine', scheme);
        const turn = await box(page.getByRole('group', { name: 'More magic' }).getByRole('button', { name: 'Turn', exact: true }));
        expect(Math.round(turn.height), 'Turn is 56 px high').toBe(56);
        if (size.width >= 600) expect(Math.round(turn.width), 'Turn is 128 px wide').toBe(128);
        else expect(Math.round(turn.width), 'Turn is at least 96 px wide').toBeGreaterThanOrEqual(96);
        expect(turn.x + turn.width, 'Turn stays on the screen').toBeLessThanOrEqual(size.width);
        await fits(page, size.width);
      });

      test(`2-3. a class with no casting kind keeps Next rest, the way to Prepare (${size.name}, ${scheme})`, async ({ page }) => {
        await openMagic(page, 'none', scheme);
        const button = page.getByRole('group', { name: 'More magic' }).locator('.magic-rest').getByRole('button', { name: 'Memorise' });
        expect(Math.round((await box(button)).height), 'Memorise is 56 px high').toBe(56);
        await fits(page, size.width);
        await button.click();
        await expect(page.getByRole('dialog', { name: 'Prepare' })).toBeVisible();
      });
    });
  }
}

for (const scheme of ['light', 'dark'] as const) {
  test.describe(`The caster's own lists (1180, ${scheme})`, () => {
    test.use({ viewport: { width: 1180, height: 820 } });

    test(`4. Spellcasting names only the lists the character may use (104-G3, ${scheme})`, async ({ page }) => {
      await openMagic(page, 'arcane', scheme);
      await page.getByRole('group', { name: 'Magic today' }).getByRole('button', { name: 'Spellcasting' }).click();
      const sheet = page.getByRole('dialog', { name: 'Spellcasting' });
      await expect(sheet).toBeVisible();
      await expect(sheet.getByRole('list', { name: 'Spell lists' }).getByRole('button')).toHaveText(['Lamp lore', 'Glamours']);
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page)).toEqual([]);
    });
  });
}

// The rest pop-up's type (review of PR 1320, finding 6): every spell's name is bold, chosen or not (84-C1, 84-D1).
test.describe('The rest pop-up’s names (375)', () => {
  test.use({ viewport: { width: 375, height: 812 } });

  test('5. Pray’s names are bold, a spell not chosen too', async ({ page }) => {
    await openMagic(page, 'divine', 'light');
    await page.getByRole('group', { name: 'Magic today' }).getByRole('button', { name: /^Pray/ }).click();
    const sheet = page.getByRole('dialog', { name: 'Pray' });
    await expect(sheet).toBeVisible();
    const weights = await sheet.locator('.list-row__title').evaluateAll((titles) => titles.map((t) => getComputedStyle(t.querySelector('b') ?? t).fontWeight));
    expect(weights.length, 'the sheet lists spells').toBeGreaterThan(0);
    for (const w of weights) expect(Number(w), 'every name is bold').toBeGreaterThanOrEqual(600);
  });
});
