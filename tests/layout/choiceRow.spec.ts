// The row of choices in a real browser (#2322; page 105, frames 105-3 and 105-3P, approved 2026-12-27), on the gallery's
// `choice-row` section, at 1180 and 375 px, light and dark. What it checks, in plain words:
//   1. The rows take the frame's shapes, 48 px high, words of 20 px (16 on a phone); the picked part has the wash, the
//      2 px edge and bold words.
//   2. A pick moves no part, though its words turn bold.
//   3. A row takes two rows and then the list as its box gets narrower, and comes back as it gets wider.
//   4. The first and last parts carry the round ends, in each shape, so a focus mark is not cut.
//   5. At the Larger text size too: no word cut, no control under 44 px, no accessibility problem.
//   6. The five units of the time row: one line on a tablet, three and then two on a phone (97-H32).
//   7. A text size picked while the row is on the screen: it is measured again, and no word is cut.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems } from './checks.ts';

const SIZES = [
  { name: 'tablet', width: 1180, height: 820 },
  { name: 'phone', width: 375, height: 812 },
] as const;

const row = (page: Page, label: string) => page.locator('#choice-row').getByRole('group', { name: label, exact: true });
const linesOf = (page: Page, label: string) =>
  row(page, label)
    .getByRole('button')
    .evaluateAll((parts) => {
      const tops = parts.map((p) => Math.round(p.getBoundingClientRect().top));
      return [...new Set(tops)].map((top) => tops.filter((t) => t === top).length);
    });

