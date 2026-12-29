// #2404 (page 106, frame 106-7, approved 2026-12-28; std-21, Francis 2026-12-29: "the 'i' should be immediately next to
// what it explains"), in a real browser. What it checks, in plain words:
//   1. at level up, a class that rolls its powers rolls the next one on the class's own table
//      (?as=player&levelUp=previewroll): the pop-up's title says the list and the level, a power the character has is
//      refused, Done alone fills the foot, the rows are names only (#2402), and the row on the sheet says Roll;
//   2. in each kind of roll table with something to read (level up, creation's powers, creation's languages) the ⓘ stands
//      8 px after the last word of the row's name, on that word's line, 44 px, a tap of its own; the rest of the row, on
//      both sides of the ⓘ, is the row's tap; the same with a long name that wraps.
// At 1180 × 820 and 375 × 812, light and dark. Pictures go into test-results/layout-screens. Every name is invented.
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

const SIZES = [
  { width: 1180, height: 820 },
  { width: 375, height: 812 },
] as const;
/** A tap on the row's number: on a phone the middle of a row can be its ⓘ, after a short name. */
const ON_NUMBER = { position: { x: 20, y: 20 } };
const LONG ='Lamp lore of the Lantern Wardens’ Long Night, as the last issue of the zine writes it';

async function start(page: Page, size: (typeof SIZES)[number], scheme: 'light' | 'dark', url: string) {
  if (scheme === 'dark') await page.addInitScript(() => localStorage.setItem('grimoire.theme', 'dark'));
  await page.setViewportSize(size);
  await page.goto(url);
}

async function checked(page: Page, shot: string) {
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page)).toEqual([]);
  await page.screenshot({ path: `test-results/layout-screens/${shot}.png` });
}

/** The foot holds Done and nothing else: the whole row, 56 px. */
async function doneAlone(picker: Locator) {
  const foot = await picker.locator('.dialog__actions').evaluate((el) => {
    const inner = getComputedStyle(el);
    const button = el.querySelector('button')!.getBoundingClientRect();
    return { words: el.textContent, height: button.height, spare: el.clientWidth - parseFloat(inner.paddingLeft) - parseFloat(inner.paddingRight) - button.width };
  });
  expect(foot).toMatchObject({ words: 'Done', height: 56 });
  expect(Math.abs(foot.spare)).toBeLessThanOrEqual(1);
}

/** Names only: a row's one line under its name says why it can't be taken; every other row's name is in its middle, 44 px or more. */
async function namesOnly(table: Locator, lines: string[]) {
  await expect(table.locator('.option-row__summary')).toHaveText(lines);
  const off = await table.locator('.option-row').evaluateAll((rows) =>
    rows
      .filter((row) => !row.querySelector('.option-row__summary'))
      .map((row) => {
        const box = row.getBoundingClientRect();
        const name = row.querySelector('.option-row__name')!.getBoundingClientRect();
        return { name: row.textContent, off: Math.round((name.top + name.bottom) / 2 - (box.top + box.bottom) / 2), height: box.height };
      }),
  );
  expect(off.length).toBeGreaterThan(3);
  expect(off.filter((row) => Math.abs(row.off) > 1 || row.height < 44)).toEqual([]);
}

/** Where a row's ⓘ stands against its name's last word, and whose tap each side of it is. */
async function infoPlace(row: Locator) {
  return row.evaluate((el) => {
    // The middle of the scroll, clear of the pop-up's foot, which stays in view over the rows.
    el.scrollIntoView({ block: 'center' });
    const range = document.createRange();
    const words = document.createTreeWalker(el.querySelector('.option-row__name')!, NodeFilter.SHOW_TEXT);
    const lines: DOMRect[] = [];
    for (let node = words.nextNode(); node; node = words.nextNode()) {
      range.selectNodeContents(node);
      lines.push(...range.getClientRects());
    }
    const last = lines.reduce((a, b) => (b.bottom > a.bottom + 1 || (Math.abs(b.bottom - a.bottom) <= 1 && b.right > a.right) ? b : a));
    const info = el.querySelector('.option-row__info')!;
    const tap = info.getBoundingClientRect();
    const sign = info.querySelector('svg')!.getBoundingClientRect();
    const box = el.getBoundingClientRect();
    const middle = (r: DOMRect) => (r.top + r.bottom) / 2;
    const at = (x: number, y: number) => document.elementFromPoint(x, y)?.closest('button')?.className;
    return {
      lines: new Set(lines.map((l) => Math.round(l.top))).size,
      gap: Math.round(sign.left - last.right),
      off: Math.abs(middle(sign) - middle(last)),
      size: [Math.round(tap.width), Math.round(tap.height)],
      inside: tap.right <= box.right + 0.5,
      onInfo: at(sign.left + sign.width / 2, middle(sign)),
      onWords: at(last.left + 4, middle(last)),
      atEnd: at(box.right - 6, box.bottom - 6),
    };
  });
}

