// Add item on the new Pack tab (#1883; docs/specs/pack-tab.md, PKT10; page 100, frames 100-P21, P22, Q21, Q22), the app's
// own screen on the layout page (`?new=pack&p1=four&packPage=…`), in light and dark. In plain words:
//   1. The search, the types and the foot stay while the list scrolls; on a tablet the types stand in one line of one
//      width, on a phone four to a line, no word of theirs broken. An added row is − 1 + inside its row, and its words are whole.
//   2. A search that finds nothing: the words, and the one accent, as wide as the foot (#2321).
//   3. More types than fit scroll in their own strip; long names and 999 keep inside the screen.
//   4. The app's larger text: nothing is cut, nothing scrolls sideways but the strip.
//   5. A pop-up opened from here (a thing to read, the base of a magic armour) is a card of its own, on a phone too.
//   Each has targets of 44 px, no sideways scroll, is axe clean, and is saved as a picture.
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

const sheet = (page: Page) => page.getByRole('dialog', { name: 'Add item' });

async function openAdd(page: Page, flag: string) {
  await page.goto(`/layout.html?as=player&new=pack&p1=four&packPage=${flag}`);
  await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
  await openTab(page, 'Pack');
  await page.getByRole('button', { name: 'Add item', exact: true }).click();
  await expect(sheet(page).locator('.thing-row').first()).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

const save = (page: Page, name: string) => page.screenshot({ path: `test-results/layout-screens/${name}.png` });

async function clean(page: Page) {
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page)).toEqual([]);
}

const boxOf = async (page: Page, selector: string) => {
  const box = (await page.locator(selector).first().boundingBox())!;
  return { left: box.x, right: box.x + box.width, top: box.y, bottom: box.y + box.height, width: box.width };
};

/** Every row's words end before its plus, and its plus inside the list. */
async function rowsWhole(page: Page) {
  for (const row of await allOf(sheet(page).locator('.thing-row'), { atLeast: 3 })) {
    const out = await row.evaluate((e) => {
      const control = e.querySelector('.stepper')!.getBoundingClientRect();
      const list = e.closest('.pack-add__list')!.getBoundingClientRect();
      const range = document.createRange();
      const texts = document.createTreeWalker(e.querySelector('.thing-row__words')!, NodeFilter.SHOW_TEXT);
      let over = control.right > list.right;
      while (texts.nextNode()) {
        range.selectNodeContents(texts.currentNode);
        for (const r of range.getClientRects()) over ||= r.right > control.left;
      }
      return over;
    });
    expect(out, (await row.textContent()) ?? '').toBe(false);
  }
}

