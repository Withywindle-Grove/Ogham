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
 * floats over a long page: a target it covers (its middle under the toast) can't be tapped, so it isn't counted.
 */
async function gapsAround(target: Locator): Promise<number[]> {
  return target.evaluate((el) => {
    const box = el.getBoundingClientRect();
    const gaps: number[] = [];
    for (const other of document.querySelectorAll('button, a[href], [role=button], input, select, textarea, label[for]')) {
      if (other === el || other.contains(el) || el.contains(other)) continue;
      const o = other.getBoundingClientRect();
      if (o.width <= 2 || o.height <= 2) continue;
      const top = document.elementFromPoint(o.left + o.width / 2, o.top + o.height / 2);
      if (top?.closest('.toast')) continue;
      const dx = Math.max(o.left - box.right, box.left - o.right, 0);
      const dy = Math.max(o.top - box.bottom, box.top - o.bottom, 0);
      gaps.push(Math.max(dx, dy));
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
      await page.getByRole('button', { name: 'Rules', exact: true }).click();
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
      await expect(page.getByRole('region', { name: 'Preview' }).getByRole('button', { name: 'New: 1' })).toBeVisible();
    });
  });
}
