// The burnt-out light behind the player's "!" on every tab (lsc-b1, Francis 17 Dec; review of PR 1349, delta
// Important 1; no burnout toast since sitting C of notices-for-the-gm, 19 Dec: 92-T over lsc-b1): its "Light another"
// opens the ring's pop-up on every tab, as the ring does, never lights by itself. On the P1 test character's `burnsout`
// head (`layout.html?as=player&p1=burnsout`, src/testing/layoutP1Lsc.ts): the storm lantern lit with one turn left and
// no oil, reed torches and marsh candles to light; `window.__burnOut()` moves the GM's clock on a turn while the page
// is open. Purposes, at 1180 × 820 (light and dark) and 375 (light):
//   1. On the Scene, the Pack and the Log, the lantern burns out: no toast; the "!" holds "Your storm lantern burnt
//      out" with Light another (the Log is a sheet over the Menu bar, so it is closed first to reach the "!"). Its tap shuts the Urgent pop-up and opens "Light which?" with a row for each light, and
//      lights nothing by itself; a row lights that light (the Player tab's ring then puts it out).
//   2. On the Player tab the same item opens the same pop-up (the ring's own).
//   3. On the Party page (the menu's Party), the same item opens the same pop-up over that page, in the Player tab's
//      form, at 1180 and 375, light and dark; a row lights that light and the Party page stays (delta review 3 of PR
//      1349, Important 1). Pictures: lsc-b1-urgent-party-<width>-<scheme>.png.
// The Magic tab is not tried here: this character has no spells. The pop-up is drawn outside every tab
// (`LightRingHost` in PlayerScreen.tsx), so no tab is a case of its own; src/app/lightSection.test.tsx tries it with the
// Player tab hidden. Pictures: lsc-b1-urgent-<tab>-<width>-<scheme>.png, beside frames 91-R2 and 91-RP, and the Urgent
// pop-up itself, lsc-b1-urgent-item-<width>-<scheme>.png, beside frame 92-11.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';
import { openTab } from './playerTabs.ts';

const SIZES = [
  { name: 'tablet', width: 1180, height: 820, schemes: ['light', 'dark'] },
  { name: 'phone', width: 375, height: 812, schemes: ['light'] },
] as const;
const TABS = ['Scene', 'Pack', 'Log', 'Player'] as const;
const BURNT = 'Your storm lantern burnt out';

