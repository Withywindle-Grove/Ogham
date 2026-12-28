// The custom item's form (#1884; docs/specs/pack-tab.md, PKT10; page 100, frames 100-P23 and 100-Q23, approved
// 2026-12-22), the app's own screen on the layout page, opened from Add item, in light and dark. In plain words:
//   1. 100-P23, 100-Q23: the name's box on the ✕'s line and no title; six types in one row on a tablet, three and three on
//      a phone; every box and stepper of the panel at one right edge; what stands under the name's row takes the pop-up's
//      full width, with no strip free under the ✕ (std-2, #2321).
//   2. Each type's own field shows in the panel and breaks nothing.
//   3. A long name, 0 and 999, long words and larger text break nothing.
//   4. The load in slots says so; a load that is not tracked has no Weight.
//   5. "Copy a list item" shows the lists in the form's place; a pick fills the form.
//   6. The GM's view of a pack has the same form.
// Each state keeps inside the screen: no sideways scroll, targets of 44 px, axe clean, and is saved as a picture.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, allOf, layoutProblems } from './checks.ts';
import { openTab } from './playerTabs.ts';

const SIZES = [
  { width: 1440, height: 900 },
  { width: 1180, height: 820 },
  { width: 1024, height: 768 },
  { width: 820, height: 1180 },
  { width: 375, height: 812 },
] as const;

const form = (page: Page) => page.getByRole('dialog', { name: 'Custom item' });

