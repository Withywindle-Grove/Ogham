// Who they are in the standard look (#2399; page 106, frame 106-3, approved 2026-12-28), in a real browser on the
// creation world (?as=new&creation=full). What it checks, in plain words:
//   * the fields stand in raised tiles 12 px apart: on a tablet the hit points right of the starting level and the
//     backstory right of the first own field, on a phone one under the other;
//   * Roll for a name and Add a portrait have one height and one width, beside the name on a tablet, under it on a phone;
//   * three alignments stand three in a row on a tablet, two in a row on one held upright, each name on one line;
//     two or five stand in two columns, and one in a row on a phone;
//   * Derived values open: no box in the tile, and each name to tap is at least 44 px each way;
//   * the states 106 does not draw (a portrait added, a weak roll, a refused number, many own fields) and long names
//     with Larger text: no control under 44 px, no word cut, nothing past the side.
// It saves pictures in test-results/layout-screens. Every name is invented (hard rule 2).
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, allOf, layoutProblems } from './checks.ts';
import { wrapProblems } from './wrapChecks.ts';

const VIEWS = [
  { width: 1180, height: 820, scheme: 'light' },
  { width: 1180, height: 820, scheme: 'dark' },
  { width: 820, height: 1180, scheme: 'light' },
  { width: 375, height: 812, scheme: 'light' },
  { width: 375, height: 812, scheme: 'dark' },
] as const;

// The harness runs in Node, whose types the project does not install (hard rule 9).
declare const Buffer: { from(text: string, encoding: 'base64'): never };

/** One black pixel, as a picture chosen on the device. */
const PICTURE = { name: 'wren.png', mimeType: 'image/png', buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGNgYGD4DwABBAEAX+XDSwAAAABJRU5ErkJggg==', 'base64') };

const tap = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: true }).click();
const pick = (page: Page, name: string) => page.getByRole('checkbox', { name: `Pick ${name}`, exact: true }).click();
const h1 = (page: Page) => page.getByRole('heading', { level: 1 }).first();
const box = async (at: Locator) => (await at.boundingBox())!;
const tile = (page: Page, field: string) => page.locator('.who-tile', { has: page.getByLabel(field, { exact: true }) });

/** Guided creation on Who they are: a stone kin (a Reed Witch, unless told) with Grit 13, so the hit points have a sum. */
async function toWho(page: Page, kept: Record<string, string>, query = '', klass = 'Reed Witch') {
  await page.addInitScript((all) => Object.entries(all).forEach(([key, value]) => localStorage.setItem(`grimoire.${key}`, value)), kept);
  await page.goto(`/layout.html?as=new&creation=full${query}`);
  await page.getByRole('button', { name: /The Fen Census/ }).click();
  await tap(page, 'Create your character');
  await page.getByRole('button', { name: /^Guided/ }).click();
  await pick(page, 'Kindred, then calling');
  await tap(page, 'Next');
  for (const [name, value] of [['Lore', '13'], ['Wit', '10'], ['Grit', '13']] as const) await page.getByLabel(name, { exact: true }).fill(value);
  await tap(page, 'Next');
  await pick(page, 'Stone kin');
  await pick(page, klass);
  if (klass === 'Reed Witch') {
    await expect(h1(page)).toHaveText('Patron');
    await tap(page, 'Decide later');
  }
  await expect(h1(page)).toHaveText('Adjust scores');
  await tap(page, 'Next');
  await expect(h1(page)).toHaveText('Who they are');
  await page.getByLabel('Name', { exact: true }).fill('Tam');
  await page.evaluate(() => document.fonts.ready);
}

async function checked(page: Page, name: string) {
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await page.screenshot({ path: `test-results/layout-screens/${name}.png`, fullPage: true });
  expect(await wrapProblems(page)).toEqual([]);
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page)).toEqual([]);
}

/** `b` stands 12 px right of `a` at the same height (a tablet), or 12 px under it (a phone). */
async function nextTo(a: Locator, b: Locator, wide: boolean) {
  const [one, two] = [await box(a), await box(b)];
  if (wide) {
    expect(two.x - (one.x + one.width)).toBeCloseTo(12, 0);
    expect([two.y, Math.round(two.height), Math.round(two.width)]).toEqual([one.y, Math.round(one.height), Math.round(one.width)]);
  } else {
    expect(two.x).toBe(one.x);
    expect(two.y - (one.y + one.height)).toBeCloseTo(12, 0);
  }
}

