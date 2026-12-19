// The marching order as circles (plan dec-9-the-whole-scene S12; page 16 T10, R1; page 04 C3), in a real browser on
// the layout page's invented harbour with a party of five (`?placePage=spot&session=running&party=five`). What it
// checks, in plain words:
//   * the card's head is the caller's banner, "Caller" and Wren's name, one button;
//   * five circles in two ranks, front to back; a circle whose hit points aren't set says "not set of 9" in its label;
//   * the GM's order reads across, "Front → Rear" at the top (#1133 B, G4): the circles in a rank sit one above the
//     other 8 px apart or more, inside their rank's box, each the circle alone (circles only, #1128: no bar, name or
//     status on the card), the front rank at the left;
//   * Wren's lit light draws its ring and halo, and the line over the ranks names it;
//   * nothing scrolls sideways, every tap is 44 px, and axe finds no serious problem, in light and dark;
//   * no lock (B11 of docs/plans/scene-point-to-point.md; page 23, LA1, and page 18, PL1): the card carries no switch,
//     for the GM or a player; in a campaign locked before the lock went (`&lock=old`) a player still moves a rank;
//     with "Players can reorder marching order" off (`&reorder=off`) a player's try opens a pop-up that says why;
//   * a long status is in the circle's label and its pop-up, not written on the card (#1128).
// It also keeps a picture of the card at each size (test-results/layout-screens), for the as-built pictures.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { openTab } from './playerTabs.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

async function openScene(page: Page) {
  await page.goto('/layout.html?as=gm&placePage=spot&session=running&party=five');
  await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
  await expect(page.getByRole('list', { name: 'Marching order, front to back' })).toBeVisible();
}

/** The same Scene as a player (Sam), with more options on the address (`&lock=old`, `&reorder=off`). */
async function openPlayerScene(page: Page, more = '') {
  await page.goto(`/layout.html?as=player&placePage=spot&session=running&party=five${more}`);
  await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
  // A player lands on their own character; the marching order lives on Scene.
  await openTab(page, 'Scene');
  await expect(page.getByRole('list', { name: 'Marching order, front to back' })).toBeVisible();
}

/** A rank's hidden slider (what a screen reader and the arrow keys move), front first. */
const rankSlider = (page: Page, index: number) => page.getByRole('list', { name: 'Marching order, front to back' }).getByRole('listitem').nth(index).getByRole('slider');
/** How many circles each rank holds, front to back. */
const rankSizes = async (page: Page) => {
  const ranks = await page.getByRole('list', { name: 'Marching order, front to back' }).getByRole('listitem').all();
  return Promise.all(ranks.map((r) => r.locator('.party-circle').count()));
};

