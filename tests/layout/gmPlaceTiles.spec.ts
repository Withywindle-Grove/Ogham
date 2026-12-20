// The GM's place page in tiles outside a dungeon (LA7, #903; ruling la-8; frames 79-9 B, 79-10 C and 79-10 P-place of
// december/79, approved 2026-12-09), in a real browser on the layout page's invented harbour
// (`?as=gm&placePage=spot&session=running`; src/testing/layoutHarness.tsx). What it checks, in plain words:
//   1. The card's top as 93-22 draws it (pp93-1; GP2, #1386): the name with the book button (the scroll icon, the
//      height of Move on) at Move on's left, and no rule icon; no Checks here, no turn tile and no book fold, so no tiles
//      in the card; Knowledge and Rules as one group of equal buttons at the card's foot, above Notes (GP3, #1387).
//      On a phone (93-P8) the book button
//      stands in the foot's bar at Move on's right, the same height.
//   2. Book mode (93-16): a tap on the book button presses it (the Selected look) and shows the book's text in place of
//      the place rows; Knowledge, Rules and Notes stay; a second tap brings the rows back.
//   3. The right column (92-1, notices-for-the-gm, #1334; pp93-1, 93-22, GP4 #1388): the Caller tile first, at the
//      left, half the column, then the map where there is one; no Party tile and no Waiting for you; on a phone the
//      Caller tile after the card, across.
//   4. The states: no map with pieces (the buttons under the pieces, Start encounter the third of their row), no pieces,
//      nothing waiting, something waiting (still no Waiting for you, the Caller tile first, Move on the accent: 92-1's
//      pictures, also at 1440), a day-by-day mode and a walk with its own check (still no Checks here), a split party
//      (the Caller tile on the first group's page only), the day view's one column on a tablet, a phone's head at the
//      top of its screen.
//   5. Everywhere: nothing runs past the screen, no target under 44 px, nothing too small (layoutProblems), no serious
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

