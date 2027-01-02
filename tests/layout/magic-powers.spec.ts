// The Magic tab of a class with powers and no spell slots (specs/magic-tab.md, MGT6, #1998; page 104, frame 104-A8,
// approved by Francis 2026-12-24, and the phone's 104-Q17, approved by Claude the same day). The world is layout.html's
// ?magic=1&embers=none&magicTab=1&powers=<powers> (layoutPowers.ts): Wren, a level 3 Lantern Warden with moss knacks. At
// 1440, 1180, 1024, 820 and 375 px, light and dark. Purposes, each a plain sentence:
//   1. The page has the portrait and Spellcasting alone, beside each other, and the powers under them: in a row the star,
//      the icon (not on a phone), the words, the embers and Use stand in that order, none over another; the star and Use
//      are 44 px targets, every Use is one size and in one column, and a power with no limit has neither embers nor Use.
//   2. A tap on a power opens its pop-up, with its facts, its words, its embers beside its name and one main button, Use,
//      at the right.
//   3. A power with none left has a grey Use, and its pop-up says why.
//   4. Long names, a word that cannot break, 999 uses and 0 left stay inside the screen, with larger text too.
//   5. A class with its own kind of magic that a pack gives an activity has Arcana before Spellcasting.
//   6. A level 1 character whose class rolls its first power at creation has the tab, with that power and a Use that
//      works (#2332).
//   7. A limit in the book's words stands whole in its row, beside a count or alone, and "at will" only where the pack
//      gives none (#2520).
//   8. The runes of the class's second list stand under its powers, by level, each with its list's word and neither embers
//      nor Use; a tap opens one to read (#2521).
//   9. A pinned rune on the Player tab is a row with its limit's words and no Cast, and its pop-up has none (#2521).
//   10. Where the class gives uses a day, a power whose limit is words alone says its words with neither embers nor Use,
//       and a power with no limit of its own keeps the class's (#2661).
//   11. Pinned on the Player tab, such a power is a row with its words and no Cast, and its pop-up has none (#2661).
// Everywhere: nothing scrolls sideways, and the page's layout and accessibility checks (contrast with them) find nothing.
// Each run saves its picture (`layout-screens/1998-<frame>-<width>-<scheme>.png`).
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

async function openMagic(page: Page, scheme: Scheme, powers: 'frame' | 'messy' | 'lamp' | 'rolled' | 'limits' | 'runes' | 'always', larger = false) {
  if (scheme === 'dark') await page.addInitScript(() => localStorage.setItem('grimoire.theme', 'dark'));
  if (larger) await page.addInitScript(() => localStorage.setItem('grimoire.textSize', 'larger'));
  await page.goto(`/layout.html?as=player&magic=1&magicTab=1&embers=none&powers=${powers}`);
  await page.getByRole('button', { name: /The Drowned Marches/ }).click();
  await openTab(page, 'Magic');
  await expect(tileRow(page)).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  await waitForSettled(page, 'the Magic tab');
}

const tileRow = (page: Page) => page.getByRole('group', { name: 'Magic today' });
const boxOf = async (part: Locator) => (await part.boundingBox())!;
const save = (page: Page, name: string, scheme: Scheme, fullPage = true) => page.screenshot({ path: `test-results/layout-screens/1998-${name}-${page.viewportSize()!.width}-${scheme}.png`, fullPage, animations: 'disabled' });
/** The frame's name at this width: the phone has its own. */
const frameAt = (width: number) => (width < 600 ? 'Q17' : 'A8');

/** No sideways scroll, and the page's own checks find nothing. */
async function sound(page: Page, inside?: string) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth), 'no sideways scroll').toBeLessThanOrEqual(page.viewportSize()!.width);
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page, ...(inside ? [inside] : []))).toEqual([]);
}

