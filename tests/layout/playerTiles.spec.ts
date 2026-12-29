// The Player tab's hit points tile and its states (LA-T4, #900; la-5; page 79, approved 2026-12-09, then page 99,
// approved 2026-12-22), in a real browser on the layout page (`?as=player&p1=…`, src/testing/layoutP1Character.ts), in
// light and dark. (Its checks of the head's band, the tiles' order, the phone's notices box, the weapon's Attack and
// the 820 px share were of the old page, gone with #1850: tests/layout/playerPage.spec.ts and playerPageLeft.spec.ts
// check the page's own.) What it checks, in plain words:
//   4. The states keep inside the screen at 1180 and 375 px: no weapon in hand and 0 hit points (`bare`), no light at
//      all and 999 of 999 (`packless`), Down with a long name (`messy&down=1`): no sideways scroll, nothing cut, every
//      target 44 px, each saved as a picture for the status text.
//   5. At 1180 px landscape, for a two-figure character ("11 of 16"), the − and + stand on the figure's row, at its
//      right and inside the tile, each 44 px or more (Francis, sitting C, 11 Dec 2026; #900's flag, 79-11).
//   6. At 1024 px landscape too (mpa-6, #1170, frame 89-R3); saved as a picture for the status text.
//   9. At 1024 px, 999 of 999 (`packless`): the figure is not cut, and the − and + are inside the tile, clear of it, each
//      44 px or more (mpa-6, #1170); saved as a picture.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { layoutProblems } from './checks.ts';

const PHONE = { width: 375, height: 812 };
const TABLET = { width: 1180, height: 820 };
const TABLET_SMALL = { width: 1024, height: 768 };

async function openPlayer(page: Page, p1: string, theme: 'light' | 'dark') {
  await page.emulateMedia({ colorScheme: theme });
  await page.goto(`/layout.html?as=player&p1=${p1}`);
  await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
  await expect(page.locator('.player-page .vitals__hp')).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

const boxOf = async (page: Page, selector: string) => (await page.locator(selector).first().boundingBox())!;

for (const theme of ['light', 'dark'] as const) {
  test.describe(`the Player tab's tiles (${theme})`, () => {
    // Purposes 5 and 6.
    for (const viewport of [TABLET, TABLET_SMALL]) {
      test(`at ${viewport.width} px the − and + stand on the hit points figure's row, at its right, each a 44 px target`, async ({ page }) => {
        await page.setViewportSize(viewport);
        await openPlayer(page, '1', theme);
        const tile = await boxOf(page, '.vitals__hp');
        const figure = await boxOf(page, '.vitals__hp .hp-box__figure');
        const steps = page.locator('.vitals__hp .stepper__step');
        await expect(steps).toHaveCount(2);
        for (const step of await steps.all()) {
          const box = (await step.boundingBox())!;
          expect(box.y).toBeGreaterThanOrEqual(figure.y - 0.5);
          expect(box.y).toBeLessThan(figure.y + figure.height);
          expect(box.x).toBeGreaterThanOrEqual(figure.x + figure.width - 0.5);
          expect(box.x + box.width).toBeLessThanOrEqual(tile.x + tile.width + 0.5);
          expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
        }
        await page.screenshot({ path: `test-results/layout-screens/la5-player-tablet-${viewport.width}-${theme}.png` });
        expect(await layoutProblems(page)).toEqual([]);
      });
    }

    // Purpose 9.
    test('at 1024 px 999 of 999 is not cut, the − and + inside the tile, clear of the figure', async ({ page }) => {
      await page.setViewportSize(TABLET_SMALL);
      await openPlayer(page, 'packless', theme);
      const tile = await boxOf(page, '.vitals__hp');
      const figure = await boxOf(page, '.vitals__hp .hp-box__figure');
      await expect(page.locator('.vitals__hp .hp-box__figure')).toContainText('999');
      expect(figure.x + figure.width).toBeLessThanOrEqual(tile.x + tile.width + 0.5);
      const steps = page.locator('.vitals__hp .stepper__step');
      await expect(steps).toHaveCount(2);
      for (const step of await steps.all()) {
        const box = (await step.boundingBox())!;
        // Under the figure or at its right, never over it.
        expect(box.y >= figure.y + figure.height - 0.5 || box.x >= figure.x + figure.width - 0.5).toBe(true);
        expect(box.x + box.width).toBeLessThanOrEqual(tile.x + tile.width + 0.5);
        expect(box.y + box.height).toBeLessThanOrEqual(tile.y + tile.height + 0.5);
        expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
      }
      await page.screenshot({ path: `test-results/layout-screens/mpa4-999-tablet-1024-${theme}.png` });
      expect(await layoutProblems(page)).toEqual([]);
    });

    // Purpose 4.
    for (const [state, p1] of [['no-weapon', 'bare'], ['no-light-999', 'packless'], ['down-long-name', 'messy&down=1']] as const) {
      for (const [size, viewport] of [['tablet', TABLET], ['phone', PHONE]] as const) {
        test(`${state} keeps inside the screen (${size})`, async ({ page }) => {
          await page.setViewportSize(viewport);
          await openPlayer(page, p1, theme);
          await page.screenshot({ path: `test-results/layout-screens/la4-${state}-${size}-${theme}.png`, fullPage: size === 'phone' });
          expect(await layoutProblems(page)).toEqual([]);
        });
      }
    }
  });
}
