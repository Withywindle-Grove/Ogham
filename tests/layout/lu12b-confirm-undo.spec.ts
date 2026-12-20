// LU12b (#834; the level-up loop, Seam 4; frames 75-F1 and 75-F2 of
// docs/design/mockups/december/75-level-up-loop-sitting-a.html, approved 2026-12-08, redrawn 2026-12-17): after Confirm,
// the Player tab with the toast and its Undo (`layout.html?as=player&p1=1&levelUp=preview`, Confirm on the preview);
// the GM's log with the level's line and its Undo on top (`as=gm&p1=1&levelUp=logged`; src/testing/layoutHarness.tsx).
// Tablet 1180 × 820, the PC 1440 × 900 and a phone 375 × 812, light and dark.
// It saves pictures in test-results/layout-screens for sitting C to set beside the frames; not compared pixel by pixel.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, allOf, layoutProblems } from './checks.ts';
import { openTab } from './playerTabs.ts';

type Scheme = 'light' | 'dark';

const SIZES = [
  { name: 'tablet', width: 1180, height: 820 },
  { name: 'pc', width: 1440, height: 900 },
  { name: 'phone', width: 375, height: 812 },
] as const;

const shot = (width: number) => (width === 375 ? '375' : String(width));

async function opened(page: Page, width: number, height: number, scheme: Scheme, query: string) {
  if (scheme === 'dark') await page.addInitScript(() => localStorage.setItem('grimoire.theme', 'dark'));
  await page.setViewportSize({ width, height });
  await page.goto(`/layout.html?${query}`);
  await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
  await page.evaluate(() => document.fonts.ready);
}

async function checked(page: Page, name: string) {
  await page.screenshot({ path: `test-results/layout-screens/${name}.png` });
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page)).toEqual([]);
}

/** The level notice's Level up, then the preview with the roll and the knack made, then Confirm. */
async function confirmLevel(page: Page) {
  await openSheet(page);
  const sheet = page.getByRole('dialog', { name: /reaches level 4/ });
  await sheet.getByRole('button', { name: 'Lower Hit points rolled' }).click();
  await sheet.getByRole('button', { name: 'Fen knack, choose' }).click();
  const picker = page.getByRole('dialog', { name: 'Fen knack' });
  await picker.getByRole('checkbox', { name: /Reed-step/ }).click();
  await picker.getByRole('button', { name: 'Done' }).click();
  await sheet.getByRole('button', { name: 'Confirm level 4' }).click();
  await expect(sheet).toHaveCount(0);
}

/** The level notice's Level up: the preview's sheet, open. */
async function openSheet(page: Page) {
  await expect(page.locator('.player-level')).toBeVisible();
  // Where the notices open: the box on a phone, the bar's Notices on a tablet and a PC (as buttonGroup1121a.spec.ts).
  const box = page.locator('.notices-box, .top-row--menu-bar .notices-button').first();
  await expect(box).toBeVisible();
  // The phone's box is drawn before the notices load, as "No notices": wait for the level notice (or a count) to reach
  // it before reading its words. textContent does not wait, so it read "No notices", took the sheet's way and found no
  // sheet (CI WebKit, 20 Dec).
  if (await box.evaluate((el) => el.classList.contains('notices-box'))) await expect(box).toHaveText(/Ready for level 4|\d+ notices/);
  if (((await box.textContent()) ?? '').includes('Ready for level 4')) await box.click();
  else {
    await box.click();
    const sheet = page.getByRole('dialog', { name: 'Notices' });
    // Wait for the sheet's notice to be drawn before asking whether it is the level's: isVisible does not wait, so a
    // check made while the sheet still opens read "not yet" and clicked a Next that a lone notice never has (CI WebKit,
    // 19 Dec).
    const ready = sheet.getByText('Ready for level 4', { exact: true });
    const next = sheet.getByRole('button', { name: 'Next' });
    for (let i = 0; i < 10; i++) {
      await expect(ready.or(next).first()).toBeVisible();
      if (await ready.isVisible()) break;
      await next.click();
    }
    await sheet.getByRole('button', { name: 'Level up', exact: true }).click();
  }
  await page.getByRole('dialog', { name: 'Ready for level 4' }).getByRole('button', { name: 'Level up' }).click();
  const sheet = page.getByRole('dialog', { name: /reaches level 4/ });
  await expect(sheet).toBeVisible();
}

