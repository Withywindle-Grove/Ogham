// Modifiers and qualities on the custom item's form (#2229, part B; docs/specs/pack-tab.md, PKT13; page 100: 100-P33, P34
// approved 2026-12-26; P35, P36 and the phone's Q33 to Q36 by Claude), the app's own screen on the layout page, in light and
// dark. In plain words:
//   1. 100-P33, Q33: the two rows. On a tablet the name is at the left and the chips end at the boxes' right edge; on a
//      phone the name has a line of its own and the chips start under it. The chip that is on is filled with ink.
//   2. 100-P34, P35: one's own modifier and one's own quality are cards of their own over the form, narrower than it, also
//      on a phone, where the form is a sheet from the foot; the form stays behind. The five boxes share both edges.
//   3. 100-P36: the list of qualities is a card too; "Custom quality" stays in sight under a list that scrolls, as
//      wide as the rows and 56 px high (std-6; #2511, approved 2026-12-29).
//   4. The thing's pop-up says its weight and its value with the modifier's name.
//   5. Twelve modifiers, a long name and long words, at the standard and the larger text, break nothing.
// Each state keeps inside the screen: no sideways scroll, targets of 44 px, no old typeface (#2511), axe clean, and is saved
// as a picture.
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, allOf, layoutProblems, oldTypefaces, waitForSettled } from './checks.ts';
import { openTab } from './playerTabs.ts';

const SIZES = [
  { width: 1440, height: 900 },
  { width: 1180, height: 820 },
  { width: 1024, height: 768 },
  { width: 820, height: 1180 },
  { width: 375, height: 812 },
] as const;
const LONG = 'Quenched in the drowned market at the edge of the long fen';

const dialog = (page: Page, name: string) => page.getByRole('dialog', { name, exact: true });
const form = (page: Page) => dialog(page, 'Custom item');
const save = (page: Page, name: string) => page.screenshot({ path: `test-results/layout-screens/${name}.png` });

/** The form for a weapon named "Eel hook"; `made`: how many modifiers and qualities the setting has (layoutMadeThings.ts). */
async function openForm(page: Page, made: '1' | 'many') {
  await page.goto(`/layout.html?as=player&new=pack&lr7=1&lr9=1&coin=1&made=${made}`);
  await page.getByRole('button', { name: /The Drowned Marches/ }).click();
  await openTab(page, 'Pack');
  await page.getByRole('button', { name: 'Add item' }).click();
  await dialog(page, 'Add item').getByRole('button', { name: 'Custom item' }).click();
  await expect(form(page)).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  await form(page).getByLabel('Name').fill('Eel hook');
  await form(page).getByRole('button', { name: 'Weapon', exact: true }).click();
  await form(page).getByLabel('Damage').fill('d4');
  await form(page).getByLabel('Weight', { exact: true }).fill('3');
  await form(page).getByLabel(/^Value/).fill('2');
}

async function openOwn(page: Page) {
  await form(page).getByRole('button', { name: 'Add a modifier' }).click();
  const own = dialog(page, 'Your own modifier');
  await own.getByLabel('Name').fill('Tide-forged');
  await own.getByLabel('What it does').fill('Quenched in the sea at the spring tide. It never rusts.');
  for (const figure of ['Attack', 'Damage', 'Weight', 'Value']) await own.getByRole('button', { name: `Raise ${figure}` }).click();
  return own;
}

async function clean(page: Page, over: Locator) {
  expect(await layoutProblems(page)).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  expect(await over.evaluate((e) => e.scrollWidth <= e.clientWidth)).toBe(true);
  const small: string[] = [];
  for (const target of await allOf(over.locator('button, input, textarea'), { atLeast: 3 })) {
    const box = await target.boundingBox();
    if (box && (box.height < 44 || box.width < 44)) small.push(`${(await target.getAttribute('aria-label')) ?? (await target.innerText())}: ${box.width}×${box.height}`);
  }
  expect(small).toEqual([]);
  expect(await oldTypefaces(over)).toEqual([]);
  expect(await accessibilityProblems(page)).toEqual([]);
}

