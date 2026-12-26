// Divide on the new Pack tab (#1882; docs/specs/pack-tab.md, PKT9; page 100, frames 100-P20, Q20), the app's own screen on
// the layout page (`?new=divide&coin=1&divided=…`, src/testing/layoutDivide.ts), in light and dark. In plain words:
//   1. The line at the top is level with the ✕. The circles stand at the right in columns, on a phone under the name.
//      A marked circle does not look like the others, and marking one moves nothing.
//   2. Two and eight who share, long names, 999, larger text, no coin, coin alone and an empty stash keep inside the
//      pop-up: no sideways scroll, targets of 44 px, axe clean. Each is saved as a picture.
//   3. Why nothing moves; a character who dies while it is open is named, and the circles go; the toast after Divide.
//   4. The letters keep inside their circle, two letters and larger text too.
//   5. A stash that can't be read says so in the pop-up, and again at a tap on Divide.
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

async function openDivide(page: Page, flag: string) {
  await page.goto(`/layout.html?as=player&new=divide&coin=1&divided=${flag}`);
  await page.getByRole('button', { name: /The Drowned Marches/ }).click();
  await openTab(page, 'Pack');
  await page.getByRole('button', { name: /^Party Stash/ }).click();
  await page.getByRole('region', { name: 'Party Stash' }).getByRole('button', { name: 'Divide' }).click();
  const sheet = page.getByRole('dialog', { name: 'Divide the stash' });
  await expect(sheet.locator('.divide-stash__coin')).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  return sheet;
}
type Sheet = Awaited<ReturnType<typeof openDivide>>;

const save = (page: Page, name: string) => page.screenshot({ path: `test-results/layout-screens/${name}.png` });

async function clean(page: Page, sheet: Sheet) {
  // Purpose 4: from the letters' own rects, at least 1 px inside the circle at each side.
  const tight = await sheet.locator('.divide-stash__circle > .portrait').evaluateAll((all) =>
    all.flatMap((e) => {
      const range = document.createRange();
      range.selectNodeContents(e.firstChild!);
      const [letters, circle] = [range.getBoundingClientRect(), e.getBoundingClientRect()];
      return letters.left < circle.left + 1 || letters.right > circle.right - 1 ? [e.textContent] : [];
    }),
  );
  expect(tight).toEqual([]);
  expect(await sheet.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
  for (const button of await allOf(sheet.getByRole('button'), { atLeast: 2 })) {
    const box = (await button.boundingBox())!;
    expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(43.5);
  }
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page)).toEqual([]);
}

