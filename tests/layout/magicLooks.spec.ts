// The Magic tab's icons, colours and spell books (MGT4, #2131; page 104, 104-A1 to A8, 104-D10, 104-E1 and 104-E6,
// approved 2026-12-24), in their own section of the gallery. gallery.spec.ts checks the section's fit and contrast with
// the rest. Purposes, each a plain sentence:
//   1. Each spell book's picture is the one its tokens and its symbol draw, so a changed token cannot leave an old
//      picture behind.
//   2. The section reads at 1180 and 375 px, light and dark; each run saves its picture
//      (`layout-screens/104-magic-looks-<size>-<scheme>.png`).
import { expect, type Page } from '@playwright/test';
import { COVERS, coverSvg, coverTokens, SIZE } from '../../scripts/draw-book-covers.mjs';
import { test } from '../fails.ts';

/** The mean difference of two pictures' pixels, 0 to 255 a channel, drawn at the pictures' own size. */
const difference = (page: Page, a: string, b: string) =>
  page.evaluate(
    async ([first, second, width, height]) => {
      const pixels = async (src: string) => {
        const image = new Image();
        image.src = src;
        await image.decode();
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const context = canvas.getContext('2d')!;
        context.fillStyle = 'white';
        context.fillRect(0, 0, width, height);
        context.drawImage(image, 0, 0, width, height);
        return context.getImageData(0, 0, width, height).data;
      };
      const [x, y] = [await pixels(first), await pixels(second)];
      return x.reduce((sum, value, i) => sum + Math.abs(value - y[i]!), 0) / x.length;
    },
    [a, b, SIZE.width, SIZE.height] as const,
  );
/** Below it, two browsers' edges; above it, another drawing (the least measured: two like symbols swapped, 0.77). */
const SAME = 0.5;
const asPicture =(svg: string) => `data:image/svg+xml,${encodeURIComponent(svg)}`;

test('each spell book’s picture is what its tokens and its symbol draw', async ({ page }) => {
  await page.goto('/gallery.html?theme=light');
  const books = page.locator('.magic-looks__book');
  await expect(books).toHaveCount(COVERS.length);
  const tokens = coverTokens();
  for (const [i, cover] of COVERS.entries()) {
    const src = await books.nth(i).evaluate((image: HTMLImageElement) => image.src);
    expect(await difference(page, src, asPicture(coverSvg(cover))), cover[0]).toBeLessThan(SAME);
    // The measure sees a cover that changed a little, and a symbol that changed.
    const paler = { ...tokens, [`cover-${cover[0]}`]: tokens[`cover-${cover[0]}-edge`]! };
    expect(await difference(page, src, asPicture(coverSvg(cover, paler))), `${cover[0]}, another colour`).toBeGreaterThan(SAME);
    const other = COVERS[(i + 1) % COVERS.length]!;
    expect(await difference(page, src, asPicture(coverSvg([cover[0], other[1]]))), `${cover[0]}, another symbol`).toBeGreaterThan(SAME);
  }
});

for (const width of [1180, 375]) {
  for (const scheme of ['light', 'dark'] as const) {
    test(`the Magic tab’s looks at ${width} px, ${scheme}: every icon and book is drawn inside the section`, async ({ page }) => {
      await page.setViewportSize({ width, height: 820 });
      await page.goto(`/gallery.html?theme=${scheme}`);
      const section = page.locator('#magic-looks');
      await expect(section.locator('svg.icon')).toHaveCount(19);
      await page.evaluate(() => document.fonts.ready);
      const drawn = await section.locator('svg.icon, img').evaluateAll((all) =>
        all.map((one) => {
          const box = one.getBoundingClientRect();
          return box.width >= 28 && box.left >= 0 && box.right <= document.documentElement.clientWidth && (!(one instanceof HTMLImageElement) || one.naturalWidth > 0);
        }),
      );
      expect(drawn).toEqual(drawn.map(() => true));
      await section.screenshot({ path: `test-results/layout-screens/104-magic-looks-${width}-${scheme}.png`, animations: 'disabled' });
    });
  }
}
