// Arrive in the picker of the party's place ("Where now?"; EB2, #799; spec encounter-loop-b, story 5; no frame draws
// this list with Arrive: #799's departure 2, the review of PR 797, finding 1), in a real browser on the layout page's
// invented quay with the Sunken Mill adventure (`?places=mill`: the Mill, a `dungeon` Area that names "0. Arrival";
// Fenwick Hole, which names none; a 44-letter Area of 999 places that names one). The expedition starts at a place typed
// by hand, which has no ways on, so Move on opens the picker itself (#1681). What it checks, in plain words:
//   1. "Where now?" lists Arrive on the heading of each Area that names an arrival place, none on Fenwick Hole;
//      Arrive is a 44 px target; a search for "mill" lists "Arrive at 0. Arrival" first.
//   2. Everywhere: nothing runs past the screen, no target under 44 px, nothing too small (layoutProblems), and no
//      serious accessibility problem; at 1180 × 820, the PC and 375 px, in light and dark.
// Named pictures go to test-results/layout-screens (arrive-elsewhere-*) for sitting C. The same list opens from the
// place card's Set place / Change place and the travel card's Move…, so Arrive shows there too (a departure for sitting C).
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';
import { ANY_PLACE, departStart, openDepartWhere } from './depart.ts';
import { travelOn } from './gmTiles.ts';

const SIZES = [
  { name: 'tablet', width: 1180, height: 820 },
  { name: 'pc', width: 1440, height: 900 },
  { name: 'phone', width: 375, height: 812 },
] as const;
const SCHEMES = ['light', 'dark'] as const;
const LONG = 'The Drowned Harbour and the Wreck of the Bar';

/** Departs from a place typed by hand and opens "Where now?" from Move on; gives the list. */
async function openElsewhere(page: Page) {
  const where = await openDepartWhere(page, 'mill');
  await where.getByRole('button', { name: /^Other: / }).click();
  await page.getByRole('textbox', { name: "A place that isn't listed" }).fill(ANY_PLACE);
  await page.getByRole('button', { name: 'Set place' }).click();
  await departStart(page);
  await travelOn(page);
  await page.getByRole('dialog', { name: 'Where now?' }).waitFor();
  const search = page.getByRole('textbox', { name: 'Search places by name or map number' });
  await search.waitFor();
  // The pack's list starts folded: open it, so its Areas' headings show.
  await page.getByRole('button', { name: 'Show The Sunken Mill' }).click();
  await page.getByRole('button', { name: /^Show the places in Saltwick Island/ }).click();
  // The Start toast goes first, so the picture shows the Areas' rows whole; then the Areas scroll into view.
  await expect(page.locator('.toast')).toHaveCount(0, { timeout: 15_000 });
  await page.getByRole('button', { name: 'The Sunken Mill: arrive at 0. Arrival' }).scrollIntoViewIfNeeded();
  await page.evaluate(() => Promise.all([document.fonts.ready, ...document.getAnimations().map((a) => a.finished.catch(() => null))]));
  return search;
}

async function shoot(page: Page, name: string) {
  await page.screenshot({ path: `test-results/layout-screens/${name}.png` });
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page)).toEqual([]);
}

for (const size of SIZES) {
  for (const scheme of SCHEMES) {
    test.describe(`Arrive in Where now? (${size.name}, ${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme, reducedMotion: 'reduce' });

      // Purpose 1: Arrive on the headings that name an arrival place, none on Fenwick Hole; a search lists its row first.
      test('Arrive on the Areas’ headings, and its search row', async ({ page }) => {
        test.setTimeout(90_000);
        const search = await openElsewhere(page);
        const arrives = page.locator('.place-pick__arrive');
        await expect(page.getByRole('button', { name: 'The Sunken Mill: arrive at 0. Arrival' })).toBeVisible();
        await expect(page.getByRole('button', { name: `${LONG}: arrive at 0. Arrival` })).toBeVisible();
        await expect(page.getByRole('button', { name: /^Fenwick Hole: arrive/ })).toHaveCount(0);
        await expect(arrives).toHaveCount(2);
        for (const b of await arrives.all()) expect((await b.boundingBox())!.height).toBeGreaterThanOrEqual(44);
        await shoot(page, `arrive-elsewhere-${size.width}-${scheme}`);
        await search.fill('mill');
        const first = page.locator('.place-pick__row').first();
        await expect(first).toContainText('Arrive at 0. Arrival');
        await shoot(page, `arrive-elsewhere-search-${size.width}-${scheme}`);
      });
    });
  }
}