/** Purpose 1: the portrait and the tiles named, then every row's parts in order. */
async function pageStands(page: Page, tiles: readonly string[], unlimited: readonly string[]) {
  const row = tileRow(page).locator('.raised-tile');
  await expect(row).toHaveCount(tiles.length);
  for (const [i, name] of tiles.entries()) await expect(row.nth(i)).toHaveAccessibleName(name);
  const [portrait, first] = await Promise.all([boxOf(tileRow(page).getByRole('button').first()), boxOf(row.first())]);
  expect(first.x, 'the first tile is right of the portrait').toBeGreaterThanOrEqual(portrait.x + portrait.width);
  expect(first.y, 'and beside it').toBeLessThan(portrait.y + portrait.height);
  const list = await boxOf(page.locator('.prepared-spells'));
  const whole = await boxOf(tileRow(page));
  expect(list.y, 'the list is under the tiles').toBeGreaterThanOrEqual(whole.y + whole.height);

  const phone = page.viewportSize()!.width < 600;
  const rows = await page.locator('.prepared-spell').evaluateAll((all) =>
    all.map((el) => {
      const of = (part: string) => {
        const r = el.querySelector(part)?.getBoundingClientRect();
        return r ? { left: r.left, right: r.right, top: r.top, width: r.width, height: r.height } : null;
      };
      // The words as drawn, not their box (CLAUDE.md, Things Claude gets wrong: #1435).
      const words = [...el.querySelectorAll('.prepared-spell__name, .prepared-spell__line')].flatMap((part) => {
        const range = document.createRange();
        range.selectNodeContents(part.firstChild!);
        return [...range.getClientRects()];
      });
      const row = el.getBoundingClientRect();
      return { name: el.querySelector('.prepared-spell__name')!.textContent!, right: row.right, card: Math.round(row.left), star: of('.pin-star')!, icon: of('.prepared-spell__icon svg'), words: { left: Math.min(...words.map((r) => r.left)), right: Math.max(...words.map((r) => r.right)), bottom: Math.max(...words.map((r) => r.bottom)) }, embers: of('.embers'), use: of('.prepared-spell__cast') };
    }),
  );
  expect(rows.filter((r) => !r.use).map((r) => r.name), 'only a power with no limit has no Use').toEqual([...unlimited]);
  const uses = rows.flatMap((r) => (r.use ? [{ card: r.card, ...r.use }] : []));
  for (const { name, right, star, icon, words, embers, use } of rows) {
    expect(Math.min(star.width, star.height), `${name}: a 44 px star`).toBeGreaterThanOrEqual(43.9);
    if (phone) expect(icon?.width ?? 0, `${name}: no icon on a phone`).toBe(0);
    else {
      expect(icon!.left, `${name}: the icon is right of the star`).toBeGreaterThanOrEqual(star.right - 0.5);
      expect(icon!.right, `${name}: the icon is left of the words`).toBeLessThanOrEqual(words.left + 0.5);
    }
    expect(star.right, `${name}: the star is left of the words`).toBeLessThanOrEqual(words.left + 0.5);
    if (unlimited.includes(name)) {
      expect([embers, use], `${name}: no limit, so no embers and no Use`).toEqual([null, null]);
      expect(words.right, `${name}: the words end inside the row`).toBeLessThanOrEqual(right + 0.5);
      continue;
    }
    // Many embers stand under the words on a phone (the built row, #2141); else at their right.
    if (embers!.top < words.bottom - 0.5) expect(words.right, `${name}: the words end before the embers`).toBeLessThanOrEqual(embers!.left + 0.5);
    else expect(phone, `${name}: embers under the words on a phone alone`).toBe(true);
    expect(words.right, `${name}: the words end before Use`).toBeLessThanOrEqual(use!.left + 0.5);
    expect(embers!.right, `${name}: the embers end before Use`).toBeLessThanOrEqual(use!.left + 0.5);
    expect(use!.right, `${name}: Use is inside its row`).toBeLessThanOrEqual(right + 0.5);
    expect(Math.min(use!.width, use!.height), `${name}: a 44 px Use`).toBeGreaterThanOrEqual(43.9);
  }
  for (const use of uses) {
    expect([Math.round(use.width), Math.round(use.height)], 'one Use size').toEqual([Math.round(uses[0]!.width), Math.round(uses[0]!.height)]);
    expect(Math.abs(use.left - uses.find((u) => u.card === use.card)!.left), 'one column of Use in a card').toBeLessThanOrEqual(1);
  }
}

