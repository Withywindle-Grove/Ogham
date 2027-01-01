// Start expedition from a town, and a player's suggestion of a place there (#2254, #2255; docs/specs/town.md, TWN14; mockups
// M70 to M74 and M137, approved 2026-12-28, with the tree of places of 2026-12-29 in place of M70's columns; the phone's by
// Claude), in a real browser at 1180 and 375 px, light and dark (src/testing/townStartScenes.tsx). In plain words:
//   * the GM's sheet, from the town's ⋯ menu: the places, who goes, Fast travel and Start; the places alone scroll, and
//     who goes and Start stay in view, also with 60 places more and with sixteen characters;
//   * the way of exploring is one row, two by two on a phone;
//   * Travel time is beside the switch, on a phone over it;
//   * long names wrap; the wait, the failed read and New place;
//   * the player's sheet has Suggest alone at its foot, and nothing of the GM's;
//   * nothing scrolls sideways, every tap is 44 px, no text is under 14 px, and axe finds no serious problem.
// Each test saves its picture.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';
import { openTimeOptions, timeOption } from './depart.ts';

/** The GM's sheet, or the player's; one of them is open. */
const sheet = (page: Page) => page.getByRole('dialog', { name: /^(Start expedition|Suggest a place)$/ });
const level = (page: Page, name: string) => sheet(page).getByRole('region', { name, exact: true });
const box = async (page: Page, name: string) => (await sheet(page).getByRole('button', { name, exact: true }).boundingBox())!;

async function openStart(page: Page, extra = '') {
  await page.goto(`/layout.html?as=gm&townPage=town&between=1&townStart=gm${extra}`);
  await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
  await expect(page.getByRole('heading', { name: 'Sallowmere', level: 2 })).toBeVisible();
  await openTimeOptions(page);
  await timeOption(page, 'Start expedition');
  await expect(sheet(page)).toBeVisible();
}
async function openSuggest(page: Page, extra = '') {
  await page.goto(`/layout.html?as=gm&townPage=town&between=1&townStart=player${extra}`);
  await expect(page.getByRole('dialog', { name: 'Suggest a place' })).toBeVisible();
}
async function clean(page: Page) {
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page)).toEqual([]);
}

