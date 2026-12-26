// dec-14 player audit, batch C (docs/plans/dec-14-player-audit-fixes.md; page 38 of december, approved 2026-11-24).
// (Row 8 was of the speed card beside the load card, gone from the Player tab with #1850.)
// Row 7b, reversed 2026-11-25 ("Back to Missile", Francis), on the plain test character (`layout.html?as=player&p1=1`).
// Purposes:
//   The Attack tile's line reads "Melee +2, Missile +1": each kind with its capital, as the setting gives it (tfw-7;
//   on a phone, stacked a part a line, as every tile's line is when it doesn't fit).
//   No sideways scroll at 375 px, no serious accessibility problem, in light and dark.
import { expect } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

const SIZES = [
  { name: 'tablet', width: 1180, height: 820 },
  { name: 'phone', width: 375, height: 812 },
] as const;
const SCHEMES = ['light', 'dark'] as const;

for (const scheme of SCHEMES) {
  test.describe(`the attack line keeps its capitals (${scheme})`, () => {
    test.use({ colorScheme: scheme });

    for (const size of SIZES) {
      test(`a capital on each kind (${size.name}, ${scheme})`, async ({ page }) => {
        await page.setViewportSize({ width: size.width, height: size.height });
        await page.goto('/layout.html?as=player&p1=1');
        await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
        const vitals = page.getByRole('region', { name: 'Vitals' });
        await expect(vitals).toBeVisible();
        await page.evaluate(() => document.fonts.ready);

        const line = vitals.getByRole('button', { name: /^Attack / }).locator('.stat-tile__caption');
        await expect(line).toBeVisible();
        // Too narrow for one line (a phone), the tile stacks the parts, one a line, without the comma.
        const parts = line.locator('.stat-tile__part');
        const shown = (await parts.count()) > 0 ? (await parts.allTextContents()).join(', ') : (await line.textContent())!;
        expect(shown).toBe('Melee +2, Missile +1');

        expect(await layoutProblems(page)).toEqual([]);
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
        expect(await accessibilityProblems(page, 'section[aria-label="Vitals"]')).toEqual([]);
      });
    }
  });
}
