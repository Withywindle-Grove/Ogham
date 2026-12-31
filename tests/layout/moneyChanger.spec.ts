// The money changer's pop-ups (#2266; docs/specs/town.md, TWN10; M79 and M141, approved 2026-12-27 and 2026-12-28) in a
// real browser, over the campaign's page of the layout page (`?changer=player|gm`, src/testing/layoutMoneyChanger.tsx).
// What it checks, in plain words:
//   * the player's: the sum with its fee as M79 draws it; one full-width button; nothing cut with long names, 0, 99, 999
//     and 1,240 coins; still grey bars until it is read, the line with Try again when it can't be, and the line without a
//     connection;
//   * the GM's: the fee with − and +, and the pack's own fee as a plain row;
//   * at 375 px and 1180 px, light and dark: nothing scrolls sideways, every tap is 44 px, and axe finds no serious problem.
// It saves pictures in test-results/layout-screens/money-changer-*.png, to set beside M79 and M141.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

const NAME = 'The Heron Scales';

async function openChanger(page: Page, query: string, name: string | RegExp = NAME) {
  await page.goto(`/layout.html?as=${query.includes('changer=gm') ? 'gm' : 'player'}&${query}`);
  await page.getByRole('button', { name: /The Drowned Marches/ }).click();
  await page.evaluate(() => (window as unknown as { __openChanger: () => void }).__openChanger());
  const popUp = page.getByRole('dialog', { name });
  await expect(popUp).toBeVisible();
  return popUp;
}

async function good(page: Page, picture: string) {
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all(document.getAnimations().map((a) => a.finished.catch(() => undefined)));
  });
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page, '[role="dialog"]')).toEqual([]);
  await page.screenshot({ path: `test-results/layout-screens/money-changer-${picture}.png` });
}

