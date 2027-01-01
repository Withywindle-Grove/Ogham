// The GM's map key (fixes loop 3, FX3-6, #862; ruling fx3-6; redrawn by #1676: page 97, 97-G38, 97-H8), on the layout
// page's invented harbour (`?mapParts=key`, five numbered places; `keyLong`, a long name and twenty rows). In a real
// browser at 1180 × 820, the PC (1440) and 375, light and dark. Test pictures under test-results/layout-screens/
// 97-G38-key-*.png, to be set beside the frames. Purposes, in plain words:
//   * on a tablet and the PC the key is a column at the right of the map, the map's frame beside it and as tall as it;
//     on a phone it sits under the map, the whole width; the zoom lies over the map's foot;
//   * the key is one row a place, number then name, in the order given, the party's marked; each row is a tap 44 px high
//     at the least, as wide as the key, and Enter works on it (#2387, mbm-1; words only until then);
//   * a long name wraps inside the key, and twenty rows scroll inside it, the map staying in view;
//   * without a key the pop-up is as it was: the map has the body's whole width;
//   * nothing scrolls sideways, no text under 14 px, no tap target under 44 px, and axe finds no serious problem.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

const SIZES = [
  { name: 'tab', width: 1180, height: 820 },
  { name: 'pc', width: 1440, height: 900 },
  { name: 'ph', width: 375, height: 812 },
] as const;

async function openPopup(page: Page, state: string) {
  await page.goto(`/layout.html?mapParts=${state}&open=1`);
  const dialog = page.getByRole('dialog', { name: 'The Drowned Harbour: The map' });
  await dialog.waitFor();
  await expect(dialog.locator('img.map-picture__img[data-ready]')).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  return dialog;
}

for (const size of SIZES) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`the GM's map key (${size.name}, ${size.width} px, ${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme, reducedMotion: 'reduce' });
      const phone = size.name === 'ph';

      // Purpose: 97-G38, 97-H8. The key at the right of the map (under it on a phone), the five places in order, the
      // party's marked, each row a tap that the keyboard reaches (#2387); the zoom over the map's foot.
      test('the key beside the map, or under it on a phone', async ({ page }) => {
        const dialog = await openPopup(page, 'key');
        const key = dialog.getByRole('region', { name: 'Key' });
        expect((await key.getByRole('listitem').allTextContents()).map((words) => words.trim())).toEqual(['1 The jetty Party here', '2 The wreck', '3 The breakwater', '4 The sea cave', '5 The net lofts']);
        await expect(key.getByRole('button')).toHaveCount(5);
        const [tap, list] = await Promise.all([key.getByRole('button').nth(1).boundingBox(), key.getByRole('list').boundingBox()]);
        if (!tap || !list) throw new Error('not drawn');
        expect(Math.round(tap.height)).toBeGreaterThanOrEqual(44);
        expect(Math.abs(tap.width - list.width)).toBeLessThan(2);
        const [map, k, zoom] = await Promise.all([dialog.locator('.map-picture').boundingBox(), key.boundingBox(), dialog.getByRole('group', { name: 'Zoom' }).boundingBox()]);
        if (!map || !k || !zoom) throw new Error('not drawn');
        if (phone) {
          expect(k.y).toBeGreaterThanOrEqual(map.y + map.height - 1);
          expect(Math.abs(k.x - map.x)).toBeLessThan(1);
          expect(Math.abs(k.width - map.width)).toBeLessThan(1);
          // The map keeps a real size: at least half the body's width tall on a 4 by 3 picture or wider.
          expect(map.height).toBeGreaterThan(map.width / 2);
        } else {
          expect(k.x).toBeGreaterThanOrEqual(map.x + map.width - 1);
          expect(Math.abs(k.y - map.y)).toBeLessThan(1);
          expect(map.width).toBeGreaterThan(k.width * 2);
        }
        expect(zoom.y).toBeGreaterThan(map.y + map.height / 2);
        expect(zoom.y + zoom.height).toBeLessThanOrEqual(map.y + map.height);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
        await page.screenshot({ path: `test-results/layout-screens/97-G38-key-${size.name}-${size.width}-${scheme}.png` });
        await key.getByRole('button', { name: '2 The wreck' }).press('Enter');
        await expect(dialog).toHaveCount(0);
      });

      // Purpose: messy data. A long name wraps inside the key and twenty rows scroll inside it, the map and its zoom
      // staying on the screen.
      test('a long name wraps and twenty rows scroll', async ({ page }) => {
        const dialog = await openPopup(page, 'keyLong');
        const key = dialog.getByRole('region', { name: 'Key' });
        await expect(key.getByRole('listitem')).toHaveCount(20);
        const long = key.getByRole('listitem').nth(5);
        const [k, l] = await Promise.all([key.boundingBox(), long.boundingBox()]);
        if (!k || !l) throw new Error('not drawn');
        expect(l.x + l.width).toBeLessThanOrEqual(k.x + k.width + 1);
        // Wrapped: taller than the row of a short name.
        expect(l.height).toBeGreaterThan((await key.getByRole('listitem').nth(1).boundingBox())!.height);
        expect(await key.evaluate((el) => el.scrollHeight > el.clientHeight)).toBe(true);
        await key.getByRole('listitem').last().scrollIntoViewIfNeeded();
        await expect(dialog.getByRole('button', { name: 'Fit' })).toBeInViewport();
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
        await page.screenshot({ path: `test-results/layout-screens/97-G38-key-long-${size.name}-${size.width}-${scheme}.png` });
      });

      // Purpose: with no key (the players' map, a map with no numbered place) there is no Key and the map has the body's
      // whole width, as before.
      test('no key: the map alone', async ({ page }) => {
        const dialog = await openPopup(page, '1');
        await expect(dialog.getByRole('region', { name: 'Key' })).toHaveCount(0);
        const [body, map] = await Promise.all([dialog.locator('.map-popup__body').boundingBox(), dialog.locator('.map-picture').boundingBox()]);
        if (!body || !map) throw new Error('not drawn');
        expect(Math.abs(map.width - body.width)).toBeLessThan(1);
        expect(await layoutProblems(page)).toEqual([]);
      });
    });
  }
}
