// The GM's sheet for a made thing (MG-3, #1033; page 85, 85-D2, approved 2026-12-10, redrawn and approved 17 Dec 2026;
// its card in Notices, page 92, 92-2), read in a real browser at 1180 and 375 px, light and dark. Purposes, in plain
// words:
//   1. A tap on the made thing's card in Notices ("Made: …") opens its sheet: the name in the book's heading (in the
//      accent, as the item sheet's), "Made by …, today. Waiting in Notices.", Type and Weight, its words, and Edit,
//      Send back and Approve as one group of one height and width, 44 px targets, Approve the one accent.
//   2. Edit turns the sheet into the make form, the same form the make sheet shows (MG-2's `MakeItemFields`).
//   3. A 45-letter name, 999 of them at 999 coins, wraps: nothing is cut off or scrolls sideways.
//   4. Each passes the page's checks and axe finds no serious problem.
//   5. From the GM's own view of Wren's pack (Players › Inventory, its waiting list), the made thing opens the same sheet
//      (#1456): the heading in the accent, as the item sheet's, and the same one group.
// Named pictures go to test-results/layout-screens for sitting C. Every name is invented (hard rule 2).
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';
import { openTab } from './playerTabs.ts';

const SIZES = [
  { name: '375', width: 375, height: 812 },
  { name: '1180', width: 1180, height: 820 },
] as const;

/** The place page with a made thing waiting (`madeUp`): Notices open, the card's title tapped; gives the sheet. */
async function openSheet(page: Page, madeUp: '1' | 'messy', name: string) {
  await page.goto(`/layout.html?as=gm&placePage=spot&session=running&madeUp=${madeUp}`);
  await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
  await page.getByRole('button', { name: /^Notices, \d+ waiting$/ }).click();
  await page.getByRole('dialog', { name: 'Notices' }).getByRole('button', { name: new RegExp(`^Made: ${name}`) }).click();
  const sheet = page.getByRole('dialog', { name: new RegExp(`^${name}`) });
  await expect(sheet).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  return sheet;
}

/**
 * The sheet's heading is the book's, in the colour the item sheet's heading has: the accent (ItemSheet.css), read from a
 * probe on the page so the light and dark accents are both checked (delta review of PR 1060, finding 2).
 */
async function headingIsTheItemSheets(sheet: ReturnType<Page['getByRole']>, name: RegExp) {
  const heading = sheet.getByRole('heading', { name });
  await expect(heading).toHaveClass(/book-heading/);
  const [colour, accent] = await heading.evaluate((el) => {
    const probe = document.createElement('span');
    probe.style.color = 'var(--accent)';
    document.body.append(probe);
    const want = getComputedStyle(probe).color;
    probe.remove();
    return [getComputedStyle(el).color, want];
  });
  expect(colour).toBe(accent);
}

/** The GM's own view of Wren's pack (Players › Inventory › Whose pack), its waiting list, the made thing tapped (#1456). */
async function openFromPack(page: Page, name: string) {
  await page.goto('/layout.html?as=gm&madeUp=1');
  await page.getByRole('button', { name: /The Drowned Marches/ }).click();
  await openTab(page, 'Players');
  await page.getByRole('button', { name: 'Inventory' }).click();
  await page.getByRole('group', { name: 'Whose pack' }).getByRole('button', { name: /^Wren/ }).click();
  await page.getByRole('button', { name: /waiting for the GM/ }).click();
  await page.getByRole('dialog', { name: 'Waiting for the GM' }).getByRole('button', { name: new RegExp(`^${name}`) }).click();
  const sheet = page.getByRole('dialog', { name: new RegExp(`^${name}`) });
  await expect(sheet.getByText(/Waiting in Notices\.$/)).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  return sheet;
}

for (const size of SIZES) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`${size.name} px, ${scheme}`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme });

      // Purpose 1 and 4: the sheet, its words and its one group.
      test('85-D2: the made thing’s sheet from its card in Notices', async ({ page }) => {
        const sheet = await openSheet(page, '1', 'Lantern of the drowned ferryman');
        await expect(sheet.getByText('Made by Wren of the Lantern Wardens, today. Waiting in Notices.')).toBeVisible();
        // The name in the book's heading, as the item sheet's (review of PR 1060, finding 4), in its accent colour
        // (delta review, finding 2).
        await headingIsTheItemSheets(sheet, /^Lantern of the drowned ferryman/);
        await expect(sheet.getByText('Type')).toBeVisible();
        await expect(sheet.getByText(/Hooded, its glass green/)).toBeVisible();
        const buttons = sheet.locator('.dialog__actions .button-group > button');
        await expect(buttons).toHaveText(['Edit', 'Send back', 'Approve']);
        const boxes = await buttons.evaluateAll((els) => els.map((el) => el.getBoundingClientRect()).map((r) => ({ w: r.width, h: r.height })));
        for (const b of boxes) {
          expect(Math.abs(b.w - boxes[0]!.w)).toBeLessThanOrEqual(1);
          expect(Math.abs(b.h - boxes[0]!.h)).toBeLessThanOrEqual(1);
          expect(b.h).toBeGreaterThanOrEqual(44);
        }
        await expect(sheet.locator('.button-primary')).toHaveText(['Approve']);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
        await page.screenshot({ path: `test-results/layout-screens/85-D2-made-thing-${size.name}-${scheme}.png` });
      });

      // Purpose 5 and 4: the same sheet from the GM's own view of the pack (#1456; delta review of PR 1060, finding 4).
      test('85-D2: the made thing’s sheet from the GM’s view of the pack', async ({ page }) => {
        const sheet = await openFromPack(page, 'Lantern of the drowned ferryman');
        await headingIsTheItemSheets(sheet, /^Lantern of the drowned ferryman/);
        await expect(sheet.locator('.dialog__actions .button-group > button')).toHaveText(['Edit', 'Send back', 'Approve']);
        await expect(sheet.locator('.button-primary')).toHaveText(['Approve']);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
        await page.screenshot({ path: `test-results/layout-screens/85-D2-made-thing-door-${size.name}-${scheme}.png` });
      });

      // Purpose 2 and 4: Edit opens the make form inside the sheet.
      test('85-D2: Edit opens the make form', async ({ page }) => {
        const sheet = await openSheet(page, '1', 'Lantern of the drowned ferryman');
        await sheet.getByRole('button', { name: 'Edit' }).click();
        await expect(sheet.getByLabel('Name')).toHaveValue('Lantern of the drowned ferryman');
        await expect(sheet.getByRole('textbox', { name: 'Weight in coins' })).toHaveValue('3');
        await expect(sheet.locator('.dialog__actions .button-group > button')).toHaveText(['Send back', 'Approve']);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
        await page.screenshot({ path: `test-results/layout-screens/85-D2-made-thing-edit-${size.name}-${scheme}.png` });
      });

      // Purpose 3 and 4: a 45-letter name, 999 of them at 999 coins.
      test('85-D2: a long name and 999 wrap', async ({ page }) => {
        const sheet = await openSheet(page, 'messy', 'Lantern of the drowned ferryman, Saltmere Fen');
        await expect(sheet.getByText('999 coins')).toBeVisible();
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
        await page.screenshot({ path: `test-results/layout-screens/mg3-made-thing-messy-${size.name}-${scheme}.png` });
      });
    });
  }
}
