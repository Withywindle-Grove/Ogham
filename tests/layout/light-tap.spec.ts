// The light tile's ring is the tap (lsc-1 to lsc-4, lsc-8; page 91, frames 91-P and 91-L2b; it replaced page 35's ring
// over its verb), on the shared P1-like character's new Player tab (page 99; `layout.html?as=player&new=player&p1=…`,
// src/testing/layoutP1Character.ts).
// Purposes, at a phone (375) and a tablet held sideways (1180 and 1024), light and dark:
//   The ring is one round target of 76 px, at least 8 px from the light's name (its own target), and the ring and the
//   name sit in the middle of the tile's height (lsc-8).
//   Lit, the ring glows (a halo round it); not lit, burnt out or several, no glow and no arc.
//   The tile holds no switch and no button but the ring and the name in any state: no Refill, no Light another, no Use
//   (lsc-4; they are in the pop-ups). Pictures: 1325-light-lit-<width>-<scheme>, 1325-light-burnt-<width>-<scheme>.
//   Burnt out shows "Burnt out" with the warning sign under the name, "0 turns" in the ring.
//   A long name with 999 turns wraps beside the ring, at whole words at 1180 (at 1024 the tile is narrow and the name
//   breaks inside its words, as frame 91-P1024 draws it) and at 375, and "999" stays inside the ring.
//   Burnt out with nothing left: the ring is the only button; the name is plain words.
//   A light that can't be read (in the GM's view of a player, where the light keeps its own read; on the player's own
//   screen the store's one Error line shows instead, pst-4): the words and Try again in its place, the light's tile, no
//   heading (⚑ 6, B; page 37, 37C); with nothing pinned, no Pinned part.
//   No sideways scroll anywhere. At Larger text on a phone, the figure and its word stay inside the ring,
//   and the long name stands under it, at whole words.
// The pop-ups themselves (91-R1 to 91-R4, 91-R6) are tests/layout/lsc-light-tile.spec.ts's.
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { openTab } from './playerTabs.ts';

const SIZES = [
  { name: 'phone', width: 375, height: 812 },
  { name: 'tablet held sideways', width: 1180, height: 820 },
  { name: 'small tablet held sideways', width: 1024, height: 768 },
] as const;

async function openPlayer(page: Page, head: string, larger = false) {
  if (larger) await page.addInitScript(() => localStorage.setItem('grimoire.textSize', 'larger'));
  await page.goto(`/layout.html?as=player&new=player&p1=${head}`);
  await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
  // On the Player tab the light has its own tile, beside the level (la-5, #900); `atHand` is that tile here.
  const atHand = page.locator('.player-tiles__light');
  await expect(atHand.locator('.light-block--at-hand')).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  return { atHand, light: atHand.locator('.light-block--at-hand') };
}

/** The GM's view of the player (the light keeps its own read there; ruling A on 37C, 8 Dec 2026): At hand and its light. */
async function openGmView(page: Page, head: string) {
  await page.goto(`/layout.html?as=gm&new=player&p1=${head}`);
  await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
  await openTab(page, 'Players');
  await page.getByRole('button', { name: "View Brannoch Fenward’s sheet" }).click();
  // The light's own tile (79-11, la-5); the pinned rows stay in their region.
  const atHand = page.locator('.player-tiles__light');
  await expect(atHand).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  return { atHand, light: atHand.locator('.light-block--at-hand') };
}

const boxOf = async (target: Locator) => (await target.boundingBox())!;

async function noSidewaysScroll(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth)).toBe(false);
}

/** The ring's target: 76 by 76 (page 99), 8 px or more from the name's target beside it. */
async function ringTarget(light: Locator, ringName: string, nameName: string) {
  const ring = await boxOf(light.getByRole('button', { name: ringName }));
  expect(Math.round(ring.width)).toBe(76);
  expect(Math.round(ring.height)).toBe(76);
  const name = await boxOf(light.getByRole('button', { name: nameName, exact: true }));
  expect(name.x - (ring.x + ring.width)).toBeGreaterThanOrEqual(7.5);
  return ring;
}

/** The ring and the name sit in the middle of the tile's height (lsc-8), within a pixel. */
async function centredInTile(atHand: Locator, light: Locator) {
  const tile = await boxOf(atHand);
  const middle = tile.y + tile.height / 2;
  const ring = await boxOf(light.locator('.light-ring'));
  const body = await boxOf(light.locator('.light-block__body'));
  expect(Math.abs(ring.y + ring.height / 2 - middle)).toBeLessThanOrEqual(1);
  expect(Math.abs(body.y + body.height / 2 - middle)).toBeLessThanOrEqual(1);
}

