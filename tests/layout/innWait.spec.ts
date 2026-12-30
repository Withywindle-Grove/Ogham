// What waits about a room or a day of living in a town (#2271, #2272, #2275; docs/specs/town.md, TWN11, TWN12; mockups M94
// to M96 and M144, approved 2026-12-27 and 2026-12-28; the phone's by Claude), in a real browser on their own test page
// (src/testing/innWaitScenes.tsx), at 1180 and 375 px, light and dark. What it checks, in plain words:
//   * the notice is one line in a tile, with its icon, for the player and for the GM;
//   * the pop-up of a night, of a day of living, of a room left behind and of one paid afterwards; the sum in the button;
//   * the GM's says who has not answered; more nights make the sum higher and move no button;
//   * too little coin, and an answer that came first, are said over the buttons;
//   * long names, 99 nights and a high price; nothing left;
//   * nothing scrolls sideways, every tap is 44 px, no text is under 14 px, and axe finds no serious problem.
// Each test saves its picture.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

const open = (page: Page, who: 'player' | 'gm', wait: string) => page.goto(`/layout.html?as=${who}&innWait=${who}&wait=${wait}`);

async function clean(page: Page) {
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page)).toEqual([]);
}

for (const width of [1180, 375] as const) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`what waits about a room (${width} px, ${scheme})`, () => {
      test.use({ viewport: { width, height: width === 1180 ? 820 : 812 }, colorScheme: scheme });
      const shot = (page: Page, name: string) => page.screenshot({ path: `test-results/layout-screens/inn-wait-${name}-${width}-${scheme}.png` });
      const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name });
      const NIGHT = /room is not paid\.$/;
      const DAY = /lifestyle is not paid\.$/;
      const KEEP = /^Does .+ keep the room\?$/;

      for (const who of ['player', 'gm'] as const) {
        // Purpose: a tile for each thing that waits, one below the other, each of one line of words on a wide page.
        test(`the notices of the ${who}`, async ({ page }) => {
          await open(page, who, 'all');
          for (const words of [NIGHT, DAY, KEEP]) await expect(button(page, words)).toBeVisible();
          await shot(page, `${who}-notices`);
          await clean(page);
        });

        // Purpose (M96): a night not paid: Give up the room beside the one main button, which alone holds the sum.
        test(`a night not paid, for the ${who}`, async ({ page }) => {
          await open(page, who, 'night');
          await button(page, NIGHT).click();
          const sheet = page.getByRole('dialog', { name: /room$/ });
          await expect(sheet.getByRole('button', { name: 'Give up the room' })).toBeVisible();
          await expect(sheet.getByRole('button', { name: /^Pay .+8 heron/ })).toBeVisible();
          await expect(sheet.getByText(who === 'gm' ? /has not paid\.$/ : 'Not paid')).toBeVisible();
          await shot(page, `${who}-night`);
          await clean(page);
          await sheet.getByRole('button', { name: /^Pay/ }).click();
          await expect(sheet).toHaveCount(0);
          await expect(button(page, 'Undo')).toBeVisible();
          await expect(button(page, NIGHT)).toHaveCount(0);
        });

        // Purpose: a day of living not paid has one button; what comes of not paying is in the words.
        test(`a day of living not paid, for the ${who}`, async ({ page }) => {
          await open(page, who, 'day');
          await button(page, DAY).click();
          const sheet = page.getByRole('dialog', { name: /lifestyle$/ });
          await expect(sheet.getByText('Pay by nightfall.')).toBeVisible();
          await expect(sheet.getByRole('button', { name: /^Pay .+5 heron/ })).toBeVisible();
          await shot(page, `${who}-day`);
          await clean(page);
          await open(page, who, 'dayroom');
          await button(page, DAY).click();
          await expect(sheet.getByText('Pay by nightfall, or find another place to sleep.')).toBeVisible();
          await clean(page);
        });

        // Purpose (M94, M144): the question of a room left behind; more nights make the sum higher, and − + stay in place.
        test(`a room left behind, for the ${who}`, async ({ page }) => {
          await open(page, who, 'left');
          await button(page, KEEP).click();
          const sheet = page.getByRole('dialog', { name: /room$/ });
          const more = sheet.getByRole('button', { name: /^More/ });
          await expect(sheet.getByRole('button', { name: /^Keep the room for 1 night/ })).toBeVisible();
          await shot(page, `${who}-left`);
          await clean(page);
          const before = (await more.boundingBox())!;
          await more.click();
          await more.click();
          await expect(sheet.getByRole('button', { name: /^Keep the room for 3 nights.+24 heron/ })).toBeVisible();
          const after = (await more.boundingBox())!;
          expect(Math.abs(after.x - before.x) + Math.abs(after.y - before.y)).toBeLessThan(1);
          await shot(page, `${who}-left-more`);
          await clean(page);
        });

        // Purpose (M95): a room that is paid afterwards: how many nights, and one button.
        test(`a room paid afterwards, for the ${who}`, async ({ page }) => {
          await open(page, who, 'after');
          await button(page, NIGHT).click();
          const sheet = page.getByRole('dialog', { name: /room$/ });
          await expect(sheet.getByText('3 nights', { exact: true })).toBeVisible();
          await expect(sheet.getByRole('button', { name: 'Give up the room' })).toHaveCount(0);
          await shot(page, `${who}-after`);
          await clean(page);
        });
      }

      // Purpose: a refusal stands over the buttons and names the missing coins; an answer that came first leaves no button.
      test('too little coin, and an answer that came first', async ({ page }) => {
        await open(page, 'player', 'night&refuse=coins');
        await button(page, NIGHT).click();
        await button(page, /^Pay/).click();
        await expect(page.getByRole('alert')).toHaveText(/^You need 3 heron.* more\.$/);
        const [why, pay] = [(await page.getByRole('alert').boundingBox())!, (await button(page, /^Pay/).boundingBox())!];
        expect(why.y + why.height).toBeLessThanOrEqual(pay.y);
        await shot(page, 'coins');
        await clean(page);
        await open(page, 'player', 'left&refuse=gone');
        await button(page, KEEP).click();
        await button(page, /^Keep the room/).click();
        await expect(page.getByRole('alert')).toBeVisible();
        await expect(button(page, /^Keep the room/)).toHaveCount(0);
        await shot(page, 'gone');
        await clean(page);
      });

      // Purpose: 99 nights over, a long name and a high price stay inside the pop-up; with nothing due there is no tile.
      test('long names, high prices and nothing', async ({ page }) => {
        for (const [wait, words] of [['left', KEEP], ['after', NIGHT], ['day', DAY]] as const) {
          await open(page, 'player', `${wait}&many`);
          await button(page, words).click();
          await expect(page.getByRole('dialog')).toBeVisible();
          await shot(page, `many-${wait}`);
          await clean(page);
        }
        await open(page, 'player', 'none');
        await expect(page.getByRole('heading', { name: 'The town' })).toBeAttached();
        await expect(page.locator('.notice-tile')).toHaveCount(0);
      });
    });
  }
}