async function openBurnsOut(page: Page) {
  await page.goto('/layout.html?as=player&p1=burnsout');
  await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
  await expect(page.locator('.player-tiles__light').getByRole('button', { name: 'Put out Storm lantern', exact: true })).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

/** The GM's clock moves on a turn while the page is open: the storm lantern burns out. */
async function burnOut(page: Page) {
  const moved = await page.evaluate(() => (window as unknown as { __burnOut: () => Promise<string> }).__burnOut());
  expect(moved).toBe('ok');
}

/**
 * No toast names the burnout (92-T); the "!" holds it: opens the Urgent pop-up, finds the item, saves its picture when
 * `picture` is given, and taps its Light another. The Urgent pop-up shuts.
 */
async function lightAnotherFromUrgent(page: Page, picture?: string) {
  await expect(page.locator('.toast').filter({ hasText: 'burnt out' })).toHaveCount(0);
  await page.getByRole('button', { name: /^Urgent, \d+ waiting$/ }).first().click();
  const urgent = page.getByRole('dialog', { name: 'Urgent', exact: true });
  await expect(urgent).toBeVisible();
  const item = urgent.locator('.player-urgent__item').filter({ hasText: BURNT });
  await expect(item).toHaveCount(1);
  if (picture) {
    await page.waitForTimeout(400);
    await page.screenshot({ path: shot(picture) });
    expect(await layoutProblems(page)).toEqual([]);
    expect(await accessibilityProblems(page, '[role="dialog"]')).toEqual([]);
  }
  await item.getByRole('button', { name: 'Light another' }).click();
  await expect(urgent).toBeHidden();
}

const shot = (name: string) => `test-results/layout-screens/${name}.png`;

for (const size of SIZES) {
  for (const scheme of size.schemes) {
    test.describe(`the burnt-out light behind the "!" on every tab, ${size.name} (${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme });

      for (const tab of TABS) {
        test(`${tab === 'Player' ? 2 : 1}. On the ${tab} tab, the "!"'s Light another opens "Light which?" and lights nothing by itself (${size.width}, ${scheme})`, async ({ page }) => {
          await openBurnsOut(page);
          if (tab !== 'Player') await openTab(page, tab);
          await burnOut(page);
          // The Log is a sheet over the Menu bar, "!" and all: closed first, as a person would, to reach the "!".
          if (tab === 'Log') {
            await page.getByRole('dialog', { name: 'Log' }).getByRole('button', { name: 'Close' }).click();
            await expect(page.getByRole('dialog', { name: 'Log' })).toBeHidden();
          }
          await lightAnotherFromUrgent(page, tab === 'Scene' ? `lsc-b1-urgent-item-${size.width}-${scheme}` : undefined);
          const dialog = page.getByRole('dialog', { name: 'Light which?', exact: true });
          await expect(dialog).toBeVisible();
          await expect(dialog.locator('.list-row__body')).toHaveText(['Light Marsh candle', 'Light Reed torch']);
          // Let the sheet finish arriving.
          await page.waitForTimeout(400);
          await page.screenshot({ path: shot(`lsc-b1-urgent-${tab.toLowerCase()}-${size.width}-${scheme}`) });
          expect(await layoutProblems(page)).toEqual([]);
          expect(await accessibilityProblems(page, '[role="dialog"]')).toEqual([]);
          await dialog.getByRole('button', { name: 'Light Reed torch' }).click();
          await expect(dialog).toBeHidden();
          if (tab !== 'Player') await openTab(page, 'Player');
          await expect(page.locator('.player-tiles__light').getByRole('button', { name: 'Put out Reed torch', exact: true })).toBeVisible();
        });
      }
    });
  }
}

/** The menu's Party: the Party page in the Player screen's place (on a phone the menu is the ⋯ "Character options"). */
async function openParty(page: Page) {
  const menu = page.locator('.top-row').getByRole('button', { name: 'Menu' });
  const more = page.getByRole('button', { name: 'Character options' });
  await expect(menu.or(more).first()).toBeVisible();
  if (await menu.count()) await menu.click();
  else await more.click();
  await page.getByRole('button', { name: 'Party', exact: true }).click();
  await expect(page.getByRole('region', { name: 'Party' })).toBeVisible();
}

for (const size of [
  { name: 'tablet', width: 1180, height: 820 },
  { name: 'phone', width: 375, height: 812 },
] as const) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`the burnt-out light behind the "!" on the Party page, ${size.name} (${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme });

      test(`3. On the Party page, the "!"'s Light another opens "Light which?" over it and lights nothing by itself (${size.width}, ${scheme})`, async ({ page }) => {
        await openBurnsOut(page);
        await openParty(page);
        await burnOut(page);
        await lightAnotherFromUrgent(page);
        const dialog = page.getByRole('dialog', { name: 'Light which?', exact: true });
        await expect(dialog).toBeVisible();
        await expect(dialog.locator('.list-row__body')).toHaveText(['Light Marsh candle', 'Light Reed torch']);
        // Let the sheet finish arriving.
        await page.waitForTimeout(400);
        await page.screenshot({ path: shot(`lsc-b1-urgent-party-${size.width}-${scheme}`) });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page, '[role="dialog"]')).toEqual([]);
        await dialog.getByRole('button', { name: 'Light Reed torch' }).click();
        await expect(dialog).toBeHidden();
        await expect(page.getByRole('region', { name: 'Party' })).toBeVisible();
      });
    });
  }
}
