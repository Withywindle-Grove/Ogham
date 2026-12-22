// The Caller tile over the marching order on the GM's Scene page (GP4 #1388; pp93-1; the tile's place and look are
// page 97's since #1669, frames 97-G1 and 97-H2; the order itself is one file since #1656: marchingFile.spec.ts), in a
// real browser on the layout page's invented harbour
// (`?as=gm&placePage=spot&session=running&check=none&dungeon=1&party=six`; src/testing/layoutHarness.tsx). What it
// checks, in plain words:
//   1. The top row opens with the Caller tile at its left (the mark and the name); the marching order card is under the
//      row, with no numbers and no caller banner in the card.
//   2. A long caller name wraps inside the tile, whole, never cut.
//   3. However the rows were stored (one to three a row, `&ranks=four`; one a row, `&ranks=single`), the order draws as
//      the same one file on one line, inside the card, at 375 too.
//   4. A tap on the Caller tile opens the party's circles under the row, across it; a pick changes the caller.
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

const callerTile = (page: Page) => page.getByRole('button', { name: /^Caller: / });
const topRow = (page: Page) => page.locator('.scene-page__area[data-area="top"]');

async function openPage(page: Page, extra = '') {
  await page.addInitScript(() => localStorage.setItem('grimoire.navCollapsed', 'yes'));
  await page.goto(`/layout.html?as=gm&placePage=spot&session=running&check=none&dungeon=1&party=six&caller=1${extra}`);
  await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
  await expect(callerTile(page)).toBeVisible();
  await expect(page.locator('section.marching .party-circle').first()).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

for (const size of SIZES) {
  for (const scheme of size.schemes) {
    test.describe(`the Caller tile and the order (${size.name}, ${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme, reducedMotion: 'reduce' });

      // Purpose 1 (97-G1, 97-H2): the Caller tile first; the order under it, no numbers, no banner in the card.
      test('the Caller tile first, the order under it, no numbers, no banner in the card', async ({ page }) => {
        await openPage(page);
        const caller = page.getByRole('button', { name: 'Caller: Wren of the Lantern Wardens', exact: true });
        await expect(caller).toHaveText('Wren of the Lantern Wardens');
        const row = topRow(page);
        const marching = page.locator('section.marching');
        await expect(marching.getByText(/^\d+$/)).toHaveCount(0);
        await expect(marching.locator('.caller')).toHaveCount(0);
        await expect(page.getByText(/^\d+ here$/)).toHaveCount(0);
        // The Caller tile at the row's left, a third of its width.
        const [c, r] = [await box(caller), await box(row)];
        expect((await box(marching)).y).toBeGreaterThanOrEqual(r.y + r.height - 0.5);
        expect(Math.abs(c.x - r.x)).toBeLessThan(1.5);
        expect(c.width).toBeLessThan(r.width / 3 + 1);
        if (size.width >= 600) {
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
        const name = callerTile(page).locator('.raised-tile__word');
        await expect(name).toHaveText('Wren of the Lantern Wardens, Keeper of Fenmor');
        const [n, t] = [await box(name), await box(callerTile(page))];
        expect(n.x).toBeGreaterThanOrEqual(t.x - 0.5);
        expect(n.x + n.width).toBeLessThanOrEqual(t.x + t.width + 0.5);
        expect(n.y + n.height).toBeLessThanOrEqual(t.y + t.height + 0.5);
        expect(await name.evaluate((el) => el.scrollWidth <= el.clientWidth + 1 && el.scrollHeight <= el.clientHeight + 1)).toBe(true);
        await callerTile(page).evaluate((el) => el.scrollIntoView({ block: 'start' }));
        await page.screenshot({ path: `test-results/layout-screens/gp4-caller-long-name-${size.name}-${scheme}.png` });
        expect(await layoutProblems(page)).toEqual([]);
      });

      for (const stored of ['single', 'four'] as const) {
        // Purpose 3 (#1656): stored one a row or one to three a row, the six draw as one file on one line, the front at
        // the right, inside the card.
        test(`stored rows (${stored}) draw as one file on one line, inside the card`, async ({ page }) => {
          await openPage(page, `&ranks=${stored}`);
          const marching = page.locator('section.marching');
          const places = marching.getByRole('listitem');
          await expect(places).toHaveCount(6);
          const card = await box(marching);
          const boxes = await Promise.all([0, 1, 2, 3, 4, 5].map((i) => box(places.nth(i))));
          for (const [i, r] of boxes.entries()) {
            expect(Math.abs(r.y - boxes[0]!.y)).toBeLessThan(1);
            if (i > 0) expect(r.x + r.width).toBeLessThan(boxes[i - 1]!.x + 0.5);
            expect(r.x).toBeGreaterThanOrEqual(card.x - 0.5);
            expect(r.x + r.width).toBeLessThanOrEqual(card.x + card.width + 0.5);
          }
          expect(await layoutProblems(page)).toEqual([]);
        });
      }

      // Purpose 4 (stories 30, 31): a tap on the Caller tile opens the circles under the row, across it; a pick changes
      // the caller and closes them.
      test('a tap opens the circles under the tile; a pick changes the caller', async ({ page }) => {
        await openPage(page);
        await callerTile(page).click();
        const choose = page.getByRole('group', { name: 'Choose the caller' });
        await expect(choose).toBeVisible();
        const [c, t] = [await box(choose), await box(callerTile(page))];
        expect(c.y).toBeGreaterThan(t.y + t.height - 1);
        expect(c.width).toBeGreaterThan(t.width - 1);
        await choose.evaluate((el) => el.scrollIntoView({ block: 'center' }));
        await page.screenshot({ path: `test-results/layout-screens/gp4-caller-circles-${size.name}-${scheme}.png` });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
        await choose.getByRole('button', { name: 'Ash', exact: true }).click();
        await expect(page.getByRole('button', { name: 'Caller: Ash', exact: true })).toBeVisible();
        await expect(choose).toHaveCount(0);
      });
    });
  }
}
