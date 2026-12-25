// The new Player tab's page (#1833; docs/specs/player-tab.md, PLT2; page 99, 99-P1, P3, G1, U1, W1, Q2, H3, approved
// 2026-12-22), the app's own screen on the layout page (`?new=player&p1=…&away=…`, src/testing/layoutPlayerPage.ts), in
// light and dark. What it checks, in plain words:
//   1. Two columns at 1440, 1180 and 1024 px, one at 820 and 375 px, in the order of page 99's notes; the keyboard
//      goes down each column in the order it shows.
//   2. The portrait, the rings and the map tile are 84 px high and top level; four rings, then "+N", on one line on a
//      tablet; Down first. On a phone the map stands beside the portrait and the rings under both.
//   3. Long names, 0 and 999, larger text, and the GM's view keep inside the screen: no sideways scroll, targets of 44
//      px, nothing cut, axe clean. Each is saved as a picture.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';
import { openTab } from './playerTabs.ts';

const SIZES = [
  { width: 1440, height: 900 },
  { width: 1180, height: 820 },
  { width: 1024, height: 768 },
  { width: 820, height: 1180 },
  { width: 375, height: 812 },
] as const;

async function openPage(page: Page, query: string, as: 'player' | 'gm' = 'player') {
  await page.route('https://files.example/**', (route) => route.fulfill({ path: 'src/gallery/invented-harbour-map.svg', contentType: 'image/svg+xml' }));
  await page.goto(`/layout.html?as=${as}&new=player&${query}`);
  await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
  if (as === 'gm') {
    await openTab(page, 'Players');
    await page.getByRole('button', { name: /^View Brannoch.*sheet$/ }).click();
  }
  await expect(page.locator('.player-page .score-row').first()).toBeVisible();
  if (query.includes('away=')) await expect(page.locator('.scene-bar__session')).toContainText('Session');
  if (as === 'player' && /away=(1|long)/.test(query)) await expect(page.locator('.player-page__map img[data-ready]')).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

const save = (page: Page, name: string) => page.screenshot({ path: `test-results/layout-screens/${name}.png`, fullPage: true });

async function clean(page: Page) {
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page)).toEqual([]);
}

/** Each part's place on the page, by its name in the order given. */
async function tops(page: Page, parts: Record<string, string>) {
  const out: { name: string; x: number; y: number; right: number; height: number }[] = [];
  for (const [name, selector] of Object.entries(parts)) {
    const box = (await page.locator(`.player-page ${selector}`).first().boundingBox())!;
    out.push({ name, x: box.x, y: box.y, right: box.x + box.width, height: box.height });
  }
  return out;
}

const HP = { 'hit points': '.vitals__hp' };
const LEFT = { weapon: '.player-tiles__in-hand', rows: '.pack--at-hand, .player-page .pack__group-title' };
const LIGHT = { light: '.player-tiles__light' };
const SCORES = { scores: ".sheet__section[aria-label='Scores']" };
const SAVES = { saves: '.sheet__section:has(.save-tiles)' };
const RIGHT = { traits: ".sheet__section[aria-label='Abilities and traits']", details: "[aria-label='Details']" };
const LEVEL = { level: '.player-tiles__level' };

