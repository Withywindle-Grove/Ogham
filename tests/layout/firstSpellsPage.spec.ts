// First spells with the book's own words (#2501; std-40; the pictures Francis approved on 2026-12-29), in a real browser on
// the creation world (?as=new&creation=full&spells=<states>; src/testing/firstSpellsPack.ts). What it checks, in plain words:
//   * the class's rule on casting is one rules tile across the page, in place of the app's line; two stand side by side;
//   * each spell is a tile with its name and Pick, three across on a tablet and one under the other on a phone, with no
//     icon and no line; its pop-up has the facts over the book's text, and Pick at the foot, in view on a phone;
//   * what a class gives is a tile that says Given; a kindred's rule stands under "From your kindred";
//   * with only a roll left the foot says nothing: the line over the table does;
//   * twelve spells, a long name and Larger text: no control under 44 px, no word cut.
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
type View = (typeof VIEWS)[number];
const named = ({ width, scheme, size }: View) => `${size === 'larger' ? 'larger-' : ''}${width}-${scheme}`;

const box = async (at: Locator) => (await at.boundingBox())!;
const h1 = (page: Page) => page.getByRole('heading', { level: 1 }).first();
const tap = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: true }).click();
const pick = (page: Page, name: string) => page.getByRole('checkbox', { name: `Pick ${name}`, exact: true });
const rulesTiles = (page: Page) => page.getByRole('list', { name: 'Rules' }).getByRole('button');
const group = (page: Page, name: RegExp) => page.getByRole('group', { name });
const hint = (page: Page) => page.getByRole('status', { name: 'Step status' });

/** Guided creation on the spells step, of a stone kin of this class. */
async function toSpells(page: Page, view: View, states = 'words', klass = 'Reed Witch', title = 'First spells') {
  await page.setViewportSize({ width: view.width, height: view.height });
  await page.addInitScript(
    ([theme, size]) => {
      localStorage.setItem('grimoire.theme', theme!);
      if (size === 'larger') localStorage.setItem('grimoire.textSize', size);
    },
    [view.scheme, view.size],
  );
  await page.goto(`/layout.html?as=new&creation=full&spells=${states}`);
  await page.getByRole('button', { name: /The Fen Census/ }).click();
  await tap(page, 'Create your character');
  await page.getByRole('button', { name: /^Guided/ }).click();
  await pick(page, 'Kindred, then calling').click();
  await tap(page, 'Next');
  for (const [name, value] of [['Muscle', '12'], ['Nimbleness', '10'], ['Grit', '13'], ['Wit', '10'], ['Lore', '13'], ['Charm', '10']] as const) await page.getByLabel(name, { exact: true }).fill(value);
  await tap(page, 'Next');
  await pick(page, 'Stone kin').click();
  await pick(page, klass).click();
  await expect(h1(page)).not.toHaveText('Class');
  // The Reed Witch has a patron, whose pick stays on its step.
  if ((await h1(page).textContent()) === 'Patron') {
    await page.getByRole('checkbox', { name: /^Pick / }).first().click();
    await tap(page, 'Next');
    await expect(h1(page)).toHaveText('Adjust scores');
  }
  await tap(page, 'Next');
  await expect(h1(page)).toHaveText('Who they are');
  await page.getByLabel('Name', { exact: true }).fill('Tam');
  await pick(page, 'Reed').click();
  await tap(page, 'Next');
  await expect(h1(page)).toHaveText(title);
  await page.evaluate(() => document.fonts.ready);
}

async function checked(page: Page, name: string) {
  await page.mouse.move(1, 1);
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await page.screenshot({ path: `test-results/layout-screens/${name}.png`, fullPage: true });
  expect(await wrapProblems(page)).toEqual([]);
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page)).toEqual([]);
}

