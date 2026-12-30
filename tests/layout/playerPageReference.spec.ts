// The new Player tab's Reference (#1840; docs/specs/player-tab.md, PLT7; page 99, 99-P15 to P17, U2, Q8, Q9, approved
// 2026-12-22), the app's own screen on the layout page (`?new=player&p1=details&reference=…`, layoutReference.ts), at
// five widths, in light and dark. What it checks, in plain words:
//   1. The book as the frames draw it: it opens at the first section of the first chapter; the open chapter's heading is
//      the book's red and the others are not; a supplement's sections stand below a thin line, under its name.
//   2. The character's own level is the bold row of their own class's table, and of no other's.
//   3. On a phone the chapters come first, then one section with a way back to it.
//   4. Long names, 0 and 999, and larger text: no page scrolls sideways, and a wide table scrolls in its own box.
//   5. A heading tapped below a long open chapter stays in sight when that chapter shuts.
//   6. A rule an ability names opens over the Abilities book, its list and table with it; a rule it names in turn opens
//      over it, and says that it is off (#2373).
// Each page is sound: targets of 44 px, no words under the ✕, axe clean. Each is saved as a picture.
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems, waitForSettled } from './checks.ts';
import { SCHEMES, SIZES, sound } from './openBookScreen.ts';

const save = (page: Page, name: string) => page.screenshot({ path: `test-results/layout-screens/${name}.png`, animations: 'disabled' });

async function openReference(page: Page, flag: '1' | 'long'): Promise<Locator> {
  await page.goto(`/layout.html?as=player&new=player&p1=details&away=1&reference=${flag}`);
  await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
  // The page's own tiles, not the campaign's tabs.
  for (const name of ['Rules', 'Reference']) await page.locator('.page-groups').getByRole('button', { name, exact: true }).click();
  const book = page.getByRole('dialog', { name: 'Reference' });
  await expect(book).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  await waitForSettled(page, 'the Reference book');
  await book.evaluate((el) => Promise.all(el.getAnimations({ subtree: true }).map((a) => a.finished)));
  return book;
}

const contents = (book: Locator) => book.getByRole('navigation', { name: 'Contents' });
const chapter = (book: Locator, name: string | RegExp) => contents(book).locator('.open-book__chapter').filter({ hasText: name });

/** Opens a section by its chapter and its name; a phone goes back to the chapters first. */
async function read(book: Locator, inChapter: string | RegExp, name: string | RegExp, phone: boolean) {
  const back = book.getByRole('button', { name: 'Back to Reference' });
  if (phone && (await back.count()) > 0) await back.click();
  if ((await chapter(book, inChapter).getAttribute('aria-expanded')) === 'false') await chapter(book, inChapter).click();
  await contents(book).locator('.open-book__entry').filter({ hasText: name }).click();
  await expect(book.getByRole('article')).toBeVisible();
}

const colour = (locator: Locator) => locator.evaluate((el) => getComputedStyle(el).color);

