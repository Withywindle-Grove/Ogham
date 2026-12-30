// States of the Pack tab that a person sees only when something is missing, not read or full (the whole-loop review of PR
// 2193, item E), the app's own screens on the layout page (`&packState=…`, src/testing/layoutPackStates.ts), at five
// widths, in light and dark. Each is saved as a picture; nothing goes sideways, targets are 44 px, axe is clean. In plain
// words:
//   1. The GM's stash says that its coin couldn't be read, and still lists its things.
//   2. "Whose pack" not read says so, in the page's place; its Party Stash not read says so where the GM can see it.
//   3. Load: the setting's own rule stands under a score's table, with its source; a level with no speed has the pack's
//      words, whole, inside the level.
//   4. A setting with no coin: the Purse says so. A thing the class may not use has "Not allowed" on a line of its own.
//   5. The words at a refused Add: a condition with no name, one past its length, and the modifier past the twentieth.
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, allOf, layoutProblems, waitForSettled } from './checks.ts';
import { openTab } from './playerTabs.ts';

const SIZES = [
  { width: 1440, height: 900 },
  { width: 1180, height: 820 },
  { width: 1024, height: 768 },
  { width: 820, height: 1180 },
  { width: 375, height: 812 },
] as const;

const save = (page: Page, name: string) => page.screenshot({ path: `test-results/layout-screens/${name}.png` });
const dialog = (page: Page, name: string) => page.getByRole('dialog', { name, exact: true });

async function openCampaign(page: Page, query: string, as: 'player' | 'gm' = 'player') {
  await page.goto(`/layout.html?as=${as}&new=pack&p1=four&${query}`);
  await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
}
async function openPack(page: Page, query: string) {
  await openCampaign(page, query);
  await openTab(page, 'Pack');
  await expect(page.locator('.pack-page .pack-place').first()).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}
/** Players, Inventory: the GM's "Whose pack". */
async function openWhose(page: Page, query: string) {
  await openCampaign(page, query, 'gm');
  await openTab(page, 'Players');
  await page.getByRole('button', { name: 'Inventory' }).click();
}
const openGmStash = (page: Page) => page.getByRole('group', { name: 'Whose pack' }).getByRole('button', { name: 'Party Stash' }).click();

async function clean(page: Page, over?: Locator) {
  if (over) {
    await waitForSettled(page, 'the pop-up');
    expect(await over.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
    for (const button of await allOf(over.getByRole('button'), { atLeast: 1 })) {
      const box = (await button.boundingBox())!;
      expect(Math.min(box.width, box.height), (await button.getAttribute('aria-label')) ?? '').toBeGreaterThanOrEqual(43.5);
    }
  }
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page)).toEqual([]);
}

/** The words stand inside `edge` at both sides, by their own rects, and none is cut. */
async function inside(words: Locator, edge: Locator) {
  const [text, box] = [
    await words.evaluate((el) => {
      const range = document.createRange();
      range.selectNodeContents(el);
      const { left, right } = range.getBoundingClientRect();
      return { left, right };
    }),
    (await edge.boundingBox())!,
  ];
  expect(text.left).toBeGreaterThanOrEqual(box.x - 0.5);
  expect(text.right).toBeLessThanOrEqual(box.x + box.width + 0.5);
}

