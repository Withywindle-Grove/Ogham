// The marching order as circles (plan dec-9-the-whole-scene S12; page 16 T10, R1; page 04 C3; one file since #1656), in a
// real browser on the layout page's invented harbour with a party of five (`?placePage=spot&session=running&party=five`).
// What it checks, in plain words:
//   * the caller is a tile over the card (#1669), named "Caller" and Wren's name, one button;
//   * five circles in one file, front to back; a circle whose hit points aren't set says "not set of 9" in its label;
//   * each is the circle alone (circles only, #1128: no bar, name or status on the card);
//   * Wren's lit light draws its ring and halo, and no line over the file names it (#1656);
//   * nothing scrolls sideways, every tap is 44 px, and axe finds no serious problem, in light and dark;
//   * no lock (B11 of docs/plans/scene-point-to-point.md; page 23, LA1, and page 18, PL1): the card carries no switch,
//     for the GM or a player; in a campaign locked before the lock went (`&lock=old`) a player still moves a character;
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
  await expect(file(page)).toBeVisible();
}

/** The same Scene as a player (Sam), with more options on the address (`&lock=old`, `&reorder=off`). */
async function openPlayerScene(page: Page, more = '') {
  await page.goto(`/layout.html?as=player&placePage=spot&session=running&party=five${more}`);
  await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
  // A player lands on their own character; the marching order lives on Scene.
  await openTab(page, 'Scene');
  await expect(file(page)).toBeVisible();
}

const file = (page: Page) => page.getByRole('list', { name: 'Marching order, front to back' });
/** The names in the file, front first. */
const names = (page: Page) => file(page).locator('.party-circle').evaluateAll((els) => els.map((el) => (el.getAttribute('aria-label') ?? '').split(/[,.]/)[0]!));
/** A player's "Edit marching order", the one item of the top row's ⋯ (#1683). */
async function pressEdit(page: Page) {
  // The Scene's ⋯ menu, not the Scene tab.
  // eslint-disable-next-line tome/layout-open-tab
  await page.getByRole('button', { name: 'Scene options' }).click();
  const edit = page.getByRole('button', { name: 'Edit marching order' });
  await expect(edit).toBeEnabled();
  await edit.click();
}

for (const size of [
  { name: 'phone', width: 375, height: 812 },
  { name: 'tablet', width: 1024, height: 768 },
] as const) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`the marching order as circles (${size.name}, ${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme });

      // Purpose: five circles in one file on one line, the caller a tile of its own (#1669); unset hit points say "not set of 9" in the label; the light is on its carrier's circle alone.
      test('five in one file, the caller a tile of its own', async ({ page }) => {
        await openScene(page);
        await expect(page.getByRole('button', { name: 'Caller: Wren of the Lantern Wardens', exact: true })).toBeVisible();
        // No lock (B11; page 23, LA1): the GM's card carries no switch.
        await expect(page.locator('section.marching').getByRole('switch')).toHaveCount(0);
        await expect(page.locator('section.marching').getByText(/lock/i)).toHaveCount(0);
        const places = file(page).getByRole('listitem');
        await expect(places).toHaveCount(5);
        await expect(page.getByRole('button', { name: /^Pell, not set of 9 hit points/ })).toHaveText('P');
        await expect(page.locator('section.marching .hp-bar, section.marching .status-ring__mark')).toHaveCount(0);
        const boxes = await Promise.all((await places.all()).map(async (one) => (await one.boundingBox())!));
        // The front at the right: each place left of the one before it, on one line.
        for (let i = 1; i < boxes.length; i += 1) {
          expect(Math.abs(boxes[i]!.y - boxes[0]!.y)).toBeLessThan(1);
          expect(boxes[i]!.x + boxes[i]!.width).toBeLessThanOrEqual(boxes[i - 1]!.x + 0.5);
        }
        // Wren's lit rushlight: the ring and halo on her circle, and no line of lights lit (#1656).
        await expect(page.locator('section.marching').getByText(/lights? lit/)).toHaveCount(0);
        await expect(page.locator('.party-circle--lit .party-circle__halo')).toHaveCount(1);
        await expect(page.locator('.party-circle--lit .party-circle__arc')).toHaveCount(1);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
        // The picture: the page made tall enough that the card shows whole, clear of the fixed bars.
        await page.setViewportSize({ width: size.width, height: 3000 });
        await page.locator('section.marching').screenshot({ path: `test-results/layout-screens/marching-circles-${size.width}-${scheme}.png` });
      });

      // Purpose (B11; page 18, PL1): a player's card carries no lock switch; and in a campaign locked before the lock
      // went, a player still moves a character at once, with no toast (the file shows it, 92-T; #1342; the Undo is the
      // log's), and moves them back the same way.
      test('a player sees no lock switch, and still moves a character in a campaign locked before, with no toast', async ({ page }) => {
        await openPlayerScene(page, '&lock=old');
        const card = page.locator('section.marching');
        await expect(card.getByRole('switch')).toHaveCount(0);
        await expect(card.getByText(/lock/i)).toHaveCount(0);
        const before = await names(page);
        const [first, second, ...rest] = before;
        await pressEdit(page);
        const list = page.getByRole('dialog', { name: 'Marching order' });
        await list.getByRole('button', { name: `Move ${second} forward` }).click();
        await expect.poll(() => names(page)).toEqual([second, first, ...rest]);
        await expect(page.locator('.toast')).toHaveCount(0);
        await list.getByRole('button', { name: `Move ${second} back` }).click();
        await expect.poll(() => names(page)).toEqual(before);
        await list.getByRole('button', { name: 'Close' }).click();
        expect(await layoutProblems(page)).toEqual([]);
      });

      // Purpose (B11, flag 5): with "Players can reorder marching order" off, "Edit marching order" is never a disabled
      // control for a player: it opens a pop-up with the plain reason, nothing moves, and the pop-up passes the layout
      // and accessibility checks.
      test('with players reordering off, a player\'s try opens a pop-up that says why', async ({ page }) => {
        await openPlayerScene(page, '&reorder=off');
        const before = await names(page);
        await pressEdit(page);
        const popUp = page.getByRole('dialog', { name: "Can't move them now" });
        await expect(popUp).toBeVisible();
        await expect(popUp.getByText('Only the GM sets the marching order in this campaign.')).toBeVisible();
        expect(await names(page)).toEqual(before);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });

      // Purpose (circles only, #1128; messy data): a long status is not written under a circle; the circle's label says
      // it, and the summary a player's tap on another's character opens has its ring.
      test('a long status: in the label and the pop-up, not on the card', async ({ page }) => {
        await openPlayerScene(page);
        await expect(page.locator('section.marching').getByText(/Bog-sickness/)).toHaveCount(0);
        const ash = page.locator('section.marching').getByRole('button', { name: /^Ash, .*Bog-sickness/ });
        await expect(ash).toHaveCount(1);
        await ash.click();
        // Its ring stands alone in the summary (97-P18, #1692): the name is the ring's label, and its own sheet's title.
        await page.getByRole('dialog', { name: 'Ash' }).getByRole('button', { name: /^Bog-sickness/ }).click();
        await expect(page.getByRole('dialog', { name: /^Bog-sickness/ })).toBeVisible();
        expect(await layoutProblems(page)).toEqual([]);
      });
    });
  }
}