/** How many of the alignments stand in the first row. */
const inFirstRow = (page: Page) =>
  page.getByRole('group', { name: 'Leaning' }).locator('.pick-row').evaluateAll((els) => {
    const tops = els.map((el) => Math.round(el.getBoundingClientRect().top));
    return tops.filter((top) => top === tops[0]).length;
  });

for (const { width, height, scheme } of VIEWS) {
  const wide = width > 600;
  // Purpose: the step as 106-3 draws it, each part measured, then with Derived values open.
  test(`Who they are at ${width} (${scheme})`, async ({ page }) => {
    test.slow();
    await page.setViewportSize({ width, height });
    await toWho(page, { theme: scheme });
    await pick(page, 'Reed');

    for (const at of await allOf(page.locator('.who-step .tile-surface:not(.pick-row--picked)'), { atLeast: 6 })) expect(await at.evaluate((el) => getComputedStyle(el).boxShadow !== 'none')).toBe(true);
    await nextTo(page.getByRole('group', { name: 'Starting level', exact: true }).first(), page.getByRole('group', { name: 'Hit points', exact: true }), wide);
    await nextTo(tile(page, 'Motto'), tile(page, 'Backstory (optional)'), wide);
    expect((await box(page.getByLabel('Backstory (optional)', { exact: true }))).height).toBe(88);
    await expect(page.getByRole('heading', { name: 'Who they are' })).toHaveCount(1);
    // Three where each has room for its name beside Picked; a tablet held upright has two in a row.
    expect(await inFirstRow(page)).toBe(width === 1180 ? 3 : wide ? 2 : 1);
    const lines = await page.getByRole('group', { name: 'Leaning' }).locator('.pick-row__name').evaluateAll((els) =>
      els.map((el) => {
        const range = document.createRange();
        range.selectNodeContents(document.createTreeWalker(el, NodeFilter.SHOW_TEXT).nextNode()!);
        return range.getClientRects().length;
      }),
    );
    expect(lines).toEqual([1, 1, 1]);

    const [name, roll, portrait] = [await box(page.getByLabel('Name', { exact: true })), await box(page.getByRole('button', { name: 'Roll for a name' })), await box(page.getByText('Add a portrait', { exact: true }))];
    expect([Math.round(portrait.width), portrait.height]).toEqual([Math.round(roll.width), roll.height]);
    if (width === 1180) expect([roll.y, portrait.y, roll.height]).toEqual([name.y, name.y, name.height]);
    else expect(roll.y).toBeGreaterThanOrEqual(name.y + name.height + 8);
    await checked(page, `106-3-who-${width}-${scheme}`);

    await page.getByText('Derived values', { exact: true }).click();
    const names = page.locator('.derived-fields__label');
    for (const at of await allOf(names, { atLeast: 6 })) {
      const size = await box(at);
      expect(Math.min(size.width, size.height)).toBeGreaterThanOrEqual(44);
    }
    expect(await page.locator('.derived-fields__row').first().evaluate((el) => [getComputedStyle(el).borderTopWidth, getComputedStyle(el).backgroundColor])).toEqual(['0px', 'rgba(0, 0, 0, 0)']);
    await checked(page, `106-3-who-derived-${width}-${scheme}`);
  });
}

