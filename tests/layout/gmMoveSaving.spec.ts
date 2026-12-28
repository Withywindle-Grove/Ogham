// The GM's Scene while a tap shown at once waits for the database, and when it is refused (#2302, #2315; review of PR
// 2338, finding 2), in a real browser on the layout page's invented jetty. No frame draws these states: they are the
// built page and the built pop-up (P-6, "Still saving…"; 92-8). What it checks, in plain words, at 1180 px and 375 px, light and dark:
//   1. A move on its way (that write alone held back, `&net=live` with `window.harnessNet`): Travel is closed, the
//      new place's name and words stand with no eye, and a tap on Move on or Travel says "Still saving…". Once the
//      answer is in, the eyes are there and Move on works again.
//   2. A refused eye on the Region sheet and in Hidden here (`&taps=live` with `window.harnessTaps`): the eye is back as
//      it was, and a pop-up at it says why.
//   3. Everywhere: nothing runs past the screen, no target under 44 px (layoutProblems), and no serious accessibility problem.
// Named pictures go to test-results/layout-screens (2338-…).
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';
import { moveToWreck, openRegion, travelOn } from './gmTiles.ts';

async function openScene(page: Page, more: string) {
  await page.goto(`/layout.html?as=gm&placePage=spot&session=running&map=added&party=six&ways=1${more}`);
  await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
  await expect(page.locator('.place-page__name')).toBeVisible();
  await expect(page.getByText('Opening…')).toHaveCount(0);
  await expect(page.locator('.toast')).toHaveCount(0, { timeout: 15_000 });
  await page.evaluate(() => document.fonts.ready);
}

const flag = (page: Page, name: 'harnessNet' | 'harnessTaps', value: string) => page.evaluate(([key, to]) => Object.assign(window, { [key!]: to }), [name, value]);

for (const size of [
  { name: 'tablet', width: 1180, height: 820 },
  { name: 'phone', width: 375, height: 812 },
] as const) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`the GM's taps on their way (${size.name}, ${size.width} px, ${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme, reducedMotion: 'reduce' });

      const shoot = async (page: Page, name: string) => {
        await page.screenshot({ path: `test-results/layout-screens/2338-${name}-${size.width}-${scheme}.png` });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      };

      // Purpose 1.
      test('a move on its way: the new place with no eye, and why a tap waits', async ({ page }) => {
        test.setTimeout(90_000);
        await openScene(page, '&net=live');
        // To the wreck, which has no words of its own, and back to the jetty, which has.
        await moveToWreck(page);
        await expect(page.locator('.toast')).toHaveCount(0, { timeout: 15_000 });
        await travelOn(page);
        const travel = page.getByRole('dialog', { name: 'Travel', exact: true });
        const eyes = page.locator('.place-page__card .eye-toggle');
        await flag(page, 'harnessNet', 'move_between_places');
        await travel.getByRole('button', { name: /^1\. The jetty – rowing/ }).click();
        await expect(travel).toHaveCount(0);
        await expect(page.locator('.place-page__name')).toContainText('The jetty');
        await expect(page.locator('.place-page__card').getByText('Three things on the jetty are worth a look:')).toBeVisible();
        await expect(eyes).toHaveCount(0);
        await shoot(page, 'move-on-its-way');
        const moveOn = page.getByRole('button', { name: 'Move on', exact: true });
        const saving = page.getByText('Still saving…');
        if ((await moveOn.getAttribute('aria-expanded')) !== 'true') await moveOn.click();
        if (!(await saving.isVisible())) await page.getByRole('button', { name: 'Travel', exact: true }).click();
        await expect(saving).toBeVisible();
        await shoot(page, 'move-still-saving');
        await page.keyboard.press('Escape');
        await expect(saving).toHaveCount(0);
        await page.evaluate(() => (window as unknown as { harnessRelease: () => void }).harnessRelease());
        await expect(eyes).not.toHaveCount(0);
        await expect(async () => {
          await travelOn(page);
          await expect(travel).toBeVisible({ timeout: 500 });
        }).toPass({ timeout: 15_000 });
      });

      /** Taps the first eye of `sheet`, refused: it stands as before, and the pop-up at it says why. */
      const refused = async (page: Page, sheet: Locator, name: string) => {
        const eye = sheet.locator('.eye-toggle').first();
        const before = await eye.getAttribute('aria-checked');
        await flag(page, 'harnessTaps', 'refuse');
        await eye.click();
        await expect(page.getByText("You don't have permission to do that.")).toBeVisible();
        await expect(eye).toHaveAttribute('aria-checked', before!);
        await expect(page.locator('.toast')).toHaveCount(0);
        await shoot(page, name);
      };

      // Purpose 2.
      test('a refused eye on the Region sheet', async ({ page }) => {
        await openScene(page, '&taps=live');
        await refused(page, await openRegion(page, 'Rules'), 'region-eye-refused');
      });

      // Purpose 2.
      test('a refused eye in Hidden here', async ({ page }) => {
        await openScene(page, '&taps=live&outdoors=1&daylight=1&caller=1');
        await page.locator('.place-page__card').getByRole('button', { name: 'Hidden here' }).click();
        await refused(page, page.getByRole('dialog', { name: 'Hidden here' }), 'hidden-eye-refused');
      });
    });
  }
}
