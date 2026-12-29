// The light on the GM's Scene (#2357; Francis, 29 Dec 2026: no Light tile, the marching order shows the light), in a real
// browser on the layout page's invented harbour in a dungeon
// (`?as=gm&placePage=spot&session=running&check=none&dungeon=1&caller=1`; src/testing/layoutHarness.tsx, its
// `&lights=` block). What it checks, in plain words:
//   1. Lit: the top row is Caller and Encounter, one height, and they fill it; in the marching order each lit light is its
//      carrier's flame and ring in the light's glow, in the warning's colour on its last turn.
//   2. No light: the same two tiles, no flame on any circle, and each circle's spoken label says "no light".
//   3. Outside at night with nothing lit (`&daylight=1&outdoors=1&hour=20`): the same two tiles, and no "no light", for the
//      app counts nobody in darkness there.
//   4. Ten lights (messy data, a 45-letter carrier): a flame on each of the ten circles.
//   5. The Caller's two small tiles open under the row (#1677).
//   6. A long caller's name in one of the two tiles wraps, and never touches the tile's edges.
//   Everywhere: nothing runs past the screen, no target under 44 px, nothing too small (layoutProblems), no serious
//   accessibility problem; at 1180 × 820 (light and dark) and 375 px (light and dark).
// Named pictures go to test-results/layout-screens for sitting C.
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

const SIZES = [
  { name: '1180', width: 1180, height: 820 },
  { name: '375', width: 375, height: 812 },
] as const;
const SCHEMES = ['light', 'dark'] as const;

const box = async (l: Locator) => {
  const b = await l.boundingBox();
  if (!b) throw new Error('not drawn');
  return b;
};

const callerTile = (page: Page) => page.getByRole('button', { name: /^Caller: / });
const row = (page: Page) => page.locator('.scene-page__tiles').getByRole('group', { name: 'The party now' });
const circles = (page: Page) => page.locator('section.marching .party-circle');
const flames = (page: Page) => page.locator('section.marching .party-circle__badge');
const flameColour = (circle: Locator) => circle.locator('.party-circle__badge').evaluate((el) => getComputedStyle(el).color);
/** The colour a token resolves to on this page. */
const tokenColour = (page: Page, token: string) =>
  page.evaluate((name) => {
    const probe = document.createElement('div');
    probe.style.color = `var(${name})`;
    document.body.append(probe);
    const colour = getComputedStyle(probe).color;
    probe.remove();
    return colour;
  }, token);

async function openPage(page: Page, extra: string, base = 'as=gm&placePage=spot&session=running&check=none&dungeon=1&caller=1') {
  await page.addInitScript(() => localStorage.setItem('grimoire.navCollapsed', 'yes'));
  await page.goto(`/layout.html?${base}${extra}`);
  await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
  await expect(callerTile(page)).toBeVisible();
  await expect(circles(page).first()).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

/** Caller and Encounter alone, one height and width, from the row's one end to its other. */
async function twoTilesFill(page: Page) {
  const tiles = row(page).getByRole('button');
  await expect(tiles).toHaveCount(2);
  await expect(page.locator('.scene-page__tiles').getByRole('button', { name: /^Light/ })).toHaveCount(0);
  const [all, c, e] = [await box(row(page)), await box(tiles.nth(0)), await box(tiles.nth(1))];
  expect(Math.abs(c.y - e.y)).toBeLessThan(1);
  expect(Math.abs(c.height - e.height)).toBeLessThan(1);
  expect(Math.abs(c.width - e.width)).toBeLessThan(1);
  expect(Math.abs(c.x - all.x)).toBeLessThan(1);
  expect(Math.abs(e.x + e.width - all.x - all.width)).toBeLessThan(1);
}

async function clean(page: Page) {
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page)).toEqual([]);
}

