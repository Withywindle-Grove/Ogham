// #1133 rules 3 and 4, group d (party, mentors, town; branch la-1133c-d; Francis took the list's advice on 19 Dec 2026,
// built without a drawing under #1133's waiver and approved from these pictures). In a real browser, on the layout
// page's invented campaign (src/testing/layoutHarness.tsx), at the tablet's 1180 × 820 and a phone's 375 × 812, light:
//   * the GM's Parties: Rename and Delete draw their icons left of the words (R3-4);
//   * the player's Party page (R3-6 to R3-8, where the harness draws them);
//   * Share party XP, capped: the ⓘ beside the capped figure, no line under the split; Keep with its tick (R3-45, R4-43);
//   * XP from the GM: the ⓘ at the form's right, no line (R4-44);
//   * the GM's Mentors: the ⓘ beside the heading, no line (R4-40);
//   (The town's Safety and encounters sheet and the town request cards have no scene on the layout page that draws them:
//   jsdom covers them, src/app/townScreen.test.tsx and src/app/townRequestCards.test.tsx.)
// It saves pictures in test-results/layout-screens for Francis; not compared pixel by pixel.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';
import { departStart } from './depart.ts';
import { openTab } from './playerTabs.ts';

const SIZES = [
  { width: 1180, height: 820 },
  { width: 375, height: 812 },
] as const;

const picture = (page: Page, screen: string, width: number) => page.screenshot({ path: `test-results/layout-screens/1133c-d-${screen}-${width}-light.png` });

async function sound(page: Page) {
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page)).toEqual([]);
}

/** Every button in the locator draws an svg as its first child: its icon, left of the word. */
async function iconsFirst(buttons: ReturnType<Page['getByRole']>) {
  const n = await buttons.count();
  expect(n).toBeGreaterThan(0);
  for (let i = 0; i < n; i++) expect(await buttons.nth(i).evaluate((b) => b.firstElementChild?.tagName.toLowerCase())).toBe('svg');
}

async function menu(page: Page) {
  const bar = page.locator('.top-row').getByRole('button', { name: 'Menu' });
  const more = page.getByRole('button', { name: 'Character options' });
  await expect(bar.or(more).first()).toBeVisible();
  if (await bar.count()) await bar.click();
  else await more.click();
}

async function shareSheet(page: Page) {
  await page.goto('/layout.html?as=gm&share=capped');
  await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).first().click();
  await page.getByRole('button', { name: 'Start session' }).click();
  await page.getByRole('button', { name: 'Depart' }).click();
  await departStart(page);
  await page.getByRole('button', { name: 'Time options' }).click();
  await page.getByRole('button', { name: 'End expedition' }).click();
  const card = page.getByRole('region', { name: 'Expedition ended' });
  await expect(card).toBeVisible();
  await card.getByRole('radio', { name: 'Yes' }).or(card.getByRole('button', { name: 'Yes', exact: true })).first().click();
  await card.getByRole('button', { name: /^Share party XP, / }).click();
  const sheet = page.getByRole('dialog', { name: 'Share party XP' });
  await expect(sheet).toBeVisible();
  await expect(page.locator('.toast')).toHaveCount(0, { timeout: 15_000 });
  for (const name of ['Odo', 'Bartholomew Reedwater-Finch of the Lower Fens']) {
    const circle = sheet.getByRole('button', { name: `${name}, Full share` });
    if ((await circle.count()) > 0 && (await circle.getAttribute('aria-pressed')) === 'false') await circle.click();
  }
  return sheet;
}

for (const size of SIZES) {
  test.describe(`#1133 group d (${size.width} px, light)`, () => {
    test.beforeEach(async ({ page }) => {
      await page.setViewportSize({ width: size.width, height: size.height });
    });

    // Purpose (R3-4): each party row's Rename and Delete draw their icons left of the words.
    test('the GM’s Parties', async ({ page }) => {
      await page.goto('/layout.html?as=gm');
      await page.getByRole('button', { name: /The Drowned Marches/ }).first().click();
      await openTab(page, 'Players');
      const heading = page.getByRole('heading', { name: 'Parties' });
      await expect(heading).toBeVisible();
      await iconsFirst(page.locator('.companies__row').getByRole('button', { name: /^(Rename|Delete) / }));
      await heading.scrollIntoViewIfNeeded();
      await page.evaluate(() => document.fonts.ready);
      await picture(page, 'gm-parties', size.width);
      await sound(page);
    });

    // Purpose (R3-6 to R3-8): the player's Party page draws its answer, invite and ask buttons with icons.
    test('the player’s Party page', async ({ page }) => {
      await page.goto('/layout.html?as=player');
      await page.getByRole('button', { name: /The Drowned Marches/ }).first().click();
      await menu(page);
      await page.getByRole('button', { name: 'Party', exact: true }).click();
      const party = page.getByRole('region', { name: 'Party' });
      await expect(party).toBeVisible();
      const asks = party.getByRole('button', { name: /^(Accept|Decline|Invite |Ask to join |Take back the )/ });
      if ((await asks.count()) > 0) await iconsFirst(asks);
      await page.evaluate(() => document.fonts.ready);
      await picture(page, 'player-party', size.width);
      await sound(page);
    });

    // Purpose (R3-45, R4-43): the capped row's figure has its ⓘ, no capped line stands under the split, Keep has its tick.
    test('Share party XP, capped', async ({ page }) => {
      const sheet = await shareSheet(page);
      const split = sheet.getByRole('table', { name: 'The split' });
      await expect(sheet.getByText(/^Capped: one level at a time\./)).toHaveCount(0);
      await expect(split.getByRole('button', { name: /^Capped: one level at a time\. / })).toBeVisible();
      await iconsFirst(split.getByRole('button', { name: /^Keep: / }));
      await split.scrollIntoViewIfNeeded();
      await page.evaluate(() => document.fonts.ready);
      await picture(page, 'share-xp-capped', size.width);
      await sound(page);
    });

    // Purpose (R4-44): XP from the GM shows no line about where the XP goes; its ⓘ does.
    test('XP from the GM', async ({ page }) => {
      const sheet = await shareSheet(page);
      await sheet.getByRole('button', { name: 'XP from the GM' }).click();
      const form = page.getByRole('dialog', { name: 'XP from the GM' });
      await expect(form).toBeVisible();
      await expect(form.getByText('Joins party XP and is shared out with the rest. The log says why.')).toHaveCount(0);
      await expect(form.getByRole('button', { name: 'Joins party XP and is shared out with the rest. The log says why.' })).toBeVisible();
      await picture(page, 'xp-from-gm', size.width);
      await sound(page);
    });

    // Purpose (R4-40): the Mentors heading has its ⓘ and no line beside it.
    test('the GM’s Mentors', async ({ page }) => {
      await page.goto('/layout.html?as=gm&p1=1&levelUp=downtime&training=gm');
      await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
      const mentors = page.getByRole('region', { name: 'Mentors' });
      await expect(mentors).toBeVisible();
      await expect(mentors.getByText('From your packs and people you marked')).toHaveCount(0);
      await expect(mentors.getByRole('button', { name: 'From your packs and people you marked' })).toBeVisible();
      await mentors.scrollIntoViewIfNeeded();
      await page.evaluate(() => document.fonts.ready);
      await picture(page, 'gm-mentors', size.width);
      await sound(page);
    });
  });
}
