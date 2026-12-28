// The GM's Light tile and its pop-up (GP5 #1389; pp93-1, gpp-12; the pop-up's frames 93-21p and 93-21pb of december/93,
// approved by Francis 2026-12-18; the tile is a raised tile of the top row since #1669, frame 97-G2, the phone's 97-H1
// by Claude), in a real browser on the layout page's invented harbour in a dungeon
// (`?as=gm&placePage=spot&session=running&check=none&dungeon=1&caller=1`; src/testing/layoutHarness.tsx, its
// `&lights=` block). What it checks, in plain words:
//   1. Lit: beside the Caller tile, the same height, the word "Light", its spoken name counts the lit lights; the ring
//      in the light's glow.
//   2. No light: the ring in the no-light colours, its spoken name says so; outside at night with nothing lit, the
//      quiet look instead (gpp-18; the harbour at 20:00, `&daylight=1&outdoors=1&hour=20`); by day outside no tile (#2357).
//   3. The pop-ups (93-21p, 93-21pb): "Lights in the party" with a row per light, "Last turn" with the warning sign on its last, the burnt
//      out after; "No light in the party" with the lights out and burnt out, and what the dark means.
//   4. Ten lights (messy data, a 45-letter carrier): the pop-up holds them all inside the screen.
//   5. The Caller's two small tiles open under the row (#1677); the Light tile stays beside the Caller.
//   6. A phone (97-H1): the same row, the Light tile still beside the Caller.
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

// gpp-18: the harbour outside at 20:00 (`&daylight=1&outdoors=1&hour=20`), nothing lit (`&lights=out`); by day no Light
// tile stands there (#2357).
const NIGHT_BASE = 'as=gm&placePage=spots&session=running&daylight=1&outdoors=1&hour=20&caller=1&lights=out';

const callerTile = (page: Page) => page.getByRole('button', { name: /^Caller: / });
const topRow = (page: Page) => page.locator('.scene-page__area[data-area="top"]');
/** The Light tile's ring, in the state's colour; and the tile's own ground, the Caller's. */
const ringColour = (page: Page) => page.locator('.light-tile__ring').evaluate((el) => getComputedStyle(el).color);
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
  await expect(page.locator('.light-tile')).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

const LIT = '&party=six&lights=party';
const DARK = '&lights=out';

