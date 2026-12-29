// Adjust scores and Who they are with the book's own words (#2500; std-40; the pictures Francis approved on 2026-12-29), in
// a real browser on the creation world (?as=new&creation=full&bookwords=1). What it checks, in plain words:
//   * Adjust scores: the book's rule is one rules tile across the page, 68 px high, 16 px over the scores; a point has
//     the book's small arrow;
//   * Who they are: the chapter's heading is the book's red, its opening line in ink; three alignments stand three across
//     on a tablet, one under the other on a phone, 12 px apart, a name and Pick on each and no icon; under them a rules
//     tile for each other rule, two across, one on a phone;
//   * the name and Pick are two targets, 48 px high and 8 px apart; a tile picked and a rules tile differ in light and dark;
//   * the pop-up holds the book's words, with Pick at its foot across the whole width, in view on a phone;
//   * a refused alignment, two and five alignments, long names and Larger text: no control under 44 px, no word cut.
// It saves pictures in test-results/layout-screens. Every name is invented (hard rule 2).
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';
import { wrapProblems } from './wrapChecks.ts';

const VIEWS = [
  { width: 1180, height: 820, scheme: 'light', size: 'standard' },
  { width: 1180, height: 820, scheme: 'dark', size: 'standard' },
  { width: 820, height: 1180, scheme: 'light', size: 'standard' },
  { width: 375, height: 812, scheme: 'light', size: 'standard' },
  { width: 375, height: 812, scheme: 'dark', size: 'standard' },
  { width: 375, height: 812, scheme: 'light', size: 'larger' },
] as const;

const box = async (at: Locator) => (await at.boundingBox())!;
const h1 = (page: Page) => page.getByRole('heading', { level: 1 }).first();
const tap = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: true }).click();
const pick = (page: Page, name: string) => page.getByRole('checkbox', { name: `Pick ${name}`, exact: true });
const rulesTiles = (page: Page) => page.getByRole('list', { name: 'Rules' }).getByRole('button');
const group = (page: Page) => page.locator('.pick-group--book');

/** Guided creation on Adjust scores, of a Lantern Warden unless told. */
async function toAdjust(page: Page, view: { scheme: string; size: string }, query = '&bookwords=1', klass = 'Lantern Warden') {
  await page.addInitScript(
    ([theme, size]) => {
      localStorage.setItem('grimoire.theme', theme!);
      if (size === 'larger') localStorage.setItem('grimoire.textSize', size);
    },
    [view.scheme, view.size],
  );
  await page.goto(`/layout.html?as=new&creation=full${query}`);
  await page.getByRole('button', { name: /The Fen Census/ }).click();
  await tap(page, 'Create your character');
  await page.getByRole('button', { name: /^Guided/ }).click();
  await pick(page, 'Kindred, then calling').click();
  await tap(page, 'Next');
  for (const [name, value] of [['Muscle', '12'], ['Nimbleness', '10'], ['Grit', '13'], ['Wit', '10'], ['Lore', '13'], ['Charm', '10']] as const) await page.getByLabel(name, { exact: true }).fill(value);
  await tap(page, 'Next');
  await pick(page, 'Stone kin').click();
  await pick(page, klass).click();
  await expect(h1(page)).toHaveText('Adjust scores');
  await page.evaluate(() => document.fonts.ready);
}

async function toWho(...to: Parameters<typeof toAdjust>) {
  await toAdjust(...to);
  await tap(to[0], 'Next');
  await expect(h1(to[0])).toHaveText('Who they are');
}

async function checked(page: Page, name: string) {
  await page.mouse.move(1, 1);
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await page.screenshot({ path: `test-results/layout-screens/${name}.png`, fullPage: true });
  expect(await wrapProblems(page)).toEqual([]);
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page)).toEqual([]);
}

/** The computed colour of a part, and of a token, as the browser writes them. */
const inkOf = (at: Locator) => at.evaluate((el) => getComputedStyle(el).color);
const token = (page: Page, name: string) =>
  page.evaluate((n) => {
    const probe = document.body.appendChild(document.createElement('span'));
    probe.style.color = `var(${n})`;
    const found = getComputedStyle(probe).color;
    probe.remove();
    return found;
  }, name);
const fillOf = (at: Locator) => at.evaluate((el) => getComputedStyle(el).backgroundColor);

