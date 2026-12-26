// The new Player tab's Details (#1839; docs/specs/player-tab.md, PLT7; page 99, 99-P12 to P14 and Q7, approved
// 2026-12-22), the app's own screen on the layout page (`?new=player&p1=details&details=…`, layoutDetails.ts), at five
// widths, in light and dark. What it checks, in plain words:
//   1. The book as the frames draw it: the race, the class and the patron, the player's own words under the line; on a
//      phone the names first, then one page with a way back.
//   2. The character's own level is the level table's bold row.
//   3. Long names, 0 and 999, and larger text: a wide table scrolls in its own box and no page does; a word that cannot
//      break wraps.
//   4. A link's entry stands over the book and keeps a pop-up's own form.
// Each page is sound: targets of 44 px, no words under the ✕, axe clean. Each is saved as a picture.
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { waitForSettled } from './checks.ts';
import { SCHEMES, SIZES, sound } from './openBookScreen.ts';

const save = (page: Page, name: string) => page.screenshot({ path: `test-results/layout-screens/${name}.png`, animations: 'disabled' });

async function openDetails(page: Page, flag: '1' | 'long'): Promise<Locator> {
  await page.goto(`/layout.html?as=player&new=player&p1=details&away=1&details=${flag}`);
  await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
  await page.getByRole('button', { name: 'Character', exact: true }).click();
  await page.getByRole('button', { name: 'Details', exact: true }).click();
  const book = page.getByRole('dialog', { name: 'Details' });
  await expect(book).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  await waitForSettled(page, 'the Details book');
  await book.evaluate((el) => Promise.all(el.getAnimations({ subtree: true }).map((a) => a.finished)));
  return book;
}

/** Opens a page by its name at the left; a phone goes back to the names first. */
async function read(book: Locator, name: string, phone: boolean) {
  const back = book.getByRole('button', { name: 'Back to Details' });
  if (phone && (await back.count()) > 0) await back.click();
  await book.getByRole('navigation', { name: 'Contents' }).getByRole('button', { name, exact: true }).click();
  await expect(book.getByRole('article')).toBeVisible();
}

for (const scheme of SCHEMES) {
  for (const size of SIZES) {
    const at = `${size.width}-${scheme}`;
    const phone = size.width < 600;

    test.describe(`the Player tab's Details (${size.width} px, ${scheme})`, () => {
      test.use({ viewport: size, colorScheme: scheme, reducedMotion: 'reduce' });

      // Purpose 1, 2, 4.
      test('the race, the class, the patron and the player’s own words', async ({ page }) => {
        const book = await openDetails(page, '1');
        if (phone) {
          await expect(book.getByRole('article')).toHaveCount(0);
          await save(page, `player-details-names-${at}`);
          await sound(page, book);
        }
        for (const [name, heading] of [['Kindred', 'Bog folk'], ['Patron', 'Old Mother Sedge'], ['Languages', 'Languages'], ['Backstory', 'Backstory'], ['Class', 'Lantern Warden']] as const) {
          await read(book, name, phone);
          await expect(book.getByRole('article').getByRole('heading', { name: heading, exact: true })).toBeVisible();
          await save(page, `player-details-${name.toLowerCase()}-${at}`);
          await sound(page, book);
        }
        const own = book.locator('.book-table__marked');
        await expect(own).toHaveCount(1);
        await expect(own.locator('td').first()).toHaveText(/^3/);
        expect(Number(await own.locator('td').first().evaluate((el) => getComputedStyle(el).fontWeight))).toBeGreaterThanOrEqual(600);
        await book.getByRole('link', { name: 'storm lantern' }).click();
        const entry = page.getByRole('dialog', { name: 'Storm lantern' });
        await expect(entry).toBeInViewport({ ratio: 1 });
        await waitForSettled(page, 'the link’s entry');
        // The link's own entry, not a second sheet: on a tablet it stands in the middle, narrower than the book.
        if (!phone) expect((await entry.boundingBox())!.width).toBeLessThan((await book.boundingBox())!.width);
        await save(page, `player-details-link-${at}`);
      });

      // Purpose 3.
      test('long names, 0 and 999, and larger text', async ({ page }) => {
        test.setTimeout(90_000); // eight pictures and six axe runs
        for (const text of ['normal', 'larger'] as const) {
          await page.addInitScript((value) => (value === 'larger' ? localStorage.setItem('grimoire.textSize', value) : undefined), text);
          const book = await openDetails(page, 'long');
          for (const name of ['Patron', 'Trade', 'Class'] as const) {
            await read(book, name, phone);
            await save(page, `player-details-long-${name.toLowerCase()}-${text}-${at}`);
            await sound(page, book);
          }
          const box = book.getByRole('region', { name: 'Advancement' });
          const wide = await box.evaluate((el) => ({ inside: el.scrollWidth, shown: el.clientWidth }));
          expect(wide.inside, 'the wide table is wider than its box, which scrolls').toBeGreaterThan(wide.shown);
          // Every figure stays on one line, a column that holds one long cell too.
          const broken = await box.locator('td').evaluateAll((cells) => cells.filter((el) => /^[\d,+]+$/.test(el.textContent ?? '')).filter((el) => {
            const range = document.createRange();
            range.selectNodeContents(el);
            return new Set([...range.getClientRects()].map((r) => Math.round(r.top))).size > 1;
          }).map((el) => el.textContent));
          expect(broken, 'no figure breaks over two lines').toEqual([]);
          // What brings the table into sight moves the page's words alone: the book itself has nothing to scroll.
          await box.evaluate((el) => el.scrollIntoView({ block: 'start' }));
          const moved = await book.evaluate((el) => [el, ...el.querySelectorAll('.open-book')].map((part) => part.scrollTop));
          expect(moved, 'the book does not move in its card').toEqual([0, 0]);
          await save(page, `player-details-long-table-${text}-${at}`);
        }
      });
    });
  }
}
