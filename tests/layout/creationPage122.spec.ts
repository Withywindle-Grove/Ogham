// Page 122 (#2611, #2678, #2679; approved 2026-12-30), in a real browser on the creation world
// (?as=new&creation=full&page122=<states>). What it checks, in plain words:
//   * with a lifespan, Details has four tiles: one row on a tablet, two and two on one held upright, one under the
//     other on a phone; the − and + of a row stand in one line, and no tile is narrower than what it holds;
//   * a lifespan in a word has no control;
//   * a rare class shows the book's word on a line of its own over the fit line; the line on a second class stands over
//     the classes; the review shows the lifespan once it is stepped.
// It saves pictures in test-results/layout-screens. Every name is invented (hard rule 2).
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';
import { wrapProblems } from './wrapChecks.ts';

const VIEWS = [
  { width: 1180, height: 820, scheme: 'light' },
  { width: 1180, height: 820, scheme: 'dark' },
  { width: 820, height: 1180, scheme: 'light' },
  { width: 375, height: 812, scheme: 'light' },
  { width: 375, height: 812, scheme: 'dark' },
] as const;

const tap = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: true }).click();
const pick = (page: Page, name: string) => page.getByRole('checkbox', { name: `Pick ${name}`, exact: true }).click();
const h1 = (page: Page) => page.getByRole('heading', { level: 1 }).first();

/** Guided creation on the class step, as a stone kin. */
async function toClass(page: Page, states: string) {
  await page.goto(`/layout.html?as=new&creation=full&page122=${states}`);
  await page.getByRole('button', { name: /The Fen Census/ }).click();
  await tap(page, 'Create your character');
  await page.getByRole('button', { name: /^Guided/ }).click();
  await pick(page, 'Kindred, then calling');
  await tap(page, 'Next');
  await expect(h1(page)).toHaveText('Scores');
  await tap(page, 'Next');
  await pick(page, 'Stone kin');
  await expect(page.getByRole('checkbox', { name: 'Pick Lantern Warden', exact: true })).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

/** On from the class step to Details (or the step `end`), as Tam, a Lantern Warden: each step between put off, or passed with a pick. */
async function toDetails(page: Page, end = 'Details') {
  await pick(page, 'Lantern Warden');
  await expect(h1(page)).toHaveText('Adjust scores');
  await tap(page, 'Next');
  await expect(h1(page)).toHaveText('Who they are');
  await page.getByLabel('Name', { exact: true }).fill('Tam');
  await pick(page, 'Reed');
  await tap(page, 'Next');
  for (const step of ['Gear', 'Languages', 'Weapon skills', 'Stone kin backgrounds']) {
    await expect(h1(page)).toHaveText(step);
    if (step === end) return;
    const later = page.getByRole('button', { name: 'Decide later', exact: true });
    if (step === 'Languages') await page.getByRole('checkbox', { name: /^Pick / }).first().click();
    if (await later.count()) await later.click();
    else await tap(page, 'Next');
  }
  await expect(h1(page)).toHaveText('Details');
}

async function checked(page: Page, name: string) {
  await page.evaluate(() => {
    (document.activeElement as HTMLElement | null)?.blur();
    window.scrollTo(0, 0);
  });
  await page.screenshot({ path: `test-results/layout-screens/${name}.png`, fullPage: true });
  expect(await wrapProblems(page)).toEqual([]);
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page)).toEqual([]);
}

/** Each Body tile: its place, where its − stands, and how far its content passes its side. */
const tiles = (page: Page) =>
  page.locator('.physical-row').evaluateAll((rows) =>
    rows.map((row) => {
      const at = row.getBoundingClientRect();
      return { left: Math.round(at.left), top: Math.round(at.top), minus: Math.round(row.querySelector('button')?.getBoundingClientRect().top ?? 0), past: row.scrollWidth - row.clientWidth };
    }),
  );

