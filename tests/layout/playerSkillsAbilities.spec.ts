// Skills and Abilities on the new Player tab (#1838; docs/specs/player-tab.md, PLT5; page 99, 99-P8, P9, Q5, Q6, approved
// 2026-12-22; 99-P10 and P11 are drawn in the same form), the app's own screen on the layout page
// (`?new=player&p1=skillbook` and `=skillbookmessy`, layoutP1Books.ts), at five widths, light and dark. In plain words:
//   1. The names stand with their stars at the left of the words, the chosen one framed, its star inside the frame; on
//      a phone the names alone, then the words with "Skills" to go back.
//   2. The check is its roll over the words, a d100's a percent, its number bold; the words stand in the book's labels, list and table.
//   3. An ability not gained yet has a muted name that can still be read.
//   4. A star's tap pins at once and turns no page; why it could not pin opens over the book in its own form.
//   5. Long names, chances of 0 and 999, a long page and larger text: nothing past the screen or under the ✕, every
//      target 44 px, axe clean.
// Each is saved as a picture.
import { expect, type Locator, type Page } from '@playwright/test';
import { LATER_ABILITY, P1_LONG_BOOK_SKILL } from '../../src/testing/layoutP1Books.ts';
import { LONG_QUELL, QUELL } from '../../src/testing/layoutP1Ability.ts';
import { test } from '../fails.ts';
import { waitForSettled } from './checks.ts';
import { SCHEMES, SIZES, sound } from './openBookScreen.ts';

type Which = 'Skills' | 'Abilities';

async function openBook(page: Page, head: string, which: Which, extra = ''): Promise<Locator> {
  await page.goto(`/layout.html?as=player&new=player&p1=${head}${extra}`);
  await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
  await page.getByRole('button', { name: 'Character', exact: true }).click();
  await page.getByRole('button', { name: which, exact: true }).click();
  const book = page.getByRole('dialog', { name: which });
  await expect(book).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  await waitForSettled(page, 'the open book');
  return book;
}

const save = (page: Page, name: string) => page.screenshot({ path: `test-results/layout-screens/${name}.png`, animations: 'disabled' });
const entry = (book: Locator, name: string) => book.getByRole('button', { name, exact: true });
const box = async (part: Locator) => (await part.boundingBox())!;

