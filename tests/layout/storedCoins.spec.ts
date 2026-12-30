// Coins stored at the money changer (#2268; docs/specs/town.md, TWN10; M80, M135, M136, approved 2026-12-27, and M142,
// approved 2026-12-28) in a real browser, on the layout page's lake town (`?changer=player|gm&stores=1`,
// src/testing/layoutMoneyChanger.tsx). What it checks, in plain words:
//   * the player's tab: nothing stored, 40 crowns stored, a deposit, a withdrawal with its fee and without, the refusals,
//     and Waiting for the GM with Cancel;
//   * the GM's notice on the Scene, and the pop-up it opens: the fee as the app has it and as the GM sets it, its limits, a
//     refusal, a setting that stores no coins any more, still grey bars, and the line with Try again;
//   * long names with 99, 999 and 1,240 coins are never cut;
//   * at 375 px and 1180 px, light and dark: nothing scrolls sideways, every tap is 44 px, and axe finds no serious problem.
// It saves pictures in test-results/layout-screens/stored-coins-*.png, to set beside those mockups.
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

const NOTICE = 'Wren of the Lantern Wardens takes out stored coins.';

async function openStored(page: Page, query: string, name: string | RegExp = 'The Heron Scales') {
  await page.goto(`/layout.html?as=player&changer=player&${query.includes('stores=') ? '' : 'stores=1&'}${query}`);
  await page.getByRole('button', { name: /The Drowned Marches/ }).click();
  await page.evaluate(() => (window as unknown as { __openChanger: () => void }).__openChanger());
  const popUp = page.getByRole('dialog', { name });
  await popUp.getByRole('button', { name: 'Stored coins' }).click();
  return popUp;
}
async function gmScene(page: Page, query: string) {
  await page.goto(`/layout.html?as=gm&changer=gm&stores=1&stored=waits&${query}`);
  await page.getByRole('button', { name: /The Drowned Marches/ }).click();
  const notice = page.getByRole('button', { name: NOTICE });
  await expect(notice).toBeVisible();
  return notice;
}
async function gmPopUp(page: Page, query: string) {
  await (await gmScene(page, query)).click();
  return page.getByRole('dialog', { name: 'Stored coins' });
}
const button = (popUp: Locator, name: string) => popUp.getByRole('button', { name, exact: true });

async function good(page: Page, picture: string) {
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all(document.getAnimations().filter((a) => a.effect?.getComputedTiming().iterations !== Infinity).map((a) => a.finished.catch(() => undefined)));
  });
  expect(await layoutProblems(page)).toEqual([]);
  if ((await page.getByRole('dialog').count()) > 0) expect(await accessibilityProblems(page, '[role="dialog"]')).toEqual([]);
  await shot(page, picture);
}
/** Taken at once: `good` waits for a toast's own end. */
const shot = (page: Page, picture: string) => page.screenshot({ path: `test-results/layout-screens/stored-coins-${picture}.png` });

