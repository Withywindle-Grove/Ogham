// Copy a spell (specs/magic-tab.md, MGT10, #999; page 104, frames 104-D1, D6 to D10 and Q9 to Q11, approved
// 2026-12-24), in the app: layout.html's ?magic=1&embers=arcane&magicTab=1&books=…&copy=…, the Magic tab, Grimoire,
// Copy a spell. At 1440, 1180, 1024, 820 and 375 px, light and dark. Purposes, each a plain sentence:
//   1. The tile stands under the shorter column of books; on a phone it is the last thing in the one column.
//   2. The list has a box for each thing, a grey plus with the reason in a pop-up, a failed copy in red, and no word of an
//      unidentified scroll.
//   3. The roll shows the chance, the books with the first one with room chosen, and Failed and Copied touching.
//   4. Copied shows the books with the spell in its book; Failed shows the list with "Can never learn".
//   5. Eight books wrap and the answers can be reached; a rule with no roll has Copied alone.
//   6. Names of 80 letters wrap, in the list and in the roll, with larger text at 375 px too.
//   7. With nothing to copy from, the list says so in words, clear of the ✕; where a copy takes downtime the tile says
//      that downtime is not in the app yet.
//   8. A book of 40 spells scrolls under the ✕, which stays in view.
//   9. With no book at hand, and with the only book full, the roll says why it can't copy, in the screen.
//   10. In the GM's view the list shows that it still reads what the character carries, and says so when it can't, with
//      Try again.
//   Each: 44 px targets, nothing past the screen, and the layout and accessibility checks find nothing.
// Named pictures go to test-results/layout-screens (999-*), beside the approved frames.
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, allOf, layoutProblems, waitForSettled } from './checks.ts';
import { openTab } from './playerTabs.ts';

const SIZES = [
  { width: 1440, height: 900 },
  { width: 1180, height: 820 },
  { width: 1024, height: 768 },
  { width: 820, height: 1180 },
  { width: 375, height: 812 },
] as const;
type Scheme = 'light' | 'dark';

async function openBooks(page: Page, scheme: Scheme, scene: string, larger = false): Promise<Locator> {
  if (scheme === 'dark') await page.addInitScript(() => localStorage.setItem('grimoire.theme', 'dark'));
  if (larger) await page.addInitScript(() => localStorage.setItem('grimoire.textSize', 'larger'));
  await page.goto(`/layout.html?as=player&magic=1&embers=arcane&magicTab=1&books=${scene}`);
  await page.getByRole('button', { name: /The Drowned Marches/ }).click();
  await openTab(page, 'Magic');
  await page.getByRole('button', { name: /^Grimoire/ }).click();
  const sheet = page.getByRole('dialog', { name: /^Spell books?$/ });
  await expect(sheet).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  await waitForSettled(page, 'the spell books');
  return sheet;
}

const listOf = (page: Page) => page.getByRole('dialog', { name: 'Copy a spell', exact: true });
async function openList(page: Page, scheme: Scheme, scene: string, larger = false): Promise<Locator> {
  await (await openBooks(page, scheme, scene, larger)).getByRole('button', { name: 'Copy a spell' }).click();
  await expect(listOf(page)).toBeVisible();
  await waitForSettled(page, 'the list to copy from');
  return listOf(page);
}
async function openRoll(page: Page, scheme: Scheme, scene: string, spell: string, larger = false): Promise<Locator> {
  await (await openList(page, scheme, scene, larger)).getByRole('button', { name: `Copy ${spell}`, exact: true }).click();
  const roll = page.getByRole('dialog', { name: spell, exact: true });
  await expect(roll).toBeVisible();
  // The covers are drawn before a picture is taken.
  await expect.poll(() => roll.locator('.copy-book img').evaluateAll((all) => all.every((img) => (img as HTMLImageElement).naturalWidth > 0))).toBe(true);
  await waitForSettled(page, 'the roll');
  return roll;
}

const boxOf = async (part: Locator) => (await part.boundingBox())!;

