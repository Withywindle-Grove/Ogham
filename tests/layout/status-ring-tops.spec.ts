// lsc-7 (spec light-speed-charge, "The status rings"; frames 91-P, 91-Pd, 91-P1024, 91-P1024d, 91-PP, 91-PPd, approved
// 2026-12-17): the status row's rings line up at the top, the names hanging under them. On the shared P1-like
// character (`layout.html?as=player&p1=1`, src/testing/layoutP1Character.ts), whose "Lantern-blessed" and "Heron
// sight" take two lines and "Chilled" and "Weary" one. Purposes, each a test below:
//   1. At 1180 and 1024 (the head's named rings) and 375 (the tiles on their own row), light and dark: every ring's
//      mark starts on one line, within 1 px, whatever its name's length; each name sits under its ring; no sideways
//      scroll. A picture of the row is saved beside 91-P (1180, 1024) and 91-PP (375).
//   2. Every status open in its sheet's list ("+N", `p1=messy`): the tiles there start level too.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { layoutProblems } from './checks.ts';

const SIZES = [
  { width: 1180, height: 820, frame: '91-P' },
  { width: 1024, height: 768, frame: '91-P1024' },
  { width: 375, height: 812, frame: '91-PP' },
] as const;
const SCHEMES = ['light', 'dark'] as const;

async function openPlayer(page: Page, p1: '1' | 'messy') {
  await page.goto(`/layout.html?as=player&p1=${p1}`);
  await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
  await expect(page.locator('.player-head .status-ring').first()).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

/** Each ring's mark and name, as boxes, in the row under `scope`. */
async function ringsIn(page: Page, scope: string) {
  return page.locator(`${scope} .status-ring`).evaluateAll((els) =>
    els.map((el) => ({
      mark: el.querySelector('.status-ring__mark')!.getBoundingClientRect().toJSON() as DOMRect,
      name: el.querySelector('.status-ring__name')?.getBoundingClientRect().toJSON() as DOMRect | undefined,
      lines: (() => {
        const name = el.querySelector('.status-ring__name');
        if (!name) return 0;
        return Math.round(name.getBoundingClientRect().height / parseFloat(getComputedStyle(name).lineHeight));
      })(),
    })),
  );
}

for (const scheme of SCHEMES) {
  test.describe(`the status rings' tops (${scheme})`, () => {
    test.use({ colorScheme: scheme });

    for (const size of SIZES) {
      test(`${size.width}: every ring starts on one line, its name under it, one- and two-line names alike (${scheme})`, async ({ page }) => {
        await page.setViewportSize({ width: size.width, height: size.height });
        await openPlayer(page, '1');
        const rings = await ringsIn(page, '.player-head');
        expect(rings.length).toBeGreaterThanOrEqual(4);
        // The case lsc-7 is about: a two-line name and a one-line name in the same row.
        expect(rings.some((r) => r.lines >= 2)).toBe(true);
        expect(rings.some((r) => r.lines === 1)).toBe(true);
        const top = Math.min(...rings.map((r) => r.mark.top));
        for (const r of rings) {
          expect(Math.abs(r.mark.top - top)).toBeLessThanOrEqual(1);
          expect(r.name!.top).toBeGreaterThanOrEqual(r.mark.bottom - 0.5);
        }
        expect(await layoutProblems(page)).toEqual([]);
        const row = page.locator('.player-head .status-ring-row').first();
        await row.screenshot({ path: `test-results/layout-screens/1321-ring-tops-${size.width}-${scheme}.png` });
      });
    }

    test(`every status in the "+N" list starts level (${scheme})`, async ({ page }) => {
      await page.setViewportSize({ width: 1180, height: 820 });
      await openPlayer(page, 'messy');
      await page.locator('.player-head .status-ring-more').click();
      const dialog = page.getByRole('dialog', { name: 'Statuses' });
      await expect(dialog).toBeVisible();
      const rings = await ringsIn(page, '[role="dialog"]');
      expect(rings.length).toBeGreaterThan(4);
      // Rings on the same wrapped line start level: group by line (marks within half a ring of each other).
      const lines = new Map<number, number[]>();
      for (const r of rings) {
        const key = [...lines.keys()].find((k) => Math.abs(k - r.mark.top) < 26) ?? r.mark.top;
        lines.set(key, [...(lines.get(key) ?? []), r.mark.top]);
      }
      for (const tops of lines.values()) expect(Math.max(...tops) - Math.min(...tops)).toBeLessThanOrEqual(1);
      expect(await layoutProblems(page)).toEqual([]);
    });
  });
}
