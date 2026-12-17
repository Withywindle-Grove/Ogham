// The book's entries wider on a tablet (spec docs/specs/town-rest.md, piece N, ticket #283; rulings wbp-1 to wbp-3,
// docs/design/rulings/loop5b-wide-book-popup-2026-11-30.md; mockup creation/wide-book-popup.html, frames WB2, WB3 A,
// WB5 and WB6, approved 2026-11-30). A book entry opened as a pop-up (`EntryPanel` as a sheet) outside the Player tab,
// on creation's Patron step (?as=new&creation=full: The Drowned Lamp) and on the Magic tab (?as=player&magic=1: the
// long lantern, with five paragraphs, and Glimmer, with none). Purposes, in plain words:
//   1. On a tablet held sideways (1180 × 820) and upright (820 × 1180), the patron's entry opens in the middle of the
//      screen, across and down, never placed beside its ⓘ, and is between 440 and 720 px wide (WB2, WB3 A).
//   2. On both tablets a text-heavy entry (the long lantern) is centred and 720 px wide, stays inside the screen, and
//      its last words are reached by scrolling inside it (WB2, WB6).
//   3. On both tablets a short entry (Glimmer) is centred, at least 440 px and narrower than 720 (WB3 A).
//   4. On a phone (375 px) the patron's entry and the long lantern are the sheet from the foot, the screen's width, as
//      before (WB5).
//   5. Each of these in dark mode too, and the page's layout and accessibility checks find nothing.
// Every name is invented (hard rule 2).
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { openTab } from './playerTabs.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

type Scheme = 'light' | 'dark';
const TABLETS = [
  { width: 1180, height: 820, way: 'sideways' },
  { width: 820, height: 1180, way: 'upright' },
] as const;

async function open(page: Page, url: string, width: number, height: number, scheme: Scheme) {
  if (scheme === 'dark') await page.addInitScript(() => localStorage.setItem('grimoire.theme', 'dark'));
  await page.setViewportSize({ width, height });
  await page.goto(url);
}

/** Creation's Patron step in the creation world, the Reed Witch's patron listed. */
async function patronStep(page: Page, width: number, height: number, scheme: Scheme) {
  await open(page, '/layout.html?as=new&creation=full', width, height, scheme);
  const h1 = page.getByRole('heading', { level: 1 }).first();
  await page.getByRole('button', { name: /The Fen Census/ }).click();
  await page.getByRole('button', { name: 'Create your character' }).click();
  await page.getByRole('button', { name: /^Guided/ }).click();
  await page.getByRole('checkbox', { name: 'Pick Kindred, then calling' }).click();
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  await page.getByLabel('Wit', { exact: true }).fill('10');
  await page.getByLabel('Lore', { exact: true }).fill('13');
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  await page.getByRole('checkbox', { name: 'Pick Stone kin' }).click();
  await expect(h1).toHaveText('Class');
  await page.getByRole('checkbox', { name: 'Pick Reed Witch' }).click();
  await expect(h1).toHaveText('Patron');
}

async function openPatron(page: Page) {
  await page.getByRole('group', { name: 'Patrons' }).getByRole('button', { name: /The Drowned Lamp/ }).click();
  return page.getByRole('dialog', { name: 'The Drowned Lamp' });
}

/** The Magic tab, with Wren's book of spells. */
async function magicTab(page: Page, width: number, height: number, scheme: Scheme) {
  await open(page, '/layout.html?as=player&magic=1', width, height, scheme);
  await page.getByRole('button', { name: /The Drowned Marches/ }).click();
  await openTab(page, 'Magic');
}

/** A spell's row on the Magic tab (its button's name starts with the spell's), and its entry. */
async function openSpell(page: Page, name: string) {
  await page.getByRole('region', { name: 'Spells', exact: true }).getByRole('button', { name: new RegExp(`^${name}`) }).first().click();
  return page.getByRole('dialog', { name: new RegExp(`^${name}`) });
}

/** The pop-up's box, once its opening has come to rest, and the screen's size. */
async function boxOf(dialog: Locator) {
  await expect(dialog).toBeVisible();
  await dialog.evaluate(() => document.fonts.ready);
  await dialog.evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)));
  return dialog.evaluate((el) => {
    const r = el.getBoundingClientRect();
    return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width, height: r.height, screenWidth: window.innerWidth, screenHeight: window.innerHeight };
  });
}

