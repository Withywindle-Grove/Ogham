// A missing spell list (#2575; drawing approved by Francis 2026-12-30, tablet and phone). The world is layout.html's
// ?magic=1&magicTab=1&embers=arcane&magicPage=frame&lists=1 (layoutSpellLists.ts): Wren, whose class has Lamp lore and
// Marsh rites and who has neither; and ?p1=1&levelUp=preview&lists=1, Brannoch, who learns a spell at level 4. At 1180 and
// 375 px, light and dark. Purposes, each a plain sentence:
//   1. The GM's row is the last one, its words at the start of the row, and its Pick is as large as Cast and in its column.
//   2. Pick opens "Spell list" with one tile a list, Pick in the middle of each; a tap picks, the row goes, and the toast
//      has Undo, which brings the row back.
//   3. A player's row and pop-up are the GM's (Francis, 2027-01-01: "The player picks"; #2803).
//   4. A list with a long name stays inside the row and inside its tile.
//   5. The level page keeps the choice and says what it waits for; the player and the GM open the pop-up from it.
//   6. With a kindred's power to pick too there are two rows, their Picks one size and in one column, and one main button.
// Everywhere: nothing scrolls sideways, and the page's layout and accessibility checks find nothing.
// Named pictures go to test-results/layout-screens (2575-*), beside the approved drawing.
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, allOf, layoutProblems, waitForSettled } from './checks.ts';
import { openTab } from './playerTabs.ts';

const SIZES = [
  { width: 1180, height: 820 },
  { width: 375, height: 812 },
] as const;
type Scheme = 'light' | 'dark';

async function dress(page: Page, scheme: Scheme) {
  if (scheme === 'dark') await page.addInitScript(() => localStorage.setItem('grimoire.theme', 'dark'));
}

async function openMagic(page: Page, scheme: Scheme, as: 'player' | 'gm', lists: '1' | 'long' = '1', of = 'embers=arcane&magicPage=frame') {
  await dress(page, scheme);
  await page.goto(`/layout.html?as=${as}&magic=1&magicTab=1&${of}&lists=${lists}`);
  await page.getByRole('button', { name: /The Drowned Marches/ }).click();
  await openTab(page, as === 'gm' ? 'Players' : 'Magic');
  if (as === 'gm') await page.getByRole('button', { name: /^Open Wren of the Lantern Wardens’ magic/ }).click();
  await expect(owed(page).last()).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  await waitForSettled(page, 'the Magic tab');
  await owed(page).last().scrollIntoViewIfNeeded();
}

async function openLevel(page: Page, scheme: Scheme, as: 'player' | 'gm') {
  await dress(page, scheme);
  await page.goto(`/layout.html?as=${as}&${as === 'player' ? 'new=player&' : ''}p1=1&levelUp=preview&lists=1`);
  await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
  if (as === 'gm') {
    await openTab(page, 'Players');
    await page.getByRole('button', { name: /^View Brannoch.* sheet/ }).click();
  }
  await page.evaluate(() => document.fonts.ready);
  await page.locator('.level-tile').click();
  const sheet = page.getByRole('dialog', { name: /reaches level 4/ });
  await expect(sheet).toBeVisible();
  await waitForSettled(page, 'the level page');
  return sheet;
}

const owed = (page: Page) => page.locator('.prepared-spell--owed');
const pickOf = (page: Page) => owed(page).getByRole('button', { name: 'Pick a spell list' });
const popUp = (page: Page) => page.getByRole('dialog', { name: 'Spell list' });
const boxOf = async (part: Locator) => (await part.boundingBox())!;
const save = (page: Page, name: string, scheme: Scheme) => page.screenshot({ path: `test-results/layout-screens/2575-${name}-${page.viewportSize()!.width}-${scheme}.png`, animations: 'disabled' });

async function sound(page: Page, inside?: string) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth), 'no sideways scroll').toBeLessThanOrEqual(page.viewportSize()!.width);
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page, ...(inside ? [inside] : []))).toEqual([]);
}

/** Each tile of the pop-up is inside it, with its Pick a 44 px target in the middle of the tile's height. */
async function tilesStand(page: Page) {
  await expect(popUp(page)).toBeVisible();
  await waitForSettled(page, 'the pop-up');
  const whole = await boxOf(popUp(page));
  for (const tile of await allOf(popUp(page).locator('.pick-row'), { atLeast: 2 })) {
    const [box, pick, name] = [await boxOf(tile), await boxOf(tile.getByRole('checkbox')), await boxOf(tile.locator('.pick-row__name'))];
    expect(box.x + box.width).toBeLessThanOrEqual(whole.x + whole.width);
    expect(Math.min(pick.width, pick.height)).toBeGreaterThanOrEqual(44);
    expect(Math.abs(pick.y + pick.height / 2 - (box.y + box.height / 2)), 'Pick in the middle of its tile').toBeLessThanOrEqual(1);
    expect(name.x + name.width, 'the name ends before Pick').toBeLessThanOrEqual(pick.x);
  }
}