async function openGallery(page: Page, theme: string, text: 'standard' | 'larger' = 'standard') {
  await page.goto(`/gallery.html?theme=${theme}&size=${text}`);
  await expect(row(page, 'Tongue')).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

for (const size of SIZES) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`The row of choices (${size.name}, ${scheme})`, () => {
      const phone = size.name === 'phone';
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme });

      // Purpose 1, and the pictures.
      test('has the frame’s shapes and look', async ({ page }) => {
        await openGallery(page, scheme);
        expect(await linesOf(page, 'Tongue')).toEqual([2]);
        expect(await linesOf(page, 'Time')).toEqual([3]);
        expect(await linesOf(page, 'Way')).toEqual([4]);
        expect(await linesOf(page, 'Way of exploring')).toEqual([2, 2]);
        expect(await linesOf(page, 'The bell')).toEqual([1, 1, 1]);
        expect(await linesOf(page, 'Text size')).toEqual([2, 1]);
        const look = await row(page, 'Time').evaluate((el) => {
          const colour = (token: string) => {
            const probe = el.appendChild(document.createElement('i'));
            probe.style.color = `var(${token})`;
            const drawn = getComputedStyle(probe).color;
            probe.remove();
            return drawn;
          };
          const of = (part: Element) => {
            const s = getComputedStyle(part);
            return { height: part.getBoundingClientRect().height, face: s.fontFamily.split(',')[0]!.replace(/["']/g, ''), size: s.fontSize, weight: s.fontWeight, wash: s.backgroundColor === colour('--selected'), edge: s.boxShadow.includes(colour('--selected-edge')) && s.boxShadow.includes('2px inset') };
          };
          return { line: getComputedStyle(el).borderTopColor === colour('--pill-line'), hours: of(el.children[1]!), days: of(el.children[2]!) };
        });
        const part = { height: 48, face: 'Bitter', size: phone ? '16px' : '20px' };
        expect(look).toEqual({ line: true, hours: { ...part, weight: '700', wash: true, edge: true }, days: { ...part, weight: '400', wash: false, edge: false } });
        await page.locator('#choice-row').screenshot({ path: `test-results/layout-screens/choice-row-${size.width}-${scheme}.png` });
      });

      // Purpose 2.
      test('a pick moves no part', async ({ page }) => {
        await openGallery(page, scheme);
        // Against the row's own corner: the tap scrolls the long page to it.
        const boxes = () =>
          row(page, 'Load').evaluate((el) => {
            const at = el.getBoundingClientRect();
            return [...el.children].map((p) => p.getBoundingClientRect()).map((p) => [p.left - at.left, p.top - at.top, p.width, p.height].map((n) => Math.round(n * 10) / 10));
          });
        const before = await boxes();
        await row(page, 'Load').getByRole('button', { name: 'In slots' }).click();
        await expect(row(page, 'Load').getByRole('button', { name: 'In slots' })).toHaveAttribute('aria-pressed', 'true');
        expect(await boxes()).toEqual(before);
      });

      // Purposes 3 and 4.
      test('two rows, then the list, and back; its ends round in each', async ({ page }) => {
        await openGallery(page, scheme);
        const ways = row(page, 'Way of exploring');
        const box = async (width: number) => ways.evaluate((el, px) => ((el.parentElement!.style.inlineSize = `${px}px`), undefined), width);
        const ends = () =>
          ways.getByRole('button').evaluateAll((parts) =>
            parts.map((p) => {
              const s = getComputedStyle(p);
              return [s.borderTopLeftRadius, s.borderTopRightRadius, s.borderBottomRightRadius, s.borderBottomLeftRadius].map((r) => (r === '0px' ? '-' : 'o')).join('');
            }),
          );
        await box(700);
        await expect.poll(() => linesOf(page, 'Way of exploring')).toEqual([4]);
        expect(await ends()).toEqual(['o--o', '----', '----', '-oo-']);
        await box(320);
        await expect.poll(() => linesOf(page, 'Way of exploring')).toEqual([2, 2]);
        expect(await ends()).toEqual(['o---', '-o--', '---o', '--o-']);
        await box(180);
        await expect.poll(() => linesOf(page, 'Way of exploring')).toEqual([1, 1, 1, 1]);
        expect(await ends()).toEqual(['oo--', '----', '----', '--oo']);
        await box(700);
        await expect.poll(() => linesOf(page, 'Way of exploring')).toEqual([4]);
      });

      // Purpose 5.
      test('stays whole at the Larger text size', async ({ page }) => {
        await openGallery(page, scheme, 'larger');
        const wrong = await page.locator('#choice-row .button-row > button').evaluateAll((parts) =>
          parts.filter((p) => p.scrollWidth > p.clientWidth + 1 || Math.min(p.getBoundingClientRect().width, p.getBoundingClientRect().height) < 44).map((p) => p.textContent),
        );
        expect(wrong).toEqual([]);
        expect(await accessibilityProblems(page, '#choice-row')).toEqual([]);
        await page.locator('#choice-row').screenshot({ path: `test-results/layout-screens/choice-row-larger-${size.width}-${scheme}.png` });
      });

      // Purpose 7.
      test('takes a new text size while it stands open', async ({ page }) => {
        await openGallery(page, scheme);
        const parts = page.locator('#choice-row .button-row > button');
        const cut = () => parts.evaluateAll((all) => all.filter((p) => p.scrollWidth > p.clientWidth + 1).map((p) => p.textContent));
        expect(await cut()).toEqual([]);
        // As the Text size row does it (applyTextSize).
        await page.evaluate(() => {
          document.documentElement.style.setProperty('--text-scale', '1.25');
          document.documentElement.dataset.textSize = 'larger';
        });
        await expect.poll(() => parts.first().evaluate((p) => getComputedStyle(p).fontSize)).toBe(phone ? '20px' : '25px');
        await expect.poll(cut).toEqual([]);
      });

      // Purpose 6: as wide as the status list's pop-up leaves them.
      test('five units: one line by their words, or three and then two', async ({ page }) => {
        await openGallery(page, scheme);
        const units = row(page, 'How long');
        await units.scrollIntoViewIfNeeded();
        expect(await linesOf(page, 'How long')).toEqual(phone ? [3, 2] : [5]);
        const [least, right] = await units.evaluate((el) => [Math.min(...[...el.children].map((p) => p.getBoundingClientRect().width)), el.getBoundingClientRect().right]);
        expect(least).toBeGreaterThanOrEqual(44);
        expect(right).toBeLessThanOrEqual(size.width);
      });
    });
  }
}