for (const scheme of ['light', 'dark'] as const) {
  for (const size of SIZES) {
    const at = `${size.width}-${scheme}`;
    const wide = size.width >= 600;

    test.describe(`Add item on the Pack tab (${size.width} px, ${scheme})`, () => {
      test.use({ viewport: size, colorScheme: scheme, reducedMotion: 'reduce' });

      // Purpose 1: 100-P21, Q21.
      test('the list, with one thing added', async ({ page }) => {
        await openAdd(page, '1');
        await sheet(page).getByRole('button', { name: 'Add Reed rope' }).click();
        await expect(sheet(page).getByText('You have 1, in the backpack')).toBeVisible();
        // As a finger leaves it: no ring on the plus.
        await page.evaluate(() => (document.activeElement as HTMLElement).blur());
        await save(page, `pack-add-${at}`);
        const tiles = await sheet(page).locator('.type-strip__tile').evaluateAll((all) => all.map((e) => ({ top: Math.round(e.getBoundingClientRect().top), width: Math.round(e.getBoundingClientRect().width) })));
        const lines = [...new Set(tiles.map((t) => t.top))].map((top) => tiles.filter((t) => t.top === top).length);
        expect(lines).toEqual(wide || tiles.length <= 4 ? [tiles.length] : [4, tiles.length - 4]);
        if (wide) expect(Math.max(...tiles.map((t) => t.width)) - Math.min(...tiles.map((t) => t.width))).toBeLessThanOrEqual(1);
        // No type's name is broken inside a word, and none runs out of its tile.
        expect(await sheet(page).locator('.type-strip__tile').evaluateAll((all) => all.filter((e) => e.scrollWidth > e.clientWidth).map((e) => e.textContent))).toEqual([]);
        await rowsWhole(page);
        await clean(page);
        // The last row, with the search and the foot still in view.
        const last = sheet(page).locator('.thing-row').last();
        await last.scrollIntoViewIfNeeded();
        await expect(sheet(page).getByLabel('Search items')).toBeInViewport({ ratio: 1 });
        await expect(sheet(page).getByRole('button', { name: 'Custom item' })).toBeInViewport({ ratio: 1 });
      });

      // Purpose 2: 100-P22, Q22.
      test('a search that finds nothing', async ({ page }) => {
        await openAdd(page, '1');
        await sheet(page).getByLabel('Search items').fill('eel hook of tin');
        const make = sheet(page).getByRole('button', { name: 'Make “eel hook of tin”' });
        await expect(make).toBeVisible();
        await expect(sheet(page).getByText('Nothing named “eel hook of tin” in your rules.')).toBeVisible();
        await save(page, `pack-add-none-${at}`);
        await expect(sheet(page).locator('.button-primary')).toHaveCount(1);
        const [card, button] = [await boxOf(page, '.dialog'), (await make.boundingBox())!];
        expect(Math.abs(button.x + button.width / 2 - (card.left + card.right) / 2)).toBeLessThanOrEqual(1);
        expect(button.width, 'as wide as the foot').toBeGreaterThan((card.right - card.left) * 0.85);
        await clean(page);
      });

      // Purpose 3: 999 of a thing with a long name, and more types than fit.
      test('long names, 999 and many types', async ({ page }) => {
        await openAdd(page, 'long');
        const strip = sheet(page).locator('.type-strip');
        await sheet(page).getByRole('button', { name: /^Add Glass trade beads/ }).click();
        await expect(sheet(page).getByText(/^You have 999, /)).toBeVisible();
        await save(page, `pack-add-long-${at}`);
        expect(await strip.evaluate((e) => e.scrollWidth > e.clientWidth)).toBe(true);
        expect(new Set(await strip.locator('.type-strip__tile').evaluateAll((all) => all.map((e) => Math.round(e.getBoundingClientRect().top)))).size).toBe(1);
        await rowsWhole(page);
        await clean(page);
        // The last type is reached in the strip; the page stays where it is.
        await strip.locator('.type-strip__tile').last().click();
        expect(await page.evaluate(() => document.scrollingElement!.scrollLeft)).toBe(0);
        await expect(strip.locator('.type-strip__tile').last()).toHaveAttribute('aria-pressed', 'true');
      });

      // Purpose 4.
      test('larger text', async ({ page }) => {
        await page.addInitScript(() => localStorage.setItem('grimoire.textSize', 'larger'));
        await openAdd(page, 'long');
        await sheet(page).getByRole('button', { name: /^Add Glass trade beads/ }).click();
        await expect(sheet(page).getByText(/^You have 999, /)).toBeVisible();
        await save(page, `pack-add-larger-${at}`);
        await rowsWhole(page);
        await clean(page);
      });

      // Purpose 5.
      test('the pop-ups over it', async ({ page }) => {
        await openAdd(page, 'long');
        await sheet(page).locator('.thing-row__open', { hasText: 'Reed rope' }).click();
        const read = page.getByRole('dialog', { name: 'Reed rope' });
        await expect(read).toBeVisible();
        await expect(read).not.toHaveClass(/dialog--sheet/);
        await save(page, `pack-add-read-${at}`);
        await clean(page);
        await page.keyboard.press('Escape');
        await sheet(page).getByRole('button', { name: /^Add Eelscale mail/ }).click();
        const base = page.getByRole('dialog', { name: 'Which base armour?' });
        await expect(base).toBeVisible();
        await expect(base).not.toHaveClass(/dialog--sheet/);
        await save(page, `pack-add-base-${at}`);
        await clean(page);
      });
    });
  }
}
