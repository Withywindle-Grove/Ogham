// Page 124 (#2635, #2636; approved 2027-01-01), in a real browser. In plain words:
//   * Give a level stops at the highest level of a kindred (124-2a) and at a class's last level (124-2b), in one pop-up
//     with one main button, for two people too;
//   * the player's Experience says the highest level, with no bar and no next figure (124-2c); More on Starting level says
//     the same line;
//   * two rolls for hit points: the line and its ⓘ, in creation (124-3a), for a start at level 3 (124-3S), at level up (124-3b).
// It saves pictures in test-results/layout-screens. Every name is invented (hard rule 2).
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, allOf, layoutProblems } from './checks.ts';
import { timeOption } from './depart.ts';
import { openFullSheetFromMenu } from './fullSheetMenu.ts';
import { openTab } from './playerTabs.ts';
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

  /** Opens Wren's level 4 with a state of `levelStates`. */
  async function levelFour(page: Page, state: string) {
    await open(page, view, `as=player&new=player&p1=1&levelUp=preview&page124=${state}`);
    await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
    await page.locator('.player-page .level-tile').click();
    const sheet = page.getByRole('dialog', { name: /reaches level 4/ });
    await expect(sheet).toBeVisible();
    return sheet;
  }

  // Purpose (#2631; clw-1, clw-2): the row names the count of each spell level, and its pop-up has a group for each.
  test(`new spells by spell level, at level up (${at})`, async ({ page }) => {
    const sheet = await levelFour(page, 'levels');
    await expect(sheet.getByText('2 of level 1 and 1 of level 2, for your book')).toBeVisible();
    await checked(page, '1a', view);
    await sheet.getByRole('button', { name: 'Learn 3 spells, choose' }).click();
    const pop = page.getByRole('dialog', { name: 'Learn 3 spells' });
    await pop.getByRole('checkbox', { name: 'Pick Still water' }).click();
    await expect(pop.getByText('Level 1: pick 2')).toBeVisible();
    await expect(pop.getByText('1 level 1 spell and 1 level 2 spell to go')).toBeVisible();
    await checked(page, '1b', view);
  });

  // Purpose (#2631; clw-2): a spell level with too few left asks for those, and says so.
  test(`a spell level with too few left (${at})`, async ({ page }) => {
    const sheet = await levelFour(page, 'few');
    await sheet.getByRole('button', { name: 'Learn 2 spells, choose' }).click();
    const pop = page.getByRole('dialog', { name: 'Learn 2 spells' });
    await pop.getByRole('checkbox', { name: 'Pick Still water' }).click();
    await expect(pop.getByText('Only 1 spell of this level is left. Your class gets 2.')).toBeVisible();
    await checked(page, '1S', view);
  });

  // Purpose (#2631; clw-2): a spell level with nothing left to learn says so, and the other level keeps its pick.
  test(`a spell level all in the book (${at})`, async ({ page }) => {
    const sheet = await levelFour(page, 'yours');
    await sheet.getByRole('button', { name: /^Learn a spell, choose/ }).click();
    const pop = page.getByRole('dialog', { name: 'Learn a spell' });
    await expect(pop.getByText('Every spell at this level is already yours.')).toBeVisible();
    await expect(pop.getByText('Level 2: pick 1')).toBeVisible();
    await checked(page, '1S-all-yours', view);
  });

  // Purpose (#2641; clw-7): a picked power that grows is named with its figure and its new words.
  test(`a power that grows (${at})`, async ({ page }) => {
    const sheet = await levelFour(page, 'power');
    const words = sheet.getByText('The hum now stills a whole pool.');
    await words.evaluate((e) => e.scrollIntoView({ block: 'center' }));
    await expect(words).toBeVisible();
    await expect(sheet.getByText('1 → 2 a day')).toBeVisible();
    await checked(page, '4a-power', view);
  });

  // Purpose (#2641; clw-7): each thing that the level changes is named with its old and new figure, or its new words.
  test(`what a level changes (${at})`, async ({ page }) => {
    const sheet = await levelFour(page, 'more');
    await expect(sheet.getByText('0 → 1 a day')).toBeVisible();
    await expect(sheet.getByText('Your reeds now hold a rope, a rail or a branch.')).toBeVisible();
    await expect(sheet.getByRole('row', { name: /Armour class 13 14/ })).toBeVisible();
    await expect(sheet.getByRole('row', { name: /Spells a day, Ring.2 0 1/ })).toBeVisible();
    await checked(page, '4a', view);
    await sheet.getByText('Reed hands').evaluate((e) => e.scrollIntoView({ block: 'center' }));
    await checked(page, '4a-abilities', view);
  });

  // Purpose (#2641; clw-7): the first prayers are New, and the figure says prayers.
  test(`the first prayers (${at})`, async ({ page }) => {
    const sheet = await levelFour(page, 'prays');
    await expect(sheet.getByText('You pray at dawn, from this level on.')).toBeVisible();
    await expect(sheet.getByRole('row', { name: /Prayers a day, level.1 0 1/ })).toBeVisible();
    await checked(page, '4a-prayers', view);
  });

  // Purpose (#2641; clw-8): the challenge stands first, and Confirm stays.
  test(`a challenge (${at})`, async ({ page }) => {
    const sheet = await levelFour(page, 'challenge');
    await expect(sheet.getByRole('region', { name: 'A challenge' })).toContainText('Only four wardens hold a great lantern at one time.');
    await expect(sheet.getByRole('button', { name: 'Confirm level 4' })).toBeVisible();
    await checked(page, '4b', view);
  });

  for (const [name, state, lines] of [
    ['5a', 'spells', ['10, with nothing worn','Picked: Reed whisper, Mire grip', 'Rolled: Damp wick', 'Rolled: Hum of the causeway']],
    ['5S', 'owed', ['From the class: Glimmer', 'Not picked yet, to finish', 'Not rolled yet, to finish']],
  ] as const) {
    // Purpose (#2644; clw-9): the GM reads the armour class and each spell before Approve, and what still waits.
    test(`the approval card's spells ${name} (${at})`, async ({ page }) => {
      await open(page, view, `as=gm&gmWaiting=1&page124=${state}`);
      await page.getByRole('button', { name: /The Fen Reckoning/ }).click();
      await openTab(page, 'Players');
      const card = page.getByRole('group', { name: /^New character waiting/ });
      for (const line of lines) await expect(card.locator('.review__line', { hasText: line }).first()).toBeVisible();
      // The new rows in the middle: the phone's bar at the foot covers the last of the page.
      await card.getByText('First spells', { exact: true }).first().evaluate((e) => e.scrollIntoView({ block: 'center' }));
      await checked(page, name, view);
      if (name !== '5a') return;
      // Send back: the two parts to read only have no tick.
      await card.getByRole('button', { name: /^Send back/ }).click();
      const ticks = card.getByRole('group', { name: 'What needs work (optional)' });
      await ticks.evaluate((e) => e.scrollIntoView({ block: 'center' }));
      await expect(ticks.getByRole('button', { name: 'Hit points' })).toBeVisible();
      await expect(ticks.getByRole('button', { name: /Armour class|First spells/ })).toHaveCount(0);
      await checked(page, '5a-send-back', view);
    });
  }

  /** Guided creation to the step of this name: the kindred, the class and the starting level picked, the rest put off. */
  async function create(page: Page, flags: string, { klass, level = 1, stop }: { klass: string; level?: number; stop: RegExp }) {
    await open(page, view, `as=new&creation=full&page124=${flags}`);
    const h1 = page.getByRole('heading', { level: 1 }).first();
    const pick = (name: string) => page.getByRole('checkbox', { name: `Pick ${name}`, exact: true }).click();
    const next = () => page.getByRole('button', { name: 'Next', exact: true }).click();
    await page.getByRole('button', { name: /The Fen Census/ }).click();
    await page.getByRole('button', { name: 'Create your character', exact: true }).click();
    await page.getByRole('button', { name: /^Guided/ }).click();
    await pick('Kindred, then calling');
    await next();
    await expect(h1).toHaveText('Scores');
    for (const box of await allOf(page.locator('.creation-step input[inputmode=numeric]'), { atLeast: 6 })) await box.fill('13');
    await next();
    await pick('Stone kin');
    await pick(klass);
    for (let steps = 0; steps < 20; steps++) {
      const title = await h1.textContent();
      if (stop.test(title ?? '')) return;
      if (/^Who/.test(title ?? '')) {
        for (let n = 1; n < level; n++) await page.getByRole('button', { name: 'More starting level' }).click();
        await page.getByLabel('Name', { exact: true }).fill('Tam');
        await pick('Reed');
      }
      const later = page.getByRole('button', { name: 'Decide later', exact: true });
      if (title === 'Languages') for (const box of await allOf(page.getByRole('checkbox', { name: /^Pick / }), { atLeast: 0 })) await box.click();
      await ((await later.count()) > 0 ? later.click() : next());
      await expect(h1).not.toHaveText(title ?? '');
    }
    throw new Error(`No step is named ${stop}`);
  }

  // Purpose (#2631; clw-1): in creation above level 1 the spells of each spell level are one count.
  test(`first spells by spell level, in creation (${at})`, async ({ page }) => {
    await create(page, 'levels', { klass: 'Reed Witch', level: 3, stop: /spells/i });
    await expect(page.getByText('Level 1: pick 3')).toBeVisible();
    await expect(page.getByText('Level 2: pick 1')).toBeVisible();
    await checked(page, '1c', view);
    await page.getByText('Level 2: pick 1').evaluate((e) => e.scrollIntoView({ block: 'start' }));
    await checked(page, '1c-level-2', view);
  });

  // Purpose (#2654; clw-10, clw-11): a class that is a kindred starts at the kindred's usual figures, and the review
  // names the two once.
  test(`a class that is a kindred: Details and the review (${at})`, async ({ page }) => {
    await create(page, 'kin,ascending', { klass: 'Stone kin (kindred-class)', stop: /^Details/ });
    await expect(page.getByRole('group', { name: 'Age, Height, Weight' })).toBeVisible();
    await checked(page, '6', view);
    await page.getByRole('button', { name: 'Next', exact: true }).click();
    await expect(page.getByText('Stone kin, level 1')).toBeVisible();
    await page.getByText('Derived values', { exact: true }).click();
    await expect(page.getByRole('button', { name: /^Attack \+1/ })).toBeVisible();
    await expect(page.getByText('THAC0')).toHaveCount(0);
    await checked(page, '7-review', view);
  });

  // Purpose (#2644; clw-9): the player's own review says the spells in the GM's words, and what still waits.
  test(`the player's review of the spells (${at})`, async ({ page }) => {
    await create(page, 'levels', { klass: 'Reed Witch', stop: /^Tam$/ });
    const given = page.getByText('From the class:');
    await given.evaluate((e) => e.scrollIntoView({ block: 'center' }));
    await expect(given).toBeVisible();
    await checked(page, '5-player-review', view);
  });

  // Purpose (#2644; clw-9): sent back, the player reads the armour class and the spells the GM read.
  test(`the sent-back review's spells (${at})`, async ({ page }) => {
    await open(page, view, 'as=new&creation=full&page124=sentback');
    await page.getByRole('button', { name: /The Fen Census/ }).click();
    await page.getByRole('button', { name: 'Open Tam' }).click();
    const spells = page.getByText('with nothing worn').first();
    await spells.evaluate((e) => e.scrollIntoView({ block: 'center' }));
    await expect(spells).toBeVisible();
    await checked(page, '5-sent-back', view);
  });

  // Purpose (#2657; clw-11): a class of powers learns what its pack calls them.
  test(`the pack's word for powers (${at})`, async ({ page }) => {
    const sheet = await levelFour(page, 'powers');
    await expect(sheet.getByText('Learn 2 mental powers', { exact: true })).toBeVisible();
    await checked(page, '7-powers', view);
  });

  // Purpose (#2657; clw-11): a level given and not taken stops the gift, and says whose.
  test(`a level given and not taken (${at})`, async ({ page }) => {
    await open(page, view, 'as=gm&givexp=1&page124=given');
    await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).first().click();
    await timeOption(page, 'Grant XP');
    const give = page.getByRole('dialog', { name: 'Give XP or a level' });
    await give.getByRole('button', { name: 'A level' }).click();
    await give.getByLabel('Why', { exact: true }).fill('A milestone');
    await give.getByRole('button', { name: 'Give a level to 3' }).click();
    await expect(page.getByText(/^Odo has not taken level \d+ yet\.$/)).toBeVisible();
    await checked(page, '7-not-taken', view);
  });

  // Purpose (#2657; clw-11): with every point spent the Expertise heading asks for nothing.
  test(`Expertise with every point spent (${at})`, async ({ page }) => {
    await page.setViewportSize({ width: view.width, height: view.height });
    await page.goto(`/gallery.html?theme=${view.scheme}`);
    const step = page.locator('#creation-shell .creation-step').filter({ has: page.locator('.expertise__list') }).first();
    await step.locator('.expertise-row .stepper__step').nth(1).click();
    await expect(step.getByText('3 points', { exact: true })).toBeVisible();
    await expect(step.getByText('3 of 3 spent')).toBeVisible();
    await step.screenshot({ path: `test-results/layout-screens/124-7-expertise-${view.width}-${view.scheme}.png` });
  });

  // Purpose (#2657; clw-11): several growths stand in one line, a semicolon between them.
  test(`two growths in Details (${at})`, async ({ page }) => {
    await open(page, view, 'as=player&new=player&p1=1&page124=growths');
    await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
    await page.getByRole('button', { name: 'Character', exact: true }).click();
    await page.getByRole('button', { name: 'Details', exact: true }).click();
    const book = page.getByRole('dialog', { name: 'Details' });
    await book.getByRole('button', { name: 'Growth', exact: true }).click();
    const line = book.getByText('Moss on the brow; Reeds in the hair, above the ears').first();
    await line.scrollIntoViewIfNeeded();
    await expect(line).toBeVisible();
    await checked(page, '7-growths', view);
  });

  // Purpose (#2657; clw-11): the Player tab's short line with the option to roll high stays on one line, on a phone too.
  test(`the Player tab's line with the option to roll high is one line (${at})`, async ({ page }) => {
    await open(page, view, 'as=player&new=player&p1=1&page124=rollhigh');
    await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
    const line = page.getByText("d20 + modifier, your GM's number");
    await line.evaluate((e) => e.scrollIntoView({ block: 'center' }));
    await expect(line).toBeVisible();
    const tops = await line.evaluate((e) => {
      const range = document.createRange();
      return [...e.childNodes].filter((n) => n.nodeType === Node.TEXT_NODE).flatMap((n) => {
        range.selectNodeContents(n);
        return [...range.getClientRects()].map((r) => Math.round(r.top));
      });
    });
    expect(new Set(tops).size, 'lines of text').toBe(1);
    await checked(page, '7-player-tab', view);
  });

  // Purpose (#2657; clw-11): with the option to roll high, the line at the scores says so.
  test(`the scores' line with the option to roll high (${at})`, async ({ page }) => {
    await open(page, view, 'as=player&full=1&page124=rollhigh');
    await page.getByRole('button', { name: /The Fen Ledger/ }).click();
    await openFullSheetFromMenu(page);
    const line = page.getByText('Roll d20 and add the modifier for your score. Your GM says the number to reach.');
    await line.scrollIntoViewIfNeeded();
    await expect(line).toBeVisible();
    await checked(page, '7-scores', view);
  });
}
