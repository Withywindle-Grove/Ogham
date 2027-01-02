// Measures shared by the checks of the pages in the full-screen panel (logPage.spec.ts, #2506; messagesPage.spec.ts, #2507).
import type { Locator } from '@playwright/test';

/**
 * From an element's border to the tops of its first capitals, and to its first word's left edge, in px. `words` finds
 * the words inside it; `textarea`: the element is the field itself.
 */
export const inkSpace = (box: Locator, words: string) =>
  box.evaluate((el, inside) => {
    const node = inside === 'textarea' ? el : el.querySelector(inside)!;
    const style = getComputedStyle(node);
    const pen = document.createElement('canvas').getContext('2d')!;
    pen.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
    const m = pen.measureText('H');
    const line = parseFloat(style.lineHeight);
    // The letters' tops in a line: half of the leading, then the font's room above its capitals.
    const above = (line - m.fontBoundingBoxAscent - m.fontBoundingBoxDescent) / 2 + m.fontBoundingBoxAscent - m.actualBoundingBoxAscent;
    const outer = el.getBoundingClientRect();
    const own = node.getBoundingClientRect();
    const px = (value: string) => parseFloat(value) || 0;
    return {
      top: own.top - outer.top + px(style.borderTopWidth) + px(style.paddingTop) + above,
      side: own.left - outer.left + px(style.borderLeftWidth) + px(style.paddingLeft),
    };
  }, words);

/** Every typeface other than the standard look's that a shown text is set in (the ✕ and the ⓘ are signs, not words). */
export const olderFamilies = (panel: Locator) =>
  panel.evaluate((el) => {
    const found = new Set<string>();
    const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    while (walk.nextNode()) {
      const parent = walk.currentNode.parentElement!;
      if (walk.currentNode.textContent?.trim() && !parent.closest('[aria-hidden="true"]')) found.add(getComputedStyle(parent).fontFamily.split(',')[0]!.replace(/["']/g, ''));
    }
    for (const field of el.querySelectorAll('textarea, input')) found.add(getComputedStyle(field).fontFamily.split(',')[0]!.replace(/["']/g, ''));
    return [...found].filter((f) => f !== 'Bitter' && f !== 'Alegreya Sans SC');
  });

/** The space over the panel's first row, from under the window's empty top (#2161), and under it, to its page's first tile, in px. */
export const rowSpace = (panel: Locator) =>
  panel.evaluate((el) => {
    const button = el.querySelector('.log-panel__first > button')!.getBoundingClientRect();
    return { over: button.top - el.getBoundingClientRect().top - parseFloat(getComputedStyle(el).paddingTop), under: el.querySelector('.tile-surface')!.getBoundingClientRect().top - button.bottom };
  });
