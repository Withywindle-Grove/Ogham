// Scores and Adjust scores in the standard look (#2398; page 106, frames 106-2a and 106-2b, approved 2026-12-28), in a
// real browser on the creation world (?as=new&creation=full). What it checks, in plain words:
//   * six raised tiles with no edge, 12 px apart: three in a row on a tablet, one in a row on a phone;
//   * the ⓘ stands right after the name it opens, on the same line; on a phone the longest name of the sample pack keeps
//     one row with its − and +, whose number box is 56 px wide;
//   * the prime has the word alone, no edge and no box; a score with no trade stands on the tile, not on a white patch;
//   * Help me choose opens a raised tile: the experience table in it has no grey box round it;
//   * the states 106 does not draw (a weak roll, a score under the floor, a refused number) and long names with Larger
//     text: no control under 44 px, no word cut, nothing past the side.
// It saves pictures in test-results/layout-screens. Every name is invented (hard rule 2).
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';
import { wrapProblems } from './wrapChecks.ts';

const VIEWS = [
  { width: 1180, height: 820, scheme: 'light', columns: 3 },
  { width: 1180, height: 820, scheme: 'dark', columns: 3 },
  { width: 820, height: 1180, scheme: 'light', columns: 3 },
  { width: 375, height: 812, scheme: 'light', columns: 1 },
  { width: 375, height: 812, scheme: 'dark', columns: 1 },
] as const;

const tap = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: true }).click();
const pick = (page: Page, name: string) => page.getByRole('checkbox', { name: `Pick ${name}`, exact: true }).click();
const h1 = (page: Page) => page.getByRole('heading', { level: 1 }).first();
const tile = (page: Page, name: string) => page.getByRole('group', { name: `${name} score`, exact: true });
const box = async (at: Locator) => (await at.boundingBox())!;

/** Guided creation on its Scores step, with what the device keeps set first. */
async function toScores(page: Page, kept: Record<string, string>, query = '') {
  await page.addInitScript((all) => Object.entries(all).forEach(([key, value]) => localStorage.setItem(`grimoire.${key}`, value)), kept);
  await page.goto(`/layout.html?as=new&creation=full${query}`);
  await page.getByRole('button', { name: /The Fen Census/ }).click();
  await tap(page, 'Create your character');
  await page.getByRole('button', { name: /^Guided/ }).click();
  await pick(page, 'Kindred, then calling');
  await tap(page, 'Next');
  await expect(h1(page)).toHaveText('Scores');
  await page.evaluate(() => document.fonts.ready);
}

/** From Scores, with these numbers typed, to Adjust scores: the Reed Witch, whose prime is Lore. */
async function toAdjust(page: Page, typed: Record<string, string>) {
  for (const [name, value] of Object.entries(typed)) await page.getByLabel(name, { exact: true }).fill(value);
  await tap(page, 'Next');
  await pick(page, 'Stone kin');
  await pick(page, 'Reed Witch');
  await expect(h1(page)).toHaveText('Patron');
  await tap(page, 'Decide later');
  await expect(h1(page)).toHaveText('Adjust scores');
}

async function checked(page: Page, name: string) {
  await page.screenshot({ path: `test-results/layout-screens/${name}.png`, fullPage: true });
  expect(await wrapProblems(page)).toEqual([]);
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page)).toEqual([]);
}

/** Each tile's place and look, in the page's order. */
const tiles = (page: Page) =>
  page.locator('.score-tile').evaluateAll((els) =>
    els.map((el) => {
      const [at, look] = [el.getBoundingClientRect(), getComputedStyle(el)];
      return { left: at.left, right: at.right, top: at.top, bottom: at.bottom, edge: look.borderTopWidth, raised: look.boxShadow !== 'none' };
    }),
  );

