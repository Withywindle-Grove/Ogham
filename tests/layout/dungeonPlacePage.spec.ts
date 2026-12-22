// The GM's place page in a dungeon (DT6, #952; frame 82-1 of december/82, approved 2026-12-10), in a real browser on
// the layout page's invented harbour (`?as=gm&placePage=spot&session=running&check=none&dungeon=1`, `&dungeon=long` for a room
// named in 45 letters; src/testing/layoutHarness.tsx). What it checks, in plain words:
//   1. The card: the turn ("Dungeon, turn 1", the feet left this turn, "120 of 120 ft left" (#957), Familiar ground),
//      across the card's whole width (gpp-9; picture gpp-9-dungeon-turn-across-*), with no encounter check tile (pp93-1, gpp-2: the check is in Rules), then Hidden here, then "From the book" with
//      "Read aloud." and the words, then the pieces, then the foot row (GP3, #1387; 93-22): Knowledge, Area Rules and
//      Start encounter naming the room's creature ("Start encounter: Bog lurker ×3"), one group of equal widths, the list
//      where a word does not fit (B19).
//   2. The right column (two columns): the map first where there is one, then Player Actions across, with no Waiting for
//      you beside it (92-1, notices-for-the-gm, #1334); the marching order across ("Front → Rear").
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
  await expect(page.locator('.place-page__card .gm-turn')).toContainText('120 of 120 ft left');
  await expect(page.getByRole('button', { name: 'Start encounter: Bog lurker ×3' })).toBeVisible();
  await expect(page.getByText('Player Actions').first()).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

for (const size of SIZES) {
  for (const scheme of SCHEMES) {
    test.describe(`the GM's place page in a dungeon (${size.name}, ${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme, reducedMotion: 'reduce' });

      // Purposes 1, 2 and 4 (82-1; 92-1; pp93-1): the card's tiles in order with no encounter check tile, the right
      // column, the marching order across.
      test('82-1: the turn with no check tile, the buttons, From the book, Player Actions across', async ({ page }) => {
        await openPage(page, '1');
        const card = page.locator('.place-page__card');
        await expect(card.getByText('Encounter check')).toHaveCount(0);
        await expect(card.getByText('1 in 8')).toHaveCount(0);
        const turn = card.locator('.gm-turn');
        await expect(turn).toContainText('Dungeon, turn 1');
        // The turn's distance from the setting's speed, as the feet left this turn (#957: nothing moved yet, so all of
        // it), and the Familiar ground switch (82-1; review of #973, Important 2).
        await expect(turn).toContainText('120 of 120 ft left');
        await expect(turn.getByRole('switch', { name: 'Familiar ground' })).toBeVisible();
        // gpp-9 (Francis, sitting C, 19 Dec): the turn tile with Familiar ground runs across the card's whole width, not
        // half: as wide as its row (the tile grid "The turn"), at every width.
        const turnRow = card.getByRole('group', { name: 'The turn' });
        expect(Math.abs((await box(turn)).width - (await box(turnRow)).width)).toBeLessThan(2);
        await turnRow.screenshot({ path: `test-results/layout-screens/gpp-9-dungeon-turn-across-${size.name}-${scheme}.png` });
        // The rules button reads as 82-1 writes it (sitting C of PR 973, 12 Dec).
        await expect(card.getByRole('button', { name: 'Area Rules' })).toBeVisible(); // words: names
        const book = card.locator('.dungeon-book');
        await expect(book).toContainText('Read aloud.');
        await expect(book).toContainText('The corridor runs east from the gate hall.');
        // Knowledge, Area Rules and Start encounter in the foot row after the pieces (GP3, #1387; 93-22).
        const knowledge = card.getByRole('button', { name: 'Knowledge' });
        const order = [turn, card.getByRole('button', { name: 'Hidden here' }), book, card.locator('.place-page__pieces'), knowledge];
        for (let i = 1; i < order.length; i++) expect((await box(order[i]!)).y).toBeGreaterThan((await box(order[i - 1]!)).y - 1);
        // The foot row is one button group of equal widths (la-4); a word that does not fit its third turns it into the
        // list (B19), never a cut or an overflow. In a row its buttons stand one height, the tallest's; the book button
        // (where the room has book text) and Move on in the head.
        // The `has` locator is read inside each group, so it starts from the page, not the card.
        const group = card.locator('.button-group', { has: page.getByRole('button', { name: 'Knowledge' }) });
        const three = await group.locator('> button').evaluateAll((els) => els.map((el) => ({ w: Math.round(el.getBoundingClientRect().width), h: Math.round(el.getBoundingClientRect().height), cut: el.scrollWidth > el.clientWidth + 1 })));
        expect(three.map((b) => b.w).length).toBe(3);
        expect(new Set(three.map((b) => b.w)).size, `Knowledge, Area Rules, Start encounter widths: ${three.map((b) => b.w)}`).toBe(1);
        for (const b of three) expect(b.h).toBeGreaterThanOrEqual(44);
        expect(three.filter((b) => b.cut)).toEqual([]);
        if (!(await group.getAttribute('class'))!.includes('button-group--list')) expect(new Set(three.map((b) => b.h)).size, `heights: ${three.map((b) => b.h)}`).toBe(1);
        const headHeights = await page.locator('.place-page__head-actions button').evaluateAll((els) => els.map((el) => Math.round(el.getBoundingClientRect().height)));
        // A phone has Move on in its bar above the tabs, not in the head.
        if (size.width >= 600) {
          expect(headHeights.length).toBeGreaterThanOrEqual(1);
          expect(new Set(headHeights).size, `the head's buttons: ${headHeights}`).toBe(1);
        }
        const row = page.getByRole('group', { name: 'This turn' });
        const actions = row.locator('.gm-turn-actions');
        await expect(actions).toBeVisible();
        // No "Waiting for you" at any width (92-1): Player Actions takes the row across.
        await expect(page.getByRole('region', { name: 'Waiting for you' })).toHaveCount(0);
        expect(Math.abs((await box(actions)).width - (await box(row)).width)).toBeLessThan(2);
        await expect(page.locator('.marching--across')).toHaveCount(1);
        await expect(page.locator('.marching__direction')).toContainText('Rear');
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
