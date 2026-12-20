// The place card's detail rows (spec scene-pack, piece B, #205; sf-6b, sf-24, l4-2; page 44, DT1, DT2, approved
// 2026-11-26 as redrawn), on the layout page's wreck (`layout.html?as=gm&placePage=wreck&details=…`;
// src/testing/layoutHarness.tsx), in a real browser at 1024 px and 375 px, light and dark, and with Larger text at 375 px.
// Test pictures under test-results/layout-screens/details-*.png, to be set beside frames 44-5 and 44-6. Purposes:
//   DT1 B, DT2 B. Each piece that names a creature or a thing carries its full row under it, under no label, shown or
//        hidden (fxl-2; page 67, 67-4); a tap on a row opens its one pop-up.
//   DT1 A, DT2 A, as 77-H1 changes them (fx3-10). The fold opened: "Stat lines" with the Eel and Old Harl's short row
//        ("Same stat line as the Ferryman."), no book words and no quiet line; no eye on it.
//   77-H1 (fx3-10; page 77, approved 2026-12-09), at 1180 x 820 and 375, light and dark: folded, the row names the fold's
//        rows ("Eel, Old Harl") in place of the book's first line; opened, only the rows. Pictures fx3-77-H1-*.png.
//   DT1 C, DT2 C. Old Harl with a block of his own keeps his own line.
//   44-5 B, 44-7. With &sf8, the hoards: the Crate carries "Lamp oil ×8", the Bronze ring its row; no "Items" in the fold.
//   Messy: a long name, ×999 and a creature no pack has ("Not in your packs: a creature ×2"), with nothing cut.
// Each: nothing scrolls sideways, no tap target under 44 px, no text under 14 px, and axe finds no serious problem.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

const SIZES = [
  { name: 'tablet', width: 1024, height: 768 },
  { name: 'phone', width: 375, height: 812 },
] as const;

