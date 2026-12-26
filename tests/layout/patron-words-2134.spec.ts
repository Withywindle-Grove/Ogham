// The patron's own words and icons, from the pack (MGT12, #2134; spec magic-tab; page 104, frames 104-A4, 104-A6 and
// 104-A7, approved 2026-12-23 and 2026-12-24). The app's own screens in layout.html's worlds, with &patronKind=circle or
// demon: ?magic=1&embers=divine&magicTab=1 (Wren serves the Lantern Saint of the Drowned Abbey Bells, 44 letters) and
// ?as=new&creation=full (the Reed Witch's one patron). At 1440, 1180, 1024, 820 and 375 px, light and dark. Purposes,
// each a plain sentence:
//   1. The Magic tab's tile and the pop-up say "Circle, in disfavour" in the spoken name, draw the circle's stones, and
//      the pop-up's rules link says "Disfavour", not the app's own "Deity disfavour".
//   2. Pray's Notice carries the same icon, and says "circle" where the app would say its own word.
//   3. The full sheet's row is headed "Circle", and creation's step too, with no "patron" on it.
//   4. A demon reads the app's own "Patron", the ogre mask and its own "Demon’s wrath".
//   5. With larger text and 999 of a spell, the tile and the pop-up still fit.
//   6. On each: targets of 44 px, no sideways scroll, and the layout and accessibility checks find nothing.
// Each run saves its pictures (`layout-screens/2134-<screen>-<size>-<scheme>.png`). Every name is invented.
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';
import { openFullSheetFromMenu } from './fullSheetMenu.ts';
import { openTab } from './playerTabs.ts';

const NAME = 'The Lantern Saint of the Drowned Abbey Bells';

const SIZES = [
  { name: '1440', width: 1440, height: 900 },
  { name: '1180', width: 1180, height: 820 },
  { name: '1024', width: 1024, height: 768 },
  { name: '820', width: 820, height: 1180 },
  { name: '375', width: 375, height: 812 },
] as const;

type Scheme = 'light' | 'dark';

async function openWren(page: Page, scheme: Scheme, flags: string, larger = false) {
  if (scheme === 'dark') await page.addInitScript(() => localStorage.setItem('grimoire.theme', 'dark'));
  if (larger) await page.addInitScript(() => localStorage.setItem('grimoire.textSize', 'larger'));
  await page.goto(`/layout.html?as=player&magic=1&embers=divine&${flags}`);
  await page.getByRole('button', { name: /The Drowned Marches/ }).click();
  await page.evaluate(() => document.fonts.ready);
}

const servesTile = (page: Page) => page.getByRole('group', { name: 'Magic today' }).getByRole('button', { name: /^Serves/ });

/** The tile's pop-up, opened and at rest. */
async function openPopup(page: Page) {
  await servesTile(page).click();
  const card = page.getByRole('dialog', { name: NAME });
  await expect(card).toBeVisible();
  await card.evaluate((el) => Promise.all(el.getAnimations({ subtree: true }).map((a) => a.finished)));
  return card;
}

async function expectTarget(button: Locator, what: string) {
  const box = (await button.boundingBox())!;
  expect(Math.round(box.height), `${what} is 44 px tall`).toBeGreaterThanOrEqual(44);
  expect(Math.round(box.width), `${what} is 44 px wide`).toBeGreaterThanOrEqual(44);
}

async function expectClean(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), 'no sideways scroll').toBeLessThanOrEqual(0);
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page)).toEqual([]);
}

