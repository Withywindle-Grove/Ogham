// FX2-6 (#747): the star in the player's own view, and the moves, as page 72 draws them (docs/design/mockups/december/
// 72-fixes-loop-2-sitting-a.html, frame 72-B1, approved 2026-12-07; the PC does not differ; B1: the star on abilities
// and traits only), on the shared P1-like character (src/testing/layoutP1Character.ts, heads abilitybookmessy, starmoves
// and starfull), at 1180 × 820, the PC and 375, light and dark. On the new Player tab the pinned rows with an act keep
// their order at the left (99-P2), and a trait's star is in the Abilities book (99-P10). Purposes, each a plain sentence:
//   1. 72-B1: a pinned one's pop-up has one row, "Order" at its left (the drawing's "in At hand" went with that list, PR
//      2201's PT-12) and two 44 px square icon buttons at its right, 8 px apart, named for the entry; the star in its head is pressed. The messy case: a 48-letter ability, in
//      the middle of three, so both buttons show beside its long name.
//   2. A tap on the down button moves it at once, the pop-up stays open, and the last one has no down button.
//   3. Item 8: a picked trait carries the star in the Abilities book, a 44 px target.
//   4. At the limit of pins the star stays a button, and a tap says why in the pop-up from the star (92-8).
//   5. Everywhere: nothing runs past the screen, no target under 44 px, no serious accessibility problem.
// Named pictures go to test-results/layout-screens for sitting C.
import { expect, type Locator, type Page } from '@playwright/test';
import { LONG_QUELL, MUD_STRIDE } from '../../src/testing/layoutP1Ability.ts';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

const SIZES = [
  { name: 'tablet', width: 1180, height: 820 },
  { name: 'pc', width: 1440, height: 900 },
  { name: 'phone', width: 375, height: 812 },
] as const;
const SCHEMES = ['light', 'dark'] as const;

async function openPlayer(page: Page, head: string, size: (typeof SIZES)[number], scheme: 'light' | 'dark') {
  await page.emulateMedia({ colorScheme: scheme });
  await page.setViewportSize({ width: size.width, height: size.height });
  await page.goto(`/layout.html?as=player&new=player&p1=${head}`);
  await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
  await expect(page.getByRole('region', { name: 'Vitals' })).toBeVisible();
  await expect(page.getByText('Opening…')).toHaveCount(0);
  await page.evaluate(() => document.fonts.ready);
}

/** The Abilities book, from the Character part. */
async function openAbilities(page: Page): Promise<Locator> {
  await page.getByRole('button', { name: 'Character', exact: true }).click();
  await page.getByRole('button', { name: 'Abilities', exact: true }).click();
  const book = page.getByRole('dialog', { name: 'Abilities', exact: true });
  await expect(book).toBeVisible();
  return book;
}

const square = async (button: Locator) => {
  const box = (await button.boundingBox())!;
  expect(box.width).toBeGreaterThanOrEqual(43.5);
  expect(box.height).toBeGreaterThanOrEqual(43.5);
  expect(Math.abs(box.width - box.height)).toBeLessThanOrEqual(1);
  return box;
};

for (const size of SIZES) {
  for (const scheme of SCHEMES) {
    // Purposes 1, 2.
    test(`72-B1: "Order" and two 44 px icon buttons, the long name in the middle (${size.name}, ${scheme})`, async ({ page }) => {
      await openPlayer(page, 'abilitybookmessy', size, scheme);
      // Two more abilities with uses pinned after the long one, so three stand in its list.
      const book = await openAbilities(page);
      for (const name of ['Steady flame', MUD_STRIDE]) {
        await book.getByRole('button', { name: `Pin ${name} to top` }).click();
        await expect(book.getByRole('button', { name: `Unpin ${name}` })).toBeVisible();
      }
      await book.getByRole('button', { name: 'Close', exact: true }).click();
      await expect(book).toHaveCount(0);
      const rows = page.getByRole('list', { name: 'Pinned abilities' }).locator('.hand-row__open');
      await expect(rows).toHaveCount(3);
      await rows.filter({ hasText: LONG_QUELL }).click();
      const dialog = page.getByRole('dialog', { name: LONG_QUELL });
      await expect(dialog).toBeVisible();
      await expect(dialog.getByRole('button', { name: 'Unpin' })).toHaveAttribute('aria-pressed', 'true');
      const moves = dialog.getByRole('group', { name: 'Order', exact: true });
      const [upButton, downButton] = [moves.getByRole('button', { name: `Move ${LONG_QUELL} up`, exact: true }), moves.getByRole('button', { name: `Move ${LONG_QUELL} down`, exact: true })];
      // First of the three, it has no up button; down puts it in the middle.
      await expect(upButton).toHaveCount(0);
      await downButton.click();
      await expect(upButton).toBeVisible();
      await expect(rows.nth(1)).toContainText(LONG_QUELL);
      await moves.scrollIntoViewIfNeeded();
      const words = (await moves.getByText('Order', { exact: true }).boundingBox())!;
      const [up, down] = [await square(upButton), await square(downButton)];
      // The words at the left, the buttons at the right, up then down, 8 px apart, on one line.
      expect(words.x + words.width).toBeLessThanOrEqual(up.x);
      expect(Math.round(down.x - (up.x + up.width))).toBe(8);
      expect(Math.abs(up.y - down.y)).toBeLessThanOrEqual(1);
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page, '[role="dialog"]')).toEqual([]);
      await page.screenshot({ path: `test-results/layout-screens/72-B1-pinned-moves-${size.name}-${scheme}.png` });
      // Down: it moves at once, the pop-up stays open, and now last it has no down button.
      await downButton.click();
      await expect(downButton).toHaveCount(0);
      await expect(dialog).toBeVisible();
      await expect(upButton).toBeVisible();
      await expect(rows.last()).toContainText(LONG_QUELL);
    });

    // Purpose 3.
    test(`item 8: a picked trait carries the star in the Abilities book (${size.name}, ${scheme})`, async ({ page }) => {
      await openPlayer(page, 'starmoves', size, scheme);
      const book = await openAbilities(page);
      await square(book.getByRole('button', { name: 'Pin Bark hide to top' }));
      await book.getByRole('button', { name: 'Bark hide', exact: true }).click();
      await expect(book.getByRole('article').getByRole('heading', { name: 'Bark hide', exact: true })).toBeVisible();
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page, '[role="dialog"]')).toEqual([]);
      await page.screenshot({ path: `test-results/layout-screens/72-B1-picked-star-${size.name}-${scheme}.png` });
    });

    // Purpose 4.
    test(`the star at the limit of pins stays a button and says why (${size.name}, ${scheme})`, async ({ page }) => {
      await openPlayer(page, 'starfull', size, scheme);
      const book = await openAbilities(page);
      await book.getByRole('button', { name: 'Pin Oath of light to top' }).click();
      // The reason is the pop-up from the tapped star (92-8, page 92 part 2), no longer a dialog of its own.
      const why = page.locator('.button-tip').getByRole('status');
      await expect(why).toBeVisible();
      await expect(why.getByText("Can't pin Oath of light")).toBeVisible();
      await expect(why.getByText('A character can have 24 pins. Unpin one to make room.')).toBeVisible();
      await expect(book.getByRole('button', { name: 'Pin Oath of light to top' })).toBeVisible();
      expect(await layoutProblems(page)).toEqual([]);
    });
  }
}