const rects = (over: Locator, selector: string) =>
  over.locator(selector).evaluateAll((all) =>
    all.map((e) => {
      const r = e.getBoundingClientRect();
      return { left: Math.round(r.left), right: Math.round(r.right), top: Math.round(r.top), bottom: Math.round(r.bottom), width: Math.round(r.width) };
    }),
  );

/** A card of its own: inside the form's width, off the screen's foot, with the form behind it. */
async function isCard(page: Page, over: Locator) {
  await waitForSettled(page, 'isCard');
  await expect(page.locator('.custom-item')).toBeVisible();
  const card = (await over.boundingBox())!;
  const sheet = (await page.locator('.dialog', { has: page.locator('.custom-item') }).first().boundingBox())!;
  expect(card.width).toBeLessThan(sheet.width);
  expect(card.x).toBeGreaterThan(sheet.x);
  expect(card.y + card.height).toBeLessThan(page.viewportSize()!.height);
}

/** Purpose 3: "Custom quality" starts and ends with the rows over it, and is 56 px high. */
async function customFillsRow(list: Locator) {
  const [rows] = await rects(list, '.condition-rows');
  const [custom] = await rects(list, '.dialog__actions > button');
  expect(Math.abs(custom!.left - rows!.left)).toBeLessThanOrEqual(1);
  expect(Math.abs(custom!.right - rows!.right)).toBeLessThanOrEqual(1);
  expect(Math.abs(custom!.bottom - custom!.top - 56)).toBeLessThanOrEqual(1);
}

