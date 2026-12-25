// One more reader of the embers (LSC-6 #1324, LSC-7 #1351; lsc-6; review of PR 1349, finding 5), pictured from the
// app for sitting C. No frame of page 91 draws it; it is the same part the framed screens use. (The spell book's
// pop-up was another; since MGT9 #998 it draws no spells a day: spell-books.spec.ts.)
//   1. A trait's own sheet (tap Second wind on the Player tab, `p1=embersfoot`): its Use dots (`UseDots`, lsc-b3) are
//      plain embers, two glowing and one cold ring in one even row; the glowing ones are one 44 px tap, the ring another.
//   2. Nothing spills sideways, and the layout and accessibility checks find nothing.
// At 1180 and 375, light and dark. Pictures: `layout-screens/lsc-embers-use-dots-<width>-<scheme>.png`.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, allOf, layoutProblems } from './checks.ts';

const SIZES = [
  { width: 1180, height: 820 },
  { width: 375, height: 812 },
] as const;

async function dark(page: Page, scheme: 'light' | 'dark') {
  if (scheme === 'dark') await page.addInitScript(() => localStorage.setItem('grimoire.theme', 'dark'));
}

const noSidewaysScroll = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);

for (const { width, height } of SIZES) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`embers' other readers (${width}, ${scheme})`, () => {
      test.use({ viewport: { width, height } });

      test(`1, 2. a trait's sheet draws its Use dots as plain embers, each a tap (${width}, ${scheme})`, async ({ page }) => {
        await dark(page, scheme);
        await page.goto('/layout.html?as=player&p1=embersfoot');
        await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
        await expect(page.getByText('Opening…')).toHaveCount(0);
        await page.evaluate(() => document.fonts.ready);
        const row = page.getByRole('region', { name: 'Abilities and traits' }).getByRole('button', { name: /^Second wind, 2 of 3 left/ });
        await row.scrollIntoViewIfNeeded();
        await row.click();
        const sheet = page.getByRole('dialog', { name: 'Second wind' });
        await expect(sheet).toBeVisible();
        await sheet.evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)));
        const dots = sheet.locator('.use-dots');
        const marks = await dots.evaluate((el) => [...el.querySelectorAll('.embers--plain .embers__ember, .embers--plain .embers__spent')].map((m) => (m.classList.contains('embers__ember') ? 'ember' : 'ring')));
        expect(marks).toEqual(['ember', 'ember', 'ring']);
        // The embers are one tap, the ring another (Francis, 2026-12-23), and every mark stands 8 px from the next.
        const marksAt = await dots.evaluate((el) => [...el.querySelectorAll('.embers__ember, .embers__spent')].map((m) => m.getBoundingClientRect()).map((r) => [r.left, r.right] as const));
        expect(marksAt.slice(1).map(([left], i) => Math.round(left - marksAt[i]![1]))).toEqual([8, 8]);
        for (const tap of await allOf(dots.getByRole('button'), { atLeast: 2 })) {
          const box = (await tap.boundingBox())!;
          expect(box.width).toBeGreaterThanOrEqual(43.5);
          expect(box.height).toBeGreaterThanOrEqual(43.5);
        }
        expect(await noSidewaysScroll(page)).toBe(true);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
        await page.screenshot({ path: `test-results/layout-screens/lsc-embers-use-dots-${width}-${scheme}.png` });
      });
    });
  }
}