for (const { width, height } of SIZES) {
  for (const scheme of SCHEMES) {
    test.describe(`${width} px, ${scheme}`, () => {
      test.use({ viewport: { width, height } });

      test(`1. the portrait, Spellcasting and the powers (${width}, ${scheme})`, async ({ page }) => {
        await openMagic(page, scheme, 'frame');
        await expect(page.locator('.prepared-spell')).toHaveCount(6);
        await pageStands(page, ['Spellcasting'], ['Read the mud']);
        const [row, tile] = [await boxOf(tileRow(page)), await boxOf(tileRow(page).locator('.raised-tile'))];
        if (width >= 600) expect(tile.width, 'one of four tiles wide, as 104-A8 draws it').toBeLessThan(row.width / 4);
        else expect(Math.round(tile.x + tile.width), 'to the row’s end on a phone, as 104-Q17 draws it').toBe(Math.round(row.x + row.width));
        for (const gone of ['Memorise', 'Pray', 'Grimoire', 'Cast', 'Nothing ready']) await expect(page.locator('.magic-tab').getByText(gone, { exact: true })).toHaveCount(0);
        await sound(page);
        await save(page, frameAt(width), scheme);
      });

      test(`2. a tap on a power opens it (${width}, ${scheme})`, async ({ page }) => {
        await openMagic(page, scheme, 'frame');
        await page.getByRole('button', { name: /^Still as a heron, 1 of 2/ }).click();
        const sheet = page.getByRole('dialog', { name: /^Still as a heron/ });
        await expect(sheet.getByText('Lasts')).toBeVisible();
        await expect(sheet.locator('.embers')).toHaveCount(1);
        const use = sheet.getByRole('button', { name: /^Use/ });
        await expect(use).toBeVisible();
        await waitForSettled(page, 'the power');
        const [box, button] = [await boxOf(sheet), await boxOf(use)];
        expect(button.height, 'a 44 px Use').toBeGreaterThanOrEqual(43.9);
        expect(button.x + button.width, 'Use ends inside the pop-up').toBeLessThanOrEqual(box.x + box.width);
        expect(button.x + button.width / 2, 'Use is at the right').toBeGreaterThanOrEqual(box.x + box.width / 2 - 1);
        await sound(page, '[role="dialog"]');
        await save(page, `${frameAt(width)}-open`, scheme, false);
      });

      test(`4. long names, a word that cannot break, 999 uses, 0 left (${width}, ${scheme})`, async ({ page }) => {
        await openMagic(page, scheme, 'messy');
        await pageStands(page, ['Spellcasting'], ['Reedreedreedreedreedreedreedreedreedreedreed']);
        await sound(page);
        await save(page, 'messy', scheme);
      });

      test(`5. its own kind of magic, with an activity: Arcana too (${width}, ${scheme})`, async ({ page }) => {
        await openMagic(page, scheme, 'lamp');
        await pageStands(page, ['Arcana', 'Spellcasting'], ['Read the mud']);
        await sound(page);
        await save(page, 'lamp-arcana', scheme);
      });

      test(`7. limits in the book's words (${width}, ${scheme})`, async ({ page }) => {
        await openMagic(page, scheme, 'limits');
        await pageStands(page, ['Spellcasting'], ['Read the mud', 'Still as a heron', 'Reed breath']);
        const lines = page.locator('.prepared-spell__line');
        await expect(lines).toHaveText([/, Twice between one dawn and the next, /, /, Once per track, /, /, at will, /, /, Once a day for each person; .* beside running water, /]);
        // The long words are read whole: the line wraps and nothing of it is cut.
        for (const line of await allOf(lines, { atLeast: 4 })) expect(await line.evaluate((el) => [el.scrollWidth <= el.clientWidth + 1, el.scrollHeight <= el.clientHeight + 1, getComputedStyle(el).textOverflow]), await line.innerText()).toEqual([true, true, 'clip']);
        await sound(page);
        await save(page, 'limits', scheme);
      });

      test(`8. the runes under the powers (${width}, ${scheme})`, async ({ page }) => {
        await openMagic(page, scheme, 'runes');
        const runes = ['Rune of the knot', 'Rune of salt', 'Rune of the lamp', 'Rune of the tide that comes back to the drowned abbey’s last gate'];
        await expect(page.locator('.prepared-spell__name')).toHaveText(['Call the eels', 'Read the mud', ...runes]);
        await pageStands(page, ['Spellcasting'], ['Read the mud', ...runes]);
        await expect(page.locator('.prepared-spell__line')).toHaveText(['Moss knack, once a day, 1 turn, 60 paces', 'Moss knack, at will, tracks up to a day old', 'Lesser rune, a rope', 'Lesser rune', 'Greater rune, Once a season, 3 turns', 'Mighty rune, 1 hour']);
        await sound(page);
        await save(page, 'runes', scheme);
        await page.getByRole('button', { name: /^Rune of the knot/ }).click();
        const sheet = page.getByRole('dialog', { name: /^Rune of the knot/ });
        await expect(sheet.getByText('Draw the knot on a rope')).toBeVisible();
        await expect(sheet.getByRole('button', { name: /^Use/ })).toHaveCount(0);
        await waitForSettled(page, 'the rune');
        await sound(page, '[role="dialog"]');
        await save(page, 'runes-open', scheme, false);
      });

      test(`9. a pinned rune is a row to read (${width}, ${scheme})`, async ({ page }) => {
        await openMagic(page, scheme, 'runes');
        await openTab(page, 'Player');
        const row = page.locator('.hand-row').filter({ hasText: 'Rune of the lamp' });
        await expect(row).toContainText('Once a season');
        await expect(row.getByRole('button', { name: /^Cast/ })).toHaveCount(0);
        await expect(page.getByRole('button', { name: 'Cast Call the eels' })).toBeVisible();
        await waitForSettled(page, 'the Player tab');
        await sound(page);
        await save(page, 'runes-pinned', scheme);
        await row.getByRole('button', { name: /^Rune of the lamp/ }).click();
        const sheet = page.getByRole('dialog', { name: /^Rune of the lamp/ });
        await expect(sheet.getByText('The marsh answers.')).toBeVisible();
        await expect(sheet.getByRole('button', { name: /^(Cast|Use)/ })).toHaveCount(0);
        await waitForSettled(page, 'the pinned rune');
        await sound(page, '[role="dialog"]');
        await save(page, 'runes-pinned-open', scheme, false);
      });

      const ALWAYS = ['Skin of the heron', 'Reed breath that the oldest keepers of the drowned abbey were given'];

      test(`10. powers that are always active, beside the class's count (${width}, ${scheme})`, async ({ page }) => {
        await openMagic(page, scheme, 'always');
        await pageStands(page, ['Spellcasting'], ALWAYS);
        await expect(page.locator('.prepared-spell__line')).toHaveText([/, once a day, /, /, twice a day, /, /, Permanent \(always active\), /, /, Always active while one of your feet is in running water, /]);
        await sound(page);
        await save(page, 'always', scheme);
      });

      test(`11. a pinned power that is always active is a row to read (${width}, ${scheme})`, async ({ page }) => {
        await openMagic(page, scheme, 'always');
        await openTab(page, 'Player');
        const row = page.locator('.hand-row').filter({ hasText: ALWAYS[0]! });
        await expect(row).toContainText('Permanent (always active)');
        await expect(page.locator('.hand-row').filter({ hasText: ALWAYS[1]! })).toContainText('in running water');
        await expect(page.getByRole('button', { name: /^Cast / })).toHaveCount(1);
        await expect(page.getByRole('button', { name: 'Cast Call the eels' })).toBeVisible();
        await waitForSettled(page, 'the Player tab');
        await sound(page);
        await save(page, 'always-pinned', scheme);
        await row.getByRole('button', { name: /^Skin of the heron/ }).click();
        const sheet = page.getByRole('dialog', { name: /^Skin of the heron/ });
        await expect(sheet.getByText('The marsh answers.')).toBeVisible();
        await expect(sheet.getByRole('button', { name: /^(Cast|Use)/ })).toHaveCount(0);
        await waitForSettled(page, 'the pinned power');
        await sound(page, '[role="dialog"]');
        await save(page, 'always-pinned-open', scheme, false);
      });
    });
  }
}

