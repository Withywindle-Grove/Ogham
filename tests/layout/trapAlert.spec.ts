// What a trap did, told to the player it caught (#1697; scene-build SB24, SB14; page 97, 97-P36, approved 2026-12-22; the
// phone's 97-Q17 by Claude), in a real browser on the layout page's invented character (`&trapped=1|two|bare`,
// src/testing/layoutTrapAlert.ts). In plain words:
//   * the tile stands first on the page, the pit in red, its two lines whole, and one tap of 44 px or more over all of it;
//   * on a phone a number and its unit stay on one line;
//   * two characters: a tile for each, the long name whole; nothing done: one line;
//   * put away, it is in the Notifications menu with the same words.
// Each test saves its picture, to stand beside its frame.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { openTab } from './playerTabs.ts';
import { accessibilityProblems, layoutProblems, waitForSettled } from './checks.ts';

async function openScene(page: Page, trapped: '1' | 'two' | 'bare') {
  await page.goto(`/layout.html?as=player&p1=1&trapped=${trapped}`);
  await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
  await openTab(page, 'Scene');
  await expect(page.locator('.notice-tile--trap')).toHaveCount(trapped === 'two' ? 2 : 1);
  await page.evaluate(() => document.fonts.ready);
  await waitForSettled(page, 'the alert');
}
async function checked(page: Page, name: string, within?: string) {
  await page.screenshot({ path: `test-results/layout-screens/trap-alert-${name}.png` });
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page, within)).toEqual([]);
}
/** How many lines these words of the tile's second line take, read from their own text. */
const linesOf = (page: Page, words: RegExp) =>
  page.locator('.notice-tile__did').first().evaluate((e, source) => {
    const text = e.firstChild as Text;
    const found = new RegExp(source).exec(text.data)!;
    const range = document.createRange();
    range.setStart(text, found.index);
    range.setEnd(text, found.index + found[0].length);
    return new Set([...range.getClientRects()].map((r) => Math.round(r.top))).size;
  }, words.source);

for (const width of [1180, 375] as const) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`the trap's alert (${width} px, ${scheme})`, () => {
      test.use({ viewport: { width, height: width === 375 ? 812 : 820 }, colorScheme: scheme, reducedMotion: 'reduce' });

      // Purpose (97-P36, 97-Q17): the tile as the frame draws it, first on the page, a tap over all of it.
      test('one caught character', async ({ page }) => {
        await openScene(page, '1');
        await checked(page, `${width}-${scheme}`, '.players-notices');
        const tile = (await page.locator('.notice-tile--trap').boundingBox())!;
        expect(tile.height).toBeGreaterThanOrEqual(44);
        const area = (await page.locator('.players-notices').boundingBox())!;
        expect(Math.abs(tile.width - area.width)).toBeLessThanOrEqual(1);
        expect(await linesOf(page, /4\sdamage/)).toBe(1);
        expect(await linesOf(page, /3\sturns/)).toBe(1);
      });

      // Purpose (reading 9; messy data): two alerts, the second for a character with a long name, whole on the tile.
      test('two caught characters', async ({ page }) => {
        await openScene(page, 'two');
        await checked(page, `two-${width}-${scheme}`, '.players-notices');
        const cut = await page.locator('.notice-tile__title, .notice-tile__did').evaluateAll((els) => els.filter((e) => e.scrollWidth > e.clientWidth + 1).map((e) => e.textContent));
        expect(cut).toEqual([]);
      });

      // Purpose: nothing done, one line, still a full tap.
      test('caught, and nothing more', async ({ page }) => {
        await openScene(page, 'bare');
        await checked(page, `bare-${width}-${scheme}`, '.players-notices');
        await expect(page.locator('.notice-tile__did')).toHaveCount(0);
        expect((await page.locator('.notice-tile--trap').boundingBox())!.height).toBeGreaterThanOrEqual(44);
      });

      // Purpose (SB14, 97-P23): put away, the menu's row has the pit and both lines.
      test('found again under Notices', async ({ page }) => {
        await openScene(page, '1');
        await page.locator('.notice-tile--trap').click();
        await expect(page.locator('.notice-tile--trap')).toHaveCount(0);
        await page.locator('.top-row').getByRole('button', { name: /^Notices/ }).click();
        const menu = page.getByRole('dialog', { name: 'Notifications' });
        await expect(menu.getByText('You fell for a trap! Be more careful.')).toBeVisible();
        await checked(page, `menu-${width}-${scheme}`, '[role="dialog"]');
      });
    });
  }
}