for (const view of VIEWS) {
  const { width } = view;
  const at = named(view);
  const wide = width > 600;

  // Purpose: the page as approved: the rules tile over the spells, the tiles in their columns, and a spell's pop-up with
  // its facts over its text; Pick in the pop-up picks, and the foot counts.
  test(`First spells in the book's words at ${at}`, async ({ page }) => {
    test.slow();
    await toSpells(page, view);
    await expect(rulesTiles(page)).toHaveText(['Keeping whispers']);
    await expect(page.getByText('The spells you carry out of your training.')).toHaveCount(0);
    const spells = group(page, /^Pick 2/).locator('.pick-row');
    await expect(spells).toHaveCount(3);
    const [rule, one, two, three] = [await box(rulesTiles(page).first()), await box(spells.nth(0)), await box(spells.nth(1)), await box(spells.nth(2))];
    if (width === 1180) {
      expect([two.y, three.y]).toEqual([one.y, one.y]);
      expect(two.x - one.x - one.width).toBeCloseTo(12, 0);
      expect([Math.round(rule.x), Math.round(rule.x + rule.width)]).toEqual([Math.round(one.x), Math.round(three.x + three.width)]);
    } else if (!wide) {
      expect([two.x, three.x]).toEqual([one.x, one.x]);
      expect(two.y - one.y - one.height).toBeCloseTo(12, 0);
    }
    const [name, button] = [await box(spells.nth(0).locator('.pick-row__body')), await box(spells.nth(0).getByRole('checkbox'))];
    expect(Math.min(name.height, button.height)).toBeGreaterThanOrEqual(48);
    expect(button.x - name.x - name.width).toBeGreaterThanOrEqual(8);
    await expect(spells.locator('.pick-row__body svg, .pick-row__blurb')).toHaveCount(0);
    await expect(hint(page)).toHaveText('2 spells, 1 roll and 2 level 0 spells to go');
    await checked(page, `2501-spells-${at}`);

    await rulesTiles(page).first().click();
    const rules = page.getByRole('dialog', { name: 'Keeping whispers' });
    await expect(rules).toContainText('A witch writes each whisper in a book of pressed reeds');
    await expect(rules).not.toContainText('A tower of reeds');
    await expect(rules.getByRole('button')).toHaveCount(1);
    await checked(page, `2501-rule-open-${at}`);
    await page.keyboard.press('Escape');

    await spells.nth(0).getByRole('button', { name: 'Reed whisper', exact: true }).click();
    const open = page.getByRole('dialog', { name: 'Reed whisper' });
    const [fact, words] = [await box(open.getByText('60 ft')), await box(open.getByText('The caster speaks into a reed'))];
    expect(fact.y + fact.height).toBeLessThanOrEqual(words.y);
    const foot = open.getByRole('button', { name: 'Pick Reed whisper' });
    await expect(foot).toBeInViewport({ ratio: 1 });
    expect((await box(open)).width - (await box(foot)).width).toBeLessThanOrEqual(64);
    await checked(page, `2501-spell-open-${at}`);
    await foot.click();
    await expect(pick(page, 'Reed whisper')).toHaveAttribute('aria-checked', 'true');
    await expect(hint(page)).toHaveText('1 spell, 1 roll and 2 level 0 spells to go');

    for (const spell of ['Mire grip', 'Frog chorus', 'Dry boots']) await pick(page, spell).click();
    await expect(hint(page)).toHaveText('');
    await checked(page, `2501-picked-${at}`);
  });

  // Purpose: twelve spells and a long name: no word cut, each tile's Pick in reach, and the long name whole in its pop-up.
  test(`twelve spells and two rules at ${at}`, async ({ page }) => {
    test.slow();
    await toSpells(page, view, 'twelve,two');
    await expect(rulesTiles(page)).toHaveText(['Keeping whispers', 'Whispers and iron']);
    const [first, second] = [await box(rulesTiles(page).nth(0)), await box(rulesTiles(page).nth(1))];
    if (wide) expect([second.y, Math.round(second.x - first.x - first.width)]).toEqual([first.y, 12]);
    else expect(second.y - first.y - first.height).toBeCloseTo(12, 0);
    await expect(group(page, /^Pick 2/).locator('.pick-row')).toHaveCount(11);
    await checked(page, `2501-twelve-${at}`);
    await page.getByRole('button', { name: /^The Whisper That Wakes/ }).click();
    await checked(page, `2501-long-open-${at}`);
  });
}

for (const view of VIEWS.filter((v) => v.width !== 820 && !(v.width === 375 && v.scheme === 'dark'))) {
  const at = named(view);
  const wide = view.width > 600;

  // Purpose: a class that prays reads "always yours" and "8 spells", and each prayer is a tile with Given and no Pick.
  test(`given prayers at ${at}`, async ({ page }) => {
    await toSpells(page, view, 'prays', 'Marsh Chaplain');
    await expect(rulesTiles(page)).toHaveText(['Prayer']);
    const given = group(page, /^From your class\s*, always yours/);
    await expect(given.getByText('Given', { exact: true })).toHaveCount(8);
    await expect(given.getByRole('checkbox')).toHaveCount(0);
    await expect(hint(page)).toHaveText('8 spells');
    const tiles = given.locator('.pick-row');
    const tops = await tiles.evaluateAll((els) => els.map((el) => el.getBoundingClientRect().top));
    expect(tops.filter((y) => y === tops[0])).toHaveLength(wide ? 3 : 1);
    await checked(page, `2501-given-${at}`);
    await tiles.nth(1).getByRole('button').click();
    await expect(page.getByRole('dialog', { name: 'Dry the road' })).toContainText('The whole of what the book says of Dry the road.');
    await checked(page, `2501-given-open-${at}`);
  });

  // Purpose: a class with two tables and a kindred with one: one heading for each, the kindred's rule under its own, and
  // no roll line in the foot.
  test(`a class and a kindred that both roll at ${at}`, async ({ page }) => {
    await toSpells(page, view, 'kindred', 'Fen Cantor', 'Magic');
    await expect(page.locator('.pick-group__title')).toHaveText(['From your class', 'From your kindred']);
    await expect(page.locator('.book-tap-table')).toHaveCount(3);
    await expect(group(page, /^From your kindred$/).getByRole('button', { name: 'Old charms' })).toBeVisible();
    await expect(hint(page)).toHaveText('');
    await checked(page, `2501-kindred-${at}`);
  });

  // Purpose: powers from a list of the class's own are the same tiles, and a class without the mark keeps the app's line.
  test(`powers of the class's own list, without the mark, at ${at}`, async ({ page }) => {
    await toSpells(page, view, 'powers,nomark', 'Lantern Warden', 'Warden lights');
    await expect(rulesTiles(page)).toHaveCount(0);
    await expect(page.getByText('The spells you carry out of your training.')).toBeVisible();
    await expect(group(page, /^Pick 2/).locator('.pick-row')).toHaveCount(4);
    await checked(page, `2501-powers-${at}`);
  });
}
