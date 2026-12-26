// The spark only after the GM tells it (MG-4, #1034; spec pack-tab-make-give-reveal, The readers: the spark; page 85,
// frames 85-F1 and 85-F1b, approved 2026-12-10, pt-25), on Wren's Pack with ?mg4=hidden or ?mg4=told (the Plain silver
// ring that is truly the Ring of the still pool, worn; a magic vial never hidden, with a 45-letter name and 999 of it).
// In a real browser at 1180 × 820 and 375 px, light and dark. Purposes, in plain words:
//   1. 85-F1: the untold ring's row and sheet show no spark to its player, and the sheet no type ("Magic rings"); the
//      vial, never hidden, shows its spark.
//   2. 85-F1b: with "magic" and the true name told, the ring's row and sheet show the spark before the name.
//   3. The spark sits on the name's line and inside the screen; the 45-letter name and 999 wrap with nothing cut; rows
//      stay at least 44 px; no sideways scrolling, no serious accessibility problem.
//   4. The GM's own Pack shows the spark on the untold ring, and on a plain-category thing told magic (fb10=1).
//   5. With &apart=1, a hidden thing kept apart sits under "Other things" on its player's Pack, with no Type.
// The untold ring carries its face's category ("ring"), as the database stores it (second delta review, finding 3).
// Each run saves a picture of each frame into layout-screens, for the side-by-side with the mockup.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';
import { openTab } from './playerTabs.ts';

const SIZES = [
  { name: 'tablet', width: 1180, height: 820 },
  { name: 'phone', width: 375, height: 812 },
] as const;
const SCHEMES = ['light', 'dark'] as const;
const VIAL = 'Lantern Warden’s green glass vial of calm air';

async function openPack(page: Page, scene: 'hidden' | 'told', width: number, height: number, scheme: 'light' | 'dark') {
  await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' });
  await page.setViewportSize({ width, height });
  await page.goto(`/layout.html?as=player&new=pack&mg4=${scene}`);
  await page.getByRole('button', { name: /The Drowned Marches/ }).click();
  await openTab(page, 'Pack');
}

/** The spark inside an element: drawn, and inside the screen's width. */
async function sparkIn(width: number, within: ReturnType<Page['locator']>) {
  const spark = within.locator('.spark');
  if ((await spark.count()) === 0) return false;
  const box = (await spark.first().boundingBox())!;
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(width);
  expect(box.width).toBeGreaterThan(0);
  return true;
}

for (const size of SIZES) {
  for (const scheme of SCHEMES) {
    test(`85-F1: the untold ring is plain to its player; the vial never hidden has its spark (${size.name}, ${scheme})`, async ({ page }) => {
      await openPack(page, 'hidden', size.width, size.height, scheme);
      const ring = page.getByRole('button', { name: /^Plain silver ring/ });
      await expect(ring).toBeVisible();
      expect(await sparkIn(size.width, ring)).toBe(false);
      await expect(ring).not.toContainText('Magic');
      const vial = page.getByRole('button', { name: new RegExp(`^${VIAL}`) });
      expect(await sparkIn(size.width, vial)).toBe(true);
      expect((await vial.boundingBox())!.height).toBeGreaterThanOrEqual(44);
      // The long name wraps, nothing cut.
      const cut = await vial.locator('.thing-row__name').evaluate((el) => el.scrollWidth - el.clientWidth);
      expect(cut).toBeLessThanOrEqual(1);
      await page.screenshot({ path: `test-results/layout-screens/mg4-85-F1-rows-${size.width}-${scheme}.png`, fullPage: true });
      expect(await layoutProblems(page)).toEqual([]);

      await ring.click();
      const sheet = page.getByRole('dialog', { name: 'Plain silver ring' });
      await expect(sheet).toBeVisible();
      expect(await sparkIn(size.width, sheet.getByRole('heading').first())).toBe(false);
      // Nor its type: no "Magic rings" and no Type line on the untold ring's sheet (review of PR 1060, finding 1).
      await expect(sheet).not.toContainText('Magic rings');
      await expect(sheet).not.toContainText(/\bType\b/);
      await page.screenshot({ path: `test-results/layout-screens/mg4-85-F1-${size.width}-${scheme}.png` });
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page)).toEqual([]);
    });

    test(`85-F1b: told, the ring's row and sheet show the spark before its true name (${size.name}, ${scheme})`, async ({ page }) => {
      await openPack(page, 'told', size.width, size.height, scheme);
      const ring = page.getByRole('button', { name: /^Ring of the still pool/ });
      expect(await sparkIn(size.width, ring)).toBe(true);
      expect((await ring.boundingBox())!.height).toBeGreaterThanOrEqual(44);
      // The spark stands before the name, on the name's line.
      const spark = (await ring.locator('.spark').boundingBox())!;
      const name = (await ring.locator('.thing-row__name').boundingBox())!;
      expect(spark.y).toBeGreaterThanOrEqual(name.y - 1);
      expect(spark.y + spark.height).toBeLessThanOrEqual(name.y + name.height + 1);
      await page.screenshot({ path: `test-results/layout-screens/mg4-85-F1b-rows-${size.width}-${scheme}.png`, fullPage: true });
      expect(await layoutProblems(page)).toEqual([]);

      await ring.click();
      const sheet = page.getByRole('dialog', { name: 'Ring of the still pool' });
      await expect(sheet).toBeVisible();
      expect(await sparkIn(size.width, sheet.getByRole('heading').first())).toBe(true);
      await page.screenshot({ path: `test-results/layout-screens/mg4-85-F1b-${size.width}-${scheme}.png` });
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page)).toEqual([]);
    });
  }
}

