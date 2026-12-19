// The Purse tile and the coin's sheets on the Pack (K9, K10; mockup pack/07 PC1 to PC5, pack/08 PK6, approved
// 2026-11-13 and 2026-11-14; the tile LR-6, page 85, 85-A1 and 85-P1, approved 2026-12-10, which replaced the coin
// line), in a real browser at 375 px and on a landscape tablet. Purposes:
//   1. The Pack with its Purse tile, the coin's sheet, Spend with a refusal under the herons row, and Give to: no
//      sideways scrolling, every target at least 44 px, readable text, no serious accessibility problem.
//   2. The Purse tile is among the tiles: on a phone above the lists, on a tablet in the right column, under the load.
//   3. Five long coin names wrap inside the tile and its Purse button stays inside it, on the screen.
//   4. The GM on a character's Pack (K15, PC7 and PC8): the Purse tile, the sheet with Give coin and Take coin, Give
//      coin with its one accent, and Take coin refused under the row: no sideways scrolling, every target at least
//      44 px, readable text, no serious accessibility problem; the accent's words on one line.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { openTab } from './playerTabs.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

const SIZES = [
  { name: 'phone', width: 375, height: 812 },
  { name: 'tablet', width: 1180, height: 820 },
] as const;

async function openPack(page: Page, coin: '1' | 'messy' = '1') {
  await page.goto(`/layout.html?as=player&coin=${coin}`);
  await page.getByRole('button', { name: /The Drowned Marches/ }).click();
  await openTab(page, 'Pack');
  await expect(page.getByRole('heading', { name: 'Wren of the Lantern Wardens’ pack' })).toBeAttached();
}

/** The GM opens Wren's pack from the Players page (the "Pack" button on her row; PC7). */
async function openPackAsGm(page: Page) {
  await page.goto('/layout.html?as=gm&coin=1');
  await page.getByRole('button', { name: /The Drowned Marches/ }).click();
  await openTab(page, 'Players');
  await page.getByRole('button', { name: "Open Wren of the Lantern Wardens’ pack" }).click();
  await expect(page.getByRole('region', { name: 'Wren of the Lantern Wardens’ pack' })).toBeAttached();
}

/** The Purse tile's button (LR-6, 85-A1): named "Purse: <the coin's words>"; it opens the coin's sheet. */
const coinLine = (page: Page) => page.getByRole('button', { name: /^Purse: / });
/** The Purse tile itself: the first coin its figure, the rest its line. */
const purseTile = (page: Page) => page.locator('.tile').filter({ has: coinLine(page) });
/** The tile says the coin: its button's name and its text. */
async function coinShown(page: Page, words: string) {
  await expect(coinLine(page)).toHaveAttribute('aria-label', `Purse: ${words}`);
  const [first = '', ...rest] = words.split(', ');
  await expect(purseTile(page).locator('.tile__figure')).toHaveText(first);
  await expect(purseTile(page).locator('.tile__line')).toHaveText(rest.join(', '));
}

