// A place with no encounters, the GM's side (G-27; #187; page 48, approved 2026-11-28 with findings 1, 2, 4 and 6;
// dg-1 to dg-4, dg-17). On the layout page's invented harbour (`?placePage=spot&session=running&check=quiet`), whose
// pack says `"encounterCheck": { "none": true, "note": … }`, the party at a spot inside it. What it checks, in plain
// words, at 375 px and on a tablet (1180 × 820), light and dark, with a long harbour name too (&name=long):
//   * the GM's band has no Encounter check tile during an expedition (gpp-5, #1385; until then it read "None here"
//     with "Its own rule.", finding 1);
//   * neither the card (pp93-1) nor Region's Rules (#1742) holds the check's own switch: Region's Rules has the GM's
//     Encounters switch instead (97-G24; #1680), on also where the pack says "none";
//   * nothing scrolls sideways, every tap is 44 px, and axe finds no serious problem.
// And a player's side (G-27 piece B, #190; page 48, 48-2 B), at 375 px, light and dark, with a long name too
// (`?as=player&placePage=spots&check=quiet`, the party at the harbour, shown): no Encounter check on their Scene
// (#2178; the time tile that said "None here" is gone).
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { openRegion, stepTile } from './gmTiles.ts';
import { openTab } from './playerTabs.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

async function openQuiet(page: Page, name: '' | 'long') {
  await page.goto(`/layout.html?as=gm&placePage=spot&session=running&check=quiet${name ? `&name=${name}` : ''}`);
  await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
  await expect(await stepTile(page)).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

for (const size of [
  { name: 'phone', width: 375, height: 812 },
  { name: 'tablet', width: 1180, height: 820 },
] as const) {
  for (const scheme of ['light', 'dark'] as const) {
    for (const name of ['', 'long'] as const) {
      test.describe(`a place with no encounters (${size.width}, ${scheme}${name ? ', a long name' : ''})`, () => {
        test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme });

        // Purpose (dg-3, dg-17 findings 2 and 4; pp93-1, gpp-5): the GM's band has no Encounter check tile during an
        // expedition (it left with the facts row, #1385; 93-18C); neither the card nor Region's Rules (#1742) holds a
        // "No encounters here." switch, and Region's Rules has the Encounters switch, on (#1680).
        test('no band tile, and no "No encounters here." switch on the card or in Region', async ({ page }) => {
          await openQuiet(page, name);
          await expect(page.getByRole('button', { name: /^Encounter check:/ })).toHaveCount(0);
          const sheet = await openRegion(page, 'Rules');
          await expect(sheet.getByText('Falling into the harbour')).toBeVisible();
          await expect(page.getByRole('switch', { name: 'No encounters here.' })).toHaveCount(0);
          await expect(sheet.getByRole('switch', { name: 'Encounters', exact: true })).toBeChecked();
          await page.screenshot({ path: `test-results/layout-screens/no-encounters-${size.width}-${scheme}${name ? '-long' : ''}.png`, fullPage: true });
          expect(await layoutProblems(page)).toEqual([]);
          expect(await accessibilityProblems(page)).toEqual([]);
        });
      });
    }
  }
}

for (const scheme of ['light', 'dark'] as const) {
  for (const name of ['', 'long'] as const) {
    test.describe(`a player at a place with no encounters (375, ${scheme}${name ? ', a long name' : ''})`, () => {
      test.use({ viewport: { width: 375, height: 812 }, colorScheme: scheme });

      // Purpose (#2178; SB14, reading 9; it said "None here" until then, 48-2 B): the players' Scene draws no Encounter
      // check at such a place, whatever the place's name; nothing scrolls sideways and axe finds nothing serious.
      test('the player’s Scene has no Encounter check', async ({ page }) => {
        await page.goto(`/layout.html?as=player&placePage=spots&session=running&check=quiet${name ? `&name=${name}` : ''}`);
        await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
        await openTab(page, 'Scene');
        await page.evaluate(() => document.fonts.ready);
        await expect(page.locator('.players-page').getByRole('heading', { name: name ? /The Long Stair/ : /Harbour/ }).first()).toBeVisible();
        await expect(page.getByRole('button', { name: /^Encounter check:/ })).toHaveCount(0);
        await page.screenshot({ path: `test-results/layout-screens/no-encounters-player-375-${scheme}${name ? '-long' : ''}.png`, fullPage: true });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });
    });
  }
}
