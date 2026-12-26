// The Magic tab's page (specs/magic-tab.md, MGT6, #2141; page 104, frames 104-A1 to A7 and B3, approved by Francis
// 2026-12-24, and the phone's 104-Q1 to Q5, approved by Claude the same day). The world is layout.html's
// ?magic=1&embers=<kind>&magicTab=1&magicPage=<spells> (layoutMagicPage.ts): Wren, a level 3 Lantern Warden, arcane (a
// spell book) or divine (serving the Lantern Saint). At 1440, 1180, 1024, 820 and 375 px, light and dark. Purposes, each
// a plain sentence:
//   1. The portrait and the tiles are one row, level and of one height, each a 44 px target; on a phone the first tile
//      stands beside the portrait and the others share the second row. Nothing of the page before is there.
//   2. The prepared spells stand under the row: two cards side by side from a landscape tablet's width, one under it.
//      In a row the star, the words, the embers and Cast stand in that order, none over another; the star and Cast are
//      44 px targets, and every Cast is one size and in one column.
//   3. A lost book, a displeased patron and a circle turn their tiles red, both of them, and only them.
//   4. A grey row's Cast looks unavailable, and its pop-up says why, for none left and for a withheld level. While the
//      patron's standing can't be read the row is as ever, and its Cast says so.
//   5. Long names, a word that cannot break, 999 castings, 30 spells, one spell and none stay inside the screen, with
//      larger text too.
//   6. Next rest, for a class with no casting kind, stands under the row.
//   7. The GM's view of the tab is the same page.
//   8. On a phone, at the usual text size and at a larger one, no word of a tile breaks inside itself.
// Everywhere: nothing scrolls sideways, and the page's layout and accessibility checks (contrast with them) find nothing.
// Each run saves its picture (`layout-screens/2141-<frame>-<width>-<scheme>.png`).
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
const SCHEMES = ['light', 'dark'] as const;
type Scheme = (typeof SCHEMES)[number];

/** What stands on each frame: the query, and the tiles as a screen reader names them, after the portrait. */
const FRAMES = [
  { frame: 'A1-mage', phone: 'Q1-mage', query: 'embers=arcane', tiles: ['Memorise', 'Grimoire', 'Arcana', 'Spellcasting'], red: [] },
  { frame: 'A2-cleric', phone: 'Q2-cleric', query: 'embers=divine', tiles: ['Pray', 'Patron, favoured', 'Divinity', 'Spellcasting'], red: [] },
  { frame: 'A3-book-lost', phone: 'A3-book-lost', query: 'embers=arcane&books=lost', tiles: ['Memorise, a spell book is lost', 'Grimoire, a spell book is lost', 'Arcana', 'Spellcasting'], red: [0, 1] },
  { frame: 'A4-disfavour', phone: 'Q3-disfavour', query: 'embers=divine&patron=displeased', tiles: ['Pray, in disfavour', 'Patron, in disfavour', 'Divinity', 'Spellcasting'], red: [0, 1] },
  { frame: 'A5-no-patron', phone: 'Q4-no-patron', query: 'embers=divine&noPatron=1', tiles: ['Pray', 'Divinity', 'Spellcasting'], red: [] },
  { frame: 'A6-circle', phone: 'A6-circle', query: 'embers=divine&patronKind=circle', tiles: ['Pray', 'Circle, favoured', 'Divinity', 'Spellcasting'], red: [] },
  { frame: 'A7-circle-disfavour', phone: 'Q5-circle-disfavour', query: 'embers=divine&patronKind=circle&patron=displeased', tiles: ['Pray, in disfavour', 'Circle, in disfavour', 'Divinity', 'Spellcasting'], red: [0, 1] },
] as const;

async function openMagic(page: Page, scheme: Scheme, query: string, larger = false) {
  if (scheme === 'dark') await page.addInitScript(() => localStorage.setItem('grimoire.theme', 'dark'));
  if (larger) await page.addInitScript(() => localStorage.setItem('grimoire.textSize', 'larger'));
  await page.goto(`/layout.html?as=player&magic=1&magicTab=1&${query}`);
  await page.getByRole('button', { name: /The Drowned Marches/ }).click();
  await openTab(page, 'Magic');
  await expect(tileRow(page)).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  await waitForSettled(page, 'the Magic tab');
}

