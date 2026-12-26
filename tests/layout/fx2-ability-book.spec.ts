// FX2-9 (#750): an ability in the book format, as page 72 draws it (docs/design/mockups/december/
// 72-fixes-loop-2-sitting-a.html, frame 72-B2, approved 2026-12-07; the PC does not differ), on the shared P1-like
// character (src/testing/layoutP1Ability.ts, heads abilitybook and abilitybookmessy), at 1180 × 820, the PC and 375,
// light and dark. On the new Player tab it is a page of the Abilities book (99-P10). Purposes, each a plain sentence:
//   1. 72-B2: Quell the drowned's page has its two sub-headings, its list, its book table, the Uses line and the source,
//      in that order, the words in the book's face, and no roll control.
//   2. A tap on its link opens the thing's own pop-up over it, inside the screen.
//   3. The other kinds of block (labelled lines, a numbered list, a box, the setting's table) take the same faces.
//   4. The messy case: a 48-letter name, a table of 40 rows with a long last cell, 999 uses with one left: the table
//      wraps its words and never runs past the book; the name and ✕ can be reached, at its end too.
//      Its uses are one ember "×1" and one ring "×998".
//   5. The full sheet, which keeps its own form, has the same Uses line, and a picked trait's power has one too.
//   6. The uses are embers at the right of "Uses per day", on one line with no other words (Francis, 2026-12-23), each
//      button 44 px; the row never moves sideways as uses are marked and given back on the page (ptb-29, #2210).
//   7. A use spent from the pinned row shows in the book as a ring, and the marks stand where they stood.
//   8. An ability with uses and no words from the pack says so quietly, over the same Uses line.
//   9. Everywhere: nothing runs past the screen, no target under 44 px, no serious accessibility problem.
// Named pictures go to test-results/layout-screens for sitting C.
import { expect, type Locator, type Page } from '@playwright/test';
import { HERON_CALL, LONG_QUELL, MUD_STRIDE, QUELL, REED_SENSE } from '../../src/testing/layoutP1Ability.ts';
import { test } from '../fails.ts';
import { accessibilityProblems, allOf, layoutProblems } from './checks.ts';
import { openFullSheetFromMenu } from './fullSheetMenu.ts';

const SIZES = [
  { name: 'tablet', width: 1180, height: 820 },
  { name: 'pc', width: 1440, height: 900 },
  { name: 'phone', width: 375, height: 812 },
] as const;
const SCHEMES = ['light', 'dark'] as const;

async function openAbility(page: Page, head: string, name: string, size: { width: number; height: number }, scheme: 'light' | 'dark') {
  await page.emulateMedia({ colorScheme: scheme });
  await page.setViewportSize({ width: size.width, height: size.height });
  await page.goto(`/layout.html?as=player&new=player&p1=${head}`);
  await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
  await expect(page.getByRole('region', { name: 'Vitals' })).toBeVisible();
  await expect(page.getByText('Opening…')).toHaveCount(0);
  await page.evaluate(() => document.fonts.ready);
  await page.getByRole('button', { name: 'Character', exact: true }).click();
  return openInBook(page, name);
}

/** The Abilities book from the open Character list, at the ability's page (99-P10). */
async function openInBook(page: Page, name: string) {
  await page.getByRole('button', { name: 'Abilities', exact: true }).click();
  const book = page.getByRole('dialog', { name: 'Abilities', exact: true });
  await book.getByRole('button', { name, exact: true }).click();
  await expect(book.getByRole('article').getByRole('heading', { name, exact: true })).toBeVisible();
  return book;
}

const top = async (part: Locator) => (await part.boundingBox())!.y;
const faceOf = (part: Locator) => part.evaluate((el) => getComputedStyle(el).fontFamily.split(',')[0]);

const marksOf = (part: Locator) =>
  part.evaluate((el) => [...el.querySelectorAll('.embers--plain .embers__ember, .embers--plain .embers__spent')].map((m) => (m.classList.contains('embers__ember') ? 'ember' : 'ring')));

