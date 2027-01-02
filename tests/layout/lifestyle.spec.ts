// The ways of living in a town (#2275; docs/specs/town.md, TWN12; mockups M99 to M101, approved 2026-12-27; the phone's by
// Claude), in a real browser on their own test page (src/testing/lifestyleScenes.tsx), and Dawn and dusk in Rules for this
// campaign (#2271; M143, approved 2026-12-28) on the app's own page, at 1180 and 375 px, light and dark. In plain words:
//   * the player's rows with the price of a day; a pick has an edge and moves nothing; the purse beside Choose;
//   * the GM's switch over the rows; circles under a way; switched off, no circle; the switch keeps its place;
//   * long names, high prices, a price of 0 and words in its place; the wait, the failed read; the open book;
//   * dusk below dawn, their numbers in two columns on a wide page; what is wrong is said under the form;
//   * nothing scrolls sideways, every tap is 44 px, no text is under 14 px, and axe finds no serious problem.
// Each test saves its picture.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';
import { openTab } from './playerTabs.ts';

const open = (page: Page, query: string) => page.goto(`/layout.html?as=${query.startsWith('gm') ? 'gm' : 'player'}&lifestyle=${query}`);

async function clean(page: Page) {
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page)).toEqual([]);
}

for (const width of [1180, 375] as const) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`the ways of living (${width} px, ${scheme})`, () => {
      test.use({ viewport: { width, height: width === 1180 ? 820 : 812 }, colorScheme: scheme });
      const shot = (page: Page, name: string) => page.screenshot({ path: `test-results/layout-screens/lifestyle-${name}-${width}-${scheme}.png` });
      const sheet = (page: Page) => page.getByRole('dialog', { name: 'Lifestyle' });
      const row = (page: Page, name: string) => sheet(page).locator('.ways__row').filter({ has: page.getByText(name, { exact: true }) });

      // Purpose (M99): four rows, the price at the right, the pick with its edge; a tap on another row moves no row.
      test('the player’s rows and a pick', async ({ page }) => {
        await open(page, 'player');
        await expect(sheet(page).getByRole('radio')).toHaveCount(4);
        await expect(row(page, 'Poor')).toContainText('–');
        await shot(page, 'player');
        await clean(page);
        const before = (await row(page, 'Drifter').boundingBox())!;
        await row(page, 'Common').click();
        await expect(row(page, 'Common').getByRole('radio')).toBeChecked();
        expect(await row(page, 'Drifter').boundingBox()).toEqual(before);
        await shot(page, 'player-picked');
        await clean(page);
        await sheet(page).getByRole('button', { name: 'Choose' }).click();
        await expect(page.getByText('Wren lives this way now: Common.')).toBeVisible();
      });

      // Purpose: Choose with no pick says so at the button; the way of before stands picked.
      test('no pick yet, and the pick of before', async ({ page }) => {
        await open(page, 'player');
        await sheet(page).getByRole('button', { name: 'Choose' }).click();
        await expect(page.getByText('Pick a way to live first.')).toBeVisible();
        await shot(page, 'player-none');
        // A pick that is refused says why at the button, and the pop-up stays.
        await open(page, 'player&refuse');
        await row(page, 'Fancy').click();
        await sheet(page).getByRole('button', { name: 'Choose' }).click();
        await expect(page.getByText('Nobody lives this way here now. Nothing changed.')).toBeVisible();
        await shot(page, 'player-refused');
        await clean(page);
        await open(page, 'player&state=picked');
        await expect(row(page, 'Common').getByRole('radio')).toBeChecked();
      });

      // Purpose (M100, M101): the switch over the rows, the circles under a way; off, the rows are quiet and hold no circle.
      test('the GM’s switch and circles', async ({ page }) => {
        await open(page, 'gm&people=many');
        const flip = sheet(page).getByRole('switch', { name: 'Players pay by lifestyle' });
        await expect(flip).toBeChecked();
        await expect(row(page, 'Common').getByRole('img')).toHaveCount(3);
        await shot(page, 'gm-on');
        await clean(page);
        await flip.click();
        await expect(flip).not.toBeChecked();
        await expect(sheet(page).locator('.ways__who')).toHaveCount(0);
        await expect(row(page, 'Common')).toBeVisible();
        await shot(page, 'gm-off');
        await clean(page);
      });

      // Purpose: long names, high prices, a price of 0 and words in place of a price stay in the pop-up, for both; a full
      // purse leaves Choose its word on one line.
      test('long names and high prices', async ({ page }) => {
        for (const who of ['player', 'gm'] as const) {
          await open(page, `${who}&state=long`);
          await expect(sheet(page).getByText('Free', { exact: true })).toBeVisible();
          await expect(sheet(page).getByText('What the host asks', { exact: true })).toBeVisible();
          if (who === 'player') {
            const choose = (await sheet(page).getByRole('button', { name: 'Choose' }).boundingBox())!;
            expect(choose.width).toBeGreaterThan(130);
            expect(choose.height).toBeLessThan(80);
          }
          await shot(page, `${who}-long`);
          await clean(page);
        }
      });

      // Purpose: grey bars while it is read; a failed read says so with Try again; with the rule off a player has nothing here.
      test('the wait, the failed read, and nothing', async ({ page }) => {
        await open(page, 'player&read=wait');
        await expect(sheet(page).getByRole('status', { name: 'Reading the ways to live' }).or(sheet(page).getByLabel('Reading the ways to live')).first()).toBeVisible();
        await shot(page, 'wait');
        await open(page, 'gm&read=fail');
        await expect(sheet(page).getByText(/^Couldn’t read the ways to live\./)).toBeVisible();
        await shot(page, 'fail');
        await clean(page);
        await page.evaluate(() => void ((window as unknown as { __livingReads: boolean }).__livingReads = true));
        await sheet(page).getByRole('button', { name: 'Try again' }).click();
        await expect(sheet(page).locator('.ways__row')).toHaveCount(4);
        await open(page, 'player&state=off');
        await expect(sheet(page).getByText('There is nothing to choose here now.')).toBeVisible();
        await clean(page);
      });

      // Purpose: the open book beside the ✕ where the setting has a rule of that name, for the player and the GM; none else.
      test('the open book', async ({ page }) => {
        for (const who of ['player', 'gm'] as const) {
          await open(page, `${who}&rules`);
          await sheet(page).getByRole('button', { name: 'Lifestyle rules' }).click();
          await expect(page.getByText('Whoever stays in a town pays for each day of it.')).toBeVisible();
          await clean(page);
        }
        await open(page, 'player');
        await expect(sheet(page).getByRole('radio')).toHaveCount(4);
        await expect(sheet(page).getByRole('button', { name: 'Lifestyle rules' })).toHaveCount(0);
      });

      // Purpose (M143, in the look of #2509): the two hours under the start time, dusk below dawn; on a wide page their numbers
      // stand in two columns; a dawn after dusk is said under the form.
      test('dawn and dusk', async ({ page }) => {
        await page.goto('/layout.html?as=gm');
        await page.getByRole('button', { name: /^The Drowned Marches/ }).first().click();
        // The whole app opens here: on a cold server its first page takes longer than openTab waits.
        await expect(page.getByRole('navigation', { name: /^(Main|Campaign sections)$/ }).or(page.locator('.top-row--menu-bar')).first()).toBeVisible({ timeout: 20_000 });
        await openTab(page, 'Rules');
        await page.getByRole('button', { name: /^Time and calendar/ }).click();
        const [dawn, dusk] = [page.getByRole('group', { name: 'Dawn' }), page.getByRole('group', { name: 'Dusk' })];
        await expect(dusk).toBeVisible();
        const [one, two] = [(await dawn.boundingBox())!, (await dusk.boundingBox())!];
        expect(two.y).toBeGreaterThanOrEqual(one.y + one.height);
        for (const unit of ['hour', 'minute']) {
          const over = (await dawn.getByRole('textbox', { name: `Dawn: ${unit}` }).boundingBox())!;
          expect((await dusk.getByRole('textbox', { name: `Dusk: ${unit}` }).boundingBox())!.x).toBeCloseTo(over.x, 0);
        }
        await dawn.evaluate((e) => e.scrollIntoView({ block: 'center' }));
        await shot(page, 'dawn-and-dusk');
        await clean(page);
        await dawn.getByRole('textbox', { name: 'Dawn: hour' }).fill('23');
        await page.getByRole('button', { name: 'Set dawn and dusk' }).click();
        await expect(page.getByRole('alert')).toHaveText('Dawn must come before dusk.');
        await shot(page, 'dawn-and-dusk-wrong');
        await clean(page);
        await dawn.getByRole('textbox', { name: 'Dawn: hour' }).fill('7');
        await page.getByRole('button', { name: 'Set dawn and dusk' }).click();
        await expect(page.getByRole('button', { name: /Dawn 07:00, dusk/ })).toBeVisible();
      });
    });
  }
}
