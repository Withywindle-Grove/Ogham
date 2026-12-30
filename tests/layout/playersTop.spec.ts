// The players' top (plan dec-9-the-whole-scene S15; page 16, T9a to T9e; st-7, mc-39b, sa-1) and the facts' one-line
// values (tv-1 as corrected by the lead, 2026-11-15), in a real browser on the layout page's invented campaigns. What it
// checks, in plain words:
//   * a player's top at the harbour (?placePage=spots): the header's session, turn and day with none of the GM's buttons
//     (97-P3, #1670), and no time tile (#2178); no strip, no fold and no accent in the top;
//   * paused (&session=paused): today's words on a line of their own under the header (T9e);
//   * the Weather tile (#1683) with the longest weather and the shortest ("Fair"): the words whole and inside the tile,
//     the long ones on several lines, never under 16 px;
//   * nothing scrolls sideways, every tap is 44 px, and axe finds no serious problem, at 375, 680, 834 and 1024 px, in
//     light and dark. Each test saves its picture.
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { openTab } from './playerTabs.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

const LONG = 'A grey, drowning rain that comes sideways off the lantern coast';

async function openHarbour(page: Page, session: 'running' | 'paused') {
  await page.goto(`/layout.html?as=player&placePage=spots&session=${session}`);
  await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
  await openTab(page, 'Scene');
  await expect(page.getByRole('group', { name: 'Scene facts' })).toBeVisible();
}

async function openDryFord(page: Page, fair: boolean) {
  await page.goto(`/layout.html?as=player${fair ? '&weather=fair' : ''}`);
  await page.getByRole('button', { name: /The Dry Ford/ }).click();
  await openTab(page, 'Scene');
  const weather = page.getByRole('group', { name: 'Scene facts' }).getByRole('button', { name: /^Weather: / });
  await expect(weather).toBeVisible();
  return weather;
}

/** A raised tile's words, measured on their own letters: the lines they take, whether they are inside the tile, their size. */
async function tileFit(tile: Locator) {
  return tile.evaluate((el) => {
    const tileBox = el.getBoundingClientRect();
    const word = el.querySelector('.raised-tile__word') as HTMLElement;
    const range = document.createRange();
    range.selectNodeContents(word.firstChild!);
    const rects = [...range.getClientRects()];
    return {
      words: word.textContent,
      lines: new Set(rects.map((r) => Math.round(r.top))).size,
      inside: rects.every((r) => r.left >= tileBox.left - 0.5 && r.right <= tileBox.right + 0.5 && r.bottom <= tileBox.bottom + 0.5),
      size: parseFloat(getComputedStyle(word).fontSize),
    };
  });
}

