// The GM's place page in tiles outside a dungeon (LA7, #903; ruling la-8; frames 79-9 B, 79-10 C and 79-10 P-place of
// december/79, approved 2026-12-09), in a real browser on the layout page's invented harbour
// (`?as=gm&placePage=spot&session=running`; src/testing/layoutHarness.tsx). What it checks, in plain words:
//   1. The card in 79-9 B's order: the name with Move on, "From the book, for the GM" across (a place with no pieces
//      keeps the book's words, fx3-10), Checks here beside the turn (the mode's name over "Turn 1"; on a phone each
//      across), Knowledge and Rules as one group of equal buttons, the foot.
//   2. The right column (92-1, notices-for-the-gm, #1334): the map first where there is one, then the party across
//      ("N here", who is hurt), no Waiting for you; on a phone the same, after the card.
//   3. The states: no map with pieces (the pieces under the buttons, Start encounter 8 px under them), no pieces,
//      nothing waiting, something waiting (still no Waiting for you, the party across, Move on the accent: 92-1's
//      pictures, also at 1440), nobody hurt (no line), no count
//      (a day-by-day mode: no turn tile, Checks here across), a split party (the party tile counts this group), Checks
//      here static (no switch of the place's own), the day view's one column on a tablet, a phone's head and book's
//      tile at the top of its screen.
//   Also 79-9 B's measures: the book's tile and the check 12 px apart in one grid, the book's small muted label, the
//   turn's 24 px figure, Checks here outlined while it holds the switch, Knowledge and Rules 12 px under the tiles, the
//   card's static tiles a ground apart from the card's (the tile's --surface in light, --bar-track in dark).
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

// The colour a token resolves to on this page, as a computed background (rgb(...)), to compare with a tile's ground.
const tokenColour = (page: Page, token: string) =>
  page.evaluate((name) => {
    const probe = document.createElement('div');
    probe.style.background = `var(${name})`;
    document.body.append(probe);
    const colour = getComputedStyle(probe).backgroundColor;
    probe.remove();
    return colour;
  }, token);

// The card's static tiles' ground: the tile's own --surface in light, --bar-track in dark only (review fixes 3).
const staticGround = (scheme: string) => (scheme === 'dark' ? '--bar-track' : '--surface');

