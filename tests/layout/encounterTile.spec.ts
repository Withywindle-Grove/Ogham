// The waiting encounter as a tile on the GM's place page (F-059; spec docs/specs/notices-for-the-gm.md, "The waiting
// encounter tile"; #1362; page 92, frames 92-12, 92-12b, 92-13, 92-14 approved by Francis 2026-12-18, 92-P6 approved by
// Claude), in a real browser on the layout page's invented harbour (`&encounter=`, `&dungeon=`;
// src/testing/layoutHarness.tsx). What it checks, in plain words:
//   1. Outside a dungeon (92-12) and in one (92-13): the card whole as one outlined tile right under the title row,
//      the place card's full width, above the turn's tile in a dungeon, else above Knowledge and Rules; "An encounter" with the closed eye
//      at its right and no Reveal button; after a run the table line and "Change ›" (a quiet link) under the answers,
//      just above Again (plain) and Done (the accent) on one row of equal widths; Move on keeps its accent.
//   2. Before a run (92-12b): the table line and Change above one row of Start encounter (the accent) and Done (plain);
//      on a phone, where "Start encounter" does not fit half the card, one under the other.
//   3. Nothing waiting (92-14, as built by #1334): no tile; the place text right under the title.
//   4. The phone (92-P6): the tile under the title, a 45-letter name and a long reaction wrapping inside it, the two
//      buttons side by side; in a dungeon too.
//   5. Everywhere: nothing runs past the screen, no target under 44 px, nothing too small (layoutProblems), no serious
//      accessibility problem; at 1180 × 820 and 1440 × 900 (light and dark) and 375 px.
// Named pictures go to test-results/layout-screens for sitting C.
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, allOf, layoutProblems } from './checks.ts';

const SIZES = [
  { name: 'tablet', width: 1180, height: 820 },
  { name: 'PC', width: 1440, height: 900 },
  { name: 'phone', width: 375, height: 812 },
] as const;
const SCHEMES = ['light', 'dark'] as const;

const box = async (l: Locator) => {
  const b = await l.boundingBox();
  if (!b) throw new Error('not drawn');
  return b;
};

