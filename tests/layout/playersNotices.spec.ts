// The players' notices, each its own tile (scene-build SB14, "Notifications"; #1689; page 97, frames 97-P1, 97-P23 and
// 97-Q4, approved 2026-12-21; the phone's by Claude), in a real browser on the layout page's invented character
// (`&notices=1|many&levelUp=ready`, src/testing/layoutPlayersNotices.ts), at 1180, 1024, 820, 1440 and 375 px, light and
// dark. What it checks, in plain words:
//   * wide, the tiles stand over the place's card, as wide as it, and the right column starts beside the first of them;
//     upright, between the top row and the card; on a phone, first on the page;
//   * "Got it" and ✕ are 44 px; a tile put away leaves the page, and with none left their box takes no room;
//   * the Player tab's Notifications menu lists what still waits (#2372). It drops under the bar at the left, 520 px
//     wide, or a phone's width less its margins; a row whose details are closed is gone from it.
//     A line stands between its rows, and none under the last one;
//   * who gave the call stands on a line of its own over the place and the day (#1906), on the tile and in the menu;
//   * long words, a long giver and a long place stay inside their tile;
//   * nothing scrolls sideways, every tap is 44 px, no text is under 14 px, and axe finds no serious problem.
// Each test saves its picture, to stand beside its frame.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { openTab } from './playerTabs.ts';
import { accessibilityProblems, layoutProblems, waitForSettled } from './checks.ts';

const HOOK = 'A call to adventure, for the party';
const LEVEL = 'Level 4 is ready';

async function openScene(page: Page, notices: '1' | 'many') {
  await page.goto(`/layout.html?as=player&p1=1&levelUp=ready&notices=${notices}`);
  await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
  await openTab(page, 'Scene');
  await expect(page.getByRole('region', { name: HOOK })).toBeVisible();
  await expect(page.getByRole('group', { name: LEVEL })).toBeVisible();
  await settled(page);
}
async function settled(page: Page) {
  await page.evaluate(() => document.fonts.ready);
  await waitForSettled(page, 'the notices');
}

/** The line under each row of the Notifications menu, from the first row to the last. */
const linesUnderRows = (page: Page) =>
  page
    .getByRole('dialog', { name: 'Notifications' })
    .locator('.list-row')
    .evaluateAll((rows) => rows.map((row) => getComputedStyle(row).borderBottomWidth));

/** The Notifications menu, from the Player tab's banner. */
async function openMenu(page: Page) {
  await page.locator('.top-row').getByRole('button', { name: /^Notices, \d+ new$/ }).click();
  const menu = page.getByRole('dialog', { name: 'Notifications' });
  await expect(menu).toBeVisible();
  return menu;
}

const area = (page: Page, name: string) => page.locator(`.players-page__area[data-area="${name}"]`);
const box = async (page: Page, selector: string) => (await page.locator(selector).first().boundingBox())!;
const bottom = (b: { y: number; height: number }) => b.y + b.height;

async function checked(page: Page, name: string, within?: string) {
  await page.screenshot({ path: `test-results/layout-screens/${name}.png` });
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page, within)).toEqual([]);
}

for (const width of [1180, 375] as const) {
  test.describe(`the Scene's Notices and "!" beside it (${width} px, light)`, () => {
    test.use({ viewport: { width, height: 820 }, colorScheme: 'light', reducedMotion: 'reduce' });

    // Purpose (the empty state): with nothing waiting, the Scene's Notices says so in words.
    test('says so when nothing waits', async ({ page }) => {
      await page.goto('/layout.html?as=player&p1=1');
      await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
      await openTab(page, 'Scene');
      await page.locator('.top-row').getByRole('button', { name: 'Notices', exact: true }).click();
      await expect(page.getByRole('dialog', { name: 'Notices' }).getByText('Nothing new.')).toBeVisible();
      await settled(page);
      await checked(page, `2372-notices-empty-${width}-light`, '[role="dialog"]');
    });

    // Purpose (SB14: what waits for the player now is under "!"): a rest due is in the Urgent pop-up, and its Answer
    // leaves the pop-up for the Scene.
    test('a rest due is under "!"', async ({ page }) => {
      await page.goto('/layout.html?as=player&restDue=1');
      await page.getByRole('button', { name: /The Weary Causeway/ }).click();
      await openTab(page, 'Scene');
      await page.getByRole('button', { name: /^Urgent, \d+ waiting$/ }).click();
      const urgent = page.getByRole('dialog', { name: 'Urgent' });
      await expect(urgent.getByText('Rest due now')).toBeVisible();
      await settled(page);
      await checked(page, `1689-urgent-rest-${width}-light`, '[role="dialog"]');
      await urgent.getByRole('button', { name: 'Answer' }).click();
      await expect(urgent).toHaveCount(0);
      await expect(page.getByRole('region', { name: 'Rest due' })).toBeVisible();
    });
  });
}

