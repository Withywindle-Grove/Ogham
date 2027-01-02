// The town's and downtime's top (plan dec-9-the-whole-scene S5; page 16 T4, T5 and T6's Start sheet), in a real browser
// on the layout page's invented quay (`?town=town|downtime`). What it checks, in plain words:
//   * in town the step reads "Advance time" and is plain, and "Part of the day" stands with it under the place's card
//     (#1669), with no Light fact; the header says the session and the day, with the sun's place in the day (#1670);
//   * the ⋯ menu's rows between expeditions, in order (#1670; 97-G2): Start expedition first, the town's or downtime's own last;
//   * Start expedition opens its sheet (#1695): Where alone until a place is picked, and Start as its accent;
//   * in downtime "Next day" stands plain, nothing is the accent, and no fact shows (no weather yet);
//   * Start expedition only while a session runs (p2p-4; B6): with no session yet (the layout page's new campaign,
//     `?date=1`) the Move on tile is Start, the accent; with the session paused (End session in ⋯) it is Resume (97-G40);
//   * nothing scrolls sideways, every tap is 44 px, and axe finds no serious problem, at 375, 680, 834 and 1024 px, in
//     light and dark. Each test saves its picture, in a tall viewport so the header sits at the top.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';
import { openDepart, openTimeOptions, timeOption } from './depart.ts';

async function openQuay(page: Page, town: 'town' | 'downtime') {
  await page.goto(`/layout.html?as=gm&town=${town}`);
  await page.getByRole('button', { name: /The Reedmouth Quay/ }).click();
  await expect(page.locator('.scene-page')).toBeVisible();
  // The page has loaded (its loading rows gone), so the picture is the page at rest.
  await expect(page.locator('.skeleton')).toHaveCount(0);
}

/** The visible accents on the page (one accent a screen). */
const accents = (page: Page) => page.locator('.button-primary:visible, .raised-tile--accent:visible');
/** A town's time, under the place's card (#1669): the part of the day and the step. */
const townTime = (page: Page) => page.locator('.scene-page__time');
/** The open ⋯ menu's rows. */
const menuRows = (page: Page) => page.locator('.top-row__scene-menu .more-menu__section--items').first().getByRole('button');