for (const scheme of ['light', 'dark'] as const) {
  for (const size of SIZES) {
    const at = `${size.width}-${scheme}`;

    test.describe(`the Pack tab's rare states (${size.width} px, ${scheme})`, () => {
      test.use({ viewport: size, deviceScaleFactor: 2, colorScheme: scheme, reducedMotion: 'reduce' });

      // Purpose 1.
      test('the stash’s coin not read', async ({ page }) => {
        await openWhose(page, 'packPage=1&packStash=1&packState=stashCoin');
        await openGmStash(page);
        const list = dialog(page, 'Party Stash');
        const words = list.getByText('The stash’s coin couldn’t be read.');
        await expect(words).toBeVisible();
        await expect(list.getByRole('button', { name: /^Storm flasks/ })).toBeVisible();
        await save(page, `pack-state-stash-coin-${at}`);
        await inside(words, list);
        await clean(page, list);
      });

      // Purpose 2.
      test('Whose pack not read', async ({ page }) => {
        await openWhose(page, 'packPage=1&packState=whose');
        const words = page.getByRole('alert').filter({ hasText: 'Couldn’t open the pack. Check your connection and try again.' });
        await expect(words).toBeInViewport({ ratio: 1 });
        await expect(page.locator('.pack-page')).toHaveCount(0);
        await save(page, `pack-state-whose-${at}`);
        await clean(page);
      });

      test('its Party Stash not read', async ({ page }) => {
        await openWhose(page, 'packPage=1&packStash=1&packState=whoseStash');
        await expect(page.locator('.pack-page .pack-place').first()).toBeVisible();
        await openGmStash(page);
        const words = page.getByRole('alert').filter({ hasText: 'Couldn’t open the pack. Check your connection and try again.' });
        await expect(words).toBeVisible();
        await save(page, `pack-state-whose-stash-${at}`);
        await expect(words).toBeInViewport({ ratio: 1 });
        await clean(page);
      });

      // Purpose 3.
      test('the setting’s rule under a score', async ({ page }) => {
        await openPack(page, 'packPage=limit&packState=scoreRule');
        await page.locator('.pack-load').click();
        await dialog(page, 'Load').getByRole('button', { name: /^Muscle 16/ }).click();
        const rule = dialog(page, 'Muscle');
        const words = rule.getByText('Each score runs from 3 to 18.');
        await expect(words).toBeVisible();
        await save(page, `pack-state-score-rule-${at}`);
        expect((await words.boundingBox())!.y).toBeGreaterThan((await rule.getByRole('table').boundingBox())!.y);
        await clean(page, rule);
      });

      test('a level with no speed', async ({ page }) => {
        await openPack(page, 'packPage=1&packState=noSpeed');
        await page.locator('.pack-load').click();
        const load = dialog(page, 'Load');
        await expect(load.locator('.load-level__words')).toHaveCount(3);
        await save(page, `pack-state-no-speed-${at}`);
        for (const level of await allOf(load.locator('.load-level'), { atLeast: 3 })) await inside(level.locator('.load-level__words'), level);
        await clean(page, load);
      });

      // Purpose 4.
      test('a setting with no coin', async ({ page }) => {
        await openCampaign(page, 'packPage=bare&packState=noCoin');
        await page.getByRole('button', { name: 'Domain', exact: true }).click();
        await page.getByRole('button', { name: 'Purse', exact: true }).click();
        const purse = dialog(page, 'Purse');
        const words = purse.getByText('This setting names no coin.');
        await expect(words).toBeVisible();
        await save(page, `pack-state-no-coin-${at}`);
        const [text, close] = [
          await words.evaluate((el) => {
            const range = document.createRange();
            range.selectNodeContents(el);
            const { left, right, top, bottom } = range.getBoundingClientRect();
            return { left, right, top, bottom };
          }),
          (await purse.getByRole('button', { name: 'Close' }).boundingBox())!,
        ];
        expect(text.right <= close.x || text.top >= close.y + close.height, 'the words stand clear of the ✕').toBe(true);
        await clean(page, purse);
      });

      test('things the class may not use', async ({ page }) => {
        await openPack(page, 'packPage=1&packState=notAllowed');
        for (const name of ['Reed spear', 'Quilted coat']) {
          const row = page.locator('.pack-page .thing-row').filter({ hasText: name });
          const [thing, warning] = [row.locator('.thing-row__name'), row.locator('.thing-row__line').filter({ hasText: 'Not allowed' })];
          await expect(warning).toHaveText(/^\s*Not allowed\s*$/);
          expect((await warning.boundingBox())!.y, 'on a line of its own').toBeGreaterThanOrEqual((await thing.boundingBox())!.y + (await thing.boundingBox())!.height - 1);
        }
        await save(page, `pack-state-not-allowed-${at}`);
        await clean(page);
      });

      // Purpose 5.
      test('a condition with no name, and one too long', async ({ page }) => {
        await openPack(page, 'packPage=conditions');
        await page.locator('.pack-page .thing-row__open').filter({ hasText: 'Reed spear' }).click();
        await page.getByRole('dialog').getByRole('button', { name: /^Alter condition/ }).click();
        await dialog(page, 'Alter condition').getByRole('button', { name: 'Custom condition' }).click();
        const form = dialog(page, 'Custom condition');
        const say = async (words: string, picture: string) => {
          await form.getByRole('button', { name: 'Add', exact: true }).click();
          const said = page.getByText(words);
          await expect(said).toBeInViewport({ ratio: 1 });
          await save(page, `pack-state-condition-${picture}-${at}`);
          await inside(said, form);
          await clean(page, form);
        };
        await say('Give the condition a name.', 'no-name');
        await form.getByRole('textbox', { name: 'Name' }).fill('Cracked '.repeat(8));
        await say('A condition’s name is 60 characters at most.', 'name');
        await form.getByRole('textbox', { name: 'Name' }).fill('Cracked shaft');
        await form.getByRole('textbox', { name: 'What changed' }).fill('Split near the head after the fall at the weir. '.repeat(11));
        await say('What changed is 500 characters at most.', 'words');
      });

      test('one modifier more than a thing may have', async ({ page }) => {
        await openPack(page, 'packPage=1&packState=manyModifiers');
        await page.getByRole('button', { name: 'Add item' }).click();
        await dialog(page, 'Add item').getByRole('button', { name: 'Custom item' }).click();
        const chips = dialog(page, 'Custom item').locator('.custom-item__mark');
        await expect(chips).toHaveCount(23);
        for (let n = 0; n < 21; n += 1) await chips.nth(n).click();
        const said = page.locator('.button-tip').filter({ hasText: 'A thing has 20 modifiers at most.' });
        await expect(said).toContainText('Take one off first.');
        await expect(said).toBeInViewport({ ratio: 1 });
        await expect(chips.and(page.locator('[aria-pressed="true"]'))).toHaveCount(20);
        await save(page, `pack-state-modifiers-${at}`);
        await clean(page);
      });
    });
  }
}
