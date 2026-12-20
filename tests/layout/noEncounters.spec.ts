// A place with no encounters, the GM's side (G-27; #187; page 48, approved 2026-11-28 with findings 1, 2, 4 and 6;
// dg-1 to dg-4, dg-17). On the layout page's invented harbour (`?placePage=spot&session=running&check=quiet`), whose
// pack says `"encounterCheck": { "none": true, "note": … }`, the party at a spot inside it. What it checks, in plain
// words, at 375 px and on a tablet (1180 × 820), light and dark, with a long harbour name too (&name=long):
//   * the GM's band has no Encounter check tile during an expedition (gpp-5, #1385; until then it read "None here"
//     with "Its own rule.", finding 1, which the players' tile below still checks);
//   * the card holds no check switch (pp93-1); the Rules sheet reads "No encounters here." with its switch on, then
//     whose rule it is, the pack's sentence not on the sheet but behind an ⓘ at the line's right, inside the card
//     (gpp-15), which opens it word for word in gpp-7's pop-up;
//   * a tap on the switch reads "Encounters as usual here." with the switch off, the ⓘ still there;
//   * nothing scrolls sideways, every tap is 44 px, and axe finds no serious problem.
// And a player's side (G-27 piece B, #190; page 48, 48-2 B), at 375 px, light and dark, with a long name too
// (`?as=player&placePage=spots&check=quiet`, the party at the harbour, shown): the Encounter check, a line of the time
// tile there since #902 (la-7), "None here", "Its own rule.", whole, a 44 px tap; its pop-up says whose rule it is.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { openTab } from './playerTabs.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

async function openQuiet(page: Page, name: '' | 'long') {
  await page.goto(`/layout.html?as=gm&placePage=spot&session=running&check=quiet${name ? `&name=${name}` : ''}`);
  await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
  await expect(page.getByRole('button', { name: 'Next turn' })).toBeVisible();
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
        // expedition (it left with the facts row, #1385; 93-18C); the card holds no "No encounters here." switch, and
        // the Rules sheet does, with whose rule it is and the pack's sentence behind an ⓘ that opens it in a pop-up
        // (gpp-15), and switched off, encounters as usual.
        test('no band tile, and the Rules sheet says No encounters here, its sentence behind an ⓘ', async ({ page }) => {
          await openQuiet(page, name);
          await expect(page.getByRole('button', { name: /^Encounter check:/ })).toHaveCount(0);
          await expect(page.getByRole('switch', { name: 'No encounters here.' })).toHaveCount(0);
          // The place card's own Rules button, not a tab: the open-tab rule's name match is a false positive here.
          // eslint-disable-next-line tome/layout-open-tab
          await page.locator('.place-page__card').first().getByRole('button', { name: 'Rules', exact: true }).click();
          const sheet = page.getByRole('dialog', { name: /Rules/ });
          const toggle = sheet.getByRole('switch', { name: 'No encounters here.' });
          await expect(toggle).toHaveAttribute('aria-checked', 'true');
          await expect(sheet.getByText(/^.+’s? own rule\.$/)).toBeVisible();
          await expect(sheet.getByText(/harbour watch/)).toHaveCount(0);
          const about = sheet.locator('.place-rules__stand-in').getByRole('button', { name: 'About No encounters here' });
          await expect(about).toBeVisible();
          await page.screenshot({ path: `test-results/layout-screens/no-encounters-${size.width}-${scheme}${name ? '-long' : ''}.png`, fullPage: true });
          expect(await layoutProblems(page)).toEqual([]);
          expect(await accessibilityProblems(page)).toEqual([]);
          await about.click();
          const popUp = page.getByRole('dialog', { name: 'No encounters here', exact: true });
          await expect(popUp.locator('.place-rules__check-sentence')).toHaveText('The harbour watch keeps the quay quiet.');
          await page.screenshot({ path: `test-results/layout-screens/no-encounters-sentence-${size.width}-${scheme}${name ? '-long' : ''}.png`, fullPage: true });
          expect(await layoutProblems(page)).toEqual([]);
          expect(await accessibilityProblems(page)).toEqual([]);
          await page.keyboard.press('Escape');
          await expect(popUp).toHaveCount(0);
          await toggle.click();
          await expect(sheet.getByRole('switch', { name: 'Encounters as usual here.' })).toHaveAttribute('aria-checked', 'false');
          await expect(about).toBeVisible();
          await page.screenshot({ path: `test-results/layout-screens/no-encounters-off-${size.width}-${scheme}${name ? '-long' : ''}.png`, fullPage: true });
          expect(await layoutProblems(page)).toEqual([]);
        });
      });
    }
  }
}

for (const scheme of ['light', 'dark'] as const) {
  for (const name of ['', 'long'] as const) {
    test.describe(`a player at a place with no encounters (375, ${scheme}${name ? ', a long name' : ''})`, () => {
      test.use({ viewport: { width: 375, height: 812 }, colorScheme: scheme });

      // Purpose (dg-3; 48-2 B): a player's Encounter check says "None here", "Its own rule.", whole at 375 px whatever
      // the place's name; since #902 (la-7) it is a line of the time tile on the players' Scene, a tap of 44 px at least;
      // its pop-up says "None here." and whose rule it is; nothing scrolls sideways and axe finds nothing serious.
      test('the player’s tile says None here', async ({ page }) => {
        await page.goto(`/layout.html?as=player&placePage=spots&session=running&check=quiet${name ? `&name=${name}` : ''}`);
        await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
        await openTab(page, 'Scene');
        await page.evaluate(() => document.fonts.ready);
        const tile = page.getByRole('button', { name: /^Encounter check:/ });
        await expect(tile).toHaveAttribute('aria-label', 'Encounter check: None here. Its own rule.');
        await expect(tile).toHaveText(/^Encounter check: None here, its own rule\.$/);
        const line = await tile.evaluate((el) => {
          const box = el.getBoundingClientRect();
          const tileBox = (el.closest('.tile') ?? el).getBoundingClientRect();
          return {
            cut: el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1,
            inside: box.left >= tileBox.left - 1 && box.right <= tileBox.right + 1 && box.right <= window.innerWidth,
            height: box.height,
          };
        });
        expect(line.cut, 'the line whole, nothing cut').toBe(false);
        expect(line.inside, 'the line inside its tile and the screen').toBe(true);
        expect(line.height, 'the line a 44 px tap').toBeGreaterThanOrEqual(43.5);
        await page.screenshot({ path: `test-results/layout-screens/no-encounters-player-375-${scheme}${name ? '-long' : ''}.png`, fullPage: true });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
        await tile.click();
        const sheet = page.getByRole('dialog', { name: 'Encounter check' });
        await expect(sheet.getByText('None here.')).toBeVisible();
        await expect(sheet.getByText(/’s? own rule\.$/)).toBeVisible();
        await page.screenshot({ path: `test-results/layout-screens/no-encounters-player-sheet-375-${scheme}${name ? '-long' : ''}.png`, fullPage: true });
        expect(await layoutProblems(page)).toEqual([]);
      });
    });
  }
}
