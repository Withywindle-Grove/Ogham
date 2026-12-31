// The GM's notes in the standard look (#2517; the sheets `gm-notes-…` and `gm-notes-place-…` of #2479, group 5, approved
// 2026-12-29; the phone by Claude), in a real browser on the layout page's invented harbour, at 1180 and 375 px, light
// and dark, and at 375 px with Larger text. What it checks, in plain words:
//   * the list stands on one raised tile, a thin line between its rows, none over the first or under the last; a note
//     shows three lines at most;
//   * the words in a place's box have the same space over them as beside them, and the box has the page's colour;
//   * the buttons under the box fill the row, 56 px high;
//   * no note, one, many, a very long one, a name of one long word, a read or a save that fails, notes changed somewhere
//     else, a full page: no words in an old typeface, none under 14 px, nothing scrolls sideways, and axe finds no
//     serious problem.
// Each state saves its picture.
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems, waitForSettled } from './checks.ts';

const sheet = (page: Page, name: string) => page.getByRole('dialog', { name, exact: true });
const rowsOf = (page: Page) => sheet(page, 'GM notes').getByRole('group', { name: 'Places with notes' }).getByRole('button');
const box = async (l: Locator) => (await l.boundingBox())!;

async function openScene(page: Page, extra: string) {
  await page.route('https://files.example/**', (route) => route.fulfill({ path: 'src/gallery/invented-harbour-map.svg', contentType: 'image/svg+xml' }));
  await page.goto(`/layout.html?as=gm&session=running&placePage=spot&map=added&party=six&caller=1&outdoors=1&daylight=1${extra}`);
  await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
  await expect(page.locator('section.marching .party-circle').first()).toBeVisible();
}

async function openList(page: Page, extra: string) {
  await openScene(page, extra);
  await page.getByRole('button', { name: 'Menu', exact: true }).click();
  await page.getByRole('button', { name: 'GM notes' }).click();
  await expect(sheet(page, 'GM notes')).toBeVisible();
}

/** The notes of the place on the page, from the Caller tile. */
async function openPlace(page: Page, extra: string) {
  await openScene(page, extra);
  await page.locator('.scene-page__tiles').getByRole('button', { name: /^Caller: / }).click();
  await page.locator('.scene-page__tiles').getByRole('button', { name: 'Notes' }).click();
  await expect(sheet(page, 'Notes').getByRole('textbox')).toBeVisible();
}

/** The faces of every word in the pop-up, the box's own too. */
const facesIn = (popUp: Locator) =>
  popUp.evaluate((card) => {
    const drawn = [card, ...card.querySelectorAll<HTMLElement>('*')].filter((el) => el instanceof HTMLTextAreaElement || [...el.childNodes].some((n) => n.nodeType === Node.TEXT_NODE && n.textContent?.trim()));
    return [...new Set(drawn.map((el) => getComputedStyle(el).fontFamily.split(',')[0]!.replaceAll('"', '')))];
  });

/** A colour of the page, as the browser reads it. */
const token = (page: Page, name: string) =>
  page.evaluate((name) => {
    const probe = document.body.appendChild(document.createElement('i'));
    probe.style.color = `var(${name})`;
    const colour = getComputedStyle(probe).color;
    probe.remove();
    return colour;
  }, name);

/** The space between the box's edge and its words: beside them, and over the capitals of the first line. */
const spaceIn = (field: Locator) =>
  field.evaluate((el) => {
    const style = getComputedStyle(el);
    const pen = document.createElement('canvas').getContext('2d')!;
    pen.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
    const m = pen.measureText('R');
    const half = (parseFloat(style.lineHeight) - m.fontBoundingBoxAscent - m.fontBoundingBoxDescent) / 2;
    return { side: parseFloat(style.paddingLeft), end: parseFloat(style.paddingRight), top: parseFloat(style.paddingTop) + half + m.fontBoundingBoxAscent - m.actualBoundingBoxAscent };
  });