for (const width of [375, 680, 834, 1024] as const) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`the players' top (${width} px, ${scheme})`, () => {
      test.use({ viewport: { width, height: 1000 }, colorScheme: scheme, reducedMotion: 'reduce' });

      // Purpose (97-P3; #1670): the header has the session, the turn and the day and none of the GM's buttons; no time
      // tile says them again (#2178); no strip and no accent stands between the header and the page.
      test('at the harbour', async ({ page }) => {
        await openHarbour(page, 'running');
        const header = page.locator('.top-row').first();
        await expect(header.locator('.scene-bar__session')).toContainText(', turn 1');
        await expect(header.locator('.scene-bar__day')).toHaveText(/^Day \d+$/);
        const time = page.getByRole('region', { name: 'Time' });
        // The mode's name and count for a screen reader, never the place (la-14).
        await expect(time.getByRole('heading', { name: 'Dungeon, turn 1' })).toBeAttached();
        for (const name of ['Next turn', 'Time options', 'Resume session', 'Encounter check']) await expect(page.getByRole('button', { name, exact: true })).toHaveCount(0);
        await expect(header.locator('.button-primary')).toHaveCount(0);
        await expect(time.locator('.button-primary')).toHaveCount(0);
        await expect(page.getByRole('group', { name: 'The time' })).toHaveCount(0);
        await expect(page.getByRole('button', { name: /^(Rest|Encounter check):/ })).toHaveCount(0);
        await expect(page.getByRole('group', { name: 'Sequence of play' })).toHaveCount(0);
        await expect(page.getByRole('list', { name: 'This hour' })).toHaveCount(0);
        await page.screenshot({ path: `test-results/layout-screens/players-top-${width}-${scheme}.png` });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });

      // Purpose (#2357; Francis, 28 Dec 2026): at the jetty by day a torch is lit: Weather and Light both stand.
      test('outside by day with a torch lit: the weather and the light', async ({ page }) => {
        await page.goto('/layout.html?as=player&placePage=spot&session=running&ways=1&outdoors=1&daylight=1&weather=due&shared=2');
        await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
        await openTab(page, 'Scene');
        const facts = page.getByRole('group', { name: 'Scene facts' });
        await expect(facts.getByRole('button')).toHaveCount(3);
        await expect(facts.getByRole('button', { name: /^Weather/ })).toBeVisible();
        await expect(facts.getByRole('button', { name: /^Light/ })).toBeVisible();
        await page.evaluate(() => document.fonts.ready);
        await page.screenshot({ path: `test-results/layout-screens/players-top-day-${width}-${scheme}.png` });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });

      // Purpose (F11 a; page 44, PS3 A and B; 97-Q1; #1670; #2357): at the jetty at night Caller, Weather and Light stand on
      // one row of three equal tiles, on a phone too, under a header with no fold mark.
      test('at night, three facts, and no fold mark', async ({ page }) => {
        await page.goto('/layout.html?as=player&placePage=spot&session=running&ways=1&outdoors=1&daylight=1&hour=20&weather=due&shared=2');
        await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
        await openTab(page, 'Scene');
        const facts = page.getByRole('group', { name: 'Scene facts' });
        await expect(facts.getByRole('button')).toHaveCount(3);
        await page.evaluate(() => document.fonts.ready);
        const [first, third] = await Promise.all([facts.getByRole('button').nth(0).boundingBox(), facts.getByRole('button').nth(2).boundingBox()]);
        expect(Math.abs(third!.width - first!.width)).toBeLessThan(1);
        expect(Math.abs(third!.y - first!.y)).toBeLessThan(1);
        const header = (await page.locator('.top-row').first().boundingBox())!;
        expect(first!.y).toBeGreaterThanOrEqual(header.y + header.height);
        await expect(page.getByRole('button', { name: /^(Fold the top away|Show the top)$/ })).toHaveCount(0);
        await page.screenshot({ path: `test-results/layout-screens/players-top-open-${width}-${scheme}.png` });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });

      // Purpose (T9b, T9e; #1670): paused, today's words stand on a line under the header, over the page; the header has no
      // turn; the facts stay.
      test('paused', async ({ page }) => {
        await openHarbour(page, 'paused');
        const words = page.getByText('Session paused, waiting for the GM');
        await expect(words).toBeVisible();
        const header = page.locator('.top-row').first();
        await expect(header.locator('.scene-bar__session')).toHaveText(/^Session \d+$/);
        await expect(page.getByRole('button', { name: /Show details/ })).toHaveCount(0);
        const [line, row, facts] = await Promise.all([words.boundingBox(), header.boundingBox(), page.getByRole('group', { name: 'Scene facts' }).boundingBox()]);
        expect(line!.y).toBeGreaterThanOrEqual(row!.y + row!.height - 1);
        expect(line!.y + line!.height).toBeLessThanOrEqual(facts!.y + 1);
        await page.screenshot({ path: `test-results/layout-screens/players-top-paused-${width}-${scheme}.png` });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });

      // Purpose (97-P1's messy data; the raised tile's rule): the longest weather is whole in its tile, wrapping between
      // words, never cut and never under 16 px; the tile's name holds it too.
      test('the longest weather', async ({ page }) => {
        const tile = await openDryFord(page, false);
        expect(await tile.getAttribute('aria-label')).toContain(LONG);
        const fit = await tileFit(tile);
        expect(fit).toMatchObject({ words: LONG, inside: true });
        expect(fit.size).toBeGreaterThanOrEqual(16);
        await page.screenshot({ path: `test-results/layout-screens/players-top-weather-long-player-${width}-${scheme}.png` });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });

      // Purpose (97-P1): the shortest weather, "Fair", stands on one line, larger than the longest's least size.
      test('the shortest weather', async ({ page }) => {
        const tile = await openDryFord(page, true);
        const fit = await tileFit(tile);
        expect(fit).toMatchObject({ words: 'Fair', lines: 1, inside: true });
        expect(fit.size).toBeGreaterThan(16);
        await page.screenshot({ path: `test-results/layout-screens/players-top-weather-fair-${width}-${scheme}.png` });
        expect(await layoutProblems(page)).toEqual([]);
      });
    });
  }
}
