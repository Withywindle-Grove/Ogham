// Stacked buttons (an icon at the left of a word) in a pop-up's foot take the foot's size, not their own (prt-6; #2321;
// it replaces stk-2's own widths there), measured in the gallery's "A pop-up's foot" section in WebKit at a phone (375)
// and a tablet (1024 and 1180). Purposes:
//   * three together: one width and one height, each word on one line, never cut or overflowing;
//   * a row on a tablet, a list on a phone, in code order, 8 px apart;
//   * Failed and Copied touch: two halves with no space between them, and only the outer corners round (mgt-58, prt-9);
//   * nothing makes the page scroll sideways.
import { expect } from '@playwright/test';
import { test } from '../fails.ts';

type Box = { left: number; right: number; top: number; bottom: number; width: number; height: number };

for (const size of [
  { name: 'phone', width: 375, height: 812 },
  { name: 'tablet', width: 1024, height: 768 },
  { name: 'iPad landscape', width: 1180, height: 820 },
]) {
  test(`stacked buttons in a foot: one width and one height, one line; the touching pair (${size.name}, ${size.width} px)`, async ({ page }) => {
    await page.setViewportSize({ width: size.width, height: size.height });
    await page.goto('/gallery.html?theme=light');
    await expect(page.getByRole('heading', { name: 'Component gallery' })).toBeVisible();
    await page.evaluate(() => document.fonts.ready);

    const feet = await page.evaluate(() => {
      const box = (el: Element): Box => {
        const r = el.getBoundingClientRect();
        return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width, height: r.height };
      };
      return [...document.querySelectorAll('#sheet-foot .dialog__actions:has(> .stacked-button)')].map((foot) => ({
        foot: box(foot),
        list: foot.classList.contains('dialog__actions--stacked'),
        buttons: [...foot.querySelectorAll('.stacked-button')].map((b) => {
          const word = b.querySelector('span')!;
          // One line: the word's text draws as a single line box, and it is not wider than its button's inside.
          const range = document.createRange();
          range.selectNodeContents(word);
          const look = getComputedStyle(b);
          return {
            ...box(b),
            words: word.textContent,
            lines: range.getClientRects().length,
            overflows: word.scrollWidth > word.clientWidth + 0.5 || box(word).right > box(b).right + 0.5,
            corners: { left: parseFloat(look.borderTopLeftRadius), right: parseFloat(look.borderTopRightRadius) },
          };
        }),
      }));
    });
    const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(feet).toHaveLength(2);
    type Foot = (typeof feet)[number];
    const [three, touching] = feet as [Foot, Foot];

    for (const f of feet) {
      for (const b of f.buttons) {
        expect(b.lines, `"${b.words}" on one line`).toBe(1);
        expect(b.overflows, `"${b.words}" not cut or overflowing`).toBe(false);
        expect(b.right, `"${b.words}" inside its foot`).toBeLessThanOrEqual(f.foot.right + 1);
        expect(b.left, `"${b.words}" inside its foot`).toBeGreaterThanOrEqual(f.foot.left - 1);
      }
      for (const measure of ['width', 'height'] as const) {
        const all = f.buttons.map((b) => b[measure]);
        expect(Math.max(...all) - Math.min(...all), `one ${measure}`).toBeLessThanOrEqual(1);
      }
    }

    expect(three.buttons.map((b) => b.words)).toEqual(['Ask a price', 'Leave it', 'Buy it']);
    expect(three.list, 'a list on a phone only').toBe(size.width === 375);
    for (let i = 1; i < three.buttons.length; i++) {
      const [a, b] = [three.buttons[i - 1]!, three.buttons[i]!];
      expect(three.list ? b.top - a.bottom : b.left - a.right, 'in code order, 8 px apart').toBeCloseTo(8, 0);
    }

    const [failed, copied] = touching.buttons;
    expect([failed!.words, copied!.words]).toEqual(['Failed', 'Copied']);
    expect(copied!.left - failed!.right, 'they touch').toBeCloseTo(0, 0);
    expect([failed!.corners.right, copied!.corners.left], 'square where they touch').toEqual([0, 0]);
    expect(Math.min(failed!.corners.left, copied!.corners.right), 'round outside').toBeGreaterThan(20);

    expect(scrollWidth, 'no sideways scroll').toBeLessThanOrEqual(size.width);
  });
}
