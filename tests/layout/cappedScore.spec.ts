// A capped score (cl-7, cl-11, cl-15, cl-16; page 63, frames 63-C1 to C5, approved with fixes 2026-12-05), in a real
// browser (?as=new&gear=1&capped=1: the stone kin change Muscle +2, Grit +1 and Charm −2, the setting's scores run 2
// to 16). Purposes, in plain words:
//   1. 63-C1: on the Kindred step with stone kin picked, the scores strip says "MUS 15 → 16 stone kin +2, capped" and
//      "CHARM 3 → 2 stone kin −2, capped", each a bordered button at least 44 px high; the other entries stay words;
//      the strip's wrapped lines stand at least 8 px apart; nothing runs past the screen, and it passes the
//      accessibility check. At 1180 × 820 and 375, light and dark.
//   2. 63-C2: a tap on the capped Muscle opens the score's pop-up with "Capped at 16." and the line after it.
//   3. Messy data (&capped=long): a long kindred name wraps inside the capped entries at 375, still 8 px apart.
// Each frame's picture is saved into layout-screens for sitting C. Every name is invented.
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

const h1 = (page: Page) => page.getByRole('heading', { level: 1 }).first();
const next = (page: Page) => page.getByRole('button', { name: 'Next', exact: true }).click();

/** Guided creation in The Fen Muster: Muscle 15, Grit 12, Charm 3 typed, stone kin picked, then Back to Kindred. */
async function toKindredPicked(page: Page, kindred: string) {
  await page.getByRole('button', { name: /The Fen Muster/ }).click();
  await page.getByRole('button', { name: 'Create your character' }).click();
  await page.getByRole('button', { name: /^Guided/ }).click();
  await expect(h1(page)).toHaveText(/^Scores/);
  for (const [name, value] of [['Muscle', '15'], ['Grit', '12'], ['Charm', '3']] as const) await page.getByLabel(name, { exact: true }).fill(value);
  await next(page);
  await expect(h1(page)).toHaveText('Kindred');
  await page.getByRole('checkbox', { name: `Pick ${kindred}` }).click();
  await expect(h1(page)).toHaveText('Class');
  await page.getByRole('button', { name: 'Back to the step before' }).click();
  await expect(h1(page)).toHaveText('Kindred');
  // The pick's Undo toast gone first, so the pictures show the step alone.
  await expect(page.locator('.toast')).toHaveCount(0, { timeout: 15_000 });
}

/** Every pair of strip entries on different lines stands at least 8 px apart in height (cl-16). */
async function linesApart(strip: Locator): Promise<number> {
  return strip.evaluate((ul) => {
    const boxes = [...ul.children].map((li) => li.getBoundingClientRect());
    let least = Infinity;
    for (const a of boxes) for (const b of boxes) if (b.top >= a.bottom - 0.5) least = Math.min(least, b.top - a.bottom);
    return least;
  });
}

async function checked(page: Page, shot: string) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), 'nothing past the screen').toBe(true);
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page)).toEqual([]);
  await page.screenshot({ path: `test-results/layout-screens/${shot}.png` });
}

const SIZES = [
  { name: 'tablet', width: 1180, height: 820 },
  { name: '375', width: 375, height: 812 },
] as const;

for (const size of SIZES)
  for (const scheme of ['light', 'dark'] as const) {
    test(`63-C1, C2: the capped entries on the scores strip, and the score's pop-up (${size.name}, ${scheme})`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme });
      await page.setViewportSize({ width: size.width, height: size.height });
      await page.goto('/layout.html?as=new&gear=1&capped=1');
      await toKindredPicked(page, 'Stone kin');

      // 63-C1: both ends capped, each a bordered button of 44 px; the others stay words.
      const strip = page.getByRole('list', { name: 'Your scores' });
      const high = strip.getByRole('button', { name: 'Muscle 16, capped: read why' });
      const low = strip.getByRole('button', { name: 'Charm 2, capped: read why' });
      await expect(high).toHaveText('MUS 15 → 16 stone kin +2, capped');
      await expect(low).toHaveText('CHARM 3 → 2 stone kin −2, capped');
      await expect(strip.getByRole('button')).toHaveCount(2);
      for (const tap of [high, low]) {
        const box = (await tap.boundingBox())!;
        expect(box.height, 'a capped entry is 44 px high').toBeGreaterThanOrEqual(44);
        expect(await tap.evaluate((el) => parseFloat(getComputedStyle(el).borderTopWidth)), 'drawn as a control').toBeGreaterThan(0);
      }
      const apart = await linesApart(strip);
      if (apart !== Infinity) expect(apart, 'the wrapped lines 8 px apart').toBeGreaterThanOrEqual(8);
      await checked(page, `63-C1-strip-capped-${size.name}-${scheme}`);

      // 63-C2: the tap opens the score's pop-up, its capped line last.
      await high.click();
      const pop = page.getByRole('dialog', { name: 'Muscle' });
      await expect(pop.locator('.ability-explained__capped')).toHaveText('Capped at 16. Your kindred’s +2 would take your 15 past 16, your setting’s highest score.');
      await checked(page, `63-C2-score-capped-popup-${size.name}-${scheme}`);
    });
  }

for (const scheme of ['light', 'dark'] as const) {
  test(`Messy: a long kindred name wraps inside the capped entries at 375, lines 8 px apart (${scheme})`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme });
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto('/layout.html?as=new&gear=1&capped=long');
    await toKindredPicked(page, 'Stone kin of the Lower Causeway Deeps');
    const strip = page.getByRole('list', { name: 'Your scores' });
    await expect(strip.getByRole('button', { name: 'Muscle 16, capped: read why' })).toHaveText('MUS 15 → 16 stone kin of the lower causeway deeps +2, capped');
    expect(await linesApart(strip)).toBeGreaterThanOrEqual(8);
    await checked(page, `63-C3-strip-capped-long-375-${scheme}`);
  });
}
