// The GM's flag at the top of the full sheet (#450; mockup december/60, frame 60-8, approved 2026-12-03), in a real
// browser: View sheet on Moss of the Reed Ferry, sent back to the player, who uses a switched-off kin-class with a long
// name (`?supplement=1&flag=1`). The two-piece pictures also give Moss a switched-off kindred.
// Purposes:
//   The line "Uses <kin-class>, off in this campaign" is in the page under the bar "Full sheet" and above the character's
//   name: 44 px high at least, its words wrapping inside the row, its block no taller than its rows. Two pieces are two
//   rows, one under the other. A tap opens the pop-up in its own form: centred on a tablet, the sheet from the foot on a
//   phone. The line scrolls away with the page, and the bar stays. Nothing scrolls sideways and axe finds no serious
//   problem, in light and dark at 1180 × 820 and 375 px. Each run saves named pictures into layout-screens, for the built
//   screen beside frame 60-8: full-sheet-flag-<width>-<scheme>.png (one piece) and full-sheet-flag-two-<width>-<scheme>.png.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

const KIN = 'Ash-born warden of the burnt marches and the cinder roads beyond them';
const MOSS = 'Moss of the Reed Ferry';

/** The layout page's own data with Moss of a kindred the GM has not allowed too: a second piece. */
async function withSecondPiece(page: Page) {
  await page.route('**/src/testing/layoutHarness.tsx', async (route) => {
    const answer = await route.fetch();
    const body = `${await answer.text()}\nworld.tables.actors.find((a) => a.name === ${JSON.stringify(MOSS)}).race_ref = 'kindred-001';\n`;
    await route.fulfill({ response: answer, body });
  });
}

async function openSheet(page: Page) {
  await page.goto('/layout.html?as=gm&supplement=1&flag=1');
  await page.getByRole('button', { name: /The Drowned Marches/ }).click();
  await page.getByRole('navigation', { name: 'Campaign sections' }).getByRole('button', { name: /^Players/ }).click();
  await page.getByRole('button', { name: `View ${MOSS}’s sheet` }).click();
  await expect(page.locator('.top-row__title', { hasText: /^Full sheet$/ })).toBeVisible();
  await expect(page.getByRole('heading', { name: MOSS })).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

const lines = (page: Page) => page.getByRole('button', { name: /^Uses .*, off in this campaign$/ });

/** Each row 44 px at least with its words inside it, all above the name, and their block only as tall as they are. */
async function checkRows(page: Page, count: number) {
  await expect(lines(page)).toHaveCount(count);
  const name = (await page.getByRole('heading', { name: MOSS }).boundingBox())!;
  let tall = 0;
  for (const row of await lines(page).all()) {
    const [box, words] = [(await row.boundingBox())!, (await row.locator('.warning-line').boundingBox())!];
    expect(box.height, 'the row 44 px').toBeGreaterThanOrEqual(43.5);
    expect(box.y + box.height, 'above the character’s name').toBeLessThanOrEqual(name.y);
    expect(words.x >= box.x - 1 && words.x + words.width <= box.x + box.width + 1, 'the line wraps inside its row').toBe(true);
    tall += box.height;
  }
  expect((await page.locator('.switched-off').boundingBox())!.height, 'the block as tall as its rows').toBeLessThanOrEqual(tall + 1);
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page)).toEqual([]);
}

for (const size of [
  { width: 1180, height: 820, form: /dialog--centred/ },
  { width: 375, height: 812, form: /dialog--sheet/ },
]) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`the GM's flag on the full sheet (${size.width} px, ${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme });

      test('one piece: the row, its pop-up, and it scrolls away', async ({ page }) => {
        await openSheet(page);
        await checkRows(page, 1);
        await page.screenshot({ path: `test-results/layout-screens/full-sheet-flag-${size.width}-${scheme}.png` });

        await lines(page).click();
        const dialog = page.getByRole('dialog', { name: `${KIN} is off in this campaign` });
        await expect(dialog).toHaveClass(size.form);
        expect(await layoutProblems(page)).toEqual([]);
        await dialog.getByRole('button', { name: 'Close' }).click();

        // A window short enough for the sheet to scroll at either width.
        await page.setViewportSize({ width: size.width, height: 400 });
        await page.locator('.sheet__foot').scrollIntoViewIfNeeded();
        await expect(lines(page)).not.toBeInViewport();
        await expect(page.locator('.top-row__title')).toBeInViewport();
      });

      test('two pieces: one row each', async ({ page }) => {
        await withSecondPiece(page);
        await openSheet(page);
        await checkRows(page, 2);
        await page.screenshot({ path: `test-results/layout-screens/full-sheet-flag-two-${size.width}-${scheme}.png` });
      });
    });
  }
}
