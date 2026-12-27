// LU13 (#1090; the level-up loop, Seam 4; page 86, docs/design/mockups/december/86-foes-xp-and-last-share-out.html,
// approved 2026-12-11, option A): in a real browser on the layout page's P1 character. Its Foes' XP pop-up is the XP tab
// of Resolve encounter since #1679: resolveEncounter.spec.ts. On the new Player tab the last share-out stands in the
// level tile's Experience pop-up (ptb-26, ptb-27; 99-P25).
// What it checks, in plain words:
//   * The last share-out (86-C1 to C4, P2, P3; `&partyXp=1&lastShare=1`): the row "Your share, day 14, in Brindle, +77"
//     over the party's own part, whose "Last share-out" line has the day and place; also while the party has nothing
//     to share out (86-C2); a tap opens where-from (86-C3); with messy data (86-C4) a seven-digit share and a long day
//     and place fit;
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

/** The Experience pop-up, from the level tile. */
async function openExperience(page: Page, query: string) {
  await page.goto(`/layout.html?as=player&new=player&p1=1&${query}`);
  await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
  const tile = page.locator('.player-page__level .level-tile');
  await expect(tile).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  await tile.click();
  const pop = page.getByRole('dialog', { name: 'Experience' });
  await expect(pop).toBeVisible();
  return pop;
}

for (const size of SIZES) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`LU13 Last share-out (${size.name}, ${size.width} px, ${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme, reducedMotion: 'reduce' });
      const shot = (name: string) => `test-results/layout-screens/${name}-${size.width}-${scheme}.png`;

      // Purpose (86-C1, P2; lu-37): "Your share, day 14, in Brindle, +77", 44 px, its chevron, over the party's part.
      test('the share’s row over the party’s part', async ({ page }) => {
        const pop = await openExperience(page, 'partyXp=1&lastShare=1');
        const party = pop.getByRole('region', { name: 'The party' });
        const row = pop.getByRole('button', { name: 'Your share, day 14, in Brindle, +77' });
        await expect(row.locator('.list-row__chevron')).toHaveCount(1);
        await expect(party).toContainText('Last share-out');
        await expect(party).toContainText('Day 14, in Brindle');
        const at = (await row.boundingBox())!;
        expect(at.height).toBeGreaterThanOrEqual(44);
        expect(at.y + at.height).toBeLessThanOrEqual((await party.boundingBox())!.y);
        await page.screenshot({ path: shot('86-C1-last-share-out-row') });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });

      // Purpose (86-C2, C3, P3): with nothing of the party's to share out the row is there too; its tap opens where-from.
      test('the share with nothing left to share out, and where-from', async ({ page }) => {
        const experience = await openExperience(page, 'lastShare=1');
        await expect(experience.getByRole('button', { name: /^Not shared out yet/ })).toHaveCount(0);
        await page.screenshot({ path: shot('86-C2-only-last-share-out') });
        await experience.getByRole('button', { name: 'Your share, day 14, in Brindle, +77' }).click();
        const pop = page.getByRole('dialog', { name: /’s? 77 XP$/ });
        await expect(pop.getByRole('table', { name: /share$/ })).toBeVisible();
        await page.screenshot({ path: shot('86-C3-where-from') });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });

      // Purpose (86-C4): a seven-digit share and a long day and place fit the row with nothing cut off.
      test('the share with messy data', async ({ page }) => {
        const pop = await openExperience(page, 'partyXp=messy&lastShare=messy');
        const row = pop.getByRole('button', { name: 'Your share, 3 Reedmonth, spring, in Brindle-under-the-Long-Reed-Marches, +1,248,820' });
        await expect(row).toBeVisible();
        expect(await row.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
        await page.screenshot({ path: shot('86-C4-messy') });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });
    });
  }
}
