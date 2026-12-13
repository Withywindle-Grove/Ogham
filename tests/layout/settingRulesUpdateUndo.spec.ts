// Undo after an Update from a campaign's Setting rules too (ticket #468; ruling 7 of sitting C of spec
// supplement-import, 2026-12-03), in a real browser on the layout page. The GM updates River Rules from the campaign's
// Setting rules with a newer file. What it checks, in plain words:
//   * the toast says "River Rules was updated." and offers Undo, a 44 px target inside the screen, with 8 px clear
//     around it; nothing scrolls sideways and axe finds no serious problem;
//   * Undo puts the older River Rules back: the page reads again and the new item is gone.
// At 375 wide, light and dark. Saves `test-results/layout-screens/setting-rules-undo-toast-*.png`.
import { expect, type Locator } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';
import { openTab } from './playerTabs.ts';

const newer = JSON.stringify({
  format: 'tabletop-pack',
  formatVersion: 4,
  meta: { name: 'River Rules', version: '0.3', kind: 'setting' },
  classes: [{ id: 'lantern-warden', name: 'Lantern Warden', hitDie: 'd8' }],
  races: [{ id: 'marsh-folk', name: 'Marsh folk' }],
  items: [{ id: 'rope-50ft', name: 'Rope, 50 ft' }, { id: 'eel-trap-of-the-reedmouth', name: 'Eel trap of the Reedmouth Marshes' }],
});

/**
 * The gaps, in px, between `target` and every other visible tap target on the page (the nearest first). The toast
 * floats over a long page: only the part of a target it leaves uncovered can be tapped, so every strip left around the
 * toast is measured (a target half under the toast, from the toast's edge), and a target it covers whole isn't counted.
 * A target drawn over the toast is measured whole. Where the page stops depends on how tall the preview was (#476: the
 * grouped preview leaves it at its bottom, "Import a file" half under the toast and 0.6 px wider than it at the right).
 */
async function gapsAround(target: Locator): Promise<number[]> {
  return target.evaluate((el) => {
    const box = el.getBoundingClientRect();
    const toast = el.closest('.toast')!.getBoundingClientRect();
    const gaps: number[] = [];
    for (const other of document.querySelectorAll('button, a[href], [role=button], input, select, textarea, label[for]')) {
      if (other === el || other.contains(el) || el.contains(other)) continue;
      const { left, right, top, bottom, width, height } = other.getBoundingClientRect();
      if (width <= 2 || height <= 2) continue;
      const whole = { left, right, top, bottom };
      // Where the toast and the target cross, and whether the toast is the one on top there.
      const over = { left: Math.max(left, toast.left), right: Math.min(right, toast.right), top: Math.max(top, toast.top), bottom: Math.min(bottom, toast.bottom) };
      const covered =
        !other.closest('.toast') &&
        over.left < over.right &&
        over.top < over.bottom &&
        document.elementFromPoint((over.left + over.right) / 2, (over.top + over.bottom) / 2)?.closest('.toast');
      const parts = covered
        ? [{ ...whole, bottom: over.top }, { ...whole, top: over.bottom }, { ...whole, right: over.left }, { ...whole, left: over.right }].filter((o) => o.left < o.right && o.top < o.bottom)
        : [whole];
      for (const o of parts) {
        const dx = Math.max(o.left - box.right, box.left - o.right, 0);
        const dy = Math.max(o.top - box.bottom, box.top - o.bottom, 0);
        gaps.push(Math.max(dx, dy));
      }
    }
    return gaps.sort((a, b) => a - b);
  });
}

// Node's own bytes, as Playwright takes a picked file. (Declared here so the project needn't add Node's type definitions.)
declare const Buffer: { from(text: string): never };

for (const scheme of ['light', 'dark'] as const) {
  test.describe(`Setting rules' Update toast (phone, ${scheme})`, () => {
    test.use({ viewport: { width: 375, height: 812 }, colorScheme: scheme });

    // Purpose (#468): an Update from the campaign's Setting rules shows the Rules library's toast with Undo, a 44 px
    // target with 8 px clear, at 375 with nothing sideways and no serious axe problem; Undo puts the older pack back.
    test('the Update toast offers Undo, and Undo puts the older pack back', async ({ page }) => {
      await page.goto('/layout.html?as=gm');
      await page.getByRole('button', { name: /The Drowned Marches/ }).click();
      await openTab(page, 'Rules');
      await page.getByLabel('Update River Rules from a new file').setInputFiles({ name: 'river-rules.json', mimeType: 'application/json', buffer: Buffer.from(newer) });
      await expect(page.getByRole('heading', { name: 'Update River Rules' })).toBeVisible();
      await page.getByRole('button', { name: /^Update( in \d+ campaigns?)?$/ }).click();

      const toast = page.locator('.toast');
      await expect(toast).toContainText('River Rules was updated.');
      const undo = toast.getByRole('button', { name: 'Undo' });
      const box = (await undo.boundingBox())!;
      expect(box.height).toBeGreaterThanOrEqual(44);
      expect(box.width).toBeGreaterThanOrEqual(44);
      expect(box.x + box.width).toBeLessThanOrEqual(375);
      expect((await gapsAround(undo))[0]).toBeGreaterThanOrEqual(8);
      await page.screenshot({ path: `test-results/layout-screens/setting-rules-undo-toast-375-${scheme}.png` });
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page)).toEqual([]);

      await undo.click();
      await expect(toast).toHaveCount(0);
      // The older version is back: the same newer file, picked again, brings the eel trap in as new once more.
      await page.getByLabel('Update River Rules from a new file').setInputFiles({ name: 'river-rules.json', mimeType: 'application/json', buffer: Buffer.from(newer) });
      // The grouped preview (spec update-at-scale, D4) gives it as the Items line's count.
      await expect(page.getByRole('region', { name: 'Preview' }).getByRole('button', { name: /^Items, (\d+ removed, )?1 new$/ })).toBeVisible();
    });
  });
}
