// A lit light with charges on the Player tab's light tile (lsc-3, lsc-4; page 91, frames 91-P and 91-R5; it replaced
// Player sitting piece 9's Use on the light's row, frame 47-3), on the shared P1-like character
// (`layout.html?as=player&p1=lituse|lituselong|lituseonly`, src/testing/layoutP1Character.ts). Purposes, at a phone (375)
// and a tablet held sideways (1180 and 1024), light and dark:
//   The lantern shows once: the light's tile, its ring and its name; no second item row.
//   The tile holds no Use and no Refill, and no words for the charges or refills, with oil or without: both are rows of
//   the light's own pop-up, opened from its name (91-R5; tests/layout/lsc-light-popup-rows.spec.ts draws them).
//   On the new page (`new=player`; 99-P1, Q2, approved 2026-12-22) the ring is 76 px, the name at least 8 px from it. Pictures: 1325-light-use-<width>-<scheme>.
//   A long name with 999 turns, refills and charges: nothing overlaps, the name inside the tile.
//   At Larger text the same holds; on a phone the name may then stand under the ring, 8 px from it (#1849). No sideways scroll anywhere.
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';

const SIZES = [
  { name: 'phone', width: 375, height: 812 },
  { name: 'tablet held sideways', width: 1180, height: 820 },
  { name: 'small tablet held sideways', width: 1024, height: 768 },
] as const;

const LONG = 'Hooded lantern of the drowned bell';

async function openPlayer(page: Page, head: string, larger = false) {
  if (larger) await page.addInitScript(() => localStorage.setItem('grimoire.textSize', 'larger'));
  await page.goto(`/layout.html?as=player&new=player&p1=${head}`);
  await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
  // The light's own tile, beside Movement (99-P1); `atHand` is that tile here.
  const atHand = page.locator('.player-tiles__light');
  await expect(atHand.locator('.light-block--at-hand')).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  return { atHand, light: atHand.locator('.light-block--at-hand') };
}

const boxOf = async (target: Locator) => (await target.boundingBox())!;

/**
 * The tile with a charged light: once, the ring and the name only, nothing past the tile's edges, no sideways scroll.
 * With `mayStandUnder`, the name may stand 8 px under the ring where a word has no room beside it (#1849).
 */
async function tileWithCharges(page: Page, atHand: Locator, light: Locator, name: string, mayStandUnder = false) {
  await expect(atHand.getByText(name, { exact: true })).toHaveCount(1);
  await expect(page.getByRole('button', { name: `Use a charge of ${name}` })).toHaveCount(0);
  await expect(light.getByRole('button', { name: /Refill/ })).toHaveCount(0);
  await expect(light.getByRole('switch')).toHaveCount(0);
  await expect(light.getByText(/charges|refills? left|Lit,/)).toHaveCount(0);
  const ring = await boxOf(light.getByRole('button', { name: `Put out ${name}` }));
  const title = await boxOf(light.getByRole('button', { name, exact: true }));
  expect(Math.round(ring.width)).toBe(76);
  expect(Math.round(ring.height)).toBe(76);
  const beside = title.x - (ring.x + ring.width);
  const under = title.y - (ring.y + ring.height);
  expect(mayStandUnder ? Math.max(beside, under) : beside).toBeGreaterThanOrEqual(7.5);
  const tile = await boxOf(atHand);
  expect(title.x + title.width).toBeLessThanOrEqual(tile.x + tile.width + 0.5);
  expect(title.y + title.height).toBeLessThanOrEqual(tile.y + tile.height + 0.5);
  expect(await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth)).toBe(false);
}

for (const size of SIZES) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`${size.name} (${size.width} px), ${scheme}`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme });

      test('a lit lantern with charges and oil: the ring and the name only, no Use, no Refill, no charges words', async ({ page }) => {
        const { atHand, light } = await openPlayer(page, 'lituse');
        await tileWithCharges(page, atHand, light, 'Storm lantern');
        await atHand.screenshot({ path: `test-results/layout-screens/1325-light-use-${size.width}-${scheme}.png` });
      });

      test('a lit lantern with charges and no oil: the ring and the name only', async ({ page }) => {
        const { atHand, light } = await openPlayer(page, 'lituseonly');
        await tileWithCharges(page, atHand, light, 'Storm lantern');
      });

      test('a long name with 999 turns, refills and charges: nothing overlaps, the name inside the tile', async ({ page }) => {
        const { atHand, light } = await openPlayer(page, 'lituselong');
        await expect(light.locator('.light-ring__figure')).toHaveText('999');
        await tileWithCharges(page, atHand, light, LONG);
      });

      test(`at Larger text the same holds${size.width < 600 ? ', the name beside the ring or under it' : ''}`, async ({ page }) => {
        const { atHand, light } = await openPlayer(page, 'lituselong', true);
        await tileWithCharges(page, atHand, light, LONG, size.width < 600);
      });
    });
  }
}
