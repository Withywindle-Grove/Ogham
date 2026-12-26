// A spell list as a page of the open book (specs/magic-tab.md, MGT13; mgt-45; page 104, frames 104-G3 and Q20, the
// tablet approved by Francis 2026-12-23), opened from the Magic tab's own "Spell lists" button, in a real browser.
// Purposes, each a plain sentence:
//   1. At five widths, light and dark, the caster's own list is open: a band for each level, the names under it in two
//      columns, in one on a phone, each with its duration and range under it.
//   2. The 85-letter name wraps inside its column, and its facts stand under its last line.
//   3. A name opens that spell over the book, and ✕ comes back to the list.
//   4. Messy data fits, also with larger text on a phone: a name with no space, long facts, a name with no facts, 41
//      names at a level, a long pack name.
//   Each: 44 px targets, nothing past the book, and the layout and accessibility checks find nothing.
// Named pictures go to test-results/layout-screens (2135-*), beside the approved frames.
import { expect } from '@playwright/test';
import { test } from '../fails.ts';
import { openBook, picture, SCHEMES, SIZES, sound } from './openBookScreen.ts';

for (const size of SIZES) {
  const phone = size.width === 375;
  for (const scheme of SCHEMES) {
    const at = `${size.width} px, ${scheme}`;
    test.describe(at, () => {
      test.use({ viewport: size });

      test(`1-3. the caster's own list by level (${at})`, async ({ page }) => {
        const book = await openBook(page, 'Spell lists', { scheme });
        const list = book.getByRole('article', { name: 'Lamp lore' });
        await expect(list.getByRole('heading', { level: 4 })).toHaveText(['Level 1', 'Level 2', 'Level 3']);
        const box = async (name: string | RegExp) => (await list.getByRole('button', { name, exact: true }).boundingBox())!;
        const [first, second] = [await box('Glimmer'), await box('Reed whisper')];
        if (phone) expect(second.y, 'one column on a phone').toBeGreaterThanOrEqual(first.y + first.height - 0.5);
        else {
          expect(Math.abs(second.y - first.y), 'two columns').toBeLessThanOrEqual(1);
          expect(second.x).toBeGreaterThanOrEqual(first.x + first.width);
        }
        await expect(list.getByRole('button', { name: 'Glimmer' })).toHaveAccessibleDescription('5 turns, 30 ft');

        const long = list.getByRole('button', { name: /^The long lantern/ });
        const lines = await long.evaluate((el) => {
          const rects = (node: Element) => {
            const range = document.createRange();
            range.selectNodeContents(node.firstChild!);
            return [...range.getClientRects()];
          };
          const column = el.getBoundingClientRect();
          const [name, facts] = [rects(el.children[0]!), rects(el.children[1]!)];
          return { lines: name.length, over: Math.max(...name.map((r) => r.right)) - column.right, gap: facts[0]!.top - name.at(-1)!.bottom };
        });
        expect(lines.lines, 'the long name wraps').toBeGreaterThan(1);
        expect(lines.over, 'it stays in its column').toBeLessThanOrEqual(0.5);
        expect(lines.gap, 'its facts are under its last line').toBeGreaterThanOrEqual(-2);
        await sound(page, book);
        await picture(page, `${phone ? 'Q20' : 'G3'}-${size.width}-${scheme}`);

        await list.getByRole('button', { name: 'Reed whisper' }).click();
        const spell = page.getByRole('dialog', { name: 'Reed whisper' });
        await expect(spell).toContainText('The reeds repeat the last thing said near them.');
        await spell.getByRole('button', { name: 'Close' }).click();
        await expect(spell).toHaveCount(0);
        await expect(list).toBeVisible();
      });

      for (const larger of phone ? [false, true] : [false]) {
        test(`4. messy data${larger ? ', larger text' : ''} (${at})`, async ({ page }) => {
          const book = await openBook(page, 'Spell lists', { scheme, world: 'messy', larger });
          await sound(page, book);
          await book.getByRole('button', { name: /^Reedreed/ }).scrollIntoViewIfNeeded();
          await picture(page, `messy-list${larger ? '-larger' : ''}-${size.width}-${scheme}`);
        });
      }
    });
  }
}
