// The GM's place page in a dungeon (DT6, #952; frame 82-1 of december/82, approved 2026-12-10), in a real browser on
// the layout page's invented harbour (`?as=gm&placePage=spot&session=running&check=none&dungeon=1`, `&dungeon=long` for a room
// named in 45 letters; src/testing/layoutHarness.tsx). What it checks, in plain words:
//   1. The card: the encounter check ("Every 2 turns", "1 in 8" with the d8's glyph; #1133 B, G6) beside the turn
//      ("Dungeon, turn 1", the feet left this turn, "120 of 120 ft left", Familiar ground), then Knowledge and Area Rules, Start encounter naming the room's
//      creature ("Start encounter: Bog lurker ×3"), Hidden here, then "From the book" with "Read aloud." and the words.
//   2. The right column (two columns): the map first where there is one, then Player Actions beside Waiting for you,
//      their tops level; the marching order across ("Front → Rear").
//   3. The 45-letter name breaks only between words and nothing runs past the card.
//   4. Everywhere: nothing runs past the screen, no target under 44 px, nothing too small (layoutProblems), no serious
//      accessibility problem; at 1180 × 820 and 375 px, light and dark.
// Named pictures go to test-results/layout-screens for sitting C.
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

const SIZES = [
  { name: 'tablet', width: 1180, height: 820 },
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
  await expect(page.locator('.place-page__card').getByText('Every 2 turns')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Start encounter: Bog lurker ×3' })).toBeVisible();
  await expect(page.getByText('Player Actions').first()).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

for (const size of SIZES) {
  for (const scheme of SCHEMES) {
    test.describe(`the GM's place page in a dungeon (${size.name}, ${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme, reducedMotion: 'reduce' });

      // Purposes 1, 2 and 4 (82-1): the card's tiles in order, the right column, the marching order across.
      test('82-1: the turn, the buttons, From the book, Player Actions beside Waiting for you', async ({ page }) => {
        await openPage(page, '1');
        const card = page.locator('.place-page__card');
        const check = card.locator('.dungeon-check');
        await expect(check).toContainText('Encounter check');
        await expect(check).toContainText('1 in 8');
        await expect(check).not.toContainText('Next on');
        await expect(check.locator('.die-glyph--d8')).toHaveCount(1);
        const turn = card.locator('.gm-turn');
        await expect(turn).toContainText('Dungeon, turn 1');
        // The turn's distance from the setting's speed, as the feet left this turn (#957: nothing moved yet, so all of
        // it), and the Familiar ground switch (82-1; review of #973, Important 2).
        await expect(turn).toContainText('120 of 120 ft left');
        await expect(turn.getByRole('switch', { name: 'Familiar ground' })).toBeVisible();
        // The rules button reads as 82-1 writes it (sitting C of PR 973, 12 Dec).
        await expect(card.getByRole('button', { name: 'Area Rules' })).toBeVisible(); // words: names
        const book = card.locator('.dungeon-book');
        await expect(book).toContainText('Read aloud.');
        await expect(book).toContainText('The corridor runs east from the gate hall.');
        const order = [check, turn, card.getByRole('button', { name: 'Knowledge' }), card.getByRole('button', { name: 'Hidden here' }), book];
        for (let i = 1; i < order.length; i++) expect((await box(order[i]!)).y).toBeGreaterThan((await box(order[i - 1]!)).y - 1);
        // Each row's buttons stand one height, the tallest's (Francis, 2026-12-17, on #1133 B's pictures): Knowledge,
        // Area Rules and a two-line Start encounter; the rule's icon button and Move on in the head.
        const threeHeights = await card.locator('.place-page__pair--three > button').evaluateAll((els) => els.map((el) => Math.round(el.getBoundingClientRect().height)));
        expect(threeHeights.length).toBe(3);
        if (size.width >= 600) expect(new Set(threeHeights).size, `Knowledge, Area Rules, Start encounter: ${threeHeights}`).toBe(1);
        else expect(threeHeights[0]).toBe(threeHeights[1]);
        const headHeights = await page.locator('.place-page__head-actions button').evaluateAll((els) => els.map((el) => Math.round(el.getBoundingClientRect().height)));
        // A phone has Move on in its bar above the tabs, not in the head.
        if (size.width >= 600) {
          expect(headHeights.length).toBeGreaterThanOrEqual(2);
          expect(new Set(headHeights).size, `the head's buttons: ${headHeights}`).toBe(1);
        }
        // The check and the turn side by side on a tablet; each across on a phone.
        if (size.width >= 600) expect(Math.abs((await box(check)).y - (await box(turn)).y)).toBeLessThan(2);
        const row = page.getByRole('group', { name: 'This turn' });
        const actions = row.locator('.gm-turn-actions');
        const waiting = row.getByRole('region', { name: 'Waiting for you' });
        await expect(actions).toBeVisible();
        // A phone leaves an empty "Waiting for you" out (T8a); from 600 px it stands beside Player Actions.
        if (size.width >= 600) {
          await expect(waiting).toBeVisible();
          expect(Math.abs((await box(actions)).y - (await box(waiting)).y)).toBeLessThan(2);
        } else await expect(waiting).toHaveCount(0);
        await expect(page.locator('.marching--across')).toHaveCount(1);
        await expect(page.locator('.marching__direction')).toContainText('Rear');
        await page.screenshot({ path: `test-results/layout-screens/82-1-dungeon-place-${size.name}-${scheme}.png`, fullPage: true });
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