/** The GM's log, the way this width offers it (`openTab`, tests/layout/playerTabs.ts). */
async function openLog(page: Page) {
  await openTab(page, 'Log');
  const log = page.getByRole('dialog', { name: 'Log' });
  await expect(log).toBeVisible();
  return log;
}

for (const size of SIZES) {
  for (const scheme of ['light', 'dark'] as const) {
    const at = `${size.name} ${size.width}, ${scheme}`;

    // Purpose (75-F1; lu-26, lu-32): Confirm closes the sheet; the toast says the level, the hit points and the gains,
    // with Undo, the player's one undo; the Player tab reads level 4.
    test(`after Confirm, the toast with Undo (${at})`, async ({ page }) => {
      await opened(page, size.width, size.height, scheme, 'as=player&p1=1&levelUp=preview');
      await confirmLevel(page);
      const toast = page.locator('.toast').filter({ hasText: /reached level 4\. Hit points/ });
      await expect(toast).toBeVisible();
      await expect(toast).toContainText('Beacon call, Reed-step.');
      await expect(toast.getByRole('button', { name: 'Undo' })).toBeVisible();
      await expect(page.locator('.player-level')).toContainText('level 4');
      await checked(page, `75-F1-confirmed-toast-${shot(size.width)}-${scheme}`);
    });

    // Purpose (#1378; 75-F1; review of PR 1440, Important 1): a level that brings a garb tier says it in the toast as
    // "The Heron Mother’s tier 2 garb", one gain, with no comma of its own.
    if (scheme === 'light' && (size.width === 1180 || size.width === 375)) {
      test(`after Confirm, the toast names the garb (${at})`, async ({ page }) => {
        await opened(page, size.width, size.height, scheme, 'as=player&p1=1&levelUp=previewgarb');
        await openSheet(page);
        const sheet = page.getByRole('dialog', { name: /reaches level 4/ });
        await sheet.getByRole('button', { name: 'Confirm level 4' }).click();
        await expect(sheet).toHaveCount(0);
        const toast = page.locator('.toast').filter({ hasText: /reached level 4\. Hit points/ });
        await expect(toast).toBeVisible();
        await expect(toast).toContainText('Beacon call, The Heron Mother’s tier 2 garb.');
        // The Player tab behind the toast has caught up (review 2 of PR 1440, nit 3), as the 75-F1 test waits.
        await expect(page.locator('.player-level')).toContainText('level 4');
        await checked(page, `1378-toast-garb-${shot(size.width)}-light`);
      });
    }

    // Purpose (75-F2; lu-31, lu-32): the GM's log names the level and the mentor, with the hit points and gains under
    // it; the GM's Undo line on top says the level waits again and the training stays done; a line's actions are one
    // group with icons, each 44 px (the line undone already: Add a note alone).
    test(`the GM's log with the level and its Undo (${at})`, async ({ page }) => {
      await opened(page, size.width, size.height, scheme, 'as=gm&p1=1&levelUp=logged');
      const log = await openLog(page);
      const level = log.getByRole('button', { name: /reached level 4, trained with Dame Orrin/ });
      await expect(level).toBeVisible();
      await expect(level).toContainText('Hit points 22 → 25; Beacon call; Fen knack: Reed-step');
      const undone = log.getByRole('button', { name: /undid a level: .* is back at level 3/ });
      await expect(undone).toContainText('Level 4 waits again; the training stays done');
      await checked(page, `75-F2-gm-log-undo-${shot(size.width)}-${scheme}`);
      await level.click();
      const group = log.locator('.log__actions .button-group').first();
      await expect(group).toBeVisible();
      for (const button of await allOf(group.getByRole('button'), { atLeast: 1 })) expect((await button.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
      expect(await layoutProblems(page)).toEqual([]);
    });
  }
}