/** The Uses line: "Uses per day" and its marks beside it, on one line with no other words; each button at least 44 px. */
async function usesBeside(dialog: Locator, marks: string[], words = 'Uses per day') {
  const line = dialog.locator('.book-line').filter({ has: dialog.page().locator('.use-dots') });
  await line.scrollIntoViewIfNeeded();
  await expect(line).toHaveText(words);
  expect(await marksOf(line)).toEqual(marks);
  const label = (await line.locator('.book-label').boundingBox())!;
  const mark = (await line.locator('.embers__ember, .embers__spent').first().boundingBox())!;
  expect(mark.x).toBeGreaterThan(label.x + label.width);
  expect(Math.abs(mark.y + mark.height / 2 - (label.y + label.height / 2))).toBeLessThanOrEqual(4);
  for (const button of await allOf(line.getByRole('button'), { atLeast: 1 })) {
    const box = (await button.boundingBox())!;
    expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(43.5);
  }
}

async function sound(page: Page) {
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page, '[role="dialog"]')).toEqual([]);
}

// The full sheet's own page opens from the menu on an upright tablet and a phone only (a wide screen has it in tiles).
for (const size of [{ name: 'upright', width: 820, height: 1180 }, SIZES[2]] as const) {
  for (const scheme of SCHEMES) {
    test(`the full sheet: the ability's Uses line, and a picked trait's power's (${size.name}, ${scheme})`, async ({ page }) => {
      const player = await openAbility(page, 'abilitybook', QUELL, size, scheme);
      await player.getByRole('button', { name: 'Close', exact: true }).click();
      await openFullSheetFromMenu(page);
      const abilities = page.getByRole('region', { name: 'Abilities', exact: true });
      const opened = async (name: string, label: string, marks: string[], picture: string) => {
        await abilities.getByRole('button', { name: new RegExp(`^${name}`) }).click();
        const dialog = page.getByRole('dialog', { name });
        await expect(dialog.locator('.embers--plain')).toBeVisible();
        expect(await marksOf(dialog)).toEqual(marks);
        // The dots stand beside their label there too (Francis, 2026-12-23), on its line.
        const words = (await dialog.getByText(label, { exact: true }).boundingBox())!;
        const mark = (await dialog.locator('.embers__ember').first().boundingBox())!;
        expect(mark.x).toBeGreaterThanOrEqual(words.x + words.width);
        expect(Math.abs(mark.y + mark.height / 2 - (words.y + words.height / 2))).toBeLessThanOrEqual(4);
        await sound(page);
        await page.screenshot({ path: `test-results/layout-screens/72-B2-${picture}-${size.name}-${scheme}.png` });
        await dialog.getByRole('button', { name: /^Close/ }).click();
      };
      await opened(QUELL, 'Uses per day', ['ember', 'ring', 'ring'], 'sheet-uses');
      await opened(HERON_CALL, 'Uses per rest', ['ember', 'ember', 'ring'], 'sheet-power-uses');
    });
  }
}