async function openPage(page: Page, encounter: 'before' | 'after' | 'long' | null, dungeon = false) {
  const query = `as=gm&placePage=spot&session=running${dungeon ? '&check=none&dungeon=1' : ''}${encounter ? `&encounter=${encounter}` : ''}`;
  await page.goto(`/layout.html?${query}`);
  await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
  await expect(page.locator('.place-page__name')).toBeVisible();
  await expect(page.getByText('Opening…')).toHaveCount(0);
  if (encounter) await expect(page.locator('.encounter-tile .waiting-encounter')).toBeVisible();
  if (encounter === 'after' || encounter === 'long') await expect(page.locator('.encounter-tile .waiting-encounter__results')).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

const tile = (page: Page) => page.locator('.encounter-tile');

for (const size of SIZES) {
  for (const scheme of SCHEMES) {
    test.describe(`The encounter tile (${size.name}, ${size.width} px, ${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme, reducedMotion: 'reduce' });

      for (const dungeon of [false, true]) {
        const where = dungeon ? 'dungeon' : 'outside';
        // Purposes 1, 4 and 5 (92-12, 92-13, 92-P6).
        test(`after a run, ${where}: the card a tile under the title, the eye, the table line above Again and Done`, async ({ page }) => {
          await openPage(page, size.width === 375 ? 'long' : 'after', dungeon);
          await expect(tile(page)).toHaveCount(1);
          await expect(tile(page)).toHaveClass(/tile--outlined/);
          // Under the title row, the card's full width, before the place's own parts.
          const card = await box(page.locator('.place-page__card'));
          const name = await box(page.locator('.place-page__name'));
          const t = await box(tile(page));
          expect(t.y).toBeGreaterThanOrEqual(name.y + name.height);
          // Below it: the turn's tile in a dungeon; elsewhere the foot row of Knowledge and Rules (the card's own tiles
          // went in pp93-1; the row to the card's foot in GP3, #1387).
          const below = page.locator(dungeon ? '.place-page__card .tile-grid[aria-label="The turn"]' : '.place-page__card > .button-group');
          if (await below.count()) expect((await box(below.first())).y).toBeGreaterThanOrEqual(t.y + t.height);
          expect(t.x - card.x).toBeLessThan(40);
          expect(card.x + card.width - (t.x + t.width)).toBeLessThan(40);
          // The head: "An encounter" with the closed eye at its right, and no Reveal button.
          const eye = tile(page).getByRole('switch', { name: 'An encounter shown to the players' });
          await expect(eye).toHaveAttribute('aria-checked', 'false');
          const title = await box(tile(page).getByRole('heading', { name: 'An encounter' }));
          const e = await box(eye);
          expect(e.x).toBeGreaterThan(title.x + title.width);
          expect(Math.abs(e.y + e.height / 2 - (title.y + title.height / 2))).toBeLessThan(8);
          await expect(tile(page).getByRole('button', { name: /^Reveal/ })).toHaveCount(0);
          // The table line under the answers, just above one row of Again (plain) and Done (the accent).
          const results = await box(tile(page).locator('.waiting-encounter__results'));
          const picked = await box(tile(page).locator('.waiting-encounter__picked'));
          const change = tile(page).getByRole('button', { name: /^Change, / });
          await expect(change).toHaveClass(/button-quiet/);
          await expect(change).toHaveText('Change ›');
          const again = await box(tile(page).getByRole('button', { name: /^Again/ }));
          const done = await box(tile(page).getByRole('button', { name: 'Done' }));
          expect(picked.y).toBeGreaterThanOrEqual(results.y + results.height);
          expect(again.y).toBeGreaterThanOrEqual(picked.y + picked.height);
          expect(Math.abs(again.y - done.y)).toBeLessThanOrEqual(1);
          expect(Math.abs(again.width - done.width)).toBeLessThanOrEqual(1);
          await expect(tile(page).getByRole('button', { name: /^Again/ })).not.toHaveClass(/button-primary/);
          await expect(tile(page).getByRole('button', { name: 'Done' })).toHaveClass(/button-primary/);
          // Move on keeps its accent (⚑ 13, taken as drawn).
          await expect(page.locator('.place-page__move').first()).toHaveClass(/button-primary/);
          if (size.width === 375) {
            // A 45-letter name and a long reaction wrap inside the tile.
            for (const dd of await allOf(tile(page).locator('.waiting-encounter__results dd'), { atLeast: 4 })) {
              const b = await box(dd);
              expect(b.x + b.width).toBeLessThanOrEqual(t.x + t.width + 0.5);
            }
          }
          const frame = dungeon ? (size.width === 375 ? '92-P6-dungeon' : '92-13-dungeon') : size.width === 375 ? '92-P6-long' : '92-12-outside';
          if (size.width === 375) await page.setViewportSize({ width: size.width, height: 1600 });
          await page.screenshot({ path: `test-results/layout-screens/${frame}-${size.width}-${scheme}.png`, fullPage: true });
          expect(await layoutProblems(page)).toEqual([]);
          expect(await accessibilityProblems(page)).toEqual([]);
        });
      }

      // Purposes 2 and 5 (92-12b).
      test('before a run: the table line above Start encounter (the accent) and Done (plain), one row', async ({ page }) => {
        await openPage(page, 'before');
        const picked = await box(tile(page).locator('.waiting-encounter__picked'));
        const start = tile(page).getByRole('button', { name: 'Start encounter' });
        await expect(start).toHaveClass(/button-primary/);
        await expect(tile(page).getByRole('button', { name: 'Done' })).not.toHaveClass(/button-primary/);
        const s = await box(start);
        const d = await box(tile(page).getByRole('button', { name: 'Done' }));
        expect(s.y).toBeGreaterThanOrEqual(picked.y + picked.height);
        // On a phone "Start encounter" beside its horn does not fit half the card: the button group stands as its list,
        // Start encounter over Done, each the card's width (la-4; 92-P6 draws the phone after a run only).
        if (size.width === 375) expect(d.y).toBeGreaterThanOrEqual(s.y + s.height);
        else expect(Math.abs(s.y - d.y)).toBeLessThanOrEqual(1);
        expect(Math.abs(s.width - d.width)).toBeLessThanOrEqual(1);
        expect(s.height).toBeGreaterThanOrEqual(44);
        if (size.width === 375) await page.setViewportSize({ width: size.width, height: 1600 });
        await page.screenshot({ path: `test-results/layout-screens/92-12b-before-${size.width}-${scheme}.png`, fullPage: true });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });

      // Purposes 3 and 5 (92-14).
      for (const dungeon of [false, true]) {
        test(`nothing waiting, ${dungeon ? 'dungeon' : 'outside'}: no tile`, async ({ page }) => {
          await openPage(page, null, dungeon);
          await expect(page.locator('.encounter-tiles')).toHaveCount(0);
          await page.screenshot({ path: `test-results/layout-screens/92-14-none-${dungeon ? 'dungeon' : 'outside'}-${size.width}-${scheme}.png` });
          expect(await layoutProblems(page)).toEqual([]);
        });
      }
    });
  }
}
