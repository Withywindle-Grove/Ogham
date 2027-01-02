// An ability's uses tapped on its page in the Abilities book (#2210; docs/specs/player-tab.md, "An ability with uses";
// page 99, 99-P36, approved by Francis 2026-12-25, and 99-Q22, by Claude the same day; ptb-29), the app's own screen on
// the layout page (`?new=player&p1=abilitybook` and `=abilitybookmessy`, layoutP1Ability.ts), at five widths, light and
// dark. In plain words:
//   1. Two used, one given back, none used, all used: the marks follow each tap, the book stays open, and the first mark
//      never moves sideways. Each button is 44 px, nothing scrolls sideways, axe is clean.
//   2. 998 of 999 used, in the app's larger text too: two counts, each tapped the same way, each button's spoken name
//      with the count that shows.
//   3. Why a tap was refused opens over the book, by the mark, in its own form.
//   4. The first use ever, which makes the character's play row, says so in a toast with Undo; Undo gives it back and
//      the book stays open.
//   5. In the pinned ability's own pop-up no word or figure of a 40-row table breaks in two ("900 to 924").
// Each is saved as a picture.
import AxeBuilder from '@axe-core/playwright';
import { expect, type Locator, type Page } from '@playwright/test';
import { LONG_QUELL, QUELL } from '../../src/testing/layoutP1Ability.ts';
import { test } from '../fails.ts';
import { accessibilityProblems, allOf, contrast, layoutProblems, waitForSettled } from './checks.ts';
import { SCHEMES, SIZES, sound } from './openBookScreen.ts';

async function openAt(page: Page, head: string, name: string, extra = ''): Promise<Locator> {
  await page.goto(`/layout.html?as=player&new=player&p1=${head}${extra}`);
  await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
  await page.getByRole('button', { name: 'Character', exact: true }).click();
  await page.getByRole('button', { name: 'Abilities', exact: true }).click();
  const book = page.getByRole('dialog', { name: 'Abilities', exact: true });
  await book.getByRole('button', { name, exact: true }).click();
  await expect(book.getByRole('article').getByRole('heading', { name, exact: true })).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  await waitForSettled(page, 'the open book');
  // The whole book as it opens, before its page is scrolled down to the marks.
  await sound(page, book);
  await book.locator('.use-dots').scrollIntoViewIfNeeded();
  return book;
}

/** After a tap, the page scrolled to its marks: nothing scrolls sideways or past the screen, axe is clean within `within`. */
async function clean(page: Page, book: Locator, within = '[role="dialog"]') {
  expect(await book.locator('.open-book__page').evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page, within)).toEqual([]);
}

const save = (page: Page, name: string) => page.screenshot({ path: `test-results/layout-screens/${name}.png`, animations: 'disabled' });
const marks = (book: Locator) => book.locator('.use-dots').locator('.embers__ember, .embers__spent');

/** The marks' buttons: 44 px each, apart from each other, and named with the words they show. */
async function targets(page: Page, book: Locator, count: number) {
  const buttons = book.locator('.use-dots').getByRole('button');
  await expect(buttons).toHaveCount(count);
  let end = 0;
  for (const button of await allOf(buttons, { atLeast: count })) {
    const box = (await button.boundingBox())!;
    expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(43.5);
    expect(box.x).toBeGreaterThanOrEqual(end - 0.5);
    end = box.x + box.width;
  }
  // The checks' own axe run leaves this rule out (#505); here the names must hold the counts.
  const named = await new AxeBuilder({ page }).include('.use-dots').withRules(['label-content-name-mismatch']).analyze();
  expect(named.violations.map((v) => v.id)).toEqual([]);
}