for (const width of [1180, 375] as const) {
  for (const scheme of SCHEMES) {
    test.describe(`${width} px, ${scheme}`, () => {
      test.use({ viewport: { width, height: width === 1180 ? 820 : 812 } });

      test(`3. a grey Use says why (${width}, ${scheme})`, async ({ page }) => {
        await openMagic(page, scheme, 'frame');
        const use = page.getByRole('button', { name: 'Use Reed breath' });
        await expect(use).toHaveAttribute('aria-disabled', 'true');
        // Playwright waits for `aria-disabled` to go before a click; a finger does not.
        await use.click({ force: true });
        const why = page.locator('.button-tip');
        await expect(why).toContainText('None left today.');
        await expect(why).toContainText('It comes back after a night’s rest.');
        await waitForSettled(page, 'the pop-up from Use');
        await sound(page);
        await save(page, 'none-left', scheme, false);
      });

      test(`6. at level 1, the power rolled at creation (${width}, ${scheme})`, async ({ page }) => {
        await openMagic(page, scheme, 'rolled');
        await expect(page.locator('.prepared-spell')).toHaveCount(1);
        await pageStands(page, ['Spellcasting'], []);
        await sound(page);
        await save(page, 'rolled-level-1', scheme);
        // Use works at level 1: its one use is spent, so the button then says why it cannot.
        const use = page.getByRole('button', { name: 'Use Call the eels' });
        await use.click();
        await expect(use).toHaveAttribute('aria-disabled', 'true');
      });

      test(`4. larger text, with long names (${width}, ${scheme})`, async ({ page }) => {
        await openMagic(page, scheme, 'messy', true);
        await pageStands(page, ['Spellcasting'], ['Reedreedreedreedreedreedreedreedreedreedreed']);
        await sound(page);
        await save(page, 'messy-larger', scheme);
      });
    });
  }
}
