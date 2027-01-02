// Rules whose book prefers no choice, after the start (#2546; brl-2, brl-5), in a real browser on the layout page.
// Invented names only. Purposes, in plain words:
//   1. Rules for this campaign: a rule left open says nothing of a default or a change, beside one that says both; its
//      ⓘ and its list of choices name no book's default.
//   2. A pack's rules under Setting rules, and the step that adds a pack to a running campaign: the same.
//   Each at 1180 and 375 px, light and dark; the rows in Larger text too. Saves
//   `test-results/layout-screens/2546-<state>-<width>-<scheme>.png`.
import { expect, type Locator, type Page } from '@playwright/test';
import { lookFaults } from '../../scripts/look-check.mjs';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';
import { openTab } from './playerTabs.ts';

const SIZES = [
  { width: 1180, height: 820 },
  { width: 375, height: 812 },
];

async function openRules(page: Page, flag: 'attached' | 'library' | 'messy') {
  await page.goto(`/layout.html?as=gm&leftOpen=${flag}`);
  await page.getByRole('button', { name: /The Drowned Marches/ }).first().click();
  await openTab(page, 'Rules');
  await expect(page.getByRole('button', { name: /^Character fields/ })).toBeVisible();
}

/** Every check of the state, then a picture of this part of the page, with no bar over it. */
async function check(page: Page, state: string, part: Locator) {
  await page.evaluate(() => document.fonts.ready);
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page)).toEqual([]);
  const scheme = await page.evaluate(() => (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'));
  const size = page.viewportSize()!;
  await page.setViewportSize({ width: size.width, height: 3200 });
  await page.evaluate(() => scrollTo(0, 0));
  const box = (await part.boundingBox())!;
  await page.screenshot({ path: `test-results/layout-screens/2546-${state}-${size.width}-${scheme}.png`, clip: { x: 0, y: Math.max(0, box.y - 16), width: size.width, height: box.height + 32 } });
  await page.setViewportSize(size);
}

for (const size of SIZES) {
  for (const colorScheme of ['light', 'dark'] as const) {
    test.describe(`Rules left open (${size.width} px, ${colorScheme})`, () => {
      test.use({ viewport: size, colorScheme });

      // Purpose 1.
      test('no default and no change on Rules for this campaign, nor in the pop-up', async ({ page }) => {
        await openRules(page, 'attached');
        const fold = page.getByRole('button', { name: /^Optional rules: Open River/ });
        await expect(fold).toContainText('4 rules, 1 changed');
        await fold.click();
        const row = (name: string) => page.getByRole('group', { name, exact: true });
        for (const open of ['What fits in the hold', 'Who boards first', 'Losing the current']) await expect(row(open)).not.toContainText(/changed|the book:|default/);
        await expect(row('Reed songs')).toContainText('changed (the book: Off)');
        const faults = (await lookFaults(page, '.campaign-rules__screen')) ?? [];
        expect(faults.filter((fault) => fault.sure && fault.rule !== 'heading not red')).toEqual([]);
        await check(page, 'rules', page.locator('.campaign-rules__group').filter({ has: fold }));
        await row('Who boards first').getByRole('button', { name: 'About Who boards first' }).click();
        const dialog = page.getByRole('dialog', { name: 'Who boards first' });
        await expect(dialog).toContainText('Draw lots');
        await expect(dialog).not.toContainText('default');
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
        await page.screenshot({ path: `test-results/layout-screens/2546-about-${size.width}-${colorScheme}.png` });
      });

      // Purpose 2.
      test("no default in a pack's rules, nor when a pack is added", async ({ page }) => {
        await openRules(page, 'attached');
        await page.locator('.setting-rules__pack').filter({ hasText: 'Open River' }).getByRole('button', { name: 'Optional rules, 1 changed' }).click();
        const listed = page.getByRole('group', { name: 'Optional rules for Open River' });
        await expect(listed.getByRole('listitem')).toHaveText([/Draw lots$/, /Weigh in river stones$/,/The crew finds out later$/, /On, changed from default$/]);
        await check(page, 'pack', listed);
        await openRules(page, 'library');
        await page.getByRole('button', { name: 'From your library', exact: true }).click();
        await page.getByRole('button', { name: 'Add Open River to this campaign' }).click();
        const adding = page.locator('.optional-rules');
        await adding.getByRole('switch', { name: 'Reed songs' }).click();
        await expect(adding.getByRole('group', { name: 'Reed songs', exact: true })).toContainText('changed (the book: Off)');
        await adding.getByRole('switch', { name: 'Reed songs' }).click();
        await expect(adding.getByRole('group', { name: 'Who boards first', exact: true })).not.toContainText(/changed|the book:|default/i);
        await adding.getByRole('button', { name: 'Draw lots' }).click();
        await expect(adding).toContainText('All defaults');
        await check(page, 'adding', adding);
      });
    });
  }

  test.describe(`Rules left open in Larger text (${size.width} px)`, () => {
    test.use({ viewport: size, colorScheme: 'light' });

    // Purposes 1 and 2, with the letters larger: nothing is cut and nothing scrolls sideways.
    test('the rows and the step that adds a pack hold their words', async ({ page }) => {
      await page.addInitScript(() => localStorage.setItem('grimoire.textSize', 'larger'));
      await openRules(page, 'attached');
      await page.getByRole('button', { name: /^Optional rules: Open River/ }).click();
      expect(await layoutProblems(page)).toEqual([]);
      await openRules(page, 'messy');
      await page.getByRole('button', { name: 'From your library', exact: true }).click();
      await page.getByRole('button', { name: 'Add Open River to this campaign' }).click();
      await check(page, 'adding-messy-larger', page.locator('.optional-rules'));
    });
  });
}
