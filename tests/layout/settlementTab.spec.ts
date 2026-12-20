// The Settlement tab (STL5, #1143; docs/specs/town-settlement.md SM3, Testing seam 4; page 87, 87-A1, 87-B1, 87-B2 and
// 87-P1, approved 2026-12-11), in a real browser on the layout page's invented stay (`?settled=1|long`). What it checks,
// in plain words:
//   * the player of a character in a settlement gets Settlement in the Scene's place, never both; the top bar names the
//     settlement over the tab's tiles (⚑1 of #1143, ruled 2026-12-20: the name and size in the top bar);
//   * the GM's tab follows the party to Settlement, the top bar names it with its size on a tablet (the name alone on a
//     phone, 87-P1), and the play tab's items (87-B2: "View the Scene tab", Asynchronous) are in the phone's ⋯ and in
//     the drawer's As the GM on a tablet, whose Menu bar has no ⋯ (mpd-1);
//   * nothing scrolls sideways, every tap is 44 px, and axe finds no serious problem, at 375 px and on a landscape
//     tablet (1180 and 1024 px), in light and dark, a long settlement name too. Each test saves its picture.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';
import { expectTab, openTab } from './playerTabs.ts';

async function openStay(page: Page, as: 'gm' | 'player', settled: '1' | 'long' = '1') {
  await page.goto(`/layout.html?as=${as}&settled=${settled}`);
  await page.getByRole('button', { name: /The Mossford Stay/ }).click();
}

/** The app's top row, which names the settlement on its tab. */
const top = (page: Page) => page.locator('.top-row').first();
/** The tab itself, named by its settlement. */
const tab = (page: Page, name: string | RegExp = 'Mossford') => page.getByRole('region', { name });

for (const width of [375, 1024, 1180] as const) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`the Settlement tab (${width} px, ${scheme})`, () => {
      test.use({ viewport: { width, height: width === 375 ? 812 : 820 }, colorScheme: scheme, reducedMotion: 'reduce' });

      // Purpose: the player's tab is Settlement in the Scene's place (87-A1, 87-P1): the top bar names it, no Scene tab.
      test('a player in a settlement', async ({ page }) => {
        await openStay(page, 'player');
        await openTab(page, 'Settlement');
        await expect(tab(page)).toBeVisible();
        await expect(top(page)).toContainText('Mossford');
        // A player reads no size until SM6 opens the settlement to them (hard rule 5).
        await expect(top(page)).not.toContainText('Small town');
        await expectTab(page, 'Settlement');
        await page.screenshot({ path: `test-results/layout-screens/settlement-player-${width}-${scheme}.png` });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });

      // Purpose: the GM's tab follows the party to Settlement (87-B1): the name in the top bar, its size beside it on a
      // tablet (the name alone on a phone, 87-P1), Start expedition on the tab.
      test("the GM's tab", async ({ page }) => {
        await openStay(page, 'gm');
        await expect(tab(page)).toBeVisible();
        await expect(top(page)).toContainText('Mossford');
        if (width === 375) await expect(top(page)).not.toContainText('Small town');
        else await expect(top(page).locator('.top-row__title-aside')).toHaveText('Small town');
        await expect(page.getByRole('button', { name: 'Start expedition' })).toBeVisible();
        await expectTab(page, 'Settlement');
        await page.screenshot({ path: `test-results/layout-screens/settlement-gm-${width}-${scheme}.png` });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });

      // Purpose: the play tab's items (87-B2), View the Scene tab and the Asynchronous switch, each 44 px: in the phone's
      // ⋯, and first in the drawer's As the GM on a tablet.
      test("the GM's play tab items", async ({ page }) => {
        await openStay(page, 'gm');
        await expect(tab(page)).toBeVisible();
        if (width === 375) await top(page).getByRole('button', { name: 'Account and device options' }).click();
        else await top(page).getByRole('button', { name: 'Menu' }).click();
        await expect(page.getByRole('button', { name: 'View the Scene tab' })).toBeVisible();
        await expect(page.getByRole('switch', { name: /Asynchronous/ })).toBeVisible();
        await page.screenshot({ path: `test-results/layout-screens/settlement-gm-menu-${width}-${scheme}.png` });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });

      // Purpose (STL6, #1144; 87-A1, 87-P1; ts-29): the player's Places tile opens its folded "Closed now" group, a 44 px
      // tap, and the closed smithy's row, still a tap, says why in its pop-up; nothing overflows and axe finds nothing.
      test("the player's closed place", async ({ page }) => {
        await openStay(page, 'player');
        await openTab(page, 'Settlement');
        const places = tab(page).getByRole('group', { name: 'Places' });
        await expect(places.getByText('5 known')).toBeVisible();
        await places.getByText('Closed now: 1').click();
        const closed = places.getByRole('button', { name: /Hobb’s Smithy, closed/ });
        await closed.click();
        await expect(page.getByText('Hobb’s Smithy is closed')).toBeVisible();
        await page.screenshot({ path: `test-results/layout-screens/settlement-player-closed-${width}-${scheme}.png` });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });

      // Purpose (STL6, #1144; 87-B1): the GM's Places tile with its closed group open: the hidden chapel marked, Hide all,
      // the smithy at the foot; the map tile's About and Settlement rules beside it.
      test("the GM's places open", async ({ page }) => {
        await openStay(page, 'gm');
        const places = tab(page).getByRole('group', { name: 'Places' });
        // A phone shows three rows, then "Show all" (TW12).
        if (width === 375) await places.getByRole('button', { name: 'Show all 5' }).click();
        await expect(places.getByText(/Hidden from players/)).toBeVisible();
        await places.getByText('Closed now: 1').click();
        await expect(places.getByText('Hobb’s Smithy')).toBeVisible();
        await expect(tab(page).getByRole('button', { name: 'Settlement rules' })).toBeVisible();
        await page.screenshot({ path: `test-results/layout-screens/settlement-gm-places-${width}-${scheme}.png`, fullPage: true });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });
    });
  }
}

// Purpose (messy data): a settlement name long enough to wrap stays inside the screen, on a phone and a tablet; the top
// bar cuts it with "…".
for (const width of [375, 1180] as const) {
  test.describe(`a long settlement name (${width} px)`, () => {
    test.use({ viewport: { width, height: 812 }, reducedMotion: 'reduce' });
    test('stays inside the screen', async ({ page }) => {
      await openStay(page, 'gm', 'long');
      await expect(tab(page, /^Mossford-under-the-Drowned-Bell/)).toBeVisible();
      await page.screenshot({ path: `test-results/layout-screens/settlement-gm-long-${width}.png` });
      expect(await layoutProblems(page)).toEqual([]);
    });
  });
}
