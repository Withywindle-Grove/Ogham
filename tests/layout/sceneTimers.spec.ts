// The GM's timers (scene-build SB19; #1687; page 97, 97-G48 to 97-G52, 97-P26, 97-P27, 97-P30, approved 2026-12-22; the
// phone's 97-H11 to 97-H14, 97-Q12, 97-Q13 by Claude), in a real browser on the layout page's invented harbour, at 1180
// and 375 px, light and dark. The page's clock is held, so the time left never moves. What it checks, in plain words:
//   * ⋯ holds Timers, and the sheet's two numbers are pills on their lines, Start timer beside its number or, on a phone,
//     under it, the ✕ in the first row; no title and no other row;
//   * at an end the pop-up says why, inside the page;
//   * the GM's tile is one line: mark, name, the time, pause, ✕; paused it says so, on a phone in the name's place; a vote
//     has no ✕; "Time is up!" is a line with ✕; it stands above the place's card, first on a phone;
//   * the player's tile has the clock and the runes inside it and no button; paused, the last seconds, and over;
//   * with a vote and a timer at once the vote stands first;
//   * nothing scrolls sideways, every tap is 44 px, no text is under 14 px, and axe finds no serious problem.
// Each test saves its pictures.
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';
import { openTab } from './playerTabs.ts';

const box = async (locator: Locator) => (await locator.boundingBox())!;
const middle = (b: { y: number; height: number }) => b.y + b.height / 2;

async function openScene(page: Page, as: 'gm' | 'player', extra: string) {
  await page.clock.setFixedTime(new Date('2026-12-23T18:00:00Z'));
  await page.route('https://files.example/**', (route) => route.fulfill({ path: 'src/gallery/invented-harbour-map.svg', contentType: 'image/svg+xml' }));
  await page.goto(`/layout.html?as=${as}&session=running${as === 'gm' ? '&placePage=spot&map=added&party=six&caller=1&outdoors=1' : '&placePage=spots'}${extra}`);
  await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
  if (as === 'gm') await expect(page.locator('section.marching .party-circle').first()).toBeVisible();
  else {
    await openTab(page, 'Scene');
    await expect(page.getByRole('heading', { name: 'Marching order' })).toBeVisible();
  }
  await page.evaluate(() => document.fonts.ready);
}

