// A pick's second choice asked under the pick (#2107; 11 G-207; Francis, 2026-12-24, "Build it", on the pictures
// g207-tablet-after and g207-phone-after), in a real browser on the creation world (?as=new&creation=full&foe=1: the
// stone kin pick two backgrounds, and the Causeway mason asks for a kind of foe). What it checks, in plain words:
//   * two takes open two boxes under the picked row, above the next row, each with its label over it;
//   * at 1180 × 820 and 375 × 812, light and dark: the layout and accessibility checks find nothing (44 px targets, no
//     sideways scroll), with the longest foe a box takes; the review says each pick with its foe, and fits too.
// It saves pictures in test-results/layout-screens. Every name is invented (hard rule 2).
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';
import { openNewP1 } from './atTimesLines.ts';
import { P1_FOES } from '../../src/testing/layoutSaveBonuses.ts';

const LONG = 'Drowned wardens of the outermost causeway and their lanterns!'.slice(0, 60);

/** Creation walked to the stone kin's Background step (the steps before it decided later). */
async function backgroundStep(page: Page) {
  await page.goto('/layout.html?as=new&creation=full&foe=1');
  const h1 = page.getByRole('heading', { level: 1 }).first();
  const tap = (name: string) => page.getByRole('button', { name, exact: true }).click();
  await page.getByRole('button', { name: /The Fen Census/ }).click();
  await tap('Create your character');
  await page.getByRole('button', { name: /^Guided/ }).click();
  await page.getByRole('checkbox', { name: 'Pick Kindred, then calling' }).click();
  await tap('Next');
  await page.getByLabel('Wit', { exact: true }).fill('10');
  await page.getByLabel('Lore', { exact: true }).fill('13');
  await tap('Next');
  await page.getByRole('checkbox', { name: 'Pick Stone kin' }).click();
  await expect(h1).toHaveText('Class');
  await page.getByRole('checkbox', { name: 'Pick Reed Witch' }).click();
  await expect(h1).toHaveText('Patron');
  // A patron is needed before the review sends, but not to reach it.
  await tap('Decide later');
  await expect(h1).toHaveText('Adjust scores');
  await tap('Next');
  await expect(h1).toHaveText('Who they are');
  await page.getByLabel('Name', { exact: true }).fill('Wren');
  await page.getByRole('checkbox').first().click();
  await tap('Next');
  await expect(h1).toHaveText('First spells');
  await tap('Decide later');
  await expect(h1).toHaveText('Gear');
  await tap('Decide later');
  await expect(h1).toHaveText('Languages');
  await page.getByRole('checkbox').first().click();
  await tap('Next');
  await expect(h1).toHaveText('Weapon skills');
  await tap('Decide later');
  await expect(h1).toHaveText('Stone kin backgrounds');
  await expect(page.locator('.toast')).toHaveCount(0, { timeout: 15_000 });
}

