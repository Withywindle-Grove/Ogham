// The GM's place page says "could not read" when its reads of the pack fail (#969, #905's left-over lines; spec
// keep-pack-gaps, user story 29: a slow link is not mistaken for an empty place), in a real browser on the layout page's
// invented harbour (`?placePage=spots&session=running&dropped=1`: the reads of the places' lines and the pack's tables
// fail as a dropped link does). The line is the built warning line (`PictureFailed`, page 52's line, with Try again).
// Pictures under test-results/layout-screens/969-place-unread-*.png. What it checks, in plain words:
//   * the Locations card keeps its rows by name and says "Couldn’t load the places’ lines." with Try again;
//   * the Tables card says "Couldn’t load the tables." with Try again, in place of "aren't in your packs";
//   * Try again asks again (the reads still fail here, so the lines stay);
//   * at 1180 px and 375 px, light and dark: nothing scrolls sideways, every tap is 44 px, and axe finds no serious problem.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

async function openPlace(page: Page, scheme: 'light' | 'dark') {
  await page.emulateMedia({ colorScheme: scheme });
  await page.addInitScript(() => localStorage.setItem('grimoire.navCollapsed', 'yes'));
  await page.goto('/layout.html?as=gm&placePage=spots&session=running&dropped=1');
  await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
  await expect(page.locator('.place-page__name')).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

const locations = (page: Page) => page.getByRole('region', { name: 'Locations' });
const tables = (page: Page) => page.getByRole('region', { name: 'Tables' });

for (const size of [
  { name: 'tablet', width: 1180, height: 820 },
  { name: 'phone', width: 375, height: 812 },
] as const) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`the place page's failed reads (${size.name}, ${size.width} px, ${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, reducedMotion: 'reduce' });

      // Purpose: each failed read says so with the warning line and Try again, never as "nothing"; the page fits.
      test('says "Couldn’t load" where the lines and the tables would show', async ({ page }) => {
        await openPlace(page, scheme);
        const lines = locations(page).getByRole('alert');
        await expect(lines).toContainText('Couldn’t load the places’ lines.');
        await expect(lines.getByRole('button', { name: 'Try again' })).toBeVisible();
        const tableLine = tables(page).getByRole('alert');
        await expect(tableLine).toContainText('Couldn’t load the tables.');
        await expect(tables(page).getByText("The tables it names aren't in your packs.")).toHaveCount(0);
        await tableLine.scrollIntoViewIfNeeded();
        await page.screenshot({ path: `test-results/layout-screens/969-place-unread-${size.width}-${scheme}.png`, fullPage: true });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });
    });
  }
}

test.describe('Try again on a failed read', () => {
  test.use({ viewport: { width: 1180, height: 820 } });

  // Purpose: Try again asks once more; with the link still down, the line stays and the page keeps working.
  test('asks again and keeps the line while the reads still fail', async ({ page }) => {
    await openPlace(page, 'light');
    const tableLine = tables(page).getByRole('alert');
    await expect(tableLine).toContainText('Couldn’t load the tables.');
    await tableLine.getByRole('button', { name: 'Try again' }).click();
    await expect(tables(page).getByRole('alert')).toContainText('Couldn’t load the tables.');
    await expect(locations(page).getByRole('alert')).toContainText('Couldn’t load the places’ lines.');
  });
});