for (const scheme of SCHEMES) {
  for (const size of SIZES) {
    const at = `${size.width}-${scheme}`;

    test.describe(`an ability's uses on its page (${size.width} px, ${scheme})`, () => {
      test.use({ viewport: size, colorScheme: scheme, reducedMotion: 'reduce' });

      // Purpose 1: 99-P36, 99-Q22.
      test('two used, one given back, none used, all used', async ({ page }) => {
        const book = await openAt(page, 'abilitybook', QUELL);
        const x = async () => (await marks(book).first().boundingBox())!.x;
        const start = await x();
        const back = book.getByRole('button', { name: `Give back a use of ${QUELL}`, exact: true });
        const use = book.getByRole('button', { name: `Use ${QUELL}`, exact: true });
        const state = async (left: number, picture?: string) => {
          await expect(book.locator('.use-dots .embers__ember')).toHaveCount(left);
          await expect(marks(book)).toHaveCount(3);
          expect(Math.abs((await x()) - start)).toBeLessThanOrEqual(0.5);
          await targets(page, book, left === 0 || left === 3 ? 1 : 2);
          await clean(page, book);
          if (picture) await save(page, `ability-uses-${picture}-${at}`);
        };
        await state(1, 'two-used');
        await back.click();
        await state(2, 'given-back');
        await back.click();
        await state(3, 'none-used');
        await use.click();
        await use.click();
        await use.click();
        await state(0, 'all-used');
      });

      // Purpose 2: two counts, and the larger text.
      for (const larger of [false, true]) {
        test(`998 of 999 used${larger ? ', in larger text' : ''}`, async ({ page }) => {
          if (larger) await page.addInitScript(() => localStorage.setItem('grimoire.textSize', 'larger'));
          const book = await openAt(page, 'abilitybookmessy', LONG_QUELL);
          await expect(book.locator('.use-dots')).toHaveText('×1×998');
          await targets(page, book, 2);
          await clean(page, book);
          // The long table's link on a striped row can be read: axe leaves its contrast open in this book (#2216).
          expect(await contrast(book.locator('.book-table tbody tr:nth-child(even) .link-in-text'))).toBeGreaterThanOrEqual(4.5);
          await save(page, `ability-uses-999${larger ? '-larger' : ''}-${at}`);
          await book.getByRole('button', { name: `Give back a use of ${LONG_QUELL}, ×998 used`, exact: true }).click();
          await expect(book.locator('.use-dots')).toHaveText('×2×997');
          await book.getByRole('button', { name: `Use ${LONG_QUELL}, ×2 left`, exact: true }).click();
          await expect(book.locator('.use-dots')).toHaveText('×1×998');
        });
      }

      // Purpose 5: the words' own rects are read, not the cell's box.
      test('a long table’s figures stay whole in the pinned ability’s pop-up', async ({ page }) => {
        await page.goto('/layout.html?as=player&new=player&p1=abilitybookmessy');
        await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
        await page.getByRole('region', { name: 'Pinned' }).locator('.hand-row__open').filter({ hasText: LONG_QUELL }).click();
        const popup = page.getByRole('dialog', { name: LONG_QUELL });
        const table = popup.locator('.rule-text__table');
        await expect(table).toBeVisible();
        await waitForSettled(page, 'the pop-up');
        const broken = await table.evaluate((el) => {
          const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
          const found: string[] = [];
          for (let node = walk.nextNode(); node; node = walk.nextNode()) {
            for (const word of (node.textContent ?? '').matchAll(/\S+/g)) {
              const range = document.createRange();
              range.setStart(node, word.index);
              range.setEnd(node, word.index + word[0].length);
              if (new Set([...range.getClientRects()].map((r) => Math.round(r.top))).size > 1) found.push(word[0]);
            }
          }
          return found;
        });
        expect(broken).toEqual([]);
        expect(await layoutProblems(page)).toEqual([]);
        await table.getByText('900 to 924').scrollIntoViewIfNeeded();
        await save(page, `ability-popup-table-${at}`);
      });

      // Purpose 3.
      test('a refused tap says why over the book', async ({ page }) => {
        const book = await openAt(page, 'abilitybook', QUELL, '&taps=refuse');
        await book.getByRole('button', { name: `Give back a use of ${QUELL}`, exact: true }).click();
        const why = page.locator('.button-tip');
        await expect(why).toBeInViewport({ ratio: 1 });
        expect(await why.evaluate((el) => {
          const { left, top, width, height } = el.getBoundingClientRect();
          return el.contains(document.elementFromPoint(left + width / 2, top + height / 2)) || getComputedStyle(el).pointerEvents === 'none';
        })).toBe(true);
        await expect(book.locator('.use-dots .embers__ember')).toHaveCount(1);
        await save(page, `ability-uses-refused-${at}`);
      });

      // Purpose 4.
      test('the first use ever has its Undo in the toast', async ({ page }) => {
        const book = await openAt(page, 'abilitybookfresh', QUELL);
        await book.getByRole('button', { name: `Use ${QUELL}`, exact: true }).click();
        await expect(book.locator('.use-dots .embers__ember')).toHaveCount(2);
        await expect(page.getByText(`Used ${QUELL}, 2 of 3 left`, { exact: true })).toBeInViewport({ ratio: 1 });
        await save(page, `ability-uses-first-${at}`);
        await page.getByRole('button', { name: 'Undo', exact: true }).click();
        await expect(book.locator('.use-dots .embers__ember')).toHaveCount(3);
        await expect(book).toBeVisible();
      });
    });
  }
}