for (const scheme of SCHEMES) {
  for (const size of SIZES) {
    const at = `${size.width}-${scheme}`;
    const phone = size.width < 600;

    test.describe(`the Player tab's Reference (${size.width} px, ${scheme})`, () => {
      test.use({ viewport: size, colorScheme: scheme, reducedMotion: 'reduce' });

      // Purpose 1, 2, 3.
      test('the chapters, a rule, the character’s own class and a supplement’s', async ({ page }) => {
        const book = await openReference(page, '1');
        if (phone) await expect(book.getByRole('article')).toHaveCount(0);
        else await expect(book.getByRole('article').getByRole('heading', { name: 'Making a character' })).toBeVisible();
        await save(page, `player-reference-open-${at}`);
        await sound(page, book);

        await read(book, 'Classes', 'Lantern Warden', phone);
        await save(page, `player-reference-class-${at}`);
        await sound(page, book);
        await expect(book.locator('.book-table__marked')).toHaveCount(1);
        await expect(book.locator('.book-table__marked td').first()).toHaveText(/^3/);
        if (phone) {
          await book.getByRole('button', { name: 'Back to Reference' }).click();
          await expect(contents(book).getByRole('button', { name: 'Lantern Warden', exact: true })).toBeFocused();
          await save(page, `player-reference-chapters-${at}`);
          await sound(page, book);
        }
        // The open chapter in the red of the page's name; a shut one in the ink of the names under it.
        const red = await book.locator('.open-book').evaluate((el) => {
          const probe = el.appendChild(document.createElement('span'));
          probe.style.color = 'var(--book-label)';
          const found = getComputedStyle(probe).color;
          probe.remove();
          return found;
        });
        expect(await colour(chapter(book, 'Classes'))).toBe(red);
        expect(await colour(chapter(book, 'Races'))).toBe(await colour(contents(book).getByRole('button', { name: 'Reed Witch', exact: true })));
        const supplement = contents(book).locator('.open-book__group').nth(1);
        await expect(supplement).toContainText('The Eel Market, issue 2');
        expect(await supplement.evaluate((el) => getComputedStyle(el).borderTopWidth)).not.toBe('0px');

        await read(book, 'Classes', 'Punt Pirate', phone);
        await expect(book.locator('.book-table__marked')).toHaveCount(0);
        await save(page, `player-reference-supplement-${at}`);
        await sound(page, book);

        // A rule this campaign switches off.
        await read(book, 'Rising in level', 'Hard winters', phone);
        await expect(book.getByRole('article')).toContainText('Off in this campaign');
        await save(page, `player-reference-off-${at}`);
        await sound(page, book);
      });

      // Purpose 6.
      test('a rule that an ability names', async ({ page }) => {
        await page.goto('/layout.html?as=player&new=player&p1=details&away=1&reference=1');
        await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
        for (const name of ['Character', 'Abilities']) await page.locator('.page-groups').getByRole('button', { name, exact: true }).click();
        const book = page.getByRole('dialog', { name: 'Abilities' });
        await contents(book).getByRole('button', { name: 'Steady flame', exact: true }).click();
        const link = book.getByRole('link', { name: 'Deep dark' });
        await expect(link).toBeVisible();
        await page.evaluate(() => document.fonts.ready);
        await waitForSettled(page, 'the ability');
        await save(page, `2373-ability-${at}`);
        await link.click();
        const rule = page.getByRole('dialog', { name: 'Deep dark' });
        await expect(rule.getByRole('table', { name: 'What a light shows' })).toBeVisible();
        await waitForSettled(page, 'the rule');
        await rule.evaluate((el) => Promise.all(el.getAnimations({ subtree: true }).map((a) => a.finished)));
        await save(page, `2373-rule-${at}`);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page, '[role="dialog"]')).toEqual([]);
        await rule.getByRole('link', { name: 'Winter nights' }).click();
        const inner = page.getByRole('dialog', { name: 'Winter nights' });
        await expect(inner.getByText('Off in this campaign')).toBeVisible();
        await waitForSettled(page, 'the rule it names');
        await save(page, `2373-rule-off-${at}`);
        expect(await layoutProblems(page)).toEqual([]);
        await inner.getByRole('button', { name: 'Close' }).click();
        await expect(rule).toBeVisible();
      });

      // Purpose 4, 5.
      test('long names, 0 and 999, and larger text', async ({ page }) => {
        for (const text of ['normal', 'larger'] as const) {
          await page.addInitScript((value) => (value === 'larger' ? localStorage.setItem('grimoire.textSize', value) : undefined), text);
          const book = await openReference(page, 'long');
          await chapter(book, /^Rising in level, and/).click();
          await expect(chapter(book, /^Rising in level, and/)).toBeInViewport({ ratio: 1 });
          await save(page, `player-reference-long-chapters-${text}-${at}`);
          await sound(page, book);
          await read(book, 'Your character', /^Marsh childhoods/, phone);
          await save(page, `player-reference-long-rule-${text}-${at}`);
          await sound(page, book);
          await read(book, 'Classes', 'Lantern Warden', phone);
          const box = book.getByRole('region', { name: 'Advancement' });
          const wide = await box.evaluate((el) => ({ inside: el.scrollWidth, shown: el.clientWidth }));
          expect(wide.inside, 'the wide table is wider than its box, which scrolls').toBeGreaterThan(wide.shown);
          await sound(page, book);
        }
      });
    });
  }
}
