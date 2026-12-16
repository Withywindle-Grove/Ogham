// The light's ring is the tap (plan light-tap, rows LT1 to LT3; lt-1 to lt-6; page 35, frames 35A to 35F), on the shared
// P1-like character (`layout.html?as=player&p1=…`, src/testing/layoutP1Character.ts). Purposes, at a phone (375) and a
// tablet held sideways (1180 and 1024), light and dark:
//   The ring is one target of 72 by 76 at least, at least 8 px from the light's name (its own target).
//   Lit (#1132): no Keep lit; a holder's Refill, its icon left of its word, pinned per width (pending Francis's ⚑ on
//   #1132): on a phone at the light row's right edge, beside the name; on a tablet (the half-column tile beside the
//   level: 79-11, la-5) under the name and its line, at their left, the name never broken inside a word.
//   Pictures: 1132-light-lit-<width>-<scheme>.
//   Not lit: the ring over "Light" is the same target; no switch.
//   Burnt out: the ring is a picture, not a tap; Refill and Light another are one button group (la-4, #1121): one width,
//   one height, 8 px apart, each icon left of its word. Pictures: 1132-light-burnt-<width>-<scheme>.
//   Burnt out with only its oil: Refill alone keeps its own width at the right edge (35E2, 68-F2).
//   Burnt out with nothing left: the words alone, no button.
//   A long name with 999 turns and 999 refills wraps beside the ring, which keeps its 72 px column.
//   A light that can't be read (in the GM's view of a player, where the light keeps its own read; on the player's own
//   screen the store's one Error line shows instead, pst-4): the words and Try again in its place, the light's tile, no
//   heading (⚑ 6, B; page 37, 37C; the light's place is its tile since 79-11); with nothing else at hand, no At hand.
//   Several lights: "Light" opens "Which light?" from the foot on a phone and centred on a tablet.
//   At Larger text, "Put out" stays under the ring, inside its target.
//   No sideways scroll anywhere. At 1180, the light tile's width is measured and noted (the ruling's third note drew
//   At hand's column at about 440; the tile is about half of it).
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
  await page.goto(`/layout.html?as=player&p1=${head}`);
  await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
  // On the Player tab the light has its own tile, beside the level (la-5, #900); `atHand` is that tile's column here.
  const atHand = page.locator('.player-tiles__light');
  await expect(atHand.locator('.light-block--at-hand')).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  return { atHand, light: atHand.locator('.light-block--at-hand') };
}

/** The GM's view of the player (the light keeps its own read there; ruling A on 37C, 8 Dec 2026): At hand and its light. */
async function openGmView(page: Page, head: string) {
  await page.goto(`/layout.html?as=gm&p1=${head}`);
  await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
  await openTab(page, 'Players');
  await page.getByRole('button', { name: "View Brannoch Fenward’s sheet" }).click();
  // The light's own tile (79-11, la-5); At hand's rows stay in their region.
  const atHand = page.locator('.player-tiles__light');
  await expect(atHand).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  return { atHand, light: atHand.locator('.light-block--at-hand') };
}

const boxOf = async (target: Locator) => (await target.boundingBox())!;

async function noSidewaysScroll(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth)).toBe(false);
}

/** The ring's target: 72 by 76 at least, 8 px or more from the name's target beside it. */
async function ringTarget(light: Locator, ringName: string, nameName: string) {
  const ring = await boxOf(light.getByRole('button', { name: ringName }));
  expect(ring.width).toBeGreaterThanOrEqual(71.5);
  expect(ring.height).toBeGreaterThanOrEqual(75.5);
  const name = await boxOf(light.getByRole('button', { name: nameName, exact: true }));
  expect(name.x - (ring.x + ring.width)).toBeGreaterThanOrEqual(7.5);
  return ring;
}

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

/**
 * A lit holder's Refill (#1132): on the light's own row, a 44 px target, its icon left of its word; nothing under the
 * row. Where the tile has room (a phone), beside the name and its line, flush with the row's right edge, 8 px or more
 * from them; in a tablet's narrow tile, under the name and its line at their left, 8 px below, the ring beside both, so
 * the name keeps its width. Returns which.
 */
