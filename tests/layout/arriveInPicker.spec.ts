// Arrive in the tree of places (EB2, #799, page 69, 69-3 A and 69-9 B, approved 2026-12-07; the tree, #2503), in a real
// browser on the layout page's invented quay with the Sunken Mill adventure (`?places=mill`: the Mill, a `dungeon` Area that
// names "0. Arrival"; Fenwick Hole, which names none; a 44-letter Area of 999 places that names one). The list is the one of
// the party's place ("Where now?"): the expedition starts at a place typed by hand, which has no ways on, so Move on opens the
// picker itself (#1681). Start expedition's own list: departAtArea.spec.ts. What it checks, in plain words:
//   1. Arrive stands on the row of each Area that names an arrival place, none on Fenwick Hole's, and beside the heading of
//      such an Area when it is open; it is a 44 px target, and the long name does not run under it.
//   2. Everywhere: nothing runs past the screen, no target under 44 px, nothing too small (layoutProblems), and no
//      serious accessibility problem; at 1180 × 820, the PC and 375 px, in light and dark.
// Named pictures go to test-results/layout-screens (arrive-elsewhere-*).
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';
import { ANY_PLACE, departStart, intoPlace, openDepartWhere } from './depart.ts';
import { travelOn } from './gmTiles.ts';

const SIZES = [
  { name: 'tablet', width: 1180, height: 820 },
  { name: 'pc', width: 1440, height: 900 },
  { name: 'phone', width: 375, height: 812 },
] as const;
const SCHEMES = ['light', 'dark'] as const;
const LONG = 'The Drowned Harbour and the Wreck of the Bar';

/** Departs from a place typed by hand and opens "Where now?" from Move on; gives the picker. */
async function openElsewhere(page: Page) {
  const where = await openDepartWhere(page, 'mill');
  await where.getByRole('button', { name: 'New place' }).click();
  await page.getByRole('textbox', { name: "A place that isn't listed" }).fill(ANY_PLACE);
  await page.getByRole('button', { name: 'Set place' }).click();
  await departStart(page);
  await travelOn(page);
  const picker = page.getByRole('dialog', { name: 'Where now?' });
  await picker.getByRole('region', { name: 'World' }).waitFor();
  // The Start toast goes first, so the picture shows the Areas' rows whole.
  await expect(page.locator('.toast')).toHaveCount(0, { timeout: 15_000 });
  return picker;
}

async function shoot(page: Page, name: string) {
  await page.evaluate(() => Promise.all([document.fonts.ready, ...document.getAnimations().map((a) => a.finished.catch(() => null))]));
  await page.screenshot({ path: `test-results/layout-screens/${name}.png` });
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page)).toEqual([]);
}

for (const size of SIZES) {
  for (const scheme of SCHEMES) {
    test.describe(`Arrive in Where now? (${size.name}, ${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme, reducedMotion: 'reduce' });

      // Purpose 1: Arrive on the rows of the Areas that name an arrival place, and beside an open Area's heading.
      test('Arrive on the Areas’ rows and beside a heading', async ({ page }) => {
        test.setTimeout(90_000);
        const picker = await openElsewhere(page);
        await intoPlace(picker, 'Saltwick Island');
        await expect(picker.getByRole('button', { name: /arrive at/ })).toHaveCount(2);
        await expect(picker.getByRole('button', { name: /^Fenwick Hole: arrive/ })).toHaveCount(0);
        for (const area of ['The Sunken Mill', LONG]) {
          const arrive = (await picker.getByRole('button', { name: `${area}: arrive at 0. Arrival` }).boundingBox())!;
          const name = (await picker.getByText(area, { exact: true }).boundingBox())!;
          expect(arrive.height).toBeGreaterThanOrEqual(44);
          expect(arrive.x).toBeGreaterThanOrEqual(name.x + name.width);
        }
        await shoot(page, `arrive-elsewhere-${size.width}-${scheme}`);
        await intoPlace(picker, 'Saltwick Island', LONG);
        const arrive = (await picker.getByRole('button', { name: `${LONG}: arrive at 0. Arrival` }).boundingBox())!;
        expect(arrive.height).toBeGreaterThanOrEqual(44);
        const heading = (await picker.getByRole('heading', { name: LONG }).boundingBox())!;
        expect(arrive.x).toBeGreaterThanOrEqual(heading.x + heading.width);
        await shoot(page, `arrive-elsewhere-open-${size.width}-${scheme}`);
      });
    });
  }
}
