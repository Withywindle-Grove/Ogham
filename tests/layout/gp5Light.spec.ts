// The GM's Light tile and its pop-up (GP5 #1389; pp93-1, gpp-12; frames 93-21, 93-21b, 93-21d, 93-21bd, 93-21p,
// 93-21pb, the whole page 93-22, 93-22d, 93-22b of december/93, approved by Francis 2026-12-18; phones 93-P8 and
// 93-P8d by Claude), in a real browser on the layout page's invented harbour in a dungeon
// (`?as=gm&placePage=spot&session=running&check=none&dungeon=1&caller=1`; src/testing/layoutHarness.tsx, its
// `&lights=` block). What it checks, in plain words:
//   1. Lit (93-21, 93-21d, 93-22, 93-22d): beside the Caller tile, the same height, a wordless tile whose spoken name
//      counts the lit lights; the ring in the light's glow.
//   2. No light (93-21b, 93-21bd, 93-22b, 93-P8d): the tile in the no-light colours, its spoken name says so; in
//      daylight with nothing lit, the quiet look instead (gpp-18; the harbour by day, `&daylight=1&outdoors=1`).
//   3. The pop-ups (93-21p, 93-21pb): "Lights in the party" with a row per light, "Last turn" with the warning sign on its last, the burnt
//      out after; "No light in the party" with the lights out and burnt out, and what the dark means.
//   4. Ten lights (messy data, a 45-letter carrier): the pop-up holds them all inside the screen.
//   5. The Caller's circles open across the column under both tiles; the Light tile stays beside the Caller (dense).
//   6. A phone (93-P8): the Caller and Light tiles each the full width.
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

// gpp-18: the harbour in a day mode at 16:00 in daylight (`&daylight=1&outdoors=1`), nothing lit (`&lights=out`).
const DAYLIGHT_BASE = 'as=gm&placePage=spots&session=running&daylight=1&outdoors=1&caller=1&lights=out';

