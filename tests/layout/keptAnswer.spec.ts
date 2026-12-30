// What a service in a town answered, in the thing's pop-up on the Pack tab after Collect (#2682; docs/specs/town.md, TWN9;
// twn-82, approved 2026-12-30; the phone's by Claude), on the app's own screen of the layout page
// (`?new=pack&p1=four&packPage=worth&packState=answered`, src/testing/layoutPackStates.ts), at 1180 and 375 px, light and
// dark. In plain words:
//   * the service's name, then the answer with its own line breaks, after the thing's words and over its places;
//   * at length it wraps, and the buttons at the foot stay in view; two answers are two lines;
//   * a thing with no answer has no such part;
//   * nothing scrolls sideways, every tap is 44 px, no text is under 14 px, and axe finds no serious problem.
// Each test saves its picture.
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems, waitForSettled } from './checks.ts';
import { openTab } from './playerTabs.ts';

async function openThing(page: Page, state: string, name = 'Plain silver ring'): Promise<Locator> {
  await page.goto(`/layout.html?as=player&new=pack&p1=four&packPage=worth${state && `&packState=${state}`}`);
  await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
  await openTab(page, 'Pack');
  await page.locator('.pack-page .thing-row__open').filter({ hasText: name }).first().click();
  const popup = page.getByRole('dialog', { name });
  await expect(popup).toBeVisible();
  return popup;
}

for (const width of [1180, 375] as const) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`a service's answer on the Pack tab (${width} px, ${scheme})`, () => {
      test.use({ viewport: { width, height: width === 1180 ? 820 : 812 }, colorScheme: scheme });
      const shot = (page: Page, name: string) => page.screenshot({ path: `test-results/layout-screens/kept-answer-${name}-${width}-${scheme}.png` });
      const clean = async (page: Page, popup: Locator) => {
        expect(await popup.evaluate((el) => el.scrollWidth - el.clientWidth), 'nothing spills in the pop-up').toBeLessThanOrEqual(0);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page, '[role="dialog"]')).toEqual([]);
      };

      // Purpose (twn-82): the answer stands between the thing's words and its places, on two lines as the GM wrote it.
      test('one answer', async ({ page }) => {
        const popup = await openThing(page, 'answered');
        const answer = popup.locator('.kept-answer');
        await expect(answer).toHaveCount(1);
        await waitForSettled(page, 'the pop-up');
        expect(await answer.innerText()).toBe('Item, looked over It is a ferry pass from the old crossing.\nThe name on it has been scratched out.');
        const [words, at, places] = await Promise.all([popup.getByText('A thin band of tarnished silver'), answer, popup.locator('.place-tiles')].map(async (part) => (await part.boundingBox())!));
        expect(at!.y).toBeGreaterThanOrEqual(words!.y + words!.height);
        expect(places!.y).toBeGreaterThanOrEqual(at!.y + at!.height);
        await shot(page, 'one');
        await clean(page, popup);
      });

      // Purpose: a long name of the service and a long answer wrap, and Drop stays in view.
      test('a long answer', async ({ page }) => {
        const popup = await openThing(page, 'answeredLong');
        await expect(popup.locator('.kept-answer')).toHaveCount(1);
        await waitForSettled(page, 'the pop-up');
        await expect(popup.getByRole('button', { name: /^Drop/ })).toBeInViewport({ ratio: 1 });
        await shot(page, 'long');
        await clean(page, popup);
      });

      // Purpose: two services answered on one thing: a line for each, the first first.
      test('two answers', async ({ page }) => {
        const popup = await openThing(page, 'answeredTwo');
        await expect(popup.locator('.kept-answer .book-label')).toHaveText(['Item, looked over', 'Bone reading']);
        await waitForSettled(page, 'the pop-up');
        await shot(page, 'two');
        await clean(page, popup);
      });

      // Purpose: a thing with no answer has no such part, beside one that has.
      test('no answer', async ({ page }) => {
        const popup = await openThing(page, 'answered', 'Bone whistle');
        await waitForSettled(page, 'the pop-up');
        await expect(popup.locator('.kept-answer')).toHaveCount(0);
        await shot(page, 'none');
      });
    });
  }
}