for (const size of SIZES) {
  for (const scheme of ['light', 'dark'] as const) {
    const picture = (screen: string) => ({ path: `test-results/layout-screens/2134-${screen}-${size.name}-${scheme}.png` });

    test.describe(`${size.name} ${scheme}`, () => {
      test.use({ viewport: { width: size.width, height: size.height } });

      test(`1, 6. A circle in disfavour on the tile and in its pop-up (${size.name}, ${scheme})`, async ({ page }) => {
        await openWren(page, scheme, 'magicTab=1&patron=displeased&patronKind=circle');
        await openTab(page, 'Magic');
        await expect(servesTile(page).getByRole('img', { name: 'Circle, in disfavour' })).toBeVisible();
        await expectTarget(servesTile(page), 'the tile');
        await expectClean(page);
        await page.screenshot(picture('circle-tile'));

        const card = await openPopup(page);
        await expect(card.getByRole('heading', { name: new RegExp(NAME) }).getByRole('img', { name: 'Circle, in disfavour' })).toBeVisible();
        const rules = card.locator('.patron-sheet__link').last();
        await expect(rules).toHaveText('Rules: Disfavour ›');
        await expectTarget(rules, 'the rules link');
        await expect(card).not.toContainText(/patron|deity/i);
        await expectClean(page);
        await page.screenshot(picture('circle-popup'));
      });

      test(`2, 6. A circle in disfavour in Pray (${size.name}, ${scheme})`, async ({ page }) => {
        await openWren(page, scheme, 'magicTab=1&pray=displeased&patronKind=circle');
        await openTab(page, 'Magic');
        await page.locator('.magic-rest').getByRole('button', { name: 'Pray' }).click();
        const sheet = page.getByRole('dialog', { name: 'Pray' });
        await expect(sheet.getByRole('note').getByRole('img', { name: 'Circle, in disfavour' })).toBeVisible();
        await expect(sheet).not.toContainText(/patron|deity/i);
        await sheet.evaluate((el) => Promise.all(el.getAnimations({ subtree: true }).map((a) => a.finished)));
        await expectClean(page);
        await page.screenshot(picture('circle-pray'));
      });

      // On a wide screen the sheet left the Player tab's side, and its own page has no way there yet: #1850's second
      // part gives it one, and takes this `.fails` away.
      const check = size.width >= 1024 ? test.fails : test;
      check(`3, 6. "Circle" on the full sheet (${size.name}, ${scheme})`, async ({ page }) => {
        await openWren(page, scheme, 'magicTab=1&patronKind=circle');
        await openTab(page, 'Player');
        await openFullSheetFromMenu(page);
        const section = page.getByRole('region', { name: 'Circle', exact: true });
        await section.scrollIntoViewIfNeeded();
        await expect(section).toContainText(NAME);
        await expect(page.getByRole('region', { name: 'Patron', exact: true })).toHaveCount(0);
        await expectClean(page);
        await page.screenshot(picture('circle-sheet'));
      });

      test(`3, 6. "Circle" in creation (${size.name}, ${scheme})`, async ({ page }) => {
        if (scheme === 'dark') await page.addInitScript(() => localStorage.setItem('grimoire.theme', 'dark'));
        await page.goto('/layout.html?as=new&creation=full&patronKind=circle');
        await page.getByRole('button', { name: /The Fen Census/ }).click();
        await page.getByRole('button', { name: 'Create your character' }).click();
        await page.getByRole('button', { name: /^Guided/ }).click();
        await page.getByRole('checkbox', { name: 'Pick Kindred, then calling' }).click();
        await page.getByRole('button', { name: 'Next', exact: true }).click();
        await page.getByLabel('Wit', { exact: true }).fill('10');
        await page.getByLabel('Lore', { exact: true }).fill('13');
        await page.getByRole('button', { name: 'Next', exact: true }).click();
        await page.getByRole('checkbox', { name: 'Pick Stone kin' }).click();
        await page.getByRole('checkbox', { name: 'Pick Reed Witch' }).click();
        await expect(page.getByRole('heading', { level: 1 }).first()).toHaveText('Circle');
        await expect(page.locator('body')).not.toContainText(/patron|deity/i);
        await expectClean(page);
        await page.screenshot(picture('circle-creation'));

        await page.getByRole('group', { name: 'Circles' }).getByRole('button', { name: /The Drowned Lamp/ }).click();
        const entry = page.getByRole('dialog', { name: 'The Drowned Lamp' });
        await expect(entry).toContainText('Token of plaited reed and heron bone');
        await expect(entry).toContainText('Waters');
        await entry.evaluate((el) => Promise.all(el.getAnimations({ subtree: true }).map((a) => a.finished)));
        await expectClean(page);
        await page.screenshot(picture('circle-entry'));

        // Next with nothing picked asks for one, in the pack's word.
        await entry.getByRole('button', { name: 'Close' }).click();
        await page.getByRole('button', { name: 'Next', exact: true }).click();
        const ask = page.getByRole('dialog', { name: 'Pick a circle first' });
        await expect(ask).toContainText('A Reed Witch follows a circle.');
        await ask.evaluate((el) => Promise.all(el.getAnimations({ subtree: true }).map((a) => a.finished)));
        await expectClean(page);
        await page.screenshot(picture('circle-first'));
        await ask.getByRole('button', { name: 'Choose a circle' }).click();

        // Another class clears the pick, and the toast says so in the pack's word.
        await page.getByRole('checkbox', { name: 'Pick The Drowned Lamp' }).click();
        await page.getByRole('button', { name: 'Back to the step before' }).click();
        await page.getByRole('checkbox', { name: /^Pick (?!Reed Witch)/ }).first().click();
        await expect(page.getByText(/Your circle was cleared\./)).toBeVisible();
        await page.screenshot(picture('circle-cleared'));
      });
    });
  }
}

for (const size of SIZES.filter((s) => s.name === '1180' || s.name === '375')) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`${size.name} ${scheme}`, () => {
      test.use({ viewport: { width: size.width, height: size.height } });

      test(`4, 6. A demon in disfavour (${size.name}, ${scheme})`, async ({ page }) => {
        await openWren(page, scheme, 'magicTab=1&patron=displeased&patronKind=demon');
        await openTab(page, 'Magic');
        await expect(servesTile(page).getByRole('img', { name: 'Patron, in disfavour' })).toBeVisible();
        const card = await openPopup(page);
        await expect(card.locator('.patron-sheet__link').last()).toHaveText('Rules: Demon’s wrath ›');
        await expectClean(page);
        await page.screenshot({ path: `test-results/layout-screens/2134-demon-popup-${size.name}-${scheme}.png` });
      });

      test(`5, 6. Larger text and 999 of a spell (${size.name}, ${scheme})`, async ({ page }) => {
        await openWren(page, scheme, 'magicTab=999&patron=displeased&patronKind=circle', true);
        await openTab(page, 'Magic');
        await expectTarget(servesTile(page), 'the tile');
        await expectClean(page);
        await page.screenshot({ path: `test-results/layout-screens/2134-larger-tile-${size.name}-${scheme}.png` });
        await openPopup(page);
        await expectClean(page);
        await page.screenshot({ path: `test-results/layout-screens/2134-larger-popup-${size.name}-${scheme}.png` });
      });
    });
  }
}
