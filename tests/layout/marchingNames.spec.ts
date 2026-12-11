// The marching order's whole names (FX2-16, item 21; page 72, frames 72-D1 and 72-P4, approved 2026-12-07), in a real
// browser on the layout page's invented harbour, on the GM's Scene (`&party=names`: page 72's party,
// a 45-letter name and Old Mother Heronfoot at 0 of 999). What it checks, in plain words:
//   * a name is never cut: the 45-letter name shows whole, wrapping, nothing hidden;
//   * the step-down: past 20 letters a name is 16 px on every screen; past 14 letters 16 px on a phone only; a short
//     name keeps 20 px;
//   * each person's figures sit at the foot of their place, so the places of one rank end on one line;
//   * on a phone, two places a row: the rank of three puts its third under the first two;
//   * nothing scrolls sideways, every tap is 44 px, and axe finds no serious problem, at 1180 × 820, the PC and 375,
//     in light and dark. Each run saves its picture (test-results/layout-screens) for the as-built pictures.
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

const LONG = 'Bartholomew Reedwater-Finch of the Lower Fens';

// On the GM's Scene since LA-T7 #899: the players' card reads its ranks left to right (la-13, 79-12; checked in
// playersMarchingRanks.spec.ts), so page 72's ranks top to bottom, side by side, are the GM's card now.
async function openScene(page: Page) {
  await page.goto('/layout.html?as=gm&placePage=spots&session=running&party=names');
  await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
  await expect(page.getByRole('list', { name: 'Marching order, front to back' })).toBeVisible();
}

const card = (page: Page) => page.locator('section.marching');
const circle = (page: Page, name: string) => card(page).locator('.party-circle').filter({ has: page.locator('.party-circle__name', { hasText: new RegExp(`^${name}$`) }) });
const nameSize = (place: Locator) => place.locator('.party-circle__name').evaluate((el) => parseFloat(getComputedStyle(el).fontSize));

for (const size of [
  { name: 'tablet', width: 1180, height: 820, phone: false },
  { name: 'pc', width: 1440, height: 900, phone: false },
  { name: 'phone', width: 375, height: 812, phone: true },
] as const) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`the marching order's whole names (${size.name}, ${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme, reducedMotion: 'reduce' });

      // Purpose: a 45-letter name shows whole and wrapped, a size smaller; the step-down thresholds hold; each place's
      // figures sit at its foot, so a rank's places end on one line; on a phone, two places a row.
      test('a long name whole, the figures at each foot', async ({ page }) => {
        await openScene(page);
        // The 45-letter name: whole, nothing cut or hidden, on more than one line, at 16 px.
        const long = circle(page, LONG);
        await expect(long).toHaveCount(1);
        const name = long.locator('.party-circle__name');
        await expect(name).toHaveText(LONG);
        const shape = await name.evaluate((el) => {
          const s = getComputedStyle(el);
          return { cut: el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1 || s.textOverflow === 'ellipsis' || !['none', ''].includes(s.webkitLineClamp), lines: Math.round(el.getBoundingClientRect().height / parseFloat(s.lineHeight)) };
        });
        expect(shape.cut).toBe(false);
        expect(shape.lines).toBeGreaterThan(1);
        expect(await nameSize(long)).toBe(16);
        // 0 of 999, at the foot of its place.
        await expect(circle(page, 'Old Mother Heronfoot').locator('.party-circle__foot')).toContainText('0 of 999');
        // The thresholds: 20 letters steps down on a phone only; a short name keeps 20 px.
        expect(await nameSize(circle(page, 'Old Mother Heronfoot'))).toBe(size.phone ? 16 : 20);
        expect(await nameSize(circle(page, 'Tam'))).toBe(20);

        // The places of one rank: on one line each, their feet end level; on a phone two a line.
        const ranks = card(page).locator('.marching__rank');
        await expect(ranks).toHaveCount(3);
        for (const rank of await ranks.all()) {
          const places = await rank.locator('.party-circle').all();
          const boxes = await Promise.all(places.map(async (p) => ({ place: (await p.boundingBox())!, foot: (await p.locator('.party-circle__foot').boundingBox())! })));
          const lines = new Map<number, typeof boxes>();
          for (const b of boxes) {
            const top = [...lines.keys()].find((t) => Math.abs(t - b.place.y) < 1) ?? b.place.y;
            lines.set(top, [...(lines.get(top) ?? []), b]);
          }
          for (const line of lines.values()) {
            expect(line.length).toBeLessThanOrEqual(size.phone ? 2 : 3);
            const bottoms = line.map((b) => b.foot.y + b.foot.height);
            expect(Math.max(...bottoms) - Math.min(...bottoms)).toBeLessThan(1);          }
          if (places.length === 3) expect(lines.size).toBe(size.phone ? 2 : 1);
        }

        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
        // The picture of the card, whole (frame 72-D1 on the tablet and the PC, 72-P4 on the phone).
        await page.setViewportSize({ width: size.width, height: 3000 });
        await card(page).screenshot({ path: `test-results/layout-screens/marching-names-${size.name}-${size.width}-${scheme}.png` });
      });
    });
  }
}
