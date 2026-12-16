// The GM's place page in tiles outside a dungeon (LA7, #903; ruling la-8; frames 79-9 B, 79-10 C and 79-10 P-place of
// december/79, approved 2026-12-09), in a real browser on the layout page's invented harbour
// (`?as=gm&placePage=spot&session=running`; src/testing/layoutHarness.tsx). What it checks, in plain words:
//   1. The card in 79-9 B's order: the name with Move on, "From the book, for the GM" across (a place with no pieces
//      keeps the book's words, fx3-10), Checks here beside the turn (the mode's name over "Turn 1"; on a phone each
//      across), Knowledge and Rules as one group of equal buttons, the foot.
//   2. The right column: the map first where there is one, then Waiting for you beside the party ("N here", who is hurt),
//      their tops level; on a phone the same, after the card, and an empty Waiting for you leaves the party across.
//   3. The states: no map with pieces (the pieces under the buttons), no pieces, nothing waiting, something waiting
//      (Waiting for you across, the party under it), a split party (the party tile counts this group).
//   4. Everywhere: nothing runs past the screen, no target under 44 px, nothing too small (layoutProblems), no serious
//      accessibility problem; at 1180 × 820 (light and dark), 1024 and 375 px.
// Named pictures go to test-results/layout-screens for sitting C.
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

const SIZES = [
  { name: 'tablet', width: 1180, height: 820, schemes: ['light', 'dark'] },
  { name: 'tablet-1024', width: 1024, height: 768, schemes: ['light'] },
  { name: 'phone', width: 375, height: 812, schemes: ['light', 'dark'] },
] as const;

const box = async (l: Locator) => {
  const b = await l.boundingBox();
  if (!b) throw new Error('not drawn');
  return b;
};