for (const scheme of SCHEMES) {
  for (const size of SIZES) {
    const at = `${size.width}-${scheme}`;

    test.describe(`Skills and Abilities (${size.width} px, ${scheme})`, () => {
      test.use({ viewport: size, colorScheme: scheme, reducedMotion: 'reduce' });

      // Purpose 1, 2: 99-P8, P9, Q5, Q6.
      test('the skills: names with stars, then the whole text', async ({ page }) => {
        const book = await openBook(page, 'skillbook', 'Skills');
        const twoPages = (await book.locator('.open-book--two').count()) > 0;
        expect(twoPages).toBe(size.width >= 820);
        await sound(page, book);
        await save(page, `skills-list-${at}`);
        await entry(book, 'Climb').click();
        await expect(book.getByRole('heading', { name: 'Climb' })).toBeVisible();
        const chance = book.locator('.book-page__chance');
        await expect(chance).toHaveText('35% or lower');
        expect(Number(await chance.locator('b').evaluate((el) => getComputedStyle(el).fontWeight))).toBeGreaterThanOrEqual(600);
        await expect(book.getByRole('table')).toBeVisible();
        if (twoPages) {
          const row = book.locator('.open-book__led').filter({ has: page.locator('[aria-current="true"]') });
          const [frame, star, words] = [await box(row), await box(row.getByRole('button', { name: /^(Pin|Unpin) / })), await box(entry(book, 'Climb'))];
          expect(star.x).toBeGreaterThanOrEqual(frame.x - 0.5);
          expect(star.x + star.width).toBeLessThanOrEqual(words.x + 0.5);
          expect(words.x + words.width).toBeLessThanOrEqual(frame.x + frame.width + 0.5);
        }
        await sound(page, book);
        await save(page, `skills-page-${at}`);
        if (!twoPages) {
          await book.getByRole('button', { name: 'Back to Skills' }).click();
          await expect(entry(book, 'Climb')).toBeFocused();
        }
      });

      // Purpose 1, 3: 99-P10, 99-P11.
      test('the abilities, one not gained yet', async ({ page }) => {
        const book = await openBook(page, 'skillbook', 'Abilities');
        const twoPages = (await book.locator('.open-book--two').count()) > 0;
        const colour = (name: string) => entry(book, name).evaluate((el) => getComputedStyle(el).color);
        expect(await colour(LATER_ABILITY)).not.toBe(await colour(QUELL));
        await save(page, `abilities-list-${at}`);
        await entry(book, QUELL).click();
        await expect(book.getByRole('table')).toBeVisible();
        await sound(page, book);
        await save(page, `abilities-page-${at}`);
        if (!twoPages) await book.getByRole('button', { name: 'Back to Abilities' }).click();
        await entry(book, LATER_ABILITY).click();
        await expect(book.getByText('At level 9')).toBeVisible();
        await expect(book.locator('.book-page__chance')).toHaveText('2-in-6');
        await sound(page, book);
        await save(page, `abilities-later-${at}`);
        // A figure the setting works out, with its table.
        if (!twoPages) await book.getByRole('button', { name: 'Back to Abilities' }).click();
        await entry(book, 'Experience bonus').click();
        await expect(book.locator('.book-page__chance')).toHaveText(/^[+−]?\d+%$/);
        await sound(page, book);
        await save(page, `abilities-bonus-${at}`);
      });

      // Purpose 5: long names, 0 and 999, a page of forty paragraphs and a wide table, in the app's larger text.
      test('messy data in larger text', async ({ page }) => {
        await page.addInitScript(() => localStorage.setItem('grimoire.textSize', 'larger'));
        let book = await openBook(page, 'skillbookmessy', 'Skills');
        const twoPages = (await book.locator('.open-book--two').count()) > 0;
        await save(page, `skills-messy-list-${at}`);
        await entry(book, P1_LONG_BOOK_SKILL).click();
        await expect(book.locator('.book-page__chance')).toHaveText('0% or lower');
        await sound(page, book);
        await save(page, `skills-messy-page-${at}`);
        await book.getByText(/^Ford 40 /).scrollIntoViewIfNeeded();
        await expect(book.getByRole('button', { name: 'Close' })).toBeInViewport({ ratio: 1 });
        if (!twoPages) await book.getByRole('button', { name: 'Back to Skills' }).click();
        await entry(book, 'Climb').click();
        await expect(book.locator('.book-page__chance')).toHaveText('100% or lower');
        book = await openBook(page, 'skillbookmessy', 'Abilities');
        await entry(book, LONG_QUELL).click();
        await sound(page, book);
        await save(page, `abilities-messy-${at}`);
      });
    });
  }
}

// Purpose 4: on a tablet and a phone, the star, and the pop-up that says why a pin past the limit is refused.
for (const size of [SIZES[1], SIZES[4]]) {
  test(`a star pins, turns no page, and says why it could not (${size.width} px)`, async ({ page }) => {
    test.slow();
    await page.setViewportSize(size);
    const refused = page.getByRole('status').filter({ hasText: /Can.t pin / });
    let book = await openBook(page, 'skillbookmessy', 'Skills');
    const shown = await book.locator('.open-book__page').count();
    /** Pins from the top until none is left or one is refused; answers how many were pinned. */
    const pinAll = async () => {
      const stars = book.getByRole('button', { name: /^Pin / });
      const filled = book.getByRole('button', { name: /^Unpin / });
      await expect(stars.first()).toBeVisible();
      const [before, free] = [await filled.count(), await stars.count()];
      for (let n = 1; n <= free; n += 1) {
        await stars.first().click();
        await expect(async () => expect((await filled.count()) === before + n || (await refused.count()) === 1).toBe(true)).toPass();
        if ((await refused.count()) > 0) return n - 1;
      }
      return free;
    };
    const skills = await pinAll();
    expect(await book.locator('.open-book__page').count()).toBe(shown);
    const colourOf = (which: RegExp) => book.getByRole('button', { name: which }).first().evaluate((el) => getComputedStyle(el).color);
    const filledColour = await colourOf(/^Unpin /);
    await save(page, `skills-stars-${size.width}`);
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Abilities', exact: true }).click();
    book = page.getByRole('dialog', { name: 'Abilities', exact: true });
    expect(await colourOf(/^Pin /)).not.toBe(filledColour);
    const abilities = await pinAll();
    expect(skills + abilities).toBeLessThan(28);
    await expect(refused).toBeInViewport({ ratio: 1 });
    // Over the book, not behind it: its words are what a tap there meets.
    expect(await refused.evaluate((el) => {
      const { left, top, width, height } = el.getBoundingClientRect();
      return el.contains(document.elementFromPoint(left + width / 2, top + height / 2)) || getComputedStyle(el).pointerEvents === 'none';
    })).toBe(true);
    await save(page, `abilities-pin-refused-${size.width}`);
  });
}