for (const scheme of ['light', 'dark'] as const) {
  for (const size of SIZES) {
    const at = `${size.width}-${scheme}`;
    const phone = size.width < 700;
    const frame = (n: number) => `100-${phone ? 'Q' : 'P'}${n}`;

    test.describe(`modifiers and qualities (${size.width} px, ${scheme})`, () => {
      test.use({ viewport: size, colorScheme: scheme, reducedMotion: 'reduce' });

      // Purposes 1 to 4: the walk that 100-P33 to P36 draw, to the thing's own pop-up.
      test('as drawn', async ({ page }) => {
        await openForm(page, '1');
        const own = await openOwn(page);
        await save(page, `${frame(34)}-own-modifier-${at}`);
        await isCard(page, own);
        const boxes = await rects(own, '.typed-stepper');
        expect(boxes).toHaveLength(5);
        expect([new Set(boxes.map((b) => b.left)).size, new Set(boxes.map((b) => b.right)).size]).toEqual([1, 1]);
        await clean(page, own);
        await own.getByRole('button', { name: 'Add', exact: true }).click();
        await expect(own).toHaveCount(0);

        await form(page).getByRole('button', { name: 'Add a quality' }).click();
        const list = dialog(page, 'Qualities');
        await list.getByRole('button', { name: 'Add: Melee' }).click();
        await save(page, `${frame(36)}-qualities-${at}`);
        await isCard(page, list);
        await customFillsRow(list);
        await clean(page, list);
        await list.getByRole('button', { name: 'Custom quality' }).click();
        const quality = dialog(page, 'Your own quality');
        await quality.getByLabel('Name').fill('Snags nets');
        await quality.getByLabel('What it does').fill('The barb holds a net or a rope until somebody cuts it free.');
        await save(page, `${frame(35)}-own-quality-${at}`);
        await isCard(page, quality);
        await clean(page, quality);
        await quality.getByRole('button', { name: 'Add', exact: true }).click();

        await save(page, `${frame(33)}-modifiers-${at}`);
        const [modifiers, qualities] = await allOf(form(page).locator('.custom-item__row--chips'), { atLeast: 2 });
        const [box] = await rects(form(page), '.typed-stepper');
        for (const row of [modifiers!, qualities!]) {
          const [name] = await rects(row, '.custom-item__label > span');
          const chips = await rects(row, '.custom-item__mark');
          if (phone) {
            expect(chips[0]!.left).toBe(name!.left);
            expect(chips[0]!.top).toBeGreaterThanOrEqual(name!.bottom);
          } else {
            expect(Math.max(...chips.map((c) => c.right))).toBe(box!.right);
            expect(Math.min(...chips.map((c) => c.left))).toBeGreaterThan(name!.right);
          }
        }
        // On is ink with the page's colour for its words; off is not.
        const fill = (name: string) => modifiers!.getByRole('button', { name }).evaluate((e) => [getComputedStyle(e).backgroundColor, getComputedStyle(e).color]);
        const [on, off] = [await fill('Tide-forged'), await fill('Iron')];
        expect(on[0]).toBe(off[1]);
        expect(on[0]).not.toBe(off[0]);
        await clean(page, form(page));

        await form(page).locator('.dialog__actions').getByRole('button', { name: 'Add', exact: true }).click();
        await expect(form(page)).toHaveCount(0);
        await page.getByRole('button', { name: /^Eel hook/ }).first().click();
        const thing = dialog(page, 'Eel hook');
        await expect(thing).toContainText(/Weight\s*4, Tide-forged \+1/);
        await expect(thing).toContainText(/Value\s*4 bits, Tide-forged ×2/);
        await save(page, `made-thing-${at}`);
        await clean(page, thing);
      });

      // Purpose 5: at the standard size, then at the app's larger text.
      for (const text of ['standard', 'larger'] as const) {
        test(`twelve modifiers and long words, ${text} text`, async ({ page }) => {
          await page.addInitScript((chosen) => localStorage.setItem('grimoire.textSize', chosen), text);
          await openForm(page, 'many');
          await form(page).getByRole('button', { name: LONG, exact: true }).click();
          await form(page).getByRole('button', { name: 'Add a modifier' }).click();
          const own = dialog(page, 'Your own modifier');
          await own.getByLabel('Name').fill(`${LONG} `);
          await own.getByLabel('What it does').fill('The smiths of the ferry guild quench it three times: in sea water, in marsh water and in eel oil. It smells of eels.');
          await own.getByLabel('Weight', { exact: true }).fill('−9999');
          await own.getByLabel('Value', { exact: true }).fill('×100');
          // The name is there already: Add says so, never over its own button, and the card stays.
          await own.getByRole('button', { name: 'Add', exact: true }).click();
          await expect(page.getByText('Give this one another name.')).toBeVisible();
          const [said, foot] = [(await page.locator('.toast').boundingBox())!, (await own.getByRole('button', { name: 'Add', exact: true }).boundingBox())!];
          expect(said.y + said.height <= foot.y || said.y >= foot.y + foot.height).toBe(true);
          await save(page, `own-modifier-long-${text}-${at}`);
          await clean(page, own);
          await own.getByRole('button', { name: 'Close' }).click();

          await form(page).getByRole('button', { name: 'Add a quality' }).click();
          const list = dialog(page, 'Qualities');
          await list.getByRole('button', { name: `Add: ${LONG}` }).click();
          await save(page, `qualities-long-${text}-${at}`);
          await expect(list.getByRole('button', { name: 'Custom quality' })).toBeInViewport({ ratio: 1 });
          await customFillsRow(list);
          await clean(page, list);
          await list.getByRole('button', { name: 'Close' }).click();
          await save(page, `custom-item-many-${text}-${at}`);
          const [panel] = await rects(form(page), '.custom-item__panel');
          for (const chip of await rects(form(page), '.custom-item__mark')) {
            expect(chip.left).toBeGreaterThan(panel!.left);
            expect(chip.right).toBeLessThan(panel!.right);
          }
          await clean(page, form(page));
        });
      }
    });
  }
}
