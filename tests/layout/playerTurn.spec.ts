// The players' Player Actions (DT2, #947; frames 82-3 and 82-13 C of december/82, approved 2026-12-10), in a real
// browser on the layout page (`?playerTurn=tile`, `ready`, `sheet`, `messy`, `icons`; src/gallery/PlayerTurnSpecimens.tsx).
// What it checks, in plain words:
//   1. 82-13 C: the turn tile holds "What do you do?" across it, at least 44 px tall, ringed in the lit-light glow; the
//      weather tile beside it shows its icon; after Ready the button reads "Search, ready" with no ring.
//   2. 82-3: the sheet's title, counter, actions, Ready (the one accent) and "The party this turn", its how-to line
//      behind an ⓘ beside the title (#1133 C-33, Francis 2026-12-19); a tap on Ready with nothing chosen opens its
//      pop-up from Ready (92-T).
//   3. Messy data: a long activity, a long name and the player's own words wrap inside the sheet; two characters of one
//      player each have a button; each weather icon draws in its tile.
//   4. Everywhere: nothing runs past the screen, no target under 44 px, nothing too small (layoutProblems), and no
//      serious accessibility problem; at 1180 × 820, the PC and 375 px, light and dark.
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

for (const size of SIZES) {
  for (const scheme of SCHEMES) {
    test.describe(`the players' Player Actions (${size.name}, ${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme, reducedMotion: 'reduce' });

      // Purpose 1 (82-13 C): the glowing button in the turn tile, the weather's icon, and the button after Ready.
      test('82-13 C: "What do you do?" glows in the turn tile; after Ready it reads "Search, ready"', async ({ page }) => {
        await page.goto('/layout.html?playerTurn=tile');
        const tile = page.locator('.players-facts__time').first();
        await tile.waitFor();
        await page.evaluate(() => document.fonts.ready);
        const button = tile.getByRole('button', { name: 'What do you do?' });
        await expect(button).toHaveClass(/turn-actions__button--glow/);
        const b = await box(button);
        const frame = await box(tile);
        expect(b.height).toBeGreaterThanOrEqual(44);
        expect(b.x + b.width).toBeLessThanOrEqual(frame.x + frame.width + 1);
        await expect(page.getByRole('button', { name: 'Weather: Drizzle' }).locator('svg')).toHaveCount(1);
        await page.screenshot({ path: `test-results/layout-screens/82-13c-turn-button-${size.name}-${scheme}.png`, fullPage: true });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);

        await page.goto('/layout.html?playerTurn=ready');
        const ready = page.locator('.players-facts__time').first().getByRole('button', { name: 'Search, ready' });
        await expect(ready).toBeVisible();
        await expect(ready).not.toHaveClass(/turn-actions__button--glow/);
        await page.screenshot({ path: `test-results/layout-screens/82-13c-turn-ready-${size.name}-${scheme}.png`, fullPage: true });
      });

      // Purpose 2 (82-3): the sheet as drawn, and Ready tapped too soon.
      test('82-3: the sheet, Ready and "The party this turn"', async ({ page }) => {
        await page.goto('/layout.html?playerTurn=sheet');
        const sheet = page.getByRole('dialog', { name: /What do you do\?/ });
        await sheet.waitFor();
        await page.evaluate(() => document.fonts.ready);
        await expect(sheet.getByText('Wenna, turn 14')).toBeVisible();
        await expect(sheet.getByRole('button', { name: 'Search' })).toHaveAttribute('aria-pressed', 'true');
        // #1133 C-33 (Francis, 2026-12-19): the how-to line is behind an ⓘ beside the sheet's title, not on its face.
        const line = "Select one of these actions and describe to the GM what you'd like to accomplish this turn.";
        await expect(sheet.getByText(line)).toHaveCount(0);
        await expect(sheet.getByRole('button', { name: line })).toBeVisible();
        await expect(sheet.locator('.button-primary')).toHaveCount(1);
        await expect(sheet.getByRole('region', { name: 'The party this turn' }).getByRole('listitem')).toHaveCount(3);
        await page.screenshot({ path: `test-results/layout-screens/82-3-turn-sheet-${size.name}-${scheme}.png` });
        if (scheme === 'light' && size.name !== 'pc') await page.screenshot({ path: `test-results/layout-screens/1133c-f-turn-sheet-${size.width}-light.png` });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
        // Ready with nothing chosen: from the tile, a fresh sheet.
        await page.goto('/layout.html?playerTurn=tile');
        await page.locator('.players-facts__time').first().getByRole('button', { name: 'What do you do?' }).click();
        await page.getByRole('dialog', { name: /What do you do\?/ }).getByRole('button', { name: 'Ready' }).click();
        // The refusal opens from Ready itself (92-T, a refusal while its button shows), not a centred pop-up.
        await expect(page.locator('.button-tip').getByText('Pick an action first')).toBeVisible();
        await page.screenshot({ path: `test-results/layout-screens/82-3-turn-sheet-blocked-${size.name}-${scheme}.png` });
        expect(await layoutProblems(page)).toEqual([]);
      });

      // Purpose 3: messy data wraps inside its parts; every weather icon draws.
      test('messy data: long words wrap in the sheet; two characters, two buttons; each weather icon', async ({ page }) => {
        await page.goto('/layout.html?playerTurn=messy');
        const sheet = page.getByRole('dialog', { name: /What do you do\?/ });
        await sheet.waitFor();
        await page.evaluate(() => document.fonts.ready);
        await expect(sheet.getByLabel('What they do')).toBeVisible();
        const frame = await box(sheet);
        for (const part of await allOf(sheet.locator('.button-row button, .turn-actions__row'), { atLeast: 1 })) {
          const at = await box(part);
          expect(at.x + at.width).toBeLessThanOrEqual(frame.x + frame.width + 1);
        }
        await page.screenshot({ path: `test-results/layout-screens/82-3-turn-sheet-messy-${size.name}-${scheme}.png`, fullPage: true });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);

        await page.goto('/layout.html?playerTurn=tile');
        await expect(page.locator('.players-facts__time').nth(1).locator('.turn-actions__button')).toHaveCount(2);

        await page.goto('/layout.html?playerTurn=icons');
        // The seven icons, and the plain cloud where the pack names none.
        await expect(page.getByRole('button', { name: /^Weather: / }).locator('svg')).toHaveCount(8);
        await page.screenshot({ path: `test-results/layout-screens/weather-icons-${size.name}-${scheme}.png`, fullPage: true });
        expect(await layoutProblems(page)).toEqual([]);
      });
    });
  }
}
