// pp-16's end (#630; spec docs/specs/player-pack-loop.md, seam 3): a status that ends on its own, on the Player screen,
// against page 64's frames 64-C3 (tablet) and 64-C6 (375) (docs/design/mockups/december/64-player-pack-loop-sitting-a.html,
// approved 2026-12-05), on the P1 test character's `timed` head (`layout.html?as=player&p1=timed`,
// src/testing/layoutTimedStatuses.ts), the GM's clock moving on a turn while the page is open (`window.__timedEnds`).
// Purposes, each a test below, at 1180 × 820 and 375, light and dark:
//   1. 64-C3 / C6: Reed-pollen sneeze runs out: its ring goes at once and the other two stay; one toast, "Reed-pollen
//      sneeze ended for Brannoch Fenward.", with no Undo and no button, inside the screen's width.
//   2. The several-ended toast (no frame; approved from this picture at sitting C, ⚑ B-6, pp-27): two end in one move,
//      one toast, "2 statuses ended: Reed-pollen sneeze and Mire-sleep.", one ring left.
// Each with the shared checks (no sideways scroll, 44 px targets, nothing under 14 px, axe). Named pictures go to
// test-results/layout-screens/ for sitting C.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems, waitForSettled } from './checks.ts';

const SIZES = [
  { name: 'tablet', width: 1180, height: 820 },
  { name: 'phone', width: 375, height: 812 },
] as const;
const SCHEMES = ['light', 'dark'] as const;

async function openTimed(page: Page) {
  await page.goto('/layout.html?as=player&p1=timed');
  await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
  await expect(page.locator('.player-head .status-ring')).toHaveCount(3);
  await page.evaluate(() => document.fonts.ready);
}

/** The GM's clock moves on a turn while the page is open: `one` ends Reed-pollen sneeze; `several` Mire-sleep too. */
async function clockMoves(page: Page, which: 'one' | 'several') {
  const moved = await page.evaluate((w) => (window as unknown as { __timedEnds: (w: string) => Promise<string> }).__timedEnds(w), which);
  expect(moved).toBe('ok');
}

const shot = (name: string) => `test-results/layout-screens/${name}.png`;

for (const size of SIZES) {
  for (const scheme of SCHEMES) {
    test.describe(`a status ends on its own, ${size.name} (${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme });

      test(`64-C${size.name === 'phone' ? '6' : '3'}: the ring goes at once; one toast with no Undo (${size.name}, ${scheme})`, async ({ page }) => {
        await openTimed(page);
        await clockMoves(page, 'one');
        const toast = page.locator('.toast');
        await expect(toast).toHaveCount(1);
        await expect(toast).toContainText('Reed-pollen sneeze ended for Brannoch Fenward.');
        await expect(toast.getByRole('button')).toHaveCount(0);
        const rings = page.locator('.player-head .status-ring');
        await expect(rings).toHaveCount(2);
        await expect(rings.nth(0)).toHaveAccessibleName(/Mire-sleep/);
        await expect(rings.nth(1)).toHaveAccessibleName(/Lamp-dazzle/);
        const box = (await toast.boundingBox())!;
        expect(box.x).toBeGreaterThanOrEqual(0);
        expect(box.x + box.width).toBeLessThanOrEqual(size.width);
        await waitForSettled(page, '64-C3 picture');
        await page.screenshot({ path: shot(`64-C${size.name === 'phone' ? '6' : '3'}-timed-ended-${size.width}-${scheme}`) });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page, '.toast')).toEqual([]);
      });

      test(`several in one move: one toast counting and naming them (${size.name}, ${scheme})`, async ({ page }) => {
        await openTimed(page);
        await clockMoves(page, 'several');
        const toast = page.locator('.toast');
        await expect(toast).toContainText('2 statuses ended: Reed-pollen sneeze and Mire-sleep.');
        await expect(toast).toHaveCount(1);
        await expect(page.locator('.player-head .status-ring')).toHaveCount(1);
        const box = (await toast.boundingBox())!;
        expect(box.x + box.width).toBeLessThanOrEqual(size.width);
        await waitForSettled(page, 'several-ended picture');
        await page.screenshot({ path: shot(`pp16-several-ended-${size.width}-${scheme}`) });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page, '.toast')).toEqual([]);
      });
    });
  }
}
