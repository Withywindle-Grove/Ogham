// The pictures of a place's text on the GM's card (sfm-1, #2043; page 102, 102-G1, 102-G2 and 102-H1), in a real browser on
// the layout page's invented long store (`&bookRows=pictures`) and the messy jetty (`picturesLong`: a tall picture before
// any heading, two under one heading, a long title, an image the pack doesn't hold), at 1180, 1024, 820, 1440 and 375 px,
// light and dark. In plain words:
//   * a shut heading keeps its height, with a small copy of 56 by 40 px at its right, after "1 shown", and none where the
//     pack holds no file; the picture's own file is what is drawn;
//   * an open section has its picture above its words, as wide as the words at most, its eye in the eyes' column; a diagram
//     stands in the middle, with no eye;
//   * a tall picture still fits the screen; nothing is cut or runs out, nothing scrolls sideways, and axe finds no serious problem.
// Each test saves its picture.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { BINS_ALT, LAMPS_ALT } from '../../src/testing/shownPictures.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

async function openCard(page: Page, words: 'pictures' | 'picturesLong') {
  await page.route('https://files.example/**', (route) => route.fulfill({ path: 'src/gallery/invented-harbour-map.svg', contentType: 'image/svg+xml' }));
  await page.goto(`/layout.html?as=gm&session=running&placePage=spot&map=added&party=six&caller=1&check=none&bookRows=${words}`);
  await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
  await expect(page.locator('.book-rows .eye-toggle').first()).toBeVisible();
  await expect(page.locator('.book-rows__small').first()).toBeVisible();
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all(document.getAnimations().map((a) => a.finished.catch(() => undefined)));
  });
}
const fold = (page: Page, name: string) => page.getByRole('button', { name: new RegExp(`^${name}`) });
const shot = (page: Page, name: string) => page.screenshot({ path: `test-results/layout-screens/place-pictures-${name}.png`, fullPage: true });
/** Where a picture stands: its box, its card's, and its eye's, if it has one. */
const placeOf = (page: Page, alt: string) =>
  page.getByRole('img', { name: alt }).evaluate((img) => {
    const box = (el: Element) => {
      const { left, right, top, bottom, width, height } = el.getBoundingClientRect();
      return { left, right, top, bottom, width, height };
    };
    const eye = img.closest('.book-rows__row')!.querySelector('.eye-toggle');
    return { img: box(img), card: box(img.closest('.book-rows')!), eye: eye && box(eye), ratio: (img as HTMLImageElement).naturalWidth / (img as HTMLImageElement).naturalHeight };
  });

