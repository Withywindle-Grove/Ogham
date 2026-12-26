// An item's details in words (fixes loop FX3, #657; fxl-5; page 67, frames 67-7 B and C on a tablet held sideways and
// the PC, 67-12 D on a phone, approved 2026-12-05), on Wren's Pack with `fx3=1` (src/testing/layoutHarness.tsx): the
// Reed cutter, whose copy carries the pack's `part` and `replaces` ids, its slot "hand" and its category "weapon"; and a
// bell with a long name whose two-word category ("magic-misc") the setting calls "Wondrous item". In a real browser at
// 1180 × 820, the PC (1440) and 375, light and dark. Test pictures under test-results/layout-screens/fx3-*.png, to be
// set beside the frames. Purposes, in plain words:
//   67-7 B, 67-12 D. The Reed cutter's pop-up on the new Pack page (100-P5) has no "Part", "Replaces", Slot or Category
//        row and prints no id: its words alone, and its weight on its row.
//   67-7 C. The bell's long name wraps in the pop-up's head; an icon says its type, and the raw category shows nowhere.
//        Wren knows that it is magic, so "Magic." stands before its words (#2224).
// Each: nothing scrolls sideways, no tap target under 44 px, no text under 14 px, and axe finds no serious problem.
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { openTab } from './playerTabs.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

const SIZES = [
  { name: 'tablet held sideways', frame: '67-7', width: 1180, height: 820 },
  { name: 'PC', frame: '67-7', width: 1440, height: 900 },
  { name: 'phone', frame: '67-12D', width: 375, height: 812 },
] as const;

const BELL = 'The Bell of the Nine Drowned Lock-keepers of the Lower Sluice';

async function openSheet(page: Page, scheme: 'light' | 'dark', name: string): Promise<Locator> {
  await page.emulateMedia({ colorScheme: scheme });
  await page.goto('/layout.html?as=player&new=pack&fx3=1');
  await page.getByRole('button', { name: /The Drowned Marches/ }).click();
  await openTab(page, 'Pack');
  await expect(page.getByRole('heading', { name: 'Wren of the Lantern Wardens’ pack' })).toBeAttached();
  await page.getByRole('button', { name: new RegExp(`^${name}`) }).click();
  const sheet = page.getByRole('dialog', { name });
  await expect(sheet).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  return sheet;
}

/** The pop-up's lines of words, in order. */
const rowsOf = (sheet: Locator) => sheet.locator('.item-popup__line').evaluateAll((lines) => lines.map((l) => l.textContent ?? ''));

for (const size of SIZES) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`an item's details in words (${size.name}, ${size.width} px, ${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, reducedMotion: 'reduce' });

      // Purpose: 67-7 B and 67-12 D, the Reed cutter's lines with no ids; its weight stands on its row (100-P1).
      test('no Part, no Replaces; the fields in words', async ({ page }) => {
        const sheet = await openSheet(page, scheme, 'Reed cutter');
        expect(await rowsOf(sheet)).toEqual(['This weapon has no figures in the setting rules.', 'A hooked blade on a short haft.']);
        await expect(page.locator('.thing-row').filter({ hasText: 'Reed cutter' }).locator('.thing-row__weight')).toHaveText(/30$/);
        await expect(sheet).not.toContainText(/\bPart\b|Replaces|Slot|Category|rz-arms-and-armour|rz-reed-hook|reed-hook-2/);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
        await page.screenshot({ path: `test-results/layout-screens/fx3-${size.frame === '67-7' ? '67-7B' : size.frame}-${size.width}-${scheme}.png`, fullPage: true });
      });

      // Purpose: 67-7 C, a long name stays inside the pop-up; an icon says the type, and the raw category shows nowhere.
      // "Magic." is said once, before its words (#2224).
      test('a long name stays inside the sheet, and "Magic." is said once', async ({ page }) => {
        const sheet = await openSheet(page, scheme, BELL);
        // Known to be magic, so its first line says so beside the spark (MG-4).
        expect(await rowsOf(sheet)).toEqual(['Magic.', 'A green bronze bell no bigger than a thumb, worn on a cord.']);
        await expect(sheet.locator('.thing-popup__icon')).toBeVisible();
        await expect(sheet).not.toContainText('magic-misc');
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
        await page.screenshot({ path: `test-results/layout-screens/fx3-${size.frame === '67-7' ? '67-7C' : `${size.frame}-messy`}-${size.width}-${scheme}.png`, fullPage: true });
      });
    });
  }
}
