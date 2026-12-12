// The Menu bar and its drawer (mpd-1 to mpd-3; ticket 1167; frames 89-D1, 89-D2, 89-D6), on the gallery's "menu-bar"
// section, at an upright tablet's, a landscape tablet's and a PC's widths, in both themes:
//   * every target in a bar is at least 44 by 44, with at least 8 px between the left group's two;
//   * the left group, the title and Messages' place sit in that order, the title centred, and a long title is the one
//     cut with "…" while the bar itself never overflows;
//   * ≡ opens the drawer from the left over the dimmed page, Sections first; ✕, Escape and a tap outside each close it,
//     and focus comes back to ≡ after ✕ and the tap (after Escape: the unit test, as the gallery's open ⋯ takes Escape).
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';

const WIDTHS = [820, 1180, 1440] as const;
const THEMES = ['light', 'dark'] as const;

async function openDrawer(page: Page) {
  const menu = page.locator('#menu-bar .top-row--menu-bar').first().getByRole('button', { name: 'Menu' });
  await menu.click();
  const drawer = page.locator('.dialog--drawer:not(.dialog--preview)');
  await expect(drawer).toBeVisible();
  return { menu, drawer };
}

for (const width of WIDTHS) {
  for (const theme of THEMES) {
    test.describe(`the Menu bar at ${width} px, ${theme}`, () => {
      test.use({ viewport: { width, height: 820 } });

      test('44 px targets, the group, the title centred and cut last, nothing overflowing', async ({ page }) => {
        await page.goto(`/gallery.html?theme=${theme}`);
        const section = page.locator('#menu-bar');
        const bars = section.locator('.top-row--menu-bar');
        await expect(bars).toHaveCount(4);

        for (const bar of await bars.all()) {
          const boxes = await bar.locator('button').evaluateAll((els) => els.map((el) => el.getBoundingClientRect().toJSON() as DOMRect));
          expect(boxes.length).toBeGreaterThanOrEqual(2);
          for (const box of boxes) {
            expect(box.width).toBeGreaterThanOrEqual(43.5);
            expect(box.height).toBeGreaterThanOrEqual(43.5);
          }
          const [menu, notices] = boxes;
          expect(notices!.left - menu!.right).toBeGreaterThanOrEqual(7.5);
          const fits = await bar.evaluate((el) => el.scrollWidth <= el.clientWidth + 1);
          expect(fits).toBe(true);
          const group = await bar.locator('.top-row__lead .top-row__group').evaluate((el) => el.getBoundingClientRect().right);
          const title = await bar.locator('.top-row__title').evaluate((el) => el.getBoundingClientRect().left);
          expect(title).toBeGreaterThanOrEqual(group);
        }

        // A short title sits in the bar's middle.
        const first = bars.first();
        const [barBox, titleBox] = await Promise.all([first.boundingBox(), first.locator('.top-row__title').boundingBox()]);
        expect(Math.abs(titleBox!.x + titleBox!.width / 2 - (barBox!.x + barBox!.width / 2))).toBeLessThanOrEqual(2);

        // The long name and title (the third bar) is cut; the group keeps its two targets.
        const long = bars.nth(2).locator('.top-row__title');
        await expect.poll(() => long.evaluate((el) => el.scrollWidth > el.clientWidth + 1)).toBe(true);
        await section.screenshot({ path: `test-results/layout-screens/1167-menu-bar-${width}-${theme}.png`, animations: 'disabled' });
      });

      test('≡ opens the drawer with Sections first; ✕, Escape and a tap outside close it, focus back on ≡', async ({ page }) => {
        await page.goto(`/gallery.html?theme=${theme}`);

        let { menu, drawer } = await openDrawer(page);
        const box = await drawer.boundingBox();
        expect(box!.x).toBeLessThanOrEqual(1);
        await expect(drawer.locator('.nav-drawer__heading').first()).toHaveText('Sections');
        await expect(drawer.getByRole('button', { name: 'Log' })).toBeVisible();
        await page.screenshot({ path: `test-results/layout-screens/1167-menu-drawer-${width}-${theme}.png`, animations: 'disabled' });
        await drawer.getByRole('button', { name: /close/i }).first().click();
        await expect(drawer).toHaveCount(0);
        await expect(menu).toBeFocused();

        ({ menu, drawer } = await openDrawer(page));
        // Escape closes it. Where focus goes after Escape is checked in src/app/menuBar.test.tsx: on this page the
        // gallery's ⋯ specimen, shown open, takes Escape too and puts focus on its own ⋯.
        await page.keyboard.press('Escape');
        await expect(drawer).toHaveCount(0);
        await menu.focus();

        ({ menu, drawer } = await openDrawer(page));
        await page.mouse.click(width - 20, 410);
        await expect(drawer).toHaveCount(0);
        await expect(menu).toBeFocused();
      });
    });
  }
}
