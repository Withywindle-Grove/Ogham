// A field that holds several picks of its list (#2571), on the app's own screens, light and dark. Invented content.
// What it checks, in plain words:
//   1. Creation: "Roll for two backgrounds" tapped asks for two results, and names the two when they are picked.
//   2. Edit on the Player tab: each pick with its Remove in the middle of the row, then Add one, then the list.
//   3. The full sheet's edit pop-up and Freeform draw the same rows.
//   Each: nothing cut, no sideways scroll, targets of 44 px, axe clean, and a picture.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems, waitForSettled } from './checks.ts';
import { openFullSheetFromMenu } from './fullSheetMenu.ts';

const VIEWS = [
  { width: 1180, height: 820, scheme: 'light' },
  { width: 1180, height: 820, scheme: 'dark' },
  { width: 375, height: 812, scheme: 'light' },
] as const;

async function checked(page: Page, name: string) {
  await waitForSettled(page, name);
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page)).toEqual([]);
  await page.screenshot({ path: `test-results/layout-screens/${name}.png` });
}

const pick = (page: Page, name: string) => page.getByRole('checkbox', { name: `Pick ${name}` }).first().click();
const next = (page: Page) => page.getByRole('button', { name: 'Next', exact: true }).click();

/** Guided creation, up to the stone kin's backgrounds. */
async function toBackgrounds(page: Page) {
  await page.goto('/layout.html?as=new&creation=full&again=1');
  await page.getByRole('button', { name: /The Fen Census/ }).click();
  await page.getByRole('button', { name: 'Create your character' }).click();
  await page.getByRole('button', { name: /^Guided/ }).click();
  await pick(page, 'Kindred, then calling');
  await next(page);
  await page.getByLabel('Lore', { exact: true }).fill('13');
  await page.getByLabel('Wit', { exact: true }).fill('10');
  await next(page);
  for (const name of ['Stone kin', 'Reed Witch', 'The Drowned Lamp']) await pick(page, name);
  await next(page);
  await next(page);
  await page.getByLabel('Name', { exact: true }).fill('Tam');
  await pick(page, 'Reed');
  await next(page);
  for (const name of ['Reed whisper', 'Mire grip']) await pick(page, name);
  // The middle of a short row is its ⓘ on a phone, so the tap is on the row's start.
  await page.getByRole('radio', { name: /Damp wick/ }).click({ position: { x: 12, y: 12 } });
  for (const name of ['Frog chorus', 'Dry boots']) await pick(page, name);
  await next(page);
  await pick(page, "Witch's kit");
  await next(page);
  await pick(page, 'Reedspeak');
  await next(page);
  await pick(page, 'Eel knife');
  await next(page);
  await expect(page.getByRole('heading', { name: 'Stone kin backgrounds' })).toBeVisible();
}

for (const { width, height, scheme } of VIEWS) {
  test.describe(`several picks at ${width}, ${scheme}`, () => {
    test.use({ viewport: { width, height }, colorScheme: scheme });

    // Purpose: the row that says to roll for two asks for two results on its own step, and the foot names only those.
    test('creation: a roll for two', async ({ page }) => {
      test.slow();
      await toBackgrounds(page);
      await pick(page, '7–8: Roll for two backgrounds');
      await expect(page.getByText('0 of 2 picked. Pick 2 more, or Decide later')).toBeVisible();
      await checked(page, `several-picks-roll-asked-${width}-${scheme}`);
      await pick(page, '3: Bell founder');
      await pick(page, '5: Well digger');
      await expect(page.getByText('Bell founder, Well digger picked')).toBeVisible();
      await checked(page, `several-picks-roll-made-${width}-${scheme}`);
    });

    // Purpose: Edit shows every pick; Remove stands clear of the lines, in the middle of its row; Add one opens the list.
    test('Edit: each pick, and Add one', async ({ page }) => {
      await page.goto('/layout.html?as=player&new=player&p1=traits&points=1');
      await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
      await page.getByRole('button', { name: 'Character options' }).click();
      await page.getByRole('button', { name: 'Edit', exact: true }).click();
      const book = page.getByRole('dialog', { name: 'Edit' });
      await book.getByRole('button', { name: 'Background', exact: true }).click();
      const remove = book.getByRole('button', { name: 'Remove Bark hide' });
      await remove.scrollIntoViewIfNeeded();
      const button = (await remove.boundingBox())!;
      const row = (await book.locator('.several-picks .list-row').first().boundingBox())!;
      expect(Math.abs(button.y + button.height / 2 - (row.y + row.height / 2))).toBeLessThanOrEqual(1);
      expect(button.y - row.y).toBeGreaterThanOrEqual(2);
      await checked(page, `several-picks-edit-${width}-${scheme}`);
      await book.getByRole('button', { name: 'Add one to Hedge gifts' }).click();
      await expect(book.getByRole('combobox')).toBeVisible();
      await checked(page, `several-picks-edit-add-${width}-${scheme}`);
    });

    // Purpose: the full sheet's edit pop-up holds the same rows, whole at every width.
    test('the full sheet: the edit pop-up', async ({ page }) => {
      await page.goto('/layout.html?as=player&new=player&p1=traits&points=1');
      await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
      await openFullSheetFromMenu(page);
      await page.getByRole('button', { name: 'Edit', exact: true }).first().click();
      await page.getByRole('button', { name: /^Hedge gifts:/ }).click();
      await expect(page.getByRole('dialog', { name: 'Hedge gifts' }).getByRole('button', { name: 'Remove Bark hide' })).toBeVisible();
      await checked(page, `several-picks-pop-up-${width}-${scheme}`);
    });

    // Purpose: on Freeform the rows stand beside the field's name, and a pick from the list joins the ones before it.
    test('Freeform: picks beside the name', async ({ page }) => {
      await page.goto('/layout.html?as=new&creation=full&again=1');
      await page.getByRole('button', { name: /The Fen Census/ }).click();
      await page.getByRole('button', { name: 'Create your character' }).click();
      await page.getByRole('button', { name: /^Freeform/ }).click();
      await page.locator('.several-picks select').selectOption('heron-at-dawn');
      await page.getByRole('button', { name: 'Add one to Omen' }).click();
      await page.locator('.several-picks select').selectOption('frog-in-frost');
      const picks = page.getByRole('group', { name: 'Omen' });
      await expect(picks.getByText('Heron at dawn')).toBeVisible();
      await expect(picks.getByText('Frog in frost')).toBeVisible();
      await picks.scrollIntoViewIfNeeded();
      await checked(page, `several-picks-freeform-${width}-${scheme}`);
    });
  });
}