async function infosInPlace(table: Locator) {
  const rows = table.locator('.option-row--info');
  const count = await rows.count();
  expect(count, 'rows with an ⓘ').toBeGreaterThan(1);
  // Its first row's name made long on the page itself, so one ⓘ stands after a name of several lines (at 375 px).
  const long = await rows.first().evaluate((el, words) => {
    const walker = document.createTreeWalker(el.querySelector('.option-row__name')!, NodeFilter.SHOW_TEXT);
    const node = walker.nextNode()!;
    const was = node.textContent!;
    node.textContent = words;
    return was;
  }, LONG);
  for (let i = 0; i < count; i++) {
    const place = await infoPlace(rows.nth(i));
    expect(place, `row ${i + 1}`).toMatchObject({ size: [44, 44], inside: true, onInfo: 'option-row__info', onWords: 'option-row__tap', atEnd: 'option-row__tap' });
    expect(Math.abs(place.gap - 8), `row ${i + 1}: ${place.gap} px after its name`).toBeLessThanOrEqual(1);
    expect(place.off, `row ${i + 1}: on its last word's line`).toBeLessThanOrEqual(2);
    if (i === 0 && table.page().viewportSize()!.width === 375) expect(place.lines).toBeGreaterThan(1);
  }
  return () =>
    rows.first().evaluate((el, words) => {
      document.createTreeWalker(el.querySelector('.option-row__name')!, NodeFilter.SHOW_TEXT).nextNode()!.textContent = words;
    }, long);
}

const h1 = (page: Page) => page.getByRole('heading', { level: 1 }).first();
const next = (page: Page) => page.getByRole('button', { name: 'Next', exact: true }).click();

