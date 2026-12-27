// The open book's look against page 104 (frames 104-G1, G3 and Q20; specs/magic-tab.md, MGT13), on the app's own screen,
// light and dark. Purposes, each a plain sentence:
//   1. The page's name is the book's red at 24 px, its words 20 px, its bullets the book's red pointers, and the section
//      that is read stands in the app's chosen look (its edge and its ground). A special case ("A lost book.") has the
//      pointer and a bold lead-in in ink; a label ("When") is red, with no pointer.
//   2. A list's band has the drawn green, and each name has a dotted line under it.
//   3. Two pages lie on one paper, the page's ground, with the fold between them; a phone has no fold.
//   4. Keys alone read the book: the page takes the focus, with a ring that is not cut off, and the keys scroll it.
//   5. The page's first line stays while its words scroll, so no words pass under the ✕.
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { openBook, SCHEMES } from './openBookScreen.ts';

/** What a token computes to on this page, as the property it is used for. */
const token = (page: Page, property: 'color' | 'font-size', name: string) =>
  page.evaluate(
    ([p, n]) => {
      const probe = document.createElement('span');
      probe.style.setProperty(p!, `var(${n})`);
      document.body.append(probe);
      const value = getComputedStyle(probe).getPropertyValue(p!);
      probe.remove();
      return value;
    },
    [property, name],
  );
const css = (locator: Locator, property: string, pseudo?: string) => locator.evaluate((el, [p, s]) => getComputedStyle(el, s).getPropertyValue(p!), [property, pseudo] as const);

for (const scheme of SCHEMES) {
  test.describe(`1180 px, ${scheme}`, () => {
    test.use({ viewport: { width: 1180, height: 820 } });

    test(`1, 3. a page of rules looks as 104-G1 draws it (${scheme})`, async ({ page }) => {
      const book = await openBook(page, 'rules', { scheme });
      const name = book.getByRole('heading', { name: 'Memorising spells' });
      expect(await css(name, 'color')).toBe(await token(page, 'color', '--book-label'));
      expect(await css(name, 'font-size')).toBe(await token(page, 'font-size', '--text-24'));
      expect(await css(book.locator('.open-book__words .book-paragraph').first(), 'font-size')).toBe(await token(page, 'font-size', '--text-20'));
      const special = book.locator('.open-book__words .book-line').filter({ hasText: 'A lost book.' });
      expect(await css(special, 'background-color', '::before'), 'a special case has the red pointer').toBe(await token(page, 'color', '--book-label'));
      expect(await css(special.locator('.book-label'), 'color'), 'and its lead-in is ink').toBe(await css(special, 'color'));
      expect(Number(await css(special.locator('.book-label'), 'font-weight')), 'in bold').toBeGreaterThanOrEqual(600);
      const labelled = book.locator('.open-book__words .book-line').filter({ hasText: 'After a night’s rest' });
      expect(await css(labelled, 'content', '::before'), 'a label has no pointer').toBe('none');
      expect(await css(labelled.locator('.book-label'), 'color'), 'and is red').toBe(await token(page, 'color', '--book-label'));
      const read = book.getByRole('button', { name: 'Memorising spells' });
      expect(await css(read, 'background-color')).toBe(await token(page, 'color', '--selected'));
      expect(await css(read, 'border-top-color')).toBe(await token(page, 'color', '--selected-edge'));
      expect(await css(book, 'background-color')).toBe(await token(page, 'color', '--page'));
      expect(await css(book.locator('.open-book'), 'background-image')).toContain('linear-gradient');
      await page.screenshot({ path: `test-results/layout-screens/2135-G1-special-1180-${scheme}.png`, animations: 'disabled' });
      await book.getByRole('button', { name: 'Spell books' }).click();
      expect(await css(book.locator('.open-book__words li').first(), 'background-color', '::before'), 'a list’s bullet is the same pointer').toBe(await token(page, 'color', '--book-label'));
    });

    test(`2. a list looks as 104-G3 draws it (${scheme})`, async ({ page }) => {
      const book = await openBook(page, 'list', { scheme });
      const band = book.getByRole('heading', { name: 'Level 1' });
      expect(await css(band, 'background-color')).toBe(await token(page, 'color', '--open-book-band'));
      const name = book.getByText('Glimmer', { exact: true });
      expect(await css(name, 'text-decoration-line')).toBe('underline');
      expect(await css(name, 'text-decoration-style')).toBe('dotted');
    });
  });
}

test('3. a phone has no fold (375 px)', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  const book = await openBook(page, 'list');
  expect(await css(book.locator('.open-book'), 'background-image')).toBe('none');
});

test('4. keys alone read a long page (1180 px)', async ({ page }) => {
  await page.setViewportSize({ width: 1180, height: 820 });
  const book = await openBook(page, 'list', { world: 'messy' });
  const list = book.getByRole('article');
  // The last stop in the contents, then the page itself.
  await book.getByRole('button', { name: 'Charms of the marsh' }).focus();
  await page.keyboard.press('Tab');
  await expect(list).toBeFocused();
  const ring = await list.evaluate((el) => ({ style: getComputedStyle(el).outlineStyle, offset: parseFloat(getComputedStyle(el).outlineOffset) }));
  expect(ring.style, 'the focus has a ring').not.toBe('none');
  expect(ring.offset, 'inside the page’s edge, where the card does not cut it').toBeLessThan(0);
  await page.keyboard.press('PageDown');
  await expect.poll(() => list.evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
});

// Purpose: however far a page is scrolled, its first line stays (the name; on a phone the way back) on the book's own
// ground, so no words pass under the ✕.
for (const phone of [false, true]) {
  test(`5. the page's first line stays while its words scroll (${phone ? '375' : '1180'} px)`, async ({ page }) => {
    await page.setViewportSize(phone ? { width: 375, height: 812 } : { width: 1180, height: 820 });
    const book = await openBook(page, 'list', { world: 'messy' });
    await book.getByRole('button', { name: 'Rite 40' }).scrollIntoViewIfNeeded();
    const stays = phone ? book.getByRole('button', { name: 'Back to Spells' }) : book.getByRole('heading', { name: 'Lamp lore' });
    await expect(stays).toBeInViewport({ ratio: 1 });
    const under = await book.evaluate((el) => {
      const close = [...el.querySelectorAll<HTMLElement>('button')].find((b) => b.getAttribute('aria-label') === 'Close')!;
      const box = close.getBoundingClientRect();
      close.style.visibility = 'hidden';
      const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
      close.style.visibility = '';
      return hit?.closest('.open-book__top, .open-book__name') !== null;
    });
    expect(under, 'the first line, not the list, lies under the ✕').toBe(true);
  });
}
