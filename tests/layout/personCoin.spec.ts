// Coin a person carries (EB4, #801; spec encounter-loop-b; page 69, frames 69-13 B and E and 69-15 C, approved
// 2026-12-07; page 74, frames 74-C1 to 74-C3 and 74-P7, approved 2026-12-08; sdq-1, sdq-4), on the layout page's wreck
// with Mother Sedge on it (`layout.html?as=gm&placePage=wreck&carries=coin|coin-only|coin-messy`; src/testing/
// layoutHarness.tsx), in a real browser at 1180 × 820, 1440 and 375 px, light and dark. Test pictures under
// test-results/layout-screens/coin-*.png, to be set beside the frames. Purposes, in plain words:
//   69-13 B, 74-C3. Her Carries line names her coin and the lump; her sheet lists the coin as a row with its note and the
//        lump with "Worth about 160 herons".
//   74-C1. Her coin sent to the party stash: the toast "Put in the party stash: 240 herons." with Undo, the row gone, focus
//        on the row after it, her line no longer naming the coin.
//   74-C2, 74-P7. Coin that was all she carried, sent to Wren: "Nothing now." under "Carries", focus on the edit row.
//   74-C3 messy. 999,999 herons with a long note, 0 herons and a long name wrap in their rows.
// Each: nothing scrolls sideways, no tap target under 44 px, no text under 14 px, and axe finds no serious problem.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

const SIZES = [
  { name: 'tablet', width: 1180, height: 820 },
  { name: 'pc', width: 1440, height: 900 },
  { name: 'phone', width: 375, height: 812 },
] as const;
const SEDGE = /^A tall woman in a salt-stiff coat/;
const WREN = 'Wren of the Lantern Wardens';

