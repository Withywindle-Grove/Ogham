// #1133 rules 3 and 4 on the GM's fields, entries, rules and tables (group b; Francis's pick of 2026-12-19, built
// without a drawing under #1133's waiver, approved from these pictures). Measured in a real browser on a phone (375 px)
// and a landscape tablet (1180 px), light. Purposes, in plain words:
//   1. Rules for this campaign with Character fields open and one field: the ⓘ after the fold's words, each row's Edit, Hide and
//      Delete with their icons left of the words, Reset at the foot with its arrow; nothing runs off the screen.
//   2. The field form (a number): Add field and Cancel with their icons, the ⓘ beside Type, and no line under it.
//   3. The entry editor (a new item): Save and Cancel with their icons, the ⓘ beside Save and beside each hinted label,
//      and no hint under a field.
//   (4, the encounter tables with none in the setting, went with the ⋯ menu's "Encounter tables", #1670: with no table a
//   check's Hit opens none.)
//   (Review of PR 1446, finding 1: each state the change touches, pictured.)
//   5. The form of a made field: Save and Cancel, Type's ⓘ (R3-18, R4-23); Edit, Hide and Delete one height.
//   6. Every field hidden: + Add a field with its ⓘ beside it (R4-21); Hidden fields with its ⓘ after the fold's words,
//      outside the fold's button; Show and Delete with their icons, one height (R3-17, R4-22).
//   7. The rules' pop-ups: "Change …?" with Change to and Not now (R3-20), "Reset to the books' defaults?" with Reset
//      and Not now (R3-21), and an optional rule's ask with Change it and Keep (R3-22).
//   8. The entry editor with words it can't show: a label and its ⓘ with no box, a duration different for each class,
//      and a row's cell that is only an ⓘ (R4-27).
//   9. Roll for a name over two tables: the list with no "tables give names" line (R4-53).
//  10. Creation's Details step: the ⓘ right after the word Body, the roll line behind it (106-4c, #2400), the ⓘ 44 px and
//      centred on the word's line; with Body's measures as words only (no die), the pack's words under each name and no
//      die drawn; with no describing table its one sentence.
//  11. The Table library with no table: its one sentence (R4-58).
//  12. Roll for a name over a table of four parts, longer than the pop-up: every part's button is whole, 44 px tall, and
//      opens its names (Francis, 2026-12-30: the row was squashed to a line, so only the first part's names showed). A
//      tapped row is marked, its list stays open, no row moves, and the foot names every pick that counts,
//      always in view over Use this name.
// Named pictures go to test-results/layout-screens for Francis to look at. Every name is invented (hard rule 2).
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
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
      await expect(form.getByRole('button', { name: 'Saved in this campaign’s homebrew.' })).toBeVisible();
      // The hint is the ⓘ's spoken name (06, ⓘ variant words), never a line on the form's face.
      const category = form.getByRole('button', { name: 'For example gear, weapon, armour.' });
      await expect(category).toBeVisible();
      await expect(form.getByText('For example gear, weapon, armour.')).toHaveCount(0);
      await iconLeft(form.getByRole('button', { name: 'Save', exact: true }), `Save, ${size.name}`);
      await iconLeft(form.getByRole('button', { name: 'Cancel' }), `Cancel, ${size.name}`);
      expect(await layoutProblems(page)).toEqual([]);
      await shot(page, 'entry-editor', size.name);
      await category.click();
      // 06's reading pop-up (InfoWords): titled by the field, its words, closed by its ✕.
      const hint = page.getByRole('dialog', { name: 'Category' });
      await expect(hint).toContainText('For example gear, weapon, armour.');
      await expect(hint.getByRole('button', { name: 'Close', exact: true })).toBeVisible();
      await shot(page, 'entry-editor-hint', size.name);
    });

    test('5 and 6: a made field’s form, a hidden field, and no field shown', async ({ page }) => {
      await openRules(page);
      await page.getByRole('button', { name: /^Character fields/ }).click();
      await page.getByRole('button', { name: '+ Add a field' }).click();
      await page.getByLabel('Name', { exact: true }).fill('Grit of the Long Causeway Wardens');
      await page.getByRole('button', { name: 'Add field' }).click();
      // Edit, Hide and Delete share one height (rule 3: buttons in a group share their size).
      const heights = await Promise.all(['Edit', 'Hide', 'Delete'].map(async (act) => (await page.getByRole('button', { name: `${act} Grit of the Long Causeway Wardens` }).boundingBox())!.height));
      expect(new Set(heights).size, `Edit, Hide and Delete: ${heights.join(', ')} px`).toBe(1);
      await page.getByRole('button', { name: 'Edit Grit of the Long Causeway Wardens' }).click();
      await expect(page.getByRole('button', { name: 'About the type' })).toBeVisible();
      await iconLeft(page.getByRole('button', { name: 'Save', exact: true }), `Save, ${size.name}`);
      await iconLeft(page.getByRole('button', { name: 'Cancel' }), `Cancel, ${size.name}`);
      expect(await layoutProblems(page)).toEqual([]);
      await shot(page, 'field-form-made', size.name);
      await page.getByRole('button', { name: 'Cancel' }).click();

      // Every field hidden: none shown, + Add a field with its ⓘ (R4-21), and the hidden ones in their fold.
      const hide = page.getByRole('list', { name: 'Character fields' }).getByRole('button', { name: /^Hide / });
      while ((await hide.count()) > 0) await hide.first().click();
      await expect(page.getByRole('button', { name: 'About adding a field' })).toBeVisible();
      const fold = page.getByRole('button', { name: 'Hidden fields (6)' });
      await fold.click();
      const show = page.getByRole('button', { name: 'Show Grit of the Long Causeway Wardens' });
      const remove = page.getByRole('button', { name: 'Delete Grit of the Long Causeway Wardens' });
      await iconLeft(show, `Show, ${size.name}`);
      await iconLeft(remove, `Delete, ${size.name}`);
      expect((await show.boundingBox())!.height).toBe((await remove.boundingBox())!.height);
      const about = page.getByRole('button', { name: 'About hidden fields' });
      await expect(fold.locator('.info-button')).toHaveCount(0);
      expect(await layoutProblems(page)).toEqual([]);
      await shot(page, 'rules-fields-hidden', size.name);
      // A tap on the ⓘ opens its words and leaves the fold as it is.
      await about.click();
      await expect(page.locator('.button-tip')).toBeVisible();
      await expect(fold).toHaveAttribute('aria-expanded', 'true');
    });

    test('7: the rules’ pop-ups', async ({ page }) => {
      await openRules(page);
      const head = page.getByRole('button', { name: /^Optional rules: River Rules/ });
      await head.scrollIntoViewIfNeeded();
      if ((await head.getAttribute('aria-expanded')) !== 'true') await head.click();
      await page.getByRole('switch', { name: 'Lanterns need oil' }).click();
      const change = page.getByRole('dialog', { name: 'Change Lanterns need oil?' });
      await iconLeft(change.getByRole('button', { name: /^Change to/ }), `Change to, ${size.name}`);
      await iconLeft(change.getByRole('button', { name: 'Not now' }), `Not now, ${size.name}`);
      expect(await layoutProblems(page)).toEqual([]);
      await shot(page, 'rules-change', size.name);
      await change.getByRole('button', { name: 'Not now' }).click();

      const reset = page.getByRole('button', { name: "Reset to the books' defaults" });
      await reset.scrollIntoViewIfNeeded();
      await iconLeft(reset, `Reset to the books' defaults, ${size.name}`);
      await reset.click();
      const resetting = page.getByRole('dialog', { name: "Reset to the books' defaults?" });
      await iconLeft(resetting.getByRole('button', { name: 'Reset', exact: true }), `Reset, ${size.name}`);
      await iconLeft(resetting.getByRole('button', { name: 'Not now' }), `Not now, ${size.name}`);
      expect(await layoutProblems(page)).toEqual([]);
      await shot(page, 'rules-reset', size.name);

      await page.goto('/layout.html?la1133cB=ask');
      await page.getByRole('button', { name: 'Quick' }).click();
      await iconLeft(page.getByRole('button', { name: 'Change it' }), `Change it, ${size.name}`);
      await iconLeft(page.getByRole('button', { name: 'Keep' }), `Keep, ${size.name}`);
      expect(await layoutProblems(page)).toEqual([]);
      await shot(page, 'rules-ask', size.name);
    });

    test('8: the entry editor with words it can’t show', async ({ page }) => {
      await page.goto('/layout.html?la1133cB=kept');
      const detailed = 'More detailed than this form allows (for example, different for each class); kept as it is.';
      const spell = page.getByRole('form', { name: 'Edit Ward of the long reeds' });
      await expect(spell.getByRole('button', { name: detailed })).toBeVisible();
      await expect(spell.getByRole('button', { name: 'Different for each class; kept as it is.' })).toBeVisible();
      await expect(spell.getByText(detailed)).toHaveCount(0);
      const lurker = page.getByRole('form', { name: 'Edit Bog lurker' });
      await expect(lurker.getByRole('button', { name: detailed })).toBeVisible();
      expect(await layoutProblems(page)).toEqual([]);
      await shot(page, 'entry-editor-kept', size.name);
      await spell.getByRole('button', { name: 'Different for each class; kept as it is.' }).click();
      const about = page.getByRole('dialog', { name: 'Duration' });
      await expect(about).toContainText('A number, or a formula like 2 + level.');
      await shot(page, 'entry-editor-kept-duration', size.name);
    });

    test('9 and 10: creation’s names and details', async ({ page }) => {
      await page.goto('/layout.html?la1133cB=names');
      await page.getByRole('button', { name: 'Roll for a name' }).click();
      const list = page.getByRole('dialog', { name: 'Roll for a name' });
      await expect(list.getByRole('group', { name: 'Name tables' })).toBeVisible();
      await expect(list.getByText(/tables give names/)).toHaveCount(0);
      expect(await layoutProblems(page)).toEqual([]);
      await shot(page, 'name-tables', size.name);

      await page.goto('/layout.html?la1133cB=details');
      await expect(page.getByText('Roll for each at the table, or type them.')).toHaveCount(0);
      const heading = page.getByRole('heading', { name: /^Body/ });
      const roll = heading.getByRole('button', { name: 'Roll for each at the table, or type them.' });
      const m = await roll.evaluate((b) => {
        const range = document.createRange();
        range.selectNodeContents(b.closest('h2')!.querySelector('.pick-group__title')!.firstChild!);
        const word = range.getBoundingClientRect();
        const own = b.getBoundingClientRect();
        const sign = b.querySelector('span')!.getBoundingClientRect();
        const centre = (r: DOMRect) => r.top + r.height / 2;
        return { gap: sign.left - word.right, offCentre: Math.abs(centre(sign) - centre(word)), height: own.height, width: own.width };
      });
      expect(m.gap, 'the ⓘ right after the word Body').toBeGreaterThanOrEqual(0);
      expect(m.gap, 'the ⓘ right after the word Body').toBeLessThanOrEqual(12);
      expect(m.offCentre, 'the ⓘ centred on the word’s line').toBeLessThanOrEqual(2);
      expect(Math.min(m.height, m.width)).toBeGreaterThanOrEqual(44);
      expect(await layoutProblems(page)).toEqual([]);
      await shot(page, 'details', size.name);
      await roll.click();
      await expect(page.getByRole('dialog', { name: 'Rolling at the table' })).toContainText('Roll for each at the table, or type them.');
      await shot(page, 'details-roll', size.name);

      // Body's measures as words only (no die the app draws): the pack's own words under each name, no die drawn.
      await page.goto('/layout.html?la1133cB=nodie');
      const body = page.getByRole('group', { name: /^Body/ });
      await expect(body.getByText('2d6 + 10 years at the table')).toBeVisible();
      await expect(body.getByText('90 + 2d10 lb at the table')).toBeVisible();
      await expect(body.locator('svg')).toHaveCount(0);
      await expect(body.getByRole('button', { name: 'Roll for each at the table, or type them.' })).toBeVisible();
      expect(await layoutProblems(page)).toEqual([]);
      await shot(page, 'details-nodie', size.name);

      await page.goto('/layout.html?la1133cB=nodetail');
      await expect(page.getByText('Your setting has no detail tables for stone kin.', { exact: true })).toBeVisible();
      expect(await layoutProblems(page)).toEqual([]);
      await shot(page, 'details-none', size.name);
    });

    test('11: the Table library with no table', async ({ page }) => {
      await page.goto('/layout.html?as=gm&setOut=1');
      await campaignRow(page).click();
      await page.getByRole('button', { name: 'Table library ›' }).click();
      const library = page.getByRole('dialog', { name: 'Table library' });
      await expect(library.getByText('No tables in your setting rules yet.', { exact: true })).toBeVisible();
      await expect(library.getByText(/A pack with tables adds them here/)).toHaveCount(0);
      expect(await layoutProblems(page)).toEqual([]);
      await shot(page, 'table-library-empty', size.name);
    });

    // With the larger text, on a short screen: Use this name keeps the size of a button alone in its foot before and
    // after a pick, a long line of picks takes three lines at most, and the rows keep room to be seen and tapped.
    test('12: the name pop-up holds its foot with the larger text on a short screen', async ({ page }) => {
      await page.addInitScript(() => localStorage.setItem('grimoire.textSize', 'larger'));
      await page.setViewportSize({ width: size.width, height: 560 });
      await page.goto('/layout.html?la1133cB=parts');
      await page.getByRole('button', { name: 'Roll for a name' }).click();
      const names = page.getByRole('dialog', { name: 'Marsh folk names' });
      const foot = names.locator('.dialog__actions');
      await expect(names.getByRole('button', { name: 'Use this name' })).toBeInViewport({ ratio: 1 });
      await expect(foot).not.toHaveClass(/--less|--stacked/);
      await names.getByRole('radio', { name: /^2 Heron folk 2/ }).click();
      await expect(names.getByText('Picked: Heron folk 2.', { exact: true })).toBeInViewport({ ratio: 1 });
      await expect(foot).not.toHaveClass(/--less|--stacked/);
      // A real table can hold far longer names than the scene's: the line's own words stand in for them.
      const line = names.locator('.name-sheet__picked');
      await line.evaluate((p) => (p.firstChild!.textContent = `Picked: ${'Longest of the marsh names, '.repeat(30)}`));
      const lines = await line.evaluate((p) => p.getBoundingClientRect().height / parseFloat(getComputedStyle(p).lineHeight));
      expect(Math.round(lines), 'three lines at most').toBe(3);
      await expect(foot).not.toHaveClass(/--less|--stacked/);
      const [bar, end] = [(await names.locator('.table-sheet__bar').boundingBox())!, (await foot.boundingBox())!];
      expect(end.y - bar.y - bar.height, 'room for two rows between What you rolled and the foot').toBeGreaterThanOrEqual(88);
      expect(await layoutProblems(page)).toEqual([]);
      await shot(page, 'name-long-line', size.name);
    });

    test('12: every part of a long name table can be reached', async ({ page }) => {
      await page.goto('/layout.html?la1133cB=parts');
      await page.getByRole('button', { name: 'Roll for a name' }).click();
      const names = page.getByRole('dialog', { name: 'Marsh folk names' });
      const parts = names.getByRole('group', { name: 'Parts of the name' });
      await expect(parts.getByRole('button')).toHaveText(['Heron folk', 'Otter folk', 'Any folk', 'Surname']);
      expect(await names.evaluate((card) => card.scrollHeight > card.clientHeight), 'the table is longer than the pop-up').toBe(true);
      const cut = await parts.evaluate((row) => {
        const box = row.getBoundingClientRect();
        return [...row.children].filter((part) => {
          const own = part.getBoundingClientRect();
          return own.height < 44 || own.top < box.top - 0.5 || own.bottom > box.bottom + 0.5;
        }).length;
      });
      expect(cut, 'parts squashed or cut by their row').toBe(0);
      await shot(page, 'name-parts', size.name);
      await parts.getByRole('button', { name: 'Otter folk' }).click();
      await expect(names.getByText('Otter folk 1', { exact: true })).toBeVisible();
      expect(await layoutProblems(page)).toEqual([]);
      // A tap marks the row and stays on its list (Francis, 2026-12-31), and the pick shows at the foot.
      // The first three lists hold whole names (`oneOf`): the pick in Heron folk goes when Otter folk gets one.
      await parts.getByRole('button', { name: 'Heron folk' }).click();
      await names.getByRole('radio', { name: /^1 Heron folk 1/ }).click();
      await parts.getByRole('button', { name: 'Otter folk' }).click();
      const third = names.getByRole('radio', { name: /^3 Otter folk 3/ });
      const before = (await third.boundingBox())!.y;
      await names.getByRole('radio', { name: /^2 Otter folk 2/ }).click();
      await expect(names.getByRole('radio', { name: /^2 Otter folk 2/ })).toBeChecked();
      await expect(parts.getByRole('button', { name: 'Otter folk' })).toHaveAttribute('aria-pressed', 'true');
      expect(Math.abs((await third.boundingBox())!.y - before), 'the rows under a marked row stay in place').toBeLessThanOrEqual(0.5);
      // What is picked stands over Use this name, in view with the list at its top and nothing scrolled.
      const line = names.getByText('Picked: Otter folk 2.', { exact: true });
      await expect(line).toBeInViewport({ ratio: 1 });
      const lineBox = (await line.boundingBox())!;
      const use = (await names.getByRole('button', { name: 'Use this name' }).boundingBox())!;
      expect(lineBox.y + lineBox.height, 'the line over the button').toBeLessThanOrEqual(use.y);
      expect(use.y - lineBox.y - lineBox.height, 'the line close to the button').toBeLessThanOrEqual(16);
      const row = (await names.locator('.dialog__actions').boundingBox())!;
      expect(use.width, 'the button fills the foot').toBeGreaterThanOrEqual(row.width - 1);
      await shot(page, 'name-picked', size.name);
      await parts.getByRole('button', { name: 'Surname' }).click();
      await names.getByRole('radio', { name: /^3 Surname 3/ }).click();
      const foot = names.getByText('Picked: Otter folk 2, Surname 3.', { exact: true });
      await expect(foot).toBeInViewport({ ratio: 1 });
      await names.getByRole('radio').last().scrollIntoViewIfNeeded();
      await expect(foot, 'still in view with the list at its end').toBeInViewport({ ratio: 1 });
      expect(await layoutProblems(page)).toEqual([]);
      await shot(page, 'name-foot', size.name);
      // The same pop-up on a tablet held upright: the four lists whole, side by side.
      if (size.width === 1180) {
        await page.setViewportSize({ width: 820, height: 1180 });
        await parts.scrollIntoViewIfNeeded();
        const tops = await parts.getByRole('button').evaluateAll((bs) => bs.map((b) => Math.round(b.getBoundingClientRect().top)));
        expect(new Set(tops).size, 'the four lists in one row at 820 px').toBe(1);
        expect(await layoutProblems(page)).toEqual([]);
        await shot(page, 'name-picked', '820');
      }
    });
  });
}