/** Every button is a 44 px target inside the pop-up's width, and the page's own checks find nothing. */
async function sound(page: Page, sheet: Locator, atLeast = 2) {
  const edge = await boxOf(sheet);
  for (const button of await allOf(sheet.getByRole('button'), { atLeast })) {
    const box = await boxOf(button);
    const what = await button.evaluate((el) => el.getAttribute('aria-label') ?? el.textContent);
    expect(Math.round(box.width), `${what} is 44 px wide`).toBeGreaterThanOrEqual(44);
    expect(Math.round(box.height), `${what} is 44 px tall`).toBeGreaterThanOrEqual(44);
    expect(box.x, `${what} starts inside the pop-up`).toBeGreaterThanOrEqual(edge.x - 0.5);
    expect(box.x + box.width, `${what} ends inside the pop-up`).toBeLessThanOrEqual(edge.x + edge.width + 0.5);
  }
  expect(await sheet.evaluate((el) => el.scrollWidth - el.clientWidth), 'the pop-up does not scroll sideways').toBeLessThanOrEqual(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), 'no sideways scroll').toBeLessThanOrEqual(0);
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page, '[role="dialog"]')).toEqual([]);
}

for (const size of SIZES) {
  for (const scheme of ['light', 'dark'] as const) {
    const phone = size.width < 700;
    const at = `${size.width}-${scheme}`;
    const shot = (page: Page, name: string) => page.screenshot({ path: `test-results/layout-screens/999-${name}-${at}.png`, animations: 'disabled' });

    test.describe(`${size.width} px, ${scheme}`, () => {
      test.use({ viewport: size });

      test(`1. the tile under the shorter column (${at})`, async ({ page }) => {
        const sheet = await openBooks(page, scheme, '2&bookRule=roll&copy=1');
        const tile = await boxOf(sheet.getByRole('button', { name: 'Copy a spell' }));
        const folio = await boxOf(sheet.getByRole('region', { name: 'Grey folio', exact: true }));
        expect(tile.x, 'in the folio’s column').toBeCloseTo(folio.x, 0);
        expect(tile.width).toBeCloseTo(folio.width, 0);
        expect(tile.y - folio.y - folio.height, 'right under it').toBeCloseTo(12, 0);
        await sound(page, sheet);
        await shot(page, phone ? 'Q9-tile' : 'D1-tile');
      });

      test(`2. the list, and why a plus is grey (${at})`, async ({ page }) => {
        const list = await openList(page, scheme, '2&bookRule=roll&copy=1');
        await expect(list.locator('.spell-book__name')).toHaveText(['Scroll of the heron', 'Eel-skin notes']);
        await expect(list.getByText('Damp scroll')).toHaveCount(0);
        await expect(list.locator('.copy-row--blocked')).toHaveCount(5);
        await expect(list.getByText('Can never learn')).toBeVisible();
        await expect(list.getByText('Try again at level 14')).toBeVisible();
        const colourOf = (part: Locator) => part.evaluate((el) => getComputedStyle(el).color);
        expect(await colourOf(list.getByText('Can never learn')), 'a failed copy is in red').not.toBe(await colourOf(list.getByText('Level 9, 1 turn, 10 paces')));
        expect((await boxOf(list)).width).toBe(phone ? size.width : 720);
        await sound(page, list);
        await shot(page, phone ? 'Q10-list' : 'D6-list');
        // Playwright does not click what says that it is unavailable; a finger does.
        await list.getByRole('button', { name: 'Copy Stone tongue' }).click({ force: true });
        const tip = page.getByRole('status').filter({ hasText: 'You can’t copy Stone tongue yet' });
        await expect(tip).toContainText('You can’t cast level 9 spells yet.');
        await expect(tip).toBeInViewport({ ratio: 1 });
        await shot(page, 'why-not');
      });

      test(`3. the roll (${at})`, async ({ page }) => {
        const roll = await openRoll(page, scheme, '2&bookRule=roll&copy=1', 'Heron sight');
        await expect(roll.locator('.turn-roll')).toContainText('65%');
        await expect(roll.getByRole('button', { name: 'Mossy ledger' })).toHaveAttribute('aria-pressed', 'true');
        const [failed, copied] = [await boxOf(roll.getByRole('button', { name: 'Failed' })), await boxOf(roll.getByRole('button', { name: 'Copied' }))];
        expect(copied.x - failed.x - failed.width, 'Failed and Copied touch').toBeCloseTo(0, 0);
        expect(copied.width).toBeCloseTo(failed.width, 0);
        expect(copied.y).toBe(failed.y);
        expect((await boxOf(roll)).width).toBe(phone ? size.width : 640);
        await sound(page, roll);
        await shot(page, phone ? 'Q11-roll' : 'D7-roll');
      });

      test(`4. Copied, and Failed (${at})`, async ({ page }) => {
        const first = await openRoll(page, scheme, '2&bookRule=roll&copy=1', 'Heron sight');
        await first.getByRole('button', { name: 'Copied' }).click();
        const books = page.getByRole('dialog', { name: 'Spell books' });
        await expect(books.getByRole('region', { name: 'Mossy ledger', exact: true }).getByRole('button', { name: /^Heron sight/ })).toBeVisible();
        await waitForSettled(page, 'the books after a copy');
        await sound(page, books);
        await shot(page, 'D8-copied');
        const second = await openRoll(page, scheme, '2&bookRule=roll&copy=1', 'Heron sight');
        await second.getByRole('button', { name: 'Failed' }).click();
        await expect(listOf(page)).toBeVisible();
        // The scroll is used up, so the row that failed goes with it; the book's row still says so.
        await expect(listOf(page).getByText('Scroll of the heron')).toHaveCount(0);
        await expect(listOf(page).getByText('Can never learn')).toBeVisible();
        await waitForSettled(page, 'the list after a failure');
        await sound(page, listOf(page));
        await shot(page, 'D9-failed');
      });

      test(`5. eight books, one full (${at})`, async ({ page }) => {
        const many = await openRoll(page, scheme, '8&bookRule=roll&copy=1', 'Word of the heron');
        await expect(many.locator('.copy-book')).toHaveCount(8);
        await expect(many.locator('.copy-book--full')).toHaveText('Mossy ledger, full');
        await expect(many.getByRole('button', { name: 'Grey folio' })).toHaveAttribute('aria-pressed', 'true');
        await sound(page, many);
        await shot(page, 'D10-eight-books');
        await many.getByRole('button', { name: 'Copied' }).scrollIntoViewIfNeeded();
        await expect(many.getByRole('button', { name: 'Copied' })).toBeInViewport({ ratio: 1 });
      });

      // Its own test: a page keeps the pack of its first load, and so that load's rule for spell books.
      test(`5. a rule with no roll (${at})`, async ({ page }) => {
        const plain = await openRoll(page, scheme, '1&bookRule=none&copy=1', 'Heron sight');
        await expect(plain.locator('.turn-roll')).toHaveCount(0);
        await expect(plain.getByRole('button', { name: 'Failed' })).toHaveCount(0);
        await sound(page, plain);
        await shot(page, 'no-roll');
      });

      test(`6. names of 80 letters (${at})`, async ({ page }) => {
        const roll = await openRoll(page, scheme, 'long&bookRule=999&copy=long', 'The word that calls the grey heron over the black water of the drowned abbey fen');
        await sound(page, roll);
        await shot(page, 'long-roll');
        await roll.getByRole('button', { name: 'Close' }).click();
        await sound(page, listOf(page));
        await shot(page, 'long-list');
      });
    });
  }
}

