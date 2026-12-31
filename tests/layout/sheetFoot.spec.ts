// A pop-up's foot (std-6, prt-6; page 105, 105-2 and 105-2P; #2321), measured in the gallery's "A pop-up's foot"
// section in WebKit at a phone (375) and a tablet (1024 and 1180). Purposes:
//   * one button has the whole row; two are halves, three are thirds, 8 px apart, 56 px high;
//   * the main button is the last one: at the right, and at the end of a list;
//   * words are 20 px; where they do not fit on a phone the whole foot takes 16 px, and still stands in a row of two;
//   * where 16 px does not fit either (three buttons on a phone), a list: each button the foot's full width, 20 px;
//   * no word is cut or breaks onto a second line in any of them;
//   * the words are bold Bitter, on a page that is not in the book's type too (105-2; review of PR 2319, finding 1);
//   * words beside a button take the left part of the row, level with the button;
//   * the Patron step's foot keeps its order (Back to Class, then Choose a patron);
//   * in a two-button foot, Tab order follows the order on screen;
//   * the kit's roll sequence (not a pop-up's shared foot) keeps Next at the right at its own width at 375 px, after Back.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';

type Box = { left: number; right: number; top: number; bottom: number; width: number; height: number };

async function openGallery(page: Page, width: number, height: number): Promise<void> {
  await page.setViewportSize({ width, height });
  await page.goto('/gallery.html?theme=light');
  await expect(page.getByRole('heading', { name: 'Component gallery' })).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

/** Every foot of `selector`: its box, whether it is a list, and each button with its words' size and lines. */
const feetOf = (page: Page, selector: string) =>
  page.evaluate((sel) => {
    const box = (el: Element): Box => {
      const r = el.getBoundingClientRect();
      return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width, height: r.height };
    };
    return [...document.querySelectorAll(sel)].map((foot) => ({
      foot: box(foot),
      list: foot.classList.contains('dialog__actions--stacked'),
      buttons: [...foot.querySelectorAll(':scope > button')].map((b) => {
        // The words' own rects, text node by text node: how many lines they stand on.
        const tops = new Set<number>();
        const walk = document.createTreeWalker(b, NodeFilter.SHOW_TEXT);
        for (let node = walk.nextNode(); node; node = walk.nextNode()) {
          const range = document.createRange();
          range.selectNodeContents(node);
          for (const r of range.getClientRects()) tops.add(Math.round(r.top));
        }
        return { ...box(b), words: b.textContent, main: b.classList.contains('button-primary'), size: parseFloat(getComputedStyle(b).fontSize), face: `${getComputedStyle(b).fontWeight} ${getComputedStyle(b).fontFamily}`, lines: tops.size, cut: b.scrollWidth > b.clientWidth + 1 };
      }),
    }));
  }, selector);

type Foot = Awaited<ReturnType<typeof feetOf>>[number];

/** Equal parts of one row: from the foot's left edge to its right one, 8 px apart, the main one last. */
function isRow(f: Foot, what: string, size: number) {
  expect(f.list, `${what}: a row`).toBe(false);
  const n = f.buttons.length;
  for (const b of f.buttons) {
    expect(b.width, `${what}: ${b.words}, one part of ${n}`).toBeCloseTo((f.foot.width - 8 * (n - 1)) / n, 0);
    expect(b.top, `${what}: ${b.words} on the one line`).toBeCloseTo(f.buttons[0]!.top, 0);
    expect(b.size, `${what}: ${b.words}`).toBe(size);
  }
  expect(f.buttons[0]!.left, `${what}: from the left edge`).toBeCloseTo(f.foot.left, 0);
  expect(f.buttons.at(-1)!.right, `${what}: to the right edge`).toBeCloseTo(f.foot.right, 0);
  expect(f.buttons.map((b) => b.main), `${what}: the main one last`).toEqual(f.buttons.map((_, i) => i === n - 1));
}

