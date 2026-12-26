// The new Player tab's Details (#1839; docs/specs/player-tab.md, PLT7; page 99, 99-P12 to P14 and Q7, approved
// 2026-12-22), the app's own screen on the layout page (`?new=player&p1=details&details=…`, layoutDetails.ts), at five
// widths, in light and dark. What it checks, in plain words:
//   1. The book as the frames draw it: the race, the class and the patron, the player's own words under the line; on a
//      phone the names first, then one page with a way back.
//   2. The character's own level is the level table's bold row.
//   3. Long names, 0 and 999, and larger text: a wide table scrolls in its own box and no page does; a word that cannot
//      break wraps.
//   4. A link's entry stands over the book and keeps a pop-up's own form.
//   5. Weapon skills (#2212; ptb-30; 99-P37, P38 approved 2026-12-26; 99-Q23 to Q25): three weapons, none picked, one
//      choice left with a weapon both specialised and outside the class, eight weapons with a long name, larger text, and
//      no row with no rule. No name is drawn, no figure parts from its unit, and no words pass under the ✕ as it scrolls.
// Each page is sound: targets of 44 px, no words under the ✕, axe clean. Each is saved as a picture.
import { expect, type Locator, type Page } from '@playwright/test';
import type { DetailsFlag } from '../../src/testing/layoutDetails.ts';
import { test } from '../fails.ts';
import { waitForSettled } from './checks.ts';
import { SCHEMES, SIZES, sound } from './openBookScreen.ts';

const save = (page: Page, name: string) => page.screenshot({ path: `test-results/layout-screens/${name}.png`, animations: 'disabled' });

async function openDetails(page: Page, flag: DetailsFlag): Promise<Locator> {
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

/** The weapon skills page is open: sound, unnamed, its figures whole, and nothing under the ✕ wherever it is scrolled. */
async function soundSkills(page: Page, book: Locator, name: string) {
  const article = book.getByRole('article', { name: 'Weapon skills' });
  const words = article.locator('.open-book__words');
  await expect(words).toContainText('to hit');
  await expect(article.locator('.open-book__name')).toHaveCount(0);
  await save(page, name);
  await sound(page, book);
  const parted = await words.locator('.book-line').evaluateAll((lines) =>
    lines.flatMap((line) => {
      const node = [...line.childNodes].at(-1)!;
      const text = node.textContent ?? '';
      return [...text.matchAll(/[+−]\d+\u00a0(to\u00a0hit|damage)/g)].filter((m) => {
        const range = document.createRange();
        range.setStart(node, m.index);
        range.setEnd(node, m.index + m[0].length);
        return new Set([...range.getClientRects()].map((r) => Math.round(r.top))).size > 1;
      }).map((m) => m[0]);
    }),
  );
  expect(parted, 'no figure parts from its unit').toEqual([]);
  const right = await words.evaluate((el) => {
    const range = document.createRange();
    range.selectNodeContents(el);
    return Math.max(...[...range.getClientRects()].map((r) => r.right));
  });
  const close = (await book.getByRole('button', { name: 'Close' }).boundingBox())!;
  const top = await article.locator('.open-book__top').count();
  if (top === 0) expect(right, 'the words end before the ✕, so none pass under it').toBeLessThanOrEqual(close.x + 0.5);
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

      // Purpose 5. Pictures by their frames: 99-P37 and P38 on a tablet, 99-Q23 to Q25 on a phone.
      // A test each: one page keeps its copy of the setting on the device, so a second world would read the first's rule.
      for (const [flag, opens, name] of [
        ['weapons', 'Reed spear', `${phone ? '99-Q24' : '99-P37'}-weapon-skills`],
        ['weapons-none', '3 to choose', `${phone ? '99-Q25' : '99-P38'}-weapon-skills-none`],
        ['weapons-left', '1 more to choose', 'player-details-weapon-skills-left'],
      ] as const) {
        test(`weapon skills (${flag})`, async ({ page }) => {
          const book = await openDetails(page, flag);
          if (phone && flag === 'weapons') await save(page, `99-Q23-weapon-skills-names-${at}`);
          await read(book, 'Weapon skills', phone);
          await expect(book.locator('.open-book__words > :first-child')).toContainText(opens);
          await soundSkills(page, book, `${name}-${at}`);
        });
      }

      // Purpose 5.
      test('no weapon skills with no rule', async ({ page }) => {
        const book = await openDetails(page, '1');
        await expect(book.getByRole('button', { name: 'Languages', exact: true })).toBeVisible();
        await expect(book.getByRole('button', { name: 'Weapon skills', exact: true })).toHaveCount(0);
      });

      // Purpose 5.
      test('weapon skills: eight with a long name, and larger text', async ({ page }) => {
        for (const text of ['normal', 'larger'] as const) {
          await page.addInitScript((value) => (value === 'larger' ? localStorage.setItem('grimoire.textSize', value) : undefined), text);
          const book = await openDetails(page, 'weapons-long');
          await read(book, 'Weapon skills', phone);
          await soundSkills(page, book, `player-details-weapon-skills-many-${text}-${at}`);
        }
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