for (const { width, height } of SIZES.filter((s) => s.width === 1180 || s.width === 375)) {
  test.describe(`${width} px, the other states`, () => {
    test.use({ viewport: { width, height } });

    test(`7. a copy takes downtime (${width})`, async ({ page }) => {
      const books = await openBooks(page, 'light', '1&copy=downtime');
      await books.getByRole('button', { name: 'Copy a spell' }).click();
      const tip = page.getByRole('status').filter({ hasText: 'Downtime is not in the app yet.' });
      await expect(tip).toBeInViewport({ ratio: 1 });
      await page.screenshot({ path: `test-results/layout-screens/999-downtime-${width}-light.png`, animations: 'disabled' });
    });

    test(`7. nothing to copy from (${width})`, async ({ page }) => {
      const list = await openList(page, 'light', '1&copy=0');
      const said = await boxOf(list.getByText('Nothing to copy from.'));
      const close = await boxOf(list.getByRole('button', { name: 'Close' }));
      expect(said.y >= close.y + close.height || said.x + said.width <= close.x, 'the words are clear of the ✕').toBe(true);
      await sound(page, list);
      await page.screenshot({ path: `test-results/layout-screens/999-empty-${width}-light.png`, animations: 'disabled' });
    });

    test(`9. the answers with no book, and with every book full (${width})`, async ({ page }) => {
      const none = await openRoll(page, 'light', 'lost&both=1&bookRule=roll&copy=1', 'Heron sight');
      await expect(none.getByText('You have no spell book to copy into.')).toBeVisible();
      await sound(page, none);
      await none.getByRole('button', { name: 'Copied' }).click();
      await expect(page.getByText('No spell book to copy into', { exact: true })).toBeInViewport({ ratio: 1 });
      await page.screenshot({ path: `test-results/layout-screens/999-no-book-${width}-light.png`, animations: 'disabled' });
      const full = await openRoll(page, 'light', '1&bookRule=roll&copy=1', 'Word of the heron');
      await sound(page, full);
      await full.getByRole('button', { name: 'Mossy ledger' }).click({ force: true });
      await expect(page.getByText('Mossy ledger is full')).toBeInViewport({ ratio: 1 });
      await page.screenshot({ path: `test-results/layout-screens/999-book-full-${width}-light.png`, animations: 'disabled' });
    });

    for (const scheme of ['light', 'dark'] as const) {
      test(`9. Copied, with every book full (${width}, ${scheme})`, async ({ page }) => {
        const full = await openRoll(page, scheme, '1&bookRule=roll&copy=1', 'Word of the heron');
        await full.getByRole('button', { name: 'Copied' }).click();
        const tip = page.getByRole('status').filter({ hasText: 'No room in your spell books' });
        await expect(tip).toContainText('Each one is full at level 1.');
        await expect(tip).toBeInViewport({ ratio: 1 });
        await waitForSettled(page, 'why it can’t copy');
        await sound(page, full);
        await page.screenshot({ path: `test-results/layout-screens/999-no-room-${width}-${scheme}.png`, animations: 'disabled' });
      });

      for (const [flag, name] of [['linesSlow', 'reading'], ['lines', 'unread']] as const) {
        test(`10. the GM's view, what the character carries: ${name} (${width}, ${scheme})`, async ({ page }) => {
          if (scheme === 'dark') await page.addInitScript(() => localStorage.setItem('grimoire.theme', 'dark'));
          await page.goto(`/layout.html?as=gm&magic=1&embers=arcane&magicTab=1&books=2&bookRule=roll&copy=1&unread=${flag}`);
          await page.getByRole('button', { name: /The Drowned Marches/ }).click();
          await openTab(page, 'Players');
          await page.getByRole('button', { name: /^Open Wren.*magic$/ }).click();
          await page.getByRole('button', { name: /^Grimoire/ }).click();
          await page.getByRole('dialog', { name: 'Spell books' }).getByRole('button', { name: 'Copy a spell' }).click();
          const list = listOf(page);
          const said = name === 'unread' ? list.getByText('Couldn’t read what you carry.') : list.getByRole('status', { name: 'Loading what you carry' });
          await expect(said).toBeVisible();
          await page.evaluate(() => document.fonts.ready);
          if (name === 'unread') await waitForSettled(page, 'the list that can’t be read');
          await expect(list.getByRole('button', { name: 'Try again' })).toHaveCount(name === 'unread' ? 1 : 0);
          const [words, close] = [await boxOf(said), await boxOf(list.getByRole('button', { name: 'Close' }))];
          expect(words.y >= close.y + close.height || words.x + words.width <= close.x, 'clear of the ✕').toBe(true);
          await sound(page, list);
          await page.screenshot({ path: `test-results/layout-screens/999-${name}-${width}-${scheme}.png`, animations: 'disabled' });
        });
      }
    }

    test(`8. a book of 40 spells (${width})`, async ({ page }) => {
      const list = await openList(page, 'light', '2&copy=many');
      await sound(page, list);
      await list.evaluate((el) => el.scrollTo(0, el.scrollHeight));
      await expect(list.getByRole('button', { name: 'Copy Reed verse 40' })).toBeInViewport({ ratio: 1 });
      await expect(list.getByRole('button', { name: 'Close' })).toBeInViewport({ ratio: 1 });
      await page.screenshot({ path: `test-results/layout-screens/999-many-end-${width}-light.png`, animations: 'disabled' });
    });
  });
}

for (const scheme of ['light', 'dark'] as const) {
  test.describe(`375 px, larger text, ${scheme}`, () => {
    test.use({ viewport: { width: 375, height: 812 } });

    test(`6. with larger text: the list, the roll and long names (375, ${scheme})`, async ({ page }) => {
      const roll = await openRoll(page, scheme, 'long&bookRule=999&copy=long', 'The word that calls the grey heron over the black water of the drowned abbey fen', true);
      await sound(page, roll);
      await page.screenshot({ path: `test-results/layout-screens/999-long-roll-larger-375-${scheme}.png`, animations: 'disabled' });
      await roll.getByRole('button', { name: 'Close' }).click();
      await sound(page, listOf(page));
      await page.screenshot({ path: `test-results/layout-screens/999-long-list-larger-375-${scheme}.png`, animations: 'disabled' });
    });
  });
}
