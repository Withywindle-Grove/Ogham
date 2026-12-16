// A lit light with charges: Use on the light's row (Player sitting piece 9; frame 47-3, approved 2026-11-28: C2, D1), on
// the shared P1-like character (`layout.html?as=player&p1=lituse|lituselong|lituseonly`,
// src/testing/layoutP1Character.ts). Purposes, at a phone (375) and a tablet held sideways (1180 and 1024), light and dark:
//   The lantern shows once in At hand: the light's row, with Use on it; no second item row.
//   The ring keeps its 72 by 76 target, Use is at least 44 by 44, the name at least 8 px from the ring.
//   The holder's Refill with Use (#1132: Keep lit went), pinned per width (kept until #1303, Francis on ⚑ 1): on a phone,
//   Use over Refill at the row's right edge, 8 px from the name and its line; on a tablet (the half-column tile), Use
//   over Refill under the name and its line, at their left. Pictures: 1132-light-use-<width>-<scheme>.
//   Use alone (the lantern with charges and no oil, so no Refill), pinned the same way: beside the name on a phone, under
//   the name and its line in a tablet's tile, so the name keeps its room. Pictures: 1132-light-use-only-<width>-<scheme>.
//   The line ends with the charges in words.
//   A long name with 999 turns, refills and charges: the same place per width; nothing overlaps.
//   At Larger text the same arrangement holds. No sideways scroll anywhere.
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
  await page.goto(`/layout.html?as=player&p1=${head}`);
  await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
  // The light's own tile, beside the level (79-11, la-5); `atHand` is that tile here.
  const atHand = page.locator('.player-tiles__light');
  await expect(atHand.locator('.light-block--at-hand')).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  return { atHand, light: atHand.locator('.light-block--at-hand') };
}

const boxOf = async (target: Locator) => (await target.boundingBox())!;

/** Where Use and Refill stand, per width: beside the name and its line (a phone) or under them (a tablet's tile). */
type Place = 'beside' | 'under';
const placeAt = (width: number): Place => (width === 375 ? 'beside' : 'under');

async function lightRowWithUse(page: Page, atHand: Locator, light: Locator, name: string, place: Place) {
  // Once: the light's name is the only one, and the only Use a charge is on the light's row.
  await expect(atHand.getByText(name, { exact: true })).toHaveCount(1);
  await expect(atHand.getByRole('button', { name: `Use a charge of ${name}` })).toHaveCount(1);
  const use = await boxOf(light.getByRole('button', { name: `Use a charge of ${name}` }));
  const ring = await boxOf(light.getByRole('button', { name: `Put out ${name}` }));
  const title = await boxOf(light.getByRole('button', { name, exact: true }));
  const words = await boxOf(light.locator('.light-block__words'));
  const refill = await boxOf(light.getByRole('button', { name: 'Refill' }));
  await expect(light.getByRole('switch')).toHaveCount(0);
  expect(ring.width).toBeGreaterThanOrEqual(71.5);
  expect(ring.height).toBeGreaterThanOrEqual(75.5);
  expect(use.width).toBeGreaterThanOrEqual(43.5);
  expect(use.height).toBeGreaterThanOrEqual(43.5);
  // The name sits 8 px from the ring.
  expect(title.x - (ring.x + ring.width)).toBeGreaterThanOrEqual(7.5);
  // The holder's Refill (#1132: Keep lit went), pinned per width: Refill under Use, 8 px apart, both ways. On a phone,
  // the name and its line sit between the ring and Use, 8 px from each, both buttons at the light row's right edge; in
  // a tablet's half-column tile, both go under the name and its line, at their left.
  const row = await boxOf(light.locator('.light-block__row'));
  expect(refill.y - (use.y + use.height)).toBeGreaterThanOrEqual(7.5);
  if (place === 'under') {
    expect(use.y - (words.y + words.height)).toBeGreaterThanOrEqual(7.5);
    for (const b of [use, refill]) expect(Math.abs(b.x - words.x)).toBeLessThanOrEqual(1);
    for (const b of [use, refill]) expect(b.x + b.width).toBeLessThanOrEqual(row.x + row.width + 1);
  } else {
    expect(use.x - (title.x + title.width)).toBeGreaterThanOrEqual(7.5);
    expect(use.x - (words.x + words.width)).toBeGreaterThanOrEqual(7.5);
    expect(refill.x - (words.x + words.width)).toBeGreaterThanOrEqual(7.5);
    for (const b of [use, refill]) expect(Math.abs(b.x + b.width - (row.x + row.width))).toBeLessThanOrEqual(1);
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth)).toBe(false);
}

