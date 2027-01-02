// The GM's turn in a dungeon (scene-build SB14, SB18, #1693; page 97, 97-G25), in a real browser on the layout page's
// invented harbour (`?as=gm&placePage=spot&session=running&check=none&dungeon=1`, and `dungeon=long` for a room named in
// 45 letters). What a character does is said aloud (pts-1), so the old Player Actions and its sheet (DT2, #948) are
// gone; its Next turn is the tile between Rules and Move on (#2357). What it checks, in plain words:
//   1. No Player Actions anywhere on the page; Next turn is one tap, a target of 44 px, inside its row.
//   2. Next turn moves the turn on from the place page, and stands there for the next one.
//   3. A long place name changes nothing of it.
//   4. Everywhere: nothing runs past the screen, no target under 44 px, nothing too small (layoutProblems), and no
//      serious accessibility problem; at 1180 × 820, the PC and 375 px, light and dark.
// Named pictures go to test-results/layout-screens for sitting C.
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';
import { stepTile } from './gmTiles.ts';

const SIZES = [
  { name: 'tablet', width: 1180, height: 820 },
  { name: 'pc', width: 1440, height: 900 },
  { name: 'phone', width: 375, height: 812 },
] as const;
const SCHEMES = ['light', 'dark'] as const;

const box = async (l: Locator) => {
  const b = await l.boundingBox();
  if (!b) throw new Error('not drawn');
  return b;
};

/** The turn the page's top says: its header's words, or its strip's where the header is folded. */
const atTurn = (page: Page, turn: number) => expect(page.locator('.scene-bar__session, .top-row__fold-turn').first()).toHaveText(new RegExp(`turn ${turn}$`, 'i'));

async function openPage(page: Page, flag: '1' | 'long') {
  await page.goto(`/layout.html?as=gm&placePage=spot&session=running&check=none&dungeon=${flag}`);
  await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
  await atTurn(page, 1);
  await page.evaluate(() => document.fonts.ready);
}

/** Next turn beside Move on: 44 px or more, inside its row, and the row inside the screen. */
async function nextTurnFits(page: Page, width: number) {
  const next = await stepTile(page);
  const row = await box(page.getByRole('group', { name: 'Where to', exact: true }));
  const b = await box(next);
  expect(b.height).toBeGreaterThanOrEqual(44);
  expect(b.width).toBeGreaterThanOrEqual(44);
  expect(b.x).toBeGreaterThanOrEqual(row.x - 1);
  expect(b.x + b.width).toBeLessThanOrEqual(row.x + row.width + 1);
  expect(row.x + row.width).toBeLessThanOrEqual(width);
  return next;
}

for (const size of SIZES) {
  for (const scheme of SCHEMES) {
    test.describe(`the GM's turn in a dungeon (${size.name}, ${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme, reducedMotion: 'reduce' });

      // Purposes 1, 2 (SB14, SB18, #2357): no Player Actions; Next turn beside Move on moves the turn on and still stands.
      test('no Player Actions; Next turn stands beside Move on and moves the turn on', async ({ page }) => {
        await openPage(page, '1');
        await expect(page.getByText('Player Actions')).toHaveCount(0);
        await expect(page.getByRole('group', { name: 'This turn' })).toHaveCount(0);
        await expect(page.getByText(/of \d+ ready/)).toHaveCount(0);
        const next = await nextTurnFits(page, size.width);
        await page.screenshot({ path: `test-results/layout-screens/97-g25-next-turn-${size.name}-${scheme}.png`, fullPage: true });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
        await next.click();
        await atTurn(page, 2);
        await expect(next).toBeVisible();
      });

      // Purpose 3 (messy data): a room named in 45 letters.
      test('messy: a long place name leaves Next turn whole', async ({ page }) => {
        await openPage(page, 'long');
        await expect(page.getByText('Player Actions')).toHaveCount(0);
        await nextTurnFits(page, size.width);
        await page.screenshot({ path: `test-results/layout-screens/97-g25-next-turn-messy-${size.name}-${scheme}.png`, fullPage: true });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });
    });
  }
}