for (const scheme of ['light', 'dark'] as const) {
  for (const size of SIZES) {
    const at = `${size.width}-${scheme}`;
    const wide = size.width >= 1024;
    const phone = size.width < 600;

    test.describe(`the new Player tab (${size.width} px, ${scheme})`, () => {
      test.use({ viewport: size, colorScheme: scheme, reducedMotion: 'reduce' });

      // Purpose 1, 2: the page as page 99 draws it, on an expedition with a map.
      test('the parts stand in page 99’s order, the first row 84 px high', async ({ page }) => {
        await openPage(page, 'p1=1&away=1');
        await save(page, `player-page-${at}`);
        const orders = wide ? [{ ...HP, ...LEFT, ...LEVEL }, { ...LIGHT, ...SCORES, ...SAVES, ...RIGHT }] : [{ ...HP, ...SAVES, ...LEFT, ...LIGHT, ...SCORES, ...RIGHT, ...LEVEL }];
        for (const order of orders) {
          const shown = await tops(page, order);
          expect([...shown].sort((a, b) => a.y - b.y).map((p) => p.name)).toEqual(Object.keys(order));
        }
        if (wide) {
          const [hp, light] = await tops(page, { ...HP, ...LIGHT });
          expect(Math.abs(hp!.y - light!.y)).toBeLessThanOrEqual(1);
          expect(light!.x).toBeGreaterThan(hp!.right);
        }
        const [portrait, map, ring] = await tops(page, { portrait: '.portrait--head', map: '.map-tile__open', ring: '.status-ring__mark' });
        for (const part of [portrait!, map!, ring!]) expect(Math.round(part.height)).toBe(84);
        expect(Math.abs(portrait!.y - map!.y)).toBeLessThanOrEqual(1);
        if (phone) expect(ring!.y).toBeGreaterThan(portrait!.y + 84);
        else expect(Math.abs(ring!.y - portrait!.y)).toBeLessThanOrEqual(1);
        // The document's order of the taps is the shown order, column by column.
        const down = await page.locator(wide ? '.player-page__columns > .player-page__column' : '.player-page > .player-page__column').evaluateAll((columns) =>
          columns.map((column) => {
            const rows = [...column.querySelectorAll('button')].map((b) => b.getBoundingClientRect()).filter((r) => r.width > 0);
            return rows.every((r, i) => i === 0 || r.bottom > rows[i - 1]!.top);
          }),
        );
        expect(down).toEqual(wide ? [true, true] : [true]);
        await clean(page);
      });

      // Purpose 2, 3: more statuses than four, long names, a big session number and a long map title.
      test('long names and many statuses: four rings, then "+N"', async ({ page }) => {
        await openPage(page, 'p1=messy&down=1&away=long&notices=many');
        await save(page, `player-page-messy-${at}`);
        const rings = page.locator('.player-page .status-ring-row .status-ring');
        await expect(rings).toHaveCount(4);
        await expect(rings.first()).toHaveAttribute('aria-label', /^Down/);
        const more = (await page.locator('.player-page .status-ring-more').boundingBox())!;
        const last = (await rings.last().boundingBox())!;
        // One line on a tablet and a PC; on a phone three to a line.
        const first = (await rings.first().boundingBox())!;
        if (phone) expect(last.y).toBeGreaterThan(first.y + 80);
        else expect(Math.abs(last.y - first.y)).toBeLessThanOrEqual(1);
        expect(more.y).toBeGreaterThanOrEqual(last.y - 1);
        expect(more.y + more.height).toBeLessThanOrEqual(last.y + last.height + 1);
        await clean(page);
      });

      // Purpose 3: 0 hit points and nothing at hand, then 999 of 999 and no light.
      test('0 and 999', async ({ page }) => {
        await openPage(page, 'p1=bare&away=nomap');
        await save(page, `player-page-zero-${at}`);
        await clean(page);
        await openPage(page, 'p1=packless');
        await save(page, `player-page-999-${at}`);
        await clean(page);
      });

      // Purpose 3: the app's larger text.
      test('larger text', async ({ page }) => {
        await page.addInitScript(() => localStorage.setItem('grimoire.textSize', 'larger'));
        await openPage(page, 'p1=spells&away=1');
        await save(page, `player-page-larger-${at}`);
        await clean(page);
      });

      // Purpose 3: the GM's view: the band, the way back, the + at the rings' end.
      test('the GM’s view', async ({ page }) => {
        await openPage(page, 'p1=1&away=1', 'gm');
        await save(page, `player-page-gm-${at}`);
        await expect(page.getByRole('note')).toContainText('What you do here is logged as yours.');
        await expect(page.getByRole('button', { name: '‹ Players' })).toBeVisible();
        await clean(page);
      });

      // Purpose 2, 3: on a dungeon level the map tile is the players' copy of it, in the same place and height.
      test('the map tile on a dungeon level', async ({ page }) => {
        await openPage(page, 'p1=1&away=level');
        const tile = page.locator('.player-page__map');
        await expect(tile.getByRole('button', { name: /the map: open the Scene$/ })).toBeVisible();
        await expect(tile.locator('img')).toBeVisible();
        await save(page, `player-page-level-${at}`);
        const [portrait, map] = await tops(page, { portrait: '.portrait--head', map: '.map-tile__open' });
        expect(Math.round(map!.height)).toBe(84);
        expect(Math.abs(portrait!.y - map!.y)).toBeLessThanOrEqual(1);
        await clean(page);
      });

      // Purpose 3: ⋯ and the banner’s list, open.
      test('⋯ and the banner’s list', async ({ page }) => {
        await openPage(page, 'p1=1&notices=many');
        await page.getByRole('button', { name: /^Notices, \d+ new$/ }).click();
        await expect(page.getByRole('dialog', { name: 'Notifications' })).toBeVisible();
        await page.screenshot({ path: `test-results/layout-screens/player-page-banner-${at}.png` });
        await clean(page);
        await page.keyboard.press('Escape');
        await page.getByRole('button', { name: 'Character options' }).click();
        await expect(page.getByRole('dialog', { name: 'More' })).toBeVisible();
        await page.screenshot({ path: `test-results/layout-screens/player-page-more-${at}.png` });
        await clean(page);
      });
    });
  }
}
