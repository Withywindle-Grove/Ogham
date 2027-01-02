// Page 124 (#2635, #2636; approved 2027-01-01), in a real browser. In plain words:
//   * Give a level stops at the highest level of a kindred (124-2a) and at a class's last level (124-2b), in one pop-up
//     with one main button, for two people too;
//   * the player's Experience says the highest level, with no bar and no next figure (124-2c); More on Starting level says
//     the same line;
//   * two rolls for hit points: the line and its ⓘ, in creation (124-3a), for a start at level 3 (124-3S), at level up (124-3b).
// It saves pictures in test-results/layout-screens. Every name is invented (hard rule 2).
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';
import { timeOption } from './depart.ts';
import { openFullSheetFromMenu } from './fullSheetMenu.ts';
import { wrapProblems } from './wrapChecks.ts';

const VIEWS = [
  { width: 1180, height: 820, scheme: 'light' },
  { width: 1180, height: 820, scheme: 'dark' },
  { width: 375, height: 812, scheme: 'light' },
] as const;
type View = (typeof VIEWS)[number];

async function open(page: Page, view: View, query: string) {
  if (view.scheme === 'dark') await page.addInitScript(() => localStorage.setItem('grimoire.theme', 'dark'));
  await page.setViewportSize({ width: view.width, height: view.height });
  await page.goto(`/layout.html?${query}`);
}

async function checked(page: Page, name: string, view: View) {
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: `test-results/layout-screens/124-${name}-${view.width}-${view.scheme}.png` });
  // The page behind a pop-up is cut by it: only the words of the pop-up, or of the page with none, are measured.
  if ((await page.getByRole('dialog').count()) === 0) expect(await wrapProblems(page)).toEqual([]);
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page)).toEqual([]);
}

for (const view of VIEWS) {
  const at = `${view.width}, ${view.scheme}`;
  for (const [name, flags, title, words, buttons] of [
    ['2a', 'page124=kindred', 'Odo is at the highest level', 'Level 8 is the highest for a Bog folk Lantern Warden.', ['Give it anyway', 'Leave Odo out']],
    ['2a-two', 'page124=kindred&two=1', /^Wren.* and Odo are at the highest level$/, 'Odo: Level 8 is the highest for a Bog folk Lantern Warden.', ['Give it anyway', 'Leave them out']],
    ['2b', 'page124=last', 'Odo is at the highest level', 'Level 12 is the highest for a Lantern Warden.', ['Leave Odo out']],
  ] as const) {
    // Purpose (clw-3, clw-4): the GM reads who is at the highest level, and why, before a level is given.
    test(`Give a level at the highest level ${name} (${at})`, async ({ page }) => {
      await open(page, view, `as=gm&givexp=1&${flags}`);
      await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).first().click();
      await timeOption(page, 'Grant XP');
      const give = page.getByRole('dialog', { name: 'Give XP or a level' });
      await expect(give.getByText(/^Wren.*, Odo, Sister Hale/)).toBeVisible();
      await give.getByRole('button', { name: 'A level' }).click();
      await give.getByLabel('Why', { exact: true }).fill('A milestone');
      await give.getByRole('button', { name: 'Give a level to 3' }).click();
      const pop = page.getByRole('dialog', { name: title });
      await expect(pop.getByText(words)).toBeVisible();
      expect(await pop.locator('.dialog__actions button').allTextContents()).toEqual(buttons);
      expect(await pop.locator('.button-primary').count()).toBe(1);
      await checked(page, name, view);
    });
  }

  // Purpose (clw-5): at the highest level Experience says so, with no next figure; the level tile has no bar.
  test(`Experience at the highest level (${at})`, async ({ page }) => {
    await open(page, view, 'as=player&new=player&p1=1&partyXp=1&page124=kindred');
    await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
    const tile = page.locator('.player-page .level-tile');
    await expect(tile).toContainText('130,000');
    await tile.click();
    const pop = page.getByRole('dialog', { name: 'Experience' });
    await expect(pop.getByText('Level 8 is the highest for a Bog folk Lantern Warden.')).toBeVisible();
    await expect(pop.locator('.experience__figure')).toHaveText('130,000');
    await checked(page, '2c', view);
  });

  // Purpose (clw-5): the full sheet's Level row shows the experience alone at the highest level: no next figure, no bar.
  test(`the full sheet at the highest level (${at})`, async ({ page }) => {
    await open(page, view, 'as=player&full=1&page124=kindred');
    await page.getByRole('button', { name: /The Fen Ledger/ }).click();
    await openFullSheetFromMenu(page);
    const level = page.getByRole('region', { name: 'Level' });
    await expect(level).toContainText('130,000');
    await expect(level).not.toContainText(' of ');
    expect(await level.locator('.advancement__bar').count()).toBe(0);
    await level.scrollIntoViewIfNeeded();
    await checked(page, '2c-full-sheet', view);
  });

  // Purpose (clw-6): at level up the line asks for two rolls, and its ⓘ opens the trait's own words.
  test(`two rolls at level up (${at})`, async ({ page }) => {
    await open(page, view, 'as=player&new=player&p1=1&levelUp=preview&page124=twice');
    await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
    await page.locator('.player-page .level-tile').click();
    const sheet = page.getByRole('dialog', { name: /reaches level 4/ });
    await expect(sheet.getByText('Roll d8 twice for hit points and enter the better roll.')).toBeVisible();
    await checked(page, '3b', view);
    await sheet.getByRole('button', { name: 'Roll each hit die twice. The better roll counts.' }).click();
    await expect(page.getByRole('dialog', { name: 'Marsh-born' })).toBeVisible();
  });

  // Purpose (clw-6, clw-5): creation's line for one level and for three; More stops at the highest level, here the class's
  // last, as this campaign lifts the limits of the kindreds.
  test(`two rolls in creation, and the highest starting level (${at})`, async ({ page }) => {
    await open(page, view, 'as=new&creation=full&page124=twice');
    const h1 = page.getByRole('heading', { level: 1 }).first();
    const pick = (name: string) => page.getByRole('checkbox', { name: `Pick ${name}`, exact: true }).click();
    const next = () => page.getByRole('button', { name: 'Next', exact: true }).click();
    await page.getByRole('button', { name: /The Fen Census/ }).click();
    await page.getByRole('button', { name: 'Create your character', exact: true }).click();
    await page.getByRole('button', { name: /^Guided/ }).click();
    await pick('Kindred, then calling');
    await next();
    await expect(h1).toHaveText('Scores');
    await next();
    await pick('Bog folk');
    await pick('Lantern Warden');
    await expect(h1).toHaveText('Adjust scores');
    await next();
    await expect(h1).toHaveText('Who they are');
    await expect(page.getByText('Roll 1d8 twice for hit points and enter the better roll.')).toBeVisible();
    await checked(page, '3a', view);
    const more = page.getByRole('button', { name: 'More starting level' });
    await more.click();
    await more.click();
    await expect(page.getByText('Roll 1d8 twice for each of 3 levels. Add the better rolls and enter the sum.')).toBeVisible();
    await checked(page, '3S', view);
    for (let n = 3; n < 13; n++) await more.click();
    await expect(page.getByText('Level 12 is the highest for a Lantern Warden.')).toBeVisible();
    await checked(page, '2c-creation', view);
  });
}
