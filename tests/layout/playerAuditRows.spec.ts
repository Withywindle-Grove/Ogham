// dec-14 player audit, batch F (docs/plans/dec-14-player-audit-fixes.md).
// (Row 6 was of the At hand lists, gone from the Player tab with #1850 and from the Pack tab with #1887.)
// Row 7a (page 39, frames 39-4 to 39-6, approved 2026-11-24, A2) on the plain test character (`?p1=1`). Purposes:
//   7a-1. The armour class tile's line names the score in full, the setting's own long name, then its figure
//         ("Nimbleness +1"), never "AC", "from" or the short name; on a tablet, a phone, and a phone at Larger text.
//   7a-2. The line is never cut: it wraps if it must (no ellipsis, nothing hidden), and nothing in it is under 14 px.
//   (A score that adds nothing leaves no line: no test character has one, so explain.test.ts covers it.)
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

const PHONE = { width: 375, height: 812 };
const TABLET = { width: 1180, height: 820 };
const SCHEMES = ['light', 'dark'] as const;

const noSpill = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);

const AC_SIZES = [
  { name: 'tablet', size: TABLET, larger: false },
  { name: 'phone', size: PHONE, larger: false },
  { name: 'phone, Larger text', size: PHONE, larger: true },
] as const;

for (const scheme of SCHEMES) {
  test.describe(`row 7a: the armour class line in whole words (${scheme})`, () => {
    test.use({ colorScheme: scheme });

    for (const at of AC_SIZES) {
      test(`7a. "Nimbleness +1", whole and never cut (${at.name}, ${scheme})`, async ({ page }) => {
        if (at.larger) await page.addInitScript(() => localStorage.setItem('grimoire.textSize', 'larger'));
        await page.setViewportSize(at.size);
        await page.goto('/layout.html?as=player&p1=1');
        await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
        const vitals = page.getByRole('region', { name: 'Vitals' });
        await expect(vitals).toBeVisible();
        await page.evaluate(() => document.fonts.ready);

        const line = vitals.getByRole('button', { name: /^Armour class / }).locator('.stat-tile__caption');
        await expect(line).toHaveText('Nimbleness +1');
        const facts = await line.evaluate((el) => {
          const s = getComputedStyle(el);
          return { cut: el.scrollWidth > el.clientWidth + 1 || s.textOverflow === 'ellipsis' || !['none', ''].includes(s.webkitLineClamp), size: parseFloat(s.fontSize) };
        });
        expect(facts.cut).toBe(false);
        expect(facts.size).toBeGreaterThanOrEqual(14);

        expect(await noSpill(page)).toBe(true);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page, 'section[aria-label="Vitals"]')).toEqual([]);
      });
    }
  });
}