for (const size of [
  { name: 'phone', width: 375, height: 812 },
  { name: 'tablet', width: 1180, height: 820 },
] as const) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`the money changer (${size.name}, ${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme });
      const as = `${size.width}-${scheme}`;

      // Purpose: a typed number gives the sum with the fee taken out, over one button as wide as the pop-up.
      test('a player changes 1,000 bits into herons, with the fee of 3%', async ({ page }) => {
        const popUp = await openChanger(page, 'changer=player');
        await expect(popUp.getByText('The fee, 3%')).toBeVisible();
        await good(page, `start-${as}`);
        await popUp.getByRole('textbox', { name: 'Change: how many' }).fill('1000');
        await expect(popUp.getByText('97 herons')).toBeVisible();
        const button = popUp.getByRole('button', { name: /^Change coins/ });
        const row = (await popUp.locator('.money-changer__sum').boundingBox())!;
        expect((await button.boundingBox())!.width).toBeGreaterThanOrEqual(row.width - 1);
        await good(page, `sum-${as}`);
        await button.click();
        await expect(page.getByText('Changed 1,000 bits into 97 herons.')).toBeVisible();
        // Taken at once: `good` waits for the toast's own end.
        await page.screenshot({ path: `test-results/layout-screens/money-changer-changed-${as}.png` });
      });

      // Purpose: more coins than the purse holds move nothing, and the button says why.
      test('more than the purse holds: the button says how many there are', async ({ page }) => {
        const popUp = await openChanger(page, 'changer=player');
        await popUp.getByRole('textbox', { name: 'Change: how many' }).fill('5000');
        await popUp.getByRole('button', { name: /^Change coins/ }).click();
        await expect(page.getByText('You have 1,240 bits.')).toBeVisible();
        await good(page, `too-many-${as}`);
      });

      // Purpose: + stops at what the purse holds and − at 0, and each says so.
      test('+ and − at their limits', async ({ page }) => {
        const popUp = await openChanger(page, 'changer=player');
        await popUp.getByRole('button', { name: 'Lower Change: how many' }).click();
        await expect(page.getByText('0 at least.')).toBeVisible();
        await good(page, `least-${as}`);
        await page.keyboard.press('Escape');
        await popUp.getByRole('textbox', { name: 'Change: how many' }).fill('1240');
        await popUp.getByRole('button', { name: 'Raise Change: how many' }).click();
        await expect(page.getByText('You have 1,240 bits.')).toBeVisible();
        await good(page, `most-${as}`);
      });

      // Purpose: with a fee that rose meanwhile nothing changes, and the new fee stands in the lines; a refusal is said in
      // the pop-up; an Undo that is refused is said too.
      test('another fee, a refusal, and an Undo refused', async ({ page }) => {
        const popUp = await openChanger(page, 'changer=player');
        const typed = popUp.getByRole('textbox', { name: 'Change: how many' });
        const button = popUp.getByRole('button', { name: /^Change coins/ });
        await typed.fill('1000');
        await page.evaluate(() => (window as unknown as { __fee: (n: number) => Promise<void> }).__fee(10));
        await button.click();
        await expect(popUp.getByText('The fee, 10%')).toBeVisible();
        await expect(popUp.getByText('90 herons')).toBeVisible();
        await good(page, `other-fee-${as}`);
        const shut = await openChanger(page, 'changer=player&refuse=change');
        await shut.getByRole('textbox', { name: 'Change: how many' }).fill('1000');
        await shut.getByRole('button', { name: /^Change coins/ }).click();
        await expect(shut.getByText('The Heron Scales is closed now.')).toBeVisible();
        await good(page, `refused-${as}`);
        const kept = await openChanger(page, 'changer=player&refuse=undo');
        await kept.getByRole('textbox', { name: 'Change: how many' }).fill('1000');
        await kept.getByRole('button', { name: /^Change coins/ }).click();
        await page.getByRole('button', { name: 'Undo' }).click();
        await expect(page.getByText('That row isn’t in this place any more.')).toBeVisible();
        await page.screenshot({ path: `test-results/layout-screens/money-changer-undo-refused-${as}.png` });
      });

      // Purpose: where the setting changes no coins now, each pop-up says so in one line.
      test('no changing of coins', async ({ page }) => {
        await expect((await openChanger(page, 'changer=player&changes=none')).getByText('Nobody changes coins here now.')).toBeVisible();
        await good(page, `none-${as}`);
        await expect((await openChanger(page, 'changer=gm&changes=none')).getByText('The setting has no changing of coins here.')).toBeVisible();
        await good(page, `gm-none-${as}`);
      });

      // Purpose: long names of coins and of the money changer, with 0, 99, 999 and 1,240 coins, wrap and are never cut.
      test('long names and large numbers', async ({ page }) => {
        const popUp = await openChanger(page, 'changer=player&coins=messy&name=long&fee=none', /^The Heron Scales, Weighers/);
        await popUp.getByRole('textbox', { name: 'Change: how many' }).fill('999');
        await good(page, `long-${as}`);
      });

      // Purpose: until its read is in, the pop-up holds still grey bars; a read that fails has its line and Try again.
      test('not read yet, and not read', async ({ page }) => {
        await openChanger(page, 'changer=player&read=wait');
        await good(page, `loading-${as}`);
        const popUp = await openChanger(page, 'changer=player&read=fail');
        await expect(popUp.getByRole('button', { name: 'Try again' })).toBeVisible();
        await good(page, `not-read-${as}`);
      });

      // Purpose: without a connection the pop-up says so, and holds nothing to tap but Close.
      test('without a connection', async ({ page, context }) => {
        const popUp = await openChanger(page, 'changer=player&read=fail');
        await context.setOffline(true);
        await expect(popUp.getByText('You’re offline. Try again when you’re back.')).toBeVisible();
        await expect(popUp.getByRole('button')).toHaveCount(1);
        await good(page, `offline-${as}`);
      });

      // Purpose: the GM's fee is a number with − and +; a fee that the pack gives is a plain row with neither.
      test('the GM’s fee, typed and from the pack', async ({ page }) => {
        const own = await openChanger(page, 'changer=gm');
        await expect(own.getByRole('button', { name: 'Save' })).toBeVisible();
        await good(page, `gm-fee-${as}`);
        const packs = await openChanger(page, 'changer=gm&fee=pack');
        await expect(packs.getByText('5%')).toBeVisible();
        await expect(packs.getByRole('button', { name: 'Save' })).toHaveCount(0);
        await good(page, `gm-pack-fee-${as}`);
      });

      // Purpose: the GM's fee stops at 0 and at 100%, a number over that is refused at Save, and a saved one has a toast with Undo.
      test('the GM’s fee at its limits, and saved', async ({ page }) => {
        const popUp = await openChanger(page, 'changer=gm');
        const typed = popUp.getByRole('textbox');
        for (const [fee, press, words, picture] of [
          ['0', /^Lower/, '0 at least: then nothing is taken.', 'least'],
          ['100', /^Raise/, '100% at most.', 'most'],
          ['250', 'Save', 'A whole number from 0 to 100.', 'over'],
        ] as const) {
          await typed.fill(fee);
          await popUp.getByRole('button', { name: press }).click();
          await expect(page.getByText(words)).toBeVisible();
          await good(page, `gm-${picture}-${as}`);
          await page.keyboard.press('Escape');
        }
        await typed.fill('5');
        await popUp.getByRole('button', { name: 'Save' }).click();
        await expect(page.getByText('The fee to change coins is 5%.')).toBeVisible();
        await page.screenshot({ path: `test-results/layout-screens/money-changer-gm-saved-${as}.png` });
      });
    });
  }
}
