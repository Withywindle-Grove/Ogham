// What a class or a kindred gives after a character was made, asked in Notices (#2803; Francis, 2027-01-01). Three of its
// lines open a pop-up over the Notices sheet, each in a form of its own (#864, #877). At 1180 and 375 px, light and dark.
// Purposes, each a plain sentence:
//   1. "Spell list: 1 to pick" opens the list pop-up; a pick there takes the line off.
//   2. With long names and many rolls left, "Languages: 3 to pick" opens the languages, and "13 to roll" opens the roll
//      of the lowest level.
// Each pop-up is inside the screen, in the book's faces, with its foot in view, and the layout and accessibility checks
// find nothing. Named pictures go to test-results/layout-screens (2803-*).
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems, waitForSettled } from './checks.ts';
import { openTab } from './playerTabs.ts';

type Scheme = 'light' | 'dark';

/** The Notices sheet of the player's own page, in the world these flags make. */
async function openNotices(page: Page, scheme: Scheme, flags: string, campaign: RegExp): Promise<Locator> {
  if (scheme === 'dark') await page.addInitScript(() => localStorage.setItem('grimoire.theme', 'dark'));
  await page.goto(`/layout.html?as=player&${flags}`);
  await page.getByRole('button', { name: campaign }).click();
  await openTab(page, 'Player');
  await page.evaluate(() => document.fonts.ready);
  await page.getByRole('button', { name: /^Notices/ }).first().click();
  const card = page.getByRole('region', { name: 'To finish' });
  await expect(card).toBeVisible();
  await waitForSettled(page, 'the notices');
  await sound(page);
  return card;
}

async function sound(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth), 'no sideways scroll').toBeLessThanOrEqual(page.viewportSize()!.width);
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page, '.dialog')).toEqual([]);
}

/** The pop-up stands over the sheet, whole, in the book's faces. */
async function stands(page: Page, pop: Locator) {
  await expect(pop).toBeVisible();
  await waitForSettled(page, 'the pop-up');
  const box = (await pop.boundingBox())!;
  const view = page.viewportSize()!;
  expect(Math.min(box.x, box.y)).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(view.width);
  expect(box.y + box.height).toBeLessThanOrEqual(view.height);
  expect(await pop.getByRole('heading').first().evaluate((el) => getComputedStyle(el).fontFamily)).toContain('Bitter');
  await sound(page);
}

for (const size of [{ width: 1180, height: 820 }, { width: 375, height: 812 }]) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`what a class gives later, in Notices (${size.width}, ${scheme})`, () => {
      test.use({ viewport: size });
      const save = (page: Page, name: string) => page.screenshot({ path: `test-results/layout-screens/2803-${name}-${size.width}-${scheme}.png`, animations: 'disabled' });

      test('1. the spell list', async ({ page }) => {
        const card = await openNotices(page, scheme, 'magic=1&magicTab=1&embers=arcane&magicPage=frame&lists=1', /The Drowned Marches/);
        await save(page, 'list-line');
        await card.getByText('Spell list: 1 to pick', { exact: true }).click();
        const pop = page.getByRole('dialog', { name: 'Spell list' });
        await stands(page, pop);
        await save(page, 'list');
        await pop.getByRole('checkbox').first().click();
        await expect(pop).toHaveCount(0);
        await expect(page.getByText('Spell list: 1 to pick', { exact: true })).toHaveCount(0);
      });

      test('2. the languages and a roll', async ({ page }) => {
        const card = await openNotices(page, scheme, 'new=player&p1=1&levelUp=previewsigns&rolls=messy', /The Storm Lantern Road/);
        await save(page, 'lines');
        await card.getByText('Languages: 3 to pick', { exact: true }).click();
        const tongues = page.getByRole('dialog', { name: 'Languages' });
        await stands(page, tongues);
        await expect(tongues.getByRole('button', { name: 'Done' })).toBeInViewport({ ratio: 1 });
        await save(page, 'languages');
        await tongues.getByRole('button', { name: /^Close/ }).click();
        await card.getByText(/^Growths of the moss kin .*: 13 to roll$/).click();
        const roll = page.getByRole('dialog', { name: /^Growths of the moss kin .* at level 2$/ });
        await stands(page, roll);
        await expect(roll.getByRole('button', { name: 'Done' })).toBeInViewport({ ratio: 1 });
        await save(page, 'roll');
      });
    });
  }
}