for (const size of [
  { width: 1180, height: 820 },
  { width: 375, height: 812 },
] as const) {
  const phone = size.width === 375;
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`the Scene's timers (${size.width} px, ${scheme})`, () => {
      test.use({ viewport: size, colorScheme: scheme, reducedMotion: 'reduce' });
      const shot = (page: Page, name: string) => page.screenshot({ path: `test-results/layout-screens/timer-${name}-${size.width}-${scheme}.png` });
      const clean = async (page: Page) => {
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      };
      const notice = (page: Page, name: string) => page.locator('.players-notices').getByRole('group', { name, exact: true });
      /** One line, all of it inside the tile: the name, the time and the buttons share a middle, in this order. */
      const oneLine = async (tile: Locator, buttons: number) => {
        await expect(tile).toBeVisible();
        const edge = await box(tile);
        await expect(tile.getByRole('button')).toHaveCount(buttons);
        const parts = [tile.locator('.notice-tile__title'), tile.getByRole('timer'), ...(await tile.getByRole('button').all())];
        const boxes = await Promise.all(parts.map(box));
        for (const [i, b] of boxes.entries()) {
          expect(Math.abs(middle(b) - middle(edge))).toBeLessThanOrEqual(3);
          expect(b.x + b.width).toBeLessThanOrEqual(edge.x + edge.width + 0.5);
          if (i > 0) expect(b.x).toBeGreaterThanOrEqual(boxes[i - 1]!.x + boxes[i - 1]!.width - 0.5);
        }
        expect(edge.height).toBeLessThanOrEqual(80);
      };
      async function openTimers(page: Page) {
        await page.getByRole('button', { name: 'Time options' }).click();
        const row = page.locator('.more-menu__panel').getByRole('button', { name: 'Timers', exact: true });
        await expect(row.locator('svg')).toBeVisible();
        await row.scrollIntoViewIfNeeded();
        await shot(page, 'menu');
        await row.click();
        const sheet = page.getByRole('dialog', { name: 'Timers' });
        await expect(sheet.getByRole('button', { name: 'Start timer' })).toBeVisible();
        return sheet;
      }

      // Purpose (97-G48, 97-G49, 97-H11): the sheet as drawn, and an end that says why.
      test('the Timers sheet', async ({ page }) => {
        await openScene(page, 'gm', '');
        const sheet = await openTimers(page);
        const [timer, vote] = [sheet.getByRole('group', { name: 'timer minutes' }), sheet.getByRole('group', { name: 'vote minutes' })];
        await expect(timer).toContainText('5 min');
        await expect(vote).toContainText('3 min');
        const [number, start, close] = [await box(timer), await box(sheet.getByRole('button', { name: 'Start timer' })), await box(sheet.getByRole('button', { name: 'Close' }))];
        // The ✕ shares the first row; Start stands beside the number, on a phone under it.
        expect(Math.abs(middle(close) - middle(number))).toBeLessThanOrEqual(4);
        if (phone) {
          expect(start.y).toBeGreaterThanOrEqual(number.y + number.height);
          expect(Math.abs(start.x + start.width - close.x - close.width)).toBeLessThanOrEqual(12);
        } else {
          expect(Math.abs(middle(start) - middle(number))).toBeLessThanOrEqual(1);
          expect(start.x + start.width).toBeLessThanOrEqual(close.x);
        }
        expect((await box(vote)).y).toBeGreaterThanOrEqual(Math.max(start.y + start.height, number.y + number.height));
        await shot(page, 'sheet');
        await clean(page);
        for (let i = 0; i < 4; i += 1) await timer.getByRole('button').first().click();
        await expect(timer).toContainText('1 min');
        await timer.getByRole('button').first().click();
        await expect(page.getByText('1 minute at least.')).toBeVisible();
        await shot(page, 'sheet-end');
        await clean(page);
      });

      // Purpose (97-G50, 97-H12): started from the sheet, the tile stands above the card, first on a phone.
      test('the GM’s tile', async ({ page }) => {
        await openScene(page, 'gm', '');
        const sheet = await openTimers(page);
        await sheet.getByRole('button', { name: 'Start timer' }).click();
        const tile = notice(page, 'Timer');
        await expect(tile.getByRole('timer')).toHaveText('5:00');
        await oneLine(tile, 2);
        expect((await box(tile)).y).toBeLessThan((await box(page.locator('.scene-page__area[data-area="card"] > *').last())).y);
        if (phone) expect((await box(tile)).y).toBeLessThan((await box(page.locator('.scene-page__area[data-area="top"]'))).y);
        await tile.scrollIntoViewIfNeeded();
        await shot(page, 'gm-running');
        await clean(page);
      });

      // Purpose (97-G51, 97-H13): held by one tap; a phone says "Paused" in the name's place.
      test('the GM’s tile, paused', async ({ page }) => {
        await openScene(page, 'gm', '&timer=running');
        await expect(notice(page, 'Timer').getByRole('timer')).toHaveText('4:12');
        await notice(page, 'Timer').getByRole('button', { name: 'Pause the timer' }).click();
        const tile = notice(page, phone ? 'Paused' : 'Timer');
        await expect(tile.getByRole('button', { name: 'Go on with the timer' })).toBeVisible();
        await expect(tile.getByText('Paused', { exact: true }).filter({ visible: true })).toHaveCount(1);
        await oneLine(tile, 2);
        await shot(page, 'gm-paused');
        await clean(page);
      });

      test('the GM’s pause, refused', async ({ page }) => {
        await openScene(page, 'gm', '&timer=refused');
        await notice(page, 'Timer').getByRole('button', { name: 'Pause the timer' }).click();
        await expect(page.getByText('No timer is running.')).toBeVisible();
        await shot(page, 'gm-refused');
        await clean(page);
      });

      // Purpose (97-G52, 97-H14): a vote and the timer at once, the vote first and with no ✕; then its result.
      test('a vote on the GM’s Scene, beside the timer', async ({ page }) => {
        await openScene(page, 'gm', '&timer=running&vote=open');
        await oneLine(notice(page, 'Vote'), 1);
        await oneLine(notice(page, 'Timer'), 2);
        expect((await box(notice(page, 'Vote'))).y).toBeLessThan((await box(notice(page, 'Timer'))).y);
        await shot(page, 'gm-vote');
        await clean(page);
      });

      test('the time up, and a vote’s result, on the GM’s Scene', async ({ page }) => {
        await openScene(page, 'gm', '&timer=up&vote=result');
        await expect(notice(page, 'Time is up!')).toBeVisible();
        await expect(notice(page, 'The Yays have it!')).toBeVisible();
        await shot(page, 'gm-up');
        await clean(page);
        await notice(page, 'Time is up!').getByRole('button').click();
        await expect(notice(page, 'Time is up!')).toHaveCount(0);
      });

      // Purpose (97-P26, 97-Q12; 97-P30, 97-Q13): the player's, with its runes and nothing to tap.
      for (const [flag, time, out] of [
        ['running', '4:12', phone ? 1 : 3],
        ['paused', '1:40', phone ? 8 : 16],
        ['last', '0:19', phone ? 11 : 22],
      ] as const) {
        test(`the player’s tile, ${flag}`, async ({ page }) => {
          await openScene(page, 'player', `&timer=${flag}`);
          const tile = page.getByRole('region', { name: 'Timer' });
          await expect(tile.getByRole('timer')).toHaveText(time);
          await expect(tile.getByRole('button')).toHaveCount(0);
          await expect(tile.getByText('Paused', { exact: true })).toHaveCount(flag === 'paused' ? 1 : 0);
          await expect(tile.locator('.rune__line')).toHaveCount(phone ? 12 : 24);
          await expect(tile.locator('.rune--out')).toHaveCount(out);
          const [edge, last] = [await box(tile), await box(tile.locator('.rune__line').last())];
          expect(last.x + last.width).toBeLessThanOrEqual(edge.x + edge.width);
          expect(last.y + last.height).toBeLessThanOrEqual(edge.y + edge.height);
          expect(edge.y).toBeLessThan((await box(page.locator('[data-area="card"] .players-page__card').first())).y);
          await shot(page, `player-${flag}`);
          await clean(page);
        });
      }

      // Purpose (97-P27): one line, closed by its ✕.
      test('the time up, on the player’s Scene', async ({ page }) => {
        await openScene(page, 'player', '&timer=up');
        const line = page.getByRole('group', { name: 'Time is up!' });
        await expect(line).toBeVisible();
        await shot(page, 'player-up');
        await clean(page);
        await line.getByRole('button').click();
        await expect(line).toHaveCount(0);
      });

      test('a vote and the timer at once, on the player’s Scene', async ({ page }) => {
        await openScene(page, 'player', '&timer=running&vote=open');
        const [vote, timer] = [page.getByRole('region', { name: 'Briar calls for a decision!' }), page.getByRole('region', { name: 'Timer' })];
        await expect(timer).toBeVisible();
        expect((await box(vote)).y + (await box(vote)).height).toBeLessThanOrEqual((await box(timer)).y);
        await shot(page, 'player-vote');
        await clean(page);
      });
    });
  }
}
