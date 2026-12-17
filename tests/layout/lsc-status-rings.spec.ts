// LSC-1 (#1321; spec docs/specs/light-speed-charge.md, "The status rings (lsc-7)", seam 3): the status row's rings line
// up at the top, against page 91's frames 91-P, 91-Pd, 91-P1024, 91-P1024d, 91-PP, 91-PPd
// (docs/design/mockups/december/91-light-speed-charge-sitting-a.html, approved 2026-12-17), on the P1 test character's
// head (`layout.html?as=player&p1=1`: Lantern-blessed and Heron sight take two lines, Chilled and Weary one). Purposes,
// each a test below, at 1180 × 820, 1024 × 768 and 375 × 812, light and dark:
//   1. 91-P / 91-P1024 / 91-PP: every ring's top sits on one line (within 1 px) whether its name takes one line or two,
//      each name hangs under its ring, and nothing scrolls sideways.
//   2. The crowded head (`p1=messy`, nine statuses): the rings and "+N" start on the same line too.
// Each with the shared checks (no sideways scroll, 44 px targets, nothing under 14 px, axe). Named pictures go to
// test-results/layout-screens/ for sitting C.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

const SIZES = [
  { name: 'tablet', width: 1180, height: 820 },
  { name: 'tablet-1024', width: 1024, height: 768 },
  { name: 'phone', width: 375, height: 812 },
] as const;
const SCHEMES = ['light', 'dark'] as const;

const shot = (name: string) => `test-results/layout-screens/${name}.png`;

async function openHead(page: Page, head: string) {
  await page.goto(`/layout.html?as=player&p1=${head}`);
  await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
  await expect(page.locator('.player-head .status-ring').first()).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

/** The top of each ring (and "+N") in the head's status row, in page order. */
async function ringTops(page: Page) {
  return page
    .locator('.player-head .status-ring-row')
    .first()
    .locator('.status-ring__mark, .status-ring-more')
    .evaluateAll((els) => els.map((el) => el.getBoundingClientRect().top));
}

for (const size of SIZES) {
  for (const scheme of SCHEMES) {
    test.describe(`the status rings line up, ${size.name} (${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme });

      test(`91-P: every ring's top on one line, one-line and two-line names under their rings (${size.width}, ${scheme})`, async ({ page }) => {
        await openHead(page, '1');
        const names = page.locator('.player-head .status-ring__name');
        await expect(names).toHaveText(['Lantern-blessed', 'Chilled', 'Heron sight', 'Weary']);
        // The fixture holds both kinds: a name that wraps to two lines and one that keeps to one.
        const lines = await names.evaluateAll((els) => els.map((el) => Math.round(el.getBoundingClientRect().height / parseFloat(getComputedStyle(el).lineHeight))));
        expect(lines.some((n) => n >= 2)).toBe(true);
        expect(lines.some((n) => n === 1)).toBe(true);
        const tops = await ringTops(page);
        expect(tops).toHaveLength(4);
        for (const top of tops) expect(Math.abs(top - tops[0]!)).toBeLessThanOrEqual(1);
        // Each name hangs under its own ring.
        const pairs = await page.locator('.player-head .status-ring').evaluateAll((els) =>
          els.map((el) => {
            const mark = el.querySelector('.status-ring__mark')!.getBoundingClientRect();
            const name = el.querySelector('.status-ring__name')!.getBoundingClientRect();
            return { markBottom: mark.bottom, nameTop: name.top };
          }),
        );
        for (const p of pairs) expect(p.nameTop).toBeGreaterThanOrEqual(p.markBottom - 0.5);
        const frame = size.name === 'phone' ? '91-PP' : size.width === 1024 ? '91-P1024' : '91-P';
        await page.locator('.player-head').screenshot({ path: shot(`lsc7-${frame}-status-rings-${size.width}-${scheme}`) });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page, '.player-head')).toEqual([]);
      });

      test(`the crowded head: the rings and "+N" start on one line (${size.width}, ${scheme})`, async ({ page }) => {
        await openHead(page, 'messy');
        await expect(page.locator('.player-head .status-ring-more')).toBeVisible();
        const tops = await ringTops(page);
        expect(tops.length).toBeGreaterThanOrEqual(3);
        for (const top of tops) expect(Math.abs(top - tops[0]!)).toBeLessThanOrEqual(1);
        await page.locator('.player-head').screenshot({ path: shot(`lsc7-status-rings-crowded-${size.width}-${scheme}`) });
        expect(await layoutProblems(page)).toEqual([]);
      });
    });
  }
}
