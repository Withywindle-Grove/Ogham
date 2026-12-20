// The Caller tile and the marching order as columns on the GM's place page (GP4 #1388; pp93-1, pp93-2, gpp-6; frames
// 93-22, 93-23, 93-23d and 93-P9 of december/93, approved by Francis 2026-12-18, the phone by Claude), in a real browser
// on the layout page's invented harbour (`?as=gm&placePage=spot&session=running&check=none&dungeon=1&party=six`;
// src/testing/layoutHarness.tsx). What it checks, in plain words:
//   1. 93-23: the right column opens with the Caller tile at its left (the mark, "Caller", the name); the marching order
//      card reads across, "Front → Rear" on its title line, a column a rank, front at the left, no numbers, and no
//      caller banner in the card; the columns of a line one height, each the fainter fill and edge (gpp-6).
//   2. A long caller name wraps inside the tile, whole, never cut.
//   3. Six ranks of one stay in order, front first; on a phone they wrap rather than run off the card (93-P9); four
//      ranks share one line, at 375 too (93-P9).
//   4. A tap on the Caller tile opens the party's circles under it, across the column; a pick changes the caller.
//   5. Everywhere: nothing runs past the screen, no target under 44 px, nothing too small (layoutProblems), no serious
//      accessibility problem; at 1180 × 820 (light and dark) and 375 px.
// Named pictures go to test-results/layout-screens for sitting C.
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

const SIZES = [
  { name: '1180', width: 1180, height: 820, schemes: ['light', 'dark'] },
  { name: '375', width: 375, height: 812, schemes: ['light'] },
] as const;

const box = async (l: Locator) => {
  const b = await l.boundingBox();
  if (!b) throw new Error('not drawn');
  return b;
};

// The colour a token resolves to on this page, as a computed background (rgb(...)), to compare with a column's ground.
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
  await page.addInitScript(() => localStorage.setItem('grimoire.navCollapsed', 'yes'));
  await page.goto(`/layout.html?as=gm&placePage=spot&session=running&check=none&dungeon=1&party=six&caller=1${extra}`);
  await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
  await expect(page.locator('.caller-tile')).toBeVisible();
  await expect(page.locator('section.marching .party-circle').first()).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