for (const size of SIZES) {
  for (const scheme of SCHEMES) {
    test.describe(`the Light tile (${size.name}, ${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme, reducedMotion: 'reduce' });
      const wide = size.width >= 600;

      // Purpose 1 and 6 (97-G2, 97-H1): lit, beside the Caller, the word "Light", its spoken name the count.
      test('lit: beside the Caller, one height, the count in its name', async ({ page }) => {
        await openPage(page, LIT);
        const tile = page.getByRole('button', { name: 'Light: the party has 3 lit lights. Show them' });
        await expect(tile).toBeVisible();
        await expect(page.locator('.light-tile')).toHaveClass(/light-tile--lit/);
        await expect(tile).toHaveText('Light');
        expect(await ringColour(page)).toBe(await tokenColour(page, '--light-glow'));
        const [c, l] = [await box(callerTile(page)), await box(page.locator('.light-tile'))];
        // Side by side, one height, the Light tile at the right.
        expect(Math.abs(c.y - l.y)).toBeLessThan(1.5);
        expect(l.x).toBeGreaterThan(c.x + c.width - 1);
        expect(Math.abs(c.height - l.height)).toBeLessThan(1.5);
        if (wide) {
          await topRow(page).evaluate((el) => el.scrollIntoView({ block: 'center' }));
          await page.screenshot({ path: `test-results/layout-screens/93-21-light-lit-${size.name}-${scheme}.png` });
          await page.evaluate(() => window.scrollTo(0, 0));
          await page.screenshot({ path: `test-results/layout-screens/93-22-final-lit-${size.name}-${scheme}.png`, fullPage: true });
        } else {
          await callerTile(page).evaluate((el) => el.scrollIntoView({ block: 'start' }));
          await page.screenshot({ path: `test-results/layout-screens/93-P8-final-${size.name}-${scheme}.png` });
        }
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });

      // Purpose 2: no light, the ring in the no-light colours, its spoken name says so.
      test('no light: the no-light colours, said in its name', async ({ page }) => {
        await openPage(page, DARK);
        const tile = page.getByRole('button', { name: 'Light: no light in the party. Show why' });
        await expect(tile).toBeVisible();
        await expect(page.locator('.light-tile')).toHaveClass(/light-tile--dark/);
        expect(await ringColour(page)).toBe(await tokenColour(page, '--info'));
        if (wide) {
          await topRow(page).evaluate((el) => el.scrollIntoView({ block: 'center' }));
          await page.screenshot({ path: `test-results/layout-screens/93-21-light-dark-${size.name}-${scheme}.png` });
          await page.evaluate(() => window.scrollTo(0, 0));
          await page.screenshot({ path: `test-results/layout-screens/93-22-final-dark-${size.name}-${scheme}.png`, fullPage: true });
        } else {
          await callerTile(page).evaluate((el) => el.scrollIntoView({ block: 'start' }));
          await page.screenshot({ path: `test-results/layout-screens/93-P8-final-dark-${size.name}-${scheme}.png` });
        }
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });

      // Purpose 2b (gpp-18; Francis, 20 Dec 2026): outside at night with nothing lit the tile takes the quiet look:
      // the Caller tile's plain ground, the ring and outline flame in the Caller icon's own ink, never the no-light colours.
      test('outside at night, nothing lit: the quiet look', async ({ page }) => {
        await openPage(page, '', NIGHT_BASE);
        const tile = page.getByRole('button', { name: 'Light: no light in the party. Show why' });
        await expect(tile).toBeVisible();
        await expect(page.locator('.light-tile')).toHaveClass(/light-tile--quiet/);
        await expect(page.locator('.light-tile')).not.toHaveClass(/light-tile--dark/);
        const ground = await tile.evaluate((el) => getComputedStyle(el).backgroundColor);
        expect(ground).toBe(await callerTile(page).evaluate((el) => getComputedStyle(el).backgroundColor));
        expect(await ringColour(page)).toBe(await callerTile(page).locator('.raised-tile__icon').evaluate((el) => getComputedStyle(el).color));
        await topRow(page).evaluate((el, block) => el.scrollIntoView({ block }), wide ? ('center' as const) : ('start' as const));
        await page.screenshot({ path: `test-results/layout-screens/gpp18-light-quiet-${size.name}-${scheme}.png` });
        await tile.click();
        const popUp = page.getByRole('dialog', { name: 'No light in the party' });
        await expect(popUp).toBeVisible();
        await expect(popUp.getByText(/Nobody in the group has a light lit/)).toHaveCount(0);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });

      // Purpose 3 (93-21p): "Lights in the party", a row per light, the last turn marked, the burnt out after.
      test('the lit pop-up lists each light', async ({ page }) => {
        await openPage(page, LIT);
        await page.getByRole('button', { name: /^Light: the party has/ }).click();
        const popUp = page.getByRole('dialog', { name: 'Lights in the party' });
        await expect(popUp).toBeVisible();
        const rows = popUp.locator('.light-tile__row');
        await expect(rows).toHaveCount(4);
        await expect(popUp.locator('.light-tile__last', { hasText: 'Last turn' }).locator('svg.warning-sign')).toBeVisible();
        await expect(rows.last()).toContainText('Orrin, burnt out');
        await page.screenshot({ path: `test-results/layout-screens/93-21-pop-lit-${size.name}-${scheme}.png` });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });

      // Purpose 3 (93-21pb; gpp-12): "No light in the party", the lights out and burnt out, and what the dark means.
      test('the no-light pop-up says why', async ({ page }) => {
        await openPage(page, DARK);
        await page.getByRole('button', { name: 'Light: no light in the party. Show why' }).click();
        const popUp = page.getByRole('dialog', { name: 'No light in the party' });
        await expect(popUp).toBeVisible();
        await expect(popUp.locator('.light-tile__row')).toHaveCount(2);
        await expect(popUp).toContainText('Wren of the Lantern Wardens, out');
        await expect(popUp).toContainText('Ash, burnt out');
        await expect(popUp.getByText(/Nobody in the group has a light lit/)).toBeVisible();
        await page.screenshot({ path: `test-results/layout-screens/93-21-pop-dark-${size.name}-${scheme}.png` });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });

      // Purpose 4 (messy data): ten more lights, one carrier with a 45-letter name: every row inside the pop-up, none cut.
      test('ten lights in the pop-up', async ({ page }) => {
        await openPage(page, '&lights=ten');
        await page.getByRole('button', { name: /^Light: the party has/ }).click();
        const popUp = page.getByRole('dialog', { name: 'Lights in the party' });
        await expect(popUp.locator('.light-tile__row')).toHaveCount(10);
        const long = popUp.locator('.light-tile__row', { hasText: 'Bartholomew' }).locator('.light-tile__line');
        expect(await long.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
        await page.screenshot({ path: `test-results/layout-screens/gp5-ten-lights-${size.name}-${scheme}.png` });
        expect(await layoutProblems(page)).toEqual([]);
      });

      // Purpose 5 (97-G5; #1677): the Caller's two small tiles open under the row; the Light tile stays beside the Caller.
      test("the Caller's small tiles open under both tiles", async ({ page }) => {
        await openPage(page, LIT);
        await callerTile(page).click();
        const choose = page.getByRole('group', { name: 'Caller', exact: true });
        await expect(choose).toBeVisible();
        const [c, l, o] = [await box(callerTile(page)), await box(page.locator('.light-tile')), await box(choose)];
        expect(Math.abs(c.y - l.y)).toBeLessThan(1.5);
        expect(o.y).toBeGreaterThan(l.y + l.height - 1);
        await choose.evaluate((el) => el.scrollIntoView({ block: 'center' }));
        await page.screenshot({ path: `test-results/layout-screens/gp5-caller-tiles-${size.name}-${scheme}.png` });
        expect(await layoutProblems(page)).toEqual([]);
      });
    });
  }
}
