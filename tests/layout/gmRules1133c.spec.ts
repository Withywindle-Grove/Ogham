// #1133 C, group a (Francis, 2026-12-19: "take your advice" on the list's rows R3-23 to R3-37, R4-9 to R4-19 and R4-28
// to R4-30), in a real browser on the layout page: the GM's Setting rules, its homebrew picker, a pack's import
// preview, an entry in the rules browser, and the Rules library's Convert with an AI and delete confirm. Purposes:
//   Each changed screen has no explainer line on its face, its buttons draw their icons at the left of their words,
//   nothing scrolls sideways, no tap target is under 44 px and axe finds no serious problem, at 375 px and 1180 px,
//   light. Saves `test-results/layout-screens/1133c-a-<screen>-<width>-light.png` for Francis's look before any merge.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';
import { openTab } from './playerTabs.ts';

// Node's own bytes, as Playwright takes a picked file. (Declared here so the project needn't add Node's type definitions.)
declare const Buffer: { from(text: string): never };

const creature = (id: string, name: string) => ({ id, name, hp: '3d8', hpAverage: 13, fields: { AC: '6', Move: '60 ft' }, notes: 'Hides under still water.' });
const ZINE = {
  format: 'tabletop-pack',
  formatVersion: 4,
  meta: { name: 'The Reed Zine', version: '0.1', kind: 'homebrew' },
  statBlocks: [creature('mire-lurker', 'Bog lurker, young'), creature('carrion-heron', 'Carrion heron')],
};

const campaignRow = (page: Page) => page.getByRole('button', { name: /The Drowned Marches/ });

async function openSettingRules(page: Page) {
  await page.goto('/layout.html?as=gm');
  await campaignRow(page).click();
  await openTab(page, 'Rules');
  await expect(page.getByRole('button', { name: 'Browse these rules' })).toBeVisible();
}

/** The account menu's item, not a tab (a name starting "Rules" reads as one to the tab lint). */
const RULES_LIBRARY = 'Rules library';

async function openLibrary(page: Page) {
  await page.goto('/layout.html?as=gm');
  await expect(campaignRow(page)).toBeVisible();
  await page.getByRole('button', { name: 'Account and device options' }).click();
  await page.getByRole('button', { name: RULES_LIBRARY }).click();
  await expect(page.getByText('River Rules')).toBeVisible();
}

/** Every visible button and label-button in the part, with whether its first drawn child is an icon. */
const iconless = (page: Page, part: string, names: readonly string[]) =>
  page.locator(part).evaluate(
    (root, wanted) =>
      [...root.querySelectorAll('button, label.button-secondary, label.button-primary')]
        .filter((el) => el.getClientRects().length > 0 && wanted.includes((el.textContent ?? '').trim()))
        .filter((el) => el.firstElementChild?.tagName.toLowerCase() !== 'svg')
        .map((el) => el.textContent?.trim()),
    names,
  );

/** The checks, then the picture of the whole page in a tall window, so no toast or bottom bar covers it. */
async function check(page: Page, picture: string) {
  await page.evaluate(() => document.fonts.ready);
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page)).toEqual([]);
  const size = page.viewportSize()!;
  await page.screenshot({ path: `test-results/layout-screens/1133c-a-${picture}-${size.width}-light.png`, fullPage: true });
}

for (const size of [
  { width: 375, height: 812 },
  { width: 1180, height: 820 },
]) {
  test.describe(`#1133 C, group a (${size.width} px, light)`, () => {
    test.use({ viewport: size, colorScheme: 'light' });

    test('Setting rules: icons on the foot and a pack row, the homebrew picker, no order lines on the face', async ({ page }) => {
      await openSettingRules(page);
      await expect(page.getByText('Press and hold a row to move it.')).toHaveCount(0);
      await expect(page.getByText('When two have the same entry, the higher one wins.')).toHaveCount(0);
      await expect(page.getByText(/^From your library, or import/)).toHaveCount(0);
      expect(await iconless(page, '.setting-rules', ['Browse these rules', 'New homebrew entry', 'Update from a new file', 'Remove', 'Edit character fields'])).toEqual([]);
      await check(page, 'setting-rules');
      await page.getByRole('button', { name: '+ New homebrew entry' }).click();
      await expect(page.getByRole('group', { name: 'New homebrew entry' })).toBeVisible();
      expect(await iconless(page, '.setting-rules__confirm', ['Cancel'])).toEqual([]);
      await check(page, 'homebrew-picker');
    });

    test('Setting rules: a pack removed asks with icons on Remove and Cancel', async ({ page }) => {
      await openSettingRules(page);
      await page.getByRole('button', { name: /^Remove .* from this campaign$/ }).first().click();
      expect(await iconless(page, '.setting-rules', ['Remove', 'Cancel'])).toEqual([]);
      await check(page, 'remove-pack');
    });

    test('a pack’s import preview, then an entry in the rules browser', async ({ page }) => {
      await openSettingRules(page);
      await page.getByLabel('Import a file').setInputFiles({ name: 'zine.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(ZINE)) });
      await expect(page.getByRole('button', { name: 'Save to your library' })).toBeVisible();
      expect(await iconless(page, '.library__actions', ['Cancel'])).toEqual([]);
      await check(page, 'pack-preview');
      await page.getByRole('button', { name: 'Save to your library' }).click();
      await page.getByRole('button', { name: 'Browse these rules' }).click();
      await page.getByText(/^Stat blocks: /).click();
      await expect(page.getByText('Tap an entry to read it.')).toHaveCount(0);
      await page.locator('.rules-browser__entry').filter({ hasText: 'Carrion heron' }).click();
      expect(await iconless(page, '.rules-browser', ['Edit as homebrew', 'Edit'])).toEqual([]);
      await check(page, 'rules-browser');
    });

    test('the Rules library: Convert with an AI and the delete confirm', async ({ page }) => {
      await openLibrary(page);
      await page.getByRole('button', { name: 'Convert a book with an AI' }).click();
      await expect(page.getByText(/^Packs stay private/)).toHaveCount(0);
      await expect(page.getByRole('button', { name: /^Packs stay private/ })).toBeVisible();
      await check(page, 'convert');
      await openLibrary(page);
      await page.getByRole('button', { name: 'More for River Rules' }).click();
      await page.getByRole('button', { name: /^Delete from your library/ }).click();
      expect(await iconless(page, '.library', ['Delete for good', 'Cancel'])).toEqual([]);
      await check(page, 'library-delete');
    });
  });
}