for (const width of [1180, 375] as const) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`Start expedition from a town (${width} px, ${scheme})`, () => {
      const height = width === 1180 ? 820 : 812;
      test.use({ viewport: { width, height }, colorScheme: scheme });
      const wide = width === 1180;
      const shot = async (page: Page, name: string) => {
        await page.evaluate(() => document.fonts.ready);
        await page.screenshot({ path: `test-results/layout-screens/town-start-${name}-${width}-${scheme}.png` });
      };

      // Purpose (M70, start-opens): it opens on the places round the town; everybody goes; Start is the one main button.
      test('as it opens', async ({ page }) => {
        await openStart(page);
        await expect(level(page, 'The Pale Shore')).toBeVisible();
        await expect(sheet(page).locator('.button-primary')).toHaveCount(1);
        await expect(sheet(page).getByRole('group', { name: 'Who goes' }).locator('[aria-pressed="false"]')).toHaveCount(0);
        const start = await box(page, 'Start');
        expect(start.height).toBeGreaterThanOrEqual(56);
        expect(start.y + start.height).toBeLessThanOrEqual(height);
        await shot(page, 'opens');
        await clean(page);
      });

      // Purpose (start-picked): a place that the party was at is one tap; it is the same pick in both lists.
      test('Recently visited', async ({ page }) => {
        await openStart(page, '&visited=1');
        const visited = level(page, 'Recently visited');
        await expect(visited.getByRole('button')).toHaveText([/1\. The Toll House ?The Old Causeway/, /The Weir of the Last Ferryman ?Added by you/]);
        await visited.getByRole('button', { name: /The Toll House/ }).click();
        await level(page, 'The Pale Shore').getByRole('button', { name: 'The Old Causeway' }).click();
        await expect(level(page, 'The Old Causeway').getByRole('button', { name: /The Toll House/, pressed: true })).toBeVisible();
        await shot(page, 'visited');
        await clean(page);
      });

      // Purpose (#2255): a player's suggestion stands with the GM's notices in the town, and its tap opens the sheet with the place picked.
      test('a suggestion on the GM’s page', async ({ page }) => {
        await page.goto('/layout.html?as=gm&townPage=town&between=1&townStart=gm&visited=asked');
        await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
        const line = page.getByRole('button', { name: 'Party will travel to the Toll House.', exact: true });
        await expect(line).toBeVisible();
        await shot(page, 'asked');
        await line.click();
        await expect(level(page, 'The Old Causeway').getByRole('button', { name: /The Toll House/, pressed: true })).toBeVisible();
        await clean(page);
      });

      // Purpose (M71, start-world): World's name stands in the first row, once, level with the ✕.
      test('World, and a Region of it', async ({ page }) => {
        await openStart(page);
        await sheet(page).getByRole('button', { name: 'World' }).click();
        await expect(sheet(page).getByText('World', { exact: true }).locator('visible=true')).toHaveCount(1);
        await shot(page, 'world');
        await clean(page);
        await level(page, 'World').getByRole('button', { name: 'The Heather Fells' }).click();
        await expect(level(page, 'The Heather Fells').getByRole('button', { name: 'The Leaning Ring' })).toBeVisible();
      });

      // Purpose (M72, M137): a place with no mark of the pack has the four ways, in one row, two by two on a phone, with no words before them; one stays behind.
      test('a place picked, its way of exploring, and one who stays', async ({ page }) => {
        await openStart(page);
        await level(page, 'The Pale Shore').getByRole('button', { name: 'The Old Causeway' }).click();
        await level(page, 'The Old Causeway').getByRole('button', { name: /The Toll House/ }).click();
        const ways = sheet(page).getByRole('group', { name: 'Way of exploring' });
        await expect(ways).toBeVisible();
        const tops = await ways.getByRole('button').evaluateAll((els) => new Set(els.map((el) => Math.round(el.getBoundingClientRect().y))).size);
        expect(tops).toBe(wide ? 1 : 2);
        await sheet(page).getByRole('button', { name: 'Ash', exact: true }).click();
        await expect(sheet(page).getByRole('button', { name: 'Ash', exact: true })).toHaveAttribute('aria-pressed', 'false');
        await ways.scrollIntoViewIfNeeded();
        await shot(page, 'picked');
        await clean(page);
      });

      // Purpose (M73): the travel time stands beside the switch, on a phone in a row of its own over it, from no time to 99 days.
      test('Fast travel', async ({ page }) => {
        await openStart(page);
        await level(page, 'The Pale Shore').getByRole('button', { name: 'Perch Landing' }).click();
        const fast = sheet(page).getByRole('switch', { name: 'Fast travel' });
        await fast.click();
        const [toggle, more] = [(await fast.boundingBox())!, await box(page, 'More Travel time')];
        if (wide) expect(Math.abs(toggle.y + toggle.height / 2 - (more.y + more.height / 2))).toBeLessThanOrEqual(2);
        else expect(more.y + more.height).toBeLessThanOrEqual(toggle.y);
        await shot(page, 'fast');
        await clean(page);
        const button = sheet(page).getByRole('button', { name: 'More Travel time' });
        await button.evaluate((el) => {
          for (let n = 1; n < 99; n += 1) setTimeout(() => (el as HTMLElement).click(), 0);
        });
        await expect(sheet(page).getByText('99 days')).toBeVisible();
        await clean(page);
      });

      // Purpose: 60 places and sixteen characters push nothing out: the places alone scroll.
      test('many places and many characters', async ({ page }) => {
        await openStart(page, '&land=many&goes=many');
        const before = await box(page, 'Start');
        expect(before.y + before.height).toBeLessThanOrEqual(height);
        const more = sheet(page).getByRole('button', { name: /^Show \d+ more$/ });
        await more.scrollIntoViewIfNeeded();
        expect((await box(page, 'Start')).y).toBeCloseTo(before.y, 0);
        await more.click();
        await level(page, 'The Pale Shore').getByRole('button', { name: 'Reed isle 60' }).click();
        await shot(page, 'many');
        await clean(page);
      });

      // Purpose: long names wrap and are never cut.
      test('long names', async ({ page }) => {
        await openStart(page, '&land=long');
        await level(page, 'The Pale Shore').getByRole('button', { name: /^The Seventh Lantern Causeway/ }).click();
        await expect(sheet(page).getByText('999')).toBeVisible();
        await shot(page, 'long');
        await clean(page);
      });

      // Purpose: Start with nothing picked says why, at the button; a new place has its field.
      test('nothing picked, and a new place', async ({ page }) => {
        await openStart(page);
        await sheet(page).getByRole('button', { name: 'Start', exact: true }).click();
        await expect(page.getByText('Pick a Location first')).toBeVisible();
        await shot(page, 'why');
        await page.keyboard.press('Escape');
        await sheet(page).getByRole('button', { name: 'New place' }).click();
        await sheet(page).getByLabel('New place').fill('The Weir of the Last Ferryman');
        await expect(sheet(page).getByRole('group', { name: 'Way of exploring' })).toBeAttached();
        await sheet(page).getByLabel('New place').scrollIntoViewIfNeeded();
        await shot(page, 'new-place');
        await clean(page);
      });

      // Purpose: grey bars until the places are read; a failed read says so and offers no place, and Try again
      // reads them.
      test('the wait, and a read that failed', async ({ page }) => {
        await openStart(page, '&places=wait');
        await expect(sheet(page).getByRole('status', { name: 'Loading the places' }).or(sheet(page).getByLabel('Loading the places'))).toBeVisible();
        await shot(page, 'wait');
        await openStart(page, '&places=fail');
        await expect(sheet(page).getByText(/The places couldn't be read/)).toBeVisible();
        // Nothing starts before the read, so a new place isn't offered either.
        await expect(sheet(page).getByRole('button', { name: 'New place' })).toHaveCount(0);
        await shot(page, 'failed');
        await clean(page);
        await page.evaluate(() => Object.assign(window, { __placesRead: true }));
        await sheet(page).getByRole('button', { name: 'Try again' }).click();
        await expect(level(page, 'The Pale Shore')).toBeVisible();
      });

      // Purpose (M74): the player's sheet has the places they know and Suggest, as wide as the sheet, and nothing of the GM's.
      test('a player suggests a place', async ({ page }) => {
        await openSuggest(page);
        await level(page, 'The Pale Shore').getByRole('button', { name: 'The Leaning Light' }).click();
        for (const name of ['Who goes', 'Way of exploring']) await expect(sheet(page).getByRole('group', { name })).toHaveCount(0);
        await expect(sheet(page).getByRole('switch')).toHaveCount(0);
        await expect(sheet(page).getByText('New place')).toHaveCount(0);
        await shot(page, 'suggest');
        await clean(page);
      });

      // Purpose: no places, many, long names, the wait and the failed read of the player's sheet.
      test('the player’s other states', async ({ page }) => {
        await openSuggest(page, '&visited=none');
        await expect(sheet(page).getByText('No places yet.')).toBeVisible();
        await shot(page, 'suggest-none');
        await clean(page);
        await openSuggest(page, '&visited=many');
        const button = await box(page, 'Suggest');
        expect(button.y + button.height).toBeLessThanOrEqual(height);
        await clean(page);
        await openSuggest(page, '&visited=long');
        await level(page, 'The Pale Shore').getByRole('button', { name: /^The Seventh Lantern Causeway/ }).click();
        await shot(page, 'suggest-long');
        await clean(page);
        await openSuggest(page, '&read=wait');
        await expect(sheet(page).getByLabel('Loading the places')).toBeVisible();
        await openSuggest(page, '&read=fail');
        await expect(sheet(page).getByText(/The places couldn't be read/)).toBeVisible();
        await shot(page, 'suggest-failed');
        await clean(page);
      });
    });
  }
}
