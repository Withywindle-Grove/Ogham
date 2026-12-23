// The GM's place page in a dungeon (DT6, #952; frame 82-1 of december/82, approved 2026-12-10), in a real browser on
// the layout page's invented harbour (`?as=gm&placePage=spot&session=running&check=none&dungeon=1`, `&dungeon=long` for a room
// named in 45 letters; src/testing/layoutHarness.tsx). What it checks, in plain words:
//   1. The card: Hidden here, then the book's words, the read-aloud text first (#1671), the creature's box under it, then
//      Start encounter naming the room's creature ("Start encounter: Bog lurker ×3"); no encounter check tile (pp93-1,
//      gpp-2: its switch comes back with #1680), and Knowledge and Rules are the Region sheet's (#1742).
//   2. Under the card (#1669): the turn ("Dungeon, turn 1", the feet left this turn, "120 of 120 ft left" (#957), Familiar
//      ground) across its whole width (gpp-9; picture gpp-9-dungeon-turn-across-*), then Player Actions across, with no
//      Waiting for you beside it (92-1, notices-for-the-gm, #1334); one marching order (one file since #1656).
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
  // The tiles and the creature's button come with the page's reads: wait for them, so the pictures show it whole.
  await expect(page.locator('.gm-turn')).toContainText('120 of 120 ft left');
  await expect(page.getByRole('button', { name: 'Start encounter: Bog lurker ×3' })).toBeVisible();
  await expect(page.getByText('Player Actions').first()).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

for (const size of SIZES) {
  for (const scheme of SCHEMES) {
    test.describe(`the GM's place page in a dungeon (${size.name}, ${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme, reducedMotion: 'reduce' });

      // Purposes 1, 2 and 4 (82-1; 92-1; pp93-1; #1669): the card's parts in order with no encounter check tile, the turn
      // and Player Actions under it, the marching order.
      test('82-1: Hidden here, the read-aloud text, Start encounter; the turn and Player Actions under the card', async ({ page }) => {
        await openPage(page, '1');
        const card = page.locator('.place-page__card');
        await expect(card.getByText('Encounter check')).toHaveCount(0);
        await expect(card.getByText('1 in 8')).toHaveCount(0);
        const turn = page.locator('.gm-turn');
        await expect(turn).toContainText('Dungeon, turn 1');
        // The turn's distance from the setting's speed, as the feet left this turn (#957: nothing moved yet, so all of
        // it), and the Familiar ground switch (82-1; review of #973, Important 2).
        await expect(turn).toContainText('120 of 120 ft left');
        await expect(turn.getByRole('switch', { name: 'Familiar ground' })).toBeVisible();
        // gpp-9 (Francis, sitting C, 19 Dec): the turn tile with Familiar ground runs across the card's whole width, not
        // half: as wide as its row (the tile grid "The turn"), at every width.
        const turnRow = page.getByRole('group', { name: 'The turn' });
        expect(Math.abs((await box(turn)).width - (await box(turnRow)).width)).toBeLessThan(2);
        await turnRow.screenshot({ path: `test-results/layout-screens/gpp-9-dungeon-turn-across-${size.name}-${scheme}.png` });
        const aloud = card.locator('.book-rows').getByText('The corridor runs east from the gate hall.');
        const danger = card.locator('.book-rows__box--danger');
        await expect(danger).toContainText('Three grey humps in the water, breathing.');
        // Start encounter after the words, whole and a 44 px tap; Knowledge and Rules are behind Region (#1669).
        const meet = card.getByRole('button', { name: 'Start encounter: Bog lurker ×3' });
        for (const name of ['Knowledge', 'Rules', 'Area Rules']) await expect(card.getByRole('button', { name, exact: true })).toHaveCount(0); // words: names
        const row = page.getByRole('group', { name: 'This turn' });
        const order = [card.getByRole('button', { name: 'Hidden here' }), aloud, danger, meet, turn, row];
        for (let i = 1; i < order.length; i++) expect((await box(order[i]!)).y).toBeGreaterThan((await box(order[i - 1]!)).y - 1);
        const cardBox = await box(card);
        expect((await box(turn)).y).toBeGreaterThanOrEqual(cardBox.y + cardBox.height);
        expect((await box(meet)).height).toBeGreaterThanOrEqual(44);
        expect(await meet.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
        const actions = row.locator('.gm-turn-actions');
        await expect(actions).toBeVisible();
        // No "Waiting for you" at any width (92-1): Player Actions takes the row across.
        await expect(page.getByRole('region', { name: 'Waiting for you' })).toHaveCount(0);
        expect(Math.abs((await box(actions)).width - (await box(row)).width)).toBeLessThan(2);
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
