// The spark only after the GM tells it (MG-4, #1034; spec pack-tab-make-give-reveal, The readers: the spark; page 85,
// frames 85-F1 and 85-F1b, approved 2026-12-10, pt-25), on Wren's Pack with ?mg4=hidden or ?mg4=told (the Plain silver
// ring that is truly the Ring of the still pool, worn; a magic vial never hidden, with a 45-letter name and 999 of it).
// In a real browser at 1180 × 820 and 375 px, light and dark. Purposes, in plain words:
//   1. 85-F1: the untold ring's row and sheet show no spark to its player, and the sheet no type ("Magic rings"); the
//      vial, never hidden, shows its spark.
//   2. 85-F1b: with "magic" and the true name told, the ring's row and sheet show the spark before the name.
//   3. The spark sits on the name's line and inside the screen; the 45-letter name and 999 wrap with nothing cut; rows
//      stay at least 44 px; no sideways scrolling, no serious accessibility problem.
//   4. The GM's own Pack shows the spark on the untold ring.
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
  await page.goto(`/layout.html?as=player&mg4=${scene}`);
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
      const cut = await vial.locator('.pack__name').evaluate((el) => el.scrollWidth - el.clientWidth);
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
      const name = (await ring.locator('.pack__name').boundingBox())!;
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

test('the GM’s own Pack shows the spark on the untold ring (tablet, light)', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light', reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 1180, height: 820 });
  await page.goto('/layout.html?as=gm&mg4=hidden');
  await page.getByRole('button', { name: /The Drowned Marches/ }).click();
  await openTab(page, 'Players');
  await page.getByRole('button', { name: 'Inventory' }).click();
  await page.getByRole('group', { name: 'Whose pack' }).getByRole('button', { name: /^Wren/ }).click();
  const ring = page.getByRole('button', { name: /^Ring of the still pool/ });
  expect(await sparkIn(1180, ring)).toBe(true);
  await page.screenshot({ path: 'test-results/layout-screens/mg4-gm-spark-1180-light.png', fullPage: true });
});
