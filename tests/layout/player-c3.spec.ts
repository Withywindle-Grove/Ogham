// dec-13 C3 (docs/plans/dec-13-the-player-screen.md; ps-8, ps-10; frame P1 and P2, approved ps-9 2026-11-14): the level
// block on the Player screen's left, and every score box one size, on the shared P1-like character
// (`layout.html?as=player&p1=1`, src/testing/layoutP1Character.ts, Brannoch Fenward).
// Also: the experience sits under the title, in the level's tile on a tablet as on a phone (79-11, la-5).
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';

const SIZES = [
  { name: 'tablet', width: 1180, height: 820 },
  { name: 'phone', width: 375, height: 812 },
] as const;

async function openPlayer(page: Page) {
  await page.goto('/layout.html?as=player&p1=1');
  // The P1 character's campaign row opens the Player screen, as ruleHeading.spec.ts opens it.
  await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
  await expect(page.locator('.player-level')).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

for (const size of SIZES) {
  test(`the level block reads as frame P1 draws it, and every score box is one size (${size.name}, ${size.width} px)`, async ({ page }) => {
    await page.setViewportSize({ width: size.width, height: size.height });
    await openPlayer(page);

    // The level block: one row, the class beside the level, the experience, its bar and the company; no chevron, and
    // the tap stays (tfr-2, C6; page M1, approved 2026-11-19).
    const level = page.locator('.player-level');
    await expect(level).toBeVisible();
    const row = level.getByRole('button', { name: /, level \d+.*: how it's worked out$/ });
    await expect(row).toBeVisible();
    await expect(row.locator('.list-row__chevron')).toHaveCount(0);
    // Only that row: a skill's row on the same tab keeps its chevron (tfr-2; the local review of #1068).
    await expect(page.getByRole('region', { name: 'Skills' }).locator('.list-row__chevron').first()).toBeVisible();
    // A 44 px target at least (t44-1).
    const box = await row.boundingBox();
    expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
    // It sits on the left in its own tile, beside the light (79-11, la-5), above At hand and Details.
    const tile = (await page.locator('.player-tiles__level').boundingBox())!;
    expect(await page.locator('.player-tiles__level .player-level').count()).toBe(1);
    const details = (await page.locator('.player__pane--play [aria-label^="Details"]').first().boundingBox())!;
    expect(details.y).toBeGreaterThanOrEqual(tile.y + tile.height - 0.5);

    // Every score box one size (ps-10), with or without a modifier under its number.
    const sizes = await page.evaluate(() =>
      Array.from(document.querySelectorAll<HTMLElement>('.score-row .stat-tile')).map((t) => {
        const r = t.getBoundingClientRect();
        return `${Math.round(r.width)}x${Math.round(r.height)}`;
      }),
    );
    expect(sizes.length).toBe(6);
    expect(new Set(sizes).size).toBe(1);

    // The Saves row reads five tiles, as P1 draws five (the P1 character's own five; the lead, 2026-11-15).
    await expect(page.locator('.save-tiles .stat-tile')).toHaveCount(5);

    // No accent on this screen from this row (the frames draw none).
    expect(await level.locator('.button-primary, [data-accent]').count()).toBe(0);
  });
}

// Purpose: the experience sits under the title, with the bar under them and the company under the bar: on a phone (frame
// P2), and on a tablet too, now the level block is a tile half the column wide (79-11, la-5; frame P1's one line was
// the lead's ruling of 2026-11-15, for a column-wide block).
for (const size of [
  { ...SIZES[0], inline: false },
  { ...SIZES[1], inline: false },
]) {
  test(`the experience is ${size.inline ? "on the title's line" : 'under the title'} (${size.name}, ${size.width} px)`, async ({ page }) => {
    await page.setViewportSize({ width: size.width, height: size.height });
    await openPlayer(page);
    const level = page.locator('.player-level');
    const title = (await level.locator('.list-row__title').boundingBox())!;
    const xp = (await level.locator('.player-level__line').first().boundingBox())!;
    const bar = (await level.locator('.player-level__bar').boundingBox())!;
    const company = (await level.locator('.player-level__company').boundingBox())!;
    if (size.inline) {
      // One line: the experience starts after the title ends and their boxes share the line.
      expect(xp.x).toBeGreaterThanOrEqual(title.x + title.width);
      expect(xp.y).toBeLessThan(title.y + title.height);
      expect(xp.y + xp.height).toBeGreaterThan(title.y);
    } else {
      // Stacked: the experience starts under the title, at its left edge.
      expect(xp.y).toBeGreaterThanOrEqual(title.y + title.height - 1);
      expect(Math.abs(xp.x - title.x)).toBeLessThanOrEqual(1);
    }
    // Either way the bar is under the words and the company under the bar, all inside the screen.
    expect(bar.y).toBeGreaterThanOrEqual(Math.max(title.y + title.height, xp.y + xp.height) - 1);
    expect(company.y).toBeGreaterThanOrEqual(bar.y + bar.height - 1);
    for (const b of [title, xp, bar, company]) expect(b.x + b.width).toBeLessThanOrEqual(size.width);
  });
}
