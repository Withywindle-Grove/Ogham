// The exploration method at a crossing and by hand (EB7, ticket #804; page 69 of december, frames 69-18 A and E and
// 69-19 B and D, approved 2026-12-07), in a real browser on the layout page: Move on's step into an Area played
// another way (`?moveOn=way-crossing`, an Area with a long name), and "Exploration method…" in the band's ⋯ over the
// invented quay's expedition (`?town=downtime&methods=5`: five ways, one with a long name). What it checks, in plain words:
//   1. 69-18 A, 69-19 B: the step's "Changes" line stands under "Then", its words inside the pop-up (a long Area's name
//      wraps), centred on a tablet and a sheet from the foot on a phone.
//   2. 69-18 E, 69-19 D: the method switch is Depart's grid in its own pop-up, each method a 44 px target, 8 px from the
//      next across and down; the method in force is pressed; a pick closes it and the toast says "Now exploring by …".
//   3. Everywhere: nothing runs past the screen, no target under 44 px, nothing too small (layoutProblems), and no
//      serious accessibility problem; at 1180 × 820, the PC and 375 px, in light and dark.
// Named pictures go to test-results/layout-screens for sitting C.
import { expect, type Locator } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';
import { departStart } from './depart.ts';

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
    test.describe(`the method at a crossing and by hand (${size.name}, ${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme, reducedMotion: 'reduce' });

      // Purpose 1 (69-18 A, 69-19 B): the step says what changes, under "Then", inside the pop-up.
      test('the step’s Changes line', async ({ page }) => {
        await page.goto('/layout.html?moveOn=way-crossing');
        const step = page.getByRole('dialog', { name: 'Move on: Rowing to 0. The landing' });
        await step.getByRole('button', { name: 'Move' }).waitFor();
        await settled(step);
        await page.evaluate(() => document.fonts.ready);
        const terms = step.locator('.move-summary dt');
        await expect(terms).toHaveText(['Takes', 'Then', 'Changes']);
        const changes = step.locator('.move-summary dd').last();
        await expect(changes).toHaveText('to Wilderness, as The Shingle Beach below the Drowned Customs House is played.');
        const [card, words] = await Promise.all([box(step), box(changes)]);
        expect(words.x + words.width).toBeLessThanOrEqual(card.x + card.width);
        if (size.name === 'phone') expect(Math.round(card.y + card.height)).toBe(size.height);
        const frame = size.name === 'phone' ? '69-19B-step-375' : `69-18A-step-${size.name}`;
        await page.screenshot({ path: `test-results/layout-screens/${frame}-${scheme}.png` });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });

      // Purpose 2 (69-18 E, 69-19 D): "Exploration method…" opens the switch; 44 px, 8 apart; a pick acts at once.
      test('the method by hand', async ({ page }) => {
        test.setTimeout(90_000);
        await page.goto('/layout.html?as=gm&town=downtime&places=isle&methods=5');
        await page.getByRole('button', { name: /The Reedmouth Quay/ }).click();
        await page.getByRole('button', { name: 'Depart' }).click();
        await departStart(page);
        await page.getByRole('button', { name: 'Time options' }).click();
        await page.getByRole('button', { name: /^Exploration method…/ }).click();
        const pop = page.getByRole('dialog', { name: /Exploration method$/ });
        await expect(pop).toBeVisible();
        await settled(pop);
        await page.evaluate(() => document.fonts.ready);
        const how = pop.getByRole('group', { name: 'Exploration method' });
        await expect(how).toHaveClass(/button-row--grid/);
        const buttons = await how.getByRole('button').all();
        expect(buttons).toHaveLength(5);
        const all = await Promise.all(buttons.map(box));
        for (const b of all) expect(b.height).toBeGreaterThanOrEqual(44);
        // 8 px between neighbours, across a row and down a column.
        expect(Math.round(all[1]!.x - (all[0]!.x + all[0]!.width))).toBeGreaterThanOrEqual(8);
        expect(Math.round(all[2]!.y - (all[0]!.y + all[0]!.height))).toBeGreaterThanOrEqual(8);
        const inside = await how.getByRole('button').evaluateAll((els) => els.every((el) => el.scrollWidth <= el.clientWidth + 1));
        expect(inside).toBe(true);
        await expect(how.locator('[aria-pressed="true"]')).toHaveCount(1);
        const frame = size.name === 'phone' ? '69-19D-method-375' : `69-18E-method-${size.name}`;
        await page.screenshot({ path: `test-results/layout-screens/${frame}-${scheme}.png` });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
        // A pick: the pop-up closes and the toast says the new method, with Undo.
        const other = how.locator('[aria-pressed="false"]').first();
        const name = (await other.textContent())!.trim();
        await other.click();
        await expect(pop).toHaveCount(0);
        await expect(page.getByText(`Now exploring by ${name}.`)).toBeVisible();
        await expect(page.getByRole('button', { name: 'Undo' }).last()).toBeVisible();
        await page.screenshot({ path: `test-results/layout-screens/69-18E-method-toast-${size.name}-${scheme}.png` });
        expect(await layoutProblems(page)).toEqual([]);
      });
    });
  }
}
