// Turn the undead (loop 9a, RC-9 #987; spec magic-tab-read-and-cast, The bento's Turn the undead tile, At hand on the
// Player tab; frames 84-B1 and 84-I1, approved 2026-12-10). The world is layout.html's
// ?magic=1&embers=divine&magicTab=1&turning=1: Wren, a level 3 Lantern Warden serving the Lantern Saint, who sends back
// the restless by a d20 table (an automatic result at 1 HD), two uses a day, pinned At hand after Glimmer. With
// turning=long the ability's name is 70 letters. At 1180 and 375 px, light and dark. Purposes, each a plain sentence:
//   1. The tile comes after Running now, across the bento, with the Hit Dice reached, the targets on the d20 with its
//      glyph, and Turn at its right inside the tile.
//   2. The tile's tap and Turn are 44 px targets, side by side, never one inside the other.
//   3. Pinned, Turn the undead stands on the new Player tab (page 99, 99-P2; `?new=player`) after the pinned spell, its
//      targets under its name and Turn at the right, a 44 px target.
//   4. A 70-letter ability name stays inside its row, clear of Turn; nothing spills sideways, and the layout and accessibility
//      checks find nothing.
// Each run saves the frame's picture (`layout-screens/84-B1-turn-undead-<size>-<scheme>.png`,
// `layout-screens/84-I1-turn-at-hand-<size>-<scheme>.png`).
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

      test(`1-2, 4. the tile after Running now, across the bento, with Turn inside it (${size.name}, ${scheme})`, async ({ page }) => {
        await open(page, scheme);
        await openTab(page, 'Magic');
        const bento = page.getByRole('group', { name: 'Magic today' });
        await expect(bento).toBeVisible();
        const tile = bento.locator('.magic-turn');

        // 1. After Running now, across the bento; the value, the targets with the d20 glyph, Turn.
        const labels = await bento.locator('.tile__label').allTextContents();
        expect(labels.slice(-2)).toEqual(['Running now', 'Turn the undead']);
        await expect(tile).toContainText('1 to 4 Hit Dice by a roll');
        await expect(tile.locator('.turn-targets')).toHaveText('1 HD: S, 2 HD: 5+, 3 HD: 9+, 4 HD: 13+ on d20');
        await expect(tile.locator('.die-glyph--d20')).toBeVisible();
        const t = (await tile.boundingBox())!;
        const b = (await bento.boundingBox())!;
        expect(Math.abs(t.width - b.width), 'the tile runs across the bento').toBeLessThanOrEqual(1);

        // 2. The tap and Turn: 44 px each, side by side, Turn inside the tile.
        const tap = await at44(tile.getByRole('button', { name: /^Turn the undead/ }), 'the tile’s tap');
        const turn = await at44(tile.getByRole('button', { name: 'Turn', exact: true }), 'Turn');
        expect(tap.x + tap.width, 'the tap is left of Turn').toBeLessThanOrEqual(turn.x + 0.5);
        expect(turn.x + turn.width, 'Turn stays inside the tile').toBeLessThanOrEqual(t.x + t.width + 0.5);

        // 4. No spill; the checks.
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(size.width);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
        await page.screenshot({ path: `test-results/layout-screens/84-B1-turn-undead-${size.name}-${scheme}.png`, fullPage: true });
      });

      test(`3-4. pinned on the Player tab after the pinned spell, with its targets and Turn (${size.name}, ${scheme})`, async ({ page }) => {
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

      test(`4. a 70-letter ability name stays inside its row (${size.name}, ${scheme})`, async ({ page }) => {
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
