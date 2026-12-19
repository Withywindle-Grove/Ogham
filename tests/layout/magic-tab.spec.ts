// The Magic tab rebuilt (loop 9a, RC-6 #984; spec magic-tab-read-and-cast, Solution: The head, The bento, The spells in
// memory, The phone; frames 84-A1, 84-B1, 84-P1, approved 2026-12-10, with the head of 84-Q1 to 84-Q4, approved
// 2026-12-13). The world is layout.html's ?magic=1&embers=<kind>&magicTab=1: Wren, a level 3 Lantern Warden, arcane
// (a spell book) or divine (serving the Lantern Saint of the Drowned Abbey Bells), with Glimmer's light running, the
// long lantern's 78-letter name ready twice, and a magic chapter. With magicTab=999 Glimmer is ready 999 times and
// level 1 holds nine spells. At 1180 and 375 px, light and dark. Purposes, each a plain sentence:
//   1. The head (the caster chip and the class line) sits at the top left, above the bento and the spells, and the
//      Menu bar keeps its own title.
//   2. On a tablet the bento is at the left and the spells at the right, the bento's first tile level with the first
//      spell level; on a phone the bento comes first, In memory today across, then the spells.
//   3. Every tile button, tap tile and rule button is a 44 px target; the rule buttons share one height and width.
//   4. Nothing spills sideways, the long patron name and 999 stay inside their tiles, and the page's layout and
//      accessibility checks find nothing.
// Each run saves the frame's picture (`layout-screens/84-<frame>-magic-tab-<size>-<kind>-<scheme>.png`).
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, allOf, layoutProblems } from './checks.ts';
import { openTab } from './playerTabs.ts';

const SIZES = [
  { name: '1180', width: 1180, height: 820 },
  { name: '375', width: 375, height: 812 },
] as const;

async function openMagic(page: Page, kind: 'arcane' | 'divine', scheme: 'light' | 'dark', flag: '1' | '999' = '1') {
  if (scheme === 'dark') await page.addInitScript(() => localStorage.setItem('grimoire.theme', 'dark'));
  await page.goto(`/layout.html?as=player&magic=1&embers=${kind}&magicTab=${flag}`);
  await page.getByRole('button', { name: /The Drowned Marches/ }).click();
  await page.evaluate(() => document.fonts.ready);
  await openTab(page, 'Magic');
  await expect(page.getByRole('group', { name: 'Magic today' })).toBeVisible();
}

/** The frame a run draws: the tablet's head and bento (84-Q1/84-A1 arcane light, 84-Q3 arcane dark, 84-Q2/84-B1 divine); the phone's 84-Q4/84-P1. */
const frameOf = (size: string, kind: string, scheme: string) => (size === '375' ? '84-Q4' : kind === 'divine' ? '84-Q2' : scheme === 'dark' ? '84-Q3' : '84-Q1');

async function targets(page: Page) {
  const bento = page.getByRole('group', { name: 'Magic today' });
  for (const button of await allOf(bento.getByRole('button'), { atLeast: 1 })) {
    const box = (await button.boundingBox())!;
    expect(Math.round(box.height), `${await button.textContent()} is 44 px tall`).toBeGreaterThanOrEqual(44);
    expect(Math.round(box.width), `${await button.textContent()} is 44 px wide`).toBeGreaterThanOrEqual(44);
  }
  const rules = (await bento.getByRole('button', { name: 'Magic rules' }).boundingBox())!;
  const lists = (await bento.getByRole('button', { name: 'Spell lists' }).boundingBox())!;
  expect(Math.abs(rules.height - lists.height), 'the rule buttons share one height').toBeLessThanOrEqual(1);
  expect(Math.abs(rules.width - lists.width), 'the rule buttons share one width').toBeLessThanOrEqual(1);
}

for (const size of SIZES) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`${size.name} ${scheme}`, () => {
      test.use({ viewport: { width: size.width, height: size.height } });

      for (const kind of ['arcane', 'divine'] as const) {
        test(`1-4. a ${kind} caster's tab: the head, the bento beside or above the spells, targets, no spill (${size.name}, ${scheme})`, async ({ page }) => {
          await openMagic(page, kind, scheme);
          const head = page.locator('.magic-head');
          const bento = page.getByRole('group', { name: 'Magic today' });
          const firstLevel = page.locator('.magic-tab__spells .spell-level').first();

          // 1. The head: the chip and the class line, at the top left, above the bento and the spells.
          await expect(head).toContainText(kind === 'arcane' ? 'Arcane caster' : 'Divine caster');
          await expect(head).toContainText(', level 3');
          const h = (await head.boundingBox())!;
          const b = (await bento.boundingBox())!;
          const l = (await firstLevel.boundingBox())!;
          expect(h.y + h.height, 'the head is above the bento').toBeLessThanOrEqual(b.y + 0.5);
          expect(h.y + h.height, 'the head is above the spells').toBeLessThanOrEqual(l.y + 0.5);
          expect(Math.abs(h.x - b.x), 'the head starts at the bento’s left edge').toBeLessThanOrEqual(1);

          // 2. Two columns on a tablet, tops level; one on a phone, the bento first and In memory today across.
          if (size.width >= 900) {
            expect(b.x + b.width, 'the bento is left of the spells').toBeLessThanOrEqual(l.x + 0.5);
            const firstTile = (await bento.locator('.tile').first().boundingBox())!;
            // The level's heading is for a screen reader only (#1133 B, M5): the first level's rows start level with the
            // bento's top.
            await expect(firstLevel.locator('.spell-level__title')).toHaveCount(0);
            const firstRow = (await firstLevel.locator('.row-list').first().boundingBox())!;
            expect(Math.abs(firstTile.y - firstRow.y), 'the bento’s top is level with the first spell level').toBeLessThanOrEqual(4);
          } else {
            expect(b.y + b.height, 'the bento is above the spells').toBeLessThanOrEqual(l.y + 0.5);
            const memory = (await bento.locator('.magic-memory').boundingBox())!;
            expect(Math.abs(memory.width - b.width), 'In memory today runs across').toBeLessThanOrEqual(1);
          }
          if (kind === 'divine') await expect(bento).toContainText('The Lantern Saint of the Drowned Abbey Bells');
          await expect(bento.getByRole('button', { name: /^Running now/ })).toContainText('Glimmer');

          // 3. Targets.
          await targets(page);

          // 4. No spill; the checks.
          expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(size.width);
          expect(await layoutProblems(page)).toEqual([]);
          expect(await accessibilityProblems(page)).toEqual([]);
          await page.screenshot({ path: `test-results/layout-screens/${frameOf(size.name, kind, scheme)}-magic-tab-${size.name}-${kind}-${scheme}.png`, fullPage: true });
        });
      }

      test(`4. 999 castings and nine spells at a level stay inside their tiles (${size.name}, ${scheme})`, async ({ page }) => {
        await openMagic(page, 'arcane', scheme, '999');
        const memory = page.locator('.magic-memory');
        await expect(memory).toContainText('×');
        const m = (await memory.boundingBox())!;
        for (const mark of await allOf(memory.locator('.embers__count'), { atLeast: 1 })) {
          const box = (await mark.boundingBox())!;
          expect(box.x + box.width, 'the count stays inside the tile').toBeLessThanOrEqual(m.x + m.width + 0.5);
        }
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(size.width);
        expect(await layoutProblems(page)).toEqual([]);
        await page.screenshot({ path: `test-results/layout-screens/magic-tab-999-${size.name}-${scheme}.png`, fullPage: true });
      });
    });
  }
}
