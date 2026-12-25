// The Scene's shared parts in a real browser (spec scene-build, "Rules for the whole Scene" and SB2; #1654; page 97,
// frames 97-G1, 97-G5, 97-G9 and 97-H1, approved by Francis 2026-12-21). No app screen draws them yet, so they are
// measured in the component gallery; the tickets that build the pages check the frames in the app's own screens.
// The gallery gives them the drawn column's width (460 px; on a phone the page's 343), on the page's own ground.
// What it checks, in plain words:
//   1. A row's words are one size and each icon is one size; words that fit are 24 px, on a phone 19 px
//      (16 px at the least).
//   2. "Roll for weather" shrinks and stays on one line at the drawn width.
//   3. A name too long at 16 px wraps between its words, and no word is broken or cut.
//   4. The glow stands still under reduced motion and breathes otherwise; the accent tile's words are the on-accent colour.
//   5. No button is inside a button, and every tile is at least 44 px high and wide.
//   6. The diagram is 54 px high; its sun and moon stay inside its width, on a phone too.
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, allOf } from './checks.ts';

const SIZES = [
  { name: 'tablet', width: 1180, height: 820, row: 460, full: 24 },
  { name: 'phone', width: 375, height: 812, row: 343, full: 19 },
] as const;
const SCHEMES = ['light', 'dark'] as const;

async function openGallery(page: Page, theme: string, row: number) {
  await page.goto(`/gallery.html?theme=${theme}`);
  await expect(page.locator('#raised-tiles .raised-tiles')).toHaveCount(9);
  await page.evaluate(async () => {
    await document.fonts.ready;
    await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
  });
  expect((await page.locator('#raised-tiles .raised-tiles').first().boundingBox())!.width).toBeCloseTo(row, 0);
}

/** Each word of a row: its size, how many lines it takes, and whether a word is broken over two or runs past the tile. */
const wordsOf = (row: Locator) =>
  row.locator('.raised-tile__word').evaluateAll((words) =>
    words.map((el) => {
      const text = el.firstChild as Text;
      const linesOf = (from: number, to: number) => {
        const range = document.createRange();
        range.setStart(text, from);
        range.setEnd(text, to);
        return new Set([...range.getClientRects()].map((r) => Math.round(r.top))).size;
      };
      const parts = [...text.data.matchAll(/\S+/g)];
      return {
        text: text.data,
        size: parseFloat(getComputedStyle(el).fontSize),
        icon: el.parentElement!.querySelector('svg')!.getBoundingClientRect().width,
        lines: linesOf(0, text.length),
        broken: parts.some((p) => linesOf(p.index, p.index + p[0].length) > 1),
        spills: el.scrollWidth > el.clientWidth,
      };
    }),
  );

for (const size of SIZES) {
  for (const scheme of SCHEMES) {
    test.describe(`The raised tile (${size.name}, ${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme, reducedMotion: 'reduce' });

      // Purposes 1, 2 and 3.
      test('the words of a row shrink together, then wrap between words', async ({ page }) => {
        await openGallery(page, scheme, size.row);
        const rows = await allOf(page.locator('#raised-tiles .raised-tiles'), { atLeast: 9 });
        for (const row of rows) {
          const words = await wordsOf(row);
          expect(new Set(words.map((w) => w.size)).size, JSON.stringify(words)).toBe(1);
          expect(new Set(words.map((w) => Math.round(w.icon))).size).toBe(1);
          expect(words[0]!.size).toBeGreaterThanOrEqual(16);
          expect(words.filter((w) => w.broken || w.spills)).toEqual([]);
        }
        const accentRow = await wordsOf(rows[1]!);
        expect(accentRow.map((w) => w.size)).toEqual([size.full, size.full]);
        const weather = (await wordsOf(rows[5]!)).find((w) => w.text === 'Roll for weather')!;
        expect(weather.size).toBeLessThan(size.full);
        if (size.name === 'tablet') expect(weather.lines).toBe(1);
        const long = (await wordsOf(rows[6]!)).find((w) => w.text === 'Bartholomew Underhill')!;
        expect(long).toMatchObject({ size: 16, lines: 2 });
      });

      // Purposes 4 and 5, and the pictures.
      test('the looks, the targets and the names', async ({ page }) => {
        await openGallery(page, scheme, size.row);
        const section = page.locator('#raised-tiles');
        expect(await section.locator('button button').count()).toBe(0);
        for (const tile of await allOf(section.locator('.raised-tile'), { atLeast: 16 })) {
          const b = (await tile.boundingBox())!;
          expect(Math.min(b.width, b.height)).toBeGreaterThanOrEqual(44);
        }
        // A place kept for later (#1742) is a picture: no button, no word.
        const kept = section.locator('.raised-tile--placeholder');
        expect(await kept.evaluate((el) => [el.tagName, el.textContent, el.getAttribute('aria-hidden')])).toEqual(['DIV', '', 'true']);
        const accent = section.locator('.raised-tile--accent').first();
        const colours = await accent.evaluate((el) => {
          const probe = document.createElement('i');
          probe.style.color = 'var(--on-accent)';
          el.append(probe);
          const want = getComputedStyle(probe).color;
          probe.remove();
          return { want, word: getComputedStyle(el.querySelector('.raised-tile__word')!).color, icon: getComputedStyle(el.querySelector('.raised-tile__icon')!).color };
        });
        expect([colours.word, colours.icon]).toEqual([colours.want, colours.want]);
        const breathes = () => section.locator('.raised-tile--glowing').first().evaluate((el) => getComputedStyle(el, '::after').animationName);
        expect(await breathes()).toBe('none');
        expect(await accessibilityProblems(page, '#raised-tiles')).toEqual([]);
        await section.screenshot({ path: `test-results/layout-screens/raised-tiles-${size.width}-${scheme}.png` });
        await page.emulateMedia({ reducedMotion: 'no-preference' });
        expect(await breathes()).toBe('raised-tile-breathe');
      });

      // Purpose 6.
      test('the diagram keeps its height, and its sun and moon stay inside it', async ({ page }) => {
        await openGallery(page, scheme, size.row);
        // The narrowest the header gives it on a phone (97-H1).
        if (size.name === 'phone') await page.addStyleTag({ content: '#raised-tiles .time-diagram { inline-size: 116px; }' });
        for (const diagram of await allOf(page.locator('#raised-tiles .time-diagram'), { atLeast: 5 })) {
          const b = (await diagram.boundingBox())!;
          expect(b.height).toBe(54);
          expect(b.width).toBeLessThanOrEqual(440);
          const marks = await diagram.locator('.time-diagram__sun > *, .time-diagram__moon > *').evaluateAll((els) => els.map((e) => e.getBoundingClientRect()).map((r) => [r.left, r.right, r.width + r.height]));
          expect(marks.length).toBeGreaterThan(0);
          for (const [left, right, drawn] of marks) {
            expect(drawn).toBeGreaterThan(0);
            expect(left).toBeGreaterThanOrEqual(b.x);
            expect(right).toBeLessThanOrEqual(b.x + b.width);
          }
        }
      });
    });
  }
}