for (const view of VIEWS) {
  const at = `${view.width}-${view.scheme}`;
  test.describe(`page 122, ${at}`, () => {
    test.use({ colorScheme: view.scheme, viewport: { width: view.width, height: view.height } });

    test(`four Body tiles, and the lifespan on the review (${at})`, async ({ page }) => {
      await toClass(page, 'lifespan');
      await toDetails(page);
      const four = await tiles(page);
      expect(four).toHaveLength(4);
      expect(new Set(four.map((t) => t.left)).size).toBe({ 1180: 4, 820: 2, 375: 1 }[view.width]);
      for (const t of four) {
        expect(t.past).toBeLessThanOrEqual(0);
        expect(four.filter((o) => o.top === t.top).every((o) => o.minus === t.minus)).toBe(true);
      }
      await checked(page, `122-1-lifespan-${at}`);
      await tap(page, 'Raise Lifespan');
      await tap(page, 'Next');
      await expect(page.getByRole('region', { name: 'Details' })).toContainText('102 years');
      await checked(page, `122-S2-review-${at}`);
    });

    test(`a lifespan in a word (${at})`, async ({ page }) => {
      await toClass(page, 'ageless');
      await toDetails(page);
      const tile = page.locator('.physical-row', { hasText: 'Immortal' });
      await expect(tile).toBeVisible();
      await expect(tile.getByRole('button')).toHaveCount(0);
      await checked(page, `122-S1-ageless-${at}`);
    });

    test(`the book’s word and the line on a second class (${at})`, async ({ page }) => {
      await toClass(page, 'rare,two');
      const words = page.locator('.pick-row__word');
      await expect(words).toHaveText(['Occasional', 'Rare']);
      const ink = await page.locator('.pick-row__name').first().evaluate((el) => getComputedStyle(el).color);
      expect(await words.first().evaluate((el) => getComputedStyle(el).color)).toBe(ink);
      const line = page.locator('.second-class-line');
      await expect(line).toHaveText('This kindred has two classes. Pick one here. Keep the second by hand, in Notes.');
      expect((await line.boundingBox())!.y).toBeLessThan((await page.locator('.pick-row').first().boundingBox())!.y);
      await checked(page, `122-2-rare-and-two-${at}`);
    });
  });
}

for (const view of VIEWS.filter((v) => v.width !== 820)) {
  const at = `${view.width}-${view.scheme}`;
  test.describe(`beside page 122, ${at}`, () => {
    test.use({ colorScheme: view.scheme, viewport: { width: view.width, height: view.height } });

    // Purpose: a save that fails on Save and leave says why over the open step, in the pop-up a refusal has (#2653).
    test(`the message when Save and leave can't save (${at})`, async ({ page }) => {
      await toClass(page, 'lifespan&actors=live');
      await toDetails(page);
      await tap(page, 'Raise Lifespan');
      await page.evaluate(() => {
        (window as unknown as { harnessActors?: string }).harnessActors = 'fail';
      });
      await tap(page, 'More');
      await page.getByRole('dialog', { name: 'More' }).getByRole('button', { name: /^Save and leave/ }).click();
      await expect(page.getByText("Your last picks weren't saved. Failed to fetch").first()).toBeVisible();
      await expect(h1(page)).toHaveText('Details');
      await page.screenshot({ path: `test-results/layout-screens/2653-save-failed-${at}.png` });
      expect(await layoutProblems(page)).toEqual([]);
    });

    // Purpose: a background's gear given by Save and leave is told, with Undo, on the page that follows (#2653).
    test(`the gear a background gives, after Save and leave (${at})`, async ({ page }) => {
      await toClass(page, 'lifespan');
      await toDetails(page, 'Stone kin backgrounds');
      await page.getByRole('checkbox', { name: /^Pick .*Rope walker/ }).click();
      await tap(page, 'More');
      await page.getByRole('dialog', { name: 'More' }).getByRole('button', { name: /^Save and leave/ }).click();
      await expect(h1(page)).not.toHaveText('Stone kin backgrounds');
      await expect(page.locator('.toast').getByRole('button', { name: 'Undo' })).toBeVisible();
      await page.screenshot({ path: `test-results/layout-screens/2653-gear-after-leave-${at}.png` });
      expect(await layoutProblems(page)).toEqual([]);
    });

    // Purpose: a lifespan rolled stands on the Player tab's Details, and among the numbers of the sheet's own edit (#2611).
    test(`the lifespan on an approved character (${at})`, async ({ page }) => {
      await page.goto('/layout.html?as=player&new=player&p1=unrolled&lifespan=1');
      await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
      await expect(page.locator('.player-page .level-tile')).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      await page.getByRole('button', { name: 'Character', exact: true }).click();
      await page.getByRole('button', { name: 'Details', exact: true }).click();
      const book = page.getByRole('dialog', { name: 'Details' });
      await book.getByRole('button', { name: 'Lifespan', exact: true }).click();
      await expect(book.getByText('103 years')).toBeVisible();
      await page.screenshot({ path: `test-results/layout-screens/2611-player-lifespan-${at}.png` });
      expect(await layoutProblems(page)).toEqual([]);
    });
  });
}

test.describe('page 122, the optional rule', () => {
  test.use({ viewport: { width: 1180, height: 820 } });
  test('the line for everybody while the rule is on', async ({ page }) => {
    await toClass(page, 'several');
    await expect(page.locator('.second-class-line')).toHaveText('You may have more than one class. Pick one here. Keep the others by hand, in Notes.');
    await checked(page, '122-S3-several-1180-light');
  });
});
