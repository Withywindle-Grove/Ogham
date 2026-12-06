// A trait's Counts line (pp-14, ticket #627; frames 64-A3 and 64-A6 of december/64, approved 2026-12-05), in a real
// browser on the shared P1-like character (layout.html?as=player&p1=traitcounts; src/testing/layoutSaveBonuses.ts): a
// level 3 Lantern Warden who picked the 48-letter gift first, which counts every figure the line says.
// Purposes, in plain words:
//   1. 64-A3 (1,180 × 820) and 64-A6 (375): the picked gift's entry, opened from Details, shows its Counts line after
//      what it does (the gift's words are its Rules line, so right after it), one sentence a figure, the bonus hit
//      points for level 3 last, light and dark.
//   2. The 48-letter name and the five-sentence line stay inside the entry: nothing runs past the screen, no target
//      under 44 px, nothing too small (layoutProblems), and no serious accessibility problem.
// Named pictures go to test-results/layout-screens for sitting C.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';
import { P1_LONG_TRAIT, P1_LONG_TRAIT_COUNTS } from '../../src/testing/layoutSaveBonuses.ts';

const SIZES = [
  { name: 'tablet', frame: '64-A3', width: 1180, height: 820 },
  { name: 'phone', frame: '64-A6', width: 375, height: 812 },
] as const;

async function openGift(page: Page, width: number, height: number, scheme: 'light' | 'dark') {
  await page.emulateMedia({ colorScheme: scheme });
  await page.setViewportSize({ width, height });
  await page.goto('/layout.html?as=player&p1=traitcounts');
  await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
  await expect(page.locator('.player-level')).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  const details = page.getByRole('region', { name: 'Details' });
  const fold = details.getByRole('button', { name: 'Details' });
  await fold.scrollIntoViewIfNeeded();
  await fold.click();
  await expect(fold).toHaveAttribute('aria-expanded', 'true');
  const tap = details.getByRole('button', { name: new RegExp(`^${P1_LONG_TRAIT}.*: open its entry$`) });
  await tap.scrollIntoViewIfNeeded();
  await tap.click();
  const entry = page.getByRole('dialog', { name: P1_LONG_TRAIT });
  await expect(entry).toBeVisible();
  return entry;
}

for (const size of SIZES) {
  for (const scheme of ['light', 'dark'] as const) {
    test(`${size.frame}: a picked trait's entry shows its Counts line after what it does (${size.name}, ${scheme})`, async ({ page }) => {
      const entry = await openGift(page, size.width, size.height, scheme);
      const counts = entry.getByText(P1_LONG_TRAIT_COUNTS);
      await expect(counts).toBeVisible();
      // After what it does: the gift's words are its Rules line, and the Counts line comes right after it.
      const labels = await entry.locator('.book-label').allTextContents();
      expect(labels.slice(0, 3)).toEqual(['From', 'Rules', 'Counts']);
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page)).toEqual([]);
      await entry.screenshot({ path: `test-results/layout-screens/${size.frame}-trait-counts-${size.name}-${scheme}.png` });
    });
  }
}
