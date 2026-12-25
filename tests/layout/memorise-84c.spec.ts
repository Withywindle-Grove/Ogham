// Memorise (loop 9b, MP-3 #991; spec magic-tab-memorise-and-pray, Solution: Memorise; page 84, frames 84-C1 and 84-P2,
// approved 2026-12-10, the tablet frame redrawn and approved 2026-12-17). The world is layout.html's
// ?magic=1&embers=arcane&magicTab=1&memorise=1: Wren, a level 3 Lantern Warden with a spell book (3 a day at level 1, 2
// at level 2), the long lantern's 78-letter name in the book, and Mire grip reversible, its way memorised. At 1180 and
// 375 px, light and dark. Purposes, each a plain sentence:
//   1. The Memorise tile opens the Memorise sheet, each level headed "Level 1, 3 a day" (the frame's "·" a comma, words rule 11).
//   2. The foot's Same as today and Memorise are one group: 56 px high, one width, whole inside the sheet.
//   3. Every stepper's buttons and both ways of Mire grip are 44 px or more, whole inside the sheet; the long name wraps
//      beside its stepper and nothing spills sideways.
//   4. The page's layout and accessibility checks find nothing.
// Each run saves the frame's picture (`layout-screens/84-<frame>-memorise-<size>-<scheme>.png`).
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, allOf, layoutProblems } from './checks.ts';
import { openTab } from './playerTabs.ts';

const SIZES = [
  { name: '1180', width: 1180, height: 820 },
  { name: '375', width: 375, height: 812 },
] as const;

async function openMemorise(page: Page, scheme: 'light' | 'dark') {
  if (scheme === 'dark') await page.addInitScript(() => localStorage.setItem('grimoire.theme', 'dark'));
  await page.goto('/layout.html?as=player&magic=1&embers=arcane&magicTab=1&memorise=1');
  await page.getByRole('button', { name: /The Drowned Marches/ }).click();
  await page.evaluate(() => document.fonts.ready);
  await openTab(page, 'Magic');
  await page.getByRole('group', { name: 'Magic today' }).getByRole('button', { name: 'Memorise' }).click();
  const sheet = page.getByRole('dialog', { name: 'Memorise' });
  await expect(sheet).toBeVisible();
  return sheet;
}

/** The frame a run draws: 84-C1 on the tablet (its dark copy 84-C1d), 84-P2 on the phone (drawn dark; its light copy 84-P2l). */
const frameOf = (size: string, scheme: string) => (size === '375' ? (scheme === 'dark' ? '84-P2' : '84-P2l') : scheme === 'dark' ? '84-C1d' : '84-C1');

const box = async (locator: Locator) => (await locator.boundingBox())!;

for (const size of SIZES) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`${size.name} ${scheme}`, () => {
      test.use({ viewport: { width: size.width, height: size.height } });

      test(`1-4. Memorise of 84-C1 and 84-P2: levels, the foot's group, steppers and ways (${size.name}, ${scheme})`, async ({ page }) => {
        const sheet = await openMemorise(page, scheme);
        const s = await box(sheet);
        const inside = (b: { x: number; width: number }) => b.x >= s.x - 0.5 && b.x + b.width <= s.x + s.width + 0.5;

        // 1. The levels' headings.
        await expect(sheet.getByRole('heading', { name: 'Level 1, 3 a day' })).toBeVisible();
        await expect(sheet.getByRole('heading', { name: 'Level 2, 2 a day' })).toBeVisible();

        // 2. The foot's group: one height (56) and one width, whole inside the sheet.
        const same = await box(sheet.getByRole('button', { name: 'Same as today' }));
        const memorise = await box(sheet.getByRole('button', { name: 'Memorise' }));
        expect(Math.round(same.height), 'Same as today is 56 px high').toBe(56);
        expect(Math.round(memorise.height), 'Memorise is 56 px high').toBe(56);
        expect(Math.abs(same.width - memorise.width), 'the two share one width').toBeLessThanOrEqual(1);
        expect(inside(same) && inside(memorise), 'the foot stays inside the sheet').toBe(true);

        // 3. Steppers and ways: 44 px or more, whole inside the sheet.
        const steps = await allOf(sheet.getByRole('button', { name: /^(More|Less) / }), { atLeast: 6 });
        for (const button of steps) {
          const b = await box(button);
          expect(Math.round(b.height), `${await button.getAttribute('aria-label')} is 44 px or more`).toBeGreaterThanOrEqual(44);
          expect(inside(b), `${await button.getAttribute('aria-label')} stays inside the sheet`).toBe(true);
        }
        const ways = sheet.getByRole('group', { name: 'Memorise Mire grip as' });
        for (const button of await allOf(ways.getByRole('button'), { atLeast: 2 })) {
          const b = await box(button);
          expect(Math.round(b.height), `${await button.textContent()} is 44 px or more`).toBeGreaterThanOrEqual(44);
          expect(inside(b), `${await button.textContent()} stays inside the sheet`).toBe(true);
        }
        expect(await sheet.evaluate((el) => [...el.querySelectorAll('.rest-sheet, .row-list')].every((n) => n.scrollWidth <= n.clientWidth + 1)), 'nothing spills sideways').toBe(true);

        // 4. The checks.
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(size.width);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
        await page.screenshot({ path: `test-results/layout-screens/${frameOf(size.name, scheme)}-memorise-${size.name}-${scheme}.png` });
      });
    });
  }
}