for (const size of [
  { name: 'phone', width: 375, height: 812 },
  { name: 'tablet', width: 1024, height: 768 },
  { name: 'iPad landscape', width: 1180, height: 820 },
]) {
  test(`a pop-up's foot: equal parts, 56 px high, the main button last; 16 px, then a list, on a phone (${size.name}, ${size.width} px)`, async ({ page }) => {
    await openGallery(page, size.width, size.height);
    const phone = size.width === 375;
    const feet = await feetOf(page, '#sheet-foot .dialog__actions');
    expect(feet).toHaveLength(6);
    const [alone, two, three, longer, beside] = feet as [Foot, Foot, Foot, Foot, Foot, Foot];

    for (const f of feet)
      for (const b of f.buttons) {
        expect(b.height, `${b.words}: 56 px high`).toBeCloseTo(56, 0);
        expect(b.lines, `${b.words}: on one line`).toBe(1);
        expect(b.cut, `${b.words}: not cut`).toBe(false);
        expect(b.face, `${b.words}: bold Bitter`).toMatch(/^700 "?Bitter/);
      }

    isRow(alone, 'one button', 20);
    isRow(two, 'two buttons', 20);
    isRow(longer, 'two buttons with longer words', phone ? 16 : 20);
    // The gallery's card is 440 px wide, so a third of it takes "Ask price" at 16 px.
    if (!phone) isRow(three, 'three buttons', 16);
    else {
      expect(three.list, 'three buttons on a phone: a list').toBe(true);
      expect(three.buttons.map((b) => b.words)).toEqual(['Ask price', 'Leave it', 'Buy it']);
      for (const [i, b] of three.buttons.entries()) {
        expect(b.width, `${b.words}: the full width`).toBeCloseTo(three.foot.width, 0);
        expect(b.size, `${b.words}: 20 px again`).toBe(20);
        if (i > 0) expect(b.top - three.buttons[i - 1]!.bottom, 'in order, 8 px apart').toBeCloseTo(8, 0);
      }
    }

    // The words' part is the left half: the button has the right one, and they stand at its middle.
    const words = (await page.locator('#sheet-foot .dialog__actions > span').boundingBox())!;
    const [done] = beside.buttons;
    expect(done!.width, 'a half').toBeCloseTo((beside.foot.width - 8) / 2, 0);
    expect(done!.right, 'at the right').toBeCloseTo(beside.foot.right, 0);
    expect(words.x + words.width, 'beside the button').toBeLessThanOrEqual(done!.left);
    expect(words.y + words.height / 2, "at the button's middle").toBeCloseTo((done!.top + done!.bottom) / 2, 0);

    const [patron] = await feetOf(page, '#patron-first .dialog__actions');
    expect(patron!.buttons.map((b) => b.words)).toEqual(['Back to Class', 'Choose a patron']);
    const [back, choose] = patron!.buttons;
    expect(choose!.left >= back!.right || choose!.top >= back!.bottom - 0.5, 'Choose a patron after Back to Class').toBe(true);
  });

  // Purpose: in a two-button foot, Tab goes from the first button to the second, the same order as on screen.
  test(`a two-button foot: Tab order follows the order on screen (${size.name}, ${size.width} px)`, async ({ page }) => {
    await openGallery(page, size.width, size.height);
    const foot = page.locator('#sheet-foot .dialog__actions').nth(1);
    await foot.getByRole('button', { name: 'Cancel' }).focus();
    await page.keyboard.press('Tab');
    await expect(foot.getByRole('button', { name: 'Save' })).toBeFocused();
  });
}

// Purpose: the kit's roll sequence is a pop-up with the shared foot (#2401, "The standard look"): at 375 px Back and its
// accent (Next or Done) are two halves of the foot, one height, the accent at the right.
test("the roll sequence's foot at 375 px: Back and Next in equal halves, one height, Next at the right", async ({ page }) => {
  await openGallery(page, 375, 812);
  const feet = await page.evaluate(() =>
    [...document.querySelectorAll('#creation-gear .roll-sequence__foot')].map((foot) => {
      const f = foot.getBoundingClientRect();
      const box = (sel: string) => {
        const r = foot.querySelector(sel)!.getBoundingClientRect();
        return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width };
      };
      return { foot: { left: f.left, right: f.right, width: f.width }, next: box('.button-primary'), back: box('.creation-step__foot-back') };
    }),
  );
  expect(feet.length).toBeGreaterThan(0);
  for (const { foot, next, back } of feet) {
    expect(next.width, 'Next is a half').toBeCloseTo((foot.width - 8) / 2, 0);
    expect(back.width, 'Back is a half').toBeCloseTo(next.width, 0);
    expect(next.bottom - next.top, 'one height').toBeCloseTo(back.bottom - back.top, 0);
    expect(Math.abs(foot.right - next.right), 'Next at the right').toBeLessThanOrEqual(1);
    expect(next.left - back.right, '8 px apart').toBeCloseTo(8, 0);
  }
});
