// Pray (loop 9b, MP-4 #992; spec magic-tab-memorise-and-pray, Solution: Pray and Disfavour in Pray; page 84, frames
// 84-D1 and 84-D2, approved 2026-12-10, the tablet frames redrawn and approved 2026-12-17; the phone as 84-P2's
// Memorise). The world is layout.html's ?magic=1&embers=divine&magicTab=1&pray=1 (or pray=displeased): Wren, a level 3
// Lantern Warden praying for any spell of the whole list (3 a day at level 1, 2 at level 2), the long lantern's
// 78-letter name, and Mire grip reversible, chosen at the cast; displeased, the saint with a 44-letter name withholds
// level 2. At 1180 and 375 px, light and dark. Purposes, each a plain sentence:
//   1. The Pray tile opens the Pray sheet, each level headed "Level 1, 3 a day"; displeased, the Notice says the saint
//      is displeased and level 2 reads "Level 2, withheld", its rows with no stepper and an ⓘ each.
//   2. The foot's Same as today and Pray are one group: 56 px high, one width, whole inside the sheet; displeased, Pray
//      alone, 56 px.
//   3. Every stepper's buttons and every ⓘ are 44 px or more, whole inside the sheet; long names wrap and nothing spills
//      sideways.
//   4. The page's layout and accessibility checks find nothing.
// Each run saves the frame's picture (`layout-screens/84-<frame>-pray-<size>-<scheme>.png`).
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, allOf, layoutProblems } from './checks.ts';
import { openTab } from './playerTabs.ts';

const SIZES = [
  { name: '1180', width: 1180, height: 820 },
  { name: '375', width: 375, height: 812 },
] as const;

async function openPray(page: Page, scheme: 'light' | 'dark', pray: '1' | 'displeased') {
  if (scheme === 'dark') await page.addInitScript(() => localStorage.setItem('grimoire.theme', 'dark'));
  await page.goto(`/layout.html?as=player&magic=1&embers=divine&magicTab=1&pray=${pray}`);
  await page.getByRole('button', { name: /The Drowned Marches/ }).click();
  await page.evaluate(() => document.fonts.ready);
  await openTab(page, 'Magic');
  await page.getByRole('group', { name: 'Magic today' }).getByRole('button', { name: /^Pray/ }).click();
  const sheet = page.getByRole('dialog', { name: 'Pray' });
  await expect(sheet).toBeVisible();
  return sheet;
}

/**
 * The frame a run draws: 84-D1 (Pray) or 84-D2 (displeased) on the tablet, both drawn dark (their light copies end in
 * "l"); on the phone the same sheets from the foot, as 84-P2 draws Memorise ("p", and "pl" light).
 */
const frameOf = (frame: 'D1' | 'D2', size: string, scheme: string) => `84-${frame}${size === '375' ? 'p' : ''}${scheme === 'light' ? 'l' : ''}`;

const box = async (locator: Locator) => (await locator.boundingBox())!;