for (const scheme of ['light', 'dark'] as const) {
  for (const size of SIZES) {
    const at = `${size.width}-${scheme}`;
    const wide = size.width >= 600;

    test.describe(`the new Divide (${size.width} px, ${scheme})`, () => {
      test.use({ viewport: size, deviceScaleFactor: 2, colorScheme: scheme, reducedMotion: 'reduce' });

      // Purpose 1: 100-P20 and 100-Q20.
      test('six who share, three things marked', async ({ page }) => {
        const sheet = await openDivide(page, 'six');
        await expect(sheet.locator('.divide-stash__coin')).toHaveText('Each gets 6 herons, 2 bits. 4 herons stay.');
        const circles = () => sheet.locator('.divide-stash__circle').evaluateAll((all) => all.map((e) => e.getBoundingClientRect()).map((r) => [Math.round(r.x), Math.round(r.y)]));
        const before = await circles();
        expect(before).toHaveLength(36);
        expect(new Set(before.map(([x]) => x)).size).toBe(6);
        for (const name of ['Wren of the Lantern Wardens gets Silver ewer','Brannoch gets Coil of rope', 'Dell gets Lamp oil']) await sheet.getByRole('button', { name }).click();
        expect(await circles()).toEqual(before);
        const look = (pressed: boolean) => sheet.locator(`.divide-stash__circle[aria-pressed="${pressed}"] > .portrait`).first().evaluate((e) => getComputedStyle(e).borderColor);
        expect(await look(true)).not.toBe(await look(false));
        await save(page, `divide-new-${at}`);

        const row = sheet.locator('.divide-stash__thing').first();
        const words = (await row.locator('.divide-stash__words').boundingBox())!;
        const group = (await row.locator('.divide-stash__circles').boundingBox())!;
        if (wide) expect(words.x + words.width).toBeLessThanOrEqual(group.x);
        else expect(words.y + words.height).toBeLessThanOrEqual(group.y + 1);
        const line = (await sheet.locator('.divide-stash__coin').boundingBox())!;
        const close = (await sheet.getByRole('button', { name: 'Close' }).boundingBox())!;
        expect(line.x + line.width).toBeLessThanOrEqual(close.x + 1);
        expect(line.y).toBeLessThan(close.y + close.height);
        await clean(page, sheet);
      });

      // Purpose 2: eight with long names, two letters where the first is shared, the dead one not there; then larger text.
      test('eight who share, long names and 999', async ({ page }) => {
        const sheet = await openDivide(page, 'eight');
        await expect(sheet.locator('.divide-stash__thing').first().locator('.divide-stash__circle')).toHaveText(['A', 'C', 'D', 'F', 'M', 'S', 'Wi', 'WO']);
        await sheet.getByRole('button', { name: 'Willow gets Copper kettle' }).click();
        await save(page, `divide-new-eight-${at}`);
        await clean(page, sheet);
      });

      test('larger text', async ({ page }) => {
        await page.addInitScript(() => localStorage.setItem('grimoire.textSize', 'larger'));
        const sheet = await openDivide(page, 'eight');
        await save(page, `divide-new-larger-${at}`);
        await clean(page, sheet);
      });

      // Purpose 2: the short states.
      for (const flag of ['two', 'things', 'coin', 'empty']) {
        test(`a short stash: ${flag}`, async ({ page }) => {
          const sheet = await openDivide(page, flag);
          await save(page, `divide-new-${flag}-${at}`);
          await clean(page, sheet);
        });
      }

      // Purpose 5.
      test('a stash that can’t be read', async ({ page }) => {
        await page.goto('/layout.html?as=player&new=divide&coin=1&divided=six');
        await page.getByRole('button', { name: /The Drowned Marches/ }).click();
        await openTab(page, 'Pack');
        await page.getByRole('button', { name: /^Party Stash/ }).click();
        const stash = page.getByRole('region', { name: 'Party Stash' });
        await expect(stash.getByRole('button', { name: 'Divide' })).toBeVisible();
        await page.evaluate(() => (window as unknown as { purseUnread: () => void }).purseUnread());
        await stash.getByRole('button', { name: 'Divide' }).click();
        const sheet = page.getByRole('dialog', { name: 'Divide the stash' });
        await expect(sheet.getByRole('alert')).toContainText('The stash couldn’t be read.');
        await page.evaluate(() => document.fonts.ready);
        await save(page, `divide-new-unread-${at}`);
        await clean(page, sheet);
        await sheet.getByRole('button', { name: 'Divide' }).click();
        await expect(page.getByText(/^The stash couldn’t be read/)).toHaveCount(2);
        expect(await accessibilityProblems(page)).toEqual([]);
      });

      // Purpose 3.
      test('why nothing moves, and the toast after Divide', async ({ page }) => {
        let sheet = await openDivide(page, 'empty');
        await sheet.getByRole('button', { name: 'Divide' }).click();
        await expect(page.getByText(/^Nothing would move/)).toBeVisible();
        await save(page, `divide-new-nothing-${at}`);
        expect(await accessibilityProblems(page)).toEqual([]);
        sheet = await openDivide(page, 'six');
        await sheet.getByRole('button', { name: 'Ash gets Silver ewer' }).click();
        await page.evaluate(() => (window as unknown as { fenDies: () => void }).fenDies());
        await sheet.getByRole('button', { name: 'Divide' }).click();
        await expect(page.getByText(/^Fen is dead/)).toBeVisible();
        await expect(sheet.locator('.divide-stash__circle')).toHaveCount(30);
        await save(page, `divide-new-dies-${at}`);
        expect(await accessibilityProblems(page)).toEqual([]);
        await page.keyboard.press('Escape');
        await expect(sheet.getByRole('button', { name: 'Ash gets Silver ewer' })).toHaveAttribute('aria-pressed', 'true');
        await sheet.getByRole('button', { name: 'Divide' }).click();
        await expect(page.locator('.toast')).toContainText('Divided: 8 herons and 2 bits each, 1 thing given.');
        await save(page, `divide-new-done-${at}`);
        expect(await layoutProblems(page)).toEqual([]);
      });
    });
  }
}
