// A condition on a thing in the figures of the Player tab (#1878; docs/specs/pack-tab.md, PKT6), the app's own screen on the
// layout page (`?p1=spells&left=bent`, src/testing/layoutPlayerLeft.ts), in light and dark. No frame of its own: the longer
// words stand in the built tile, row and pop-up (99-P1, 99-P18). In plain words:
//   1. The weapon in hand says what is done to its damage, inside its tile; the pinned weapon's row and armour class too.
//   2. The weapon's pop-up names each condition as a line of its roll, and armour class's names the coat's.
//   3. Today's Player tab holds the same words in its weapon block.
//   Each: 44 px targets, no sideways scroll, nothing cut, axe clean. Pictures go to test-results/layout-screens (1878-*).
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems, waitForSettled } from './checks.ts';

const SIZES = [
  { width: 1440, height: 900 },
  { width: 1180, height: 820 },
  { width: 1024, height: 768 },
  { width: 820, height: 1180 },
  { width: 375, height: 812 },
] as const;

async function openPage(page: Page, tab: 'new' | 'today') {
  await page.goto(`/layout.html?as=player${tab === 'new' ? '&new=player' : ''}&p1=spells&left=bent`);
  await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
  await expect(tab === 'new' ? page.locator('.weapon-tile__roll') : page.getByRole('region', { name: 'Weapon in hand' }).locator('.weapon-in-hand__roll')).toHaveCount(2);
  await page.evaluate(() => document.fonts.ready);
}

async function sound(page: Page, scope?: string) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), 'no sideways scroll').toBeLessThanOrEqual(0);
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page, scope)).toEqual([]);
}

/** The inner part is drawn, and stands inside the outer one. */
async function inside(inner: Locator, outer: Locator) {
  const [a, b] = [(await inner.boundingBox())!, (await outer.boundingBox())!];
  expect(a.width).toBeGreaterThan(20);
  expect(a.x).toBeGreaterThanOrEqual(b.x - 0.5);
  expect(a.x + a.width).toBeLessThanOrEqual(b.x + b.width + 0.5);
  expect(a.y + a.height).toBeLessThanOrEqual(b.y + b.height + 0.5);
}

for (const scheme of ['light', 'dark'] as const) {
  for (const size of SIZES) {
    const at = `${size.width}-${scheme}`;

    test.describe(`conditions in the figures (${size.width} px, ${scheme})`, () => {
      test.use({ viewport: size, colorScheme: scheme, reducedMotion: 'reduce' });
      const shot = (page: Page, name: string) => page.screenshot({ path: `test-results/layout-screens/1878-${name}-${at}.png` });

      // Purpose 1 and 2: the new Player tab's tile, row and pop-ups.
      test('the new Player tab', async ({ page }) => {
        await openPage(page, 'new');
        const tile = page.locator('.weapon-tile');
        await expect(tile.locator('.weapon-tile__roll').last()).toContainText('damage, halved, at least 1');
        await expect(page.locator('.hand-row').filter({ hasText: 'Eel knife' })).toContainText('d4 −1 damage');
        for (const n of [0, 1]) await inside(tile.locator('.weapon-tile__roll').nth(n), tile);
        await shot(page, 'player-tab');
        await sound(page);

        await tile.click();
        const popup = page.getByRole('dialog', { name: 'Reed spear' });
        await expect(popup.locator('.item-popup__roll')).toHaveCount(2);
        await expect(popup.locator('.item-popup__roll').last()).toContainText('Round the half up.');
        await waitForSettled(page, 'the pop-up');
        // The condition's name stays whole, on one line, beside what it does.
        const lines = await popup.getByText('Waterlogged', { exact: true }).evaluate((el) => {
          const range = document.createRange();
          range.selectNodeContents(el.firstChild!);
          return range.getClientRects().length;
        });
        expect(lines).toBe(1);
        await shot(page, 'weapon-pop-up');
        await sound(page, '[role="dialog"]');
        await page.keyboard.press('Escape');
        await expect(page.getByRole('dialog')).toHaveCount(0);

        await page.getByRole('button', { name: /^Armour class/ }).click();
        await expect(page.getByRole('dialog')).toContainText('Waxed coat, Torn');
        await waitForSettled(page, 'the pop-up');
        await shot(page, 'armour-pop-up');
        await sound(page, '[role="dialog"]');
      });

      // Purpose 3: today's Player tab.
      test('today’s Player tab', async ({ page }) => {
        await openPage(page, 'today');
        const block = page.locator('.weapon-in-hand').first();
        await expect(block.locator('.weapon-in-hand__roll').last()).toContainText('damage, halved, at least 1');
        for (const n of [0, 1]) await inside(block.locator('.weapon-in-hand__roll').nth(n), block);
        await shot(page, 'today');
        await sound(page);
      });
    });
  }
}
