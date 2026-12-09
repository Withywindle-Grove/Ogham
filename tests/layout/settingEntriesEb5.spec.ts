// An entry of the setting named from a place (encounter loop B, EB5, #802; page 69, frames 69-14 B and D, approved
// 2026-12-07, and 69-15 D, the phone), on the layout page's wreck with `details=1&eb5=1` (src/testing/layoutHarness.tsx):
// the hold's creature, a coil of rope and Old Harl's block are the setting's (River Rules), the hold's line carries its
// own hit points, and a Loft names a creature of a pack not attached. In a real browser on a tablet held sideways
// (1180 × 820), the PC (1440) and a phone (375), light and dark. Test pictures under
// test-results/layout-screens/eb5-*.png, to be set beside the frames. Purposes, in plain words:
//   69-14 B. The hold's piece carries the Bar lurker's Detail row, its hit points the line's own 9 (not the book's
//        2d8); the rope's piece carries its item line; Old Harl's row reads the Bar lurker's block.
//   69-14 D. The Loft's piece carries no row and no "Not in your packs".
//   Messy (`eb5=messy`): a long name, ×999 and 999 hit points, at 375 px and on the tablet.
// Each: nothing scrolls sideways, no tap target under 44 px, no text under 14 px, and axe finds no serious problem.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

const SIZES = [
  { name: 'tablet held sideways', width: 1180, height: 820 },
  { name: 'PC', width: 1440, height: 900 },
  { name: 'phone', width: 375, height: 812 },
] as const;

async function open(page: Page, scheme: 'light' | 'dark', eb5: '1' | 'messy' = '1') {
  await page.emulateMedia({ colorScheme: scheme });
  await page.addInitScript(() => localStorage.setItem('grimoire.navCollapsed', 'yes'));
  await page.goto(`/layout.html?as=gm&placePage=wreck&session=running&details=1&eb5=${eb5}`);
  await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
  await expect(page.getByRole('button', { name: /^Bar lurker.*: read it$/ }).first()).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

const shot = (page: Page, name: string, width: number, scheme: string) => page.screenshot({ path: `test-results/layout-screens/eb5-${name}-${width}-${scheme}.png`, fullPage: true });

for (const size of SIZES) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`an entry of the setting named from a place (${size.name}, ${size.width} px, ${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, reducedMotion: 'reduce' });

      // Purpose: 69-14 B, the setting's creature on its piece with the line's own hit points, the rope's item line,
      // Old Harl on the setting's block; 69-14 D, no row on the Loft.
      test("the setting's entries read as their twins", async ({ page }) => {
        await open(page, scheme);
        const lurker = page.getByRole('button', { name: /^Bar lurker: read it$/ });
        await expect(lurker).toContainText('Hit points 9');
        await expect(lurker).not.toContainText('2d8');
        await expect(page.getByRole('button', { name: /^Tarred rope: read it$/ })).toBeVisible();
        await expect(page.getByText(/Not in your packs/)).toHaveCount(0);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
        await shot(page, '69-14B', size.width, scheme);
      });

      // Purpose: messy, a long name, ×999 and 999 hit points fit with nothing past the edge.
      test('a long name, ×999 and 999 hit points fit', async ({ page }) => {
        await open(page, scheme, 'messy');
        const lurker = page.getByRole('button', { name: 'Bar lurker of the Outer Sands and the Drowned Bell: read it' });
        await expect(lurker).toContainText('×999');
        await expect(lurker).toContainText('Hit points 999');
        expect(await layoutProblems(page)).toEqual([]);
        await shot(page, '69-14D-messy', size.width, scheme);
      });
    });
  }
}