for (const size of [
  { name: 'tablet', width: 1180, height: 820 },
  { name: 'phone', width: 375, height: 812 },
] as const) {
  for (const scheme of ['light', 'dark'] as const) {
    // Purpose: the new Player tab's Abilities book (99-P10) names each pick with its foe, a 60-letter one wrapping inside
    // its row, and a name opens its page under that name.
    test(`the choice in the Abilities book (${size.name} ${size.width}, ${scheme})`, async ({ page }) => {
      await openNewP1(page, 'pickedfoe', size.width, size.height, scheme);
      await page.getByRole('button', { name: 'Character', exact: true }).click();
      await page.getByRole('button', { name: 'Abilities', exact: true }).click();
      const book = page.getByRole('dialog', { name: 'Abilities', exact: true });
      await expect(book).toBeVisible();
      await book.evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)));
      const picks = book.getByRole('navigation', { name: 'Contents' }).getByRole('button', { name: /^Bark hide/ });
      await expect(picks).toHaveText(P1_FOES.map((foe) => `Bark hide (${foe})`));
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page)).toEqual([]);
      await page.screenshot({ path: `test-results/layout-screens/g207-sheet-${size.width}-${scheme}.png` });
      await picks.nth(1).click();
      await expect(book.getByRole('article').getByRole('heading', { name: `Bark hide (${P1_FOES[1]})` })).toBeVisible();
      expect(await layoutProblems(page)).toEqual([]);
    });

    // Purpose: a choice from the pack's weapons opens a row for each under the pick (picture g207-tablet-blade), one of
    // them picked, all above the Other row; two takes hold two rows.
    test(`the rows of a list under a pick (${size.name} ${size.width}, ${scheme})`, async ({ page }) => {
      if (scheme === 'dark') await page.addInitScript(() => localStorage.setItem('grimoire.theme', 'dark'));
      await page.setViewportSize({ width: size.width, height: size.height });
      await backgroundStep(page);
      const pick = page.locator('.pick-row').nth(1).getByRole('checkbox');
      await pick.click();
      const group = page.getByRole('group', { name: /: weapon type/ });
      const rows = group.getByRole('checkbox');
      await expect.poll(() => rows.count()).toBeGreaterThan(1);
      await rows.nth(1).click();
      await expect(group.getByRole('checkbox', { checked: true })).toHaveCount(1);
      const last = group.locator('.pick-row').last();
      const next = page.locator('.other-row');
      const [pickBox, headBox, lastBox, nextBox] = await Promise.all([pick.boundingBox(), group.getByRole('heading').boundingBox(), last.boundingBox(), next.boundingBox()]);
      expect(headBox!.y).toBeGreaterThan(pickBox!.y + pickBox!.height);
      expect(nextBox!.y).toBeGreaterThan(lastBox!.y + lastBox!.height);
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page)).toEqual([]);
      await pick.scrollIntoViewIfNeeded();
      await page.screenshot({ path: `test-results/layout-screens/g207-rows-${size.width}-${scheme}.png` });
      await page.screenshot({ path: `test-results/layout-screens/g207-rows-whole-${size.width}-${scheme}.png`, fullPage: true });
      await pick.click();
      await rows.nth(0).click();
      await expect(group.getByRole('checkbox', { checked: true })).toHaveCount(2);
      expect(await layoutProblems(page)).toEqual([]);
    });

    // Purpose: the two boxes sit under their pick, labelled, and the step and the review pass the checks.
    test(`the choice under a pick (${size.name} ${size.width}, ${scheme})`, async ({ page }) => {
      if (scheme === 'dark') await page.addInitScript(() => localStorage.setItem('grimoire.theme', 'dark'));
      await page.setViewportSize({ width: size.width, height: size.height });
      await backgroundStep(page);
      const pick = page.getByRole('checkbox', { name: /^Pick .*Causeway mason/ });
      await pick.click();
      await page.getByRole('textbox', { name: 'Kind of foe', exact: true }).fill('Bog lurkers');
      await pick.click();
      const [first, second] = [page.getByRole('textbox', { name: 'First kind of foe' }), page.getByRole('textbox', { name: 'Second kind of foe' })];
      await expect(first).toHaveValue('Bog lurkers');
      await second.fill('Marsh wights');
      const row = page.locator('.pick-row', { has: page.getByRole('button', { name: /^1–2: Causeway mason/ }) });
      await row.scrollIntoViewIfNeeded();
      await page.screenshot({ path: `test-results/layout-screens/g207-choice-${size.width}-${scheme}.png` });
      await second.fill(LONG);
      const after = page.locator('.pick-row').nth(1);
      const [rowBox, firstBox, secondBox, afterBox] = await Promise.all([row.boundingBox(), first.boundingBox(), second.boundingBox(), after.boundingBox()]);
      expect(firstBox!.y).toBeGreaterThan(rowBox!.y + rowBox!.height);
      expect(secondBox!.y).toBeGreaterThan(firstBox!.y + firstBox!.height);
      expect(afterBox!.y).toBeGreaterThan(secondBox!.y + secondBox!.height);
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page)).toEqual([]);
      await page.screenshot({ path: `test-results/layout-screens/g207-choice-long-${size.width}-${scheme}.png`, fullPage: true });
      await page.getByRole('button', { name: 'Next', exact: true }).click();
      await expect(page.getByRole('heading', { level: 1 }).first()).toHaveText('Details');
      await page.getByRole('button', { name: /^(Next|Skip)/ }).click();
      const named = page.getByRole('button', { name: `Causeway mason (${LONG})` });
      await expect(named).toBeVisible();
      await named.scrollIntoViewIfNeeded();
      expect(await layoutProblems(page)).toEqual([]);
      await page.screenshot({ path: `test-results/layout-screens/g207-review-${size.width}-${scheme}.png` });
    });
  }
}
