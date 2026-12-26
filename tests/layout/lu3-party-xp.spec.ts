// LU3 (#826; the level-up loop, Seam 4; frames 75-A1 and 75-A2 of docs/design/mockups/december/75-level-up-loop-sitting-a.html,
// approved 2026-12-08): the party's XP and its book pop-up, on the shared P1-like character
// (`layout.html?as=player&new=player&p1=1&partyXp=1`, src/testing/layoutHarness.tsx). On the new Player tab its row is
// "Not shared out yet" in the level tile's Experience pop-up (ptb-26, ptb-27; 99-P25). Tablet 1180 × 820, the PC
// 1440 × 900 and a phone 375 × 812, light and dark; `partyXp=messy`: 99,999 XP and long names.
// It saves pictures in test-results/layout-screens for sitting C to set beside 75-A1 and 75-A2; not compared pixel by pixel.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

type Scheme = 'light' | 'dark';

const SIZES = [
  { name: 'tablet', width: 1180, height: 820 },
  { name: 'pc', width: 1440, height: 900 },
  { name: 'phone', width: 375, height: 812 },
] as const;

/** The Experience pop-up, from the level tile. */
async function openExperience(page: Page, width: number, height: number, scheme: Scheme, flag: '1' | 'messy') {
  if (scheme === 'dark') await page.addInitScript(() => localStorage.setItem('grimoire.theme', 'dark'));
  await page.setViewportSize({ width, height });
  await page.goto(`/layout.html?as=player&new=player&p1=1&partyXp=${flag}`);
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
    // Purpose (75-A1, lu-1): under the character's own experience, the party's row "Not shared out yet, 55" with its
    // chevron, 44 px tall, and no accent; the screen passes the layout and accessibility checks.
    test(`the party's XP row (${size.name} ${size.width}, ${scheme})`, async ({ page }) => {
      const experience = await openExperience(page, size.width, size.height, scheme, '1');
      const row = experience.getByRole('region', { name: 'The party' }).getByRole('button', { name: 'Not shared out yet, 55' });
      await expect(row).toBeVisible();
      await expect(row.locator('.list-row__chevron')).toHaveCount(1);
      const at = (await row.boundingBox())!;
      expect(at.height).toBeGreaterThanOrEqual(44);
      expect(at.y).toBeGreaterThan((await experience.getByText('3,400 of 6,000').boundingBox())!.y);
      expect(await experience.locator('.button-primary').count()).toBe(0);
      await page.screenshot({ path: `test-results/layout-screens/75-A1-party-xp-${size.width}-${scheme}.png` });
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page)).toEqual([]);
    });

    // Purpose (75-A2, as redrawn 17 Dec; #1330 D6): the tap opens the book pop-up: its words, the sources' table with
    // the sum in bold, the treasure not counted yet, the pack's words, its page behind ⓘ (44 px) as the ⓘ's name, and
    // ✕ (44 px) closing it.
    test(`the Party XP pop-up (${size.name} ${size.width}, ${scheme})`, async ({ page }) => {
      const experience = await openExperience(page, size.width, size.height, scheme, '1');
      await experience.getByRole('button', { name: 'Not shared out yet, 55' }).click();
      const pop = page.getByRole('dialog', { name: 'Party XP' });
      await expect(pop).toBeVisible();
      const table = pop.getByRole('table', { name: 'Party XP by source' });
      await expect(table.getByRole('row')).toHaveCount(4);
      await expect(table.locator('.book-table__marked')).toContainText('All');
      await expect(pop.getByText('Not counted yet: Silver chalice. Treasure counts once, when it reaches a settlement.')).toBeVisible();
      await expect(pop.locator('.party-xp__rule')).toHaveCSS('font-style', 'italic');
      await expect(pop.getByText(/p\. 31/)).toHaveCount(0);
      const source = pop.getByRole('button', { name: /^From your setting: .*p\. 31$/ });
      await expect(source).toBeVisible();
      expect((await source.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
      const close = pop.getByRole('button', { name: 'Close', exact: true });
      expect((await close.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
      await page.screenshot({ path: `test-results/layout-screens/75-A2-party-xp-sources-${size.width}-${scheme}.png` });
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page)).toEqual([]);
      await close.click();
      await expect(pop).toBeHidden();
    });
  }

  // Purpose (messy data): 99,999 XP and long names fit the row and the pop-up with nothing past its box.
  test(`the party's XP row and pop-up with messy data (${size.name} ${size.width})`, async ({ page }) => {
    const experience = await openExperience(page, size.width, size.height, 'light', 'messy');
    const row = experience.getByRole('button', { name: 'Not shared out yet, 99,999' });
    await expect(row).toBeVisible();
    expect(await layoutProblems(page)).toEqual([]);
    await row.click();
    const pop = page.getByRole('dialog', { name: 'Party XP' });
    await expect(pop.getByRole('table', { name: 'Party XP by source' })).toContainText('99,999');
    await page.screenshot({ path: `test-results/layout-screens/75-A2-party-xp-messy-${size.width}-light.png` });
    expect(await layoutProblems(page)).toEqual([]);
    expect(await accessibilityProblems(page)).toEqual([]);
  });
}