/** The grid as 106-2 draws it: its columns, 12 px between two tiles, raised tiles with no edge. */
async function drawnTiles(page: Page, columns: number) {
  const all = await tiles(page);
  expect(all).toHaveLength(6);
  expect(all.filter((t) => t.top === all[0]!.top)).toHaveLength(columns);
  for (const t of all) expect([t.edge, t.raised]).toEqual(['0px', true]);
  if (columns > 1) expect(all[1]!.left - all[0]!.right).toBeCloseTo(12, 0);
  expect(all[columns]!.top - all[0]!.bottom).toBeCloseTo(12, 0);
}

/** How far the ⓘ stands after the last letter of its name, and how far off the middle of that line. */
const infoAfterName = (page: Page) =>
  page.locator('.score-tile__label').evaluateAll((els) =>
    els.map((el) => {
      const range = document.createRange();
      range.selectNodeContents(el.firstChild!);
      const last = [...range.getClientRects()].at(-1)!;
      const icon = el.querySelector('.icon')!.getBoundingClientRect();
      return { gap: icon.left - last.right, off: Math.abs(icon.top + icon.height / 2 - (last.top + last.height / 2)) };
    }),
  );

for (const { width, height, scheme, columns } of VIEWS) {
  // Purpose: the two steps as drawn, each measured: the tiles, the ⓘ, the prime, the score with no trade and the help.
  test(`Scores and Adjust scores at ${width} (${scheme})`, async ({ page }) => {
    test.slow();
    await page.setViewportSize({ width, height });
    await toScores(page, { theme: scheme });
    await page.getByLabel('Lore', { exact: true }).fill('13');
    await page.getByLabel('Wit', { exact: true }).fill('10');
    await page.getByLabel('Wit', { exact: true }).blur();
    await drawnTiles(page, columns);
    for (const at of await infoAfterName(page)) {
      expect(at.gap).toBeGreaterThanOrEqual(4);
      expect(at.gap).toBeLessThanOrEqual(12);
      expect(at.off).toBeLessThan(4);
    }
    // An untouched number has a typed one's ink and weight (std-25).
    const ink = (name: string) => page.getByLabel(name, { exact: true }).evaluate((el) => [getComputedStyle(el).color, getComputedStyle(el).fontWeight]);
    expect(await ink('Muscle')).toEqual(await ink('Lore'));
    if (columns === 1) {
      const name = await box(tile(page, 'Nimbleness').locator('.score-tile__label'));
      const pill = await box(tile(page, 'Nimbleness').locator('.stepper'));
      expect(name.x + name.width).toBeLessThanOrEqual(pill.x);
      expect(Math.abs(name.y + name.height / 2 - (pill.y + pill.height / 2))).toBeLessThan(2);
      expect((await box(page.getByLabel('Nimbleness', { exact: true }))).width).toBe(56);
    }
    await checked(page, `106-2a-scores-${width}-${scheme}`);

    await toAdjust(page, {});
    await page.getByRole('button', { name: /^Lower Muscle/ }).click();
    await page.getByRole('button', { name: /^Raise Lore/ }).click();
    await drawnTiles(page, columns);
    const prime = tile(page, 'Lore').getByText('Prime', { exact: true });
    expect(await prime.evaluate((el) => getComputedStyle(el).borderTopWidth)).toBe('0px');
    const bare = tile(page, 'Muscle').locator('.score-tile__now');
    await expect(bare).toHaveText('7');
    expect(await bare.evaluate((el) => getComputedStyle(el).backgroundColor)).toBe('rgba(0, 0, 0, 0)');
    await checked(page, `106-2b-adjust-${width}-${scheme}`);

    await tap(page, 'Help me choose');
    const table = page.getByRole('table', { name: 'Experience by prime score' });
    await expect(table).toBeVisible();
    const help = await page.getByRole('region', { name: 'Help me choose' }).evaluate((el) => [getComputedStyle(el).borderTopWidth, getComputedStyle(el).backgroundColor]);
    const fill = await tile(page, 'Lore').evaluate((el) => getComputedStyle(el).backgroundColor);
    expect(help).toEqual(['0px', fill]);
    // Only the first row makes room for the ✕: the table has the same space at its left and at its right.
    const [panel, inside] = [await box(page.getByRole('region', { name: 'Help me choose' })), await box(table)];
    expect(inside.x - panel.x).toBeCloseTo(panel.x + panel.width - (inside.x + inside.width), 0);
    const close = await box(page.getByRole('button', { name: 'Close help' }));
    expect(close.y + close.height).toBeLessThanOrEqual(inside.y);
    await checked(page, `106-2b-adjust-help-${width}-${scheme}`);
  });
}

