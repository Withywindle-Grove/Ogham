// The tabs in the top bar (mpa-2, mpa-3; ticket 1167), on the gallery's "bar-tabs" section, at a landscape tablet's
// widths in both themes:
//   * each bar tab is at least 44 by 44, and the tabs stand 8 px apart;
//   * the open tab is the current page and carries the Selected fill and an edge; the others have neither;
//   * a hairline ends the tabs, and the back link starts 16 px after it;
//   * with a long way back and a long title, the back link keeps at least 176 px and the title is the one cut.
import { expect } from '@playwright/test';
import { test } from '../fails.ts';

const WIDTHS = [1024, 1180] as const;
const THEMES = ['light', 'dark'] as const;

for (const width of WIDTHS) {
  for (const theme of THEMES) {
    test.describe(`bar tabs at ${width} px, ${theme}`, () => {
      test.use({ viewport: { width, height: 820 } });

      test('44 px tabs 8 px apart, the open one marked, the hairline and 16 px, the back link keeps 176 px', async ({ page }) => {
        await page.goto(`/gallery.html?theme=${theme}`);
        const section = page.locator('#bar-tabs');
        const bars = section.locator('.top-row');
        await expect(bars).toHaveCount(3);

        for (const bar of await bars.all()) {
          const tabs = bar.locator('.section-nav--bar .section-nav__tab');
          await expect.poll(() => tabs.count()).toBeGreaterThanOrEqual(3);
          const boxes = await tabs.evaluateAll((els) => els.map((el) => el.getBoundingClientRect().toJSON() as DOMRect));
          for (const box of boxes) {
            expect(box.width).toBeGreaterThanOrEqual(43.5);
            expect(box.height).toBeGreaterThanOrEqual(43.5);
          }
          for (let i = 1; i < boxes.length; i++) expect(Math.round(boxes[i]!.left - boxes[i - 1]!.right)).toBe(8);

          // The open tab: the current page, in the Selected fill with its edge; the others plain.
          const looks = await tabs.evaluateAll((els) =>
            els.map((el) => ({ current: el.getAttribute('aria-current'), fill: getComputedStyle(el).backgroundColor, edge: getComputedStyle(el).boxShadow })),
          );
          expect(looks.filter((l) => l.current === 'page')).toHaveLength(1);
          for (const look of looks) {
            const plain = look.fill === 'rgba(0, 0, 0, 0)' && look.edge === 'none';
            expect(plain).toBe(look.current !== 'page');
          }

          // The hairline after the tabs, and 16 px from it to the back link.
          const group = bar.locator('.top-row__tabs');
          expect(await group.evaluate((el) => getComputedStyle(el).borderRightWidth)).toBe('1px');
          const hairlineRight = await group.evaluate((el) => el.getBoundingClientRect().right);
          const backLeft = await bar.locator('.top-row__back').evaluate((el) => el.getBoundingClientRect().left);
          expect(Math.round(backLeft - hairlineRight)).toBe(16);
        }

        // Long names (the third bar): the back link keeps four targets' width; the title is cut, not the bar.
        const long = bars.nth(2);
        const back = await long.locator('.top-row__back').evaluate((el) => el.getBoundingClientRect().width);
        expect(back).toBeGreaterThanOrEqual(175.5);
        const title = long.locator('.top-row__title');
        await expect.poll(() => title.evaluate((el) => el.scrollWidth > el.clientWidth + 1)).toBe(true);
        const fits = await long.evaluate((el) => el.scrollWidth <= el.clientWidth + 1);
        expect(fits).toBe(true);
        await section.screenshot({ path: `test-results/layout-screens/1167-bar-tabs-${width}-${theme}.png`, animations: 'disabled' });
      });
    });
  }
}
