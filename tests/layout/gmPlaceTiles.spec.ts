// The place's card on the GM's Scene page (LA7, #903; frame 79-9 B of december/79, approved 2026-12-09; 93-16 and 93-22
// of december/93, approved 2026-12-18; since #1669 beside the page's tiles, page 97), in a real browser on the layout
// page's invented harbour (`?as=gm&placePage=spot&session=running`; src/testing/layoutHarness.tsx). The page round it is
// gmScenePage.spec.ts's. What it checks, in plain words:
//   1. The card's top (pp93-1; GP2, #1386): the name with the book button (the scroll icon) at its right, and no rule
//      icon; no Checks here, no turn tile, no book fold, and neither Move on, Knowledge nor Rules, which are tiles.
//   2. Book mode (93-16): a tap on the book button presses it (the Selected look) and shows the book's text in place of
//      the place rows; Notes stays; a second tap brings the rows back.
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

      // Purposes 1 and 4 (93-22; #1669): the card's top with the book button at the name's right, and none of the parts
      // that are tiles now.
      test('93-22: the name with the book button, and no tile’s button on the card', async ({ page }) => {
        await openPage(page, '&map=added&bare=1');
        const card = page.locator('.place-page__card');
        const bookButton = card.getByRole('button', { name: 'From the book', exact: true });
        await expect(bookButton).toBeVisible();
        await expect(bookButton).toHaveAttribute('aria-pressed', 'false');
        await expect(card.getByText('Checks here')).toHaveCount(0);
        await expect(card.getByText('From the book, for the GM')).toHaveCount(0);
        await expect(card.locator('.tile-grid')).toHaveCount(0);
        await expect(card.getByText(/^Turn \d/)).toHaveCount(0);
        for (const name of ['Move on', 'Knowledge', 'Rules']) await expect(card.getByRole('button', { name, exact: true })).toHaveCount(0);
        await expect(page.locator('.place-rule-buttons')).toHaveCount(0);
        // The book button: a full tap wide, no wider than it is tall, at the card's right, level with the name.
        const [b, n, row] = [await box(bookButton), await box(card.locator('.place-page__name')), await box(card.locator('.place-page__title-row'))];
        expect(b.width).toBeGreaterThanOrEqual(44);
        expect(b.width).toBeLessThanOrEqual(b.height + 0.5);
        expect(Math.abs(b.x + b.width - (row.x + row.width))).toBeLessThanOrEqual(1);
        expect(b.x).toBeGreaterThanOrEqual(n.x + n.width - 1);
        await expect(page.locator('.map-tile img')).toBeVisible();
        await expect(page.getByText(/^\d+ here$/)).toHaveCount(0);
        await expect(page.getByRole('region', { name: 'Waiting for you' })).toHaveCount(0);
        await page.screenshot({ path: `test-results/layout-screens/93-22-place-top-${size.name}-${scheme}.png`, fullPage: true });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });

      // Purpose 2 (93-16; stories 19 to 22): book mode on the jetty with its pieces: pressed in the Selected look, the
      // book's text in place of the place rows, Notes still there; a second tap brings the rows back.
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
        const notes = page.getByRole('button', { name: 'Notes' });
        await expect(notes).toBeAttached();
        // The Selected look (tf-4): the --selected wash, unlike the plain button's own fill.
        const pressed = await bookButton.evaluate((el) => getComputedStyle(el).backgroundColor);
        expect(pressed).toBe(await tokenColour(page, '--selected'));
        expect(pressed).not.toBe(plain);
        // The text stands where the rows stood: above Notes.
        expect((await box(text)).y).toBeLessThan((await box(notes)).y);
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
      // encounter stands alone at the card's foot, after the pieces.
      test('Start encounter alone at the card’s foot, after the pieces', async ({ page }) => {
        await openPage(page, '&ids=1');
        const card = page.locator('.place-page__card');
        const meet = card.getByRole('button', { name: 'Start encounter' });
        await expect(meet).toBeVisible();
        // The `has` locator is read inside each group, so it starts from the page, not the card.
        const group = card.locator('.button-group', { has: page.getByRole('button', { name: 'Start encounter' }) });
        await expect(group.locator('> button')).toHaveText(['Start encounter']);
        const pieces = await box(page.locator('.place-page__pieces'));
        expect((await box(meet)).y).toBeGreaterThanOrEqual(pieces.y + pieces.height - 0.5);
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