async function openPage(page: Page, extra: string, base = 'as=gm&placePage=spot&session=running&check=none&dungeon=1&caller=1') {
  await page.addInitScript(() => localStorage.setItem('grimoire.navCollapsed', 'yes'));
  await page.goto(`/layout.html?${base}${extra}`);
  await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
  await expect(page.locator('.caller-tile')).toBeVisible();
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

      // Purpose 1 (93-21, 93-21d, 93-22, 93-22d, 93-P8): lit, beside the Caller, no words, its spoken name the count.
      test('lit: beside the Caller, wordless, the count in its name', async ({ page }) => {
        await openPage(page, LIT);
        const tile = page.getByRole('button', { name: 'Light: the party has 3 lit lights. Show them' });
        await expect(tile).toBeVisible();
        await expect(page.locator('.light-tile')).toHaveClass(/light-tile--lit/);
        expect((await tile.textContent())?.trim()).toBe('');
        const [c, l, g] = [await box(page.locator('.caller-tile')), await box(page.locator('.light-tile')), await box(page.locator('.place-page__side-tiles'))];
        if (wide) {
          // Side by side, one height, the Light tile at the right (93-22).
          expect(Math.abs(c.y - l.y)).toBeLessThan(1.5);
          expect(l.x).toBeGreaterThan(c.x + c.width - 1);
          expect(Math.abs(c.height - l.height)).toBeLessThan(1.5);
          await page.locator('.place-page__side-tiles').evaluate((el) => el.scrollIntoView({ block: 'center' }));
          await page.screenshot({ path: `test-results/layout-screens/93-21-light-lit-${size.name}-${scheme}.png` });
          await page.evaluate(() => window.scrollTo(0, 0));
          await page.screenshot({ path: `test-results/layout-screens/93-22-final-lit-${size.name}-${scheme}.png`, fullPage: true });
        } else {
          // 93-P8 (story 42): each the full width, the Light tile under the Caller.
          expect(Math.abs(c.width - g.width)).toBeLessThan(1.5);
          expect(Math.abs(l.width - g.width)).toBeLessThan(1.5);
          expect(l.y).toBeGreaterThan(c.y + c.height - 1);
          await page.locator('.caller-tile').evaluate((el) => el.scrollIntoView({ block: 'start' }));
          await page.screenshot({ path: `test-results/layout-screens/93-P8-final-${size.name}-${scheme}.png` });
        }
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });

      // Purpose 2 (93-21b, 93-21bd, 93-22b, 93-P8d): no light, the no-light colours, its spoken name says so.
      test('no light: the no-light colours, said in its name', async ({ page }) => {
        await openPage(page, DARK);
        const tile = page.getByRole('button', { name: 'Light: no light in the party. Show why' });
        await expect(tile).toBeVisible();
        await expect(page.locator('.light-tile')).toHaveClass(/light-tile--dark/);
        const ground = await page.locator('.light-tile').evaluate((el) => getComputedStyle(el).backgroundColor);
        const caller = await page.locator('.caller-tile').evaluate((el) => getComputedStyle(el).backgroundColor);
        expect(ground).not.toBe(caller);
        if (wide) {
          await page.locator('.place-page__side-tiles').evaluate((el) => el.scrollIntoView({ block: 'center' }));
          await page.screenshot({ path: `test-results/layout-screens/93-21-light-dark-${size.name}-${scheme}.png` });
          await page.evaluate(() => window.scrollTo(0, 0));
          await page.screenshot({ path: `test-results/layout-screens/93-22-final-dark-${size.name}-${scheme}.png`, fullPage: true });
        } else {
          await page.locator('.caller-tile').evaluate((el) => el.scrollIntoView({ block: 'start' }));
          await page.screenshot({ path: `test-results/layout-screens/93-P8-final-dark-${size.name}-${scheme}.png` });
        }
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });

      // Purpose 2b (gpp-18; Francis, 20 Dec 2026): in daylight with nothing lit the tile takes the quiet look: the
      // Caller tile's plain ground, the ring and outline flame in the muted ink, never the no-light colours.
      test('daylight, nothing lit: the quiet look', async ({ page }) => {
        await openPage(page, '', DAYLIGHT_BASE);
        const tile = page.getByRole('button', { name: 'Light: no light in the party. Show why' });
        await expect(tile).toBeVisible();
        await expect(page.locator('.light-tile')).toHaveClass(/light-tile--quiet/);
        await expect(page.locator('.light-tile')).not.toHaveClass(/light-tile--dark/);
        const ground = await page.locator('.light-tile').evaluate((el) => getComputedStyle(el).backgroundColor);
        const caller = await page.locator('.caller-tile').evaluate((el) => getComputedStyle(el).backgroundColor);
        expect(ground).toBe(caller);
        const ink = await tile.evaluate((el) => getComputedStyle(el).color);
        const muted = await page.evaluate(() => {
          const probe = document.createElement('div');
          probe.style.color = 'var(--muted)';
          document.body.append(probe);
          const colour = getComputedStyle(probe).color;
          probe.remove();
          return colour;
        });
        expect(ink).toBe(muted);
        if (wide) {
          await page.locator('.place-page__side-tiles').evaluate((el) => el.scrollIntoView({ block: 'center' }));
          await page.screenshot({ path: `test-results/layout-screens/gpp18-light-quiet-${size.name}-${scheme}.png` });
        } else {
          await page.locator('.caller-tile').evaluate((el) => el.scrollIntoView({ block: 'start' }));
          await page.screenshot({ path: `test-results/layout-screens/gpp18-light-quiet-${size.name}-${scheme}.png` });
        }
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

      // Purpose 5 (GP4's report): the Caller's circles open across the column under the two tiles; the Light tile
      // stays beside the Caller.
      test('the circles open under both tiles', async ({ page }) => {
        test.skip(!wide, 'on a phone each tile runs across');
        await openPage(page, LIT);
        await page.getByRole('button', { name: /^Caller: / }).click();
        const choose = page.getByRole('group', { name: 'Choose the caller' });
        await expect(choose).toBeVisible();
        const [c, l, o] = [await box(page.locator('.caller-tile')), await box(page.locator('.light-tile')), await box(choose)];
        expect(Math.abs(c.y - l.y)).toBeLessThan(1.5);
        expect(o.y).toBeGreaterThan(l.y + l.height - 1);
        await choose.evaluate((el) => el.scrollIntoView({ block: 'center' }));
        await page.screenshot({ path: `test-results/layout-screens/gp5-circles-${size.name}-${scheme}.png` });
        expect(await layoutProblems(page)).toEqual([]);
      });
    });
  }
}
