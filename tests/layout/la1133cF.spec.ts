// #1133 part C, group f (Francis, 2026-12-19, "Take your advice" on the whole list; built without a drawing under
// docs/09-new/visual-reworks-without-drawing.md, approved from these pictures): the place, Player, Pack and Magic sheets
// whose buttons gained their icons (rule 3) or whose explainer lines moved behind an ⓘ (rule 4), in a real browser at
// 1180 px and 375 px, light. What it checks, in plain words:
//   1. Each changed sheet still has nothing past the screen, no target under 44 px and nothing too small
//      (layoutProblems), and no serious accessibility problem.
//   2. The moved line is not on the face, and its ⓘ is drawn (the spell's To cast, the picture-only file, "Whose?").
//   3. The icons stand at the left of their words: each named button's first child is its icon.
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

    // C-23 (the charges roll), C-30 (the wear warning), C-65 (Send to with no character), C-55 (the place card's + Piece
    // and + Picture), C-29 (the notices' Next): sheets no other scene opens, drawn alone (`?la1133c=`).
    test('the charges roll: Save and Cancel with their icons', async ({ page }) => {
      await page.goto('/layout.html?la1133c=charges');
      const dialog = page.getByRole('dialog', { name: /of Wand of reed light$/ });
      await iconFirst(dialog.getByRole('button', { name: 'Save' }));
      await iconFirst(dialog.getByRole('button', { name: 'Cancel' }));
      await settled(page, 'charges');
      await page.screenshot({ path: shot('charges', size.width) });
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page)).toEqual([]);
    });

    test('the wear warning: each way out with its icon', async ({ page }) => {
      await page.goto('/layout.html?la1133c=wear');
      const dialog = page.getByRole('dialog', { name: 'Put on Long pike?' });
      for (const name of ['Stow the Reed shield', 'Swap for the Bog-iron coat', 'Do it anyway', 'Keep things as they are']) await iconFirst(dialog.getByRole('button', { name }));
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

    test('the place card: + Piece and + Picture each with an ⓘ; the piece form’s Add with the plus', async ({ page }) => {
      await page.goto('/layout.html?la1133c=place');
      await expect(page.getByRole('button', { name: '+ Piece' })).toBeVisible();
      await expect(page.getByRole('button', { name: 'One line players will see; show it when you say it.' })).toBeVisible();
      await expect(page.getByRole('button', { name: 'From this device; hidden until you show it.' })).toBeVisible();
      await settled(page, 'place card');
      await page.screenshot({ path: shot('place-card', size.width), fullPage: true });
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page)).toEqual([]);
      await page.getByRole('button', { name: '+ Piece' }).click();
      await iconFirst(page.getByRole('button', { name: 'Add', exact: true }));
      await settled(page, 'piece form');
      await page.screenshot({ path: shot('place-card-piece-form', size.width), fullPage: true });
      expect(await layoutProblems(page)).toEqual([]);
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
      await settled(page, 'pack');
      await page.screenshot({ path: shot('pack-foot', size.width) });
      expect(await layoutProblems(page)).toEqual([]);
    });
  });
}