/** The foot's buttons share the whole width of the box over them, each 56 px high at least. */
async function fillsTheRow(popUp: Locator, count: number) {
  const buttons = popUp.locator('.dialog__actions > button');
  await expect(buttons).toHaveCount(count);
  const over = await box(popUp.locator('.form-error'));
  const [first, last] = [await box(buttons.first()), await box(buttons.last())];
  expect(first.height).toBeGreaterThanOrEqual(56);
  expect(Math.abs(first.x - over.x)).toBeLessThanOrEqual(1);
  expect(Math.abs(last.x + last.width - over.x - over.width)).toBeLessThanOrEqual(1);
  expect(Math.abs(first.width - last.width)).toBeLessThanOrEqual(1);
}

for (const { width, height, scheme, larger } of [
  { width: 1180, height: 820, scheme: 'light', larger: false },
  { width: 1180, height: 820, scheme: 'dark', larger: false },
  { width: 375, height: 812, scheme: 'light', larger: false },
  { width: 375, height: 812, scheme: 'dark', larger: false },
  { width: 375, height: 812, scheme: 'light', larger: true },
] as const) {
  test.describe(`the GM's notes, the look (${width} px, ${scheme}${larger ? ', Larger text' : ''})`, () => {
    test.use({ viewport: { width, height }, colorScheme: scheme, reducedMotion: 'reduce' });
    test.beforeEach(async ({ page }) => {
      if (larger) await page.addInitScript(() => localStorage.setItem('grimoire.textSize', 'larger'));
    });

    /** Its picture, then the checks every state passes. */
    const checked = async (page: Page, popUp: Locator, name: string) => {
      await page.evaluate(() => document.fonts.ready);
      await waitForSettled(page, name);
      await page.screenshot({ path: `test-results/layout-screens/2517-${name}-${width}-${scheme}${larger ? '-larger' : ''}.png` });
      expect(await facesIn(popUp)).toEqual(['Bitter']);
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page)).toEqual([]);
    };

    // Purpose: the list as approved: one raised tile, thin solid lines between the rows alone, bold names, the small words
    // 16 px, and no note over three lines.
    test('the list', async ({ page }) => {
      await openList(page, '&gmNotes=1');
      const popUp = sheet(page, 'GM notes');
      await expect(rowsOf(page)).toHaveCount(3);
      await expect(popUp.getByRole('heading')).toHaveCount(0);
      const tile = popUp.locator('.tile-surface');
      await expect(tile).toHaveCount(1);
      expect(await tile.evaluate((el) => getComputedStyle(el).boxShadow)).not.toBe('none');
      const lines = await tile.locator('.row-list, .list-row').evaluateAll((all) => all.map((el) => `${getComputedStyle(el).borderTopWidth} ${getComputedStyle(el).borderBottomWidth} ${getComputedStyle(el).borderBottomStyle}`));
      expect(lines).toEqual(['0px 0px none', '0px 1px solid', '0px 1px solid', '0px 0px none']);
      expect(await tile.locator('.list-row__title').first().evaluate((el) => getComputedStyle(el).fontWeight)).toBe('700');
      const small = await tile.locator('.gm-notes__first').evaluateAll((all) => all.map((el) => ({ size: parseFloat(getComputedStyle(el).fontSize), lines: Math.round(el.getBoundingClientRect().height / parseFloat(getComputedStyle(el).lineHeight)) })));
      for (const { size, lines: drawn } of small) {
        expect(size).toBeGreaterThanOrEqual(16);
        expect(drawn).toBeLessThanOrEqual(3);
      }
      await checked(page, popUp, 'list');
    });

    // Purpose: the box of a place's notes: the same space over the words as beside them, and the page's colour.
    test('a place’s notes, from the list', async ({ page }) => {
      await openList(page, '&gmNotes=1');
      await rowsOf(page).filter({ hasText: 'The chapel of the Lantern Wardens' }).click();
      const popUp = sheet(page, 'Notes');
      const field = popUp.getByRole('textbox');
      await expect(field).toHaveValue(/^Rang nine times\./);
      const space = await spaceIn(field);
      expect(space.side).toBe(space.end);
      expect(Math.abs(space.top - space.side), JSON.stringify(space)).toBeLessThanOrEqual(2);
      expect(await field.evaluate((el) => getComputedStyle(el).backgroundColor)).toBe(await token(page, '--page'));
      await checked(page, popUp, 'place');
    });

    // Purpose: with one note there is no line at all; with none the list says where notes are written.
    test('one note, and none', async ({ page }) => {
      await openList(page, '&gmNotes=one');
      await expect(rowsOf(page)).toHaveCount(1);
      await checked(page, sheet(page, 'GM notes'), 'one');
      await openList(page, '');
      await expect(sheet(page, 'GM notes').getByText(/^No notes yet\./)).toBeVisible();
      await checked(page, sheet(page, 'GM notes'), 'none');
    });

    // Purpose: a long list scrolls in the pop-up; a page of notes shows three lines; a name of one long word breaks; the
    // page of notes, opened, scrolls in its own box.
    test('many notes, a very long one, a name of one long word', async ({ page }) => {
      await openList(page, '&gmNotes=many');
      await expect(rowsOf(page)).toHaveCount(28);
      await checked(page, sheet(page, 'GM notes'), 'many');
      await rowsOf(page).last().scrollIntoViewIfNeeded();
      await checked(page, sheet(page, 'GM notes'), 'many-end');
      await rowsOf(page).first().click();
      await expect(sheet(page, 'Notes').getByRole('textbox')).toHaveValue(/^Nobody in the taproom/);
      await checked(page, sheet(page, 'Notes'), 'place-long');
    });

    // Purpose: a read that fails says so in the grey band, its Try again across the row.
    test('the list can’t be read', async ({ page }) => {
      await openList(page, '&gmNotes=unread');
      const popUp = sheet(page, 'GM notes');
      await expect(popUp.getByRole('alert')).toHaveText("Couldn't load your notes. Check your connection and try again.");
      await fillsTheRow(popUp, 1);
      await checked(page, popUp, 'unread');
    });

    // Purpose: from the Caller tile: an empty page, then a save that fails, with its Try again across the row.
    test('a save that fails', async ({ page }) => {
      await openPlace(page, '&notes=fail');
      const popUp = sheet(page, 'Notes');
      await popUp.getByRole('textbox').fill('');
      await checked(page, popUp, 'place-empty');
      await popUp.getByRole('textbox').fill('The ferryman lied about the ledger.');
      await expect(popUp.getByRole('alert')).toHaveText("Couldn't save. What you typed is kept here.");
      await fillsTheRow(popUp, 1);
      await checked(page, popUp, 'place-failed');
    });

    // Purpose: notes changed on another device: the two answers are equal halves of the row.
    test('notes changed somewhere else', async ({ page }) => {
      await openPlace(page, '&notes=elsewhere');
      const popUp = sheet(page, 'Notes');
      await popUp.getByRole('textbox').fill('The ferryman lied about the ledger.');
      await expect(popUp.getByRole('alert')).toHaveText('These notes changed somewhere else since. Which ones stay?');
      await fillsTheRow(popUp, 2);
      await checked(page, popUp, 'place-changed');
    });

    // Purpose: a full page says so beside the ✕.
    test('a full page', async ({ page }) => {
      await openPlace(page, '');
      const popUp = sheet(page, 'Notes');
      const field = popUp.getByRole('textbox');
      await field.fill('Wet rope. '.repeat(3000).slice(0, Number(await field.getAttribute('maxlength'))));
      await expect(popUp.getByText('The page is full.')).toBeVisible();
      await checked(page, popUp, 'place-full');
    });
  });
}