async function open(page: Page, scheme: 'light' | 'dark', details: string, larger = false) {
  await page.emulateMedia({ colorScheme: scheme });
  if (larger) await page.addInitScript(() => localStorage.setItem('grimoire.textSize', 'larger'));
  await page.goto(`/layout.html?as=gm&placePage=wreck&session=running&details=${details}`);
  await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
  await expect(page.getByRole('button', { name: 'Mud crab: read it' })).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

const shot = (page: Page, frame: string, width: number, scheme: string) => page.screenshot({ path: `test-results/layout-screens/details-${frame}-${width}-${scheme}.png`, fullPage: true });
const foldRow = (page: Page) => page.getByRole('button', { name: /From the book, for the GM/ });

for (const size of SIZES) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`the place card's detail rows (${size.name}, ${size.width} px, ${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, reducedMotion: 'reduce' });

      // Purpose: DT1 B and DT2 B, each line on the piece that names it, with no label over it, shown or hidden (fxl-2).
      test('each piece carries its row under no label', async ({ page }) => {
        await open(page, scheme, '1');
        for (const name of ['Ferryman', 'Mud crab', 'Lamp oil']) await expect(page.getByRole('button', { name: `${name}: read it` })).toBeVisible();
        await expect(page.getByText('Only you see these details.')).toHaveCount(0);
        await expect(page.getByText(/Only you see/)).toHaveCount(0);
        await expect(page.getByText(/stat line never shows/)).toHaveCount(0);
        // The row stands under its piece, at the card's width, not beside the piece's eye.
        const piece = page.locator('.place-page__piece').filter({ hasText: 'Three men sleep under the sailcloth' });
        const row = page.getByRole('button', { name: 'Ferryman: read it' });
        expect((await row.boundingBox())!.y).toBeGreaterThan((await piece.boundingBox())!.y);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
        await shot(page, 'pieces', size.width, scheme);
        await row.click();
        // The count stands in the pop-up's title (ff-1, 94-1R), with no "How many" line under it.
        await expect(page.getByRole('dialog', { name: 'Ferryman (3)' }).getByRole('heading', { name: 'Ferryman (3)' })).toBeVisible();
        await expect(page.getByRole('dialog', { name: 'Ferryman (3)' }).getByText(/How many/)).toHaveCount(0);
      });

      // Purpose: DT1 A and DT2 A as 77-H1 changes them (fx3-10, #1299): the fold holds the rows no piece names and only
      // the book words no piece says, with no quiet line.
      test('the fold keeps only the rows no piece names and the words no piece says', async ({ page }) => {
        await open(page, scheme, '1');
        await foldRow(page).click();
        const fold = page.getByRole('region', { name: 'From the book, for the GM' });
        await expect(fold.getByRole('heading', { name: 'Stat lines' })).toBeVisible();
        await expect(fold.getByRole('button', { name: 'Eel: read it' })).toBeVisible();
        await expect(fold.getByText('Same stat line as the Ferryman.')).toBeVisible();
        await expect(fold.getByText(/on their own rows/)).toHaveCount(0);
        await expect(fold.getByText(/A cog on her side/)).toHaveCount(0);
        await expect(fold.getByText('Wants: the wreck stripped before the tide turns.')).toBeVisible();
        await expect(fold.getByRole('button', { name: /Show players|Hide from players/ })).toHaveCount(0);
        await fold.getByRole('button', { name: 'Old Harl: read it' }).scrollIntoViewIfNeeded();
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
        await shot(page, 'fold', size.width, scheme);
        await fold.getByRole('button', { name: 'Old Harl: read it' }).click();
        await expect(page.getByRole('dialog', { name: 'Old Harl' }).getByRole('heading', { name: 'Ferryman' })).toBeVisible();
      });

      // Purpose: DT1 C and DT2 C, Old Harl with a block of his own keeps his own full line in the fold.
      test('a character with a block of his own keeps his line', async ({ page }) => {
        await open(page, scheme, 'own');
        await foldRow(page).click();
        const harl = page.getByRole('region', { name: 'From the book, for the GM' }).getByRole('button', { name: 'Old Harl: read it' });
        await expect(harl).toContainText('Level');
        await expect(page.getByText('Same stat line as the Ferryman.')).toHaveCount(0);
        await harl.scrollIntoViewIfNeeded();
        await shot(page, 'own', size.width, scheme);
      });

      // Purpose: 44-5 B and 44-7, a hoard's things on the hoard's piece: the Crate carries "Lamp oil ×8", the Bronze
      // ring its own row, and the fold has no "Items" group left.
      test("a hoard's things stand on the hoard's piece", async ({ page }) => {
        await open(page, scheme, '1&sf8=1');
        await expect(page.getByRole('button', { name: 'Lamp oil: read it' })).toContainText('Lamp oil ×8');
        await expect(page.getByRole('button', { name: 'Bronze ring: read it' })).toBeVisible();
        await foldRow(page).click();
        await expect(page.getByRole('region', { name: 'From the book, for the GM' }).getByRole('heading', { name: 'Items' })).toHaveCount(0);
        expect(await layoutProblems(page)).toEqual([]);
        await page.getByRole('button', { name: 'Lamp oil: read it' }).scrollIntoViewIfNeeded();
        await shot(page, 'hoards', size.width, scheme);
      });
    });
  }
}

// Purpose: messy data at 375 px, with Larger text too: a long name and ×999 wrap whole, a creature no pack has says so
// by its words, and nothing is cut or scrolls sideways.
for (const scheme of ['light', 'dark'] as const) {
  for (const larger of [false, true]) {
    test(`messy rows stay whole (375 px, ${scheme}${larger ? ', Larger text' : ''})`, async ({ page }) => {
      await page.setViewportSize({ width: 375, height: 812 });
      await open(page, scheme, 'messy', larger);
      await expect(page.getByText('Not in your packs: a creature ×2')).toBeVisible();
      const long = page.getByRole('button', { name: /^Ferryman of the Nine Drowned Tides and the Long Sedge Causeway: read it$/ });
      await expect(long).toBeVisible();
      expect(await layoutProblems(page)).toEqual([]);
      await long.scrollIntoViewIfNeeded();
      await page.screenshot({ path: `test-results/layout-screens/details-messy${larger ? '-larger' : ''}-375-${scheme}.png`, fullPage: true });
    });
  }
}

// 77-H1 (fx3-10; page 77, approved 2026-12-09: tablet by Francis, phone by Claude), on the wreck, whose pieces say the
// book's words: folded, the row names the rows left for it; opened, it holds only them.
for (const size of [
  { name: 'tablet', width: 1180, height: 820 },
  { name: 'phone', width: 375, height: 812 },
] as const) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`77-H1, the book fold names its rows (${size.name}, ${size.width} px, ${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, reducedMotion: 'reduce' });

      // Purpose: folded, the row reads "From the book, for the GM" over the rows' names, not the book's first line, and
      // keeps its 44 px target; opened, the book lines no piece says ("Wants", "Fears"; #1299) under the first sentence
      // of the said paragraph before them, as a sub-heading, then the rows; the words the pieces say stand nowhere else;
      // nothing scrolls sideways and axe finds no problem.
      test('folded it names its rows; opened it holds the unsaid lines and the rows', async ({ page }) => {
        await open(page, scheme, '1');
        const row = foldRow(page);
        await expect(row).toContainText('Eel, Old Harl');
        await expect(row).not.toContainText('A cog on her side');
        expect((await row.boundingBox())!.height).toBeGreaterThanOrEqual(44);
        await row.evaluate((el) => el.scrollIntoView({ block: 'center' }));
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
        await page.screenshot({ path: `test-results/layout-screens/fx3-77-H1-folded-${size.width}-${scheme}.png` });
        await row.click();
        const fold = page.getByRole('region', { name: 'From the book, for the GM' });
        await expect(fold.getByRole('button', { name: 'Eel: read it' })).toBeVisible();
        await expect(fold.getByText('Fears: Old Harl at dusk.')).toBeVisible();
        await expect(fold.getByRole('heading', { name: 'Three men sleep under the sailcloth, a boat hook beside them.' })).toBeVisible();
        await expect(fold.getByText(/A cog on her side/)).toHaveCount(0);
        await expect(fold.getByText(/Black water/)).toHaveCount(0);
        await expect(fold.getByText(/on their own rows/)).toHaveCount(0);
        await expect(row).not.toContainText('Eel, Old Harl');
        // As 77-H1 draws it: the row near the top, its rows under it.
        await row.evaluate((el) => el.scrollIntoView({ block: 'start' }));
        await page.mouse.wheel(0, -120);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
        await page.screenshot({ path: `test-results/layout-screens/fx3-77-H1-open-${size.width}-${scheme}.png` });
      });
    });
  }
}