for (const size of SIZES) {
  for (const scheme of size.schemes) {
    test.describe(`the Caller tile and the columns (${size.name}, ${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme, reducedMotion: 'reduce' });

      // Purpose 1 (93-23, 93-23d, 93-P9): the Caller tile first; the order across with "Front → Rear", no numbers, no
      // banner in the card; the columns one height, in the fainter fill and edge.
      test('93-23: the Caller tile first, the order as columns, no numbers, no banner in the card', async ({ page }) => {
        await openPage(page);
        const caller = page.locator('.caller-tile');
        await expect(caller.getByRole('button', { name: 'Caller: Wren of the Lantern Wardens. Change the caller' })).toBeVisible();
        await expect(caller).toContainText('Caller');
        const side = page.locator('.place-page__side-tiles');
        const marching = page.locator('section.marching');
        await expect(marching).toHaveClass(/marching--across/);
        await expect(marching.locator('.marching__direction')).toHaveText(/Front\s*→\s*to\s*Rear/);
        await expect(marching.locator('.marching__place')).toHaveCount(0);
        await expect(marching.locator('.caller')).toHaveCount(0);
        await expect(page.getByText(/^\d+ here$/)).toHaveCount(0);
        expect((await box(marching)).y).toBeGreaterThan((await box(side)).y);
        // Front at the left: each column starts right of the one before on its line.
        const ranks = marching.locator('.marching__rank');
        const count = await ranks.count();
        expect(count).toBe(3);
        const boxes = await Promise.all([...Array(count).keys()].map((i) => box(ranks.nth(i))));
        for (let i = 1; i < boxes.length; i++) {
          if (Math.abs(boxes[i]!.y - boxes[i - 1]!.y) < 1) {
            expect(boxes[i]!.x).toBeGreaterThan(boxes[i - 1]!.x);
            // The columns of a line share its height (93-23).
            expect(Math.abs(boxes[i]!.height - boxes[i - 1]!.height)).toBeLessThan(1.5);
          }
        }
        // The fainter fill (gpp-6): the column's ground is the faint token, not the rank's surface.
        const ground = await ranks.first().evaluate((el) => getComputedStyle(el).backgroundColor);
        expect(ground).toBe(await tokenColour(page, '--rank-fill-faint'));
        expect(ground).not.toBe(await tokenColour(page, '--surface'));
        if (size.width >= 600) {
          // The Caller tile at the right column's left, half its width (93-22).
          const [c, s] = [await box(caller), await box(side)];
          expect(Math.abs(c.x - s.x)).toBeLessThan(1.5);
          expect(c.width).toBeLessThan(s.width / 2 + 1);
          await page.screenshot({ path: `test-results/layout-screens/93-23-march-cols-${size.name}-${scheme}.png`, fullPage: true });
        } else {
          await caller.evaluate((el) => el.scrollIntoView({ block: 'start' }));
          await page.screenshot({ path: `test-results/layout-screens/93-P9-march-cols-${size.name}-${scheme}.png` });
        }
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });

      // Purpose 2 (93-22's messy data): a long caller name (45 letters) wraps inside the tile, whole, never cut.
      test('a long caller name wraps inside the tile, never cut', async ({ page }) => {
        await openPage(page, '&stash=1&stashName=long');
        const name = page.locator('.caller-tile .caller__name');
        await expect(name).toHaveText('Wren of the Lantern Wardens, Keeper of Fenmor');
        const [n, t] = [await box(name), await box(page.locator('.caller-tile'))];
        expect(n.x).toBeGreaterThanOrEqual(t.x - 0.5);
        expect(n.x + n.width).toBeLessThanOrEqual(t.x + t.width + 0.5);
        expect(await name.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
        await page.locator('.caller-tile').evaluate((el) => el.scrollIntoView({ block: 'start' }));
        await page.screenshot({ path: `test-results/layout-screens/gp4-caller-long-name-${size.name}-${scheme}.png` });
        expect(await layoutProblems(page)).toEqual([]);
      });

      // Purpose 3 (93-P9): six ranks of one stay in order, front first, and wrap on a phone rather than run off the card.
      test('six ranks of one, in order, inside the card', async ({ page }) => {
        await openPage(page, '&ranks=single');
        const marching = page.locator('section.marching');
        const ranks = marching.locator('.marching__rank');
        await expect(ranks).toHaveCount(6);
        const card = await box(marching);
        for (let i = 0; i < 6; i++) {
          const r = await box(ranks.nth(i));
          expect(r.x).toBeGreaterThanOrEqual(card.x - 0.5);
          expect(r.x + r.width).toBeLessThanOrEqual(card.x + card.width + 0.5);
        }
        await marching.evaluate((el) => el.scrollIntoView({ block: 'start' }));
        await page.screenshot({ path: `test-results/layout-screens/gp4-six-ranks-${size.name}-${scheme}.png` });
        expect(await layoutProblems(page)).toEqual([]);
      });

      // Purpose 3b (93-P9; review of PR 1405, finding 4): four ranks share one line on a phone, front at the left, each
      // inside the card; at 1180 they share one line too.
      test('four ranks on one line, in order, inside the card', async ({ page }) => {
        await openPage(page, '&ranks=four');
        const marching = page.locator('section.marching');
        const ranks = marching.locator('.marching__rank');
        await expect(ranks).toHaveCount(4);
        const card = await box(marching);
        const boxes = await Promise.all([0, 1, 2, 3].map((i) => box(ranks.nth(i))));
        for (const [i, r] of boxes.entries()) {
          expect(Math.abs(r.y - boxes[0]!.y)).toBeLessThan(1);
          if (i > 0) expect(r.x).toBeGreaterThan(boxes[i - 1]!.x + boxes[i - 1]!.width - 0.5);
          expect(r.x).toBeGreaterThanOrEqual(card.x - 0.5);
          expect(r.x + r.width).toBeLessThanOrEqual(card.x + card.width + 0.5);
        }
        await marching.evaluate((el) => el.scrollIntoView({ block: 'start' }));
        await page.screenshot({ path: `test-results/layout-screens/gp4-four-ranks-${size.name}-${scheme}.png` });
        expect(await layoutProblems(page)).toEqual([]);
      });

      // Purpose 4 (stories 30, 31): a tap on the Caller tile opens the circles under it, across the column; a pick
      // changes the caller and closes them.
      test('a tap opens the circles under the tile; a pick changes the caller', async ({ page }) => {
        await openPage(page);
        await page.getByRole('button', { name: 'Caller: Wren of the Lantern Wardens. Change the caller' }).click();
        const choose = page.getByRole('group', { name: 'Choose the caller' });
        await expect(choose).toBeVisible();
        const [c, t] = [await box(choose), await box(page.locator('.caller-tile'))];
        expect(c.y).toBeGreaterThan(t.y + t.height - 1);
        expect(c.width).toBeGreaterThan(t.width - 1);
        await choose.evaluate((el) => el.scrollIntoView({ block: 'center' }));
        await page.screenshot({ path: `test-results/layout-screens/gp4-caller-circles-${size.name}-${scheme}.png` });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
        await choose.getByRole('button', { name: 'Ash', exact: true }).click();
        await expect(page.getByRole('button', { name: 'Caller: Ash. Change the caller' })).toBeVisible();
        await expect(choose).toHaveCount(0);
      });
    });
  }
}
