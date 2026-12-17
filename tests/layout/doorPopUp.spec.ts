// A door's pop-up (DT4, #950; frame 82-8 of december/82, approved 2026-12-10), in a real browser on the layout page
// (`?door=force`, `closed`, `messy`; src/gallery/DoorSpecimens.tsx). What it checks, in plain words:
//   1. 82-8: the counter "Door between the landing and 3. Chapel" over the title "A stuck door"; the four actions; with
//      Force it chosen, "Force it: who?" over the characters, the chance "Opens on 1–2 on d8" with its d8 glyph, and
//      Opens / Stays shut; no accent button; every target 44 px or more.
//   2. As it opens, the four actions alone.
//   3. Messy words (a long counter, long action names, six characters with long names): everything wraps inside the
//      pop-up, "No roll" where the action has none.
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
    test.describe(`a door's pop-up (${size.name}, ${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme, reducedMotion: 'reduce' });

      // Purpose 1 (82-8): Force it chosen on a stuck door.
      test('82-8: Force it, who, the chance with its die, Opens / Stays shut', async ({ page }) => {
        await page.goto('/layout.html?door=force');
        const door = page.getByRole('dialog', { name: /A stuck door/ });
        await door.getByRole('button', { name: 'Opens' }).waitFor();
        await settled(door);
        await page.evaluate(() => document.fonts.ready);
        await expect(door.getByText('Door between the landing and 3. Chapel')).toBeVisible();
        const actions = door.getByRole('group', { name: 'What they do' }).getByRole('button');
        await expect(actions).toHaveText(['Listen', 'Force it', 'Pick the lock', 'Spike it open']);
        await expect(door.getByText('Force it: who?')).toBeVisible();
        await expect(door.getByRole('group', { name: 'Force it: who?' }).getByRole('button', { name: 'Orrin' })).toHaveAttribute('aria-pressed', 'true');
        const chance = door.locator('.door-pop__chance');
        await expect(chance).toHaveText('Opens on 1–2 on d8');
        await expect(chance.locator('svg[data-die="8"]')).toHaveCount(1);
        await expect(door.getByRole('button', { name: 'Stays shut' })).toBeVisible();
        await expect(door.locator('.button-primary')).toHaveCount(0);
        for (const b of await allOf(door.getByRole('button'), { atLeast: 1 })) expect((await box(b)).height).toBeGreaterThanOrEqual(44);
        await page.screenshot({ path: `test-results/layout-screens/82-8-door-${size.name}-${scheme}.png` });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });

      // Purpose 2: as it opens, the actions alone.
      test('as it opens: the four actions alone', async ({ page }) => {
        await page.goto('/layout.html?door=closed');
        const door = page.getByRole('dialog', { name: /A stuck door/ });
        await door.getByRole('button', { name: 'Force it' }).waitFor();
        await settled(door);
        await expect(door.getByText(/who\?/)).toHaveCount(0);
        await expect(door.getByRole('button', { name: 'Opens' })).toHaveCount(0);
        await page.screenshot({ path: `test-results/layout-screens/82-8-door-closed-${size.name}-${scheme}.png` });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });

      // Purpose 3: messy words wrap inside the pop-up.
      test('messy words: long names and six characters wrap inside the pop-up', async ({ page }) => {
        await page.goto('/layout.html?door=messy');
        const door = page.getByRole('dialog', { name: /A locked door/ });
        await door.getByRole('button', { name: 'Opens' }).waitFor();
        await settled(door);
        await page.evaluate(() => document.fonts.ready);
        await expect(door.locator('.door-pop__chance')).toHaveText('No roll');
        await expect(door.getByRole('group', { name: 'Pick the lock: who?' }).getByRole('button')).toHaveCount(6);
        const frame = await box(door);
        for (const b of await allOf(door.getByRole('button'), { atLeast: 1 })) {
          const at = await box(b);
          expect(at.x + at.width).toBeLessThanOrEqual(frame.x + frame.width + 1);
        }
        await page.screenshot({ path: `test-results/layout-screens/82-8-door-messy-${size.name}-${scheme}.png` });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });
    });
  }
}
