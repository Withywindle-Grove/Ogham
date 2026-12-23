// The marching order as circles only (#1128; Francis, 11 Dec 2026; in for 20 Dec, built without a drawing and approved
// from these pictures), in a real browser on the layout page's invented harbour. What it checks, in plain words:
//   * on the players' Scene each marcher is a circle alone: no name, hit points, bar, light words or statuses on the
//     card; each circle is a 44 px tap or more, and its label names the character;
//   * Wren's lit rushlight keeps its ring and flame on her circle (point 1);
//   * a player's tap on another's circle opens that character's summary: the name as its title, the hit points and the
//     statuses' rings (point 2; #1692); the pop-up passes the layout and accessibility checks; a tap on their own opens
//     their own Player tab (#1656), and the GM's tap opens the character's Player tab with its + (SB25; #1797); a
//     hireling has no Player tab, so the GM's tap opens the details with + Status;
//   * a long name shows as initials, and the screen reader and the pop-up get it whole (point 4);
//   * the GM's place page in a dungeon draws the order as circles too (la-13; 82-1);
//   * nothing scrolls sideways, every tap is 44 px, no text is under 14 px, and axe finds no serious problem.
// Each test saves the picture Francis approves from (test-results/layout-screens/1128-…).
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, allOf, layoutProblems } from './checks.ts';
import { expectTab, openTab } from './playerTabs.ts';

async function openPlayersScene(page: Page, party = 'six') {
  await page.goto(`/layout.html?as=player&placePage=spots&session=running&party=${party}`);
  await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
  await openTab(page, 'Scene');
  await expect(page.getByRole('list', { name: 'Marching order, front to back' })).toBeVisible();
}

const card = (page: Page) => page.locator('section.marching');

/** The card holds circles and nothing written beside them: no name, hit points, bar, light words or statuses. */
async function expectCirclesOnly(page: Page) {
  const circles = card(page).locator('.party-circle');
  expect(await circles.count()).toBeGreaterThan(0);
  for (const circle of await allOf(circles, { atLeast: 1 })) {
    // A circle's only text is its initials (one or two letters).
    expect((await circle.innerText()).trim()).toMatch(/^\S{1,2}$/);
    const box = (await circle.boundingBox())!;
    expect(box.width).toBeGreaterThanOrEqual(44);
    expect(box.height).toBeGreaterThanOrEqual(44);
  }
  await expect(card(page).locator('.hp-bar, .status-ring__mark')).toHaveCount(0);
  await expect(card(page).getByText(/ of \d+$/)).toHaveCount(0);
}

