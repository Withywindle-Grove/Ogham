// The rows under a piece on the GM's place card (fixes loop FX1, #655; fxl-2, fxl-6, fxl-7; page 67, frames 67-3,
// 67-4 left, 67-10, 67-11 B and 67-13, approved 2026-12-05), on the layout page's wreck with `details=1&fx1=1`
// (src/testing/layoutHarness.tsx): "Lamp oil." ×12, a Treasure piece whose words are only its thing's name, and a Crate
// of six flasks of marsh-fire, a weapon whose words are in its `notes`. In a real browser on a tablet held sideways
// (1180 × 820), the PC (1440) and a phone (375), light and dark. Test pictures under
// test-results/layout-screens/fx1-*.png, to be set beside the frames. Purposes, in plain words:
//   67-4, 67-10, 67-11 B. No "Only you see this." and no "Only you see these details." anywhere on the card; nothing
//        takes their place.
//   67-3 B. The lamp oil's row reads "×12" and its rule, not its name; its spoken name is "Lamp oil, 12: read it".
//   67-3 A. The marsh-fire's row reads its name and count, then "Damage 1d8" and "Range 10 / 30 / 50 ft", then the
//        first words of its notes, each line under the last.
//   67-13. In grey, a hidden piece is still told from a shown one by its eye: each eye says which it is.
//   Messy (`fx1=messy`): ×999 alone on its row, a long weapon name and long notes, at 375 px with Larger text too.
// Each: nothing scrolls sideways, no tap target under 44 px, no text under 14 px, and axe finds no serious problem.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

const SIZES = [
  { name: 'tablet held sideways', frame: '67-4', width: 1180, height: 820 },
  { name: 'PC', frame: '67-10', width: 1440, height: 900 },
  { name: 'phone', frame: '67-11B', width: 375, height: 812 },
] as const;

async function open(page: Page, scheme: 'light' | 'dark', fx1 = '1', larger = false) {
  await page.emulateMedia({ colorScheme: scheme });
  await page.addInitScript(() => localStorage.setItem('grimoire.navCollapsed', 'yes'));
  if (larger) await page.addInitScript(() => localStorage.setItem('grimoire.textSize', 'larger'));
  await page.goto(`/layout.html?as=gm&placePage=wreck&session=running&details=1&fx1=${fx1}`);
  await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
  await expect(page.getByRole('button', { name: 'Mud crab: read it' })).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

const shot = (page: Page, frame: string, width: number, scheme: string) => page.screenshot({ path: `test-results/layout-screens/fx1-${frame}-${width}-${scheme}.png`, fullPage: true });
const oilRow = (page: Page) => page.getByRole('button', { name: 'Lamp oil, 12: read it' });
const fireRow = (page: Page) => page.getByRole('button', { name: 'Flask of marsh-fire: read it' });

for (const size of SIZES) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`the rows under a piece (${size.name}, ${size.width} px, ${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, reducedMotion: 'reduce' });

      // Purpose: 67-4, 67-10, 67-11 B, the card with no label under any piece, shown or hidden.
      test('no label stands under a piece', async ({ page }) => {
        await open(page, scheme);
        await expect(page.getByText(/Only you see/)).toHaveCount(0);
        // A shown piece and a hidden one both carry rows.
        await expect(page.getByRole('button', { name: 'Ferryman: read it' })).toBeVisible();
        await expect(oilRow(page)).toBeVisible();
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
        await shot(page, size.frame, size.width, scheme);
      });

      // Purpose: 67-3 B, the lamp oil's row drops its name and keeps "×12" and its rule.
      test("a piece that is only its thing's name has the count alone", async ({ page }) => {
        await open(page, scheme);
        const row = oilRow(page);
        await expect(row).toContainText('×12');
        await expect(row).toContainText('One flask fills a lantern once.');
        await expect(row).not.toContainText('Lamp oil');
        // The row stands under its piece at the card's width, as every Detail row does.
        const piece = page.locator('.place-page__piece').filter({ hasText: 'Lamp oil.' });
        expect((await row.boundingBox())!.y).toBeGreaterThan((await piece.boundingBox())!.y);
        await row.scrollIntoViewIfNeeded();
        expect(await layoutProblems(page)).toEqual([]);
        await shot(page, '67-3B', size.width, scheme);
        await row.click();
        await expect(page.getByRole('dialog', { name: 'Lamp oil' }).getByText('How many: 12')).toBeVisible();
      });

      // Purpose: 67-3 A, an item's row reads its figures, then the first words of its notes, each under the last.
      test("an item's row reads its figures, then its words", async ({ page }) => {
        await open(page, scheme);
        const row = fireRow(page);
        await expect(row).toContainText('Flask of marsh-fire ×6');
        const figures = row.locator('.stat-line');
        await expect(figures).toContainText('Damage');
        await expect(figures).toContainText('1d8');
        await expect(figures).toContainText('Range 10 / 30 / 50 ft');
        const words = row.locator('.book-detail__rule');
        await expect(words).toHaveText('Thrown and lit, it bursts where it lands and burns for two rounds.');
        expect((await words.boundingBox())!.y).toBeGreaterThan((await figures.boundingBox())!.y);
        await row.scrollIntoViewIfNeeded();
        expect(await layoutProblems(page)).toEqual([]);
        await shot(page, '67-3A', size.width, scheme);
      });
    });
  }
}

// Purpose: 67-13, in grey the eye alone tells a hidden piece from a shown one: each eye names which it is, and the
// card has both.
for (const scheme of ['light', 'dark'] as const) {
  test(`in grey, each piece's eye tells it (1180 px, ${scheme})`, async ({ page }) => {
    await page.setViewportSize({ width: 1180, height: 820 });
    await open(page, scheme);
    await page.addStyleTag({ content: 'html { filter: grayscale(1); }' });
    const card = page.locator('.place-page__piece');
    await expect(card.filter({ hasText: 'Lamp oil.' }).getByRole('button', { name: 'Hide from players' })).toBeVisible();
    await expect(card.filter({ hasText: 'Something moves in it.' }).getByRole('button', { name: 'Show players' })).toBeVisible();
    await expect(page.getByText(/Only you see/)).toHaveCount(0);
    await shot(page, '67-13', 1180, scheme);
  });
}

// Purpose: messy data at 375 px, with Larger text too: "×999" alone on its row and a long weapon name with long notes
// wrap inside the card, whole, with nothing cut or scrolling sideways.
for (const scheme of ['light', 'dark'] as const) {
  for (const larger of [false, true]) {
    test(`messy rows stay whole (375 px, ${scheme}${larger ? ', Larger text' : ''})`, async ({ page }) => {
      await page.setViewportSize({ width: 375, height: 812 });
      await open(page, scheme, 'messy', larger);
      const oil = page.getByRole('button', { name: 'Lamp oil, 999: read it' });
      await expect(oil).toContainText('×999');
      const fire = page.getByRole('button', { name: 'Stoppered Flask of Green Marsh-fire from the Drowned Stills of Saltwick: read it' });
      await expect(fire).toContainText('Range 10 / 30 / 50 ft');
      await expect(fire.locator('.book-detail__rule')).toContainText('until they leave it or the fire dies.');
      await fire.scrollIntoViewIfNeeded();
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page)).toEqual([]);
      await shot(page, `messy${larger ? '-larger' : ''}`, 375, scheme);
    });
  }
}
