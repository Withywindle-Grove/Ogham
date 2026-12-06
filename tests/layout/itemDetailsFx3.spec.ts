// An item's details in words (fixes loop FX3, #657; fxl-5; page 67, frames 67-7 B and C on a tablet held sideways and
// the PC, 67-12 D on a phone, approved 2026-12-05), on Wren's Pack with `fx3=1` (src/testing/layoutHarness.tsx): the
// Reed cutter, whose copy carries the pack's `part` and `replaces` ids, its slot "hand" and its category "weapon"; and a
// bell with a long name whose two-word category ("magic-misc") the setting calls "Wondrous item". In a real browser at
// 1180 × 820, the PC (1440) and 375, light and dark. Test pictures under test-results/layout-screens/fx3-*.png, to be
// set beside the frames. Purposes, in plain words:
//   67-7 B, 67-12 D. The Reed cutter's sheet has no "Part" and no "Replaces" row and prints no id; "Slot" reads "Hand"
//        and "Category" reads "Weapon", each label at the left and its value at the right edge.
//   67-7 C. The bell's long name wraps in the sheet's head, and its rows read "Category Wondrous item" and "Slot Worn".
// Each: nothing scrolls sideways, no tap target under 44 px, no text under 14 px, and axe finds no serious problem.
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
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
  await page.getByRole('navigation', { name: 'Main' }).getByRole('button', { name: 'Pack' }).click();
  await expect(page.getByRole('heading', { name: 'Wren of the Lantern Wardens’ pack' })).toBeAttached();
  await page.getByRole('button', { name: new RegExp(`^${name}`) }).click();
  const sheet = page.getByRole('region', { name });
  await expect(sheet).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  return sheet;
}

/** The sheet's kv rows, label and value, in order. */
const rowsOf = (sheet: Locator) =>
  sheet.locator('dl.rules-browser__lines--kv > .rules-browser__line > dt').evaluateAll((dts) => dts.map((dt) => [dt.textContent ?? '', dt.nextElementSibling?.textContent ?? '']));

/** Each kv row's value sits at the right edge, past its label (Design on #552). */
async function valuesAtTheRight(sheet: Locator) {
  const boxes = await sheet.locator('dl.rules-browser__lines--kv > .rules-browser__line > dt').evaluateAll((dts) =>
    dts.map((dt) => {
      const label = dt.getBoundingClientRect();
      const value = dt.nextElementSibling!.getBoundingClientRect();
      const list = dt.closest('dl')!.getBoundingClientRect();
      return { labelLeft: label.left - list.left, valueRight: list.right - value.right, valueLeft: value.left, labelRight: label.right };
    }),
  );
  for (const box of boxes) {
    expect(box.labelLeft).toBeLessThanOrEqual(1);
    expect(box.valueRight).toBeLessThanOrEqual(1);
    expect(box.valueLeft).toBeGreaterThanOrEqual(box.labelRight);
  }
}

for (const size of SIZES) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`an item's details in words (${size.name}, ${size.width} px, ${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, reducedMotion: 'reduce' });

      // Purpose: 67-7 B and 67-12 D, the Reed cutter's rows with no ids, "Slot Hand" and "Category Weapon".
      test('no Part, no Replaces; Slot and Category in words', async ({ page }) => {
        const sheet = await openSheet(page, scheme, 'Reed cutter');
        expect(await rowsOf(sheet)).toEqual([
          ['Slot', 'Hand'],
          ['Hands', '1'],
          ['Category', 'Weapon'],
          ['Weight (coins)', '30'],
        ]);
        await expect(sheet).not.toContainText(/Part|Replaces|rz-arms-and-armour|rz-reed-hook|reed-hook-2/);
        await valuesAtTheRight(sheet);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
        await page.screenshot({ path: `test-results/layout-screens/fx3-${size.frame === '67-7' ? '67-7B' : size.frame}-${size.width}-${scheme}.png`, fullPage: true });
      });

      // Purpose: 67-7 C, a long name and a two-word category, "Wondrous item", inside the sheet.
      test('a long name and a two-word category stay inside the sheet', async ({ page }) => {
        const sheet = await openSheet(page, scheme, BELL);
        expect(await rowsOf(sheet)).toEqual([
          ['Slot', 'Worn'],
          ['Category', 'Wondrous item'],
          ['Weight (coins)', '0'],
        ]);
        await valuesAtTheRight(sheet);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
        await page.screenshot({ path: `test-results/layout-screens/fx3-${size.frame === '67-7' ? '67-7C' : `${size.frame}-messy`}-${size.width}-${scheme}.png`, fullPage: true });
      });
    });
  }
}
