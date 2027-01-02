// The places of a part that the campaign does not use are not in the lists to pick a place from (#1749, #2078; 07,
// "Supplements: parts, groups and pick lists"), in a real browser on the layout page's invented isle, whose Shingle Beach
// with its two places is an adventure part of the pack (`?places=isle&beachPart=off|on`). Start expedition's Where stands
// for the three lists: Where now? and travel open the same picker (`PlacePicker`). What it checks, in plain words:
//   1. With the part off, the island holds the Harbour alone, with no empty room where the Beach was; with it on, the
//      Beach and its places are there.
//   2. Nothing runs past the screen, no target is under 44 px, nothing is too small (layoutProblems), and axe finds no
//      serious problem; at 1180 × 820 and 375 px, light and dark.
// The four cases of the rule (off, on, no part, already in play) are src/app/placesOfPart.test.tsx. Named pictures go to
// test-results/layout-screens (places-part-*).
import { expect, type Locator } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';
import { intoPlace, openDepartWhere } from './depart.ts';

const SIZES = [
  { name: 'tablet', width: 1180, height: 820 },
  { name: 'phone', width: 375, height: 812 },
] as const;

const HARBOUR = 'The Drowned Harbour';
const BEACH = 'The Shingle Beach';

/** The names of the rows in an open place of the tree. */
const namesIn = (picker: Locator, place: string) => picker.getByRole('region', { name: place, exact: true }).locator('.place-row__name');

for (const size of SIZES) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`the places of a part (${size.name}, ${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme, reducedMotion: 'reduce' });

      for (const part of ['off', 'on'] as const) {
        // Purposes 1 and 2.
        test(`the part is ${part}`, async ({ page }) => {
          const picker = await openDepartWhere(page, `isle&beachPart=${part}`);
          await intoPlace(picker, 'Saltwick Island');
          await expect(namesIn(picker, 'Saltwick Island')).toHaveText(part === 'off' ? [HARBOUR] : [HARBOUR, BEACH]);
          await page.screenshot({ path: `test-results/layout-screens/places-part-${part}-${size.width}-${scheme}.png` });
          expect(await layoutProblems(page)).toEqual([]);
          expect(await accessibilityProblems(page)).toEqual([]);
          if (part === 'off') return;
          await intoPlace(picker, 'Saltwick Island', BEACH);
          await expect(namesIn(picker, BEACH)).toHaveText(['The Sea Stack', 'The Landing']);
        });
      }
    });
  }
}
