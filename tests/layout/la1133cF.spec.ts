// #1133 part C, group f (Francis, 2026-12-19, "Take your advice" on the whole list; built without a drawing under
// docs/09-new/visual-reworks-without-drawing.md, approved from these pictures): the place, Player, Pack and Magic sheets
// whose buttons gained their icons (rule 3) or whose explainer lines moved behind an ⓘ (rule 4), in a real browser at
// 1180 px and 375 px, light. What it checks, in plain words:
//   1. Each changed sheet still has nothing past the screen, no target under 44 px and nothing too small
//      (layoutProblems), and no serious accessibility problem.
//   2. The moved line is not on the face, and its ⓘ is drawn (the spell's To cast, the picture-only file, "Whose?").
//   3. The icons stand at the left of their words: each named button's first child is its icon.
//   4. A foot's pair (or more) given icons is one button group: one height, one width, 44 px or more (Even rows).
// Named pictures go to test-results/layout-screens as 1133c-f-<screen>-<width>-light.png for Francis.
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems, waitForSettled } from './checks.ts';
import { openDepartWhere } from './depart.ts';
import { openTab } from './playerTabs.ts';

const SIZES = [
  { name: 'tablet', width: 1180, height: 820 },
  { name: 'phone', width: 375, height: 812 },
] as const;

const shot = (screen: string, width: number) => `test-results/layout-screens/1133c-f-${screen}-${width}-light.png`;

/** The button's icon is its first child, at the left of its words. */
async function iconFirst(button: Locator) {
  await expect(button).toBeVisible();
  expect(await button.evaluate((el) => el.firstElementChild?.tagName.toLowerCase()), 'its icon comes first').toBe('svg');
}

/** A foot's button group (la-4; #1133 rule 3): its buttons one height and one width, side by side or as the list, one
 * under another (the `even` rows). */
async function oneGroup(group: Locator) {
  await expect(group).toBeVisible();
  const boxes = await group.evaluate((g) => [...g.children].map((b) => b.getBoundingClientRect()).map((r) => ({ width: r.width, height: r.height })));
  expect(boxes.length, 'two or more buttons').toBeGreaterThanOrEqual(2);
  for (const b of boxes) {
    expect(Math.abs(b.width - boxes[0]!.width), 'one width').toBeLessThanOrEqual(1);
    expect(Math.abs(b.height - boxes[0]!.height), 'one height, side by side or as the list').toBeLessThanOrEqual(1);
    expect(b.height, '44 px or more').toBeGreaterThanOrEqual(44);
  }
}

/** The player's Player tab in the layout page's campaign (as player-popups.spec.ts opens it). */
async function openPlayer(page: Page) {
  await page.goto('/layout.html?as=player&p1=1');
  await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
  await expect(page.getByRole('region', { name: 'Vitals' })).toBeVisible();
  await expect(page.getByText('Opening…')).toHaveCount(0);
}

async function settled(page: Page, what: string) {
  await page.evaluate(() => document.fonts.ready);
  await waitForSettled(page, what);
}