async function open(page: Page, scheme: 'light' | 'dark', carries: string) {
  await page.emulateMedia({ colorScheme: scheme });
  await page.addInitScript(() => localStorage.setItem('grimoire.navCollapsed', 'yes'));
  await page.goto(`/layout.html?as=gm&placePage=wreck&session=running&carries=${carries}`);
  await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
  await expect(page.locator('.person-carries')).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

/** A phone's sheet rises from the foot: wait until it has (only animations that end, never more than a second). */
async function settled(page: Page) {
  await page.evaluate(() =>
    Promise.race([
      Promise.all(document.getAnimations().filter((a) => a.effect?.getComputedTiming().iterations !== Infinity).map((a) => a.finished.catch(() => null))),
      new Promise((done) => setTimeout(done, 1000)),
    ]),
  );
}

async function shot(page: Page, frame: string, width: number, scheme: string) {
  await settled(page);
  await page.screenshot({ path: `test-results/layout-screens/coin-${frame}-${width}-${scheme}.png` });
}

for (const size of SIZES) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`coin a person carries (${size.name}, ${size.width} px, ${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height } });

      // Purpose: 69-13 B, 74-C3 before, then 74-C1: her line and her sheet name the coin; sent to the stash, the toast
      // says where with Undo, the row leaves with focus on the next row, and her line stops naming it.
      test('her coin is a row, and leaves her list once sent', async ({ page }) => {
        await open(page, scheme, 'coin');
        await expect(page.locator('.person-carries')).toHaveText('Carries: Warden’s lantern, Iron key, 240 herons, a string of rings.');
        await page.getByRole('button', { name: SEDGE }).click();
        const sheet = page.getByRole('dialog', { name: /Mother Sedge$/ });
        await expect(sheet.getByText('In a purse at her belt')).toBeVisible();
        await expect(sheet.getByText('Worth about 160 herons')).toBeVisible();
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
        await shot(page, 'sheet', size.width, scheme);
        await sheet.getByText('240 herons', { exact: true }).click();
        await page.getByRole('dialog', { name: /240 herons$/ }).getByText('To the party stash').click();
        const toast = page.locator('.toast').filter({ hasText: 'Put in the party stash: 240 herons.' });
        await expect(toast).toBeVisible();
        await expect(toast.getByRole('button', { name: /Undo/ })).toBeVisible();
        const back = page.getByRole('dialog', { name: /Mother Sedge$/ });
        await expect(back.getByText('240 herons', { exact: true })).toHaveCount(0);
        await expect(page.locator(':focus')).toContainText('A string of rings');
        await expect(page.locator('.person-carries')).toHaveText('Carries: Warden’s lantern, Iron key, a string of rings.');
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
        await shot(page, 'sent', size.width, scheme);
      });

      // Purpose: 74-C2 and 74-P7: coin that was all she carried, sent to Wren: the toast names Wren, her sheet says
      // "Nothing now." with focus on the edit row, and her line "Carries nothing now.".
      test('coin that was all she carried leaves Nothing now', async ({ page }) => {
        await open(page, scheme, 'coin-only');
        await page.getByRole('button', { name: SEDGE }).click();
        await page.getByRole('dialog', { name: /Mother Sedge$/ }).getByText('240 herons', { exact: true }).click();
        await page.getByRole('dialog', { name: /240 herons$/ }).getByText('To a character').click();
        await page.getByRole('dialog', { name: 'Send to' }).getByText(WREN).click();
        await expect(page.locator('.toast').filter({ hasText: `Sent to ${WREN}: 240 herons.` })).toBeVisible();
        const back = page.getByRole('dialog', { name: /Mother Sedge$/ });
        await expect(back.getByText('Nothing now.')).toBeVisible();
        await expect(page.locator(':focus')).toContainText("Edit the piece's words");
        await expect(page.locator('.person-carries')).toHaveText('Carries nothing now.');
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
        await shot(page, 'nothing', size.width, scheme);
      });

      // Purpose (#805 round 2's ⚑, ruled (a) by Francis, 9 Dec 2026): after her 2 herons are sent, the "7 zz" left on
      // her (a coin the setting doesn't list) opens a sheet that offers no send and says why, in one plain line.
      test('coin the setting has no word for offers no send, and says why', async ({ page }) => {
        await open(page, scheme, 'coin-unlisted');
        await page.getByRole('button', { name: SEDGE }).click();
        await page.getByRole('dialog', { name: /Mother Sedge$/ }).getByText('2 herons, 7 zz', { exact: true }).click();
        await page.getByRole('dialog', { name: /2 herons, 7 zz$/ }).getByText('To a character').click();
        await page.getByRole('dialog', { name: 'Send to' }).getByText(WREN).click();
        await expect(page.locator('.toast').filter({ hasText: `Sent to ${WREN}: 2 herons.` })).toBeVisible();
        await page.getByRole('dialog', { name: /Mother Sedge$/ }).getByText('7 zz', { exact: true }).click();
        const left = page.getByRole('dialog', { name: /7 zz$/ });
        await expect(left.getByText('The setting has no such coin, so it can’t be sent.')).toBeVisible();
        await expect(left.getByText(/To a character|To the party stash/)).toHaveCount(0);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
        await shot(page, 'unlisted', size.width, scheme);
      });

      // Purpose: 74-C3 messy: 999,999 herons with a long note, 0 herons and a long name wrap; nothing sideways.
      test('a large sum, an empty purse and a long name', async ({ page }) => {
        await open(page, scheme, 'coin-messy');
        await page.getByRole('button', { name: SEDGE }).click();
        const sheet = page.getByRole('dialog', { name: /Keeper of the Outer Bar’s Tally$/ });
        await expect(sheet.getByText('999,999 herons', { exact: true })).toBeVisible();
        await expect(sheet.getByText('0 herons', { exact: true })).toBeVisible();
        await expect(sheet.getByText('An empty purse')).toBeVisible();
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
        await shot(page, 'messy', size.width, scheme);
      });
    });
  }
}