async function expectCentred(dialog: Locator, what: string) {
  const b = await boxOf(dialog);
  expect(Math.abs((b.left + b.right) / 2 - b.screenWidth / 2), `${what}: its middle across`).toBeLessThanOrEqual(1);
  expect(Math.abs((b.top + b.bottom) / 2 - b.screenHeight / 2), `${what}: its middle down`).toBeLessThanOrEqual(1);
  await expect(dialog, `${what}: never placed beside its button`).not.toHaveClass(/dialog--anchored/);
  await expect(dialog, `${what}: fitted to its content`).toHaveClass(/dialog--centred/);
  return b;
}

async function expectFromTheFoot(dialog: Locator, what: string) {
  const b = await boxOf(dialog);
  expect(Math.abs(b.bottom - b.screenHeight), `${what}: at the foot of the screen`).toBeLessThanOrEqual(1);
  expect(Math.abs(b.width - b.screenWidth), `${what}: the screen's width`).toBeLessThanOrEqual(1);
}

async function expectClean(page: Page) {
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page)).toEqual([]);
}

for (const scheme of ['light', 'dark'] as const) {
  test.describe(scheme, () => {
    for (const { width, height, way } of TABLETS) {
      test(`1. the patron's entry is centred and between 440 and 720 px (${width} × ${height}, ${way}, ${scheme})`, async ({ page }) => {
        await patronStep(page, width, height, scheme);
        const b = await expectCentred(await openPatron(page), "the patron's entry");
        expect(b.width, "the patron's entry: 440 at least").toBeGreaterThanOrEqual(440 - 0.5);
        expect(b.width, "the patron's entry: 720 at most").toBeLessThanOrEqual(720 + 0.5);
        await expectClean(page);
        await page.screenshot({ path: `test-results/layout-screens/wbp-patron-${width}x${height}-${scheme}.png` });
      });

      test(`2. a text-heavy entry is centred, 720 px, inside the screen, its end reached by scrolling (${width} × ${height}, ${way}, ${scheme})`, async ({ page }) => {
        await magicTab(page, width, height, scheme);
        const dialog = await openSpell(page, 'The long lantern');
        const b = await expectCentred(dialog, 'the long lantern');
        expect(Math.abs(b.width - 720), 'the long lantern: 720 px').toBeLessThanOrEqual(0.5);
        expect(b.top, 'the long lantern: inside the screen at the top').toBeGreaterThanOrEqual(0);
        expect(b.bottom, 'the long lantern: inside the screen at the foot').toBeLessThanOrEqual(b.screenHeight);
        await page.screenshot({ path: `test-results/layout-screens/wbp-long-${width}x${height}-${scheme}.png` });
        const last = dialog.getByText(/^Old reed-cutters say/);
        await last.scrollIntoViewIfNeeded();
        await expect(last, 'its last words, reached inside it').toBeInViewport();
        await expectClean(page);
      });

      test(`3. a short entry is centred, 440 px at least and narrower than 720 (${width} × ${height}, ${way}, ${scheme})`, async ({ page }) => {
        await magicTab(page, width, height, scheme);
        const b = await expectCentred(await openSpell(page, 'Glimmer'), 'Glimmer');
        expect(b.width, 'Glimmer: 440 at least').toBeGreaterThanOrEqual(440 - 0.5);
        expect(b.width, 'Glimmer: narrower than 720').toBeLessThan(720);
        await expectClean(page);
      });
    }

    test(`4. on a phone the entries are the sheet from the foot, the screen's width (375 px, ${scheme})`, async ({ page }) => {
      await patronStep(page, 375, 812, scheme);
      const patron = await openPatron(page);
      await expectFromTheFoot(patron, "the patron's entry");
      await expectClean(page);
      await patron.getByRole('button', { name: 'Close', exact: true }).click();
      await expect(patron).toHaveCount(0);

      await magicTab(page, 375, 812, scheme);
      await expectFromTheFoot(await openSpell(page, 'The long lantern'), 'the long lantern');
      await expectClean(page);
    });
  });
}
