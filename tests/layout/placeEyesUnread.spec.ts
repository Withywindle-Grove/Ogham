// The GM's place card when what the players were shown can't be read (#1962, early review B8; #1671, scene-build SB3), in a
// real browser on the layout page's invented jetty (`&bookRows=1`, `&bookEyes=unread`: every read of the rows' eyes
// fails as a dropped link does). No frame draws this state: it is the built warning line (`PictureFailed`, with Try
// again) over the approved card (page 97, 97-G1 and 97-H2). Pictures: test-results/layout-screens/1962-eyes-unread-*.png.
// What it checks, in plain words, at 1180 px and 375 px, light and dark:
//   * no eye is drawn in the book's words, and the line with Try again stands above them;
//   * the words keep the column's room: they are as wide as they are with the eyes drawn;
//   * nothing scrolls sideways, every tap is 44 px, and axe finds no serious problem.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

async function openCard(page: Page, more = '') {
  await page.route('https://files.example/**', (route) => route.fulfill({ path: 'src/gallery/invented-harbour-map.svg', contentType: 'image/svg+xml' }));
  await page.goto(`/layout.html?as=gm&session=running&placePage=spot&map=added&party=six&caller=1&check=none&bookRows=1${more}`);
  await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
  await expect(page.locator('.book-rows__words').first()).toBeVisible();
  await expect(page.locator('section.marching .party-circle').first()).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

/** The width each row's words have. */
const wordWidths = (page: Page) => page.locator('.book-rows__words').evaluateAll((all) => all.map((el) => Math.round(el.getBoundingClientRect().width)));

for (const size of [
  { name: 'tablet', width: 1180, height: 820 },
  { name: 'phone', width: 375, height: 812 },
] as const) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`the eyes that can't be read (${size.name}, ${size.width} px, ${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme, reducedMotion: 'reduce' });

      // Purpose (B8): the GM sees no shut eye that may be wrong, reads why before the words, and the card still fits.
      test.fails('draws no eye, says so above the words, and keeps their room', async ({ page }) => {
        await openCard(page);
        await expect(page.locator('.book-rows .eye-toggle').first()).toBeVisible();
        const withEyes = await wordWidths(page);

        await openCard(page, '&bookEyes=unread');
        const line = page.getByRole('alert').filter({ hasText: 'Couldn’t read what the players were shown.' });
        await expect(line.getByRole('button', { name: 'Try again' })).toBeVisible();
        await expect(page.locator('.book-rows .eye-toggle')).toHaveCount(0);
        const lineBox = (await line.boundingBox())!;
        const wordsBox = (await page.locator('.book-rows').boundingBox())!;
        expect(lineBox.y + lineBox.height).toBeLessThanOrEqual(wordsBox.y);
        expect(await wordWidths(page)).toEqual(withEyes);
        await page.screenshot({ path: `test-results/layout-screens/1962-eyes-unread-${size.width}-${scheme}.png`, fullPage: true });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });
    });
  }
}