for (const size of [
  { name: 'tablet', width: 1180, height: 820 },
  { name: 'tablet', width: 1024, height: 768 },
  { name: 'upright', width: 820, height: 1180 },
  { name: 'phone', width: 375, height: 812 },
] as const) {
  test.describe(`the marching order as circles only (${size.name} ${size.width}, light)`, () => {
    test.use({ viewport: { width: size.width, height: size.height }, colorScheme: 'light', reducedMotion: 'reduce' });

    // Purpose (#1128, points 1 and 3): the players' Scene shows each marcher as a circle alone, the light carrier's ring and flame kept, and every circle inside the card.
    test("the players' Scene: circles only", async ({ page }) => {
      await openPlayersScene(page);
      await expectCirclesOnly(page);
      const wren = card(page).getByRole('button', { name: /^Wren of the Lantern Wardens, Rushlight lit/ });
      await expect(wren.locator('.party-circle__ring')).toHaveCount(1);
      await expect(wren.locator('.party-circle__badge')).toHaveCount(1);
      const outer = (await card(page).boundingBox())!;
      for (const circle of await allOf(card(page).locator('.party-circle'), { atLeast: 1 })) {
        const inner = (await circle.boundingBox())!;
        expect(inner.x).toBeGreaterThanOrEqual(outer.x - 0.5);
        expect(inner.x + inner.width).toBeLessThanOrEqual(outer.x + outer.width + 0.5);
      }
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page)).toEqual([]);
      await card(page).scrollIntoViewIfNeeded();
      await page.screenshot({ path: `test-results/layout-screens/1128-players-scene-${size.width}-light.png` });
      await page.setViewportSize({ width: size.width, height: 3000 });
      await card(page).screenshot({ path: `test-results/layout-screens/1128-players-order-${size.width}-light.png` });
    });

    // Purpose (#1128, point 2; the summary since #1692, 97-P18): a player's tap on another's circle opens that character's summary: the name, the hit points and the statuses' rings.
    test("a tap on another's circle opens their summary", async ({ page }) => {
      await openPlayersScene(page);
      await card(page).getByRole('button', { name: /^Ash, / }).click();
      const popUp = page.getByRole('dialog', { name: 'Ash' });
      await expect(popUp).toBeVisible();
      await expect(popUp.getByText('Hit points')).toBeVisible();
      await expect(popUp.getByRole('group', { name: 'Statuses' }).getByRole('button').first()).toBeVisible();
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page, '[role="dialog"]')).toEqual([]);
      await page.screenshot({ path: `test-results/layout-screens/1128-details-${size.width}-light.png` });
    });

    // Purpose (#1656): a player's tap on their own circle opens their own Player tab, with no pop-up.
    test('a tap on their own circle opens their Player tab', async ({ page }) => {
      await openPlayersScene(page);
      await card(page).getByRole('button', { name: /^Wren of the Lantern Wardens, .*Open your character$/ }).click();
      // A tab opened before stays in the page, out of sight.
      await expect(card(page)).toBeHidden();
      await expect(page.getByRole('dialog')).toHaveCount(0);
      await expectTab(page, 'Player');
      await page.screenshot({ path: `test-results/layout-screens/1656-own-tab-${size.width}-light.png` });
    });

    // Purpose (#1128, point 4): a 45-letter name shows as its initials; the screen reader hears it whole, and the pop-up's title shows it whole.
    test('a long name: initials on the circle, the whole name in the pop-up', async ({ page }) => {
      await openPlayersScene(page, 'names');
      const long = card(page).getByRole('button', { name: /^Bartholomew Reedwater-Finch of the Lower Fens, / });
      await expect(long).toHaveText(/^\S{1,2}$/);
      await long.click();
      const popUp = page.getByRole('dialog', { name: 'Bartholomew Reedwater-Finch of the Lower Fens' });
      await expect(popUp.getByText('Bartholomew Reedwater-Finch of the Lower Fens')).toBeVisible();
      expect(await layoutProblems(page)).toEqual([]);
      await page.screenshot({ path: `test-results/layout-screens/1128-details-long-name-${size.width}-light.png` });
    });
  });
}

// Purpose (la-13; 82-1): the GM's place page in a dungeon draws the order as circles only, ring and flame kept; a tap
// opens that character's Player tab with the + at the end of its rings (gms-2, SB25), and a hireling's their details with
// + Status.
test.describe("the GM's place page in a dungeon (1180, light)", () => {
  test.use({ viewport: { width: 1180, height: 820 }, colorScheme: 'light', reducedMotion: 'reduce' });
  test("circles only; a tap opens the Player tab with its +, a hireling's the details with + Status", async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('grimoire.navCollapsed', 'yes'));
    await page.goto('/layout.html?as=gm&placePage=spot&session=running&check=none&dungeon=1&party=six&hireling=1');
    await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
    // The turn tile comes with the page's reads (the encounter check tile went with gpp-2): wait for it, as dungeonPlacePage does.
    await expect(page.locator('.gm-turn')).toContainText('120 of 120 ft left');
    await expect(page.locator('section.marching .party-circle').first()).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    await expectCirclesOnly(page);
    expect(await layoutProblems(page)).toEqual([]);
    expect(await accessibilityProblems(page)).toEqual([]);
    await page.screenshot({ path: 'test-results/layout-screens/1128-gm-dungeon-1180-light.png', fullPage: true });
    const wren = 'Wren of the Lantern Wardens';
    await card(page).getByRole('button', { name: new RegExp(`^${wren}, .*Details$`) }).click();
    const details = page.getByRole('dialog', { name: wren });
    await expect(details.getByRole('button', { name: `Add a status to ${wren}` })).toBeVisible();
    await details.getByRole('button', { name: 'Close' }).click();
    await card(page).getByRole('button', { name: /^Tam, .*Open their character$/ }).click();
    await expect(page.locator('.player-head').getByRole('button', { name: 'Add a status to Tam' })).toBeVisible();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await page.getByRole('button', { name: '‹ Scene' }).click();
    await expect(card(page)).toBeVisible();
  });
});