for (const size of SIZES) {
  test.describe(`#1133 C, group f (${size.name}, light)`, () => {
    test.use({ viewport: { width: size.width, height: size.height }, colorScheme: 'light', reducedMotion: 'reduce' });

    // C-75: the spell's To cast Notice keeps "To cast"; "Once cast, it leaves your memory." is behind an ⓘ.
    test('the spell sheet: To cast with its ⓘ', async ({ page }) => {
      await page.goto('/layout.html?as=player&magic=1&embers=arcane&spellSheet=1');
      await page.getByRole('button', { name: /The Drowned Marches/ }).click();
      await openTab(page, 'Magic');
      await page.getByRole('button', { name: /^Mire grip, / }).click();
      const sheet = page.getByRole('dialog', { name: 'Mire grip' });
      await settled(page, 'spell sheet');
      const notice = sheet.getByRole('note');
      await expect(notice).toContainText('To cast: Speak the words aloud');
      await expect(notice).not.toContainText('leaves your memory');
      await expect(notice.getByRole('button', { name: 'Once cast, it leaves your memory.' })).toBeVisible();
      await page.screenshot({ path: shot('spell-sheet', size.width) });
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page)).toEqual([]);
    });

    // C-58: a picked file with no grid: its line behind an ⓘ; the two buttons keep their icons.
    test('a map file with no grid: the line behind an ⓘ', async ({ page }) => {
      await page.goto('/layout.html?mapParts=levelFilePicture');
      const dialog = page.getByRole('dialog');
      await expect(dialog.getByText('This file has no grid')).toBeVisible();
      await expect(dialog.getByText(/It is a picture only/)).toHaveCount(0);
      await expect(dialog.getByRole('button', { name: /^It is a picture only/ })).toBeVisible();
      await settled(page, 'no grid');
      await page.screenshot({ path: shot('level-file-picture', size.width) });
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page)).toEqual([]);
    });

    // C-22: the map a place wants: + Map with the easel.
    test('the map wanted: + Map with the easel', async ({ page }) => {
      await page.goto('/layout.html?mapParts=wanted');
      await iconFirst(page.getByRole('button', { name: '+ Map' }));
      await settled(page, 'map wanted');
      await page.screenshot({ path: shot('map-wanted', size.width) });
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page)).toEqual([]);
    });

    // C-19: a way's Yes and No with the tick and the cross.
    test('Move on, a way with an obstacle: Yes and No with their icons', async ({ page }) => {
      await page.goto('/layout.html?moveOn=obstacle');
      const step = page.getByRole('dialog', { name: 'Move on: Rowing to 5. The sea cave' });
      await iconFirst(step.getByRole('button', { name: 'Yes' }));
      await iconFirst(step.getByRole('button', { name: 'No' }));
      await settled(page, 'move on obstacle');
      await page.screenshot({ path: shot('move-on-obstacle', size.width) });
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page)).toEqual([]);
    });

    // C-69: "Whose?" keeps its fact; that it counts toward the caster's limit is behind an ⓘ.
    test('"Whose?": the fact with its ⓘ', async ({ page }) => {
      await page.goto('/layout.html?as=gm&p1=wards');
      await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
      await page.getByRole('button', { name: /^Brannoch Fenward, .*Details$/ }).first().click();
      await page.getByRole('dialog', { name: 'Brannoch Fenward' }).getByRole('button', { name: 'Add a status to Brannoch Fenward' }).click();
      const add = page.getByRole('dialog', { name: 'Add a status to Brannoch Fenward' });
      await add.getByRole('button', { name: 'Add Lamp ward' }).click();
      await expect(add.getByRole('heading', { name: 'Whose?' })).toBeVisible();
      await expect(add.getByText(/counts toward its caster's limit/)).toHaveCount(0);
      await expect(add.getByRole('button', { name: "It counts toward its caster's limit." })).toBeVisible();
      await settled(page, 'whose');
      await page.screenshot({ path: shot('status-whose', size.width) });
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page, '[role="dialog"]')).toEqual([]);
    });

    // C-20: the picker's typed place: Set place with the pin, Back to the list with the back arrow.
    test('a place that is not listed: Set place and Back with their icons', async ({ page }) => {
      const picker = await openDepartWhere(page, 'isle');
      await picker.getByRole('button', { name: /^Other: a place/ }).click();
      await picker.getByRole('textbox', { name: "A place that isn't listed" }).fill('The old sluice');
      await iconFirst(picker.getByRole('button', { name: 'Set place' }));
      await iconFirst(picker.getByRole('button', { name: 'Back to the list' }));
      await oneGroup(picker.locator('.place-pick__actions .button-group'));
      await settled(page, 'typed place');
      await page.screenshot({ path: shot('typed-place', size.width) });
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page)).toEqual([]);
    });

    // C-26: the Hit points pop-up's Set and Cancel with the tick and the cross.
    test('Hit points: Set and Cancel with their icons', async ({ page }) => {
      await openPlayer(page);
      await page.getByRole('button', { name: /^Hit points 11 of 16\. Type a value$/ }).click();
      const dialog = page.getByRole('dialog', { name: 'Hit points' });
      await iconFirst(dialog.getByRole('button', { name: 'Set' }));
      await iconFirst(dialog.getByRole('button', { name: 'Cancel' }));
      await settled(page, 'hit points');
      await page.screenshot({ path: shot('hit-points', size.width) });
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page)).toEqual([]);
    });

    // C-23 (the charges roll), C-30 (the wear warning: the item sheet opens this same card, and no layout state reaches
    // one), C-65 (Send to with no character), C-29 (the notices' Next): sheets no other scene opens, drawn alone
    // (`?la1133c=`). The roll prompt's pair and the wear warning's ways out are one button group with
    // Even rows (#1133 rule 3).
    test('the charges roll: Save and Cancel, one group with their icons', async ({ page }) => {
      await page.goto('/layout.html?la1133c=charges');
      const dialog = page.getByRole('dialog', { name: /of Wand of reed light$/ });
      await iconFirst(dialog.getByRole('button', { name: 'Save' }));
      await iconFirst(dialog.getByRole('button', { name: 'Cancel' }));
      await oneGroup(dialog.locator('.button-group'));
      await settled(page, 'charges');
      await page.screenshot({ path: shot('charges', size.width) });
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page)).toEqual([]);
    });

    test('the wear warning: each way out with its icon, one group', async ({ page }) => {
      await page.goto('/layout.html?la1133c=wear');
      const dialog = page.getByRole('dialog', { name: 'Put on Long pike?' });
      for (const name of ['Stow the Reed shield', 'Swap for the Bog-iron coat', 'Do it anyway', 'Keep things as they are']) await iconFirst(dialog.getByRole('button', { name }));
      await oneGroup(dialog.locator('.button-group'));
      await settled(page, 'wear');
      await page.screenshot({ path: shot('wear-warning', size.width) });
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page)).toEqual([]);
    });

    test('Send to with no character: one sentence', async ({ page }) => {
      await page.goto('/layout.html?la1133c=sendto');
      const dialog = page.getByRole('dialog', { name: 'Send to' });
      await expect(dialog.getByText('No character can take it yet.')).toBeVisible();
      await expect(dialog.getByText(/party stash/)).toHaveCount(0);
      await settled(page, 'send to');
      await page.screenshot({ path: shot('send-to-empty', size.width) });
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page)).toEqual([]);
    });

    // C-21 on the screen that draws it: the GM's place page's + Piece form, its Add with
    // the plus. C-54 and C-55 were already done on the place page (#1133 B), so nothing else of the card is pictured.
    test("the place page's + Piece form: Add with the plus", async ({ page }) => {
      await page.goto('/layout.html?as=gm&placePage=spot&session=running');
      await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
      await expect(page.locator('.place-page__name')).toBeVisible();
      await page.locator('.place-page__foot').getByRole('button', { name: '+ Piece' }).click();
      const end = page.locator('.place-page__form-end');
      await iconFirst(end.getByRole('button', { name: 'Add', exact: true }));
      await iconFirst(end.getByRole('button', { name: 'Cancel' }));
      await settled(page, 'piece form');
      await end.evaluate((e) => e.scrollIntoView({ block: 'center' }));
      await page.screenshot({ path: shot('place-page-piece-form', size.width) });
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page)).toEqual([]);
    });

    // C-24: a status's sheet, the GM's: Step up, Step down and End it now (a status with levels) with their icons, one
    // button group with Even rows; and a lone End it now under the time-left stepper.
    test("a status's sheet: Step up, Step down and End it now with their icons, one group", async ({ page }) => {
      await page.goto('/layout.html?as=gm');
      await page.getByRole('button', { name: /The Drowned Marches/ }).click();
      await openTab(page, 'Scene');
      await page.getByRole('button', { name: /^Ash, .*Bog-sickness/ }).click();
      await page.getByRole('dialog', { name: 'Ash' }).getByRole('button', { name: /^Reeling/ }).click();
      const sheet = page.getByRole('dialog', { name: 'Reeling' });
      for (const name of [/^Step up$/, /^Step down/, /^End it now$/]) await iconFirst(sheet.getByRole('button', { name }));
      await oneGroup(sheet.locator('.status-sheet__actions .button-group'));
      await settled(page, 'status levels');
      await page.screenshot({ path: shot('status-levels', size.width) });
      expect(await layoutProblems(page)).toEqual([]);
      await page.goto('/layout.html?as=gm');
      await page.getByRole('button', { name: /The Drowned Marches/ }).click();
      await openTab(page, 'Scene');
      await page.getByRole('button', { name: /^Ash, .*Bog-sickness/ }).click();
      await page.getByRole('dialog', { name: 'Ash' }).getByRole('button', { name: /^Fen-sight/ }).click();
      const gm = page.getByRole('dialog', { name: 'Fen-sight' });
      await iconFirst(gm.getByRole('button', { name: 'End it now' }));
      await settled(page, 'status end');
      await page.screenshot({ path: shot('status-end', size.width) });
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page, '[role="dialog"]')).toEqual([]);
    });

    // C-25 and C-68: + Status's list (the Custom status row with no line under it), the custom status's Add to {who} and
    // Cancel, one group with their icons.
    test('+ Status: the custom row with no line; Add to and Cancel, one group', async ({ page }) => {
      await page.goto('/layout.html?as=gm');
      await page.getByRole('button', { name: /The Drowned Marches/ }).click();
      await openTab(page, 'Scene');
      await page.getByRole('button', { name: /^Ash, .*Bog-sickness/ }).click();
      await page.getByRole('dialog', { name: 'Ash' }).getByRole('button', { name: 'Add a status to Ash' }).click();
      const add = page.getByRole('dialog', { name: 'Add a status to Ash' });
      await expect(add.getByText('A name, what it does, how long.')).toHaveCount(0);
      // The list's Cancel carries the cross, as the custom step's does.
      await iconFirst(add.getByRole('button', { name: 'Cancel' }));
      await settled(page, 'status list');
      await page.screenshot({ path: shot('status-list', size.width) });
      expect(await layoutProblems(page)).toEqual([]);
      await add.getByRole('button', { name: /Custom status/ }).click();
      await iconFirst(add.getByRole('button', { name: 'Add to Ash' }));
      await iconFirst(add.getByRole('button', { name: 'Cancel' }));
      await oneGroup(add.locator('.dialog__actions .button-group'));
      await settled(page, 'status custom');
      await page.screenshot({ path: shot('status-custom', size.width) });
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page, '[role="dialog"]')).toEqual([]);
    });

    // C-25: a condition whose length is rolled: Back and Add {condition}, one group with their icons.
    test('+ Status, a rolled length: Back and Add, one group', async ({ page }) => {
      await page.goto('/layout.html?as=gm&p1=timed');
      await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
      await page.getByRole('button', { name: /^Brannoch Fenward, .*Details$/ }).first().click();
      await page.getByRole('dialog', { name: 'Brannoch Fenward' }).getByRole('button', { name: 'Add a status to Brannoch Fenward' }).click();
      const add = page.getByRole('dialog', { name: 'Add a status to Brannoch Fenward' });
      await add.getByRole('button', { name: 'Add Mire-sleep' }).click();
      await expect(add.getByRole('heading', { name: 'Mire-sleep on Brannoch Fenward' })).toBeVisible();
      await iconFirst(add.getByRole('button', { name: 'Back', exact: true }));
      await iconFirst(add.getByRole('button', { name: 'Add Mire-sleep' }));
      await oneGroup(add.locator('.dialog__actions .button-group'));
      await settled(page, 'status length');
      await page.screenshot({ path: shot('status-length', size.width) });
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page, '[role="dialog"]')).toEqual([]);
    });

    // C-66: a player's timed status on the Scene (the Player tab's own head opens it in the book's faces, which leave the
    // line out): "Only the GM changes the time left." behind an ⓘ beside the time.
    test("a player's timed status: the time left with its ⓘ", async ({ page }) => {
      await page.goto('/layout.html?as=player&p1=timed');
      await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
      await openTab(page, 'Scene');
      await page.getByRole('button', { name: /^Brannoch Fenward, .*Details$/ }).first().click();
      await page.getByRole('dialog', { name: 'Brannoch Fenward' }).getByRole('button', { name: /^Mire-sleep/ }).click();
      const sheet = page.getByRole('dialog', { name: 'Mire-sleep' });
      await expect(sheet.getByText(/days left/)).toBeVisible();
      await expect(sheet.getByText('Only the GM changes the time left.')).toHaveCount(0);
      await expect(sheet.getByRole('button', { name: 'Only the GM changes the time left.' })).toBeVisible();
      await settled(page, 'time left');
      await page.screenshot({ path: shot('status-time-left', size.width) });
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page, '[role="dialog"]')).toEqual([]);
    });

    // C-69: the cap's ask: what closing does, behind an ⓘ after the count line.
    test("the cap's ask: what closing does behind an ⓘ", async ({ page }) => {
      await page.goto('/layout.html?as=gm&p1=wards');
      await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
      await page.getByRole('button', { name: /^Brannoch Fenward, .*Details$/ }).first().click();
      await page.getByRole('dialog', { name: 'Brannoch Fenward' }).getByRole('button', { name: 'Add a status to Brannoch Fenward' }).click();
      const add = page.getByRole('dialog', { name: 'Add a status to Brannoch Fenward' });
      await add.getByRole('button', { name: 'Add Lamp ward' }).click();
      await add.getByRole('button', { name: /^Brannoch Fenward, Lantern wards: 2 of 2 running/ }).click();
      const ask = page.getByRole('dialog', { name: 'Which ward ends?' });
      await expect(ask.getByText(/Close this and nothing changes/)).toHaveCount(0);
      await expect(ask.getByRole('button', { name: /^Close this and nothing changes/ })).toBeVisible();
      await settled(page, 'cap ask');
      await page.screenshot({ path: shot('cap-ask', size.width) });
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page, '[role="dialog"]')).toEqual([]);
    });

    // C-28: bonus hit points: Back and Take {n}, one group with their icons.
    test('bonus hit points: Back and Take, one group', async ({ page }) => {
      await page.goto('/layout.html?as=player&p1=bonushp');
      await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
      await expect(page.getByText('Opening…')).toHaveCount(0);
      const details = page.getByRole('region', { name: 'Details' });
      const fold = details.getByRole('button', { name: 'Details' });
      await fold.scrollIntoViewIfNeeded();
      if ((await fold.getAttribute('aria-expanded')) !== 'true') await fold.click();
      const tap = details.getByRole('button', { name: /: Bark hide.*\. Open$/ });
      await tap.scrollIntoViewIfNeeded();
      await tap.click();
      await page.getByRole('dialog', { name: 'Bark hide' }).getByRole('button', { name: 'Take bonus hit points' }).click();
      const ask = page.getByRole('dialog', { name: 'Take bonus hit points' });
      await iconFirst(ask.getByRole('button', { name: 'Back', exact: true }));
      await iconFirst(ask.getByRole('button', { name: /^Take \d+ bonus hit points?$/ }));
      await oneGroup(ask.locator('.dialog__actions .button-group'));
      await settled(page, 'bonus take');
      await page.screenshot({ path: shot('bonus-take', size.width) });
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page, '[role="dialog"]')).toEqual([]);
    });

    // C-31 and C-73: Add item's accent with the plus ("Add 1" on a phone, 85-P2). Pack 10b's make sheet replaces C-73's
    // one-off form: a player's sheet keeps who approves it behind the head's ⓘ and its accent has its icon first; the
    // sheet that asks no approval adds at once, and its Add has the plus.
    test("Add item's accent, and the make sheet's ⓘ and accent with their icons", async ({ page }) => {
      await page.goto('/layout.html?as=player&lr7=1&lr8=1');
      await page.getByRole('button', { name: /The Drowned Marches/ }).click();
      await openTab(page, 'Pack');
      await page.getByRole('button', { name: 'Add item' }).click();
      const sheet = page.getByRole('dialog', { name: 'Add item' });
      await sheet.getByLabel('Search items').fill('lantern');
      await sheet.getByRole('button', { name: 'Choose Storm lantern' }).click();
      await iconFirst(sheet.getByRole('button', { name: 'Add 1 Storm lantern' }));
      await settled(page, 'add item');
      await page.screenshot({ path: shot('add-item', size.width) });
      expect(await layoutProblems(page)).toEqual([]);
      await sheet.getByRole('button', { name: /Make an item/ }).click();
      const make = page.getByRole('dialog', { name: 'Make an item' });
      const waits = /^Your GM sees it first\./;
      await expect(make.getByRole('button', { name: waits })).toBeVisible();
      await expect(make.getByText(waits)).toHaveCount(0);
      await iconFirst(make.getByRole('button', { name: 'Send to the GM', exact: true }));
      await settled(page, 'one-off');
      await page.screenshot({ path: shot('one-off', size.width) });
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page, '[role="dialog"]')).toEqual([]);
    });

    test("the make sheet where the GM does not approve: its Add has the plus", async ({ page }) => {
      await page.goto('/layout.html?as=player&lr7=1&lr8=1&noApprove=1');
      await page.getByRole('button', { name: /The Drowned Marches/ }).click();
      await openTab(page, 'Pack');
      await page.getByRole('button', { name: 'Add item' }).click();
      await page.getByRole('dialog', { name: 'Add item' }).getByRole('button', { name: /Make an item/ }).click();
      const make = page.getByRole('dialog', { name: 'Make an item' });
      await iconFirst(make.getByRole('button', { name: 'Add', exact: true }));
      await settled(page, 'gm make');
      await page.screenshot({ path: shot('one-off-gm', size.width) });
      expect(await layoutProblems(page)).toEqual([]);
    });

    // C-61: the place picker with no pack that lists places: the fact kept, how to get places behind an ⓘ.
    test('the place picker with no places: the fact and its ⓘ', async ({ page }) => {
      const picker = await openDepartWhere(page, 'none');
      await expect(picker.getByText("None of this campaign's packs lists places.")).toBeVisible();
      await expect(picker.locator('.place-pick__count').getByRole('button')).toBeVisible();
      await settled(page, 'no places');
      await page.screenshot({ path: shot('picker-no-places', size.width) });
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page, '[role="dialog"]')).toEqual([]);
    });

    // C-19: the caller's ask in Notices: Not now and Move with their icons.
    test("the caller's ask: Not now and Move with their icons", async ({ page }) => {
      test.setTimeout(90_000);
      await page.goto('/layout.html?as=gm&placePage=spot&session=running&ways=1&callerAsk=1');
      await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
      await expect(page.getByText('Opening…')).toHaveCount(0);
      await expect(page.locator('.toast')).toHaveCount(0, { timeout: 15_000 });
      await page.getByRole('button', { name: /^Notices, \d+ waiting$/ }).click();
      const card = page.getByRole('dialog', { name: 'Notices' }).getByRole('region', { name: 'Wren, the caller: move on' });
      await iconFirst(card.getByRole('button', { name: 'Not now' }));
      await iconFirst(card.getByRole('button', { name: 'Move', exact: true }));
      await settled(page, 'caller ask');
      await page.screenshot({ path: shot('caller-ask', size.width) });
      expect(await layoutProblems(page)).toEqual([]);
    });

    // C-60: Move on with no ways on from here: one sentence; "Somewhere else" stays its own row.
    test('Move on with no ways on: one sentence', async ({ page }) => {
      await page.goto('/layout.html?la1133c=moveon-none');
      await expect(page.getByText('No ways on from here in your packs.')).toBeVisible();
      await expect(page.getByText(/Somewhere else takes the party anywhere/)).toHaveCount(0);
      await settled(page, 'move on none');
      await page.screenshot({ path: shot('move-on-none', size.width) });
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page)).toEqual([]);
    });

    test('the notices sheet: Next with its chevron', async ({ page }) => {
      await page.goto('/layout.html?la1133c=notices');
      const dialog = page.getByRole('dialog', { name: 'Notices' });
      await iconFirst(dialog.getByRole('button', { name: 'Next' }));
      await settled(page, 'notices');
      await page.screenshot({ path: shot('notices', size.width) });
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page)).toEqual([]);
    });

    // C-32: the Pack's foot: Add item with the plus.
    test("the Pack's foot: Add item with the plus", async ({ page }) => {
      await openPlayer(page);
      await openTab(page, 'Pack');
      await iconFirst(page.getByRole('button', { name: 'Add item' }));
      // The foot in the middle of the screen, so the phone's picture shows it too.
      await page.locator('.pack__foot').evaluate((e) => e.scrollIntoView({ block: 'center' }));
      await settled(page, 'pack');
      await page.screenshot({ path: shot('pack-foot', size.width) });
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page)).toEqual([]);
    });
  });
}
