// A town's GM sections set out like the book (pf-18b; page 22, approved 2026-11-18, pf-18c), in a real browser on the
// layout page's invented river town (`?townSections=1`: a section in blocks with a very long list item, a section that
// is one box with a numbered list, a plain-string section, one whose blocks the app can't read, and an empty one). Since
// #1742 they are read in the Region sheet's Knowledge (97-G68), each under its heading, nothing folded. What it checks,
// in plain words:
//   * a section in blocks shows the book's sub-heading, its list (the long item wraps inside the sheet), its
//     bold lead-in and paragraph; a boxed section keeps the box's border, inside the sheet;
//   * a plain-string section reads paragraph by paragraph, with the same gap between paragraphs as a section in blocks
//     (Francis's fix 1, 2026-11-18);
//   * a section with nothing the app can read keeps its heading and says so in one muted line, at 14 px or more; an
//     empty section keeps its heading, with nothing under it (fix 2);
//   * nothing scrolls sideways and axe finds no serious problem in the sheet, at 375 and 1024 px, light and dark.
// It saves a picture of the sheet in test-results/layout-screens (CI keeps them as the
// layout-screens artifact) for a person to set against page 22; not compared pixel by pixel.
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';
import { openRegion } from './gmTiles.ts';

const box = async (l: Locator) => {
  const b = await l.boundingBox();
  if (!b) throw new Error('not drawn');
  return b;
};

/** The GM's town page's Region sheet, on Knowledge; returns the sheet and each GM section in it. */
async function sectionsOf(page: Page) {
  await page.goto('/layout.html?as=gm&townSections=1');
  await page.getByRole('button', { name: /The Drowned Marches/ }).click();
  const about = await openRegion(page);
  const names = ['The Eel and Lantern', 'The ferry families', 'A brewing trouble', 'Older notes', 'Still to write'];
  const piece = (name: string) => about.locator('.region-sheet__piece', { has: page.getByRole('heading', { name, exact: true }) });
  for (const name of names) await expect(piece(name)).toBeVisible();
  return { about, blocks: piece('The Eel and Lantern'), boxed: piece('The ferry families'), plain: piece('A brewing trouble'), empty: piece('Older notes'), unwritten: piece('Still to write') };
}

for (const size of [
  { name: 'phone', width: 375, height: 812 },
  { name: 'tablet', width: 1024, height: 768 },
] as const) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`a town's GM sections in blocks (${size.name}, ${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme });

      // Purpose: a section in blocks draws the book's look inside the sheet (the long list item wraps), a boxed section
      // keeps its border, a plain one reads as paragraphs with the blocks' gap, an unreadable one keeps its heading with
      // one muted line, and an empty one has its heading alone; the page passes the layout and accessibility checks.
      test('the sections: blocks, a box, plain words, none and empty', async ({ page }) => {
        const { about, blocks, boxed, plain, empty, unwritten } = await sectionsOf(page);
        const card = await box(about);

        await expect(blocks.getByRole('heading', { name: 'What the house offers' })).toBeVisible();
        await expect(blocks.locator('strong', { hasText: 'The keeper.' })).toBeVisible();
        const long = await box(blocks.getByRole('listitem').filter({ hasText: 'A boat to hire' }));
        const short = await box(blocks.getByRole('listitem').filter({ hasText: 'Hot eel stew' }));
        expect(long.height).toBeGreaterThan(short.height * 1.5);
        expect(long.x + long.width).toBeLessThanOrEqual(card.x + card.width + 1);

        const aside = boxed.locator('.rule-text__box');
        const edge = await aside.evaluate((el) => parseFloat(getComputedStyle(el).borderTopWidth));
        expect(edge).toBeGreaterThan(0);
        const asideBox = await box(aside);
        expect(asideBox.x).toBeGreaterThanOrEqual(card.x - 1);
        expect(asideBox.x + asideBox.width).toBeLessThanOrEqual(card.x + card.width + 1);
        await expect(boxed.locator('ol > li')).toHaveCount(4);

        // Fix 1: a plain section's two paragraphs sit as far apart as two paragraphs inside a section in blocks.
        const plainParagraphs = plain.locator('.rule-text > .rule-text__p');
        await expect(plainParagraphs).toHaveText([/^Halewyn owes the ferrymen/, /^If the party lodges/]);
        const gapBetween = async (first: Locator, second: Locator) => {
          const [a, b] = [await box(first), await box(second)];
          return b.y - (a.y + a.height);
        };
        const plainGap = await gapBetween(plainParagraphs.nth(0), plainParagraphs.nth(1));
        const blockGap = await gapBetween(blocks.locator('.rule-text__p', { hasText: 'The keeper.' }), blocks.locator('.rule-text__p', { hasText: 'Anyone asking' }));
        expect(plainGap).toBeGreaterThan(0);
        expect(Math.abs(plainGap - blockGap)).toBeLessThanOrEqual(0.5);

        const none = empty.getByText('The pack gives no words for this section.');
        await expect(none).toBeVisible();
        expect(await none.evaluate((el) => parseFloat(getComputedStyle(el).fontSize))).toBeGreaterThanOrEqual(14);
        await expect(about.getByText(/\[\[|"words"|\{/)).toHaveCount(0);

        // Fix 2: an empty section holds its heading and nothing under it.
        await expect(unwritten).toHaveText('Still to write');
        await expect(about.getByText('The pack gives no words for this section.')).toHaveCount(1);

        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);

        // The picture: the sheet.
        await about.screenshot({ path: `test-results/layout-screens/pf-18b-town-sections-${size.width}-${scheme}.png` });
      });
    });
  }
}
