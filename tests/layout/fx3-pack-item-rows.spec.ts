// The Pack's item rows (fixes loop 3, FX3-16, #867; pir-1, pir-2; page 76, frames 76-B1 and 76-B2 on a tablet held
// sideways and the PC, 76-P1 and 76-P2 on a phone, approved 2026-12-09), on Wren's Pack with `pir=1` and `pir=messy`
// (src/testing/layoutHarness.tsx). In a real browser at 1180 × 820, the PC (1440) and 375, light and dark. Test pictures
// under test-results/layout-screens/fx3-76-*.png, to be set beside the frames. Purposes, in plain words:
//   76-B1, 76-P1. Each row's weight sits at the right of the name's line, before the chevron, on one line: "100 coins",
//        "small" for small gear (Chalk); under the name one line, the state words then the description ("Worn. Patched
//        at the elbows."); the sack that fills shows what it weighs now and "Holds … of 600, …" first in its line.
//   76-B2, 76-P2. A long description stops at one line, cut with "…" on screen, its words whole in the page; 999 in a
//        count and in a weight; a long name wraps (phone) or is cut (tablet) beside the weight, which never wraps.
//   Each row is one target, 44 px tall at least; nothing scrolls sideways, no text under 14 px, axe finds no serious
//   problem.
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

const SIZES = [
  { name: 'tablet held sideways', frame: 'B', width: 1180, height: 820 },
  { name: 'PC', frame: 'B', width: 1440, height: 900 },
  { name: 'phone', frame: 'P', width: 375, height: 812 },
] as const;

const CLOAK = 'Lantern Warden’s oiled storm cloak of the far marsh';

async function openPack(page: Page, scheme: 'light' | 'dark', scene: '1' | 'messy') {
  await page.emulateMedia({ colorScheme: scheme });
  await page.goto(`/layout.html?as=player&stash=1&pir=${scene}`);
  await page.getByRole('button', { name: /The Drowned Marches/ }).click();
  await page.getByRole('navigation', { name: 'Main' }).getByRole('button', { name: 'Pack' }).click();
  await expect(page.locator('.pack-dress .pack__row-main').first()).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

const row = (page: Page, name: string) => page.locator('.pack-dress .pack__row-main').filter({ has: page.locator('.pack__name', { hasText: name }) }).first();

/** Where a row's parts stand: the name, the weight, the line and the chevron, and whether the line is cut. */
async function partsOf(target: Locator) {
  await expect(target).toBeVisible();
  return target.evaluate((el) => {
    const box = (sel: string) => {
      const found = el.querySelector(sel);
      return found ? found.getBoundingClientRect() : null;
    };
    const line = el.querySelector<HTMLElement>('.pack__sub--line');
    const style = line ? getComputedStyle(line) : null;
    return {
      row: el.getBoundingClientRect(),
      name: box('.pack__name'),
      weight: box('.pack__weight'),
      weightText: el.querySelector('.pack__weight')?.textContent ?? null,
      lineText: line?.textContent ?? null,
      lineBox: line ? line.getBoundingClientRect() : null,
      lineHeight: style ? parseFloat(style.lineHeight) : 0,
      cut: line ? line.scrollWidth > line.clientWidth : false,
      chevron: box('.pack__chevron'),
      targets: el.querySelectorAll('button, a').length,
    };
  });
}

for (const size of SIZES) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`the Pack's item rows (${size.name}, ${size.width} px, ${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, reducedMotion: 'reduce' });

      // Purpose: 76-B1 and 76-P1, the weight at the right of the name's line and the line of state words, then the description.
      test(`76-${size.frame}1: the weight at the right, the state words then the description`, async ({ page }) => {
        await openPack(page, scheme, '1');
        const coat = await partsOf(row(page, 'Quilted coat'));
        expect(coat.weightText).toBe('100 coins');
        expect(coat.lineText).toBe('Worn. Patched at the elbows.');
        // On the name's line, at its right, before the chevron, on one line.
        expect(coat.weight!.top).toBeLessThan(coat.name!.bottom);
        expect(coat.weight!.left).toBeGreaterThan(coat.name!.left);
        expect(coat.weight!.right).toBeLessThanOrEqual(coat.chevron!.left);
        expect(coat.weight!.height).toBeLessThan(coat.name!.height + 8);
        expect(coat.targets).toBe(0);
        expect(coat.row.height).toBeGreaterThanOrEqual(44);
        expect((await partsOf(row(page, 'Chalk'))).weightText).toBe('small');
        const sack = await partsOf(row(page, 'Sack'));
        expect(sack.lineText).toMatch(/^Holds \d+ of 600, [a-z ]+\. A plain hemp sack with a drawstring\.$/);
        expect(sack.weightText).toMatch(/^\d+ coins$/);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
        await page.screenshot({ path: `test-results/layout-screens/fx3-76-${size.frame}1-${size.width}-${scheme}.png`, fullPage: true });
      });

      // Purpose: 76-B2 and 76-P2, the messy rows: a long description cut at one line, 999 in a count and a weight, a long name.
      test(`76-${size.frame}2: a long description stops at one line; 999; a long name beside the weight`, async ({ page }) => {
        await openPack(page, scheme, 'messy');
        const cloak = await partsOf(row(page, CLOAK));
        expect(cloak.weightText).toBe('999 coins');
        // Whole in the page (a screen reader hears it all), cut on screen at one line.
        expect(cloak.lineText).toBe('Magic. A heavy cloak of oiled wool that sheds the marsh rain and keeps a lantern’s flame alive in any wind.');
        expect(cloak.cut).toBe(true);
        expect(cloak.lineBox!.height).toBeLessThan(cloak.lineHeight * 1.5);
        // The weight keeps one line beside a long name, and to the right of it.
        expect(cloak.weight!.height).toBeLessThan(cloak.lineHeight * 2);
        expect(cloak.weight!.left).toBeGreaterThanOrEqual(cloak.name!.right - 1);
        const arrows = await partsOf(row(page, 'Reed arrows'));
        expect(arrows.weightText).toBe('999 coins');
        await expect(row(page, 'Reed arrows').locator('.pack__qty')).toHaveText(' ×999');
        for (const name of ['Quilted coat', 'Chalk', 'Reed arrows', 'Sack', CLOAK]) expect((await partsOf(row(page, name))).row.height).toBeGreaterThanOrEqual(44);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
        await page.screenshot({ path: `test-results/layout-screens/fx3-76-${size.frame}2-${size.width}-${scheme}.png`, fullPage: true });
      });
    });
  }
}

// Purpose: the Party stash's rows take the same row (pir-1): the ewer's weight at the right and its description under it.
test('the Party stash: the weight at the right and the description under the name', async ({ page }) => {
  await page.setViewportSize({ width: 1180, height: 820 });
  await openPack(page, 'light', '1');
  await page.getByRole('button', { name: /^Party stash/ }).click();
  const ewer = await partsOf(page.locator('.pack__row-main').filter({ has: page.locator('.pack__name', { hasText: 'Silver ewer' }) }).first());
  expect(ewer.weightText).toBe('30 coins');
  expect(ewer.lineText).toBe('A tall ewer with a heron for its spout.');
  expect(await layoutProblems(page)).toEqual([]);
  await page.screenshot({ path: 'test-results/layout-screens/fx3-76-stash-1180-light.png', fullPage: true });
});
