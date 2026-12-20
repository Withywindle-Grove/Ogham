// FX2-6 (#747): the star in the player's own view, and the moves, as page 72 draws them (docs/design/mockups/december/
// 72-fixes-loop-2-sitting-a.html, frame 72-B1, approved 2026-12-07; the PC does not differ; B1: the star on abilities
// and traits only), on the shared P1-like character (src/testing/layoutP1Character.ts, heads starmoves and starfull),
// at 1180 × 820, the PC and 375, light and dark. Purposes, each a plain sentence:
//   1. 72-B1: a pinned one's pop-up ends with one row, "Order in At hand" at its left and two 44 px square icon buttons
//      at its right, 8 px apart, named for the entry; the star in its head is pressed. The messy case: the 48-letter
//      picked gift, in the middle of three, so both buttons show beside its long name.
//   2. A tap on the down button moves it at once, the pop-up stays open, and the last one has no down button.
//   3. Item 8: a picked trait opened from its chip under Traits carries the star, a 44 px target.
//   4. At the limit of pins the star stays a button, and a tap says why in the pop-up from the star (92-8).
//   5. Everywhere: nothing runs past the screen, no target under 44 px, no serious accessibility problem.
// Named pictures go to test-results/layout-screens for sitting C.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

const SIZES = [
  { name: 'tablet', width: 1180, height: 820 },
  { name: 'pc', width: 1440, height: 900 },
  { name: 'phone', width: 375, height: 812 },
] as const;
const SCHEMES = ['light', 'dark'] as const;
const LONG = 'Gift of the Long Halls beneath the Drowned Cairn';

async function openPlayer(page: Page, head: string, size: (typeof SIZES)[number], scheme: 'light' | 'dark') {
  await page.emulateMedia({ colorScheme: scheme });
  await page.setViewportSize({ width: size.width, height: size.height });
  await page.goto(`/layout.html?as=player&p1=${head}`);
  await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
  await expect(page.getByRole('region', { name: 'Vitals' })).toBeVisible();
  await expect(page.getByText('Opening…')).toHaveCount(0);
  await page.evaluate(() => document.fonts.ready);
}

const square = async (page: Page, name: string) => {
  const box = (await page.getByRole('button', { name, exact: true }).boundingBox())!;
  expect(box.width).toBeGreaterThanOrEqual(44);
  expect(box.height).toBeGreaterThanOrEqual(44);
  expect(Math.abs(box.width - box.height)).toBeLessThanOrEqual(1);
  return box;
};

for (const size of SIZES) {
  for (const scheme of SCHEMES) {
    test(`72-B1: "Order in At hand" and two 44 px icon buttons, the long name in the middle (${size.name}, ${scheme})`, async ({ page }) => {
      await openPlayer(page, 'starmoves', size, scheme);
      const list = page.getByRole('region', { name: 'Abilities and traits' });
      await list.getByRole('button', { name: new RegExp(`^${LONG}, pinned`) }).click();
      const dialog = page.getByRole('dialog', { name: LONG });
      await expect(dialog).toBeVisible();
      await expect(dialog.getByRole('button', { name: 'Unpin' })).toHaveAttribute('aria-pressed', 'true');
      const moves = dialog.getByRole('group', { name: 'Order in At hand' });
      await moves.scrollIntoViewIfNeeded();
      const words = (await moves.getByText('Order in At hand').boundingBox())!;
      const up = await square(page, `Move ${LONG} up in At hand`);
      const down = await square(page, `Move ${LONG} down in At hand`);
      // The words at the left, the buttons at the right, up then down, 8 px apart, on one line.
      expect(words.x + words.width).toBeLessThanOrEqual(up.x);
      expect(Math.round(down.x - (up.x + up.width))).toBe(8);
      expect(Math.abs(up.y - down.y)).toBeLessThanOrEqual(1);
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page, '[role="dialog"]')).toEqual([]);
      await page.screenshot({ path: `test-results/layout-screens/72-B1-pinned-moves-${size.name}-${scheme}.png` });
      // Down: it moves at once, the pop-up stays open, and now last it has no down button.
      await moves.getByRole('button', { name: `Move ${LONG} down in At hand` }).click();
      await expect(moves.getByRole('button', { name: `Move ${LONG} down in At hand` })).toHaveCount(0);
      await expect(dialog).toBeVisible();
      await expect(moves.getByRole('button', { name: `Move ${LONG} up in At hand` })).toBeVisible();
      await expect(list.locator('.pinned-box').last()).toHaveText(new RegExp(LONG));
    });

    test(`item 8: a picked trait's own pop-up carries the star (${size.name}, ${scheme})`, async ({ page }) => {
      await openPlayer(page, 'starmoves', size, scheme);
      await page.getByRole('button', { name: /^Traits/ }).click();
      await page.getByRole('dialog', { name: 'Traits' }).getByRole('button', { name: 'Bark hide: open its entry' }).click();
      const dialog = page.getByRole('dialog', { name: 'Bark hide' });
      await expect(dialog).toBeVisible();
      await square(page, 'Pin to top');
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page, '[role="dialog"]')).toEqual([]);
      await page.screenshot({ path: `test-results/layout-screens/72-B1-picked-star-${size.name}-${scheme}.png` });
    });

    test(`the star at the limit of pins stays a button and says why (${size.name}, ${scheme})`, async ({ page }) => {
      await openPlayer(page, 'starfull', size, scheme);
      await page.getByRole('button', { name: /^Abilities/ }).click();
      await page.getByRole('dialog', { name: 'Abilities' }).getByRole('button', { name: /^Oath of light/ }).click();
      const entry = page.getByRole('dialog', { name: 'Oath of light' });
      await entry.getByRole('button', { name: 'Pin to top' }).click();
      // The reason is the pop-up from the tapped star (92-8, page 92 part 2), no longer a dialog of its own.
      const why = page.locator('body > .button-tip').getByRole('status');
      await expect(why).toBeVisible();
      await expect(why.getByText("Can't pin Oath of light")).toBeVisible();
      await expect(why.getByText('A character can have 24 pins. Unpin one to make room.')).toBeVisible();
      expect(await layoutProblems(page)).toEqual([]);
    });
  }
}