for (const size of SIZES) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`a missing spell list (${size.width}, ${scheme})`, () => {
      test.use({ viewport: size });

      test('1 and 2. the GM’s row, the pop-up, and a pick with its Undo', async ({ page }) => {
        await openMagic(page, scheme, 'gm');
        await expect(page.locator('.prepared-spell').last()).toContainText('No spell list yet');
        const [pick, cast] = [await boxOf(pickOf(page)), await boxOf(page.locator('.prepared-spells__column').last().locator('.prepared-spell__cast').first())];
        expect(pick.height).toBeGreaterThanOrEqual(44);
        expect(Math.abs(pick.height - cast.height), 'as high as Cast').toBeLessThanOrEqual(1);
        expect(Math.abs(pick.x + pick.width - (cast.x + cast.width)), 'in Cast’s column').toBeLessThanOrEqual(1);
        if (size.width >= 600) expect(Math.abs(pick.width - cast.width), 'as wide as Cast').toBeLessThanOrEqual(1);
        await sound(page);
        await save(page, '1-gm-row', scheme);

        await pickOf(page).click();
        await tilesStand(page);
        await sound(page, '.dialog');
        await save(page, '2-pick', scheme);

        await popUp(page).getByRole('checkbox', { name: 'Pick Marsh rites' }).click();
        await expect(owed(page)).toHaveCount(0);
        await expect(page.getByText('Marsh rites picked')).toBeVisible();
        await save(page, '4-set', scheme);
        await page.getByRole('button', { name: 'Undo' }).click();
        await expect(owed(page)).toBeVisible();
      });

      test('3. a player’s row, the pop-up, and a pick with its Undo', async ({ page }) => {
        await openMagic(page, scheme, 'player');
        await expect(pickOf(page)).toHaveClass(/button-primary/);
        await sound(page);
        await save(page, '5-player-row', scheme);
        await pickOf(page).click();
        await tilesStand(page);
        await sound(page, '.dialog');
        await popUp(page).getByRole('checkbox', { name: 'Pick Marsh rites' }).click();
        await expect(owed(page)).toHaveCount(0);
        await expect(page.getByText('Marsh rites picked')).toBeVisible();
        await save(page, '5-player-set', scheme);
        await page.getByRole('button', { name: 'Undo' }).click();
        await expect(owed(page)).toBeVisible();
      });

      test('4. a long list name', async ({ page }) => {
        await openMagic(page, scheme, 'gm', 'long');
        await sound(page);
        await save(page, '7-long-name', scheme);
        await pickOf(page).click();
        await tilesStand(page);
        await sound(page, '.dialog');
        await save(page, '8-long-name-pick', scheme);
      });

      test('6. a kindred’s power to pick too', async ({ page }) => {
        await openMagic(page, scheme, 'gm', '1', 'embers=none&kindred=owed');
        await expect(owed(page)).toHaveCount(2);
        await expect(owed(page).locator('.button-primary')).toHaveCount(1);
        const [first, second] = [await boxOf(owed(page).nth(0).getByRole('button')), await boxOf(owed(page).nth(1).getByRole('button'))];
        expect([second.x, second.width, second.height].map(Math.round), 'both Picks are one size, in one column').toEqual([first.x, first.width, first.height].map(Math.round));
        await sound(page);
        await save(page, '9-two-to-pick', scheme);
      });

      test('5. the level page', async ({ page }) => {
        const sheet = await openLevel(page, scheme, 'player');
        const row = sheet.getByRole('button', { name: 'Learn a spell, choose' });
        await row.scrollIntoViewIfNeeded();
        await expect(sheet.getByText('No spell list yet.', { exact: true })).toBeVisible();
        await sound(page, '.dialog');
        await save(page, '6-level-page', scheme);
        await row.click();
        await tilesStand(page);
        await popUp(page).getByRole('checkbox', { name: 'Pick Marsh rites' }).click();
        await expect(sheet.getByText('No spell list yet.')).toHaveCount(0);
      });

      test('5. the level page, for the GM', async ({ page }) => {
        const sheet = await openLevel(page, scheme, 'gm');
        const row = sheet.getByRole('button', { name: 'Learn a spell, choose' });
        await row.scrollIntoViewIfNeeded();
        await expect(sheet.getByText('No spell list yet.', { exact: true })).toBeVisible();
        await save(page, '6-level-page-gm', scheme);
        await row.click();
        await tilesStand(page);
        await sound(page, '.dialog');
        await save(page, '6-level-page-gm-pick', scheme);
        await popUp(page).getByRole('checkbox', { name: 'Pick Marsh rites' }).click();
        await expect(sheet.getByText('No spell list yet.')).toHaveCount(0);
        await expect(page.getByRole('button', { name: 'Undo' })).toBeInViewport({ ratio: 1 });
        await save(page, '6-level-page-gm-set', scheme);
        await row.click();
        await expect(page.getByText('Mend the net').first()).toBeVisible();
      });
    });
  }
}