for (const { width, height, scheme } of VIEWS.filter((v) => v.width !== 820)) {
  // Purpose: the states page 106 names but does not draw keep their words and controls: a number the setting refuses, a
  // weak roll with its two buttons, and on Adjust a score under the floor, with the sign and no control.
  test(`states of Scores and Adjust scores at ${width} (${scheme})`, async ({ page }) => {
    test.slow();
    await page.setViewportSize({ width, height });
    await toScores(page, { theme: scheme }, '&g1133c=weakRoll');
    const fill = async (value: string) => {
      for (const name of ['Muscle', 'Nimbleness', 'Grit', 'Wit', 'Lore', 'Charm']) await page.getByLabel(name, { exact: true }).fill(value);
    };
    await fill('3');
    const weak = page.getByRole('group', { name: 'Weak roll' });
    await expect(weak).toBeVisible();
    await expect(weak.getByRole('button')).toHaveCount(2);
    // Its two buttons are one size, side by side; the callout stands as far under the tiles as the tiles from each other,
    // or further.
    const [over, keep] = [await box(weak.getByRole('button').first()), await box(weak.getByRole('button').last())];
    expect([keep.y, keep.height, Math.round(keep.width)]).toEqual([over.y, over.height, Math.round(over.width)]);
    expect((await box(weak)).y - (await tiles(page)).at(-1)!.bottom).toBeGreaterThanOrEqual(12);
    await checked(page, `106-nd-weak-roll-${width}-${scheme}`);
    await weak.getByRole('button', { name: 'Keep them' }).click();
    await expect(weak).toHaveCount(0);

    await page.getByLabel('Charm', { exact: true }).fill('99');
    await tap(page, 'Next');
    await expect(page.getByRole('status', { name: 'Step status' })).toContainText('Charm must be');
    await page.keyboard.press('Escape');
    await checked(page, `106-nd-refused-${width}-${scheme}`);

    await fill('9');
    await toAdjust(page, { Lore: '13', Nimbleness: '5' });
    await expect(tile(page, 'Nimbleness')).toContainText("Already under 7: can't be lowered");
    await expect(tile(page, 'Nimbleness').getByRole('button', { name: /^(Lower|Raise)/ })).toHaveCount(0);
    await checked(page, `106-nd-under-floor-${width}-${scheme}`);
  });
}

// Purpose: long names and Larger text cut no word and take no control under 44 px. The names are made long on the page
// itself; the ⓘ stays on the name's last line.
for (const width of [1180, 820, 375]) {
  test(`long score names and Larger text at ${width}`, async ({ page }) => {
    test.slow();
    await page.setViewportSize({ width, height: 820 });
    await toScores(page, { textSize: 'larger' });
    const longNames = () =>
      page.locator('.score-tile__label').evaluateAll((els) => {
        els[0]!.firstChild!.textContent = 'Nimbleness of the long-gone marsh wardens';
        els[4]!.firstChild!.textContent = 'Lanternkeeping of the drowned abbey';
      });
    const onTheLastLine = async () => {
      for (const at of await infoAfterName(page)) expect(at.off).toBeLessThan(4);
    };
    await longNames();
    await onTheLastLine();
    await checked(page, `106-2a-long-${width}`);
    await toAdjust(page, { Lore: '13' });
    await longNames();
    await onTheLastLine();
    // "Prime" beside the long name stays one word on one line.
    expect(await tile(page, 'Lore').getByText('Prime', { exact: true }).evaluate((el) => el.getClientRects().length === 1 && el.getBoundingClientRect().height < 30)).toBe(true);
    await checked(page, `106-2b-long-${width}`);
  });
}
