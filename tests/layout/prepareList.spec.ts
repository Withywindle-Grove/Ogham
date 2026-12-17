// FX2-12 (#753): Prepare lists every spell as its own row, as page 72 draws it
// (docs/design/mockups/december/72-fixes-loop-2-sitting-a.html, frames 72-C1, 72-C2 and 72-P6, approved 2026-12-07),
// at 1180 × 820, the PC and 375, light and dark. Purposes, each a plain sentence:
//   1. 72-C1, P6: a whole list of 999 spells shows 999 rows, each with its stepper, and no folded "N more at level 1"
//      row; the chosen spell comes first, its name bold, and an unchosen one's is not.
//   2. 72-C1: a 70-letter chosen spell's name, bold, wraps beside its stepper, which stays on the screen with its − and
//      + each 44 px, 8 px apart at least.
//   3. 72-C2 (as built): − on a spell at 0 opens its pop-up, which says why, and the pop-up fits.
//   4. Everywhere: nothing runs past the screen, no target under 44 px, no serious accessibility problem.
// The world is layout.html's ?magic=1&prepareList=999 or =long (Wren chooses from the whole list). Named pictures go
// to test-results/layout-screens for sitting C.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { openTab } from './playerTabs.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';
import { wrapProblems } from './wrapChecks.ts';

const SIZES = [
  { name: 'tablet', width: 1180, height: 820 },
  { name: 'pc', width: 1440, height: 900 },
  { name: 'phone', width: 375, height: 812 },
] as const;
const SCHEMES = ['light', 'dark'] as const;

async function openPrepare(page: Page, list: '999' | 'long', size: (typeof SIZES)[number], scheme: 'light' | 'dark') {
  if (scheme === 'dark') await page.addInitScript(() => localStorage.setItem('grimoire.theme', 'dark'));
  await page.setViewportSize({ width: size.width, height: size.height });
  await page.goto(`/layout.html?as=player&magic=1&prepareList=${list}`);
  await page.getByRole('button', { name: /The Drowned Marches/ }).click();
  await openTab(page, 'Magic');
  await page.getByRole('button', { name: /^(Memorise|Pray)$/ }).click();
  const prepare = page.getByRole('dialog', { name: 'Prepare' });
  await expect(prepare.getByText(/^For Wren of the Lantern Wardens’ next rest\./)).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  return prepare;
}

const LONG = 'The reed crown of the drowned abbot that sings beneath the black water';

for (const size of SIZES) {
  const shot = size.name === 'phone' ? '72-P6' : '72-C1';
  for (const scheme of SCHEMES) {
    test(`1. 999 spells, each its own row, the chosen first and bold, no fold (${shot}, ${size.name}, ${scheme})`, async ({ page }) => {
      test.setTimeout(120_000);
      const prepare = await openPrepare(page, '999', size, scheme);
      const level = prepare.locator('section.spell-level').filter({ has: page.getByRole('group', { name: 'Glimmer' }) });
      const rows = level.locator('.list-row--control');
      await expect(rows).toHaveCount(999);
      await expect(level.locator('details')).toHaveCount(0);
      await expect(prepare.getByText(/more at level/)).toHaveCount(0);
      await expect(rows.first()).toContainText('Glimmer');
      await expect(rows.first().locator('.prepare__chosen')).toHaveText('Glimmer');
      await expect(rows.last()).toContainText('Fen chant 999');
      await expect(rows.last().locator('.prepare__chosen')).toHaveCount(0);
      expect(await rows.first().locator('.prepare__chosen').evaluate((el) => Number(getComputedStyle(el).fontWeight))).toBeGreaterThanOrEqual(700);
      expect(await rows.nth(1).locator('.list-row__title').evaluate((el) => Number(getComputedStyle(el).fontWeight))).toBeLessThan(700);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(size.width);
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page, '.dialog--full')).toEqual([]);
      await page.screenshot({ path: `test-results/layout-screens/${shot}-prepare-999-${size.name}-${scheme}.png` });
      await rows.last().scrollIntoViewIfNeeded();
      expect(await layoutProblems(page)).toEqual([]);
      await page.screenshot({ path: `test-results/layout-screens/${shot}-prepare-999-end-${size.name}-${scheme}.png` });
    });

    test(`2. a long chosen name, bold, wraps beside its stepper, 44 px steps 8 px apart (${shot}, ${size.name}, ${scheme})`, async ({ page }) => {
      const prepare = await openPrepare(page, 'long', size, scheme);
      const row = prepare.locator('.list-row--control').filter({ hasText: LONG });
      await expect(row.locator('.prepare__chosen')).toHaveText(LONG);
      await row.scrollIntoViewIfNeeded();
      const found = await row.evaluate((el) => {
        const body = el.querySelector('.list-row__body')!;
        const words = document.createRange();
        words.selectNodeContents(body.querySelector('.list-row__title')!);
        const lines = new Set([...words.getClientRects()].filter((r) => r.width > 0).map((r) => Math.round(r.top))).size;
        const stepper = el.querySelector('.stepper')!.getBoundingClientRect();
        const text = body.getBoundingClientRect();
        const [less, more] = [...el.querySelectorAll('.stepper__step')].map((b) => b.getBoundingClientRect());
        return {
          lines,
          besideName: stepper.left >= text.right - 1 && stepper.top < text.bottom && stepper.bottom > text.top,
          onScreen: stepper.right <= window.innerWidth && el.getBoundingClientRect().right <= window.innerWidth,
          steps: [less!, more!].map((b) => ({ width: Math.round(b.width), height: Math.round(b.height) })),
          gap: Math.round(more!.left - less!.right),
        };
      });
      if (size.name === 'phone') expect(found.lines, 'the long name wraps on a phone').toBeGreaterThan(1);
      expect(found.besideName, 'the stepper sits beside the name, on its row').toBe(true);
      expect(found.onScreen, 'the stepper stays on the screen').toBe(true);
      for (const step of found.steps) {
        expect(step.width).toBeGreaterThanOrEqual(44);
        expect(step.height).toBeGreaterThanOrEqual(44);
      }
      expect(found.gap).toBeGreaterThanOrEqual(8);
      expect(await layoutProblems(page)).toEqual([]);
      // The wrap check reads the whole page: wider, it also reports the menu rail behind the sheet (its section names,
      // not this ticket's part), so it runs on the phone, as prepare.spec.ts runs it.
      if (size.name === 'phone') expect(await wrapProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page, '.dialog--full')).toEqual([]);
      await page.screenshot({ path: `test-results/layout-screens/${shot}-prepare-long-${size.name}-${scheme}.png` });
    });

    test(`3. − at 0 opens its pop-up, which says why and fits (72-C2, ${size.name}, ${scheme})`, async ({ page }) => {
      const prepare = await openPrepare(page, 'long', size, scheme);
      await prepare.getByRole('button', { name: 'Less Mire grip' }).click();
      const why = page.getByRole('dialog', { name: "Mire grip isn't chosen" });
      await expect(why.getByText(/hasn't chosen Mire grip for the next rest, so there's none to take out\.$/)).toBeVisible();
      expect(await layoutProblems(page)).toEqual([]);
      if (size.name === 'phone') expect(await wrapProblems(page)).toEqual([]);
      await page.screenshot({ path: `test-results/layout-screens/72-C2-minus-at-zero-${size.name}-${scheme}.png` });
    });
  }
}