for (const view of VIEWS) {
  const { width, height, scheme, size } = view;
  const at = `${size === 'larger' ? 'larger-' : ''}${width}-${scheme}`;
  const wide = width > 600;

  // Purpose: the rule stands in one tile across the page, over the scores, and opens; nothing of it is on the page.
  test(`Adjust scores in the book's words at ${at}`, async ({ page }) => {
    test.slow();
    await page.setViewportSize({ width, height });
    await toAdjust(page, view);
    await expect(rulesTiles(page)).toHaveText(['Trade One Score for Another']);
    const [rule, scores] = [await box(rulesTiles(page).first()), await box(page.locator('.score-tiles').first())];
    expect([Math.round(rule.x), Math.round(rule.width)]).toEqual([Math.round(scores.x), Math.round(scores.width)]);
    if (size === 'standard') expect(rule.height).toBeCloseTo(68, 0);
    await expect(page.locator('.rules-tile svg')).toHaveCount(0);
    await expect(page.getByText('Your prime is')).toHaveCount(0);
    await expect(page.getByText('Grit stays as rolled in these rules, so it isn’t shown here')).toBeVisible();
    // The line stands midway: 16 px from the rule's tile, and 16 from the scores.
    const line = await box(page.getByText('Grit stays as rolled in these rules, so it isn’t shown here'));
    expect(line.y - rule.y - rule.height).toBeCloseTo(16, 0);
    expect(scores.y - line.y - line.height).toBeCloseTo(16, 0);
    await checked(page, `2500-adjust-${at}`);

    await rulesTiles(page).first().click();
    const open = page.getByRole('dialog', { name: 'Trade One Score for Another' });
    await expect(open.getByRole('listitem')).toHaveCount(3);
    // The points have the book's small red arrow, not a round bullet.
    const arrow = await open.getByRole('listitem').first().evaluate((el) => {
      const before = getComputedStyle(el, '::before');
      return { list: getComputedStyle(el).listStyleType, ink: before.backgroundColor, shape: before.clipPath, width: before.width };
    });
    expect(arrow).toEqual({ list: 'none', ink: await token(page, '--book-label'), shape: 'polygon(0px 0px, 100% 50%, 0px 100%)', width: '8px' });
    await expect(open.getByRole('button')).toHaveCount(1);
    await checked(page, `2500-adjust-rule-open-${at}`);
  });

  // Purpose: a class with no rule of its own has no line, and the scores stand 16 px under the rule's tile, as drawn.
  test(`Adjust scores of a class with no kept score of its own at ${at}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await toAdjust(page, view, '&bookwords=1', 'Fen Cantor');
    await expect(page.getByText('as rolled in these rules')).toHaveCount(0);
    const [rule, scores] = [await box(rulesTiles(page).first()), await box(page.locator('.score-tiles').first())];
    expect(scores.y - rule.y - rule.height).toBeCloseTo(16, 0);
    await checked(page, `2500-adjust-no-line-${at}`);
  });

  // Purpose: the alignments as approved, one picked; the name opens the words, and Pick stands at the pop-up's foot.
  test(`the alignments in the book's words at ${at}`, async ({ page }) => {
    test.slow();
    await page.setViewportSize({ width, height });
    await toWho(page, view);
    await pick(page, 'Reed').click();
    const heading = group(page).getByRole('heading', { name: 'Leaning' });
    expect(await inkOf(heading)).toBe(await token(page, '--book-label'));
    const line = group(page).locator('.pick-group__words p');
    await expect(line).toHaveText(/^Everybody in the fens/);
    expect(await inkOf(line)).not.toBe(await inkOf(heading));

    const rows = group(page).locator('.pick-row');
    const [one, two, three] = [await box(rows.nth(0)), await box(rows.nth(1)), await box(rows.nth(2))];
    if (width === 1180) {
      expect([two.y, three.y]).toEqual([one.y, one.y]);
      expect(two.x - one.x - one.width).toBeCloseTo(12, 0);
    } else if (!wide) {
      expect([two.x, three.x]).toEqual([one.x, one.x]);
      expect(two.y - one.y - one.height).toBeCloseTo(12, 0);
    }
    const [first, second] = [await box(rulesTiles(page).nth(0)), await box(rulesTiles(page).nth(1))];
    expect(first.y - (three.y + three.height)).toBeCloseTo(12, 0);
    if (wide) expect([second.y, Math.round(second.x - first.x - first.width)]).toEqual([first.y, 12]);
    else expect(second.y - first.y - first.height).toBeCloseTo(12, 0);

    // The name and Pick: two targets, 8 px apart, with no icon and no line under the name.
    const [name, button] = [await box(rows.nth(0).locator('.pick-row__body')), await box(pick(page, 'Lantern'))];
    expect(Math.min(name.height, button.height)).toBeGreaterThanOrEqual(48);
    expect(button.x - name.x - name.width).toBeGreaterThanOrEqual(8);
    await expect(rows.nth(0).locator('.pick-row__body svg, .pick-row__blurb')).toHaveCount(0);
    expect(new Set([await fillOf(rows.nth(0)), await fillOf(rows.nth(1)), await fillOf(rulesTiles(page).nth(0))]).size).toBe(3);
    await checked(page, `2500-who-${at}`);

    await group(page).getByRole('button', { name: 'Lantern', exact: true }).click();
    const open = page.getByRole('dialog', { name: 'Lantern' });
    await expect(open).toContainText('Lanternwise: Those who lean to the lantern');
    const foot = open.getByRole('button', { name: 'Pick Lantern' });
    await expect(foot).toBeInViewport({ ratio: 1 });
    const [dialog, wideButton] = [await box(open), await box(foot)];
    expect(dialog.width - wideButton.width).toBeLessThanOrEqual(64);
    await checked(page, `2500-who-lantern-open-${at}`);
    await foot.click();
    await expect(pick(page, 'Lantern')).toHaveAttribute('aria-checked', 'true');

    await rulesTiles(page).nth(1).click();
    await expect(page.getByRole('dialog', { name: 'Living by Your Leaning' })).toContainText('The GM watches');
    await checked(page, `2500-who-rule-open-${at}`);
  });
}