const tileRow = (page: Page) => page.getByRole('group', { name: 'Magic today' });
const boxOf = async (part: Locator) => (await part.boundingBox())!;
const save = (page: Page, name: string, scheme: Scheme) => page.screenshot({ path: `test-results/layout-screens/2141-${name}-${page.viewportSize()!.width}-${scheme}.png`, fullPage: true, animations: 'disabled' });

/** No sideways scroll, and the page's own checks find nothing. */
async function sound(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth), 'no sideways scroll').toBeLessThanOrEqual(page.viewportSize()!.width);
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page)).toEqual([]);
}

/** Purpose 1: the portrait and the tiles, where the frame draws them. */
async function rowStands(page: Page) {
  const buttons = await allOf(tileRow(page).getByRole('button'), { atLeast: 2 });
  const [portrait, ...tiles] = await Promise.all(buttons.map(boxOf));
  for (const box of [portrait!, ...tiles]) expect(Math.min(box.width, box.height), 'a 44 px target').toBeGreaterThanOrEqual(44);
  expect(Math.abs(portrait!.width - portrait!.height), 'the portrait is round').toBeLessThanOrEqual(1);
  const phone = page.viewportSize()!.width < 600;
  const level = phone ? tiles.slice(1) : tiles;
  for (const tile of level) {
    expect(Math.abs(tile.y - level[0]!.y), 'the tiles are level').toBeLessThanOrEqual(1);
    expect(Math.abs(tile.height - level[0]!.height), 'the tiles share one height').toBeLessThanOrEqual(1);
  }
  expect(tiles[0]!.x, 'the first tile is right of the portrait').toBeGreaterThanOrEqual(portrait!.x + portrait!.width);
  if (phone) {
    expect(tiles[0]!.y, 'the first tile is beside the portrait').toBeLessThan(portrait!.y + portrait!.height);
    for (const tile of level) expect(tile.y, 'the other tiles are under it').toBeGreaterThanOrEqual(tiles[0]!.y + tiles[0]!.height);
  }
}

/** Purpose 2: every row's parts in order, none over another, and one Cast. */
async function rowsStand(page: Page, cards: number) {
  const row = await boxOf(tileRow(page));
  const columns = await Promise.all((await allOf(page.locator('.prepared-spells__column'), { atLeast: 1 })).map(boxOf));
  expect(columns[0]!.y, 'the list is under the tiles').toBeGreaterThanOrEqual(row.y + row.height);
  if (cards === 2) {
    expect(Math.abs(columns[0]!.y - columns[1]!.y), 'the two cards are level').toBeLessThanOrEqual(1);
    expect(columns[1]!.x, 'the second card is at the right').toBeGreaterThan(columns[0]!.x + columns[0]!.width);
  } else if (columns.length === 2) expect(Math.abs(columns[1]!.y - (columns[0]!.y + columns[0]!.height)), 'one card, no gap').toBeLessThanOrEqual(1);
  const rows = await page.locator('.prepared-spell').evaluateAll((all) =>
    all.map((el) => {
      const of = (part: string) => {
        const r = el.querySelector(part)?.getBoundingClientRect();
        return r ? { left: r.left, right: r.right, width: r.width, height: r.height } : null;
      };
      // The words as drawn, not their box (CLAUDE.md, Things Claude gets wrong: #1435).
      const range = document.createRange();
      range.selectNodeContents(el.querySelector('.prepared-spell__name')!.firstChild!);
      const words = [...range.getClientRects()];
      const row = el.getBoundingClientRect();
      return { name: el.querySelector('.prepared-spell__name')!.textContent, right: row.right, star: of('.pin-star')!, words: { left: Math.min(...words.map((r) => r.left)), right: Math.max(...words.map((r) => r.right)) }, embers: of('.embers'), cast: of('.prepared-spell__cast')! };
    }),
  );
  for (const { name, right, star, words, embers, cast } of rows) {
    expect(Math.min(star.width, star.height, cast.width, cast.height), `${name}: 44 px targets`).toBeGreaterThanOrEqual(43.9);
    expect(star.right, `${name}: the star is left of the words`).toBeLessThanOrEqual(words.left + 0.5);
    expect(words.right, `${name}: the words end before Cast`).toBeLessThanOrEqual(cast.left + 0.5);
    if (embers) expect(embers.right, `${name}: the embers end before Cast`).toBeLessThanOrEqual(cast.left + 0.5);
    expect(cast.right, `${name}: Cast is inside its row`).toBeLessThanOrEqual(right + 0.5);
    expect([Math.round(cast.width), Math.round(cast.height)], `${name}: one Cast size`).toEqual([Math.round(rows[0]!.cast.width), Math.round(rows[0]!.cast.height)]);
  }
}