for (const size of SIZES) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`${size.name} ${scheme}`, () => {
      test.use({ viewport: { width: size.width, height: size.height } });

      test(`1-4. Pray of 84-D1: levels, the foot's group and the steppers (${size.name}, ${scheme})`, async ({ page }) => {
        const sheet = await openPray(page, scheme, '1');
        const s = await box(sheet);
        const inside = (b: { x: number; width: number }) => b.x >= s.x - 0.5 && b.x + b.width <= s.x + s.width + 0.5;

        // 1. The levels' headings.
        await expect(sheet.getByRole('heading', { name: 'Level 1, 3 a day' })).toBeVisible();
        await expect(sheet.getByRole('heading', { name: 'Level 2, 2 a day' })).toBeVisible();
        await expect(sheet.getByText(/⇄ reversible, chosen at the cast/)).toBeVisible();

        // 2. The foot's group: one height (56) and one width, whole inside the sheet.
        const same = await box(sheet.getByRole('button', { name: 'Same as today' }));
        const pray = await box(sheet.getByRole('button', { name: 'Pray', exact: true }));
        expect(Math.round(same.height), 'Same as today is 56 px high').toBe(56);
        expect(Math.round(pray.height), 'Pray is 56 px high').toBe(56);
        expect(Math.abs(same.width - pray.width), 'the two share one width').toBeLessThanOrEqual(1);
        expect(inside(same) && inside(pray), 'the foot stays inside the sheet').toBe(true);

        // 3. Steppers: 44 px or more, whole inside the sheet; nothing spills sideways.
        for (const button of await allOf(sheet.getByRole('button', { name: /^(More|Less) / }), { atLeast: 6 })) {
          const b = await box(button);
          expect(Math.round(b.height), `${await button.getAttribute('aria-label')} is 44 px or more`).toBeGreaterThanOrEqual(44);
          expect(inside(b), `${await button.getAttribute('aria-label')} stays inside the sheet`).toBe(true);
        }
        expect(await sheet.evaluate((el) => [...el.querySelectorAll('.rest-sheet, .row-list')].every((n) => n.scrollWidth <= n.clientWidth + 1)), 'nothing spills sideways').toBe(true);

        // 4. The checks.
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(size.width);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
        await page.screenshot({ path: `test-results/layout-screens/${frameOf('D1', size.name, scheme)}-pray-${size.name}-${scheme}.png` });
      });

      test(`1-4. Pray of 84-D2, displeased: the Notice, the withheld level and Pray alone (${size.name}, ${scheme})`, async ({ page }) => {
        const sheet = await openPray(page, scheme, 'displeased');
        const s = await box(sheet);
        const inside = (b: { x: number; width: number }) => b.x >= s.x - 0.5 && b.x + b.width <= s.x + s.width + 0.5;

        // 1. The Notice and the levels.
        await expect(sheet.getByRole('note')).toContainText('The Lantern Saint of the Drowned Abbey Bells is displeased.');
        await expect(sheet.getByRole('note')).toContainText('You take −1 to rolls and level 2 spells are withheld until you atone.');
        await expect(sheet.getByRole('heading', { name: 'Level 1, 3 a day' })).toBeVisible();
        const two = sheet.getByRole('region', { name: 'Level 2, withheld' });
        await expect(two).toBeVisible();
        await expect(two.getByRole('group')).toHaveCount(0);

        // 2. The foot: Pray alone, 56 px, inside the sheet.
        await expect(sheet.getByRole('button', { name: 'Same as today' })).toHaveCount(0);
        const pray = await box(sheet.getByRole('button', { name: 'Pray', exact: true }));
        expect(Math.round(pray.height), 'Pray is 56 px high').toBe(56);
        expect(inside(pray), 'Pray stays inside the sheet').toBe(true);

        // 3. The withheld rows' ⓘ and the steppers: 44 px or more, inside the sheet; nothing spills sideways.
        const infos = await allOf(two.getByRole('button', { name: /^Withheld by / }), { atLeast: 1 });
        for (const button of [...infos, ...(await allOf(sheet.getByRole('button', { name: /^(More|Less) / }), { atLeast: 2 }))]) {
          const b = await box(button);
          expect(Math.round(b.height), `${await button.getAttribute('aria-label')} is 44 px or more`).toBeGreaterThanOrEqual(44);
          expect(Math.round(b.width), `${await button.getAttribute('aria-label')} is 44 px wide or more`).toBeGreaterThanOrEqual(44);
          expect(inside(b), `${await button.getAttribute('aria-label')} stays inside the sheet`).toBe(true);
        }
        expect(await sheet.evaluate((el) => [...el.querySelectorAll('.rest-sheet, .row-list')].every((n) => n.scrollWidth <= n.clientWidth + 1)), 'nothing spills sideways').toBe(true);

        // 4. The checks.
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(size.width);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
        await page.screenshot({ path: `test-results/layout-screens/${frameOf('D2', size.name, scheme)}-pray-${size.name}-${scheme}.png` });
      });
    });
  }
}