for (const view of VIEWS.filter((v) => v.width !== 820 && !(v.width === 375 && v.scheme === 'dark'))) {
  const { width, height, scheme, size } = view;
  const at = `${size === 'larger' ? 'larger-' : ''}${width}-${scheme}`;
  const wide = width > 600;

  // Purpose: an alignment closed to the class keeps its reason on the tile, and its pop-up says the reason, then the words.
  test(`a refused alignment in the book's words at ${at}`, async ({ page }) => {
    test.slow();
    await page.setViewportSize({ width, height });
    await toWho(page, view, '&bookwords=1', 'Marsh Chaplain');
    await page.getByText("1 more needs the GM's approval").click();
    await expect(page.getByText('Not open to marsh chaplain')).toBeVisible();
    await checked(page, `2500-who-refused-${at}`);
    await group(page).getByRole('button', { name: /^Mire/ }).click();
    const open = page.getByRole('dialog', { name: 'Mire' });
    await expect(open).toContainText('Those who lean to the mire let the dark in');
    await expect(open.getByRole('button', { name: 'Ask the GM to allow it' })).toBeInViewport({ ratio: 1 });
    await checked(page, `2500-who-refused-open-${at}`);
  });

  // Purpose: long names wrap and are never cut, on the tiles, the chapter's rules and Adjust scores; two and five
  // alignments stand in two columns on a tablet, and one the chapter does not name still has its tile.
  test(`long names, two and five alignments in the book's words at ${at}`, async ({ page }) => {
    test.slow();
    await page.setViewportSize({ width, height });
    await toAdjust(page, view, '&bookwords=long&leanings=5');
    await checked(page, `2500-adjust-long-${at}`);
    await tap(page, 'Next');
    await group(page).locator('.pick-row__name').evaluateAll((els) => {
      els[0]!.firstChild!.textContent = 'Lantern-keeper of the drowned abbey';
    });
    const inFirstRow = () => group(page).locator('.pick-row').evaluateAll((els) => els.filter((el) => el.getBoundingClientRect().top === els[0]!.getBoundingClientRect().top).length);
    expect(await inFirstRow()).toBe(wide ? 2 : 1);
    await checked(page, `2500-who-long-five-${at}`);
    await toWho(page, view, '&bookwords=1&leanings=2');
    await expect(group(page).locator('.pick-row')).toHaveCount(2);
    expect(await inFirstRow()).toBe(wide ? 2 : 1);
    await checked(page, `2500-who-two-${at}`);
  });
}