for (const size of SIZES)
  for (const scheme of ['light', 'dark'] as const) {
    const at = `${size.width}, ${scheme}`;
    const shot = `${size.width}-${scheme}`;

    // Purpose (106-7): the level's power is rolled on the class's table, from the row that says Roll to the row that
    // keeps the name; one the character has is refused; the ⓘ opens the power to read, with no button to pick it.
    test(`#2404: level up rolls the next rite on the class's table (${at})`, async ({ page }) => {
      // Six pictures, each with the accessibility check.
      test.slow();
      await start(page, size, scheme, '/layout.html?as=player&new=player&p1=1&levelUp=previewroll');
      await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
      await page.locator('.player-page .level-tile').click();
      const sheet = page.getByRole('dialog', { name: /reaches level 4/ });
      const choice = sheet.getByRole('button', { name: 'Marsh rites, roll' });
      await choice.scrollIntoViewIfNeeded();
      await checked(page, `106-7-level-row-${shot}`);
      await choice.click();
      const picker = page.getByRole('dialog', { name: 'Marsh rites: 1 more at level 4' });
      await doneAlone(picker);
      await namesOnly(picker.locator('.book-tap-table'), ['Already yours: roll again']);
      await checked(page, `106-7-roll-first-${shot}`);
      await picker.getByRole('radio', { name: /^1 Still Water, Already yours/ }).click(ON_NUMBER);
      await expect(page.locator('body > .button-tip')).toContainText('Already yours: roll again.');
      await checked(page, `106-7-already-yours-${shot}`);
      await page.keyboard.press('Escape');
      await expect(page.locator('body > .button-tip')).toHaveCount(0);
      await picker.getByRole('radio', { name: /^4 Fog Hand/ }).click(ON_NUMBER);
      await expect(picker.getByRole('radio', { name: /^4 Fog Hand/ })).toHaveAttribute('aria-checked', 'true');
      await doneAlone(picker);
      await checked(page, `106-7-rolled-${shot}`);
      const back = await infosInPlace(picker.locator('.book-tap-table'));
      await picker.locator('.option-row--info').first().scrollIntoViewIfNeeded();
      await checked(page, `106-7-long-name-${shot}`);
      await back();
      await picker.getByRole('button', { name: 'Dry Boots: read it' }).click();
      const read = page.getByRole('dialog', { name: 'Dry Boots' });
      await expect(read).toBeVisible();
      await expect(read.getByRole('checkbox')).toHaveCount(0);
      await checked(page, `106-7-read-${shot}`);
      await read.getByRole('button', { name: 'Close' }).click();
      await picker.getByRole('button', { name: 'Done' }).click();
      await expect(sheet.getByRole('button', { name: 'Marsh rites: Fog Hand, change' })).toBeVisible();
    });

    // Purpose (std-21): creation's rolled powers keep the ⓘ with the name, on the table of the first roll and the later one.
    test(`#2404: the ⓘ beside the name in creation's powers (${at})`, async ({ page }) => {
      await start(page, size, scheme, '/layout.html?as=new&gear=1&spelllist=1&later=1');
      await page.getByRole('button', { name: /The Fen Muster/ }).click();
      await page.getByRole('button', { name: 'Create your character' }).click();
      await page.getByRole('button', { name: /^Guided/ }).click();
      await expect(h1(page)).toHaveText(/^Scores/);
      await next(page);
      await page.getByRole('checkbox', { name: 'Pick Bog folk' }).click();
      await expect(h1(page)).toHaveText('Class');
      await page.getByRole('checkbox', { name: 'Pick Marsh Chaplain' }).click();
      await expect(h1(page)).not.toHaveText('Class');
      if ((await h1(page).textContent()) === 'Adjust scores') await next(page);
      await page.getByLabel('Name').first().fill('Tam');
      await page.getByRole('button', { name: 'More starting level' }).click();
      await next(page);
      await expect(h1(page)).toHaveText('Magic');
      await expect(page.locator('.toast')).toHaveCount(0, { timeout: 15_000 });
      await page.getByRole('radio', { name: /^4 Fog Hand/ }).first().click(ON_NUMBER);
      await namesOnly(page.locator('.book-tap-table').first(), []);
      for (const table of [0, 1]) {
        const back = await infosInPlace(page.locator('.book-tap-table').nth(table));
        await back();
      }
      await page.locator('.book-tap-table').first().scrollIntoViewIfNeeded();
      await checked(page, `2404-creation-powers-${shot}`);
    });

    // Purpose (std-21): the rolled languages' table does the same, with a row that needs the GM's leave.
    test(`#2404: the ⓘ beside the name in creation's languages (${at})`, async ({ page }) => {
      await start(page, size, scheme, '/layout.html?as=new&creation=full&rolledTongues=1');
      await page.getByRole('button', { name: /The Fen Census/ }).click();
      await page.getByRole('button', { name: 'Create your character' }).click();
      await page.getByRole('button', { name: /^Guided/ }).click();
      await page.getByRole('checkbox', { name: 'Pick Kindred, then calling' }).click();
      await next(page);
      await page.getByLabel('Wit', { exact: true }).fill('10');
      await page.getByLabel('Lore', { exact: true }).fill('13');
      await next(page);
      await page.getByRole('checkbox', { name: 'Pick Stone kin' }).click();
      await expect(h1(page)).toHaveText('Class');
      await page.getByRole('checkbox', { name: 'Pick Reed Witch' }).click();
      await expect(h1(page)).toHaveText('Patron');
      await page.getByRole('button', { name: 'Decide later', exact: true }).click();
      await expect(h1(page)).toHaveText('Adjust scores');
      await next(page);
      await expect(h1(page)).toHaveText('Who they are');
      await page.getByLabel('Name', { exact: true }).fill('Wren');
      await page.getByRole('checkbox').first().click();
      await next(page);
      for (const step of ['First spells', 'Gear']) {
        await expect(h1(page)).toHaveText(step);
        await page.getByRole('button', { name: 'Decide later', exact: true }).click();
      }
      await expect(h1(page)).toHaveText('Languages');
      await expect(page.locator('.toast')).toHaveCount(0, { timeout: 15_000 });
      const table = page.locator('.book-tap-table');
      const back = await infosInPlace(table);
      await back();
      await table.locator('.option-row__tap').nth(1).click(ON_NUMBER);
      await table.scrollIntoViewIfNeeded();
      await checked(page, `2404-languages-${shot}`);
    });
  }