for (const width of [1180, 1024, 820, 1440, 375] as const) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`the pictures of a place's text (${width} px, ${scheme})`, () => {
      const height = width === 820 ? 1180 : 820;
      test.use({ viewport: { width, height }, colorScheme: scheme, reducedMotion: 'reduce' });

      // Purpose (102-G1): the headings stand as they do without pictures, a small copy at the right end of those that
      // hold one; "1 shown" is on the same line before it.
      test('the headings, all shut', async ({ page }) => {
        await openCard(page, 'pictures');
        await fold(page, 'Salt Bins').click();
        await page.getByRole('switch', { name: /^Show players: Four long bins/ }).click();
        await fold(page, 'Salt Bins').click();
        await expect(fold(page, 'Salt Bins')).toHaveAccessibleName('Salt Bins 1 shown');
        await expect(page.locator('.book-rows__small')).toHaveCount(2);
        const headings = await page.locator('.book-rows__fold').evaluateAll((folds) =>
          folds.map((el) => {
            const at = el.getBoundingClientRect();
            const [copy, shown] = ['.book-rows__small', '.book-rows__shown'].map((part) => el.querySelector(part)?.getBoundingClientRect());
            return {
              name: el.querySelector('.book-rows__fold-name')!.textContent,
              height: at.height,
              copy: copy && { width: copy.width, height: copy.height, atRight: Math.abs(copy.right - at.right) < 1 },
              shownFirst: shown && copy ? shown.right < copy.left && Math.abs(shown.top + shown.height / 2 - (copy.top + copy.height / 2)) < 4 : null,
            };
          }),
        );
        const copy = { width: 56, height: 40, atRight: true };
        expect(headings).toEqual([
          { name: '2 Drifting Lamps', height: 56, copy, shownFirst: null },
          { name: 'Crack in the Floor', height: 56, copy: undefined, shownFirst: null },
          { name: 'Salt Bins', height: 56, copy, shownFirst: true },
          { name: 'Chalk Marks', height: 56, copy: undefined, shownFirst: null },
          { name: 'Under the Bins', height: 56, copy: undefined, shownFirst: null },
        ]);
        await shot(page, `shut-${width}-${scheme}`);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });

      // Purpose (102-G2, 102-H1): the picture is as wide as the words and above them, its eye at the column's edge; the
      // diagram stands in the middle of the card with no eye; the picture the pack has no file of leaves no hole.
      test('the sections with a picture, open', async ({ page }) => {
        await openCard(page, 'pictures');
        for (const name of ['2 Drifting Lamps', 'Crack in the Floor', 'Salt Bins']) await fold(page, name).click();
        const words = async (text: string) => (await page.getByText(text, { exact: false }).boundingBox())!;
        const lamps = await placeOf(page, LAMPS_ALT);
        const under = await words('Two lit lamps drift');
        expect(lamps.img.bottom).toBeLessThanOrEqual(under.y);
        expect(Math.abs(lamps.img.left - lamps.card.left)).toBeLessThanOrEqual(1);
        expect(lamps.img.width / lamps.img.height).toBeCloseTo(lamps.ratio, 1);
        expect(lamps.eye!.left).toBeGreaterThanOrEqual(lamps.img.right);
        const rights = await page.locator('.book-rows .eye-toggle').evaluateAll((eyes) => eyes.map((eye) => Math.round(eye.getBoundingClientRect().right)));
        expect(new Set(rights).size).toBe(1);

        const bins = await placeOf(page, BINS_ALT);
        expect(bins.eye).toBeNull();
        expect(bins.img.bottom).toBeLessThanOrEqual((await words('Four long bins')).y);
        expect(Math.abs(bins.img.left - bins.card.left - (bins.card.right - bins.img.right))).toBeLessThanOrEqual(1);

        // The heading, then its words, with the gap of any section: 0 px of the heading's own, as under Chalk Marks.
        await fold(page, 'Chalk Marks').click();
        const gapUnder = async (name: string, text: string) => {
          const head = (await fold(page, name).boundingBox())!;
          return Math.round((await words(text)).y - head.y - head.height);
        };
        expect(await gapUnder('Crack in the Floor', 'A crack as wide as a hand')).toBe(await gapUnder('Chalk Marks', 'Nine tallies'));
        await shot(page, `open-${width}-${scheme}`);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });

      // Purpose (messy data): a tall picture before the first heading is there whole and fits the screen's height; under
      // the long heading the picture and the diagram stand one under the other; the image the pack doesn't hold is nowhere.
      test('the messy pictures', async ({ page }) => {
        await openCard(page, 'picturesLong');
        const tower = await placeOf(page, 'A tower on a sandbank');
        expect(tower.img.height).toBeLessThanOrEqual(height * 0.8 + 1);
        expect(tower.img.width / tower.img.height).toBeCloseTo(tower.ratio, 1);
        expect(tower.img.right).toBeLessThanOrEqual(tower.eye!.left);
        const seaward = fold(page, 'Under the seaward half');
        const small = await seaward.locator('.book-rows__small').boundingBox();
        expect([small!.width, small!.height]).toEqual([56, 40]);
        await seaward.click();
        const [lamps, bins] = [await placeOf(page, LAMPS_ALT), await placeOf(page, BINS_ALT)];
        expect(lamps.img.bottom).toBeLessThanOrEqual(bins.img.top);
        await expect(page.getByRole('switch', { name: /^Show players: What drifts under the jetty/ })).toBeVisible();
        await expect(page.locator('.book-rows__picture')).toHaveCount(3);
        await shot(page, `messy-${width}-${scheme}`);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });
    });
  }
}