async function litRefill(light: Locator): Promise<'beside' | 'under'> {
  const row = light.locator('.light-block__row');
  const box = await boxOf(row);
  const button = row.getByRole('button', { name: 'Refill' });
  const refill = await boxOf(button);
  const words = await boxOf(row.locator('.light-block__body'));
  const ring = await boxOf(row.locator('.status-ring-tap'));
  const under = refill.y >= words.y + words.height;
  if (under) {
    expect(refill.y - (words.y + words.height)).toBeGreaterThanOrEqual(7.5);
    expect(Math.abs(refill.x - words.x)).toBeLessThanOrEqual(1);
    expect(refill.x - (ring.x + ring.width)).toBeGreaterThanOrEqual(7.5);
    // The name is never squeezed: it takes the row's whole width beside the ring, and its lines wrap at whole words,
    // never inside one (a 1024 px tablet's tile leaves it about 96 px: "Storm" over "lantern").
    expect(Math.abs(words.x + words.width - (box.x + box.width))).toBeLessThanOrEqual(1);
    expect(await brokenWords(row.locator('.light-block__body'))).toEqual([]);
  } else {
    expect(Math.abs(refill.x + refill.width - (box.x + box.width))).toBeLessThanOrEqual(1);
    expect(refill.x - (words.x + words.width)).toBeGreaterThanOrEqual(7.5);
    expect(refill.y < words.y + words.height && words.y < refill.y + refill.height).toBe(true);
  }
  expect(Math.min(refill.width, refill.height)).toBeGreaterThanOrEqual(43.5);
  const icon = await boxOf(button.locator('svg'));
  const word = await boxOf(button.locator('span'));
  expect(icon.x + icon.width).toBeLessThanOrEqual(word.x + 0.5);
  expect((await boxOf(light)).y + (await boxOf(light)).height).toBeLessThanOrEqual(box.y + box.height + 0.5);
  return under ? 'under' : 'beside';
}

