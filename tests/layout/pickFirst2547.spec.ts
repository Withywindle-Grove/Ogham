// "Pick before you start" on New campaign's last step (docs/specs/pick-before-start.md, PB2, ticket #2547; page 107,
// frames 107-1 and 107-S1, approved 2026-12-29), in a real browser on the layout page. Invented packs only. Purposes, in
// plain words:
//   1. Nothing picked: the group's tile has the red edge and the glow, no choice is lit, and the line above the three
//      equal buttons counts what is left.
//   2. One picked, then Create campaign: the pop-up counts and names the rest.
//   3. All picked: the edge and the glow are gone and the line is as before.
//   4. A topic that two packs share, with nothing picked; many open rules with long names and one of six choices.
//   5. Help me choose, and the words behind the ⓘ of Create campaign now.
//   Each at 1180 and 375 px, light and dark; 1 and 4 in Larger text too. Saves
//   `test-results/layout-screens/2547-<state>-<width>-<scheme>.png`.
import { expect, type Page } from '@playwright/test';
import { lookFaults } from '../../scripts/look-check.mjs';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

const SIZES = [
  { width: 1180, height: 820 },
  { width: 375, height: 812 },
];

async function toPacks(page: Page, kind: 'library' | 'messy', ...packs: string[]) {
  await page.goto(`/layout.html?as=gm&leftOpen=${kind}`);
  await page.getByRole('button', { name: '+ Start a new campaign (as GM)' }).click();
  await page.getByLabel('Campaign name').fill('The Heron Road');
  await page.getByRole('button', { name: 'Next: setting rules' }).click();
  for (const name of packs) await page.getByRole('checkbox', { name: `Pick ${name}` }).click();
}
async function toRules(page: Page, kind: 'library' | 'messy', ...packs: string[]) {
  await toPacks(page, kind, ...packs);
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Optional rules' })).toBeVisible();
}
const group = (page: Page) => page.getByRole('region', { name: 'Pick before you start' });
const hint = (page: Page) => page.getByRole('status', { name: 'Step status' });
const glow = (page: Page) => group(page).locator('.tile-surface').evaluate((el) => ({ edge: getComputedStyle(el).boxShadow.includes('inset'), glow: getComputedStyle(el, '::after').content !== 'none' }));

/** Every check of a drawn state, then its picture: the whole page, or the open pop-up over the page. */
async function check(page: Page, state: string, whole = true) {
  await page.evaluate(() => document.fonts.ready);
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page)).toEqual([]);
  // As drawn, and taken for faults: a pack's name on its fold, and a choice that is a row of the tile (gmRules2509).
  const faults = ((await lookFaults(page, (await page.locator('.dialog').count()) > 0 ? '.dialog' : '.new-campaign')) ?? []).filter((fault) => fault.sure);
  expect(faults.filter((fault) => !fault.what.startsWith('h2.rule-group__head') && !(fault.rule === 'square button' && /River|Delta/.test(fault.what)))).toEqual([]);
  const scheme = await page.evaluate(() => (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'));
  const size = page.viewportSize()!;
  if (whole) {
    const height = await page.evaluate(() => Math.ceil(document.documentElement.scrollHeight));
    await page.setViewportSize({ width: size.width, height: Math.min(4000, Math.max(size.height, height)) });
    await page.evaluate(() => scrollTo(0, 0));
  }
  await page.screenshot({ path: `test-results/layout-screens/2547-${state}-${size.width}-${scheme}.png` });
  await page.setViewportSize(size);
}

for (const size of SIZES) {
  for (const colorScheme of ['light', 'dark'] as const) {
    test.describe(`Pick before you start, ${size.width} px, ${colorScheme}`, () => {
      test.use({ viewport: size, colorScheme });

      // Purposes 1, 2 and 3.
      test('nothing picked, one picked and a tap on Create campaign, all picked', async ({ page }) => {
        await toRules(page, 'library', 'Open River');
        await expect(hint(page)).toHaveText('3 still to pick');
        expect(await glow(page)).toEqual({ edge: true, glow: true });
        await expect(group(page).locator('[aria-pressed="true"]')).toHaveCount(0);
        await check(page, 'none');
        await group(page).getByRole('button', { name: 'Stones' }).click();
        // The whole step in the window, as 107-S1 draws it, before the tap: a change of size closes the pop-up.
        await page.setViewportSize({ width: size.width, height: await page.evaluate(() => Math.max(innerHeight, Math.ceil(document.documentElement.scrollHeight))) });
        await page.getByRole('button', { name: 'Create campaign' }).click();
        await expect(page.locator('.button-tip')).toContainText('Pick 2 more rules');
        await expect(page.locator('.button-tip')).toBeFocused();
        await check(page, 'tapped', false);
        await page.keyboard.press('Escape');
        await expect(page.getByRole('button', { name: 'Create campaign' })).toBeFocused();
        await group(page).getByRole('button', { name: 'Draw lots' }).click();
        await group(page).getByRole('button', { name: 'Told' }).click();
        await expect(hint(page)).toHaveText('No rules changed');
        expect(await glow(page)).toEqual({ edge: false, glow: false });
        await check(page, 'all');
      });

      // Purpose 4.
      test('a shared topic with nothing picked', async ({ page }) => {
        await toRules(page, 'library', 'Delta', 'Open River');
        await expect(page.getByRole('button', { name: 'Hold, nothing picked yet' })).toBeVisible();
        await expect(page.locator('.rule-key [aria-pressed="true"]')).toHaveCount(0);
        await check(page, 'shared');
      });

      // Purpose 4.
      test('many open rules, long names, six choices', async ({ page }) => {
        await toRules(page, 'messy', 'Open River');
        await expect(hint(page)).toHaveText('12 still to pick');
        await check(page, 'messy');
        await group(page).getByRole('button', { name: /^Reading the river/ }).click();
        await expect(page.locator('.dialog')).toBeVisible();
        await check(page, 'six-choices', false);
      });

      // Purpose 5.
      test('the new words of the help', async ({ page }) => {
        await toPacks(page, 'library', 'Open River');
        await page.getByRole('button', { name: 'About Create campaign now' }).click();
        await check(page, 'now', false);
        await page.keyboard.press('Escape');
        await page.getByRole('button', { name: 'Next', exact: true }).click();
        await page.getByRole('button', { name: 'Help me choose' }).click();
        await check(page, 'help');
      });
    });
  }

  test.describe(`Pick before you start in Larger text (${size.width} px)`, () => {
    test.use({ viewport: size });

    // Purposes 1 and 4, with the letters larger: nothing is cut and nothing scrolls sideways.
    test('the group, and many open rules', async ({ page }) => {
      await page.addInitScript(() => localStorage.setItem('grimoire.textSize', 'larger'));
      await toRules(page, 'library', 'Open River');
      await check(page, 'larger');
      await toRules(page, 'messy', 'Open River');
      await check(page, 'messy-larger');
    });
  });
}
