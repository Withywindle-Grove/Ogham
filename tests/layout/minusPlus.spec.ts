// − and + in a real browser (#2323; page 105, frames 105-4 and 105-4P, approved 2026-12-27), on the gallery's
// `minus-plus` section, at 1180 and 375 px, light and dark. What it checks, in plain words:
//   1. 0, 3, 999, a figure and an empty typed field stand in the frame's pill: − and + 56 by 48 px, the number between
//      them in Bitter bold, the edge in the pill's line.
//   2. Hit points: the number at the left, − and + joined at the right, 56 px high.
//   3. Nothing picked yet is a round + of 48 px; a tap on it brings the pill, and the focus stays on the +.
//   4. − and + keep their size beside a long number in a narrow place; the box that is typed in gives way.
//   5. The ends of the pill are round, so a focus mark is not cut.
//   6. At the Larger text size too: no number cut, no control under 44 px, no accessibility problem.
//   7. The damage pad's four steps and its number are one pill, 56 px high, inside a phone's width.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems } from './checks.ts';

const SIZES = [
  { name: 'tablet', width: 1180, height: 820 },
  { name: 'phone', width: 375, height: 812 },
] as const;

const section = (page: Page) => page.locator('#minus-plus');
/** The pill of a row, by one of its buttons' spoken names. */
const pill = (page: Page, button: string) => section(page).locator('.stepper').filter({ has: page.getByRole('button', { name: button, exact: true }) });
const sizes = (page: Page, button: string) =>
  pill(page, button).evaluate((el) =>
    [...el.children].map((c) => c.getBoundingClientRect()).map((r) => [Math.round(r.width), Math.round(r.height)]),
  );

async function openGallery(page: Page, theme: string, text: 'standard' | 'larger' = 'standard') {
  await page.goto(`/gallery.html?theme=${theme}&size=${text}`);
  await expect(pill(page, 'More torches')).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

for (const size of SIZES) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`− and + (${size.name}, ${scheme})`, () => {
      const phone = size.name === 'phone';
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme });

      // Purposes 1 and 2, and the pictures.
      test('has the frame’s sizes and look', async ({ page }) => {
        await openGallery(page, scheme);
        for (const [button, number] of [
          ['More torches', 72],
          ['More candles', 72],
          ['More arrows', 72],
          ['Raise Weight', 88],
          ['Raise Value', 88],
          ['More Listening at doors', phone ? 88 : 104],
        ] as const)
          expect(await sizes(page, button), button).toEqual([
            [56, 48],
            [number, 48],
            [56, 48],
          ]);
        const look = await pill(page, 'More torches').evaluate((el) => {
          const probe = el.appendChild(document.createElement('i'));
          probe.style.color = 'var(--pill-line)';
          const line = getComputedStyle(probe).color;
          probe.remove();
          const s = getComputedStyle(el.children[1]!);
          const edge = getComputedStyle(el);
          return { edge: edge.borderTopColor === line && edge.backgroundColor === line, face: s.fontFamily.split(',')[0]!.replace(/["']/g, ''), size: s.fontSize, weight: s.fontWeight };
        });
        expect(look).toEqual({ edge: true, face: 'Bitter', size: '24px', weight: '700' });

        expect(await sizes(page, 'Heal 1')).toEqual([
          [56, 56],
          [56, 56],
        ]);
        const [figure, steps] = await Promise.all([section(page).locator('.hp-box__figure').boundingBox(), pill(page, 'Heal 1').boundingBox()]);
        expect(figure!.x + figure!.width).toBeLessThanOrEqual(steps!.x + 0.5);
        await section(page).screenshot({ path: `test-results/layout-screens/minus-plus-${size.width}-${scheme}.png` });
      });

      // Purpose 3.
      test('a round + alone, then the pill', async ({ page }) => {
        await openGallery(page, scheme);
        const add = section(page).getByRole('button', { name: 'Add rations', exact: true });
        const box = (await add.boundingBox())!;
        expect([box.width, box.height]).toEqual([48, 48]);
        expect(await add.evaluate((e) => parseFloat(getComputedStyle(e).borderTopLeftRadius))).toBeGreaterThanOrEqual(24);
        await add.click();
        await expect(section(page).getByRole('button', { name: 'More rations', exact: true })).toBeFocused();
        expect(await sizes(page, 'More rations')).toEqual([
          [56, 48],
          [72, 48],
          [56, 48],
        ]);
      });

      // Purposes 4 and 5.
      test('− and + never give way; the ends are round', async ({ page }) => {
        await openGallery(page, scheme);
        const weight = pill(page, 'Raise Weight');
        await weight.evaluate((el) => (el.style.inlineSize = '164px'));
        expect(await sizes(page, 'Raise Weight')).toEqual([
          [56, 48],
          [48, 48],
          [56, 48],
        ]);
        const ends = await pill(page, 'More arrows').evaluate((el) =>
          [...el.children].map((c) => {
            const s = getComputedStyle(c);
            return [s.borderTopLeftRadius, s.borderTopRightRadius, s.borderBottomRightRadius, s.borderBottomLeftRadius].map((r) => (r === '0px' ? '-' : 'o')).join('');
          }),
        );
        expect(ends).toEqual(['o--o', '----', '-oo-']);
      });

      // Purpose 6.
      test('stays whole at the Larger text size', async ({ page }) => {
        await openGallery(page, scheme, 'larger');
        const wrong = await section(page)
          .locator('.stepper > *')
          .evaluateAll((parts) => parts.filter((p) => p.scrollWidth > p.clientWidth + 1 || Math.min(p.getBoundingClientRect().width, p.getBoundingClientRect().height) < 44).map((p) => p.outerHTML));
        expect(wrong).toEqual([]);
        const out = await section(page).locator('.stepper').evaluateAll((pills, width) => pills.filter((p) => p.getBoundingClientRect().right > width).map((p) => p.outerHTML), size.width);
        expect(out).toEqual([]);
        expect(await accessibilityProblems(page, '#minus-plus')).toEqual([]);
        await section(page).screenshot({ path: `test-results/layout-screens/minus-plus-larger-${size.width}-${scheme}.png` });
      });

      // Purpose 7.
      test('the damage pad is one pill', async ({ page }) => {
        await openGallery(page, scheme);
        const pad = page.locator('.damage-pad').first();
        const parts = await pad.locator('.damage-pad__stepper').evaluate((el) => [...el.children].map((c) => c.getBoundingClientRect()).map((r) => [Math.round(r.width), Math.round(r.height)]));
        expect(parts).toEqual([
          [56, 56],
          [56, 56],
          [80, 56],
          [56, 56],
          [56, 56],
        ]);
        await pad.screenshot({ path: `test-results/layout-screens/damage-pad-${size.width}-${scheme}.png` });
        // The number typed: its field keeps the number's place in the pill.
        await pad.locator('.damage-pad__stepper > :nth-child(3)').click();
        const field = await pad.getByRole('textbox', { name: 'Amount' }).boundingBox();
        expect([Math.round(field!.width), Math.round(field!.height)]).toEqual([80, 56]);
        await pad.screenshot({ path: `test-results/layout-screens/damage-pad-typed-${size.width}-${scheme}.png` });
      });
    });
  }
}