for (const { width, height, scheme } of VIEWS.filter((v) => v.width !== 820)) {
  const wide = width > 600;
  // Purpose: the states page 106 names but does not draw keep their words and controls: a portrait added, with Change
  // and Remove, and Remove brings the button back; a number the die can't make; a weak roll's note.
  test(`states of Who they are at ${width} (${scheme})`, async ({ page }) => {
    test.slow();
    await page.setViewportSize({ width, height });
    await toWho(page, { theme: scheme }, '&secondWind=1');
    await page.getByLabel('Add a portrait', { exact: true }).setInputFiles(PICTURE);
    await expect(page.getByText('Change portrait')).toBeVisible();
    await expect(page.getByText('Add a portrait')).toHaveCount(0);
    const [name, change] = [await box(tile(page, 'Name')), await box(page.getByText('Change portrait'))];
    expect(change.y + change.height).toBeLessThanOrEqual(name.y + name.height);
    const remove = await box(page.getByRole('button', { name: 'Remove portrait' }));
    expect([Math.round(remove.width), remove.height]).toEqual([Math.round(change.width), change.height]);
    await checked(page, `106-nd-portrait-${width}-${scheme}`);
    await tap(page, 'Remove portrait');
    await expect(page.getByLabel('Add a portrait', { exact: true })).toHaveCount(1);

    await page.getByRole('textbox', { name: 'Hit points' }).fill('1');
    await expect(page.getByRole('group', { name: 'Weak roll' }).getByRole('button')).toHaveText(['Roll again', 'Keep it']);
    // As far under the hit points as the tiles are from each other.
    const [hp, weak] = [await box(page.getByRole('group', { name: 'Hit points', exact: true })), await box(page.getByRole('group', { name: 'Weak roll' }))];
    expect(weak.y - (hp.y + hp.height)).toBeCloseTo(12, 0);
    await checked(page, `106-nd-hp-weak-${width}-${scheme}`);

    await page.getByRole('textbox', { name: 'Hit points' }).fill('99');
    await pick(page, 'Reed');
    // Refused in the error line's grey band, inside the tile.
    const refused = page.getByRole('group', { name: 'Hit points', exact: true }).getByRole('alert');
    await expect(refused).toContainText('1d4 gives 1–4');
    expect(await refused.evaluate((el) => getComputedStyle(el).borderLeftWidth)).toBe('4px');
    await checked(page, `106-nd-hp-refused-${width}-${scheme}`);
  });

  // Purpose: two or five alignments stand in two columns on a tablet, one in a row on a phone.
  test(`two and five alignments, and many own fields, at ${width} (${scheme})`, async ({ page }) => {
    test.slow();
    await page.setViewportSize({ width, height });
    await toWho(page, { theme: scheme }, '&leanings=2');
    expect(await inFirstRow(page)).toBe(wide ? 2 : 1);
    await checked(page, `106-nd-two-leanings-${width}-${scheme}`);
    // Five, with one more own field of each kind: the group "Body" keeps its heading, and a tile alone in its row takes
    // the whole of it.
    await toWho(page, {}, '&leanings=5&ownFields=1');
    expect(await inFirstRow(page)).toBe(wide ? 2 : 1);
    await expect(page.getByRole('heading', { name: 'Body', level: 2 })).toBeVisible();
    await nextTo(tile(page, 'Motto'), tile(page, 'Backstory (optional)'), wide);
    // A choice drawn as one pill has its name at the height of the tile beside it.
    const name = (text: string) => page.locator('.who-tile .small-name', { hasText: text });
    if (wide) expect((await box(name('Hand'))).y).toBe((await box(name('Marks and scars'))).y);
    await checked(page, `106-nd-five-leanings-${width}-${scheme}`);
  });

  // Purpose: a leaning closed to the class stays in its fold with its reason, the two open ones in two columns; a field
  // rolled on a table keeps its roll line and its fold, and a pick there leaves only the leaning it sets.
  test(`closed alignments and a field from a table at ${width} (${scheme})`, async ({ page }) => {
    test.slow();
    await page.setViewportSize({ width, height });
    await toWho(page, { theme: scheme }, '&liege=1', 'Marsh Chaplain');
    await page.getByText("1 more needs the GM's approval").click();
    await expect(page.getByText('Not open to marsh chaplain')).toBeVisible();
    expect(await inFirstRow(page)).toBe(wide ? 2 : 1);
    // Two names in one row are level, with a line under one of them only.
    if (wide) {
      const tops = await page.getByRole('group', { name: 'Leaning' }).locator('.pick-row__name').evaluateAll((els) => els.slice(0, 2).map((el) => el.getBoundingClientRect().top));
      expect(tops[1]).toBeCloseTo(tops[0]!, 0);
    }
    const lodge = page.getByRole('group', { name: 'Lodge', exact: true });
    await lodge.getByText('3 to choose from').click();
    await checked(page, `106-nd-closed-and-table-${width}-${scheme}`);
    await pick(page, 'The Reed Moot');
    await expect(page.getByRole('group', { name: 'Leaning' }).locator('.pick-row')).toHaveCount(1);
    await checked(page, `106-nd-table-picked-${width}-${scheme}`);
  });
}

// Purpose: long names and Larger text cut no word and take no control under 44 px.
for (const width of [1180, 820, 375]) {
  test(`long names and Larger text on Who they are at ${width}`, async ({ page }) => {
    test.slow();
    await page.setViewportSize({ width, height: 820 });
    await toWho(page, { textSize: 'larger' }, '&ownFields=1');
    await page.getByLabel('Name', { exact: true }).fill('Tamsin of the Lower Causeway and the Nine Drowned Bells');
    await page.getByText('Derived values', { exact: true }).click();
    await page.locator('.pick-row__name').evaluateAll((els) => {
      els[0]!.firstChild!.textContent = 'Lantern-keeper of the drowned abbey';
    });
    await checked(page, `106-3-long-${width}`);
  });
}