/** Whether the ring glows: its mark draws a shadow (the halo and the wash). */
const glows = (light: Locator) => light.locator('.light-ring .status-ring__mark').evaluate((el) => getComputedStyle(el).boxShadow !== 'none');

/** The tile's buttons, by name: only the ring and the light's name, in every state (lsc-4). */
const tileButtons = (light: Locator) => light.getByRole('button').evaluateAll((els) => els.map((el) => el.getAttribute('aria-label') ?? el.textContent));

/** The words inside `target` that a line break splits (each word's text drawn on more than one line); none is right. */
async function brokenWords(target: Locator): Promise<string[]> {
  return target.evaluate((el) => {
    const broken: string[] = [];
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const text = node.textContent ?? '';
      for (const match of text.matchAll(/\S+/g)) {
        const range = document.createRange();
        range.setStart(node, match.index);
        range.setEnd(node, match.index + match[0].length);
        const tops = new Set([...range.getClientRects()].filter((r) => r.width > 0).map((r) => Math.round(r.top)));
        if (tops.size > 1) broken.push(match[0]);
      }
    }
    return broken;
  });
}

/** The ring's figure and word sit inside its mark. */
async function insideRing(light: Locator) {
  const mark = await boxOf(light.locator('.light-ring .status-ring__mark'));
  for (const part of ['.light-ring__figure', '.light-ring__word']) {
    const b = await boxOf(light.locator(part));
    expect(b.x).toBeGreaterThanOrEqual(mark.x);
    expect(b.x + b.width).toBeLessThanOrEqual(mark.x + mark.width + 0.5);
    expect(b.y).toBeGreaterThanOrEqual(mark.y);
    expect(b.y + b.height).toBeLessThanOrEqual(mark.y + mark.height + 0.5);
  }
}

