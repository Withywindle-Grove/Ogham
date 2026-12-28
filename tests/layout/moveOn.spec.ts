// Moving on, as parts (December dec-7 piece 4a; mc-41, mc-41a, mc-42, mc-42a), in a real browser on the layout page
// (`?moveOn=obstacle`, `proposal`, `proposal-plain`; the GM's list is Travel since #1681, travelSheet.spec.ts). What it
// checks, in plain words:
//   * Yes and No sit side by side, equal; the obstacle block comes before the sheet's short lines;
//   * the step of a way the GM decides (sf-15, PU1; the only step left since sl-9) is centred on a tablet and a sheet
//     from the foot on a phone, Back alone, the foot's full width (std-6, #2321); a plain way has no step (moveOnOneTap.spec.ts);
//   * nothing scrolls sideways and axe finds no serious problem, in light and dark, on every state of the page.
import { expect, type Locator } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

const box = async (l: Locator) => {
  const b = await l.boundingBox();
  if (!b) throw new Error('not drawn');
  return b;
};

/** The pop-up at rest: a way's step is a sheet that slides up on a phone (200 ms), measured once it has stopped. */
const settled = (dialog: Locator) => dialog.evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)));

for (const size of [
  { name: 'phone', width: 375, height: 812 },
  { name: 'tablet', width: 1024, height: 768 },
] as const) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`moving on's parts (${size.name}, ${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme });

      // Purpose (B9; page 24, WY1a): a decided way's step has no Where line and no line about the log, its one foot row
      // Back alone (PU1 A; sl-9 took Move away).
      test('a decided way’s step: two short lines, Back alone', async ({ page }) => {
        await page.goto('/layout.html?moveOn=obstacle');
        const step = page.getByRole('dialog', { name: 'Travel: Rowing to 5. The sea cave' });
        await step.getByRole('button', { name: 'Yes' }).waitFor();
        expect(await step.locator('.dialog__actions button').allInnerTexts()).toEqual(['Back']);
        expect(await step.locator('.move-summary dt').allInnerTexts()).toEqual(['Takes', 'Then']);
      });

      // Purpose (sf-15; page 44, PU1 A and D; sf-28): a decided way's step is the standard pop-up, as tall as its words:
      // centred on a tablet, a sheet from the foot on a phone, the screen's width; one foot row, Back its full width
      // (std-6, #2321), 56 px high, level with nothing else (sl-9 took Move away); the checks pass.
      test('a way’s step: centred, or a sheet from the foot; Back fills the foot', async ({ page }) => {
        await page.goto('/layout.html?moveOn=obstacle');
        const step = page.getByRole('dialog', { name: 'Travel: Rowing to 5. The sea cave' });
        await step.getByRole('button', { name: 'Yes' }).waitFor();
        await settled(step);
        await expect(step).not.toHaveClass(/dialog--wide/);
        const card = await box(step);
        if (size.name === 'tablet') {
          expect(Math.abs(card.x + card.width / 2 - size.width / 2)).toBeLessThanOrEqual(1);
          expect(Math.abs(card.y + card.height / 2 - size.height / 2)).toBeLessThanOrEqual(1);
          // The standard pop-up, never the screen's width (the obstacle's words make it wider than the plain step was).
          expect(card.width).toBeLessThan(size.width * 0.75);
        } else {
          expect(Math.abs(card.y + card.height - size.height)).toBeLessThanOrEqual(1);
          expect(Math.abs(card.width - size.width)).toBeLessThanOrEqual(1);
        }
        const [lines, back] = await Promise.all([box(step.locator('.move-summary')), box(step.getByRole('button', { name: 'Back' }))]);
        expect(Math.abs(back.x - lines.x)).toBeLessThanOrEqual(1);
        expect(Math.abs(back.width - lines.width)).toBeLessThanOrEqual(1);
        expect(back.height).toBeGreaterThanOrEqual(56);
        await expect(step.getByRole('button', { name: 'Move', exact: true })).toHaveCount(0);
        await page.screenshot({ path: `test-results/layout-screens/move-on-step-${size.name}-${scheme}.png` });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });

      // Purpose: a way with an obstacle shows the obstacle block before the short lines, then Yes and No side by side,
      // equal, each a 44 px target.
      test('a way with an obstacle: the block first, Yes and No equal', async ({ page }) => {
        await page.goto('/layout.html?moveOn=obstacle');
        const dialog = page.getByRole('dialog', { name: 'Travel: Rowing to 5. The sea cave' });
        await dialog.getByRole('button', { name: 'Yes' }).waitFor();
        await settled(dialog);
        const [block, lines, yes, no] = await Promise.all([box(dialog.locator('.obstacle-block')), box(dialog.locator('.move-summary')), box(dialog.getByRole('button', { name: 'Yes' })), box(dialog.getByRole('button', { name: 'No' }))]);
        expect(lines.y).toBeGreaterThan(block.y + block.height - 1);
        expect(Math.abs(yes.width - no.width)).toBeLessThan(1);
        expect(Math.abs(yes.y - no.y)).toBeLessThan(1);
        expect(yes.x, 'Yes at the right of No (#2321)').toBeGreaterThan(no.x);
        expect(yes.height).toBeGreaterThanOrEqual(44);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });

      // Purpose: a proposed way's sheet shows its count beside the ✕ and passes the checks.
      test('a proposed way', async ({ page }) => {
        await page.goto('/layout.html?moveOn=proposal');
        const dialog = page.getByRole('dialog', { name: 'Wren proposes: Rowing to 5. The sea cave' });
        const [count, close] = await Promise.all([box(dialog.locator('.move-sheet__count')), box(dialog.getByRole('button', { name: 'Close' }))]);
        expect(count.x + count.width).toBeLessThanOrEqual(close.x + 1);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });

      // Purpose (review of #755): a proposal with no obstacle passes the layout and accessibility checks too.
      test('a proposed way with no obstacle: layout and accessibility', async ({ page }) => {
        await page.goto('/layout.html?moveOn=proposal-plain');
        await page.getByRole('dialog', { name: 'Ash proposes: Rowing to 2. The wreck' }).waitFor();
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });
    });
  }
}
