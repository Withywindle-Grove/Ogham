// Turn the undead pinned At hand (loop 9a, RC-9 #987; spec magic-tab-read-and-cast, At hand on the Player tab; frame
// 84-I1, approved 2026-12-10). On the Magic tab it is a row of Divinity (#2142: arcana-divinity.spec.ts, and
// turn-undead-sheet.spec.ts for its pop-up). The world is layout.html's
// ?magic=1&embers=divine&magicTab=1&turning=1: Wren, a level 3 Lantern Warden serving the Lantern Saint, who sends back
// the restless by a d20 table (an automatic result at 1 HD), two uses a day, pinned At hand after Glimmer. With
// turning=long the ability's name is 70 letters. At 1180 and 375 px, light and dark. Purposes, each a plain sentence:
//   1. Pinned, Turn the undead stands on the Player tab (page 99, 99-P2) after the pinned spell, its targets under its
//      name and Turn at the right, a 44 px target.
//   2. A 70-letter ability name stays inside its row, clear of Turn; nothing spills sideways, and the layout and accessibility
//      checks find nothing.
// Each run saves the frame's picture (`layout-screens/84-I1-turn-at-hand-<size>-<scheme>.png`).
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';
import { openTab } from './playerTabs.ts';

const SIZES = [
  { name: '1180', width: 1180, height: 820 },
  { name: '375', width: 375, height: 812 },
] as const;

async function open(page: Page, scheme: 'light' | 'dark', turning: '1' | 'long' = '1') {
  if (scheme === 'dark') await page.addInitScript(() => localStorage.setItem('grimoire.theme', 'dark'));
  await page.goto(`/layout.html?as=player&new=player&magic=1&embers=divine&magicTab=1&turning=${turning}`);
  await page.getByRole('button', { name: /The Drowned Marches/ }).click();
  await page.evaluate(() => document.fonts.ready);
}

async function at44(locator: ReturnType<Page['locator']>, what: string) {
  const box = (await locator.boundingBox())!;
  expect(Math.round(box.height), `${what} is 44 px tall`).toBeGreaterThanOrEqual(44);
  expect(Math.round(box.width), `${what} is 44 px wide`).toBeGreaterThanOrEqual(44);
  return box;
}

for (const size of SIZES) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`${size.name} ${scheme}`, () => {
      test.use({ viewport: { width: size.width, height: size.height } });

      test(`1-2. pinned on the Player tab after the pinned spell, with its targets and Turn (${size.name}, ${scheme})`, async ({ page }) => {
        await open(page, scheme);
        await openTab(page, 'Player');
        const block = page.getByRole('list', { name: 'Pinned abilities' }).locator('.hand-row').first();
        await expect(block).toContainText('Send back the restless');
        await expect(block).toContainText('1 HD: S, 2 HD: 5+, 3 HD: 9+, 4 HD: 13+ on d20');
        const spell = (await page.getByRole('list', { name: 'Pinned spells' }).boundingBox())!;
        const b = (await block.boundingBox())!;
        expect(spell.y + spell.height, 'the pinned spell comes first').toBeLessThanOrEqual(b.y + 0.5);
        const turn = await at44(block.getByRole('button', { name: 'Turn Send back the restless' }), 'Turn');
        expect(turn.x + turn.width, 'Turn stays inside the row').toBeLessThanOrEqual(b.x + b.width + 0.5);
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(size.width);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
        await block.scrollIntoViewIfNeeded();
        await page.screenshot({ path: `test-results/layout-screens/84-I1-turn-at-hand-${size.name}-${scheme}.png`, fullPage: true });
      });

      test(`2. a 70-letter ability name stays inside its row (${size.name}, ${scheme})`, async ({ page }) => {
        await open(page, scheme, 'long');
        await openTab(page, 'Player');
        const block = page.getByRole('list', { name: 'Pinned abilities' }).locator('.hand-row').first();
        await expect(block).toContainText('lantern and bell');
        const b = (await block.boundingBox())!;
        const name = (await block.locator('.hand-row__name').boundingBox())!;
        const turn = (await block.getByRole('button', { name: /^Turn / }).boundingBox())!;
        expect(name.x + name.width, 'the name ends before Turn').toBeLessThanOrEqual(turn.x + 0.5);
        expect(turn.x + turn.width, 'Turn stays inside the row').toBeLessThanOrEqual(b.x + b.width + 0.5);
        expect(name.y + name.height, 'the name ends inside the row').toBeLessThanOrEqual(b.y + b.height + 0.5);
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(size.width);
        expect(await layoutProblems(page)).toEqual([]);
        await page.screenshot({ path: `test-results/layout-screens/turn-at-hand-long-${size.name}-${scheme}.png`, fullPage: true });
      });
    });
  }
}