for (const size of SIZES) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`${size.name} (${size.width} px), ${scheme}`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme });

      test('lit: the 76 px ring glows, the ring and the name centred in the tile, no other button', async ({ page }) => {
        const { atHand, light } = await openPlayer(page, '1');
        await ringTarget(light, 'Put out Storm lantern', 'Storm lantern');
        await centredInTile(atHand, light);
        expect(await glows(light)).toBe(true);
        await expect(light.locator('.light-ring .status-ring__arc')).toHaveCount(1);
        await expect(light.locator('.light-ring__figure')).toHaveText('4');
        expect(await tileButtons(light)).toEqual(['Put out Storm lantern', 'Storm lantern']);
        await expect(light.getByRole('switch')).toHaveCount(0);
        await insideRing(light);
        await noSidewaysScroll(page);
        await atHand.screenshot({ path: `test-results/layout-screens/1325-light-lit-${size.width}-${scheme}.png` });
      });

      test('not lit, one light: the same target, no glow and no arc, its 4 turns inside', async ({ page }) => {
        const { atHand, light } = await openPlayer(page, 'unlit');
        await ringTarget(light, 'Light Storm lantern', 'Storm lantern');
        await centredInTile(atHand, light);
        expect(await glows(light)).toBe(false);
        await expect(light.locator('.status-ring__arc')).toHaveCount(0);
        await expect(light.locator('.light-ring__figure')).toHaveText('4');
        await expect(light.locator('.light-block__words')).toHaveCount(0);
        expect(await tileButtons(light)).toEqual(['Light Storm lantern', 'Storm lantern']);
        await noSidewaysScroll(page);
      });

      test('burnt out: "Burnt out" with the warning sign, 0 turns, no glow, and no Refill or Light another', async ({ page }) => {
        const { atHand, light } = await openPlayer(page, 'burnt');
        await ringTarget(light, 'Light Storm lantern', 'Storm lantern');
        await centredInTile(atHand, light);
        expect(await glows(light)).toBe(false);
        await expect(light.locator('.light-ring__figure')).toHaveText('0');
        const warning = light.locator('.light-block__words');
        await expect(warning).toHaveText('Burnt out');
        await expect(warning.locator('.warning-sign')).toBeVisible();
        expect(await tileButtons(light)).toEqual(['Light Storm lantern', 'Storm lantern']);
        await noSidewaysScroll(page);
        await atHand.screenshot({ path: `test-results/layout-screens/1325-light-burnt-${size.width}-${scheme}.png` });
      });

      test('burnt out with nothing left: the ring still the tap, "Burnt out", the name plain words, no other button', async ({ page }) => {
        const { light } = await openPlayer(page, 'burntnone');
        await expect(light.locator('.light-block__words')).toHaveText('Burnt out');
        // The burnt reed torches have no item sheet to open here, so the name is words, not a button.
        expect(await tileButtons(light)).toEqual(['Light Reed torch']);
        await noSidewaysScroll(page);
      });

      test('several lights: "No light lit" beside the ring, the flame in it, no glow', async ({ page }) => {
        const { atHand, light } = await openPlayer(page, 'several');
        await expect(light.getByText('No light lit')).toBeVisible();
        const ring = await boxOf(light.getByRole('button', { name: 'Light: choose which' }));
        expect(Math.round(ring.width)).toBe(76);
        await centredInTile(atHand, light);
        expect(await glows(light)).toBe(false);
        await expect(light.locator('.light-ring__inside svg')).toHaveCount(1);
        await noSidewaysScroll(page);
      });

      test('a long name with 999 turns wraps beside the ring (at 1180 at whole words); 999 stays inside the ring', async ({ page }) => {
        const { light } = await openPlayer(page, 'longlight');
        const ring = await ringTarget(light, 'Put out Hooded lantern of the drowned bell', 'Hooded lantern of the drowned bell');
        await expect(light.locator('.light-ring__figure')).toHaveText('999');
        await insideRing(light);
        const body = await boxOf(light.locator('.light-block__body'));
        expect(body.x).toBeGreaterThanOrEqual(ring.x + ring.width);
        const block = await boxOf(light);
        expect(body.x + body.width).toBeLessThanOrEqual(block.x + block.width + 0.5);
        // At 1024 the tile is about 200 px wide and the name breaks inside its words, as frame 91-P1024 draws it
        // (Francis, 2026-12-17: "fix the tests").
        if (size.width === 1180) expect(await brokenWords(light.locator('.light-block__body'))).toEqual([]);
        await noSidewaysScroll(page);
      });

      // On a phone the tile is half as wide as before (99-Q2): "drowned" broke as "drowne" / "d" there (#1849).
      if (size.width === 375) {
        test('a long name breaks at whole words on a phone', async ({ page }) => {
          const { light } = await openPlayer(page, 'longlight');
          expect(await brokenWords(light.locator('.light-block__body'))).toEqual([]);
        });
      }

      test("couldn't be read: the words and Try again in the light's place, its tile, no heading (⚑ 6, B)", async ({ page }) => {
        const { atHand, light } = await openGmView(page, '1&light=error');
        const alert = light.getByRole('alert');
        await expect(alert).toHaveText("Couldn't load the light. Check your connection and try again.");
        await expect(page.getByRole('heading', { name: 'Light', exact: true })).toHaveCount(0);
        // Clear of the pinned rows, inside its own tile: beside them on a tablet, under them on a phone (99-P1, 99-Q2).
        const knife = await boxOf(page.getByRole('region', { name: 'Pinned' }).getByRole('button', { name: /^Eel knife/ }).first());
        const words = await boxOf(alert);
        expect(words.x >= knife.x + knife.width || words.y >= knife.y + knife.height).toBe(true);
        const retry = await boxOf(light.getByRole('button', { name: 'Try again' }));
        expect(retry.height).toBeGreaterThanOrEqual(43.5);
        const column = await boxOf(atHand);
        for (const b of [words, retry]) expect(b.x + b.width).toBeLessThanOrEqual(column.x + column.width + 0.5);
        await noSidewaysScroll(page);
      });

      test("couldn't be read, nothing pinned: the error alone in the light's tile, no Pinned part", async ({ page }) => {
        const { light } = await openGmView(page, 'bare&light=error');
        await expect(page.getByRole('region', { name: 'Pinned' })).toHaveCount(0);
        await expect(light.getByRole('button', { name: 'Try again' })).toBeVisible();
        await noSidewaysScroll(page);
      });
    });
  }
}

test('at Larger text on a phone, the figure and its word stay inside the ring, the long name stands under it at whole words, and nothing scrolls sideways', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  const { light } = await openPlayer(page, 'longlight', true);
  await expect(light.locator('.light-ring__figure')).toHaveText('999');
  await insideRing(light);
  const ring = await boxOf(light.locator('.light-ring'));
  expect((await boxOf(light.locator('.light-block__body'))).y).toBeGreaterThanOrEqual(ring.y + ring.height);
  expect(await brokenWords(light.locator('.light-block__body'))).toEqual([]);
  await noSidewaysScroll(page);
});