for (const size of SIZES) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`${size.name} (${size.width} px), ${scheme}`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme });

      test(`lit: the ring is the tap, no Keep lit, Refill ${size.width === 375 ? 'beside' : 'under'} the name`, async ({ page }) => {
        const { atHand, light } = await openPlayer(page, '1');
        await ringTarget(light, 'Put out Storm lantern', 'Storm lantern');
        await expect(light.getByRole('switch')).toHaveCount(0);
        await expect(light.getByText('Keep lit')).toHaveCount(0);
        // Beside the name on a phone; under it in a tablet's half-column tile.
        expect(await litRefill(light)).toBe(size.width === 375 ? 'beside' : 'under');
        await noSidewaysScroll(page);
        await atHand.screenshot({ path: `test-results/layout-screens/1132-light-lit-${size.width}-${scheme}.png` });
        if (size.width === 1180) {
          const column = await boxOf(atHand);
          test.info().annotations.push({ type: 'Light tile at 1180', description: `${Math.round(column.width)} px` });
          console.log(`The light tile at 1180 px: ${Math.round(column.width)} px wide`);
        }
      });

      test('not lit, one light: the ring over "Light" is the same target, and no switch', async ({ page }) => {
        const { light } = await openPlayer(page, 'unlit');
        await ringTarget(light, 'Light Storm lantern', 'Storm lantern');
        await expect(light.getByText('Not lit. 4 turns left. 3 refills left')).toBeVisible();
        await expect(light.getByRole('switch')).toHaveCount(0);
        await noSidewaysScroll(page);
      });

      test('burnt out: the ring a picture; Refill and Light another one group, one width, 8 px apart', async ({ page }) => {
        const { atHand, light } = await openPlayer(page, 'burnt');
        await expect(light.getByRole('img', { name: 'Storm lantern, burnt out' })).toBeVisible();
        await expect(light.getByRole('button', { name: /^(Put out|Light) Storm lantern/ })).toHaveCount(0);
        await expect(light.getByText('Burnt out. 3 refills left')).toBeVisible();
        const refill = await boxOf(light.getByRole('button', { name: 'Refill' }));
        const another = await boxOf(light.getByRole('button', { name: 'Light another' }));
        expect(Math.abs(refill.width - another.width)).toBeLessThanOrEqual(0.5);
        // One button group (la-4, #1121): one height, each icon left of its word; side by side 8 px apart, or, where the
        // tile is too narrow for both (the tablets' half-column tile), the group's list: one under the other, 8 px apart.
        expect(Math.abs(refill.height - another.height)).toBeLessThanOrEqual(0.5);
        const list = await light.locator('.button-group--list').count();
        test.info().annotations.push({ type: 'Burnt-out group', description: list ? 'list' : 'row' });
        if (list) {
          expect(Math.abs(refill.x - another.x)).toBeLessThanOrEqual(0.5);
          expect(another.y - (refill.y + refill.height)).toBeGreaterThanOrEqual(7.5);
        } else {
          expect(Math.abs(refill.y - another.y)).toBeLessThanOrEqual(0.5);
          expect(another.x - (refill.x + refill.width)).toBeGreaterThanOrEqual(7.5);
        }
        for (const b of [refill, another]) expect(Math.min(b.width, b.height)).toBeGreaterThanOrEqual(43.5);
        for (const name of ['Refill', 'Light another']) {
          const button = light.getByRole('button', { name });
          expect((await boxOf(button.locator('svg'))).x + (await boxOf(button.locator('svg'))).width).toBeLessThanOrEqual((await boxOf(button.locator('span'))).x + 0.5);
        }
        const block = await boxOf(light);
        expect(Math.abs(another.x + another.width - (block.x + block.width))).toBeLessThanOrEqual(1);
        await noSidewaysScroll(page);
        await atHand.screenshot({ path: `test-results/layout-screens/1132-light-burnt-${size.width}-${scheme}.png` });
      });

      test('burnt out with only its oil: Refill alone, its own width, at the right edge, icon left of its word', async ({ page }) => {
        const { light } = await openPlayer(page, 'burntrefill');
        await expect(light.getByRole('img', { name: 'Storm lantern, burnt out' })).toBeVisible();
        await expect(light.getByRole('button', { name: 'Light another' })).toHaveCount(0);
        const button = light.getByRole('button', { name: 'Refill' });
        const refill = await boxOf(button);
        const block = await boxOf(light);
        // One alone keeps its own width at the right (frames 35E2, 68-F2), never the row's whole width.
        expect(Math.abs(refill.x + refill.width - (block.x + block.width))).toBeLessThanOrEqual(1);
        expect(refill.width).toBeLessThan(block.width / 2);
        expect(Math.min(refill.width, refill.height)).toBeGreaterThanOrEqual(43.5);
        expect((await boxOf(button.locator('svg'))).x + (await boxOf(button.locator('svg'))).width).toBeLessThanOrEqual((await boxOf(button.locator('span'))).x + 0.5);
        await noSidewaysScroll(page);
      });

      test('burnt out with nothing left: the words alone, no button', async ({ page }) => {
        const { light } = await openPlayer(page, 'burntnone');
        await expect(light.getByRole('img', { name: 'Reed torch, burnt out' })).toBeVisible();
        await expect(light.getByText('Burnt out. No reed torches left')).toBeVisible();
        await expect(light.getByRole('button')).toHaveCount(0);
        await noSidewaysScroll(page);
      });

      test('a long name with 999 turns and refills wraps beside the ring, which keeps its column', async ({ page }) => {
        const { light } = await openPlayer(page, 'longlight');
        const ring = await ringTarget(light, 'Put out Hooded lantern of the drowned bell', 'Hooded lantern of the drowned bell');
        const words = light.getByText('Lit, 999 turns left. 999 refills left');
        await expect(words).toBeVisible();
        const body = await boxOf(light.locator('.light-block__body'));
        expect(body.x).toBeGreaterThanOrEqual(ring.x + ring.width);
        const block = await boxOf(light);
        expect(body.x + body.width).toBeLessThanOrEqual(block.x + block.width + 0.5);
        await noSidewaysScroll(page);
      });

      test("couldn't be read: the words and Try again in the light's place, its tile, no heading (⚑ 6, B)", async ({ page }) => {
        const { atHand, light } = await openGmView(page, '1&light=error');
        const alert = light.getByRole('alert');
        await expect(alert).toHaveText("Couldn't load the light. Check your connection and try again.");
        await expect(page.getByRole('heading', { name: 'Light', exact: true })).toHaveCount(0);
        // Above At hand's item rows (79-11), inside the tile.
        const knife = await boxOf(page.getByRole('region', { name: 'At hand' }).getByRole('button', { name: /^Eel knife/ }).first());
        const words = await boxOf(alert);
        expect(knife.y).toBeGreaterThanOrEqual(words.y + words.height);
        const retry = await boxOf(light.getByRole('button', { name: 'Try again' }));
        expect(retry.height).toBeGreaterThanOrEqual(43.5);
        const column = await boxOf(atHand);
        for (const b of [words, retry]) expect(b.x + b.width).toBeLessThanOrEqual(column.x + column.width + 0.5);
        await noSidewaysScroll(page);
      });

      test("couldn't be read, nothing else at hand: the error alone in the light's tile, no At hand", async ({ page }) => {
        const { light } = await openGmView(page, 'bare&light=error');
        await expect(page.getByRole('region', { name: 'At hand' })).toHaveCount(0);
        await expect(light.getByRole('button', { name: 'Try again' })).toBeVisible();
        await noSidewaysScroll(page);
      });

      test('several lights: "Light" opens "Which light?", from the foot on a phone, centred on a tablet', async ({ page }) => {
        const { light } = await openPlayer(page, 'several');
        await expect(light.getByText('No light lit')).toBeVisible();
        const ring = await boxOf(light.getByRole('button', { name: 'Light: choose which' }));
        expect(ring.width).toBeGreaterThanOrEqual(71.5);
        expect(ring.height).toBeGreaterThanOrEqual(75.5);
        await light.getByRole('button', { name: 'Light: choose which' }).click();
        const pick = page.getByRole('dialog', { name: 'Which light?' });
        await expect(pick.getByRole('button', { name: /^Storm lantern/ })).toBeVisible();
        await expect(pick.getByRole('button', { name: /^Reed torch ×4/ })).toBeVisible();
        // Let the sheet finish arriving.
        await page.waitForTimeout(400);
        const box = await boxOf(pick);
        if (size.width === 375) expect(Math.abs(box.y + box.height - size.height)).toBeLessThanOrEqual(1);
        else {
          expect(Math.abs(box.x + box.width / 2 - size.width / 2)).toBeLessThanOrEqual(1);
          expect(box.y + box.height).toBeLessThan(size.height - 8);
        }
        await noSidewaysScroll(page);
      });
    });
  }
}

test('at Larger text on a phone, "Put out" stays under the ring, inside its target', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  const { light } = await openPlayer(page, 'longlight', true);
  const tap = light.getByRole('button', { name: /^Put out / });
  const target = await boxOf(tap);
  const mark = await boxOf(tap.locator('.status-ring__mark'));
  const verb = await boxOf(tap.locator('.status-ring-tap__verb'));
  expect(verb.y).toBeGreaterThanOrEqual(mark.y + mark.height);
  expect(verb.x).toBeGreaterThanOrEqual(target.x - 0.5);
  expect(verb.x + verb.width).toBeLessThanOrEqual(target.x + target.width + 0.5);
  expect(verb.y + verb.height).toBeLessThanOrEqual(target.y + target.height + 0.5);
  // Refill still at the light row's right edge, beside the name and its line.
  await litRefill(light);
  await noSidewaysScroll(page);
});
