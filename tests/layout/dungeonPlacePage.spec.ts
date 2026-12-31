// The GM's place page in a dungeon (DT6, #952; frame 82-1 of december/82, approved 2026-12-10), in a real browser on
// the layout page's invented harbour (`?as=gm&placePage=spot&session=running&check=none&dungeon=1`, `&dungeon=long` for a room
// named in 45 letters; src/testing/layoutHarness.tsx). What it checks, in plain words:
//   1. The card: the book's words, the read-aloud text first (#1671), the creature's box under it; no Hidden here (#2364),
//      no Start encounter (the Encounter tile's, #1678) and no encounter check tile (pp93-1,
//      gpp-2; the Encounters switch is on Region's Rules, #1680), and Knowledge and Rules are the Region sheet's (#1742).
//   2. No turn tile, feet left or Familiar ground on the page (tsr-55, #2454: they stand on the GM's map), no Player
//      Actions (pts-1, #1693) and no Waiting for you (92-1, notices-for-the-gm, #1334); one marching order (one file
//      since #1656).
//   3. The 45-letter name breaks only between words and nothing runs past the card.
//   4. Everywhere: nothing runs past the screen, no target under 44 px, nothing too small (layoutProblems), no serious
//      accessibility problem; at 1180 × 820, 1440 × 900 and 375 px, light and dark.
// Named pictures go to test-results/layout-screens for sitting C.
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

const SIZES = [
  { name: 'tablet', width: 1180, height: 820 },
  { name: 'PC', width: 1440, height: 900 },
  { name: 'phone', width: 375, height: 812 },
] as const;
const SCHEMES = ['light', 'dark'] as const;

const box = async (l: Locator) => {
  const b = await l.boundingBox();
  if (!b) throw new Error('not drawn');
  return b;
};

async function openPage(page: Page, flag: '1' | 'long') {
  await page.goto(`/layout.html?as=gm&placePage=spot&session=running&check=none&dungeon=${flag}`);
  await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
  await expect(page.locator('.place-page__name')).toBeVisible();
  // The creature's box comes with the page's reads: wait for it, so the pictures show it whole.
  await expect(page.locator('.book-rows__box--danger')).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

for (const size of SIZES) {
  for (const scheme of SCHEMES) {
    test.describe(`the GM's place page in a dungeon (${size.name}, ${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme, reducedMotion: 'reduce' });

      // Purposes 1, 2 and 4 (82-1; 92-1; pp93-1; #1693; tsr-55): the card's parts in order with no encounter check tile, no
      // turn tile and no Player Actions, the marching order.
      test('82-1: the read-aloud text, no Start encounter, no turn tile, no Player Actions', async ({ page }) => {
        await openPage(page, '1');
        const card = page.locator('.place-page__card');
        await expect(card.getByText('Encounter check')).toHaveCount(0);
        await expect(card.getByText('1 in 8')).toHaveCount(0);
        await expect(page.getByText(/ft left|ft a turn|Familiar ground/)).toHaveCount(0);
        const aloud = card.locator('.book-rows').getByText('The corridor runs east from the gate hall.');
        const danger = card.locator('.book-rows__box--danger');
        await expect(danger).toContainText('Three grey humps in the water, breathing.');
        // Start encounter is the Encounter tile's (#1678); Knowledge and Rules are behind Region (#1669).
        await expect(card.getByRole('button', { name: /^Start encounter/ })).toHaveCount(0);
        for (const name of ['Knowledge', 'Rules', 'Area Rules']) await expect(card.getByRole('button', { name, exact: true })).toHaveCount(0); // words: names
        expect((await box(danger)).y).toBeGreaterThan((await box(aloud)).y - 1);
        // No Player Actions (pts-1) and no "Waiting for you" at any width (92-1).
        await expect(page.getByRole('group', { name: 'This turn' })).toHaveCount(0);
        await expect(page.getByText('Player Actions')).toHaveCount(0);
        await expect(page.getByRole('region', { name: 'Waiting for you' })).toHaveCount(0);
        await expect(page.getByRole('list', { name: 'Marching order, front to back' })).toHaveCount(1);
        await page.screenshot({ path: `test-results/layout-screens/92-1-dungeon-place-${size.name}-${scheme}.png`, fullPage: true });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });

      // Purpose 3: a room named in 45 letters wraps between words, inside the card.
      test('a 45-letter room name wraps inside the card', async ({ page }) => {
        await openPage(page, 'long');
        const name = page.locator('.place-page__name');
        await expect(name).toContainText('The Flooded Gatehouses of the Drowned Wardens');
        const card = await box(page.locator('.place-page__card'));
        const n = await box(name);
        expect(n.x + n.width).toBeLessThanOrEqual(card.x + card.width + 1);
        await page.screenshot({ path: `test-results/layout-screens/82-1-dungeon-place-long-${size.name}-${scheme}.png`, fullPage: true });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });
    });
  }
}
