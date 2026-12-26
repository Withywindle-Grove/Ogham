// Equipment rules and Equipment lists (LR-9, #1030; spec 10a; page 85, frames 85-G1, 85-G2 and 85-P1, approved
// 2026-12-10, pt-53), on Wren's Pack with ?lr9=1 (gear's rules and weapons in the layout page's two packs). In a real
// browser at 1180 × 820 and 375 px, light and dark. Purposes, in plain words:
//   1. 85-A1, 85-P1: the tab's button group reads "Equipment rules" and "Equipment lists" on the tablet, "Rules" and
//      "Lists" on the phone, both buttons one height, every target 44 px.
//   2. 85-G1: Equipment rules, the contents at the left on the tablet (over the page on the phone) and the page in
//      the book format: no sideways scrolling, every target at least 44 px, no serious accessibility problem.
//   3. 85-G2: Equipment lists, the search with "All packs ▾", the type group and a table a type: the same checks; a
//      row opens the item's entry over the lists, in its own form (a card, never the sheet from the foot).
//   4. A 45-letter name, a weight of 999 and a 45-letter heading (?lr9=messy) break nothing at either width.
// Each run saves a picture of the frame into layout-screens, for the side-by-side with the mockup.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, allOf, layoutProblems } from './checks.ts';
import { openTab } from './playerTabs.ts';

const SIZES = [
  { name: 'tablet', width: 1180, height: 820 },
  { name: 'phone', width: 375, height: 812 },
] as const;
const SCHEMES = ['light', 'dark'] as const;

