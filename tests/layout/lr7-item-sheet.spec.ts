// LR-7 (#1028): the item's sheet and the container's sheet (page 85, frames 85-B1 and 85-B2, approved 2026-12-10), on
// Wren's Pack with `lr7=1` (src/testing/layoutHarness.tsx), at 1180 × 820 and 375, light and dark. Purposes, in plain
// words:
//   1. 85-B1: the rope's sheet shows Move to as the J2 track, the backpack first and pressed, every place a 44 px tap,
//      then Give to and Drop in the leaving fill, whose colour is not the plain button's.
//   2. 85-B2: the backpack's sheet says what it holds and weighs empty, draws the fill bar, lists its three things, moves
//      only to Worn and the Party stash, and has Empty beside Give to and Drop.
//   3. A tap on a container that cannot take the thing opens a pop-up saying why.
//   4. The messy case: a 45-letter thing and 999 rations in the backpack (past its most) keep the sheet inside a 375 px
//      phone; an empty belt pouch's sheet has no Empty and no "In it".
//   5. Everywhere: nothing runs past the screen, no target under 44 px, no serious accessibility problem.
// Each run saves a picture of the frame it builds into layout-screens, for the side-by-side.
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';
import { openTab } from './playerTabs.ts';

const SIZES = [
  { name: 'tablet', width: 1180, height: 820 },
  { name: 'phone', width: 375, height: 812 },
] as const;
const SCHEMES = ['light', 'dark'] as const;
const NET = 'Long weighted eel net of the drowned ferrymen';

async function openItem(page: Page, name: string, size: (typeof SIZES)[number], scheme: 'light' | 'dark', world = '1'): Promise<Locator> {
  await page.emulateMedia({ colorScheme: scheme });
  await page.setViewportSize({ width: size.width, height: size.height });
  await page.goto(`/layout.html?as=player&lr7=${world}`);
  await page.getByRole('button', { name: /The Drowned Marches/ }).click();
  await openTab(page, 'Pack');
  await expect(page.getByRole('heading', { name: 'Wren of the Lantern Wardens’ pack' })).toBeAttached();
  await page.getByRole('button', { name: new RegExp(`^${name}`) }).first().click();
  const sheet = page.getByRole('region', { name, exact: true });
  await expect(sheet).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  return sheet;
}

/** Every button inside `scope` is at least 44 px tall and wide. */
async function targetsOk(scope: Locator) {
  const small = await scope.getByRole('button').evaluateAll((bs) =>
    bs.flatMap((b) => {
      const r = b.getBoundingClientRect();
      return r.height < 44 || r.width < 44 ? [`${b.textContent?.trim()}: ${Math.round(r.width)}×${Math.round(r.height)}`] : [];
    }),
  );
  expect(small).toEqual([]);
}

const words = (group: Locator) => group.getByRole('button').evaluateAll((bs) => bs.map((b) => (b.textContent ?? '').trim()));

for (const size of SIZES) {
  for (const scheme of SCHEMES) {
    test(`85-B1: the rope's sheet, Move to and the leaving fill (${size.name}, ${scheme})`, async ({ page }) => {
      const sheet = await openItem(page, 'Coil of rope', size, scheme);
      const move = sheet.getByRole('group', { name: 'Move to' });
      expect(await words(move)).toEqual(['Backpack', 'Carried loose', 'Sack', 'Belt pouch', 'Quiver', 'Party stash']);
      await expect(move.getByRole('button', { name: 'Backpack' })).toHaveAttribute('aria-pressed', 'true');
      await expect(move.locator('.button-group--track')).toBeVisible();
      const leaving = sheet.getByRole('group', { name: 'Out of the pack' });
      expect(await words(leaving)).toEqual(['Give to', 'Drop']);
      // The leaving fill is its own colour, not the plain button's (pt-39), in both modes.
      const fills = await page.evaluate(() => {
        const drop = [...document.querySelectorAll('.button-secondary--leaving')].at(-1)!;
        const plain = document.querySelector('[role="group"][aria-labelledby] .button-secondary[aria-pressed="false"]')!;
        return [getComputedStyle(drop).backgroundColor, getComputedStyle(plain).backgroundColor];
      });
      expect(fills[0]).not.toEqual(fills[1]);
      await targetsOk(move);
      await targetsOk(leaving);
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page, '[role="dialog"]')).toEqual([]);
      await page.screenshot({ path: `test-results/layout-screens/85-B1-item-sheet-${size.name}-${scheme}.png` });
    });

    test(`85-B2: the backpack's sheet, its fill, its things, Empty (${size.name}, ${scheme})`, async ({ page }) => {
      const sheet = await openItem(page, 'Backpack', size, scheme);
      await expect(sheet).toContainText('Holds 50 of 400 coins’ weight, weighs 20 empty');
      await expect(sheet.locator('.load-bar')).toBeVisible();
      await expect(sheet.getByRole('group', { name: 'In it, 3 things' }).locator('.list-row')).toHaveCount(3);
      const move = sheet.getByRole('group', { name: 'Move the Backpack and all in it to' });
      expect(await words(move)).toEqual(['Worn', 'Party stash']);
      const leaving = sheet.getByRole('group', { name: 'Out of the pack' });
      expect(await words(leaving)).toEqual(['Empty', 'Give to', 'Drop']);
      await targetsOk(move);
      await targetsOk(leaving);
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page, '[role="dialog"]')).toEqual([]);
      await page.screenshot({ path: `test-results/layout-screens/85-B2-container-sheet-${size.name}-${scheme}.png` });
    });
  }

  test(`a container that cannot take the rope says why in a pop-up (${size.name})`, async ({ page }) => {
    const sheet = await openItem(page, 'Coil of rope', size, 'light');
    await sheet.getByRole('group', { name: 'Move to' }).getByRole('button', { name: 'Quiver' }).click();
    const why = page.getByRole('dialog', { name: 'The Quiver can’t take Coil of rope' });
    await expect(why).toBeVisible();
    expect(await layoutProblems(page)).toEqual([]);
    await page.screenshot({ path: `test-results/layout-screens/85-B1-cannot-take-${size.name}-light.png` });
  });

  test(`the messy backpack and the empty pouch fit (${size.name})`, async ({ page }) => {
    const sheet = await openItem(page, 'Backpack', size, 'light', 'messy');
    await expect(sheet.getByRole('group', { name: 'In it, 4 things' })).toContainText(NET);
    await expect(sheet).toContainText('Dry rations ×999');
    // Past its most: the true figure, and the fill bar in the warning colour.
    await expect(sheet).toContainText('Holds 5,090 of 400 coins’ weight');
    await expect(sheet.locator('.load-bar--over')).toBeVisible();
    expect(await layoutProblems(page)).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
    await page.screenshot({ path: `test-results/layout-screens/85-B2-container-sheet-messy-${size.name}-light.png` });
    await page.getByRole('button', { name: 'Close' }).click();
    await page.getByRole('button', { name: /^Belt pouch/ }).first().click();
    const pouch = page.getByRole('region', { name: 'Belt pouch', exact: true });
    await expect(pouch).toContainText('Holds 0 of 50 coins’ weight, weighs 1 empty');
    await expect(pouch.getByRole('button', { name: 'Empty' })).toHaveCount(0);
    await expect(pouch.getByRole('group', { name: /^In it/ })).toHaveCount(0);
    expect(await layoutProblems(page)).toEqual([]);
  });
}
