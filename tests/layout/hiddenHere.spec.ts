// The GM's Hidden here (DT3, #949; frame 82-3 of december/82, approved 2026-12-10 with dxa-22 and dxa-23), in a real
// browser on the layout page (`?hiddenHere=list`, `shown`, `messy`, `none`, `button`; src/gallery/HiddenHereSpecimens.tsx).
// What it checks, in plain words:
//   1. 82-3, with no title and no place's name to see (#1745), the ✕ at the right, 44 px; the secret door with the Search chance and its d8 glyph, the trap
//      with its chance, each row inside the card; each eye bare (no box) and a 44 px target, closed; who searched here.
//   2. A tap on the door's eye, and on the trap's (#2346), opens it.
//   3. Messy data: a 45-letter place, long notes and names, turn 999 wrap inside the card; the why of an eye with
//      nothing to show stands under its row.
//   4. A place that hides nothing says so; the button that opens it is 44 px tall.
//   5. Everywhere: nothing runs past the screen, no target under 44 px, nothing too small (layoutProblems), and no
//      serious accessibility problem; at 1180 × 820, the PC and 375 px, light and dark.
// Named pictures go to test-results/layout-screens for sitting C.
import { expect, type Locator } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

const SIZES = [
  { name: 'tablet', width: 1180, height: 820 },
  { name: 'pc', width: 1440, height: 900 },
  { name: 'phone', width: 375, height: 812 },
] as const;
const SCHEMES = ['light', 'dark'] as const;

const box = async (l: Locator) => {
  const b = await l.boundingBox();
  if (!b) throw new Error('not drawn');
  return b;
};

for (const size of SIZES) {
  for (const scheme of SCHEMES) {
    test.describe(`Hidden here (${size.name}, ${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme, reducedMotion: 'reduce' });

      // Purpose 1 and 2 (82-3): the rows, their chances and dice, the bare 44 px eyes, who searched; a tap opens an eye.
      test('82-3: the hidden door and the traps, with bare eyes', async ({ page }) => {
        await page.goto('/layout.html?hiddenHere=list');
        const sheet = page.getByRole('dialog', { name: /Hidden here/ });
        await sheet.waitFor();
        await page.evaluate(() => document.fonts.ready);
        await expect(sheet.getByText('1. Gate hall')).toHaveCount(0);
        await expect(sheet.getByRole('heading')).toHaveCount(0);
        const [close, whole] = [await box(sheet.getByRole('button', { name: 'Close' })), await box(sheet)];
        expect(Math.min(close.width, close.height)).toBeGreaterThanOrEqual(44);
        expect(close.x).toBeGreaterThan(whole.x + whole.width / 2);
        const rows = sheet.locator('.hidden-here__row');
        await expect(rows).toHaveCount(3);
        await expect(rows.nth(0)).toContainText('A secret door, north wall of 1, to 5. Hidden store, 1–2 on d8');
        await expect(rows.nth(0).locator('.die-glyph--d8')).toHaveCount(1);
        await expect(rows.nth(1)).toContainText('Springs on 1–3 on d8');
        await expect(sheet.getByText('Pell searched here on turn 12.')).toBeVisible();
        const card = await box(sheet);
        for (let i = 0; i < 3; i++) {
          const r = await box(rows.nth(i));
          expect(r.x + r.width).toBeLessThanOrEqual(card.x + card.width + 1);
          const eye = rows.nth(i).getByRole('switch');
          const e = await box(eye);
          expect(e.height).toBeGreaterThanOrEqual(44);
          expect(e.width).toBeGreaterThanOrEqual(44);
          // Bare (dxa-23): no box around the eye.
          expect(await eye.evaluate((el) => getComputedStyle(el).borderTopStyle)).toBe('none');
          await expect(eye).toHaveAttribute('aria-checked', 'false');
        }
        await page.screenshot({ path: `test-results/layout-screens/82-3-hidden-here-${size.name}-${scheme}.png` });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
        for (const i of [0, 1]) {
          await rows.nth(i).getByRole('switch').click();
          await expect(rows.nth(i).getByRole('switch')).toHaveAttribute('aria-checked', 'true');
        }
        await page.screenshot({ path: `test-results/layout-screens/82-3-hidden-here-open-${size.name}-${scheme}.png` });
      });

      // Purpose 3: messy words wrap inside the card, and the why of a blocked eye stands under its row.
      test('messy: long names and turn 999 wrap inside the card', async ({ page }) => {
        await page.goto('/layout.html?hiddenHere=messy');
        const sheet = page.getByRole('dialog', { name: /Hidden here/ });
        await sheet.waitFor();
        await page.evaluate(() => document.fonts.ready);
        await expect(sheet.getByText('Wenna searched here on turn 999.')).toBeVisible();
        await expect(sheet.getByText(/Nothing to show/)).toBeVisible();
        const card = await box(sheet);
        const rows = sheet.locator('.hidden-here__row');
        for (let i = 0; i < 3; i++) {
          const r = await box(rows.nth(i));
          expect(r.x + r.width).toBeLessThanOrEqual(card.x + card.width + 1);
        }
        await page.screenshot({ path: `test-results/layout-screens/82-3-hidden-here-messy-${size.name}-${scheme}.png` });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });

      // Purpose 4: nothing hidden says so; the button that opens Hidden here is a 44 px target.
      test('nothing hidden, and the button', async ({ page }) => {
        await page.goto('/layout.html?hiddenHere=none');
        const sheet = page.getByRole('dialog', { name: /Hidden here/ });
        await sheet.waitFor();
        await expect(sheet.getByText('The pack hides nothing here.')).toBeVisible();
        await expect(sheet.getByText('No one has searched here yet.')).toBeVisible();
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
        await page.goto('/layout.html?hiddenHere=button');
        const button = page.getByRole('button', { name: 'Hidden here' });
        await button.waitFor();
        expect((await box(button)).height).toBeGreaterThanOrEqual(44);
        expect(await layoutProblems(page)).toEqual([]);
        await button.click();
        await expect(page.getByRole('dialog', { name: /Hidden here/ })).toBeVisible();
      });
    });
  }
}
