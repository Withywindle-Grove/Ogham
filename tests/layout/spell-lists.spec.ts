// Spell lists (loop 9a, RC-4 #982; page 84, frame 84-H1), from the gallery's drawn sheets (#spell-lists), at 1180 and
// 375 px, light and dark. The Magic tab's button that opens it is RC-6's; until then the gallery's drawing is the built
// screen. Purposes, each a plain sentence:
//   1. Every control in the sheet (the find field, the list and level buttons, the pack pick, each row's spell name)
//      is a 44 px target, and each row of the table is at least 44 px tall.
//   2. Nothing spills sideways: the 46-character name, a long range and duration and a long list name wrap inside the
//      sheet at both widths; at 375 px the table's rows stack, the name on its own line.
//   3. The page's layout and accessibility checks (contrast included) find nothing.
// Named pictures go to test-results/layout-screens (84-H1-spell-lists-*) for sitting C.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, allOf, layoutProblems } from './checks.ts';

const WIDTHS = [
  { name: 'tablet', width: 1180, height: 820 },
  { name: 'phone', width: 375, height: 812 },
] as const;

async function openGallery(page: Page, theme: 'light' | 'dark') {
  await page.goto(`/gallery.html?theme=${theme}`);
  await expect(page.getByRole('heading', { name: 'Component gallery' })).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  const section = page.locator('#spell-lists');
  await section.scrollIntoViewIfNeeded();
  return section;
}

for (const size of WIDTHS) {
  for (const theme of ['light', 'dark'] as const) {
    test(`1-3. Spell lists fit, 44 px targets, accessible (${size.name} ${size.width} px, ${theme})`, async ({ page }) => {
      test.setTimeout(120_000);
      await page.setViewportSize({ width: size.width, height: size.height });
      const section = await openGallery(page, theme);
      const sheets = section.locator('.dialog--preview');
      await expect(sheets).toHaveCount(2);

      const targets = section.locator('.spell-lists__name, .spell-lists__filters button, .spell-lists__filters input, .spell-lists__filters select');
      expect(await targets.count()).toBeGreaterThan(20);
      for (const target of await allOf(targets, { atLeast: 1 })) {
        const box = (await target.boundingBox())!;
        expect(Math.round(box.height), `${await target.textContent()} is 44 px tall`).toBeGreaterThanOrEqual(44);
      }
      for (const row of await allOf(section.locator('.spell-lists__table tbody tr'), { atLeast: 1 })) {
        expect(Math.round((await row.boundingBox())!.height)).toBeGreaterThanOrEqual(44);
      }

      // Each sheet's right edge holds everything inside it: the long name, range and list name wrap.
      for (const sheet of await sheets.all()) {
        const edge = (await sheet.boundingBox())!;
        for (const cell of await allOf(sheet.locator('td, th, .spell-lists__filters > *'), { atLeast: 1 })) {
          const box = (await cell.boundingBox())!;
          expect(box.x + box.width, 'a cell stays inside its sheet').toBeLessThanOrEqual(edge.x + edge.width + 1);
        }
      }
      const longName = section.getByRole('button', { name: /^The long lantern/ });
      const name = (await longName.boundingBox())!;
      if (size.width === 375) {
        // Stacked: the name's cell has the row's whole width, the range under it.
        const cell = (await longName.locator('xpath=ancestor::td').boundingBox())!;
        const range = (await longName.locator('xpath=ancestor::tr/td[2]').boundingBox())!;
        expect(range.y, 'the range is on the line under the name').toBeGreaterThanOrEqual(cell.y + cell.height - 1);
      }
      expect(name.width).toBeGreaterThan(0);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(size.width);
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page, '#spell-lists')).toEqual([]);
      // Named pictures for sitting C, beside 84-H1.
      await section.screenshot({ path: `test-results/layout-screens/84-H1-spell-lists-${size.width}-${theme}.png`, animations: 'disabled' });
    });
  }
}
