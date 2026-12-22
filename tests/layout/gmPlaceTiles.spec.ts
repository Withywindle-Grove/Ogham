// The place's card on the GM's Scene page (LA7, #903; frame 79-9 B of december/79, approved 2026-12-09; 93-16 and 93-22
// of december/93, approved 2026-12-18; since #1669 beside the page's tiles, page 97), in a real browser on the layout
// page's invented harbour (`?as=gm&placePage=spot&session=running`; src/testing/layoutHarness.tsx). The page round it is
// gmScenePage.spec.ts's. What it checks, in plain words:
//   1. The card's top (pp93-1; GP2, #1386; #1671): the name alone, with no book button and no rule icon; no Checks here,
//      no turn tile, no book fold, and neither Move on, Knowledge nor Rules, which are tiles.
//   2. The words (#1671; scene-build SB3): the book's own text under the name, with no mode to switch and no Notes.
//   3. The states: something waiting (no Waiting for you, Move on the accent, Notices counts it), someone to meet (Start
//      encounter alone at the card's foot), a day-by-day mode and a walk with its own check (still no Checks here), the
//      day view (the day's controls under the card).
//   4. Everywhere: nothing runs past the screen, no target under 44 px, nothing too small (layoutProblems), no serious
//      accessibility problem; at 1180 × 820 and 1440 × 900 (light and dark), 1024 and 375 px.
// Named pictures go to test-results/layout-screens for sitting C.
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

const SIZES = [
  { name: 'tablet', width: 1180, height: 820, schemes: ['light', 'dark'] },
  { name: 'tablet-1024', width: 1024, height: 768, schemes: ['light'] },
  { name: 'PC', width: 1440, height: 900, schemes: ['light', 'dark'] },
  { name: 'phone', width: 375, height: 812, schemes: ['light', 'dark'] },
] as const;

const box = async (l: Locator) => {
  const b = await l.boundingBox();
  if (!b) throw new Error('not drawn');
  return b;
};

