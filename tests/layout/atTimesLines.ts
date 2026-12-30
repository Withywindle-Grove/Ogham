// Shared by the at-times line's layout checks (pp-24): saveBonusTile.spec.ts (its size, and no line on a Save
// tile; WebKit and Chromium) and atTimesTiles.spec.ts (the Armour class tile's line, page 64's frames).
import { expect, type Locator, type Page } from '@playwright/test';

/** The new Player tab (page 99) of the same character, behind its switch; the only one from #1850, which takes `openP1` away. */
export const openNewP1 = (page: Page, head: string, width: number, height: number, scheme: 'light' | 'dark') =>
  openP1(page, `${head}&new=player`, width, height, scheme);

/** Opens the Player tab of the shared P1-like character with the given head, at a size and colour scheme. */
export async function openP1(page: Page, head: string, width: number, height: number, scheme: 'light' | 'dark') {
  await page.emulateMedia({ colorScheme: scheme });
  await page.setViewportSize({ width, height });
  await page.goto(`/layout.html?as=player&p1=${head}`);
  await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
  await expect(page.getByRole('heading', { name: 'Saves', exact: true })).toBeVisible();
  await expect(page.getByText('Opening…')).toHaveCount(0);
  await page.evaluate(() => document.fonts.ready);
}

/** The text of each line as drawn, top to bottom, read letter by letter from where the browser put it. */
export function drawnLines(line: Locator): Promise<string[]> {
  return line.evaluate((el) => {
    const out: { top: number; text: string }[] = [];
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const text = node.textContent ?? '';
      for (let i = 0; i < text.length; i++) {
        const range = document.createRange();
        range.setStart(node, i);
        range.setEnd(node, i + 1);
        const rect = range.getClientRects()[0];
        if (!rect || rect.width === 0) continue;
        const top = rect.top + rect.height / 2;
        const found = out.find((l) => Math.abs(l.top - top) < rect.height / 2);
        if (found) found.text += text[i];
        else out.push({ top, text: text[i]! });
      }
    }
    return out.sort((a, b) => a.top - b.top).map((l) => l.text.replaceAll(String.fromCharCode(160), ' ').trim());
  });
}

/** The contrast of the line's number (ink) and its words (muted) on the tile's own background. */
export function lineContrast(tile: Locator): Promise<{ number: number; words: number }> {
  return tile.evaluate((el) => {
    const rgb = (c: string) => (c.match(/[\d.]+/g) ?? []).slice(0, 3).map(Number);
    const lum = (c: string) => {
      const [r, g, b] = rgb(c).map((v) => v / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
      return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
    };
    const ratio = (a: string, b: string) => {
      const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
      return (hi! + 0.05) / (lo! + 0.05);
    };
    // The tile's background, or the first painted one behind it.
    let ground: Element | null = el;
    while (ground && /rgba\(0, 0, 0, 0\)|transparent/.test(getComputedStyle(ground).backgroundColor)) ground = ground.parentElement;
    const back = getComputedStyle(ground ?? document.body).backgroundColor;
    const line = el.querySelector('.stat-tile__at-times')!;
    const number = el.querySelector('.stat-tile__at-number')!;
    return { number: ratio(getComputedStyle(number).color, back), words: ratio(getComputedStyle(line).color, back) };
  });
}