for (const width of [375, 680, 834, 1024] as const) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`the town's and downtime's top (${width} px, ${scheme})`, () => {
      test.use({ viewport: { width, height: 1200 }, colorScheme: scheme, reducedMotion: 'reduce' });

      // Purpose (#1670; 97-G40): in town, Advance time is plain and nothing is the accent; the header says the session with
      // no turn and the day; the part of the day named, and no Light fact.
      test('in town', async ({ page }) => {
        await openQuay(page, 'town');
        // Exact: the part of the day's tile ends with "Advance time" too, what its tap opens (#1682).
        await expect(townTime(page).getByRole('button', { name: 'Advance time', exact: true })).toHaveClass(/button-secondary/);
        await expect(accents(page)).toHaveCount(0);
        await expect(page.locator('.top-row .scene-bar__session')).toHaveText('Session 1');
        await expect(page.locator('.top-row .scene-bar__date')).toHaveText('Day 2');
        await expect(page.locator('.top-row .time-diagram')).toBeVisible();
        const facts = townTime(page).getByRole('group', { name: 'Scene facts' });
        await expect(facts.getByRole('button', { name: 'Part of the day: Afternoon. Night comes next. Advance time' })).toBeVisible();
        await expect(facts.locator('.scene-fact--light')).toHaveCount(0);
        // Its own width, never stretched (ap-8; T4).
        const area = (await page.locator('.scene-page__area[data-area="card"]').boundingBox())!;
        const tile = (await facts.getByRole('button').first().boundingBox())!;
        expect(tile.width).toBeLessThan(area.width);
        await page.screenshot({ path: `test-results/layout-screens/town-top-${width}-${scheme}.png` });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });

      // Purpose (#1670; 97-G2): the menu's rows between expeditions stand in the spec's order, and the open menu fits the screen.
      for (const [town, own] of [['town', ['Start downtime']], ['downtime', ['End downtime', '+1 week', 'To day']]] as const) {
        test(`the menu in ${town}`, async ({ page }) => {
          await openQuay(page, town);
          await openTimeOptions(page);
          await expect(menuRows(page)).toHaveText(['Start expedition', 'End session', 'Grant XP', 'Advance time', 'Timers', 'Split party', 'Hooks and rumours', 'Exploration', ...own]);
          await page.screenshot({ path: `test-results/layout-screens/town-menu-${town}-${width}-${scheme}.png` });
          expect(await layoutProblems(page)).toEqual([]);
          expect(await accessibilityProblems(page)).toEqual([]);
        });
      }

      // Purpose (p2p-4; 97-G40): with no session yet, the Move on tile is Start, the one accent; the header names no
      // session, and the menu has no Start expedition.
      test('no session yet', async ({ page }) => {
        await page.goto('/layout.html?as=gm&date=1');
        await page.getByRole('button', { name: /The Reckoning Mere/ }).click();
        await expect(page.locator('.scene-page').getByRole('button', { name: 'Start session' })).toHaveText('Start');
        await expect(page.locator('.scene-bar__session')).toHaveCount(0);
        await expect(accents(page)).toHaveText(['Start']);
        await expect(page.locator('.skeleton')).toHaveCount(0);
        await page.screenshot({ path: `test-results/layout-screens/town-no-session-${width}-${scheme}.png` });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
        await openTimeOptions(page);
        await expect(menuRows(page).first()).toHaveText('Start session');
        await expect(menuRows(page).filter({ hasText: 'Start expedition' })).toHaveCount(0);
      });

      // Purpose (p2p-4; 97-G40): with the session paused in town, the Move on tile is Resume, the one accent, and no
      // Advance time stands.
      test('a session paused in town', async ({ page }) => {
        await openQuay(page, 'town');
        await timeOption(page, 'End session');
        await expect(page.locator('.scene-page').getByRole('button', { name: 'Resume session' })).toHaveText('Resume');
        await expect(townTime(page).getByRole('button', { name: 'Advance time', exact: true })).toHaveCount(0);
        await expect(accents(page)).toHaveText(['Resume']);
        await page.screenshot({ path: `test-results/layout-screens/town-paused-${width}-${scheme}.png` });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });

      // Purpose (SB2, #1695): the town's ⋯ opens Start expedition's sheet: Where, no way of exploring before a place is
      // picked, and Start as its accent.
      test("Start expedition's sheet", async ({ page }) => {
        await openQuay(page, 'town');
        const sheet = await openDepart(page);
        await expect(sheet.getByRole('button', { name: 'Where: Pick a Location' })).toBeVisible();
        await expect(sheet.getByRole('group', { name: 'Way of exploring' })).toHaveCount(0);
        await expect(sheet.getByRole('button', { name: 'Start' })).toHaveClass(/button-primary/);
        // The sheet's only accent is its Start (sa-1).
        await expect(sheet.locator('.button-primary')).toHaveCount(1);
        await page.screenshot({ path: `test-results/layout-screens/town-depart-${width}-${scheme}.png` });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });

      // Purpose: Where opened from Start expedition's sheet shows the place picker as its own pop-up (docs/06, Place
      // picker), not a sheet within the sheet, and it fits.
      test('the place picker from Start expedition', async ({ page }) => {
        await openQuay(page, 'town');
        await (await openDepart(page)).getByRole('button', { name: /^Where: / }).click();
        await expect(page.getByRole('button', { name: 'New place' })).toBeVisible();
        await expect(page.locator('.dialog--sheet')).toHaveCount(1);
        await page.screenshot({ path: `test-results/layout-screens/town-depart-picker-${width}-${scheme}.png` });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });

      // Purpose: in downtime, Next day is plain, nothing is the accent, and no fact shows.
      test('in downtime', async ({ page }) => {
        await openQuay(page, 'downtime');
        await expect(townTime(page).getByRole('button', { name: 'Next day' })).toHaveClass(/button-secondary/);
        await expect(accents(page)).toHaveCount(0);
        await expect(page.getByRole('group', { name: 'Scene facts' })).toHaveCount(0);
        await page.screenshot({ path: `test-results/layout-screens/downtime-top-${width}-${scheme}.png` });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });
    });
  }
}
