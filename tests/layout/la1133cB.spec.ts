// #1133 rules 3 and 4 on the GM's fields, entries, rules and tables (group b; Francis's pick of 2026-12-19, built
// without a drawing under #1133's waiver, approved from these pictures). Measured in a real browser on a phone (375 px)
// and a landscape tablet (1180 px), light. Purposes, in plain words:
//   1. Rules for this campaign with Character fields open and one field: the heading's ⓘ, each row's Edit, Hide and
//      Delete with their icons left of the words, Reset at the foot with its arrow; nothing runs off the screen.
//   2. The field form (a number): Add field and Cancel with their icons, the ⓘ beside Type, and no line under it.
//   3. The entry editor (a new item): Save and Cancel with their icons, the ⓘ beside Save and beside each hinted label,
//      and no hint under a field.
//   4. The encounter tables with none in the setting: the one sentence, with no second.
// Named pictures go to test-results/layout-screens for Francis to look at. Every name is invented (hard rule 2).
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { departStart } from './depart.ts';
import { layoutProblems } from './checks.ts';
import { openTab } from './playerTabs.ts';

const SIZES = [
  { name: '375', width: 375, height: 812 },
  { name: '1180', width: 1180, height: 820 },
] as const;

const campaignRow = (page: Page) => page.getByRole('button', { name: /The Drowned Marches/ });
const shot = (page: Page, screen: string, size: string) => page.screenshot({ path: `test-results/layout-screens/1133c-b-${screen}-${size}-light.png`, fullPage: true });

/** The icon stands left of the button's words, and the button is at least 44 px tall. */
async function iconLeft(button: Locator, at: string) {
  const m = await button.evaluate((b) => {
    const icon = b.querySelector('svg');
    const words = [...b.childNodes].find((n) => n.nodeName !== 'svg' && (n.textContent ?? '').trim() !== '');
    const range = document.createRange();
    if (words) range.selectNodeContents(words);
    return {
      icon: !!icon,
      beside: !!icon && !!words && icon.getBoundingClientRect().right <= range.getBoundingClientRect().left + 0.5,
      height: b.getBoundingClientRect().height,
    };
  });
  expect(m.icon, `an icon (${at})`).toBe(true);
  expect(m.beside, `the icon left of the words (${at})`).toBe(true);
  expect(m.height, `44 px (${at})`).toBeGreaterThanOrEqual(44);
}

async function openRules(page: Page) {
  await page.goto('/layout.html?as=gm');
  await campaignRow(page).click();
  await openTab(page, 'Rules');
}

for (const size of SIZES) {
  test.describe(`${size.name} px`, () => {
    test.beforeEach(async ({ page }) => {
      await page.setViewportSize({ width: size.width, height: size.height });
      await page.emulateMedia({ colorScheme: 'light' });
    });

    test('1 and 2: Character fields and the field form', async ({ page }) => {
      await openRules(page);
      await page.getByRole('button', { name: /^Character fields/ }).click();
      await page.getByRole('button', { name: '+ Add a field' }).click();
      await page.getByLabel('Name', { exact: true }).fill('Grit of the Long Causeway Wardens');
      await page.getByLabel('Type').selectOption('Number');
      await expect(page.getByRole('button', { name: 'About the type' })).toBeVisible();
      await iconLeft(page.getByRole('button', { name: 'Add field' }), `Add field, ${size.name}`);
      await iconLeft(page.getByRole('button', { name: 'Cancel' }), `Cancel, ${size.name}`);
      expect(await layoutProblems(page)).toEqual([]);
      await shot(page, 'field-form', size.name);

      await page.getByRole('button', { name: 'Add field' }).click();
      const edit = page.getByRole('button', { name: 'Edit Grit of the Long Causeway Wardens' });
      await expect(edit).toBeVisible();
      await expect(page.getByRole('button', { name: 'About character fields' })).toBeVisible();
      await iconLeft(edit, `Edit, ${size.name}`);
      await iconLeft(page.getByRole('button', { name: 'Hide Grit of the Long Causeway Wardens' }), `Hide, ${size.name}`);
      expect(await layoutProblems(page)).toEqual([]);
      await shot(page, 'rules-fields', size.name);
    });

    test('3: the entry editor', async ({ page }) => {
      await openRules(page);
      await page.getByRole('button', { name: '+ New homebrew entry' }).click();
      await page.getByRole('button', { name: 'Item', exact: true }).click();
      const form = page.getByRole('form', { name: 'New item' });
      await expect(form).toBeVisible();
      await expect(form.getByRole('button', { name: 'About saving' })).toBeVisible();
      await expect(form.getByRole('button', { name: 'About Category' })).toBeVisible();
      await expect(form.getByText('For example gear, weapon, armour.')).toHaveCount(0);
      await iconLeft(form.getByRole('button', { name: 'Save' }), `Save, ${size.name}`);
      await iconLeft(form.getByRole('button', { name: 'Cancel' }), `Cancel, ${size.name}`);
      expect(await layoutProblems(page)).toEqual([]);
      await shot(page, 'entry-editor', size.name);
      await form.getByRole('button', { name: 'About Category' }).click();
      await expect(page.getByRole('dialog', { name: 'Category' })).toContainText('For example gear, weapon, armour.');
      await shot(page, 'entry-editor-hint', size.name);
    });

    test('4: the encounter tables with none in the setting', async ({ page }) => {
      await page.goto('/layout.html?as=gm');
      await campaignRow(page).click();
      await page.getByRole('button', { name: 'Start session' }).click();
      await page.getByRole('button', { name: 'Depart' }).click();
      await departStart(page);
      await page.getByRole('button', { name: 'Time options' }).click();
      await page.getByRole('button', { name: 'Encounter tables' }).click();
      const tables = page.getByRole('dialog', { name: 'Encounter tables' });
      await expect(tables.getByText('No encounter tables in this setting.', { exact: true })).toBeVisible();
      await expect(tables.getByText(/A pack with tables adds them here/)).toHaveCount(0);
      expect(await layoutProblems(page)).toEqual([]);
      await shot(page, 'encounter-tables-empty', size.name);
    });
  });
}