// Purpose (second delta review of PR 1060, finding 5; Francis's ruling (b), 20 Dec): a hidden thing kept apart, carrying
// its face's category as the database sends it, sits in the last group headed "Other things" on its player's Pack, with
// no Type on its sheet; nothing scrolls sideways or is cut, at a tablet held sideways and at 375 px, light and dark.
for (const size of SIZES) {
  for (const scheme of SCHEMES) {
    test(`a hidden thing kept apart sits under "Other things" with no Type (${size.name}, ${scheme})`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' });
      await page.setViewportSize({ width: size.width, height: size.height });
      await page.goto('/layout.html?as=player&new=pack&mg4=hidden&apart=1');
      await page.getByRole('button', { name: /The Drowned Marches/ }).click();
      await openTab(page, 'Pack');
      const group = page.getByRole('region', { name: 'Other things' });
      await expect(group).toBeVisible();
      const barge = group.getByRole('button', { name: /^Reed barge/ });
      await expect(barge).toBeVisible();
      await expect(page.getByRole('region', { name: 'Misc' })).toHaveCount(0);
      expect((await barge.boundingBox())!.height).toBeGreaterThanOrEqual(44);
      await page.evaluate(() => document.fonts.ready);
      await group.scrollIntoViewIfNeeded();
      await page.screenshot({ path: `test-results/layout-screens/mg4-other-things-${size.width}-${scheme}.png`, fullPage: true });
      expect(await layoutProblems(page)).toEqual([]);

      await barge.click();
      const sheet = page.getByRole('dialog', { name: 'Reed barge' });
      await expect(sheet).toBeVisible();
      await expect(sheet).not.toContainText(/\bType\b/);
      await expect(sheet).not.toContainText(/\bMisc\b/);
      await page.screenshot({ path: `test-results/layout-screens/mg4-other-things-sheet-${size.width}-${scheme}.png` });
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page)).toEqual([]);
    });
  }
}

// Purpose (second delta review of PR 1060, finding 5; Francis's ruling of 20 Dec, 00:00 UTC, narrowing FB-10): on the
// GM's own Pack, a thing in a plain category whose magic the GM told (the Notched cutlass) shows the spark, on its row
// and its sheet; the horn whose magic is untold, in a plain category, shows none.
test('the GM’s own Pack shows the spark on a plain-category thing told magic (tablet, light)', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light', reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 1180, height: 820 });
  await page.goto('/layout.html?as=gm&new=pack&pir=1&fb10=1');
  await page.getByRole('button', { name: /The Drowned Marches/ }).click();
  await openTab(page, 'Players');
  await page.getByRole('button', { name: 'Inventory' }).click();
  await page.getByRole('group', { name: 'Whose pack' }).getByRole('button', { name: /^Wren/ }).click();
  const cutlass = page.getByRole('button', { name: /^Notched cutlass/ });
  await expect(cutlass).toBeVisible();
  expect(await sparkIn(1180, cutlass)).toBe(true);
  expect(await sparkIn(1180, page.getByRole('button', { name: /^Dented horn/ }))).toBe(false);
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: 'test-results/layout-screens/mg4-gm-spark-told-plain-1180-light.png', fullPage: true });
  expect(await layoutProblems(page)).toEqual([]);
  await cutlass.click();
  const sheet = page.getByRole('dialog', { name: 'Notched cutlass' });
  await expect(sheet).toBeVisible();
  expect(await sparkIn(1180, sheet.getByRole('heading').first())).toBe(true);
  await page.screenshot({ path: 'test-results/layout-screens/mg4-gm-spark-told-plain-sheet-1180-light.png' });
  expect(await accessibilityProblems(page)).toEqual([]);
});

test('the GM’s own Pack shows the spark on the untold ring (tablet, light)', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light', reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 1180, height: 820 });
  await page.goto('/layout.html?as=gm&new=pack&mg4=hidden');
  await page.getByRole('button', { name: /The Drowned Marches/ }).click();
  await openTab(page, 'Players');
  await page.getByRole('button', { name: 'Inventory' }).click();
  await page.getByRole('group', { name: 'Whose pack' }).getByRole('button', { name: /^Wren/ }).click();
  const ring = page.getByRole('button', { name: /^Ring of the still pool/ });
  expect(await sparkIn(1180, ring)).toBe(true);
  await page.screenshot({ path: 'test-results/layout-screens/mg4-gm-spark-1180-light.png', fullPage: true });
});