for (const { width, height } of SIZES) {
  for (const scheme of SCHEMES) {
    test.describe(`${width} px, ${scheme}`, () => {
      test.use({ viewport: { width, height } });

      for (const { frame, phone, query, tiles, red } of FRAMES) {
        test(`1-3. ${frame}: the tiles, the list, the red tiles (${width}, ${scheme})`, async ({ page }) => {
          await openMagic(page, scheme, `${query}&magicPage=frame`);
          // The patron's standing is read after the page.
          const row = tileRow(page).locator('.raised-tile');
          await expect(row).toHaveCount(tiles.length);
          for (const [i, name] of tiles.entries()) await expect(row.nth(i)).toHaveAccessibleName(name);
          expect(await row.evaluateAll((all) => all.flatMap((el, i) => (el.classList.contains('raised-tile--disfavour-icon') ? [i] : [])))).toEqual([...red]);
          for (const gone of ['Running now', 'Spell save', 'In memory today', 'Magic rules', 'Next rest']) await expect(page.locator('.magic-tab').getByText(gone)).toHaveCount(0);
          await rowStands(page);
          await rowsStand(page, width >= 900 ? 2 : 1);
          await sound(page);
          await save(page, width < 600 ? phone : frame, scheme);
        });
      }

      test(`5. long names, a word that cannot break, 999 castings (${width}, ${scheme})`, async ({ page }) => {
        await openMagic(page, scheme, 'embers=divine&magicPage=messy&patron=displeased');
        await rowStands(page);
        await rowsStand(page, width >= 900 ? 2 : 1);
        await sound(page);
        await save(page, 'messy', scheme);
      });
    });
  }
}