for (const size of SIZES) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`${size.name} (${size.width} px), ${scheme}`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme });

      test(`a lit lantern with charges: Use over Refill ${placeAt(size.width)} the name, the charges at the end of its line`, async ({ page }) => {
        const { atHand, light } = await openPlayer(page, 'lituse');
        await expect(light.locator('.light-block__words')).toHaveText('Lit, 4 turns left. 3 refills left. 2 of 3 charges');
        await lightRowWithUse(page, atHand, light, 'Storm lantern', placeAt(size.width));
        await atHand.screenshot({ path: `test-results/layout-screens/1132-light-use-${size.width}-${scheme}.png` });
      });

      test(`a lit lantern with charges and no refills: Use ${placeAt(size.width)} the name, no Refill`, async ({ page }) => {
        const { atHand, light } = await openPlayer(page, 'lituseonly');
        const name = 'Storm lantern';
        // The row drawn first (its one Use), so the count of no Refill is read from the drawn row.
        await expect(atHand.getByRole('button', { name: `Use a charge of ${name}` })).toHaveCount(1);
        await expect(light.getByRole('button', { name: 'Refill' })).toHaveCount(0);
        const use = await boxOf(light.getByRole('button', { name: `Use a charge of ${name}` }));
        const ring = await boxOf(light.getByRole('button', { name: `Put out ${name}` }));
        const title = await boxOf(light.getByRole('button', { name, exact: true }));
        const words = await boxOf(light.locator('.light-block__words'));
        const row = await boxOf(light.locator('.light-block__row'));
        expect(Math.min(use.width, use.height)).toBeGreaterThanOrEqual(43.5);
        expect(title.x - (ring.x + ring.width)).toBeGreaterThanOrEqual(7.5);
        if (placeAt(size.width) === 'under') {
          // Under the name and its line, at their left; the name not squeezed beside Use: its block reaches the row's
          // right edge.
          const body = await boxOf(light.locator('.light-block__body'));
          expect(use.y - (words.y + words.height)).toBeGreaterThanOrEqual(7.5);
          expect(Math.abs(use.x - words.x)).toBeLessThanOrEqual(1);
          expect(Math.abs(body.x + body.width - (row.x + row.width))).toBeLessThanOrEqual(1);
        } else {
          expect(use.x - (words.x + words.width)).toBeGreaterThanOrEqual(7.5);
          expect(Math.abs(use.x + use.width - (row.x + row.width))).toBeLessThanOrEqual(1);
        }
        expect(await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth)).toBe(false);
        await atHand.screenshot({ path: `test-results/layout-screens/1132-light-use-only-${size.width}-${scheme}.png` });
      });

      test(`a long name with 999 turns, refills and charges: Use over Refill ${placeAt(size.width)} the name, nothing overlaps`, async ({ page }, info) => {
        const { atHand, light } = await openPlayer(page, 'lituselong');
        await expect(light.locator('.light-block__words')).toHaveText('Lit, 999 turns left. 999 refills left. 999 charges left');
        await lightRowWithUse(page, atHand, light, LONG, placeAt(size.width));
        await atHand.screenshot({ path: info.outputPath(`light-use-long-${size.width}-${scheme}.png`) });
      });

      test('at Larger text the same arrangement holds', async ({ page }) => {
        const { atHand, light } = await openPlayer(page, 'lituselong', true);
        await lightRowWithUse(page, atHand, light, LONG, placeAt(size.width));
      });
    });
  }
}