async function openPack(page: Page, flag = '1') {
  await page.goto(`/layout.html?as=player&lr9=${flag}`);
  await page.getByRole('button', { name: /The Drowned Marches/ }).click();
  await openTab(page, 'Pack');
  await expect(page.getByRole('button', { name: 'Equipment rules' })).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

/** The top row's Equipment tile, then its button for `name` (page 100). */
async function fromTile(page: Page, name: 'Equipment rules' | 'Equipment lists') {
  const tile = page.getByRole('button', { name: 'Equipment', exact: true });
  if ((await tile.getAttribute('aria-expanded')) !== 'true') await tile.click();
  await page.getByRole('group', { name: 'Equipment' }).getByRole('button', { name: name === 'Equipment rules' ? 'Rules' : 'Lists' }).click();
}

async function openSheet(page: Page, name: 'Equipment rules' | 'Equipment lists', flag = '1') {
  await page.goto(`/layout.html?as=player&new=pack&lr9=${flag}`);
  await page.getByRole('button', { name: /The Drowned Marches/ }).click();
  await openTab(page, 'Pack');
  await fromTile(page, name);
  await expect(page.getByRole('dialog', { name })).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

const noSidewaysScroll = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);

/** Every button in the open pop-up is a 44 px target. */
async function smallTargets(page: Page, dialog: string): Promise<string[]> {
  const buttons = page.getByRole('dialog', { name: dialog }).getByRole('button');
  const small: string[] = [];
  for (const button of await allOf(buttons, { atLeast: 1 })) {
    const box = await button.boundingBox();
    if (box && (box.height < 44 || box.width < 44)) small.push(`${(await button.getAttribute('aria-label')) ?? (await button.innerText())}: ${box.width}×${box.height}`);
  }
  return small;
}

for (const scheme of SCHEMES) {
  test.describe(`Equipment rules and lists (${scheme})`, () => {
    test.use({ colorScheme: scheme });

    for (const size of SIZES) {
      const phone = size.name === 'phone';

      test(`${phone ? '85-P1' : '85-A1'}: the tab's rules and lists buttons (${size.width} px, ${scheme})`, async ({ page }) => {
        await page.setViewportSize({ width: size.width, height: size.height });
        await openPack(page);
        const rules = page.getByRole('button', { name: 'Equipment rules' });
        const lists = page.getByRole('button', { name: 'Equipment lists' });
        await expect(rules).toHaveText(phone ? 'Rules' : 'Equipment rules');
        await expect(lists).toHaveText(phone ? 'Lists' : 'Equipment lists');
        await rules.scrollIntoViewIfNeeded();
        const [a, b] = [(await rules.boundingBox())!, (await lists.boundingBox())!];
        expect(a.height).toBeGreaterThanOrEqual(44);
        expect(Math.abs(a.height - b.height)).toBeLessThan(1);
        expect(Math.abs(a.y - b.y)).toBeLessThan(1);
        await page.screenshot({ path: `test-results/layout-screens/lr9-gear-buttons-${size.width}-${scheme}.png` });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await noSidewaysScroll(page)).toBe(true);
      });

      test(`85-G1: Equipment rules (${size.width} px, ${scheme})`, async ({ page }) => {
        await page.setViewportSize({ width: size.width, height: size.height });
        await openSheet(page, 'Equipment rules');
        const sheet = page.getByRole('dialog', { name: 'Equipment rules' });
        // The first heading of the contents is the page open (the pack on top of the stack first, as the setting's).
        const first = await sheet.getByRole('navigation', { name: 'Contents' }).getByRole('button').first().innerText();
        await expect(sheet.getByRole('article').getByRole('heading', { level: 3 })).toHaveText(first);
        await sheet.getByRole('button', { name: 'Equipment', exact: true }).click();
        await expect(sheet.getByRole('article')).toContainText('Buying gear');
        const contents = (await sheet.getByRole('navigation', { name: 'Contents' }).boundingBox())!;
        const words = (await sheet.getByRole('article').boundingBox())!;
        // The contents at the left on the tablet (85-G1), over the page on the phone.
        if (phone) expect(words.y).toBeGreaterThanOrEqual(contents.y + contents.height);
        else expect(words.x).toBeGreaterThanOrEqual(contents.x + contents.width);
        await page.screenshot({ path: `test-results/layout-screens/85-G1-equipment-rules-${size.width}-${scheme}.png` });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await noSidewaysScroll(page)).toBe(true);
        expect(await smallTargets(page, 'Equipment rules')).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });

      test(`85-G2: Equipment lists, and a row's entry over it (${size.width} px, ${scheme})`, async ({ page }) => {
        await page.setViewportSize({ width: size.width, height: size.height });
        await openSheet(page, 'Equipment lists');
        const sheet = page.getByRole('dialog', { name: 'Equipment lists' });
        await expect(sheet.getByRole('region', { name: 'Weapon' })).toBeVisible();
        await page.screenshot({ path: `test-results/layout-screens/85-G2-equipment-lists-${size.width}-${scheme}.png` });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await noSidewaysScroll(page)).toBe(true);
        expect(await smallTargets(page, 'Equipment lists')).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);

        await sheet.getByRole('button', { name: /^Eel knife/ }).click();
        const read = page.getByRole('dialog', { name: 'Eel knife' });
        await expect(read).toBeVisible();
        // Its own form: never the sheet from the foot, so it does not cover the page's whole width on a tablet.
        if (!phone) expect((await read.boundingBox())!.width).toBeLessThan(size.width);
        await page.screenshot({ path: `test-results/layout-screens/lr9-item-entry-${size.width}-${scheme}.png` });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await noSidewaysScroll(page)).toBe(true);
      });

      test(`a 45-letter name, 999 and a long heading break nothing (${size.width} px, ${scheme})`, async ({ page }) => {
        await page.setViewportSize({ width: size.width, height: size.height });
        await openSheet(page, 'Equipment lists', 'messy');
        const sheet = page.getByRole('dialog', { name: 'Equipment lists' });
        await expect(sheet.getByRole('row', { name: /Long barbed eel hook of the drowned ferrymen/ })).toContainText('999');
        await page.screenshot({ path: `test-results/layout-screens/lr9-lists-messy-${size.width}-${scheme}.png` });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await noSidewaysScroll(page)).toBe(true);
        expect(await smallTargets(page, 'Equipment lists')).toEqual([]);
        await sheet.getByRole('button', { name: 'Close' }).first().click();

        await fromTile(page, 'Equipment rules');
        const rules = page.getByRole('dialog', { name: 'Equipment rules' });
        await rules.getByRole('button', { name: 'Carrying the boats of the drowned ferrymen' }).click();
        await expect(rules.getByRole('article')).toContainText('999 coins');
        await page.screenshot({ path: `test-results/layout-screens/lr9-rules-messy-${size.width}-${scheme}.png` });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await noSidewaysScroll(page)).toBe(true);
        expect(await smallTargets(page, 'Equipment rules')).toEqual([]);

        // F-072 (#1367): plain words a line each, with heading lines and a "|" table, set out as a book page.
        await rules.getByRole('button', { name: 'Burden by the line' }).click();
        await expect(rules.getByRole('article').getByRole('table')).toContainText('Silver ring of the drowned ferrymen');
        await rules.getByRole('article').getByRole('table').scrollIntoViewIfNeeded();
        await page.screenshot({ path: `test-results/layout-screens/lr9-rules-plain-lines-${size.width}-${scheme}.png` });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await noSidewaysScroll(page)).toBe(true);
      });

      // F-074 (ff-8; page 94, 94-8B and 94-P4, approved 2026-12-18; #1374). Purpose: with eleven types, one with a long
      // name (?lr9=types), the tablet shows every type as a chip that wraps inside the sheet, 44 px tall, the chosen one
      // filled with ✓; the phone shows one "Type: … ▾" picker, 44 px tall across the sheet, that narrows the lists; and
      // neither scrolls the page sideways or has a serious accessibility problem.
      test(`${phone ? '94-P4' : '94-8B'}: Equipment lists' type (${size.width} px, ${scheme})`, async ({ page }) => {
        await page.setViewportSize({ width: size.width, height: size.height });
        await openSheet(page, 'Equipment lists', 'types');
        const sheet = page.getByRole('dialog', { name: 'Equipment lists' });
        if (phone) {
          await expect(sheet.getByRole('group', { name: 'Type' })).toHaveCount(0);
          const picker = sheet.getByRole('combobox', { name: 'Type' });
          await picker.selectOption({ label: 'Harness, saddles and riding tack' });
          await expect(sheet.locator('.equipment-filters__face')).toContainText('Type: Harness, saddles and riding tack');
          await expect(sheet.getByRole('region', { name: 'Harness, saddles and riding tack' })).toBeVisible();
          const face = (await sheet.locator('.equipment-filters__face').boundingBox())!;
          const select = (await picker.boundingBox())!;
          const search = (await sheet.getByLabel('Search the lists').boundingBox())!;
          expect(face.height).toBeGreaterThanOrEqual(44);
          // The unseen select covers the whole face, so a tap anywhere on it opens the list.
          expect(Math.abs(select.width - face.width)).toBeLessThan(1);
          expect(Math.abs(select.height - face.height)).toBeLessThan(1);
          // Across the sheet: it starts where the search starts.
          expect(Math.abs(face.x - search.x)).toBeLessThan(1);
          await page.screenshot({ path: `test-results/layout-screens/94-P4-type-picker-${size.width}-${scheme}.png` });
        } else {
          const group = sheet.getByRole('group', { name: 'Type' });
          await group.getByRole('button', { name: 'Blades and staves' }).click();
          await expect(group.getByRole('button', { name: 'Blades and staves' })).toHaveText('✓ Blades and staves');
          await expect(group.getByRole('button', { name: 'Blades and staves' })).toHaveAttribute('aria-pressed', 'true');
          const chips = await allOf(group.getByRole('button'), { atLeast: 12 });
          const box = (await group.boundingBox())!;
          const tops = new Set<number>();
          for (const chip of chips) {
            const b = (await chip.boundingBox())!;
            expect(b.height).toBeGreaterThanOrEqual(44);
            expect(b.x + b.width).toBeLessThanOrEqual(box.x + box.width + 0.5);
            tops.add(Math.round(b.y));
          }
          // The chips wrap: more than one row, all in view without scrolling the group sideways.
          expect(tops.size).toBeGreaterThan(1);
          await page.screenshot({ path: `test-results/layout-screens/94-8B-type-chips-${size.width}-${scheme}.png` });
        }
        expect(await layoutProblems(page)).toEqual([]);
        expect(await noSidewaysScroll(page)).toBe(true);
        expect(await smallTargets(page, 'Equipment lists')).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });

      // F-073 (#1367): beside a row with long qualities the Item column fell to a few letters, so names broke every three
      // or four letters. Purpose: on the phone no word of an item's name breaks; on the tablet each name's first two
      // words fit on one line; and the lists still never scroll the page sideways.
      test(`F-073: the Item column is wide enough to read a name (${size.width} px, ${scheme})`, async ({ page }) => {
        await page.setViewportSize({ width: size.width, height: size.height });
        await openSheet(page, 'Equipment lists', 'messy');
        const sheet = page.getByRole('dialog', { name: 'Equipment lists' });
        await expect(sheet.getByRole('row', { name: /Eelbane tincture/ })).toBeVisible();
        await page.screenshot({ path: `test-results/layout-screens/lr9-lists-item-column-${size.width}-${scheme}.png` });
        // Each name's box against its longest word and, on the tablet, its first two words, as its own font sets them.
        const cut = await sheet.locator('.equipment-lists__open b').evaluateAll(
          (names, tablet) =>
            names.flatMap((name) => {
              const style = getComputedStyle(name);
              const pen = document.createElement('canvas').getContext('2d')!;
              pen.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
              const words = (name.textContent ?? '').split(/\s+/).filter(Boolean);
              const need = tablet ? pen.measureText(words.slice(0, 2).join(' ')).width : Math.max(...words.map((w) => pen.measureText(w).width));
              const width = name.getBoundingClientRect().width;
              return width + 1 < need ? [`${name.textContent}: ${Math.round(width)} px for ${Math.round(need)} px`] : [];
            }),
          !phone,
        );
        expect(cut).toEqual([]);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await noSidewaysScroll(page)).toBe(true);
      });
    }
  });
}