async function openPage(page: Page, extra = '') {
  // The map's picture, served as mapParts.spec.ts serves it, so the map card draws (review of #1280, round 2, Important 3).
  await page.route('https://files.example/**', (route) => route.fulfill({ path: 'src/gallery/invented-harbour-map.svg', contentType: 'image/svg+xml' }));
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

      // Purposes 1, 2 and 4 (79-9 B, 79-10 C, 79-10 P-place; 92-1): the tiles in order, the party across, no Waiting for you.
      test('79-9 B: the book across, the check beside the turn, the buttons as one group, the party across', async ({ page }) => {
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
        // The place card's own Rules button, not a tab: the open-tab rule's name match is a false positive here.
        // eslint-disable-next-line tome/layout-open-tab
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
        // 79-9 B's measures (review of #1280, Important 4 and 7): the book's tile and the check in one grid, 12 px apart;
        // the book's heading the tile's small muted label; "Turn 1" at 24 px; Checks here outlined while it holds the switch.
        const gap = (await box(checks)).y - ((await box(book)).y + (await box(book)).height);
        expect(Math.abs(gap - 12)).toBeLessThan(1.5);
        const heading = await book.locator('.book-text__heading').evaluate((el) => {
          const s = getComputedStyle(el);
          return { size: s.fontSize, weight: s.fontWeight, colour: s.color };
        });
        const label = await turn.locator('.tile__label').evaluate((el) => getComputedStyle(el).color);
        expect(heading).toEqual({ size: '14px', weight: '400', colour: label });
        expect(await turn.locator('.tile__figure').evaluate((el) => getComputedStyle(el).fontSize)).toBe('24px');
        await expect(checks).toHaveClass(/tile--outlined/);
        // Knowledge and Rules 12 px under the tiles (review of #1280, round 2, Important 5).
        const tiles = await box(page.locator('.place-page__card-tiles'));
        const below = (await box(page.locator('.place-page__book-actions'))).y - (tiles.y + tiles.height);
        expect(Math.abs(below - 12)).toBeLessThan(1.5);
        // The card's static tiles stand on a ground apart from the card's, in light and dark (round 2, Important 2):
        // the tile's own --surface in light, --bar-track in dark only (review fixes 3; review 4, nit 1).
        const ground = (l: Locator) => l.evaluate((el) => getComputedStyle(el).backgroundColor);
        const expected = await tokenColour(page, staticGround(scheme));
        expect(await ground(turn)).toBe(expected);
        expect(await ground(book)).toBe(expected);
        expect(await ground(turn)).not.toBe(await ground(card));
        expect(await ground(book)).not.toBe(await ground(card));
        // The map draws its picture (round 2, Important 3); a phone has the map's button instead (S13).
        if (size.width >= 600) await expect(page.locator('.map-card img').first()).toBeVisible();
        // The map first, then the party across the column; no Waiting for you (92-1).
        const party = page.locator('.place-page__party-tile');
        await expect(party).toContainText('Party');
        await expect(party).toContainText(/\d+ here/);
        await expect(page.getByRole('region', { name: 'Waiting for you' })).toHaveCount(0);
        const map = page.locator('.map-card').first();
        const across = await box(page.locator('.place-page__side-tiles'));
        expect(Math.abs((await box(party)).width - across.width)).toBeLessThan(2);
        if (size.width >= 600) {
          expect((await box(party)).y).toBeGreaterThan((await box(map)).y);
          // Two columns: the party in the right column, beside the card.
          expect((await box(party)).x).toBeGreaterThan((await box(card)).x + (await box(card)).width - 1);
        } else {
          // A phone: after the card, across.
          expect((await box(party)).y).toBeGreaterThan((await box(card)).y + (await box(card)).height - 1);
          expect((await box(party)).width).toBeGreaterThan(size.width / 2);
        }
        await page.screenshot({ path: `test-results/layout-screens/903-place-tiles-${size.name}-${scheme}.png`, fullPage: true });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });

      // Purpose 3: no map, with pieces; the pieces stand under the buttons, and the right column starts with the party.
      test('no map, with pieces: the pieces under the buttons, the party first on the right', async ({ page }) => {
        await openPage(page);
        await expect(page.locator('.map-card')).toHaveCount(0);
        const pieces = page.locator('.place-page__pieces');
        await expect(pieces).toBeVisible();
        await expect(page.locator('.place-page__turn-tile')).toContainText('Turn 1');
        // Both read in one go, polled until the card settles: measured one after the other, a part drawn above them in
        // between (WebKit, Home One's rerun on ffbc6ded) moved Knowledge down after the pieces were measured.
        const piecesUnder = () =>
          page.evaluate(() => {
            const list = document.querySelector('.place-page__pieces')?.getBoundingClientRect();
            const knowledge = [...document.querySelectorAll('button')].find((b) => b.textContent?.trim() === 'Knowledge' || b.getAttribute('aria-label') === 'Knowledge')?.getBoundingClientRect();
            return !!list && !!knowledge && list.y > knowledge.y;
          });
        await expect.poll(piecesUnder).toBe(true);
        await page.screenshot({ path: `test-results/layout-screens/903-place-tiles-pieces-${size.name}-${scheme}.png`, fullPage: true });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });

      // Purpose 3 (92-1; notices-for-the-gm, "Move on"): with something waiting (a player's ask) the page is as with
      // nothing: no Waiting for you, the party across, and Move on keeps the accent; the ask is counted by Notices
      // (on the Menu bar, and on a phone in its top row, #1336). The picture is 92-1's.
      test('something waiting: no Waiting for you, the party across, Move on the accent', async ({ page }) => {
        await openPage(page, '&map=added&asks=1');
        await expect(page.getByRole('region', { name: 'Waiting for you' })).toHaveCount(0);
        await expect(page.locator('.place-page__waiting-cell')).toHaveCount(0);
        const party = await box(page.locator('.place-page__party-tile'));
        const grid = await box(page.locator('.place-page__side-tiles'));
        expect(Math.abs(party.width - grid.width)).toBeLessThan(2);
        await expect(page.locator('.place-page__move').first()).toHaveClass(/button-primary/);
        await expect(page.getByRole('button', { name: /^Notices, [1-9]\d* waiting$/ })).toBeVisible();
        await page.screenshot({ path: `test-results/layout-screens/92-1-place-page-${size.name}-${scheme}.png`, fullPage: true });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });

      // Purpose 1 (79-9 B; review of #1280, Important 7 and nit 4): with someone to meet (`&ids=1`: a ferryman and bog
      // lurkers at the jetty), Start encounter stands 8 px under Knowledge and Rules, before the pieces.
      test('Start encounter 8 px under Knowledge and Rules', async ({ page }) => {
        await openPage(page, '&ids=1');
        const meet = page.locator('.place-page__meet').getByRole('button', { name: 'Start encounter' });
        await expect(meet).toBeVisible();
        const group = await box(page.locator('.place-page__book-actions > .button-group'));
        expect(Math.abs((await box(meet)).y - (group.y + group.height) - 8)).toBeLessThan(1.5);
        expect((await box(page.locator('.place-page__pieces'))).y).toBeGreaterThan((await box(meet)).y);
        await meet.scrollIntoViewIfNeeded();
        await page.screenshot({ path: `test-results/layout-screens/903-place-tiles-meet-${size.name}-${scheme}.png` });
        expect(await layoutProblems(page)).toEqual([]);
      });

      // Purpose 3 (review of #1280, Important 6): nobody hurt; the party tile has its label and count, no line.
      test('nobody hurt: the party tile with no line', async ({ page }) => {
        await openPage(page, '&map=added&bare=1&hurt=none');
        const party = page.locator('.place-page__party-tile');
        await expect(party.locator('.tile__figure')).toHaveText(/\d+ here/);
        await expect(party.locator('.tile__line')).toHaveCount(0);
        await page.screenshot({ path: `test-results/layout-screens/903-place-tiles-unhurt-${size.name}-${scheme}.png`, fullPage: true });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });

      // Purpose 3 (review of #1280, Important 6; round 2, Important 1): a mode that goes day by day (outdoors, its band
      // reading "day 1"): no turn tile, and Checks here goes across with no empty space where the turn would be.
      test('day by day: no turn tile, Checks here across', async ({ page }) => {
        await openPage(page, '&bare=1&daylight=1&outdoors=1');
        await expect(page.locator('.scene-band__heading')).toContainText('Walking the fen, day 1');
        const checks = page.locator('.place-page__checks-tile');
        await expect(checks).toBeVisible();
        await expect(page.locator('.place-page__turn-tile')).toHaveCount(0);
        const grid = await box(page.locator('.place-page__card-tiles'));
        expect(Math.abs((await box(checks)).width - grid.width)).toBeLessThan(2);
        await page.screenshot({ path: `test-results/layout-screens/903-place-tiles-nocount-${size.name}-${scheme}.png`, fullPage: true });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });

      // Purpose 3 (review of #1280, round 2, Important 6): a place with no switch of its own (the setting's check only,
      // a walk's "Wandering things"): Checks here is a static tile, not outlined.
      test('Checks here static: no switch of the place’s own', async ({ page }) => {
        await openPage(page, '&map=added&bare=1&check=none&daylight=1&outdoors=1&walkCheck=1');
        await expect(page.locator('.place-page__checks-tile')).toContainText('Wandering things');
        const checks = page.locator('.place-page__checks-tile');
        await expect(checks).toBeVisible();
        await expect(checks.getByRole('switch')).toHaveCount(0);
        await expect(checks).not.toHaveClass(/tile--outlined/);
        const checksGround = await checks.evaluate((el) => getComputedStyle(el).backgroundColor);
        expect(checksGround).toBe(await tokenColour(page, staticGround(scheme)));
        expect(checksGround).not.toBe(await page.locator('.place-page__card').evaluate((el) => getComputedStyle(el).backgroundColor));
        await page.screenshot({ path: `test-results/layout-screens/903-place-tiles-static-${size.name}-${scheme}.png`, fullPage: true });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });

      // Purpose 3 (review of #1280, round 2, Important 6): a phone's screen with the card at its top, as the GM reads
      // it: the head and the book's tile whole above the fixed Move on bar (a full-page picture draws the bar over them).
      if (size.width < 600)
        test('a phone, the card at the top: the head and the book’s tile above the bar', async ({ page }) => {
          await openPage(page, '&map=added&bare=1');
          await page.locator('.place-page__card').evaluate((el) => el.scrollIntoView({ block: 'start' }));
          const bar = await box(page.locator('.place-page__bar'));
          const book = await box(page.locator('.place-page__book-tile'));
          const name = await box(page.locator('.place-page__name'));
          expect(name.y).toBeGreaterThanOrEqual(0);
          expect(book.y + book.height).toBeLessThanOrEqual(bar.y + 1);
          await page.screenshot({ path: `test-results/layout-screens/903-place-tiles-top-${size.name}-${scheme}.png` });
          expect(await layoutProblems(page)).toEqual([]);
        });

      // Purpose 3 (review of #1280, round 2, Important 6): a wilderness day on a tablet: the place page in one column
      // beside the day's controls, the card first (no Waiting for you before it since #1334), then the map and the party.
      if (size.width >= 600)
        test('the day view on a tablet: one column, the card first', async ({ page }) => {
          await openPage(page, '&map=added&bare=1&daylight=1&outdoors=1&travel=1');
          const card = await box(page.locator('.place-page__card'));
          const party = await box(page.locator('.place-page__party-tile'));
          await expect(page.getByRole('region', { name: 'Waiting for you' })).toHaveCount(0);
          await expect(page.locator('.place-page--two')).toHaveCount(0);
          expect(party.y).toBeGreaterThan(card.y + card.height - 1);
          await page.screenshot({ path: `test-results/layout-screens/903-place-tiles-day-${size.name}-${scheme}.png`, fullPage: true });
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
