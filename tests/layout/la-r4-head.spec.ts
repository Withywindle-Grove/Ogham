// #878, look of the app, review round 4 (Francis, 11 Dec 2026, on the Player tab of an upright tablet at 820 px:
// "Status circles here"; and on the 1180 px picture beside frame 79-11: "Statuses here and in circles!"). Purposes:
//   1. On a tablet held upright (820 × 1180), the status rings leave their own row and stand in the head's row: level
//      with the portrait (their tops within its height), at the right of the notices box, inside the screen, bare
//      circles with no words under them; light and dark, on the P1 character with four statuses, as in the picture he
//      commented on (sitting-c/14-player-tab-upright-820.png).
//   2. With the most statuses (the messy P1 character, nine and Down), four rings and "+N" take the rest: nothing over
//      the screen's edge, nothing cut (`layoutProblems` empty).
//   3. On a phone (375 px) the rings keep their own row under the head, with their words under them (64-C1, pp-16).
// Named pictures go to test-results/layout-screens/ for sitting C.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

const SCHEMES = ['light', 'dark'] as const;
const shot = (name: string) => `test-results/layout-screens/${name}.png`;

async function openPlayer(page: Page, p1: '1' | 'timed' | 'messy', extra = '') {
  await page.goto(`/layout.html?as=player&p1=${p1}${extra}`);
  await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
  await expect(page.locator('.player-head .status-ring').first()).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

for (const scheme of SCHEMES) {
  test.describe(`the head on a tablet held upright (${scheme})`, () => {
    test.use({ viewport: { width: 820, height: 1180 }, colorScheme: scheme });

    test(`the rings stand in the head's row at the right of the notices box, bare (${scheme})`, async ({ page }) => {
      await openPlayer(page, '1');
      const portrait = (await page.locator('.player-head > :first-child').boundingBox())!;
      const notices = (await page.locator('.player-head__notices').boundingBox())!;
      const row = (await page.locator('.player-head .status-ring-row').boundingBox())!;
      // Level with the portrait: the rings' top within the portrait's height.
      expect(row.y).toBeGreaterThanOrEqual(portrait.y - 0.5);
      expect(row.y).toBeLessThanOrEqual(portrait.y + portrait.height);
      // At the right of the notices box, inside the screen.
      expect(row.x).toBeGreaterThanOrEqual(notices.x + notices.width - 0.5);
      expect(row.x + row.width).toBeLessThanOrEqual(820);
      // Bare circles: no words under them.
      await expect(page.locator('.player-head .status-ring')).toHaveCount(4);
      await expect(page.locator('.player-head .status-ring__words')).toHaveCount(0);
      await expect(page.locator('.player-head .status-ring--bare')).toHaveCount(4);
      await page.screenshot({ path: shot(`la-r4-head-820-${scheme}`) });
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page, '.player-head')).toEqual([]);
    });
  });
}

test.describe('the head on a tablet held upright, the most statuses', () => {
  test.use({ viewport: { width: 820, height: 1180 }, colorScheme: 'light' });
  test('four rings and "+6" beside the box, nothing over the edge', async ({ page }) => {
    await openPlayer(page, 'messy', '&down=1');
    await expect(page.locator('.player-head .status-ring-row > .status-ring')).toHaveCount(4);
    await expect(page.getByRole('button', { name: '6 more: see every status' })).toBeVisible();
    const notices = (await page.locator('.player-head__notices').boundingBox())!;
    const row = (await page.locator('.player-head .status-ring-row').boundingBox())!;
    expect(row.x).toBeGreaterThanOrEqual(notices.x + notices.width - 0.5);
    for (const r of await page.locator('.player-head *').evaluateAll((els) => els.map((el) => el.getBoundingClientRect().right))) {
      expect(r).toBeLessThanOrEqual(820);
    }
    // The four rings and "+6" stay on one line at 820 px.
    const tops = await page.locator('.player-head .status-ring-row > *').evaluateAll((els) => els.map((el) => el.getBoundingClientRect().top));
    for (const top of tops) expect(Math.abs(top - tops[0]!)).toBeLessThanOrEqual(8);
    await page.screenshot({ path: shot('la-r4-head-820-messy-light') });
    expect(await layoutProblems(page)).toEqual([]);
  });

  test('at the narrowest upright tablet (600 px) the rings may wrap, but nothing runs over the edge', async ({ page }) => {
    await page.setViewportSize({ width: 600, height: 960 });
    await openPlayer(page, 'messy', '&down=1');
    await expect(page.locator('.player-head__rings--beside')).toBeVisible();
    for (const r of await page.locator('.player-head *').evaluateAll((els) => els.map((el) => el.getBoundingClientRect().right))) {
      expect(r).toBeLessThanOrEqual(600);
    }
    await page.screenshot({ path: shot('la-r4-head-600-messy-light') });
    expect(await layoutProblems(page)).toEqual([]);
  });
});

test.describe('the head on a phone', () => {
  test.use({ viewport: { width: 375, height: 812 }, colorScheme: 'light' });
  test('the rings keep their own row under the head, words under each ring', async ({ page }) => {
    await openPlayer(page, 'timed');
    const portrait = (await page.locator('.player-head > :first-child').boundingBox())!;
    const row = (await page.locator('.player-head__rings .status-ring-row').boundingBox())!;
    expect(row.y).toBeGreaterThanOrEqual(portrait.y + portrait.height - 0.5);
    await expect(page.locator('.player-head .status-ring__words')).toHaveText(['1 turn left', '2 days left', 'until you rest']);
    await page.screenshot({ path: shot('la-r4-head-375-light') });
    expect(await layoutProblems(page)).toEqual([]);
  });
});