/** `?coin=1`: the setting names coins, bits worth 1. */
async function openForm(page: Page, query = 'lr7=1&lr9=1&coin=1', campaign = /The Drowned Marches/) {
  await page.goto(`/layout.html?as=player&new=pack&${query}`);
  await page.getByRole('button', { name: campaign }).click();
  await openTab(page, 'Pack');
  await page.getByRole('button', { name: 'Add item' }).click();
  await page.getByRole('dialog', { name: 'Add item' }).getByRole('button', { name: 'Custom item' }).click();
  await expect(form(page)).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

const save = (page: Page, name: string) => page.screenshot({ path: `test-results/layout-screens/${name}.png` });

async function clean(page: Page, dialog = form(page)) {
  expect(await layoutProblems(page)).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  expect(await dialog.evaluate((e) => e.scrollWidth <= e.clientWidth)).toBe(true);
  const small: string[] = [];
  for (const target of await allOf(dialog.locator('button, input, textarea'), { atLeast: 5 })) {
    const box = await target.boundingBox();
    if (box && (box.height < 44 || box.width < 44)) small.push(`${(await target.getAttribute('aria-label')) ?? (await target.innerText())}: ${box.width}×${box.height}`);
  }
  expect(small).toEqual([]);
  expect(await accessibilityProblems(page)).toEqual([]);
}

const rects = (page: Page, selector: string) =>
  form(page)
    .locator(selector)
    .evaluateAll((all) =>
      all.map((e) => {
        const r = e.getBoundingClientRect();
        return { left: Math.round(r.left), right: Math.round(r.right), top: Math.round(r.top), width: Math.round(r.width) };
      }),
    );

for (const scheme of ['light', 'dark'] as const) {
  for (const size of SIZES) {
    const at = `${size.width}-${scheme}`;
    const phone = size.width < 700;

    test.describe(`the custom item’s form (${size.width} px, ${scheme})`, () => {
      test.use({ viewport: size, colorScheme: scheme, reducedMotion: 'reduce' });

      // Purpose 1: the state that 100-P23 draws.
      test('as drawn', async ({ page }) => {
        await openForm(page);
        await form(page).getByLabel('Name').fill('Eel hook');
        await form(page).getByRole('button', { name: 'Weapon', exact: true }).click();
        await form(page).getByLabel('Damage').fill('d4');
        await form(page).getByLabel('Weight', { exact: true }).fill('3');
        await form(page).getByLabel(/^Value/).fill('2');
        await form(page).getByLabel('What it is').fill('A barbed iron hook on an ash pole, as long as an arm. Eel fishers pull traps from the reeds with it.');
        await save(page, `${phone ? '100-Q23' : '100-P23'}-custom-item-${at}`);
        await expect(form(page).getByText('Custom item')).toHaveCount(0);

        const types = await rects(page, '.raised-tile');
        expect(types).toHaveLength(6);
        expect(new Set(types.map((t) => t.top)).size).toBe(phone ? 2 : 1);
        expect(Math.max(...types.map((t) => t.width)) - Math.min(...types.map((t) => t.width))).toBeLessThanOrEqual(1);
        const boxes = await rects(page, '.custom-item__box, .typed-stepper');
        expect(boxes).toHaveLength(4);
        expect(new Set(boxes.map((b) => b.right)).size).toBe(1);
        expect(new Set(boxes.map((b) => b.width)).size).toBe(1);
        const [name] = await rects(page, '.custom-item__name');
        const [close] = await rects(page, '.dialog__head button');
        expect(name!.right).toBeLessThanOrEqual(close!.left);
        const [words] = await rects(page, 'textarea');
        expect(words!.left).toBe(name!.left);
        // Under the first row the form takes the full width: to 8 px inside the ✕'s 44 px box, which reaches the card's edge.
        expect(Math.abs(words!.right - (close!.right - 8))).toBeLessThanOrEqual(1);
        const [copy, add] = await rects(page, '.custom-item__foot .stacked-button');
        expect(copy!.top).toBe(add!.top);
        expect(add!.right).toBe(words!.right);
        await clean(page);
      });

      // Purpose 2, and the form as it opens.
      test('each type’s own field', async ({ page }) => {
        await openForm(page);
        await save(page, `custom-item-blank-${at}`);
        await clean(page);
        for (const [type, field] of [
          ['Armour', 'Armour class'],
          ['Container', 'Holds'],
        ] as const) {
          await form(page).getByRole('button', { name: type, exact: true }).click();
          await expect(form(page).getByLabel(field, { exact: true })).toBeVisible();
          await save(page, `custom-item-${type.toLowerCase()}-${at}`);
          await clean(page);
        }
      });

      // Purpose 3: at the standard size, then at the app's larger text.
      for (const text of ['standard', 'larger'] as const) {
        test(`long words, 0 and 999, ${text} text`, async ({ page }) => {
          await page.addInitScript((chosen) => localStorage.setItem('grimoire.textSize', chosen), text);
          await openForm(page);
          await form(page).getByLabel('Name').fill('Glass trade beads from the drowned market at the edge of the long fen');
          await form(page).getByRole('button', { name: 'Container', exact: true }).click();
          await form(page).getByLabel('Holds', { exact: true }).fill('99999');
          await form(page).getByLabel('Weight', { exact: true }).fill('0');
          await form(page).getByRole('button', { name: 'Small' }).click();
          await form(page).getByLabel('How many', { exact: true }).fill('999');
          await form(page).getByLabel(/^Value/).fill('12480');
          await form(page)
            .getByLabel('What it is')
            .fill('A sack of beads that the ferry guild counts by weight and never by number. Each bead holds a drop of marsh water, and the old traders say that the water remembers the tide. The sack leaks sand.');
          await save(page, `custom-item-long-${text}-${at}`);
          await clean(page);
          // A row's name is never broken inside a word, and its controls keep inside the panel.
          const rows = await form(page)
            .locator('.custom-item__row')
            .evaluateAll((all) => all.map((row) => ({ lines: row.querySelector('.custom-item__label > span')!.getClientRects().length, tall: row.querySelector('.custom-item__label > span')!.getBoundingClientRect().height, line: parseFloat(getComputedStyle(row).fontSize) * 2, inside: row.scrollWidth <= row.clientWidth })));
          // Holds, Modifiers, Qualities, Weight, How many, Value.
          expect(rows).toHaveLength(6);
          for (const row of rows) {
            expect(row.inside).toBe(true);
            expect(row.tall).toBeLessThan(row.line * 1.25);
          }
        });
      }

      // Purpose 4.
      for (const flag of ['slots', 'none'] as const) {
        test(`the load: ${flag}`, async ({ page }) => {
          await openForm(page, `p1=four&packPage=${flag}`, /The Storm Lantern Road/);
          await form(page).getByRole('button', { name: 'Container', exact: true }).click();
          await save(page, `custom-item-${flag}-${at}`);
          await expect(form(page).getByText('in slots')).toHaveCount(flag === 'slots' ? 2 : 0);
          await expect(form(page).getByLabel('Weight', { exact: true })).toHaveCount(flag === 'slots' ? 1 : 0);
          await clean(page);
        });
      }

      // Purpose 5.
      test('Copy a list item', async ({ page }) => {
        await openForm(page);
        await form(page).getByRole('button', { name: 'Copy a list item' }).click();
        const lists = page.getByRole('dialog', { name: 'Copy from an item in the lists' });
        await expect(lists).toBeVisible();
        await expect(form(page)).toHaveCount(0);
        await clean(page, lists);
        await lists.getByRole('button', { name: 'Copy Storm lantern' }).click();
        await expect(lists).toBeHidden();
        await expect(form(page).getByLabel('Name')).toHaveValue('Storm lantern');
        await expect(form(page).getByLabel(/^Value/)).toHaveValue('40');
        await save(page, `custom-item-copied-${at}`);
        await clean(page);
      });
    });
  }

  // Purpose 6.
  test.describe(`the GM’s custom item (${scheme})`, () => {
    test.use({ viewport: { width: 1180, height: 820 }, colorScheme: scheme, reducedMotion: 'reduce' });

    test('from the GM’s view of a pack', async ({ page }) => {
      await page.goto('/layout.html?as=gm&new=pack&lr7=1&lr9=1&coin=1');
      await page.getByRole('button', { name: /The Drowned Marches/ }).click();
      await openTab(page, 'Players');
      await page.getByRole('button', { name: 'Open Wren of the Lantern Wardens’ pack' }).click();
      await page.getByRole('button', { name: 'Add item' }).click();
      await page.getByRole('dialog', { name: 'Add item' }).getByRole('button', { name: 'Custom item' }).click();
      await expect(form(page)).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      await save(page, `custom-item-gm-1180-${scheme}`);
      await clean(page);
    });
  });
}