for (const size of SIZES) {
  for (const scheme of SCHEMES) {
    test(`72-B2: the ability's sub-headings, list, book table, uses and link (${size.name}, ${scheme})`, async ({ page }) => {
      const dialog = await openAbility(page, 'abilitybook', QUELL, size, scheme);
      const link = dialog.getByRole('link', { name: 'storm lantern' });
      await expect(link).toBeVisible();
      const parts = [dialog.locator('.book-paragraph'), dialog.getByText('How it is done'), dialog.locator('ul.book-list'), dialog.getByText('What answers'), dialog.getByRole('table', { name: 'Quelling' }), dialog.locator('.book-line').first(), dialog.locator('.book-source')];
      const tops = await Promise.all(parts.map(top));
      expect(tops).toEqual([...tops].sort((a, b) => a - b));
      await usesBeside(dialog, ['ember', 'ring', 'ring']);
      await expect(dialog.getByRole('button', { name: /roll/i })).toHaveCount(0);
      // One face for the text's own parts and the entry's.
      expect(await faceOf(dialog.locator('.book-list li').first())).toBe(await faceOf(dialog.locator('.book-paragraph')));
      await sound(page);
      await page.screenshot({ path: `test-results/layout-screens/72-B2-ability-book-${size.name}-${scheme}.png` });
      await link.click();
      const lantern = page.getByRole('dialog', { name: 'Storm lantern' });
      await expect(lantern).toBeVisible();
      await sound(page);
      await page.screenshot({ path: `test-results/layout-screens/72-B2-ability-link-${size.name}-${scheme}.png` });
    });

    test(`72-B2: the last use spent from the pinned row leaves three rings, and the marks where they were (${size.name}, ${scheme})`, async ({ page }) => {
      const before = await openAbility(page, 'abilitybook', QUELL, size, scheme);
      const at = (await before.locator('.embers--plain').locator('.embers__ember, .embers__spent').first().boundingBox())!.x;
      await before.getByRole('button', { name: 'Close', exact: true }).click();
      await expect(before).toHaveCount(0);
      await page.getByRole('region', { name: 'Pinned' }).getByRole('button', { name: `Use ${QUELL}`, exact: true }).click();
      await expect(page.getByRole('region', { name: 'Pinned' }).getByRole('button', { name: /^Quell the drowned.*None of 3 left/ })).toBeVisible();
      const dialog = await openInBook(page, QUELL);
      await usesBeside(dialog, ['ring', 'ring', 'ring']);
      expect(Math.abs((await dialog.locator('.embers__spent').first().boundingBox())!.x - at)).toBeLessThanOrEqual(0.5);
      await sound(page);
      await page.screenshot({ path: `test-results/layout-screens/72-B2-ability-spent-${size.name}-${scheme}.png` });
    });

    test(`72-B2: the marks stay where they are as uses are given back and marked (${size.name}, ${scheme})`, async ({ page }) => {
      const dialog = await openAbility(page, 'abilitybook', QUELL, size, scheme);
      // The row of marks never moves sideways: two left, three, two, one, none.
      const first = dialog.locator('.use-dots').locator('.embers__ember, .embers__spent').first();
      const at = (await first.boundingBox())!.x;
      const back = { name: `Give back a use of ${QUELL}` };
      const use = { name: `Use ${QUELL}`, exact: true };
      for (const [button, left] of [[back, 2], [back, 3], [use, 2], [use, 1], [use, 0]] as const) {
        await dialog.getByRole('button', button).click();
        await expect(dialog.locator('.use-dots .embers__ember')).toHaveCount(left);
        await usesBeside(dialog, [0, 1, 2].map((n) => (n < left ? 'ember' : 'ring')));
        expect(Math.abs((await first.boundingBox())!.x - at)).toBeLessThanOrEqual(0.5);
      }
    });

    test(`72-B2: labelled lines, a numbered list, a box and the setting's table (${size.name}, ${scheme})`, async ({ page }) => {
      const dialog = await openAbility(page, 'abilitybook', REED_SENSE, size, scheme);
      await expect(dialog.locator('.book-line').first()).toHaveText('Range As far as the reeds stand.');
      await expect(dialog.locator('ol.book-list li')).toHaveCount(2);
      await expect(dialog.locator('.book-box')).toBeVisible();
      await expect(dialog.getByRole('table', { name: 'Reed signs' })).toBeVisible();
      await sound(page);
      await page.screenshot({ path: `test-results/layout-screens/72-B2-ability-blocks-${size.name}-${scheme}.png` });
    });

    test(`72-B2, messy:a long name, a long table and 999 uses (${size.name}, ${scheme})`, async ({ page }) => {
      const dialog = await openAbility(page, 'abilitybookmessy', LONG_QUELL, size, scheme);
      const table = dialog.getByRole('table', { name: 'Quelling' });
      await expect(table.getByRole('row')).toHaveCount(41);
      await sound(page);
      await page.screenshot({ path: `test-results/layout-screens/72-B2-ability-messy-${size.name}-${scheme}.png` });
      // The table's words wrap: its box never scrolls sideways, and every cell is inside the pop-up.
      const box = dialog.locator('.book-table__box');
      expect(await box.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
      await usesBeside(dialog, ['ember', 'ring'], 'Uses per day×1×998');
      await page.screenshot({ path: `test-results/layout-screens/72-B2-ability-messy-uses-${size.name}-${scheme}.png` });
      // The ✕ is still in sight at the end of the words, so it closes from there (onp-5).
      await dialog.locator('.book-source, .entry-panel__list, .book-line').last().scrollIntoViewIfNeeded();
      const close = dialog.getByRole('button', { name: 'Close', exact: true });
      await expect(close).toBeInViewport({ ratio: 1 });
      await close.click();
      await expect(dialog).toHaveCount(0);
    });

    test(`an ability with uses and no words says so quietly (${size.name}, ${scheme})`, async ({ page }) => {
      const dialog = await openAbility(page, 'abilitybookmessy', MUD_STRIDE, size, scheme);
      await expect(dialog.getByText('Your setting says nothing more about Mud stride.')).toBeVisible();
      await usesBeside(dialog, ['ember', 'ember', 'ember', 'ember'], 'Uses per rest');
      await sound(page);
      await page.screenshot({ path: `test-results/layout-screens/72-B2-ability-no-words-${size.name}-${scheme}.png` });
    });
  }
}
