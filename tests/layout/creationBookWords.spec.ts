// Creation's first step with the book's own words (#2492; std-40; the picture Francis approved on 2026-12-29), in a real
// browser on the creation world (?as=new&creation=full&bookwords=1). What it checks, in plain words:
//   * the title and the line are the book's; each way holds its words, then the app's line under a thin rule;
//   * two ways side by side and one height on a tablet, their app's lines level; one under the other on a phone;
//   * under them a rules tile for each other rule: two across, 12 px apart, pale blue, as high as a tile to pick with its
//     name alone; no icon, no ⓘ; the whole tile opens the book's text, with no button at its foot;
//   * light and dark, with long names and Larger text: no control under 44 px, no word cut.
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
const way = (page: Page, name: string) => page.locator('.pick-row').filter({ has: page.getByRole('checkbox', { name: `Pick ${name}`, exact: true }) });

async function open(page: Page, words: string, theme: string, text: string) {
  await page.addInitScript(
    ([scheme, size]) => {
      localStorage.setItem('grimoire.theme', scheme!);
      if (size === 'larger') localStorage.setItem('grimoire.textSize', size);
    },
    [theme, text],
  );
  await page.goto(`/layout.html?as=new&creation=full&bookwords=${words}`);
  await page.getByRole('button', { name: /The Fen Census/ }).click();
  await page.getByRole('button', { name: 'Create your character', exact: true }).click();
  await page.getByRole('button', { name: /^Guided/ }).click();
  await expect(page.getByRole('list', { name: 'Rules' })).toBeVisible();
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

for (const { width, height, scheme, size } of VIEWS) {
  const at = `${size === 'larger' ? 'larger-' : ''}${width}-${scheme}`;
  // Purpose: the page as approved, one way picked, and a rule opened from its tile.
  test(`the first step in the book's words at ${at}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await open(page, '1', scheme, size);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Two Ways to Begin');
    const first = way(page, 'Kindred, then calling');
    const second = way(page, 'Calling as kindred');
    await second.getByRole('checkbox').click();
    const [a, b] = [await box(first), await box(second)];
    const lines = [await box(first.locator('.pick-row__lines')), await box(second.locator('.pick-row__lines'))] as const;
    const tiles = page.getByRole('list', { name: 'Rules' }).getByRole('button');
    await expect(tiles).toHaveText(['Which Way to Take', 'For and Against']);
    const [one, two] = [await box(tiles.nth(0)), await box(tiles.nth(1))];
    if (width > 600) {
      expect(b.y).toBe(a.y);
      expect(b.height).toBeCloseTo(a.height, 0);
      expect(b.x - a.x - a.width).toBeCloseTo(12, 0);
      expect(two.y).toBe(one.y);
      expect(two.x - one.x - one.width).toBeCloseTo(12, 0);
      expect([one.x, one.width]).toEqual([a.x, a.width]);
      // The shorter way's own line stands at the tile's foot, as the longer one's does.
      expect(b.y + b.height - lines[1].y - lines[1].height).toBeCloseTo(a.y + a.height - lines[0].y - lines[0].height, 0);
    } else {
      expect(b.y - a.y - a.height).toBeCloseTo(12, 0);
      expect(two.y - one.y - one.height).toBeCloseTo(12, 0);
    }
    expect(one.y - Math.max(a.y + a.height, b.y + b.height)).toBeCloseTo(12, 0);
    // The words of a tile start where its name does, 18 px in, on both kinds of tile.
    const starts = await page.evaluate(() =>
      ['.pick-row__name', '.pick-row__words p', '.pick-row__words h3', '.pick-row__lines', '.rules-tile'].map((selector) => {
        const el = document.querySelector(`.creation-step ${selector}`)!;
        const range = document.createRange();
        range.selectNodeContents(document.createTreeWalker(el, NodeFilter.SHOW_TEXT).nextNode()!);
        return Math.round(range.getBoundingClientRect().left - el.closest('.pick-row, .rules-tile')!.getBoundingClientRect().left);
      }),
    );
    expect(starts).toEqual([18, 18, 18, 18, 18]);
    if (size === 'standard') expect(one.height).toBeCloseTo(68, 0);
    const fills = await page.evaluate(() => ['.rules-tile', '.pick-row:not(.pick-row--picked)', '.pick-row--picked'].map((s) => getComputedStyle(document.querySelector(`.creation-step ${s}`)!).backgroundColor));
    expect(new Set(fills).size).toBe(3);
    await expect(page.locator('.rules-tile svg, .pick-rows .info-button')).toHaveCount(0);
    await checked(page, `2492-first-step-${at}`);

    await tiles.nth(0).click();
    const rule = page.getByRole('dialog', { name: 'Which Way to Take' });
    await expect(rule).toContainText('Both ways may sit at one table');
    await expect(rule.getByRole('button')).toHaveCount(1);
    await checked(page, `2492-rule-open-${at}`);
  });
}

for (const { width, height, scheme, size } of VIEWS.filter((v) => v.width !== 820)) {
  const at = `${size === 'larger' ? 'larger-' : ''}${width}-${scheme}`;
  // Purpose: long names on the title, a block and a rule wrap and are never cut, with both optional rules' words shown.
  test(`long names in the book's words at ${at}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await open(page, 'long', scheme, size);
    const tiles = page.getByRole('list', { name: 'Rules' }).getByRole('button');
    await expect(tiles).toHaveCount(3);
    if (width > 600) expect((await box(tiles.nth(1))).height).toBeCloseTo((await box(tiles.nth(0))).height, 0);
    await checked(page, `2492-first-step-long-${at}`);
  });
}
