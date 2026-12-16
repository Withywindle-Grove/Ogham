// An item's details in words (fixes loop FX3, #657; fxl-5; page 67, frames 67-7 B and C on a tablet held sideways and
// the PC, 67-12 D on a phone, approved 2026-12-05), on Wren's Pack with `fx3=1` (src/testing/layoutHarness.tsx): the
// Reed cutter, whose copy carries the pack's `part` and `replaces` ids, its slot "hand" and its category "weapon"; and a
// bell with a long name whose two-word category ("magic-misc") the setting calls "Wondrous item". In a real browser at
// 1180 × 820, the PC (1440) and 375, light and dark. Test pictures under test-results/layout-screens/fx3-*.png, to be
// set beside the frames. Purposes, in plain words:
//   67-7 B, 67-12 D. The Reed cutter's sheet has no "Part" and no "Replaces" row and prints no id. Since FX2-8 (#749;
//        fx2-6, frames 72-B4 and B5) the Pack's pop-up reads the item's fields as words, with no Slot or Category row:
//        "Weapon Reed cutter", then its Weight.
//   67-7 C. The bell's long name wraps in the sheet's head, and its category reads the setting's word, "Gear Wondrous
//        item" (fxl-5's word, in FX2-8's line).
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
  await page.goto('/layout.html?as=player&fx3=1');
  await page.getByRole('button', { name: /The Drowned Marches/ }).click();
  await openTab(page, 'Pack');
  await expect(page.getByRole('heading', { name: 'Wren of the Lantern Wardens’ pack' })).toBeAttached();
  await page.getByRole('button', { name: new RegExp(`^${name}`) }).click();
  const sheet = page.getByRole('region', { name });
  await expect(sheet).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  return sheet;
}

/** The sheet's field lines (FX2-8), label and words, in order. */
const rowsOf = (sheet: Locator) => sheet.locator('.item-fields .book-line').evaluateAll((lines) => lines.map((l) => l.textContent ?? ''));

for (const size of SIZES) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`an item's details in words (${size.name}, ${size.width} px, ${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, reducedMotion: 'reduce' });

      // Purpose: 67-7 B and 67-12 D, the Reed cutter's lines with no ids; FX2-8's "Weapon Reed cutter" and its Weight.
      test('no Part, no Replaces; the fields in words', async ({ page }) => {
        const sheet = await openSheet(page, scheme, 'Reed cutter');
        // Since page 85 (85-B1; review of PR 1053, finding 3) the Weight leads the sheet in its facts line, not the lines.
        expect(await rowsOf(sheet)).toEqual(['Weapon Reed cutter']);
        await expect(sheet.locator('.pack__facts')).toContainText('Weight 30 coins');
        // "Part" as a word: Move to's "Party stash" (LR-7) is not the pack's Part row.
        await expect(sheet).not.toContainText(/\bPart\b|Replaces|Slot|Category|rz-arms-and-armour|rz-reed-hook|reed-hook-2/);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
        await page.screenshot({ path: `test-results/layout-screens/fx3-${size.frame === '67-7' ? '67-7B' : size.frame}-${size.width}-${scheme}.png`, fullPage: true });
      });

      // Purpose: 67-7 C, a long name and a two-word category, "Wondrous items", inside the sheet.
      test('a long name and a two-word category stay inside the sheet', async ({ page }) => {
        const sheet = await openSheet(page, scheme, BELL);
        // Since page 85 (85-B1): the setting's name for the category stands as the facts line's Type (ruling 8 of
        // sitting C on PR 1053), with the Weight, not as a Gear line.
        expect(await rowsOf(sheet)).toEqual([]);
        await expect(sheet.locator('.pack__facts')).toContainText('Weight 0 coins');
        await expect(sheet.locator('.pack__facts')).toContainText('Type Wondrous items');
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
        await page.screenshot({ path: `test-results/layout-screens/fx3-${size.frame === '67-7' ? '67-7C' : `${size.frame}-messy`}-${size.width}-${scheme}.png`, fullPage: true });
      });
    });
  }
}