for (const size of [
  { name: 'phone', width: 375, height: 812 },
  { name: 'tablet', width: 1180, height: 820 },
] as const) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`stored coins (${size.name}, ${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme });
      const as = `${size.width}-${scheme}`;

      // Purpose: nothing stored has its line and Deposit alone; a deposit shows what is stored after, and has a toast with Undo.
      test('nothing stored, and a deposit', async ({ page }) => {
        const popUp = await openStored(page, '');
        await expect(popUp.getByText('No coins stored.')).toBeVisible();
        await expect(button(popUp, 'Withdraw')).toHaveCount(0);
        await good(page, `none-${as}`);
        await button(popUp, 'Deposit').click();
        await popUp.getByRole('button', { name: 'crowns' }).click();
        await popUp.getByRole('textbox', { name: 'Deposit: how many' }).fill('20');
        await expect(popUp.getByText('Stored after')).toBeVisible();
        await good(page, `deposit-${as}`);
        await button(popUp, 'Deposit').click();
        await expect(page.getByText('Stored 20 crowns.')).toBeVisible();
        await shot(page, `deposited-${as}`);
      });

      // Purpose: where coins are changed and stored, the change stands under the two tabs, as M79 draws it.
      test('the change, under the tabs', async ({ page }) => {
        const popUp = await openStored(page, 'stored=some');
        await button(popUp, 'Change coins').first().click();
        await popUp.getByRole('textbox', { name: 'Change: how many' }).fill('1000');
        await expect(popUp.getByText('97 herons')).toBeVisible();
        await good(page, `change-tab-${as}`);
      });

      // Purpose: the rows of what is stored; a withdrawal has its fee, and then waits for the GM; Cancel brings the rows back.
      test('40 crowns: the rows, a withdrawal with its fee, Waiting, and Cancel', async ({ page }) => {
        const popUp = await openStored(page, 'stored=some');
        await expect(popUp.getByText('The fee to take them out now, 10%')).toBeVisible();
        await good(page, `held-${as}`);
        await button(popUp, 'Withdraw').click();
        await expect(popUp.getByText('36 crowns')).toBeVisible();
        await good(page, `withdraw-${as}`);
        await button(popUp, 'Withdraw').click();
        await expect(popUp.getByText('Waiting for the GM')).toBeVisible();
        await good(page, `waits-${as}`);
        await button(popUp, 'Cancel').click();
        await expect(page.getByText('Cancelled. 40 crowns stay stored.')).toBeVisible();
        await shot(page, `cancelled-${as}`);
      });

      // Purpose: with no fee a withdrawal has no line for one, and the coins move at the tap.
      test('a withdrawal with no fee', async ({ page }) => {
        const popUp = await openStored(page, 'stores=free&stored=some');
        await button(popUp, 'Withdraw').click();
        await expect(popUp.getByText('The fee', { exact: false })).toHaveCount(0);
        await good(page, `withdraw-free-${as}`);
        await button(popUp, 'Withdraw').click();
        await expect(page.getByText('Took out 40 crowns.')).toBeVisible();
        await shot(page, `took-${as}`);
      });

      // Purpose: more than there is moves nothing and the button says so; a refusal is said in the pop-up, a cancel's too.
      test('what is refused', async ({ page }) => {
        const popUp = await openStored(page, 'stored=some&refuse=store');
        await button(popUp, 'Withdraw').click();
        await popUp.getByRole('textbox', { name: 'Withdraw: how many' }).fill('41');
        await button(popUp, 'Withdraw').click();
        await expect(page.getByText('You have 40 crowns stored.')).toBeVisible();
        await good(page, `too-many-${as}`);
        await page.keyboard.press('Escape');
        await popUp.getByRole('textbox', { name: 'Withdraw: how many' }).fill('40');
        await button(popUp, 'Withdraw').click();
        await expect(popUp.getByText('The Heron Scales is closed now.')).toBeVisible();
        await good(page, `refused-${as}`);
        const waits = await openStored(page, 'stored=waits&refuse=store');
        await button(waits, 'Cancel').click();
        await expect(waits.getByText('The Heron Scales is closed now.')).toBeVisible();
        await good(page, `cancel-refused-${as}`);
      });

      // Purpose: three coins of long names, 99, 999 and 1,240 of them, wrap and are never cut.
      test('long names and large numbers', async ({ page }) => {
        const popUp = await openStored(page, 'coins=messy&name=long&stored=messy', /^The Heron Scales, Weighers/);
        await expect(popUp.getByText('999 silver herons of the lake')).toBeVisible();
        await good(page, `long-${as}`);
      });

      // Purpose: the GM's notice stands on the Scene and opens the coins, the app's fee and what Wren gets; the GM's own fee
      // stops at 0 and at the coins' worth; Confirm has a toast with Undo.
      test('the GM’s notice, the fee and Confirm', async ({ page }) => {
        const notice = await gmScene(page, '');
        await good(page, `gm-notice-${as}`);
        await notice.click();
        const popUp = page.getByRole('dialog', { name: 'Stored coins' });
        await expect(popUp.getByText('36 crowns')).toBeVisible();
        await good(page, `gm-${as}`);
        const less = popUp.getByRole('button', { name: 'Less the fee' });
        for (let n = 0; n < 4; n += 1) await less.click();
        await expect(popUp.getByText('40 crowns', { exact: true })).toBeVisible();
        await good(page, `gm-no-fee-${as}`);
        await less.click();
        await expect(page.getByText('0 at least.')).toBeVisible();
        await good(page, `gm-least-${as}`);
        await page.keyboard.press('Escape');
        const more = popUp.getByRole('button', { name: 'More the fee' });
        for (let n = 0; n < 41; n += 1) await more.click();
        await expect(page.getByText('40 crowns at most.')).toBeVisible();
        await good(page, `gm-most-${as}`);
        await page.keyboard.press('Escape');
        await less.click();
        await button(popUp, 'Confirm').click();
        await expect(page.getByText('Wren of the Lantern Wardens got 1 crown.')).toBeVisible();
        await shot(page, `gm-confirmed-${as}`);
      });

      // Purpose: the GM's Cancel closes the pop-up, and a toast says that the coins stay.
      test('the GM’s Cancel', async ({ page }) => {
        await button(await gmPopUp(page, ''), 'Cancel').click();
        await expect(page.getByText('Cancelled. 40 crowns stay stored.')).toBeVisible();
        await shot(page, `gm-cancelled-${as}`);
      });

      // Purpose: a refusal, and a read that waits or fails, each have their own line.
      test('the GM’s pop-up when it can’t confirm', async ({ page }) => {
        const refused = await gmPopUp(page, 'refuse=store');
        await button(refused, 'Confirm').click();
        await expect(refused.getByText('The Heron Scales is closed now.')).toBeVisible();
        await good(page, `gm-refused-${as}`);
        for (const how of ['wait', 'fail']) {
          const notice = await gmScene(page, '');
          await page.evaluate((held) => (window as unknown as { __holdStores: (h: string) => void }).__holdStores(held), how);
          await notice.click();
          const popUp = page.getByRole('dialog', { name: 'Stored coins' });
          if (how === 'fail') await expect(popUp.getByRole('button', { name: 'Try again' })).toBeVisible();
          await good(page, `gm-${how}-${as}`);
        }
      });

      // Purpose: what changed between the notice and its tap has its own line: the setting, the coins, the request.
      for (const [hook, words, picture] of [
        ['__dropStores', 'They stay where they are', 'gm-gone'],
        ['__fewerStored', 'Fewer coins are stored now than that.', 'gm-fewer'],
        ['__endRequest', 'This no longer waits for you.', 'gm-ended'],
      ] as const) {
        test(`the GM’s pop-up: "${words}"`, async ({ page }) => {
          const notice = await gmScene(page, '');
          await page.evaluate((name) => (window as unknown as Record<string, () => void>)[name]!(), hook);
          await notice.click();
          await expect(page.getByText(words, { exact: false })).toBeVisible();
          await good(page, `${picture}-${as}`);
        });
      }

      // Purpose: a player whose request the store no longer covers reads so, and can cancel.
      test('a request that the store no longer covers', async ({ page }) => {
        await page.goto('/layout.html?as=player&changer=player&stores=1&stored=waits');
        await page.getByRole('button', { name: /The Drowned Marches/ }).click();
        await page.evaluate(() => (window as unknown as { __fewerStored: () => void }).__fewerStored());
        await page.evaluate(() => (window as unknown as { __openChanger: () => void }).__openChanger());
        const popUp = page.getByRole('dialog', { name: 'The Heron Scales' });
        await popUp.getByRole('button', { name: 'Stored coins' }).click();
        await expect(popUp.getByText('Fewer coins are stored now than that.', { exact: false })).toBeVisible();
        await good(page, `waits-fewer-${as}`);
      });
    });
  }
}