for (const size of SIZES) {
  test.describe(size.name, () => {
    test.use({ viewport: { width: size.width, height: size.height } });

    const scenes: { name: string; open: (page: Page) => Promise<void> }[] = [
      { name: 'pack-coin', open: (page) => coinShown(page, '12 crowns, 30 herons') },
      {
        name: 'pack-coin-sheet',
        open: async (page) => {
          await coinLine(page).click();
          await expect(page.getByRole('dialog', { name: 'Wren of the Lantern Wardens’ coin' })).toBeVisible();
        },
      },
      {
        name: 'pack-coin-spend-refused',
        open: async (page) => {
          await coinLine(page).click();
          await page.getByRole('button', { name: 'Spend' }).click();
          await page.getByRole('textbox', { name: 'Herons' }).fill('45');
          await page.getByRole('button', { name: 'Spend 45 herons' }).click();
          await expect(page.getByRole('alert')).toHaveText('Wren of the Lantern Wardens has 30 herons.');
        },
      },
      {
        name: 'pack-coin-give',
        open: async (page) => {
          await coinLine(page).click();
          await page.getByRole('button', { name: 'Give to' }).click();
          await page.getByRole('textbox', { name: 'Herons' }).fill('10');
          await page.getByRole('radio', { name: 'Party Stash' }).click();
          await expect(page.getByRole('button', { name: 'Put in 10 herons' })).toBeVisible();
        },
      },
    ];
    for (const scene of scenes) {
      test(`${scene.name}: no sideways scrolling, taps at least 44px, readable text, accessible`, async ({ page }) => {
        await openPack(page);
        await scene.open(page);
        await page.screenshot({ path: `test-results/layout-screens/${scene.name}-${size.width}.png`, fullPage: true });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });
    }

    // Purpose (FB-11, #1399): her 12 crowns and 30 herons weigh one a coin, so the load line says 42 of the load is coin,
    // and the line still fits its tile with no sideways scrolling.
    test('the load line counts her coin, one weight a coin', async ({ page }) => {
      await openPack(page);
      await expect(page.locator('.pack-tiles__load .tile__line')).toContainText('42 of them coin');
      await page.screenshot({ path: `test-results/layout-screens/fb11-load-coins-${size.width}.png`, fullPage: true });
      expect(await layoutProblems(page)).toEqual([]);
    });

    test(`the Purse tile sits ${size.name === 'phone' ? 'under the load, above the lists' : 'in the right column, under the load'}`, async ({ page }) => {
      await openPack(page);
      const line = (await purseTile(page).boundingBox())!;
      const load = (await page.locator('.pack-tiles__load').boundingBox())!;
      const list = (await page.locator('.pack__list').boundingBox())!;
      expect(line.y).toBeGreaterThanOrEqual(load.y + load.height - 1);
      if (size.name === 'phone') expect(line.y + line.height).toBeLessThanOrEqual(list.y + 1);
      else expect(line.x).toBeGreaterThanOrEqual(list.x + list.width);
    });

    // Purpose (FB-12, #1400; F-087): the coin's sheet shows Spend and Give to as the Pack's leaving buttons (the item
    // sheet's Give to and Drop), side by side in one group that fills the row, half each, one height, each with its icon
    // at the left of its word; light and dark.
    for (const scheme of ['light', 'dark'] as const) {
      test(`the coin's sheet: Spend and Give to share the row as the Pack's buttons (${scheme})`, async ({ page }) => {
        await page.emulateMedia({ colorScheme: scheme });
        await openPack(page);
        await coinLine(page).click();
        const sheet = page.getByRole('dialog', { name: 'Wren of the Lantern Wardens’ coin' });
        const group = sheet.locator('.button-group');
        const spend = group.getByRole('button', { name: 'Spend' });
        const give = group.getByRole('button', { name: 'Give to' });
        await expect(spend).toHaveClass(/button-secondary--leaving/);
        await expect(give).toHaveClass(/button-secondary--leaving/);
        const row = (await group.boundingBox())!;
        const a = (await spend.boundingBox())!;
        const b = (await give.boundingBox())!;
        // Side by side on one line, Spend first, one height, half the row each (the 8 px gap between them).
        expect(Math.abs(a.y - b.y)).toBeLessThan(1);
        expect(a.x).toBeLessThan(b.x);
        expect(Math.abs(a.height - b.height)).toBeLessThan(1);
        expect(Math.abs(a.width - b.width)).toBeLessThan(1);
        expect(a.width + b.width).toBeGreaterThan(row.width - 12);
        for (const button of [spend, give]) {
          const icon = (await button.locator('svg').boundingBox())!;
          const box = (await button.boundingBox())!;
          expect(icon.x).toBeLessThan(box.x + box.width / 2);
        }
        await page.screenshot({ path: `test-results/layout-screens/fb12-purse-buttons-${size.width}-${scheme}.png`, fullPage: true });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });
    }

    // Purpose (the lead, 2026-11-14): the accent is a stacked button, its icon at the left of words (#1130) that keep the amount on one
    // line, and at least 88 px wide.
    test('the accent "Spend 2 herons" keeps its words on one line beside its icon, at least 88 px wide', async ({ page }) => {
      await openPack(page);
      await coinLine(page).click();
      await page.getByRole('button', { name: 'Spend' }).click();
      await page.getByRole('textbox', { name: 'Herons' }).fill('2');
      const button = page.getByRole('button', { name: 'Spend 2 herons' });
      const box = (await button.boundingBox())!;
      const icon = (await button.locator('svg').boundingBox())!;
      const words = await button.locator('span').evaluate((el) => {
        const range = document.createRange();
        range.selectNodeContents(el);
        const r = el.getBoundingClientRect();
        return { lines: new Set([...range.getClientRects()].map((c) => Math.round(c.top))).size, left: r.left, mid: (r.top + r.bottom) / 2 };
      });
      expect(box.width).toBeGreaterThanOrEqual(88);
      expect(words.lines).toBe(1);
      // The icon at the left of the words, level with them (#1130).
      expect(icon.x + icon.width).toBeLessThanOrEqual(words.left + 1);
      expect(Math.abs(icon.y + icon.height / 2 - words.mid)).toBeLessThan(4);
    });

    test('five long coin names wrap inside the tile, its Purse button inside it and on the screen', async ({ page }) => {
      await openPack(page, 'messy');
      await coinShown(page, '2 moon-silver crowns of the Old Causeway, 999 heron marks, 120 reed-bits, 7 drowned pennies, 3 lantern tokens');
      const box = (await purseTile(page).boundingBox())!;
      const button = (await coinLine(page).boundingBox())!;
      const words = (await purseTile(page).locator('.tile__line').boundingBox())!;
      expect(box.x + box.width).toBeLessThanOrEqual(size.width);
      expect(button.x + button.width).toBeLessThanOrEqual(box.x + box.width + 1);
      expect(words.x + words.width).toBeLessThanOrEqual(box.x + box.width + 1);
      expect(button.height).toBeGreaterThanOrEqual(44);
      expect(await layoutProblems(page)).toEqual([]);
    });
  });
}