// Purpose: the Player tab's own notices (two of them) are one row of the menu, which goes to their sheet.
test.describe('the Player tab’s notices from the menu (1180 px, light)', () => {
  test.use({ viewport: { width: 1180, height: 820 }, colorScheme: 'light', reducedMotion: 'reduce' });
  test('are one row that goes there', async ({ page }) => {
    await page.goto('/layout.html?as=player&p1=finish&notices=1');
    await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
    await openTab(page, 'Player');
    await openMenu(page);
    const row = page.getByRole('dialog', { name: 'Notifications' }).getByRole('button', { name: /^More notices/ });
    await expect(row).toBeVisible();
    await settled(page);
    expect((await linesUnderRows(page)).at(-1)).toBe('0px');
    await checked(page, '97-P23-menu-others-1180-light', '[role="dialog"]');
    await row.click();
    await expect(page.getByRole('dialog', { name: 'Notices' })).toBeVisible();
  });
});

for (const width of [1180, 1024, 820, 1440, 375] as const) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`the players' notices (${width} px, ${scheme})`, () => {
      test.use({ viewport: { width, height: width === 820 ? 1180 : width === 375 ? 812 : 820 }, colorScheme: scheme, reducedMotion: 'reduce' });
      const wide = width >= 1024;
      const phone = width < 600;

      // Purpose (97-P1, 97-Q4): the tiles stand where their frame draws them, one under another, the hook before the level.
      test('the tiles stand over the card', async ({ page }) => {
        await openScene(page, '1');
        await checked(page, `97-P1-notices-${width}-${scheme}`);
        const tiles = await page.locator('.notice-tile').evaluateAll((all) => all.map((t) => t.getBoundingClientRect()).map((r) => ({ x: r.x, y: r.y, width: r.width, height: r.height })));
        expect(tiles).toHaveLength(2);
        expect(tiles[1]!.y).toBeGreaterThan(bottom(tiles[0]!));
        const call = page.getByRole('region', { name: HOOK });
        const giver = (await call.getByText('Mother Tallow, harbour clerk', { exact: true }).boundingBox())!;
        const place = (await call.getByText('The harbour office, Day 1', { exact: true }).boundingBox())!;
        expect(place.y).toBeGreaterThanOrEqual(bottom(giver) - 1);
        expect(Math.abs(place.x - giver.x)).toBeLessThanOrEqual(1);
        const top = (await area(page, 'top').boundingBox())!;
        const card = await box(page, '.players-page__area[data-area="card"] .players-page__tile');
        // As wide as the card, and over it.
        expect(Math.abs(tiles[0]!.width - card.width)).toBeLessThanOrEqual(1);
        expect(card.y).toBeGreaterThan(bottom(tiles[1]!));
        if (wide) {
          expect(Math.abs(tiles[0]!.y - top.y)).toBeLessThanOrEqual(1);
          expect(top.x).toBeGreaterThan(tiles[0]!.x + tiles[0]!.width);
        } else if (phone) expect(top.y).toBeGreaterThan(bottom(tiles[1]!));
        else expect(tiles[0]!.y).toBeGreaterThanOrEqual(bottom(top));
        for (const name of [`Got it: ${HOOK}`, `Put away: ${LEVEL}`]) {
          const target = (await page.getByRole('button', { name }).boundingBox())!;
          expect(target.height).toBeGreaterThanOrEqual(44);
          expect(target.width).toBeGreaterThanOrEqual(44);
        }
      });

      // Purpose (#2372, 97-Q4): put away on the Scene, they are gone from the bar too; the emptied box leaves no gap over
      // the page.
      test('put away, they leave no gap and no count', async ({ page }) => {
        await openScene(page, '1');
        await page.getByRole('button', { name: `Got it: ${HOOK}` }).click();
        await page.getByRole('button', { name: `Put away: ${LEVEL}` }).click();
        await expect(page.locator('.notice-tile')).toHaveCount(0);
        // The box is out of the flow: what follows it starts where the page does.
        const pageTop = (await box(page, '.players-page')).y;
        const firstShown = wide ? await box(page, '.players-page__area[data-area="card"] .players-page__tile') : (await area(page, 'top').boundingBox())!;
        expect(Math.abs(firstShown.y - pageTop)).toBeLessThanOrEqual(1);
        await expect(page.locator('.top-row').getByRole('button', { name: 'Notices', exact: true })).toBeVisible();
      });

      // Purpose (#2372, 97-P23): the Player tab's menu lists what waits, under the bar; a call's details, once closed, take
      // it from the menu, and the level still stands there.
      test('the menu lists what waits, and a call closed is gone', async ({ page }) => {
        await openScene(page, '1');
        await openTab(page, 'Player');
        const bar = await box(page, '.top-row');
        const menu = await openMenu(page);
        await expect(menu.getByRole('button', { name: new RegExp(HOOK) })).toBeVisible();
        await expect(menu.getByRole('button', { name: LEVEL })).toBeVisible();
        const giver = (await menu.getByText('Mother Tallow, harbour clerk', { exact: true }).boundingBox())!;
        expect((await menu.getByText('The harbour office, Day 1', { exact: true }).boundingBox())!.y).toBeGreaterThanOrEqual(bottom(giver) - 1);
        await settled(page);
        const card = (await menu.boundingBox())!;
        expect(card.y).toBeGreaterThanOrEqual(bar.y);
        expect(card.x).toBeLessThanOrEqual(32);
        expect(Math.round(card.width)).toBe(phone ? width - 32 : 520);
        expect(await linesUnderRows(page)).toEqual(['1px', '0px']);
        await checked(page, `2372-menu-${width}-${scheme}`, '[role="dialog"]');
        await menu.getByRole('button', { name: new RegExp(HOOK) }).click();
        const words = page.getByRole('dialog', { name: HOOK });
        await expect(words.getByText(/^The harbour office of Saltwick/)).toBeVisible();
        await settled(page);
        await checked(page, `2372-read-${width}-${scheme}`, '[role="dialog"]');
        await words.getByRole('button', { name: 'Close' }).click();
        await openMenu(page);
        await expect(menu.getByRole('button', { name: LEVEL })).toBeVisible();
        await expect(menu.getByText(HOOK)).toHaveCount(0);
        await settled(page);
        await checked(page, `2372-menu-after-${width}-${scheme}`, '[role="dialog"]');
      });

      // Purpose (messy data): two rumours beside the hook, one with a very long text, at a long-named place, the hook from
      // a giver with a long name and role: every word stays inside its tile, and inside the menu.
      test('long words and a long giver stay inside their tile and the menu', async ({ page }) => {
        await openScene(page, 'many');
        await expect(page.locator('.notice-tile')).toHaveCount(4);
        const out = await page.locator('.notice-tile').evaluateAll((all) =>
          all.flatMap((tile) => {
            const edge = tile.getBoundingClientRect();
            return [...tile.querySelectorAll('*')].filter((e) => e.getBoundingClientRect().right > edge.right + 0.5).map((e) => e.className.toString());
          }),
        );
        expect(out).toEqual([]);
        await checked(page, `97-notices-many-${width}-${scheme}`);
        const call = page.getByRole('region', { name: HOOK });
        await expect(call.getByText(/^Brannoch Underhill-Vane of the Lantern Wardens, reeve/)).toBeVisible();
        await call.scrollIntoViewIfNeeded();
        await page.screenshot({ path: `test-results/layout-screens/97-notices-long-giver-${width}-${scheme}.png` });
        await openTab(page, 'Player');
        const menu = await openMenu(page);
        // Where its words end, read from the text itself: the line's box is as wide as the row.
        const wordsEnd = await menu.getByText(/^Brannoch Underhill-Vane/).evaluate((line) => {
          const range = document.createRange();
          range.selectNodeContents(line.firstChild!);
          return Math.max(...[...range.getClientRects()].map((r) => r.right));
        });
        const card = (await menu.boundingBox())!;
        expect(wordsEnd).toBeLessThanOrEqual(card.x + card.width);
        await settled(page);
        await checked(page, `97-P23-menu-long-giver-${width}-${scheme}`, '[role="dialog"]');
      });
    });
  }
}
