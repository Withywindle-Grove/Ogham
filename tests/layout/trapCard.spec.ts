// The trap card (DT5, #951; frame 82-8 of december/82, its second pop-up, approved 2026-12-10), in a real browser on
// the layout page (`?trap=card`, `words`, `messy`; src/gallery/TrapSpecimens.tsx). What it checks, in plain words:
//   1. 82-8: the counter "The party entered 3. Chapel" over the title "The pit in 3"; "Springs on 1–3 on d8" led by its
//      d8 glyph; "On whoever walks first: Wenna (front)."; Sprung / Not sprung, no accent; the trap's words one tap
//      away, folded; every target 44 px or more.
//   2. The words unfolded: the trigger, the effect and the page.
//   3. Messy words (a long trap and place name, a d20, two long names at the front, long words): everything wraps
//      inside the pop-up.
//   4. Everywhere: nothing runs past the screen, no target under 44 px, nothing too small (layoutProblems), and no
//      serious accessibility problem; at 1180 × 820, the PC and 375 px (a sheet from the foot), light and dark.
// Named pictures go to test-results/layout-screens for sitting C.
import { expect, type Locator } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, allOf, layoutProblems } from './checks.ts';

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
/** The pop-up at rest: a sheet slides up on a phone, measured once it has stopped. */
const settled = (dialog: Locator) => dialog.evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)));

for (const size of SIZES) {
  for (const scheme of SCHEMES) {
    test.describe(`the trap card (${size.name}, ${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme, reducedMotion: 'reduce' });

      // Purpose 1 (82-8): the card as the party enters.
      test('82-8: the trap, its chance with its die, on whom, Sprung / Not sprung', async ({ page }) => {
        await page.goto('/layout.html?trap=card');
        const card = page.getByRole('dialog', { name: /The pit in 3/ });
        await card.getByRole('button', { name: 'Sprung', exact: true }).waitFor();
        await settled(card);
        await page.evaluate(() => document.fonts.ready);
        await expect(card.getByText('The party entered 3. Chapel')).toBeVisible();
        const chance = card.locator('.roll-row');
        await expect(chance).toHaveText('Springs on 1–3 on d8');
        await expect(chance.locator('svg[data-die="8"]')).toHaveCount(1);
        await expect(card.getByText('On whoever walks first: Wenna (front).')).toBeVisible();
        await expect(card.getByRole('button', { name: 'Not sprung' })).toBeVisible();
        await expect(card.locator('.button-primary')).toHaveCount(0);
        await expect(card.getByRole('button', { name: 'The pit’s words ›' })).toHaveAttribute('aria-expanded', 'false');
        for (const b of await allOf(card.getByRole('button'), { atLeast: 1 })) expect((await box(b)).height).toBeGreaterThanOrEqual(44);
        await page.screenshot({ path: `test-results/layout-screens/82-8-trap-${size.name}-${scheme}.png` });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });

      // Purpose 2: the trap's words unfolded.
      test('the trap’s words unfolded', async ({ page }) => {
        await page.goto('/layout.html?trap=words');
        const card = page.getByRole('dialog', { name: /The pit in 3/ });
        await card.getByRole('button', { name: 'Sprung', exact: true }).waitFor();
        await settled(card);
        await expect(card.getByText('The floor tips into a shallow pit of cold mud.')).toBeVisible();
        await expect(card.getByText('p. 12')).toBeVisible();
        await page.screenshot({ path: `test-results/layout-screens/82-8-trap-words-${size.name}-${scheme}.png` });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });

      // Purpose 3: messy words wrap inside the pop-up.
      test('messy words wrap inside the pop-up', async ({ page }) => {
        await page.goto('/layout.html?trap=messy');
        const card = page.getByRole('dialog', { name: /in 113/ });
        await card.getByRole('button', { name: 'Sprung', exact: true }).waitFor();
        await settled(card);
        await page.evaluate(() => document.fonts.ready);
        await expect(card.locator('.roll-row')).toHaveText('Springs on 1–6 on d20');
        await expect(card.getByText(/Orrin Fenwatcher-Hollowmere and Ysolde Marrowgate \(front\)/)).toBeVisible();
        const edge = await box(card);
        for (const part of await allOf(card.locator('p, button, h2'), { atLeast: 1 })) {
          const b = await box(part);
          expect(b.x + b.width).toBeLessThanOrEqual(edge.x + edge.width + 1);
        }
        await page.screenshot({ path: `test-results/layout-screens/82-8-trap-messy-${size.name}-${scheme}.png`, fullPage: true });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });
    });
  }
}
