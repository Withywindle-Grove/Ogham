// Time on the GM's page of a town (#2276; docs/specs/town.md, TWN13; mockups M75 and M58, approved 2026-12-27; the phone's
// by Claude), in a real browser on the layout page's invented lake town (layoutTownPage.ts), at 1180 and 375 px, light and
// dark. What it checks, in plain words:
//   * ⋯ Advance time has the four times of day in one line, the next one first, over the number, and covers nothing;
//   * a pick names the button and clears the number, a number takes the pick away; at night Dawn stands first, and the
//     GM's own hours count;
//   * the ⋯ menu has no downtime;
//   * the header, whole and folded, names the session, with no turn and no step;
//   * nothing scrolls sideways, every tap is 44 px, no text is under 14 px, and axe finds no serious problem.
// Each state saves its picture (test-results/layout-screens/town-time-…).
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

async function openTown(page: Page, extra = '') {
  await page.route('https://files.example/**', (route) => route.fulfill({ path: 'src/gallery/invented-harbour-map.svg', contentType: 'image/svg+xml' }));
  await page.goto(`/layout.html?as=gm&session=running&townPage=town${extra}`);
  await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
  await expect(page.locator('.town-page')).toBeVisible();
  await expect(page.locator('.toast')).toHaveCount(0, { timeout: 15_000 });
}
const menu = async (page: Page) => {
  await page.getByRole('button', { name: 'Time options' }).click();
  return page.locator('.more-menu__panel');
};
async function openSheet(page: Page, extra = '') {
  await openTown(page, extra);
  await (await menu(page)).getByRole('button', { name: 'Advance time' }).click();
  const sheet = page.getByRole('dialog', { name: 'Advance time', exact: true });
  await sheet.waitFor();
  await sheet.evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)));
  return sheet;
}
const box = async (l: Locator) => (await l.boundingBox())!;
const times = (sheet: Locator) => sheet.getByRole('group', { name: 'Time of day' }).getByRole('button');

for (const width of [1180, 375] as const) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`time in a town (${width} px, ${scheme})`, () => {
      test.use({ viewport: { width, height: width === 375 ? 812 : 820 }, colorScheme: scheme, reducedMotion: 'reduce' });
      const shoot = async (page: Page, name: string) => {
        await page.mouse.move(0, 0);
        await page.screenshot({ path: `test-results/layout-screens/town-time-${name}-${width}-${scheme}.png` });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      };

      // Purpose (M75): the four stand in one line, whole, beside the ✕, over the number; each choice clears the other.
      test('the pop-up: nothing picked, Dusk picked, a number', async ({ page }) => {
        const sheet = await openSheet(page, '&clock=10');
        await expect(times(sheet)).toHaveText(['Midday', 'Dusk', 'Midnight', 'Dawn']);
        const four = await Promise.all((await times(sheet).all()).map(box));
        for (const b of four) {
          expect(Math.abs(b.y - four[0]!.y)).toBeLessThanOrEqual(1);
          expect(b.height).toBeGreaterThanOrEqual(44);
        }
        expect(await times(sheet).evaluateAll((els) => els.filter((el) => el.scrollWidth > el.clientWidth + 1).length)).toBe(0);
        const [close, number] = [await box(sheet.getByRole('button', { name: 'Close' })), await box(sheet.locator('.time-row'))];
        expect(close.x).toBeGreaterThanOrEqual(four[3]!.x + four[3]!.width);
        // M75: a gap between the two ways, wider than between the rows of one; on a phone the number is as wide as its units.
        expect(number.y - four[0]!.y - four[0]!.height).toBeGreaterThanOrEqual(36);
        if (width === 375) expect(Math.abs((await box(sheet.locator('.stepper'))).width - (await box(sheet.locator('.time-row__units'))).width)).toBeLessThanOrEqual(1);
        await shoot(page, 'nothing');
        await sheet.getByRole('button', { name: 'Advance time' }).click();
        await expect(sheet.getByRole('alert')).toHaveText('Pick a time of day, or tap + or −.');
        await shoot(page, 'says-why');
        await sheet.getByRole('button', { name: 'Dusk' }).click();
        await expect(sheet.getByRole('button', { name: 'Advance to dusk' })).toBeVisible();
        await shoot(page, 'dusk');
        await sheet.getByRole('button', { name: 'Hours' }).click();
        for (let i = 0; i < 2; i += 1) await sheet.getByRole('button', { name: 'More hours' }).click();
        await expect(sheet.getByRole('button', { name: 'Advance 3 hours' })).toBeVisible();
        await expect(sheet.getByRole('button', { name: 'Dusk', pressed: true })).toHaveCount(0);
        await shoot(page, 'number');
      });

      // Purpose (M75; twn-53): after midnight Dawn stands first; the GM's own dusk counts.
      test("the pop-up at night, and by the GM's own hours", async ({ page }) => {
        await expect(times(await openSheet(page, '&clock=25'))).toHaveText(['Dawn', 'Midday', 'Dusk', 'Midnight']);
        await shoot(page, 'night');
        const own = await openSheet(page, '&clock=19&hours=own');
        await expect(times(own)).toHaveText(['Dusk', 'Midnight', 'Dawn', 'Midday']);
        await shoot(page, 'own-hours');
        await own.getByRole('button', { name: 'Dusk' }).click();
        await own.getByRole('button', { name: 'Advance to dusk' }).click();
        await expect(page.getByRole('button', { name: /20:00\. Advance time$/ }).first()).toBeAttached();
      });

      // Purpose (r72): the menu of a town has no downtime, on an expedition and after it.
      test('the ⋯ menu', async ({ page }) => {
        for (const [name, extra] of [['menu', ''], ['menu-between', '&between=1']] as const) {
          await openTown(page, extra);
          const panel = await menu(page);
          await expect(panel.getByRole('button', { name: 'Advance time' })).toBeVisible();
          await expect(panel.getByRole('button', { name: /downtime/i })).toHaveCount(0);
          await shoot(page, name);
        }
      });

      // Purpose (twn-2, twn-8; M58): the header names the session alone; folded too, with no Next turn, in the same face.
      test('the header, whole and folded', async ({ page }) => {
        await openTown(page);
        await expect(page.locator('.scene-bar__session').first()).toHaveText('Session 1');
        await expect(page.getByRole('button', { name: 'Next turn' })).toHaveCount(0);
        await shoot(page, 'header');
        const face = await page.locator('.scene-bar__session').first().evaluate((el) => getComputedStyle(el).fontFamily);
        // The tiles open, and room under the page, so there is a way to scroll.
        for (const name of ['Anselm Pike', 'The Tallow Hands', 'Drawn bridges', 'The watch']) await page.getByRole('button', { name, exact: true }).click();
        await page.addStyleTag({ content: '.gm__main { padding-bottom: 1200px !important; }' });
        const folded = page.locator('.top-row__fold-turn .scene-bar__session');
        await expect
          .poll(async () => {
            await page.evaluate(() => window.scrollTo(0, 0));
            for (const y of [100, 200, 300, width === 375 ? 800 : 400]) await page.evaluate((to) => new Promise((done) => (window.scrollTo(0, to), requestAnimationFrame(done))), y);
            return folded.count();
          })
          .toBe(1);
        await expect(folded).toHaveText('Session 1');
        expect(await folded.evaluate((el) => getComputedStyle(el).fontFamily)).toBe(face);
        await expect(page.getByRole('button', { name: 'Next turn' })).toHaveCount(0);
        await shoot(page, 'folded');
      });
    });
  }
}
