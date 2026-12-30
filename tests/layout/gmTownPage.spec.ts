// The town on the GM's place page (loop 5b piece E, TC1; spec docs/specs/town-rest.md, seam 4; page 19 TW1, TW1b,
// approved ap-8, with page 23 LA1 winning; trb-1), in a real browser on the layout page's invented river town
// (`?gmTown=under|between`; `&name=long` a 72-character name; `&bare=1` a hamlet with nothing more to say). What it
// checks, in plain words:
//   * during an expedition the card reads "Overview" with Safe and the cost of living, its last part is the watch's
//     box, and a Tables row carries the table's mark with its name in the regular weight; Move on is the one accent;
//   * between expeditions the same page stands, Move on is plain, Start expedition is in ⋯ and nothing is the accent;
//   * a long town name wraps inside the card; a hamlet shows no empty Overview, Tables or watch;
//   * at 375 px and 1024 px, light and dark, and at 375 px with Larger text: nothing scrolls sideways, every tap is
//     44 px, and axe finds no serious problem.
// It saves pictures in test-results/layout-screens (CI keeps them as the layout-screens artifact) for a person to set
// against TW1; not compared pixel by pixel.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';
import { openTimeOptions } from './depart.ts';
import { rulesTile } from './gmTiles.ts';

async function openTown(page: Page, when: 'under' | 'between', extra = '', larger = false) {
  if (larger) await page.addInitScript(() => localStorage.setItem('grimoire.textSize', 'larger'));
  await page.goto(`/layout.html?as=gm&gmTown=${when}${extra}`);
  await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
  await expect(page.locator('.place-page__name')).toBeVisible();
}

const card = (page: Page) => page.locator('.place-page__card');
const shot = (page: Page, name: string) => page.screenshot({ path: `test-results/layout-screens/gm-town-${name}.png`, fullPage: true });

for (const size of [
  { name: 'phone', width: 375, height: 812 },
  { name: 'tablet', width: 1024, height: 768 },
] as const) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`the GM's town on the place page (${size.name}, ${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme });

      // Purpose: during an expedition the card reads Overview, ends with the watch's box, and its Tables row has the
      // table's mark and a name in the regular weight; Move on is the one accent; the page passes the checks.
      test('during an expedition: Overview, the watch last, the Tables row, one accent', async ({ page }) => {
        await openTown(page, 'under');
        await expect(card(page).getByRole('group', { name: 'Overview' })).toHaveText('Overview. Safe. Living: Comfortable, 2 sp a day.');
        const watch = card(page).getByRole('group', { name: 'The watch' });
        await expect(watch.getByText('Heron Warden')).toBeVisible();
        expect(await watch.evaluate((el) => el === el.parentElement?.lastElementChild)).toBe(true);
        const row = page.getByRole('region', { name: 'Tables' }).getByRole('button', { name: /What the locals look like/ });
        await expect(row.locator('.table-item__mark svg')).toBeVisible();
        expect(await row.locator('.table-item__name').evaluate((el) => getComputedStyle(el).fontWeight)).toBe('400');
        expect((await row.boundingBox())!.height).toBeGreaterThanOrEqual(44);
        await expect(page.locator('.button-primary:visible')).toHaveCount(0);
        await expect(page.locator('.raised-tile--accent')).toHaveText('Move on');
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page, '.scene-page')).toEqual([]);
        await shot(page, `under-${size.width}-${scheme}`);
      });

      // Purpose (#1670): between expeditions the page stands where the party stayed; Move on is plain and opens its pop-up;
      // Start expedition is a row of ⋯, so nothing on the page is the accent.
      test('between expeditions: Move on plain and explained, Start expedition in ⋯, no accent', async ({ page }) => {
        await openTown(page, 'between');
        await expect(card(page).getByRole('group', { name: 'Overview' })).toBeVisible();
        const moveOn = page.getByRole('button', { name: 'Move on' });
        await expect(moveOn).not.toHaveClass(/raised-tile--accent/);
        await expect(page.locator('.button-primary:visible, .raised-tile--accent:visible')).toHaveCount(0);
        expect(await layoutProblems(page)).toEqual([]);
        await shot(page, `between-${size.width}-${scheme}`);
        await openTimeOptions(page);
        await expect(page.getByRole('button', { name: 'Start expedition' })).toBeVisible();
        await page.keyboard.press('Escape');
        await moveOn.click();
        const why = page.getByRole('dialog', { name: 'No expedition under way' });
        await expect(why).toBeVisible();
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });

      // Purpose: a 72-character town name wraps inside the card and nothing scrolls sideways.
      test('a long town name wraps inside the card', async ({ page }) => {
        await openTown(page, 'under', '&name=long');
        const name = page.locator('.place-page__name');
        const [n, c] = [await name.boundingBox(), await card(page).boundingBox()];
        expect(n!.x + n!.width).toBeLessThanOrEqual(c!.x + c!.width + 1);
        expect(n!.height).toBeGreaterThan(40);
        expect(await layoutProblems(page)).toEqual([]);
      });

      // Purpose: a hamlet with nothing more to say shows no empty Overview, Tables card or watch's box.
      test('a bare hamlet shows nothing empty', async ({ page }) => {
        await openTown(page, 'under', '&bare=1');
        await expect(await rulesTile(page, 'Region')).toBeVisible();
        await expect(page.getByRole('group', { name: 'Overview' })).toHaveCount(0);
        await expect(page.getByRole('region', { name: 'Tables' })).toHaveCount(0);
        await expect(page.getByRole('group', { name: 'The watch' })).toHaveCount(0);
        expect(await layoutProblems(page)).toEqual([]);
      });
    });
  }
}

// Purpose: at 375 px with Larger text the card's Overview, Tables row and watch keep inside the page, and every tap
// stays 44 px.
test.describe("the GM's town on the place page (375 px, Larger text)", () => {
  test.use({ viewport: { width: 375, height: 812 } });
  test('Larger text keeps the card inside the page', async ({ page }) => {
    await openTown(page, 'under', '&name=long', true);
    await expect(card(page).getByRole('group', { name: 'The watch' })).toBeVisible();
    expect(await layoutProblems(page)).toEqual([]);
    expect(await accessibilityProblems(page, '.scene-page')).toEqual([]);
    await shot(page, 'under-375-larger');
  });
});
