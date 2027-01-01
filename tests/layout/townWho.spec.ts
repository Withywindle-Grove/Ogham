// "Who is in it?" on the GM's page of a town between expeditions (#2278; docs/specs/town.md, TWN13; mockup M130, approved
// 2026-12-27; the phone's by Claude), in a real browser on the layout page's invented lake town (layoutTownPage.ts), at
// 1180 and 375 px, light and dark. What it checks, in plain words:
//   * the pop-up is as M130 draws it: its name with ✕, a circle for each character of the town, picked ones marked, and
//     Next alone in the standard foot; a sheet at the bottom on a phone;
//   * nobody picked says so over it; after Next the run opens at its first question, and then its panel stands over the page;
//   * nothing scrolls sideways, every tap is 44 px, no text is under 14 px, and axe finds no serious problem.
// Each state saves its picture (test-results/layout-screens/town-who-…).
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, allOf, layoutProblems } from './checks.ts';

const still = (sheet: Locator) => sheet.evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)));
const dialog = async (page: Page, name: string) => {
  const sheet = page.getByRole('dialog', { name, exact: true });
  await sheet.waitFor();
  await still(sheet);
  return sheet;
};
async function openWho(page: Page, people = 'crowd') {
  await page.route('https://files.example/**', (route) => route.fulfill({ path: 'src/gallery/invented-harbour-map.svg', contentType: 'image/svg+xml' }));
  await page.goto(`/layout.html?as=gm&session=running&townPage=inn&between=1&checks=both&clock=10&meet=1&people=${people}`);
  await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
  await expect(page.locator('.town-page')).toBeVisible();
  await expect(page.locator('.toast')).toHaveCount(0, { timeout: 15_000 });
  await page.getByRole('button', { name: /^Encounter(: a check is due)?$/ }).click();
  await (await dialog(page, 'Encounter')).getByRole('button', { name: 'Start an encounter' }).click();
  await page.getByRole('checkbox', { name: /Lamp-eater/ }).click();
  await page.getByRole('button', { name: 'Start encounter', exact: true }).click();
  return dialog(page, 'Who is in it?');
}

for (const width of [1180, 375] as const) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`who is in an encounter in a town (${width} px, ${scheme})`, () => {
      test.use({ viewport: { width, height: width === 375 ? 812 : 820 }, colorScheme: scheme, reducedMotion: 'reduce' });
      const shoot = async (page: Page, name: string) => {
        await page.mouse.move(0, 0);
        await page.screenshot({ path: `test-results/layout-screens/town-who-${name}-${width}-${scheme}.png` });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      };

      // Purpose (M130): the circles, those picked marked, and Next alone in the foot; then the refusal, and the run.
      test('the pop-up, nobody picked, and what follows', async ({ page }) => {
        const sheet = await openWho(page);
        const circles = sheet.getByRole('group', { name: 'Who is in it?' }).getByRole('button');
        await expect(sheet.getByRole('button', { pressed: true })).not.toHaveCount(0);
        // A phone's row holds five circles, not four with a gap at its end.
        const tops = await Promise.all([circles.nth(0), circles.nth(4)].map(async (circle) => (await circle.boundingBox())!.y));
        expect(tops[1]).toBe(tops[0]);
        await shoot(page, 'opens');
        for (const circle of await allOf(circles, { atLeast: 8 })) if ((await circle.getAttribute('aria-pressed')) === 'true') await circle.click();
        await sheet.getByRole('button', { name: 'Next' }).click();
        await expect(page.getByText('Pick who is in it.')).toBeVisible();
        await shoot(page, 'nobody');
        await page.keyboard.press('Escape');
        await expect(page.getByText('Pick who is in it.')).toHaveCount(0);

        for (const circle of [circles.nth(0), circles.nth(1)]) await circle.click();
        await expect(sheet.getByRole('button', { pressed: true })).toHaveCount(2);
        const [inside, next, close] = await Promise.all([sheet, sheet.getByRole('button', { name: 'Next' }), sheet.getByRole('button', { name: 'Close' })].map(async (l) => (await l.boundingBox())!));
        // The foot is the standard one, wider than M130's (docs/design/look.md: the buttons fill the row, 56 px high).
        const title = (await sheet.getByRole('heading', { name: 'Who is in it?' }).boundingBox())!;
        expect(Math.abs(next!.x - title.x)).toBeLessThanOrEqual(1);
        expect(next!.x + next!.width).toBeGreaterThan(close!.x + close!.width / 2);
        expect(next!.height).toBeGreaterThanOrEqual(56);
        expect(close!.height).toBeGreaterThanOrEqual(44);
        if (width === 375) expect(Math.abs(inside!.y + inside!.height - 812)).toBeLessThanOrEqual(1);
        await shoot(page, 'picked');

        await sheet.getByRole('button', { name: 'Next' }).click();
        const first = await dialog(page, 'Surprise');
        await shoot(page, 'surprise');
        await first.getByRole('button', { name: 'Close' }).click();
        await expect(page.locator('.encounter-stage__panel')).toBeVisible();
        await shoot(page, 'panel');
      });

      // Purpose (the empty state): with no character in play in the town the pop-up says so, with no Next, and ✕ closes it.
      test('nobody in the town', async ({ page }) => {
        const sheet = await openWho(page, 'none');
        await expect(sheet.getByText('No character is in this town.')).toBeVisible();
        await shoot(page, 'empty');
        await expect(sheet.getByRole('button', { name: 'Next' })).toHaveCount(0);
        await sheet.getByRole('button', { name: 'Close' }).click();
        await expect(sheet).toHaveCount(0);
      });
    });
  }
}