// The GM's pictures at the phone's width and the iPad's (K15: the lead looks at 375 and 1024 before the merge).
for (const size of [{ name: 'gm-phone', width: 375, height: 812 }, { name: 'gm-ipad', width: 1024, height: 768 }] as const) {
  test.describe(size.name, () => {
    test.use({ viewport: { width: size.width, height: size.height } });

    const gmScenes: { name: string; open: (page: Page) => Promise<void> }[] = [
      { name: 'pack-coin-gm', open: (page) => coinShown(page, '12 crowns, 30 herons') },
      {
        name: 'pack-coin-gm-sheet',
        open: async (page) => {
          await coinLine(page).click();
          await expect(page.getByRole('dialog', { name: 'Wren of the Lantern Wardens’ coin' })).toBeVisible();
          await expect(page.getByRole('button', { name: 'Take coin' })).toBeVisible();
        },
      },
      {
        name: 'pack-coin-gm-give',
        open: async (page) => {
          await coinLine(page).click();
          await page.getByRole('button', { name: 'Give coin' }).click();
          await page.getByRole('textbox', { name: 'Herons' }).fill('40');
          await expect(page.getByRole('button', { name: 'Give Wren of the Lantern Wardens 40 herons' })).toBeVisible();
        },
      },
      {
        name: 'pack-coin-gm-take',
        open: async (page) => {
          await coinLine(page).click();
          await page.getByRole('button', { name: 'Take coin' }).click();
          await page.getByRole('textbox', { name: 'Herons' }).fill('10');
          await expect(page.getByRole('button', { name: 'Take 10 herons' })).toBeVisible();
          // One accent on the sheet (sa-1).
          await expect(page.getByRole('dialog').locator('.button-primary')).toHaveCount(1);
        },
      },
      {
        name: 'pack-coin-gm-take-refused',
        open: async (page) => {
          await coinLine(page).click();
          await page.getByRole('button', { name: 'Take coin' }).click();
          await page.getByRole('textbox', { name: 'Herons' }).fill('45');
          await page.getByRole('button', { name: 'Take 45 herons' }).click();
          await expect(page.getByRole('alert')).toHaveText('Wren of the Lantern Wardens has 30 herons.');
        },
      },
    ];
    for (const scene of gmScenes) {
      test(`${scene.name}: no sideways scrolling, taps at least 44px, readable text, accessible`, async ({ page }) => {
        await openPackAsGm(page);
        await scene.open(page);
        await page.screenshot({ path: `test-results/layout-screens/${scene.name}-${size.width}.png`, fullPage: true });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });
    }
  });
}
