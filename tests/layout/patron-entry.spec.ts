// The patron's whole entry (loop 9a, RC-8 #986; spec magic-tab-read-and-cast, Solution "The patron's entry"; page 84,
// frame 84-N4, approved 2026-12-10; mt-36, mt-37). The world is layout.html's
// ?magic=1&embers=divine&magicTab=1&patronEntry=1: Wren, a divine Lantern Warden serving the Lantern Saint of the
// Drowned Abbey Bells (a 44-letter name), whose entry holds a long title, garb by tier, strictures, prayer, two swapped
// spells (one with a 78-letter name) and a mark. At 1180 and 375 px, light and dark. Purposes, each a plain sentence:
//   1. The whole Serves tile is one 44 px tap; it opens the patron's pop-up, whose Full entry › opens the patron's
//      entry as a sheet named for the patron (MP-5 #993).
//   2. The entry reads in the book format, in the pack's words: the title line, the headings, and the source line
//      naming the pack last.
//   3. Its plain ✕ is a 44 px target and closes it, back to the tab.
//   4. The long name, title and spell names wrap inside the sheet; nothing spills sideways, and the layout and
//      accessibility checks find nothing.
// Each run saves the frame's picture (`layout-screens/84-N4-patron-entry-<size>-<scheme>.png`).
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';
import { openTab } from './playerTabs.ts';

const NAME = 'The Lantern Saint of the Drowned Abbey Bells';

const SIZES = [
  { name: '1180', width: 1180, height: 820 },
  { name: '375', width: 375, height: 812 },
] as const;

async function openMagic(page: Page, scheme: 'light' | 'dark') {
  if (scheme === 'dark') await page.addInitScript(() => localStorage.setItem('grimoire.theme', 'dark'));
  await page.goto('/layout.html?as=player&magic=1&embers=divine&magicTab=1&patronEntry=1');
  await page.getByRole('button', { name: /The Drowned Marches/ }).click();
  await page.evaluate(() => document.fonts.ready);
  await openTab(page, 'Magic');
  await expect(page.getByRole('group', { name: 'Magic today' })).toBeVisible();
}

async function expectTarget(button: Locator, what: string) {
  const box = (await button.boundingBox())!;
  expect(Math.round(box.height), `${what} is 44 px tall`).toBeGreaterThanOrEqual(44);
  expect(Math.round(box.width), `${what} is 44 px wide`).toBeGreaterThanOrEqual(44);
}

for (const size of SIZES) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`${size.name} ${scheme}`, () => {
      test.use({ viewport: { width: size.width, height: size.height } });

      test(`1-4. Serves opens the patron's whole entry, in the book format, closed by ✕ (${size.name}, ${scheme})`, async ({ page }) => {
        await openMagic(page, scheme);

        // 1. The whole tile is the tap.
        const tile = page.getByRole('group', { name: 'Magic today' }).getByRole('button', { name: /^Serves/ });
        await expect(tile).toContainText(NAME);
        await expectTarget(tile, 'the Serves tile');
        await tile.click();
        // The tile opens the patron's pop-up (MP-5, 84-N1b); its Full entry › opens the whole entry in its place.
        await page.getByRole('dialog', { name: NAME }).getByRole('button', { name: 'Full entry ›' }).click();
        await expect(page.getByRole('button', { name: 'Full entry ›' })).toHaveCount(0);
        const sheet = page.getByRole('dialog', { name: NAME });
        await expect(sheet).toBeVisible();
        await sheet.evaluate((el) => Promise.all(el.getAnimations({ subtree: true }).map((a) => a.finished)));

        // 2. The book format, in the pack's words, the source last.
        await expect(sheet).toContainText('Keeper of the last light, warden of travellers in the dark');
        await expect(sheet).toContainText('Never let a lit flame die by your neglect.');
        await expect(sheet).toContainText('At dusk, with a lamp lit and set facing the road.');
        await expect(sheet).toContainText('Glimmer in place of Mire grip');
        await expect(sheet.locator('.book-source')).toHaveText('From your setting’s rules: Fen Rules.');

        // 4. Nothing spills; the checks.
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(size.width);
        const spill = await sheet.evaluate((card) => {
          const edge = card.getBoundingClientRect().right + 1;
          return [...card.querySelectorAll('*')].filter((el) => el.getBoundingClientRect().right > edge).map((el) => el.className || el.tagName);
        });
        expect(spill, 'nothing spills past the sheet').toEqual([]);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page, '[role="dialog"]')).toEqual([]);
        await page.screenshot({ path: `test-results/layout-screens/84-N4-patron-entry-${size.name}-${scheme}.png`, fullPage: true });

        // 3. The plain ✕: a 44 px target, back to the tab.
        const close = sheet.getByRole('button', { name: 'Close' });
        await expectTarget(close, 'the ✕');
        await close.click();
        await expect(page.getByRole('dialog', { name: NAME })).toHaveCount(0);
        await expect(tile).toBeVisible();
      });
    });
  }
}