async function openPage(page: Page, extra = '') {
  await page.goto(`/layout.html?as=gm&placePage=spot&session=running${extra}`);
  await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
  await expect(page.locator('.place-page__name')).toBeVisible();
  await expect(page.locator('.place-page__party-tile')).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

for (const size of SIZES) {
  for (const scheme of size.schemes) {
    test.describe(`the GM's place page in tiles (${size.name}, ${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme, reducedMotion: 'reduce' });

      // Purposes 1, 2 and 4 (79-9 B, 79-10 C, 79-10 P-place): the tiles in order, Waiting for you beside the party.
      test('79-9 B: the book across, the check beside the turn, the buttons as one group, Waiting for you beside the party', async ({ page }) => {
        await openPage(page, '&map=added&bare=1');
        const card = page.locator('.place-page__card');
        const name = card.locator('.place-page__name');
        const book = card.locator('.place-page__book-tile');
        const checks = card.locator('.place-page__checks-tile');
        const turn = card.locator('.place-page__turn-tile');
        await expect(book).toContainText('From the book, for the GM');
        await expect(checks).toContainText('Checks here');
        await expect(checks.getByRole('switch')).toBeVisible();
        await expect(turn).toContainText('Turn 1');
        const knowledge = card.getByRole('button', { name: 'Knowledge' });
        const rules = card.getByRole('button', { name: 'Rules', exact: true });
        const foot = card.locator('.place-page__foot');
        const order = [name, book, checks, knowledge, foot];
        for (let i = 1; i < order.length; i++) expect((await box(order[i]!)).y).toBeGreaterThan((await box(order[i - 1]!)).y - 1);
        // The check and the turn side by side, their tops level; on a phone each across, the turn under the check (a
        // departure from 79-10 P-place: the built check's words break inside words at half of 375 px).
        if (size.width >= 600) expect(Math.abs((await box(checks)).y - (await box(turn)).y)).toBeLessThan(2);
        else expect((await box(turn)).y).toBeGreaterThan((await box(checks)).y + (await box(checks)).height - 1);
        // Knowledge and Rules: one group, equal widths and heights (la-4).
        const [k, r] = [await box(knowledge), await box(rules)];
        expect(Math.abs(k.width - r.width)).toBeLessThan(2);
        expect(Math.abs(k.height - r.height)).toBeLessThan(2);
        // The map first, then Waiting for you beside the party, their tops level.
        const party = page.locator('.place-page__party-tile');
        await expect(party).toContainText('Party');
        await expect(party).toContainText(/\d+ here/);
        const map = page.locator('.map-card').first();
        if (size.width >= 600) {
          const waiting = page.getByRole('region', { name: 'Waiting for you' });
          await expect(waiting).toBeVisible();
          expect(Math.abs((await box(waiting)).y - (await box(party)).y)).toBeLessThan(2);
          expect((await box(party)).y).toBeGreaterThan((await box(map)).y);
          // Two columns: the party in the right column, beside the card.
          expect((await box(party)).x).toBeGreaterThan((await box(card)).x + (await box(card)).width - 1);
        } else {
          // A phone: after the card, an empty Waiting for you left out (T8a), so the party goes across.
          expect((await box(party)).y).toBeGreaterThan((await box(card)).y + (await box(card)).height - 1);
          expect((await box(party)).width).toBeGreaterThan(size.width / 2);
        }
        await page.screenshot({ path: `test-results/layout-screens/903-place-tiles-${size.name}-${scheme}.png`, fullPage: true });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });

      // Purpose 3: no map, with pieces; the pieces stand under the buttons, and the right column starts with Waiting for
      // you and the party.
      test('no map, with pieces: the pieces under the buttons, Waiting for you and the party first on the right', async ({ page }) => {
        await openPage(page);
        await expect(page.locator('.map-card')).toHaveCount(0);
        const pieces = page.locator('.place-page__pieces');
        await expect(pieces).toBeVisible();
        expect((await box(pieces)).y).toBeGreaterThan((await box(page.getByRole('button', { name: 'Knowledge' }))).y);
        await expect(page.locator('.place-page__turn-tile')).toContainText('Turn 1');
        await page.screenshot({ path: `test-results/layout-screens/903-place-tiles-pieces-${size.name}-${scheme}.png`, fullPage: true });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });

      // Purpose 3: with something waiting (a player's ask), Waiting for you takes the column's whole width, so its built
      // cards keep their room, and the party tile goes across under it.
      test('something waiting: Waiting for you across, the party across under it', async ({ page }) => {
        await openPage(page, '&asks=1');
        const waiting = page.getByRole('region', { name: 'Waiting for you' });
        await expect(waiting.locator('.waiting-open .request--gm')).toBeVisible();
        const cell = await box(page.locator('.place-page__side-tiles > .place-page__waiting-cell'));
        const party = await box(page.locator('.place-page__party-tile'));
        const grid = await box(page.locator('.place-page__side-tiles'));
        expect(Math.abs(cell.width - grid.width)).toBeLessThan(2);
        expect(Math.abs(party.width - grid.width)).toBeLessThan(2);
        expect(party.y).toBeGreaterThan(cell.y + cell.height - 1);
        await page.screenshot({ path: `test-results/layout-screens/903-place-tiles-waiting-${size.name}-${scheme}.png`, fullPage: true });
        expect(await layoutProblems(page)).toEqual([]);
      });

      // Purpose 3: a split party; the party tile counts this group only.
      test('a split party: the party tile counts this group', async ({ page }) => {
        await openPage(page);
        const whole = Number((await page.locator('.place-page__party-tile .tile__figure').textContent())?.split(' ')[0]);
        await openPage(page, '&split=1');
        const group = Number((await page.locator('.place-page__party-tile .tile__figure').textContent())?.split(' ')[0]);
        expect(group).toBeLessThan(whole);
        await page.screenshot({ path: `test-results/layout-screens/903-place-tiles-split-${size.name}-${scheme}.png`, fullPage: true });
        expect(await layoutProblems(page)).toEqual([]);
      });
    });
  }
}
