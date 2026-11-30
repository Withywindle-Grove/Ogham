// A place's picture that fails to load (TC8, #270; page 52, frames 52-1 to 52-3, approved 2026-11-28 with finding 1,
// l5-4, l5-5), in a real browser on the layout page's invented harbour with its picture (`picture=1`), every request
// for the picture's file refused. What it checks, in plain words:
//   * the GM's picture row (52-1): the still block in the thumbnail's place, "The picture couldn’t load." and Try again
//     beside it under "Picture.", the eye at the right; at 375 px the line wraps beside the thumbnail;
//   * the players' card (52-3): no small square at the head; the line and Try again under the head;
//   * every tap 44 px, nothing scrolls sideways, axe finds no serious problem; light and dark; Larger text at 375 px;
//     long names on the players' card.
// The picture's pop-up (52-2) is not drawn here: the row opens nothing while it fails, and a file that fails only once
// the row has it is the pop-up's case, checked on the stand-in database (`src/app/locationView.test.tsx`).
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

const LINE = 'The picture couldn’t load.';

/** The picture's file is refused, whoever asks for it. */
async function refuseFiles(page: Page) {
  await page.route('https://files.example/**', (route) => route.fulfill({ status: 404, body: '' }));
}

async function expectTaps(scope: Locator) {
  for (const box of await Promise.all((await scope.getByRole('button').all()).map((b) => b.boundingBox()))) expect(box!.height).toBeGreaterThanOrEqual(44);
}

async function openGmSpot(page: Page, larger = false) {
  await page.addInitScript(() => localStorage.setItem('grimoire.navCollapsed', 'yes'));
  if (larger) await page.addInitScript(() => localStorage.setItem('grimoire.textSize', 'larger'));
  await refuseFiles(page);
  await page.goto('/layout.html?as=gm&placePage=spot&session=running&picture=1');
  await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
  await expect(page.locator('.place-page__name')).toBeVisible();
}

async function openPlayersSpot(page: Page, ways: '1' | 'messy') {
  await refuseFiles(page);
  await page.goto(`/layout.html?as=player&placePage=spot&session=running&ways=${ways}&picture=1&shared=2`);
  await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
  await page.getByRole('navigation', { name: 'Main' }).getByRole('button', { name: 'Scene' }).click();
  await expect(page.getByRole('heading', { name: 'Marching order' })).toBeVisible();
}

/** 52-1: the row's still block, then "Picture.", the line and Try again in the words' column, the eye at the right. */
async function expectGmRow(page: Page, file: string) {
  const row = page.locator('.place-page__piece--picture');
  await expect(row.getByText(LINE)).toBeVisible();
  await expect(row.locator('img')).toHaveCount(0);
  await expect(row.getByRole('button', { name: 'Picture: open it' })).toHaveCount(0);
  await expect(row.getByRole('button')).toHaveCount(2);
  const [thumb, line, again, eye] = await Promise.all([
    row.locator('.place-page__thumb').boundingBox(),
    row.locator('.warning-line').boundingBox(),
    row.getByRole('button', { name: 'Try again' }).boundingBox(),
    row.getByRole('button', { name: 'Show players the picture' }).boundingBox(),
  ]);
  // The still block keeps the thumbnail's place; the line and Try again stand beside it, Try again under the line.
  expect(thumb!.height).toBeGreaterThan(40);
  expect(line!.x).toBeGreaterThanOrEqual(thumb!.x + thumb!.width - 1);
  expect(again!.y).toBeGreaterThanOrEqual(line!.y + line!.height - 1);
  expect(eye!.x).toBeGreaterThanOrEqual(again!.x + again!.width + 8 - 1);
  await expectTaps(row);
  // Try again's words on one line inside it, at Larger text too.
  const again1 = await row.getByRole('button', { name: 'Try again' }).evaluate((b) => ({ fits: b.scrollWidth <= b.clientWidth + 1, tall: b.getBoundingClientRect().height }));
  expect(again1.fits).toBe(true);
  expect(again1.tall).toBeLessThan(80);
  await row.scrollIntoViewIfNeeded();
  await row.screenshot({ path: `test-results/layout-screens/${file}.png` });
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page)).toEqual([]);
}

for (const size of [
  { name: 'phone', width: 375, height: 812 },
  { name: 'tablet', width: 1024, height: 768 },
] as const) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`a picture that fails (${size.name}, ${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme });

      // Purpose (52-1): the GM's row keeps the still block, says the line with Try again beside it, keeps its eye, and
      // opens nothing; every tap 44 px; nothing spills.
      test("the GM's picture row", async ({ page }) => {
        await openGmSpot(page);
        await expectGmRow(page, `failed-picture-row-${size.width}-${scheme}`);
        // Try again asks once more; the file is refused again, so the line comes back.
        await page.locator('.place-page__piece--picture').getByRole('button', { name: 'Try again' }).click();
        await expect(page.locator('.place-page__piece--picture').getByText(LINE)).toBeVisible();
      });

      // Purpose (52-3, l5-5): the players' card leaves the small square out and puts the line with Try again under the
      // head, above the card's words; with long names too.
      for (const ways of ['1', 'messy'] as const) {
        test(`the players' card (${ways === '1' ? 'the jetty' : 'long names'})`, async ({ page }) => {
          await openPlayersSpot(page, ways);
          const location = page.getByRole('region', { name: 'Where you are: 1. The jetty' });
          await expect(location.getByText(LINE)).toBeVisible();
          await expect(location.locator('.place-picture--small')).toHaveCount(0);
          await expect(location.locator('img')).toHaveCount(0);
          const [head, failed, text, again] = await Promise.all([
            location.locator('.players-place__head').boundingBox(),
            location.locator('.place-picture-failed').boundingBox(),
            location.locator('.players-place__pieces').boundingBox(),
            location.getByRole('button', { name: 'Try again' }).boundingBox(),
          ]);
          expect(failed!.y).toBeGreaterThanOrEqual(head!.y + head!.height - 1);
          // Try again at the line's right, on its row, at 375 px too (52-3, A at 375).
          const line = (await location.locator('.place-picture-failed .warning-line').boundingBox())!;
          expect(again!.x).toBeGreaterThanOrEqual(line.x + line.width - 1);
          expect(again!.y).toBeLessThan(line.y + line.height);
          expect(text!.y).toBeGreaterThanOrEqual(failed!.y + failed!.height - 1);
          expect(again!.height).toBeGreaterThanOrEqual(44);
          await expectTaps(location);
          await location.screenshot({ path: `test-results/layout-screens/failed-picture-players-${ways}-${size.width}-${scheme}.png` });
          expect(await layoutProblems(page)).toEqual([]);
          expect(await accessibilityProblems(page)).toEqual([]);
        });
      }
    });
  }
}

// Purpose (52-1 at 375 px, Larger text): the line still wraps beside the thumbnail, and nothing spills.
test.describe('a picture that fails (375 px, Larger text)', () => {
  test.use({ viewport: { width: 375, height: 812 } });
  test("the GM's picture row at Larger text", async ({ page }) => {
    await openGmSpot(page, true);
    await expectGmRow(page, 'failed-picture-row-375-larger');
  });
});