async function openPage(page: Page, extra = '') {
  // The map's picture, served as mapParts.spec.ts serves it, so the map tile draws (review of #1280, round 2, Important 3).
  await page.route('https://files.example/**', (route) => route.fulfill({ path: 'src/gallery/invented-harbour-map.svg', contentType: 'image/svg+xml' }));
  await page.goto(`/layout.html?as=gm&placePage=spot&session=running${extra}`);
  await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
  await expect(page.locator('.place-page__name')).toBeVisible();
  await expect(page.getByRole('button', { name: /^Caller: / })).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

for (const size of SIZES) {
  for (const scheme of size.schemes) {
    test.describe(`the place's card on the GM's Scene (${size.name}, ${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme, reducedMotion: 'reduce' });

      // Purposes 1, 2 and 4 (93-22; #1669; #1671): the card's top is the name alone, the book's words straight under it,
      // and none of the parts that are tiles now.
      test('93-22: the name alone over the book’s words, and no tile’s button on the card', async ({ page }) => {
        await openPage(page, '&map=added&bare=1');
        const card = page.locator('.place-page__card');
        await expect(card.getByRole('button', { name: 'From the book', exact: true })).toHaveCount(0);
        await expect(card.getByRole('button', { name: 'Notes' })).toHaveCount(0);
        const words = card.locator('.book-rows');
        await expect(words).toContainText('The fourth mooring ring is new iron');
        const head = await box(card.locator('.place-page__title-row'));
        expect((await box(words)).y).toBeGreaterThanOrEqual(head.y + head.height - 0.5);
        await expect(card.getByText('Checks here')).toHaveCount(0);
        await expect(card.getByText('From the book, for the GM')).toHaveCount(0);
        await expect(card.locator('.tile-grid')).toHaveCount(0);
        await expect(card.getByText(/^Turn \d/)).toHaveCount(0);
        for (const name of ['Move on', 'Knowledge', 'Rules']) await expect(card.getByRole('button', { name, exact: true })).toHaveCount(0);
        await expect(page.locator('.place-rule-buttons')).toHaveCount(0);
        await expect(page.locator('.map-tile img')).toBeVisible();
        await expect(page.getByText(/^\d+ here$/)).toHaveCount(0);
        await expect(page.getByRole('region', { name: 'Waiting for you' })).toHaveCount(0);
        await page.screenshot({ path: `test-results/layout-screens/93-22-place-top-${size.name}-${scheme}.png`, fullPage: true });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });

      // Purpose 3 (92-1; notices-for-the-gm, "Move on"): with something waiting (a player's ask) the page is as with
      // nothing: no Waiting for you, and Move on keeps the accent; the ask is counted by Notices (on the Menu bar, and on
      // a phone in its top row, #1336).
      test('something waiting: no Waiting for you, Move on the accent', async ({ page }) => {
        await openPage(page, '&map=added&asks=1');
        await expect(page.getByRole('region', { name: 'Waiting for you' })).toHaveCount(0);
        await expect(page.getByRole('button', { name: 'Move on' })).toHaveClass(/raised-tile--accent/);
        await expect(page.getByRole('button', { name: /^Notices, [1-9]\d* waiting$/ })).toBeVisible();
        await page.screenshot({ path: `test-results/layout-screens/92-1-place-page-${size.name}-${scheme}.png`, fullPage: true });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });

      // Purpose 3 (GP3, #1387; #1669): with someone to meet (`&ids=1`: a ferryman and bog lurkers at the jetty), Start
      // encounter stands alone at the card's foot, after the book's words.
      test('Start encounter alone at the card’s foot, after the words', async ({ page }) => {
        await openPage(page, '&ids=1');
        const card = page.locator('.place-page__card');
        const meet = card.getByRole('button', { name: 'Start encounter' });
        await expect(meet).toBeVisible();
        // The `has` locator is read inside each group, so it starts from the page, not the card.
        const group = card.locator('.button-group', { has: page.getByRole('button', { name: 'Start encounter' }) });
        await expect(group.locator('> button')).toHaveText(['Start encounter']);
        const words = await box(card.locator('.book-rows'));
        expect((await box(meet)).y).toBeGreaterThanOrEqual(words.y + words.height - 0.5);
        await meet.scrollIntoViewIfNeeded();
        await page.screenshot({ path: `test-results/layout-screens/903-place-tiles-meet-${size.name}-${scheme}.png` });
        expect(await layoutProblems(page)).toEqual([]);
      });

      // Purpose 3 (pp93-1; story 16): a mode that goes day by day (outdoors, its band reading "day 1") and a walk with a
      // check of its own (the setting's "Wandering things"): no turn tile and no Checks here either way.
      test('day by day, with the walk’s own check: no turn tile, no Checks here', async ({ page }) => {
        await openPage(page, '&map=added&bare=1&check=none&daylight=1&outdoors=1&walkCheck=1');
        await expect(page.locator('.scene-band__heading')).toContainText('Walking the fen, day 1');
        const card = page.locator('.place-page__card');
        await expect(card.getByText('Checks here')).toHaveCount(0);
        await expect(card.getByText('Wandering things')).toHaveCount(0);
        await expect(card.locator('.tile-grid')).toHaveCount(0);
        await page.screenshot({ path: `test-results/layout-screens/93-22-place-top-day-${size.name}-${scheme}.png`, fullPage: true });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });

      // Purpose 3 (SB2, "Layouts"; #1669): a wilderness day is the same page as any place, its controls under the card.
      test('the day view: the day’s controls under the card, in its column', async ({ page }) => {
        await openPage(page, '&map=added&bare=1&daylight=1&outdoors=1&travel=1');
        const [card, day] = [await box(page.locator('.place-page__card')), await box(page.getByRole('region', { name: "The party's travel" }))];
        expect(day.y).toBeGreaterThanOrEqual(card.y + card.height);
        expect(day.x + day.width).toBeLessThanOrEqual(card.x + card.width + 1);
        await page.screenshot({ path: `test-results/layout-screens/903-place-tiles-day-${size.name}-${scheme}.png`, fullPage: true });
        expect(await layoutProblems(page)).toEqual([]);
      });
    });
  }
}
