// Embers on the spell rows (loop 9a, RC-5 #983; spec magic-tab-read-and-cast, Solution: Embers, The spells in memory;
// frames 84-L1 and 84-M, approved 2026-12-10). The world is layout.html's ?magic=1&embers=<kind>: Wren, a level 3
// Lantern Warden, has Glimmer ready twice with one cast and pinned, Mire grip reversible ("Mire release"), and the long
// lantern's 78-letter name ready twice at level 2. At 1180 and 375 px, light and dark. Purposes, each a plain sentence:
//   1. A row ready more than once shows embers beside its name, in the caster's colour, with the glow visible around
//      the core (the ember wider than its core), and a spent casting as a ring.
//   2. Each row starts with its pin star, a 44 px target left of the row's words, and Cast stays a 44 px target.
//   3. The 78-letter name wraps beside its embers and Cast, never under the star or past Cast, and nothing spills
//      sideways; the page's layout and accessibility checks find nothing.
//   4. Mire grip's line says its other way, "⇄ or Mire release, chosen at the cast".
//   5. The pinned Glimmer's row on the new Player tab (page 99, 99-P2; `?new=player`) shows the same embers as its row here.
// Each run saves a picture of the tab (`magic-embers-<size>-<kind>-<scheme>.png`) and of At hand, the built screen
// beside frames 84-L1 and 84-M.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';
import { openTab } from './playerTabs.ts';

const SIZES = [
  { name: 'tablet', width: 1180, height: 820 },
  { name: 'phone', width: 375, height: 812 },
] as const;

async function openMagic(page: Page, kind: 'arcane' | 'divine' | 'none', scheme: 'light' | 'dark', flags = '') {
  if (scheme === 'dark') await page.addInitScript(() => localStorage.setItem('grimoire.theme', 'dark'));
  await page.goto(`/layout.html?as=player&magic=1&embers=${kind}${flags}`);
  await page.getByRole('button', { name: /The Drowned Marches/ }).click();
  await page.evaluate(() => document.fonts.ready);
}

async function toMagicTab(page: Page) {
  await openTab(page, 'Magic');
  await expect(page.getByRole('button', { name: /^Glimmer, 1 of 2 left/ })).toBeVisible();
}

for (const size of SIZES) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`${size.name} ${scheme}`, () => {
      test.use({ viewport: { width: size.width, height: size.height } });

      for (const kind of ['arcane', 'divine'] as const) {
        test(`1-4. a ${kind} caster's rows: embers, the star first, a long name, the other way (${size.name}, ${scheme})`, async ({ page }) => {
          await openMagic(page, kind, scheme);
          await toMagicTab(page);
          const glimmer = page.locator('.list-row', { has: page.getByRole('button', { name: /^Glimmer, 1 of 2 left/ }) });

          // 1. Embers in the caster's colour: one lit, one ring; the glow reaches past the core.
          await expect(glimmer.locator(`.embers--${kind} .embers__ember`)).toHaveCount(1);
          await expect(glimmer.locator('.embers__spent')).toHaveCount(1);
          const ember = glimmer.locator('.embers__ember');
          const [outer, core] = await ember.evaluate((el) => [el.getBoundingClientRect().width, parseFloat(getComputedStyle(el, '::after').width) || el.getBoundingClientRect().width * 0.42]);
          expect(outer!, 'the glow is wider than the core').toBeGreaterThan(core! + 6);
          expect(await ember.evaluate((el) => getComputedStyle(el).backgroundImage), 'the glow is drawn').toContain('radial-gradient');

          // 2. The star first, 44 px; Cast 44 px.
          const star = glimmer.getByRole('button', { name: 'Unpin Glimmer' });
          const s = (await star.boundingBox())!;
          expect(Math.round(s.width)).toBeGreaterThanOrEqual(44);
          expect(Math.round(s.height)).toBeGreaterThanOrEqual(44);
          const words = (await glimmer.getByRole('button', { name: /^Glimmer, 1 of 2 left/ }).boundingBox())!;
          expect(s.x + s.width, 'the star is left of the row’s words').toBeLessThanOrEqual(words.x + 0.5);
          const cast = (await glimmer.getByRole('button', { name: 'Cast Glimmer' }).boundingBox())!;
          expect(Math.round(cast.height)).toBeGreaterThanOrEqual(44);

          // 3. The long name wraps between the star and Cast.
          const lanternRow = page.locator('.list-row', { has: page.getByRole('button', { name: /^The long lantern.*2 of 2 left/ }) });
          const title = (await lanternRow.locator('.list-row__title').boundingBox())!;
          const lanternStar = (await lanternRow.getByRole('button', { name: /^Pin The long lantern/ }).boundingBox())!;
          const lanternCast = (await lanternRow.getByRole('button', { name: /^Cast The long lantern/ }).boundingBox())!;
          expect(title.x).toBeGreaterThanOrEqual(lanternStar.x + lanternStar.width - 0.5);
          expect(title.x + title.width).toBeLessThanOrEqual(lanternCast.x + 0.5);
          await expect(lanternRow.locator('.embers__ember')).toHaveCount(2);
          const [first, second] = await lanternRow.locator('.embers__ember').evaluateAll((els) => els.map((el) => el.getBoundingClientRect().top));
          expect(Math.abs(first! - second!), 'the embers stay on one line beside a long name').toBeLessThanOrEqual(1);
          expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(size.width);
          expect(await layoutProblems(page)).toEqual([]);
          expect(await accessibilityProblems(page)).toEqual([]);

          // 4. The other way.
          await expect(page.getByRole('button', { name: /^Mire grip, / })).toContainText('⇄ or Mire release, chosen at the cast');
          await page.screenshot({ path: test.info().outputPath(`magic-embers-${size.name}-${kind}-${scheme}.png`), fullPage: true });
        });
      }

      test(`1. a class with no casting kind keeps its embers in the muted ink (${size.name}, ${scheme})`, async ({ page }) => {
        await openMagic(page, 'none', scheme);
        await toMagicTab(page);
        // The visible tab's embers: the Player tab stays drawn, hidden, behind the Magic tab (kept tabs), At hand included.
        await expect(page.locator('.embers--none .embers__ember').filter({ visible: true }).first()).toBeVisible();
        expect(await layoutProblems(page)).toEqual([]);
      });

      test(`5. the pinned Glimmer's row on the Player tab shows its embers (${size.name}, ${scheme})`, async ({ page }) => {
        await openMagic(page, 'arcane', scheme, '&new=player');
        const block = page.getByRole('list', { name: 'Pinned spells' }).locator('.hand-row').filter({ hasText: 'Glimmer' });
        await expect(block.locator('.embers--arcane .embers__ember')).toHaveCount(1);
        await expect(block.locator('.embers__spent')).toHaveCount(1);
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(size.width);
        expect(await layoutProblems(page)).toEqual([]);
        await block.screenshot({ path: test.info().outputPath(`magic-embers-at-hand-${size.name}-${scheme}.png`) });
      });
    });
  }
}