for (const size of [
  { name: 'phone', width: 375, height: 812 },
  { name: 'tablet', width: 1024, height: 768 },
] as const) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`the marching order as circles (${size.name}, ${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme });

      // Purpose: the caller's banner heads the card; five circles in two ranks, each inside its rank, 8 px apart on one line (circles only, #1128, so three fit a phone); unset hit points say "not set of 9" in the label.
      test('five in two ranks, under the caller', async ({ page }) => {
        await openScene(page);
        await expect(page.getByRole('button', { name: 'Caller: Wren of the Lantern Wardens. Change the caller' })).toBeVisible();
        // No lock (B11; page 23, LA1): the GM's card carries no switch.
        await expect(page.locator('section.marching').getByRole('switch')).toHaveCount(0);
        await expect(page.locator('section.marching').getByText(/lock/i)).toHaveCount(0);
        const ranks = page.getByRole('list', { name: 'Marching order, front to back' }).getByRole('listitem');
        await expect(ranks).toHaveCount(2);
        await expect(ranks.nth(1).locator('.party-circle')).toHaveCount(3);
        await expect(page.getByRole('button', { name: /^Pell, not set of 9 hit points/ })).toHaveText('P');
        await expect(page.locator('section.marching .hp-bar, section.marching .status-ring__mark')).toHaveCount(0);
        // #1133 B, G4 (Francis, 2026-12-17): the GM's order reads as the players' does, across: "Front → Rear" at the
        // top, the front rank at the left, each rank a column, its circles one above the other, 8 px apart.
        await expect(page.locator('section.marching')).toHaveClass(/marching--across/);
        await expect(page.locator('section.marching .marching__direction')).toHaveText(/Front\s*→?\s*(to)?\s*Rear/);
        const rankBoxes = [];
        for (let r = 0; r < 2; r += 1) {
          const box = (await ranks.nth(r).locator('.marching__rank').boundingBox())!;
          rankBoxes.push(box);
          const circles = await ranks.nth(r).locator('.party-circle').all();
          const boxes = await Promise.all(circles.map(async (c) => (await c.boundingBox())!));
          for (const b of boxes) {
            expect(b.y).toBeGreaterThanOrEqual(box.y - 0.5);
            expect(b.y + b.height).toBeLessThanOrEqual(box.y + box.height + 0.5);
          }
          // One above the other, 8 px apart, a phone too (circles only, #1128).
          for (let i = 1; i < boxes.length; i += 1) {
            expect(boxes[i]!.y - (boxes[i - 1]!.y + boxes[i - 1]!.height)).toBeGreaterThanOrEqual(7.5);
          }
        }
        // The front rank at the left of the next.
        expect(rankBoxes[0]!.x + rankBoxes[0]!.width).toBeLessThanOrEqual(rankBoxes[1]!.x + 0.5);
        // Wren's lit rushlight: the ring and halo on her circle, and the line naming the light lit.
        await expect(page.getByText(/^One light lit: Wren of the Lantern Wardens’ rushlight, /)).toBeVisible();
        await expect(page.locator('.party-circle--lit .party-circle__halo')).toHaveCount(1);
        await expect(page.locator('.party-circle--lit .party-circle__arc')).toHaveCount(1);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
        // The picture: the page made tall enough that the card shows whole, clear of the fixed bars.
        await page.setViewportSize({ width: size.width, height: 3000 });
        await page.locator('section.marching').screenshot({ path: `test-results/layout-screens/marching-circles-${size.width}-${scheme}.png` });
      });

      // Purpose (B11; page 18, PL1): a player's card carries no lock switch; and in a campaign locked before the lock
      // went, a player still moves a rank at once, with no toast (the ranks show it, 92-T; #1342; the Undo is the
      // log's), and moves it back the same way.
      test('a player sees no lock switch, and still moves a rank in a campaign locked before, with no toast', async ({ page }) => {
        await openPlayerScene(page, '&lock=old');
        const card = page.locator('section.marching');
        await expect(card.getByRole('switch')).toHaveCount(0);
        await expect(card.getByText(/lock/i)).toHaveCount(0);
        expect(await rankSizes(page)).toEqual([2, 3]);
        await rankSlider(page, 1).focus();
        await page.keyboard.press('ArrowUp');
        await expect.poll(() => rankSizes(page)).toEqual([3, 2]);
        await expect(page.locator('.toast')).toHaveCount(0);
        await rankSlider(page, 0).focus();
        await page.keyboard.press('ArrowDown');
        await expect.poll(() => rankSizes(page)).toEqual([2, 3]);
        expect(await layoutProblems(page)).toEqual([]);
      });

      // Purpose (B11, flag 5): with "Players can reorder marching order" off, a player's rank is never a disabled
      // control: trying to move it opens a pop-up with the plain reason, nothing moves, and the pop-up passes the
      // layout and accessibility checks.
      test('with players reordering off, a player\'s try opens a pop-up that says why', async ({ page }) => {
        await openPlayerScene(page, '&reorder=off');
        const slider = rankSlider(page, 1);
        await expect(slider).toBeEnabled();
        await slider.focus();
        await page.keyboard.press('ArrowUp');
        const popUp = page.getByRole('dialog', { name: "Can't move them now" });
        await expect(popUp).toBeVisible();
        await expect(popUp.getByText('Only the GM sets the marching order in this campaign.')).toBeVisible();
        expect(await rankSizes(page)).toEqual([2, 3]);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });

      // Purpose (circles only, #1128; messy data): a long status is no longer written under a circle; the circle's
      // label says it, and the pop-up a tap opens lists it.
      test('a long status: in the label and the pop-up, not on the card', async ({ page }) => {
        await openScene(page);
        await expect(page.locator('section.marching').getByText(/Bog-sickness/)).toHaveCount(0);
        const ash = page.getByRole('button', { name: /^Ash, .*Bog-sickness/ });
        await expect(ash).toHaveCount(1);
        await ash.click();
        await expect(page.getByRole('dialog', { name: 'Ash' }).getByText(/Bog-sickness/).first()).toBeVisible();
        expect(await layoutProblems(page)).toEqual([]);
      });
    });
  }
}