for (const width of [1180, 375] as const) {
  const height = width === 1180 ? 820 : 812;
  for (const scheme of SCHEMES) {
    test.describe(`${width} px, ${scheme}`, () => {
      test.use({ viewport: { width, height } });

      for (const { query, spell, says, name } of [
        { query: 'embers=arcane', spell: 'Long stride', says: ['None left today.', 'It comes back after a night’s rest.'], name: 'B3-none-left' },
        { query: 'embers=divine&patron=displeased', spell: 'Heron sight', says: ['Level 2 spells are withheld.', 'They are withheld by'], name: 'B3-withheld' },
      ]) {
        test(`4. a grey Cast says why: ${name} (${width}, ${scheme})`, async ({ page }) => {
          await openMagic(page, scheme, `${query}&magicPage=frame`);
          const cast = page.getByRole('button', { name: `Cast ${spell}` });
          await expect(cast).toHaveAttribute('aria-disabled', 'true');
          // Playwright waits for `aria-disabled` to go before a click; a finger does not.
          await cast.click({ force: true });
          const why = page.locator('.button-tip');
          for (const words of says) await expect(why).toContainText(words);
          await waitForSettled(page, 'the pop-up from Cast');
          await sound(page);
          await page.screenshot({ path: `test-results/layout-screens/2141-${name}-${width}-${scheme}.png`, animations: 'disabled' });
        });
      }

      test(`4. a Cast while the patron's standing can't be read (${width}, ${scheme})`, async ({ page }) => {
        await openMagic(page, scheme, 'embers=divine&magicPage=frame&unread=standing');
        const cast = page.getByRole('button', { name: 'Cast Heron sight' });
        await expect(cast).not.toHaveAttribute('aria-disabled', 'true');
        await cast.click();
        const why = page.locator('.button-tip');
        for (const words of ['Couldn’t read your patron’s favour.', 'Check your connection and try again.']) await expect(why).toContainText(words);
        await expect(why).toBeInViewport({ ratio: 1 });
        await waitForSettled(page, 'the pop-up from Cast');
        await sound(page);
        await page.screenshot({ path: `test-results/layout-screens/2141-unread-${width}-${scheme}.png`, animations: 'disabled' });
      });

      for (const spells of ['many', 'one', 'none'] as const) {
        test(`5. ${spells}: the list keeps its shape (${width}, ${scheme})`, async ({ page }) => {
          await openMagic(page, scheme, `embers=arcane&magicPage=${spells}`);
          await expect(page.locator('.prepared-spell')).toHaveCount({ many: 30, one: 1, none: 0 }[spells]);
          if (spells === 'none') await expect(page.getByRole('region', { name: 'Spells' })).toContainText('Nothing ready');
          else await rowsStand(page, spells === 'many' && width >= 900 ? 2 : 1);
          await sound(page);
          await save(page, spells, scheme);
        });
      }

      test(`5. larger text, with long names (${width}, ${scheme})`, async ({ page }) => {
        await openMagic(page, scheme, 'embers=divine&magicPage=messy&patron=displeased', true);
        await rowStands(page);
        await rowsStand(page, width >= 900 ? 2 : 1);
        await sound(page);
        await save(page, 'messy-larger', scheme);
      });

      test(`6. no casting kind: the tile kept from the page before is under the row (${width}, ${scheme})`, async ({ page }) => {
        await openMagic(page, scheme, 'embers=none');
        const kept = page.getByRole('group', { name: 'More magic' });
        await expect(kept.getByRole('button', { name: 'Memorise', exact: true })).toBeVisible();
        const [row, tile, list] = [await boxOf(tileRow(page)), await boxOf(kept.locator('.tile').first()), await boxOf(page.locator('.prepared-spells'))];
        expect(tile.y, 'under the row').toBeGreaterThanOrEqual(row.y + row.height);
        expect(list.y, 'over the list').toBeGreaterThanOrEqual(tile.y + tile.height);
        await sound(page);
        await save(page, 'no-kind', scheme);
      });

      test(`7. the GM's view of it is the same page (${width}, ${scheme})`, async ({ page }) => {
        if (scheme === 'dark') await page.addInitScript(() => localStorage.setItem('grimoire.theme', 'dark'));
        await page.goto('/layout.html?as=gm&magic=1&magicTab=1&embers=divine&magicPage=frame');
        await page.getByRole('button', { name: /The Drowned Marches/ }).click();
        await openTab(page, 'Players');
        await page.getByRole('button', { name: 'Open Wren of the Lantern Wardens’ magic' }).click();
        await expect(tileRow(page).getByRole('button', { name: 'Patron, favoured' })).toBeVisible();
        await page.evaluate(() => document.fonts.ready);
        await waitForSettled(page, 'the Magic tab');
        await rowStands(page);
        await rowsStand(page, width >= 900 ? 2 : 1);
        await sound(page);
        await save(page, 'gm-view', scheme);
      });
    });
  }
}

for (const { phone, query, tiles } of FRAMES) {
  for (const larger of [false, true]) {
    test(`8. ${larger ? 'larger' : 'usual'} text at 375 px: each tile's word is whole on one line (${phone})`, async ({ page }) => {
      await page.setViewportSize({ width: 375, height: 812 });
      await openMagic(page, 'light', query, larger);
      const words = await allOf(tileRow(page).locator('.raised-tile__word'), { atLeast: tiles.length });
      for (const word of words) {
        // The word's own text, not its box: a word that breaks inside itself has two lines.
        const lines = await word.evaluate((el) => {
          const range = document.createRange();
          range.selectNodeContents(el);
          return new Set([...range.getClientRects()].map((r) => Math.round(r.top))).size;
        });
        expect(lines, `"${await word.textContent()}" on one line`).toBe(1);
      }
      await sound(page);
      if (larger) await save(page, `${phone}-larger`, 'light');
    });
  }
}
