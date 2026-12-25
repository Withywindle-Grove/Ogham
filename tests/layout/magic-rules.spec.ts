// The magic rules as an open book (specs/magic-tab.md, MGT13; page 104, frames 104-G1, G2, Q18, Q19, the tablet approved
// by Francis 2026-12-23), opened from the Magic tab's own "Magic rules" button, in a real browser. Purposes, each a
// plain sentence:
//   1. At 1440, 1180, 1024 and 820 px, light and dark, the contents stand at the left and the caster's own section is
//      open beside them; a mage and a cleric each find their own sections; the book is no larger than drawn.
//   2. On a phone the book opens at the contents; a section opens in their place, "Back to Spells" returns.
//   3. A heading with no words opens at its first sub-heading, and a second pack stands under its own name.
//   4. Messy data fits at every width, also with larger text on a phone: a heading of 100 letters, a word with no
//      space, 0 and 999 in a table wider than the page (it scrolls in its own frame), thirty sections (the one that is
//      read is in sight when the book opens).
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

      for (const kind of ['arcane', 'divine'] as const) {
        const own = kind === 'arcane' ? 'Memorising spells' : 'Praying for spells';
        const others = kind === 'arcane' ? 'Praying for spells' : 'Memorising spells';

        test(`1-2. the rules for ${kind === 'arcane' ? 'a mage' : 'a cleric'} (${at})`, async ({ page }) => {
          const book = await openBook(page, 'Magic rules', { scheme, kind });
          const contents = book.getByRole('navigation', { name: 'Contents' });
          await expect(contents.getByRole('button', { name: own })).toBeVisible();
          await expect(contents.getByRole('button', { name: others })).toHaveCount(0);
          await sound(page, book);
          if (phone) {
            await expect(book.getByRole('article')).toHaveCount(0);
            if (kind === 'arcane') await picture(page, `Q18-contents-375-${scheme}`);
            await contents.getByRole('button', { name: own }).click();
          }
          const section = book.getByRole('article', { name: own });
          await expect(section).toBeVisible();
          if (phone) {
            await expect(contents).toHaveCount(0);
            await sound(page, book);
            if (kind === 'arcane') await picture(page, `Q19-section-375-${scheme}`);
            await book.getByRole('button', { name: 'Back to Spells' }).click();
            await expect(contents).toBeVisible();
          } else {
            await expect(contents.getByRole('button', { name: own })).toHaveAttribute('aria-current', 'true');
            const [card, c, s] = [(await book.boundingBox())!, (await contents.boundingBox())!, (await section.boundingBox())!];
            expect(c.x + c.width, 'the contents end where the section starts').toBeLessThanOrEqual(s.x + 0.5);
            expect(Math.round(card.width), 'no wider than drawn').toBeLessThanOrEqual(1000);
            expect(Math.round(card.height), 'as tall as drawn').toBe(640);
            await picture(page, `${kind === 'arcane' ? 'G1' : 'G2'}-${size.width}-${scheme}`);
          }
        });
      }

      test(`3. a heading with no words, a sub-heading, a second pack (${at})`, async ({ page }) => {
        const book = await openBook(page, 'Magic rules', { scheme });
        const contents = book.getByRole('navigation', { name: 'Contents' });
        const [head, sub] = [contents.getByRole('button', { name: 'What a spell does' }), contents.getByRole('button', { name: 'Range' })];
        const left = (el: Element) => el.getBoundingClientRect().left + parseFloat(getComputedStyle(el).paddingLeft);
        expect(await sub.evaluate(left), 'the sub-heading stands in a step').toBeGreaterThan(await head.evaluate(left));
        await head.click();
        await expect(book.getByRole('article', { name: 'Range' })).toContainText('measured from the caster’s own feet');
        await sound(page, book);
        if (phone) await book.getByRole('button', { name: 'Back to Spells' }).click();
        await contents.getByRole('list', { name: 'The Eel Market, issue 2' }).getByRole('button', { name: 'Charms of the marsh' }).click();
        await expect(book.getByRole('article', { name: 'Charms of the marsh' })).toContainText('one silver eel');
      });

      for (const larger of phone ? [false, true] : [false]) {
        test(`4. messy data${larger ? ', larger text' : ''} (${at})`, async ({ page }) => {
          const book = await openBook(page, 'Magic rules', { scheme, world: 'messy', larger });
          const contents = book.getByRole('navigation', { name: 'Contents' });
          await sound(page, book);
          await contents.getByRole('button', { name: /^Lanterns, wards/ }).click();
          const section = book.getByRole('article', { name: /^Lanterns, wards/ });
          await expect(section).toContainText('999');
          await sound(page, book);
          await picture(page, `messy-rules${larger ? '-larger' : ''}-${size.width}-${scheme}`);
        });
      }
    });
  }
}

// Purpose (4): a book of thirty sections, opened at a list after them, shows that list's name in the contents.
test('4. the section that is read is in sight in long contents (1180 px, light)', async ({ page }) => {
  await page.setViewportSize({ width: 1180, height: 820 });
  const book = await openBook(page, 'Spell lists', { world: 'messy' });
  await expect(book.getByRole('navigation', { name: 'Contents' }).getByRole('button', { name: 'Lamp lore' })).toBeInViewport({ ratio: 1 });
});
