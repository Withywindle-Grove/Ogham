// Where an ⓘ stands (std-21, #2456; Francis, 29 Dec 2026: "the "i" should be immediately next to what it explains"): for
// each ⓘ that `WithInfo` places, on the page as drawn, its ring stands 4 to 10 px after the last letter of its words, on
// that letter's line; it is a 44 px target, and it makes its line no higher. One sentence for each fault; none is right.
import type { Page } from '@playwright/test';
import { waitForSettled } from './checks.ts';

export async function infoPlaceProblems(page: Page, { atLeast }: { atLeast: number }): Promise<string[]> {
  await waitForSettled(page, 'infoPlaceProblems');
  return page.evaluate((least) => {
    const problems: string[] = [];
    const drawn = [...document.querySelectorAll<HTMLElement>('.with-info > .info-button')].filter((el) => el.getClientRects().length > 0);
    if (drawn.length < least) problems.push(`${drawn.length} ⓘ after their words, not ${least}`);
    for (const button of drawn) {
      const line = button.parentElement!;
      const words = line.querySelector('.with-info__words')!;
      const name = `"${(words.textContent ?? '').trim().slice(-40)}"`;
      // The last letter's own box: a range over an element also returns its boxes, so the text node is read.
      const walker = document.createTreeWalker(words, NodeFilter.SHOW_TEXT);
      let last: Text | null = null;
      for (let node = walker.nextNode(); node; node = walker.nextNode()) if (node.textContent?.trim()) last = node as Text;
      if (!last) {
        problems.push('an ⓘ with no words before it');
        continue;
      }
      const range = document.createRange();
      const end = last.data.trimEnd().length;
      range.setStart(last, end - 1);
      range.setEnd(last, end);
      const letter = range.getBoundingClientRect();
      range.selectNodeContents(button.firstElementChild!);
      const ring = range.getBoundingClientRect();
      const box = button.getBoundingClientRect();
      const gap = ring.left - letter.right;
      if (gap < 4 || gap > 10) problems.push(`the ⓘ of ${name} stands ${Math.round(gap)} px after it`);
      const off = Math.abs((ring.top + ring.bottom) / 2 - (letter.top + letter.bottom) / 2);
      if (off > 4) problems.push(`the ⓘ of ${name} stands ${Math.round(off)} px off its line`);
      if (box.width < 43.5 || box.height < 43.5) problems.push(`the ⓘ of ${name} is ${Math.round(box.width)} by ${Math.round(box.height)} px`);
      const before = line.getBoundingClientRect().height;
      const block = line.parentElement!;
      const tall = block.getBoundingClientRect().height;
      button.style.display = 'none';
      if (tall - block.getBoundingClientRect().height > 0.5 && line.getBoundingClientRect().height === before) problems.push(`the ⓘ of ${name} makes its line higher`);
      button.style.display = '';
    }
    return problems;
  }, atLeast);
}

/** Whether a tap in the middle of `selector`'s first match, 4 px under its top edge, lands on it and not on an ⓘ over it. */
export async function topEdgeIsItsOwn(page: Page, selector: string): Promise<boolean> {
  return page.locator(selector).first().evaluate((el) => {
    const box = el.getBoundingClientRect();
    for (let x = box.left + 4; x < box.right - 4; x += 8) {
      const hit = document.elementFromPoint(x, box.top + 4);
      if (hit && hit !== el && !el.contains(hit)) return false;
    }
    return true;
  });
}
