// The open book on the app's own screen, for the layout checks of the magic rules, the spell lists and their look
// (specs/magic-tab.md, MGT13; page 104, frames 104-G1 to G3 and Q18 to Q20). The world is layout.html's
// ?magic=1&embers=<kind>&magicTab=1&openBook=1 (or =messy): Wren, a level 3 Lantern Warden, reading the invented Fen
// rules from the Magic tab's Spellcasting tile (MGT6, #2141).
import { expect, type Locator, type Page } from '@playwright/test';
import { accessibilityProblems, allOf, layoutProblems, waitForSettled } from './checks.ts';
import { openTab } from './playerTabs.ts';

export const SIZES = [
  { width: 1440, height: 900 },
  { width: 1180, height: 820 },
  { width: 1024, height: 768 },
  { width: 820, height: 1180 },
  { width: 375, height: 812 },
] as const;
export const SCHEMES = ['light', 'dark'] as const;
export type Scheme = (typeof SCHEMES)[number];

/** From the open Magic tab: its Spellcasting tile, and the book it opens. */
async function openSpellcasting(page: Page): Promise<Locator> {
  await page.getByRole('group', { name: 'Magic today' }).getByRole('button', { name: 'Spellcasting' }).click();
  const book = page.getByRole('dialog', { name: 'Spellcasting' });
  await expect(book).toBeVisible();
  return book;
}

/** From the open Magic tab: Wren's own spell list, Lamp lore, from the contents of Spellcasting. */
export async function openCasterList(page: Page): Promise<Locator> {
  const book = await openSpellcasting(page);
  await book.getByRole('navigation', { name: 'Contents' }).getByRole('button', { name: 'Lamp lore' }).click();
  return book;
}

/**
 * Opens the book from the Magic tab. `rules`: as it opens, at the caster's own section (a phone starts at the contents);
 * `list`: then the caster's own spell list, Lamp lore, from the contents.
 */
export async function openBook(page: Page, at: 'rules' | 'list', { scheme = 'light', kind = 'arcane', world = '1', larger = false }: { scheme?: Scheme; kind?: 'arcane' | 'divine'; world?: '1' | 'messy'; larger?: boolean } = {}): Promise<Locator> {
  if (scheme === 'dark') await page.addInitScript(() => localStorage.setItem('grimoire.theme', 'dark'));
  if (larger) await page.addInitScript(() => localStorage.setItem('grimoire.textSize', 'larger'));
  await page.goto(`/layout.html?as=player&magic=1&embers=${kind}&magicTab=1&openBook=${world}`);
  await page.getByRole('button', { name: /The Drowned Marches/ }).click();
  await openTab(page, 'Magic');
  const book = at === 'list' ? await openCasterList(page) : await openSpellcasting(page);
  await page.evaluate(() => document.fonts.ready);
  await waitForSettled(page, 'the open book');
  await book.evaluate((el) => Promise.all(el.getAnimations({ subtree: true }).map((a) => a.finished)));
  return book;
}

/**
 * The book as it stands: every button is a 44 px target inside the card, no page scrolls sideways (a wide table
 * scrolls in its own frame), the ✕ can be seen and tapped with no words under it, and the page's own checks find nothing.
 */
export async function sound(page: Page, book: Locator) {
  const edge = (await book.boundingBox())!;
  for (const button of await allOf(book.getByRole('button'), { atLeast: 2 })) {
    const box = (await button.boundingBox())!;
    const what = await button.evaluate((el) => el.getAttribute('aria-label') ?? el.textContent);
    expect(Math.round(box.width), `${what} is 44 px wide`).toBeGreaterThanOrEqual(44);
    expect(Math.round(box.height), `${what} is 44 px tall`).toBeGreaterThanOrEqual(44);
    expect(box.x, `${what} starts inside the book`).toBeGreaterThanOrEqual(edge.x - 0.5);
    expect(box.x + box.width, `${what} ends inside the book`).toBeLessThanOrEqual(edge.x + edge.width + 0.5);
  }
  const sideways = await book.evaluate((el) => [...el.querySelectorAll('.open-book__contents, .open-book__page')].filter((p) => p.scrollWidth > p.clientWidth + 1).map((p) => p.className));
  expect(sideways, 'no page of the book scrolls sideways').toEqual([]);
  // The words that share the ✕'s lines end before it: the first heading, or on a phone's contents the first section.
  const covered = await book.evaluate((el) => {
    const close = [...el.querySelectorAll('button')].find((b) => b.getAttribute('aria-label') === 'Close')!.getBoundingClientRect();
    const walk = document.createTreeWalker(el.querySelector('.open-book')!, NodeFilter.SHOW_TEXT);
    const out: string[] = [];
    while (walk.nextNode()) {
      const range = document.createRange();
      range.selectNodeContents(walk.currentNode);
      for (const r of range.getClientRects()) if (r.width > 1 && r.right > close.left && r.left < close.right && r.bottom > close.top + 8 && r.top < close.bottom - 8) out.push(walk.currentNode.textContent ?? '');
    }
    return out;
  });
  expect(covered, 'no words under the ✕ as the book opens').toEqual([]);
  // A box can be the right size and still lie under the page: the ✕ is what a tap at its middle meets.
  const closes = await book.getByRole('button', { name: 'Close' }).evaluate((el) => {
    const box = el.getBoundingClientRect();
    return el.contains(document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2));
  });
  expect(closes, 'the ✕ lies over the pages').toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), 'no sideways scroll').toBeLessThanOrEqual(0);
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page, '[role="dialog"]')).toEqual([]);
}

/** A named picture for sitting C, beside its frame. */
export const picture = (page: Page, name: string) => page.screenshot({ path: `test-results/layout-screens/2135-${name}.png`, animations: 'disabled' });