for (const size of SIZES) {
  for (const scheme of SCHEMES) {
    test.describe(`the light on the GM's Scene (${size.name}, ${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme, reducedMotion: 'reduce' });
      const shot = (page: Page, name: string) => page.screenshot({ path: `test-results/layout-screens/gm-light-${name}-${size.name}-${scheme}.png`, fullPage: true });

      // Purpose 1: three lights lit, one on its last turn, one burnt out: three flames, the last turn's in the warning's colour.
      test('lit: two tiles fill the row, and the flames are in the marching order', async ({ page }) => {
        await openPage(page, '&party=six&lights=party');
        await twoTilesFill(page);
        await expect(flames(page)).toHaveCount(3);
        const last = page.locator('section.marching').getByRole('button', { name: /^Ash, Rushlight lit, 1 turn left/ });
        expect(await flameColour(last)).toBe(await tokenColour(page, '--warning'));
        expect(await flameColour(page.locator('section.marching').getByRole('button', { name: /^Tam, Reed lamp lit, 22 turns left/ }))).toBe(await tokenColour(page, '--light-glow'));
        await shot(page, 'lit');
        await clean(page);
      });

      // Purpose 2: in darkness no circle has a flame, and each circle's label says so.
      test('no light: no flame, and each circle says "no light"', async ({ page }) => {
        await openPage(page, '&lights=out');
        await twoTilesFill(page);
        await expect(flames(page)).toHaveCount(0);
        const labels = await circles(page).evaluateAll((els) => els.map((el) => el.getAttribute('aria-label') ?? ''));
        expect(labels.length).toBeGreaterThan(0);
        for (const label of labels) expect(label).toContain(', no light');
        await shot(page, 'dark');
        await clean(page);
      });

      // Purpose 3: outside at night the row is the same, and nobody is said to be without light.
      test('outside at night, nothing lit: two tiles, and no "no light"', async ({ page }) => {
        await openPage(page, '', 'as=gm&placePage=spots&session=running&daylight=1&outdoors=1&hour=20&caller=1&lights=out');
        await twoTilesFill(page);
        await expect(flames(page)).toHaveCount(0);
        await expect(page.locator('section.marching').getByRole('button', { name: /no light/ })).toHaveCount(0);
        await clean(page);
      });

      // Purpose 4 (messy data): ten more in the party, each with a light: every one has its flame, and nothing is cut.
      test('ten lights: ten flames', async ({ page }) => {
        await openPage(page, '&lights=ten');
        await expect(flames(page)).toHaveCount(10);
        await shot(page, 'ten');
        await clean(page);
      });

      // Purpose 6: a caller's name too long for one of two tiles stands on two lines, clear of the tile's edges.
      test("a long caller's name keeps clear of its tile's edges", async ({ page }) => {
        await openPage(page, '&party=six');
        const word = callerTile(page).locator('.raised-tile__word');
        await expect(word).toHaveText('Wren of the Lantern Wardens');
        const [text, edge] = [
          await word.evaluate((el) => {
            const range = document.createRange();
            range.selectNodeContents(el.firstChild!);
            const { left, right } = range.getBoundingClientRect();
            return { left, right };
          }),
          await box(callerTile(page)),
        ];
        expect(text.left - edge.x).toBeGreaterThanOrEqual(7.5);
        expect(edge.x + edge.width - text.right).toBeGreaterThanOrEqual(7.5);
        await shot(page, 'long-caller');
        await clean(page);
      });

      // Purpose 5 (97-G5; #1677): the Caller's two small tiles open under the row, which stays as it was.
      test("the Caller's small tiles open under the row", async ({ page }) => {
        await openPage(page, '&party=six&lights=party');
        await callerTile(page).click();
        const choose = page.getByRole('group', { name: 'Caller', exact: true });
        await expect(choose).toBeVisible();
        await twoTilesFill(page);
        const [r, o] = [await box(row(page)), await box(choose)];
        expect(o.y).toBeGreaterThan(r.y + r.height - 1);
        await shot(page, 'caller');
        await clean(page);
      });
    });
  }
}