async function openPage(page: Page, extra = '') {
  // The map's picture, served as mapParts.spec.ts serves it, so the map card draws (review of #1280, round 2, Important 3).
  await page.route('https://files.example/**', (route) => route.fulfill({ path: 'src/gallery/invented-harbour-map.svg', contentType: 'image/svg+xml' }));
  await page.goto(`/layout.html?as=gm&placePage=spot&session=running${extra}`);
  await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
  await expect(page.locator('.place-page__name')).toBeVisible();
  await expect(page.locator('.caller-tile')).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

for (const size of SIZES) {
  for (const scheme of size.schemes) {
    test.describe(`the GM's place page in tiles (${size.name}, ${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme, reducedMotion: 'reduce' });

      // Purposes 1, 3 and 5 (93-22, 93-P8; 92-1): the card's top with the book button beside Move on and no tiles, the
      // buttons as one group, the Caller tile first in the right column, no Party tile, no Waiting for you.
      test('93-22: the book button beside Move on, no Checks here, no turn tile, the buttons as one group, the Caller tile first', async ({ page }) => {
        await openPage(page, '&map=added&bare=1');
        const card = page.locator('.place-page__card');
        const name = card.locator('.place-page__name');
        const bookButton = page.getByRole('button', { name: 'From the book', exact: true });
        const move = page.getByRole('button', { name: 'Move on' });
        await expect(bookButton).toBeVisible();
        await expect(bookButton).toHaveAttribute('aria-pressed', 'false');
        await expect(card.getByText('Checks here')).toHaveCount(0);
        await expect(card.getByText('From the book, for the GM')).toHaveCount(0);
        await expect(card.locator('.tile-grid')).toHaveCount(0);
        await expect(card.getByText(/^Turn \d/)).toHaveCount(0);
        const knowledge = card.getByRole('button', { name: 'Knowledge' });
        // The place card's own Rules button, not a tab: the open-tab rule's name match is a false positive here.
        // eslint-disable-next-line tome/layout-open-tab
        const rules = card.getByRole('button', { name: 'Rules', exact: true });
        // Knowledge and Rules in the foot row, straight above Notes (GP3, #1387; 93-22).
        const notes = card.locator('.place-page__notes');
        const order = [name, knowledge, notes];
        for (let i = 1; i < order.length; i++) expect((await box(order[i]!)).y).toBeGreaterThan((await box(order[i - 1]!)).y - 1);
        // The book button the height of Move on (pp93-1, round 2, ruling 1), an icon button no wider than it is tall and
        // a full tap wide (93-16 draws it a little narrower than tall): at Move on's left in the head (93-16), at its
        // right in a phone's bar (93-P8); no rule icon beside it (ruling 2).
        const [b, m] = [await box(bookButton), await box(move)];
        expect(Math.abs(b.height - m.height)).toBeLessThan(1.5);
        expect(b.width).toBeGreaterThanOrEqual(44);
        expect(b.width).toBeLessThanOrEqual(b.height + 0.5);
        if (size.width >= 600) expect(b.x + b.width).toBeLessThanOrEqual(m.x + 1);
        else {
          expect(b.x).toBeGreaterThanOrEqual(m.x + m.width - 1);
          await expect(page.locator('.place-page__bar').getByRole('button')).toHaveCount(2);
        }
        await expect(page.locator('.place-rule-buttons')).toHaveCount(0);
        // Knowledge and Rules: one group, equal widths and heights (la-4).
        const [k, r] = [await box(knowledge), await box(rules)];
        expect(Math.abs(k.width - r.width)).toBeLessThan(2);
        expect(Math.abs(k.height - r.height)).toBeLessThan(2);
        // The map draws its picture (round 2, Important 3); a phone has the map's button instead (S13).
        if (size.width >= 600) await expect(page.locator('.map-card img').first()).toBeVisible();
        // The Caller tile first, then the map; no Party tile and no Waiting for you (93-22; 92-1).
        const caller = page.locator('.caller-tile');
        await expect(caller.getByRole('button', { name: /^Caller: .+\. Change the caller$/ })).toBeVisible();
        await expect(page.getByText(/^\d+ here$/)).toHaveCount(0);
        await expect(page.getByRole('region', { name: 'Waiting for you' })).toHaveCount(0);
        const across = await box(page.locator('.place-page__side-tiles'));
        if (size.width >= 600) {
          const map = page.locator('.map-card').first();
          expect((await box(map)).y).toBeGreaterThan((await box(caller)).y);
          // Two columns: the Caller tile at the left of the right column, half its width, beside the card.
          expect((await box(caller)).x).toBeGreaterThan((await box(card)).x + (await box(card)).width - 1);
          expect(Math.abs((await box(caller)).x - across.x)).toBeLessThan(1.5);
          expect((await box(caller)).width).toBeLessThan(across.width / 2 + 1);
        } else {
          // A phone: after the card, across (93-P8).
          expect((await box(caller)).y).toBeGreaterThan((await box(card)).y + (await box(card)).height - 1);
          expect(Math.abs((await box(caller)).width - across.width)).toBeLessThan(2);
        }
        await page.screenshot({ path: `test-results/layout-screens/93-22-place-top-${size.name}-${scheme}.png`, fullPage: true });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });

      // Purpose 2 (93-16; stories 19 to 22): book mode on the jetty with its pieces: pressed in the Selected look, the
      // book's text in place of the place rows, Knowledge, Rules and Notes still there; a second tap brings the rows back.
      test('93-16: book mode, the book’s text in place of the rows, then the rows again', async ({ page }) => {
        await openPage(page);
        const bookButton = page.getByRole('button', { name: 'From the book', exact: true });
        const pieces = page.locator('.place-page__pieces');
        await expect(pieces).toBeVisible();
        const plain = await bookButton.evaluate((el) => getComputedStyle(el).backgroundColor);
        await bookButton.click();
        await expect(bookButton).toHaveAttribute('aria-pressed', 'true');
        const text = page.getByRole('region', { name: 'From the book', exact: true });
        await expect(text).toContainText('The fourth mooring ring is new iron');
        await expect(pieces).toHaveCount(0);
        await expect(page.getByRole('button', { name: 'Knowledge' })).toBeVisible();
        await expect(page.getByRole('button', { name: 'Notes' })).toBeAttached();
        // The Selected look (tf-4): the --selected wash, unlike the plain button's own fill.
        const pressed = await bookButton.evaluate((el) => getComputedStyle(el).backgroundColor);
        expect(pressed).toBe(await tokenColour(page, '--selected'));
        expect(pressed).not.toBe(plain);
        // The text stands where the rows stood: above the foot row's buttons and Notes (GP3, #1387; 93-22).
        expect((await box(text)).y).toBeLessThan((await box(page.getByRole('button', { name: 'Knowledge' }))).y);
        if (size.width >= 600) await page.screenshot({ path: `test-results/layout-screens/93-16-book-mode-${size.name}-${scheme}.png`, fullPage: true });
        else {
          await text.evaluate((el) => el.scrollIntoView({ block: 'start' }));
          await page.screenshot({ path: `test-results/layout-screens/93-P8-book-mode-${size.name}-${scheme}.png` });
        }
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
        await bookButton.click();
        await expect(bookButton).toHaveAttribute('aria-pressed', 'false');
        await expect(pieces).toBeVisible();
        await expect(text).toHaveCount(0);
      });

      // Purpose 4 (GP3, #1387; 93-22): no map, with pieces; the foot row's buttons stand under the pieces, and the right
      // column starts with the Caller tile.
      test('no map, with pieces: the buttons under the pieces, the Caller tile first on the right', async ({ page }) => {
        await openPage(page);
        await expect(page.locator('.map-card')).toHaveCount(0);
        const pieces = page.locator('.place-page__pieces');
        await expect(pieces).toBeVisible();
        // Both read in one go, polled until the card settles: measured one after the other, a part drawn above them in
        // between (WebKit, Home One's rerun on ffbc6ded) moved Knowledge down after the pieces were measured.
        const buttonsUnder = () =>
          page.evaluate(() => {
            const list = document.querySelector('.place-page__pieces')?.getBoundingClientRect();
            const knowledge = [...document.querySelectorAll('button')].find((b) => b.textContent?.trim() === 'Knowledge' || b.getAttribute('aria-label') === 'Knowledge')?.getBoundingClientRect();
            return !!list && !!knowledge && knowledge.y >= list.y + list.height - 0.5;
          });
        await expect.poll(buttonsUnder).toBe(true);
        await page.screenshot({ path: `test-results/layout-screens/903-place-tiles-pieces-${size.name}-${scheme}.png`, fullPage: true });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });

      // Purpose 4 (92-1; notices-for-the-gm, "Move on"): with something waiting (a player's ask) the page is as with
      // nothing: no Waiting for you, the Caller tile first, and Move on keeps the accent; the ask is counted by Notices
      // (on the Menu bar, and on a phone in its top row, #1336). The picture is 92-1's.
      test('something waiting: no Waiting for you, the Caller tile first, Move on the accent', async ({ page }) => {
        await openPage(page, '&map=added&asks=1');
        await expect(page.getByRole('region', { name: 'Waiting for you' })).toHaveCount(0);
        await expect(page.locator('.place-page__waiting-cell')).toHaveCount(0);
        // The Caller tile at the grid's top left: both read in one go, polled until the page settles. Measured one after
        // the other, the page moved 24 px between the two reads on a phone (Windows WebKit, Home One's run on e3202b5c),
        // where both stand at the same place once it has settled (Chromium: 16, 1214 each).
        const callerFirst = () =>
          page.evaluate(() => {
            const caller = document.querySelector('.caller-tile')?.getBoundingClientRect();
            const grid = document.querySelector('.place-page__side-tiles')?.getBoundingClientRect();
            return !!caller && !!grid ? Math.max(Math.abs(caller.x - grid.x), Math.abs(caller.y - grid.y)) : Infinity;
          });
        await expect.poll(callerFirst).toBeLessThan(1.5);
        await expect(page.locator('.place-page__move').first()).toHaveClass(/button-primary/);
        await expect(page.getByRole('button', { name: /^Notices, [1-9]\d* waiting$/ })).toBeVisible();
        await page.screenshot({ path: `test-results/layout-screens/92-1-place-page-${size.name}-${scheme}.png`, fullPage: true });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });

      // Purpose 4 (GP3, #1387; pp93-1; 93-22, 93-P8): with someone to meet (`&ids=1`: a ferryman and bog lurkers at the
      // jetty), Start encounter is the third of the foot row with Knowledge and Rules, after the pieces: one row of
      // equal widths at 1180 and on a PC, the list on a phone.
      test('Start encounter the third of the foot row, after the pieces', async ({ page }) => {
        await openPage(page, '&ids=1');
        const card = page.locator('.place-page__card');
        const meet = card.getByRole('button', { name: 'Start encounter' });
        await expect(meet).toBeVisible();
        // The `has` locator is read inside each group, so it starts from the page, not the card.
        const group = card.locator('.button-group', { has: page.getByRole('button', { name: 'Start encounter' }) });
        await expect(group.locator('> button')).toHaveText(['Knowledge', 'Rules', 'Start encounter']);
        const [k, m] = [await box(card.getByRole('button', { name: 'Knowledge' })), await box(meet)];
        expect(Math.abs(k.width - m.width)).toBeLessThan(1.5);
        // One row from 1180 (93-22); the list on a phone (93-P8). At 1024 no frame draws it: either, as the words fit.
        if (size.width >= 1180) expect(Math.abs(k.y - m.y)).toBeLessThan(1.5);
        else if (size.width < 600) expect(m.y).toBeGreaterThan(k.y);
        expect(k.y).toBeGreaterThan((await box(page.locator('.place-page__pieces'))).y);
        await meet.scrollIntoViewIfNeeded();
        await page.screenshot({ path: `test-results/layout-screens/903-place-tiles-meet-${size.name}-${scheme}.png` });
        expect(await layoutProblems(page)).toEqual([]);
      });

      // Purpose 4 (pp93-1; story 16): a mode that goes day by day (outdoors, its band reading "day 1") and a walk with a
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

      // Purpose 1 (93-P8): a phone's screen with the card at its top, as the GM reads it: the head whole above the fixed
      // bar, which holds Move on and the book button (a full-page picture draws the bar over them).
      if (size.width < 600)
        test('a phone, the card at the top: the head above the bar, Move on and the book button in it', async ({ page }) => {
          await openPage(page, '&map=added&bare=1');
          await page.locator('.place-page__card').evaluate((el) => el.scrollIntoView({ block: 'start' }));
          const bar = page.locator('.place-page__bar');
          const name = await box(page.locator('.place-page__name'));
          expect(name.y).toBeGreaterThanOrEqual(0);
          expect(name.y + name.height).toBeLessThanOrEqual((await box(bar)).y + 1);
          await expect(bar.getByRole('button', { name: 'Move on' })).toBeVisible();
          await expect(bar.getByRole('button', { name: 'From the book', exact: true })).toBeVisible();
          await page.screenshot({ path: `test-results/layout-screens/93-P8-place-foot-${size.name}-${scheme}.png` });
          expect(await layoutProblems(page)).toEqual([]);
        });

      // Purpose 4 (review of #1280, round 2, Important 6): a wilderness day on a tablet: the place page in one column
      // beside the day's controls, the card first (no Waiting for you before it since #1334), then the Caller tile (GP4,
      // #1388) and the map.
      if (size.width >= 600)
        test('the day view on a tablet: one column, the card first', async ({ page }) => {
          await openPage(page, '&map=added&bare=1&daylight=1&outdoors=1&travel=1');
          const card = await box(page.locator('.place-page__card'));
          const caller = await box(page.locator('.caller-tile'));
          await expect(page.getByRole('region', { name: 'Waiting for you' })).toHaveCount(0);
          await expect(page.locator('.place-page--two')).toHaveCount(0);
          expect(caller.y).toBeGreaterThan(card.y + card.height - 1);
          await page.screenshot({ path: `test-results/layout-screens/903-place-tiles-day-${size.name}-${scheme}.png`, fullPage: true });
          expect(await layoutProblems(page)).toEqual([]);
        });

      // Purpose 4 (GP4, #1388): a split party; the Caller tile stands on the first group's page only, as the banner did.
      test('a split party: the Caller tile on the first group’s page only', async ({ page }) => {
        await openPage(page, '&split=1');
        await expect(page.locator('.caller-tile')).toHaveCount(1);
        await page.screenshot({ path: `test-results/layout-screens/903-place-tiles-split-${size.name}-${scheme}.png`, fullPage: true });
        expect(await layoutProblems(page)).toEqual([]);
      });
    });
  }
}
