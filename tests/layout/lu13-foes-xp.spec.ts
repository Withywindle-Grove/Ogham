// LU13 (#1090; the level-up loop, Seam 4; page 86, docs/design/mockups/december/86-foes-xp-and-last-share-out.html,
// approved 2026-12-11, option A): in a real browser on the layout page's P1 character. Its Foes' XP pop-up is the XP tab
// of Resolve encounter since #1679: resolveEncounter.spec.ts.
// What it checks, in plain words:
//   * Last share-out (86-C1 to C4, P2, P3): under Party XP in the level block (`&partyXp=1&lastShare=1`) the row
//     "Last share-out, +77" with "Day 14, in Brindle" under it; alone while Party XP is 0 (86-C2); a tap opens
//     where-from (86-C3); with messy data (86-C4) a seven-digit share and a long day and place fit;
//   * nothing scrolls sideways, every tap is 44 px and 8 px apart, and axe finds no serious problem, at 1180 × 820, the
//     PC (1440) and 375, light and dark.
// It saves pictures in test-results/layout-screens for sitting C to set beside page 86's frames.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

const SIZES = [
  { name: 'tablet', width: 1180, height: 820 },
  { name: 'PC', width: 1440, height: 900 },
  { name: 'phone', width: 375, height: 812 },
] as const;

async function openPlayer(page: Page, query: string) {
  await page.goto(`/layout.html?as=player&p1=1&${query}`);
  await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
  await expect(page.locator('.player-level')).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

for (const size of SIZES) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`LU13 Last share-out (${size.name}, ${size.width} px, ${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme, reducedMotion: 'reduce' });
      const shot = (name: string) => `test-results/layout-screens/${name}-${size.width}-${scheme}.png`;

      // Purpose (86-C1, P2; lu-37): under Party XP, "Last share-out, +77" with its day and place, 44 px, its chevron.
      test('the Last share-out row under Party XP', async ({ page }) => {
        await openPlayer(page, 'partyXp=1&lastShare=1');
        const level = page.locator('.player-level');
        const party = level.getByRole('button', { name: 'Party XP 55: open the sources' });
        const row = level.getByRole('button', { name: 'Last share-out, plus 77: where it came from' });
        await expect(row).toContainText('Last share-out, +77');
        await expect(row).toContainText('Day 14, in Brindle');
        await expect(row.locator('.list-row__chevron')).toHaveCount(1);
        expect((await row.boundingBox())!.height).toBeGreaterThanOrEqual(44);
        expect((await row.boundingBox())!.y).toBeGreaterThan((await party.boundingBox())!.y);
        await row.scrollIntoViewIfNeeded();
        await page.screenshot({ path: shot('86-C1-last-share-out-row') });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });

      // Purpose (86-C2, C3, P3): with Party XP at 0 the row stands alone; its tap opens where-from.
      test('Last share-out alone, and where-from', async ({ page }) => {
        await openPlayer(page, 'lastShare=1');
        const level = page.locator('.player-level');
        await expect(level.getByRole('button', { name: /^Party XP/ })).toHaveCount(0);
        const row = level.getByRole('button', { name: 'Last share-out, plus 77: where it came from' });
        await row.scrollIntoViewIfNeeded();
        await page.screenshot({ path: shot('86-C2-only-last-share-out') });
        await row.click();
        const pop = page.getByRole('dialog', { name: /’s? 77 XP$/ });
        await expect(pop.getByRole('table', { name: /share$/ })).toBeVisible();
        await page.screenshot({ path: shot('86-C3-where-from') });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });

      // Purpose (86-C4): a seven-digit share and a long day and place fit the row with nothing cut off.
      test('Last share-out with messy data', async ({ page }) => {
        await openPlayer(page, 'partyXp=messy&lastShare=messy');
        const row = page.locator('.player-level').getByRole('button', { name: 'Last share-out, plus 1,248,820: where it came from' });
        await expect(row).toContainText('3 Reedmonth, spring, in Brindle-under-the-Long-Reed-Marches');
        await row.scrollIntoViewIfNeeded();
        await page.screenshot({ path: shot('86-C4-messy') });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });
    });
  }
}
