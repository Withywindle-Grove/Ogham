// Give from the new Pack tab (#1879; docs/specs/pack-tab.md, PKT7; page 100, frames 100-P12, P13, Q12 and Q13), the app's
// own screen on the layout page (`?new=pack&p1=four&packPage=…&packParty=…`, src/testing/layoutPackPage.ts), in a real
// browser at 1440, 1180, 1024, 820 and 375 px, light and dark. Purposes, in plain words:
//   1. P12, Q12: one thing's sheet names it in the title, with each person as a row, two to a line (one on a phone, as
//      97-G27), and the two buttons.
//   2. P13, Q13: a stack's title holds its count between − and +, all of it at first; no question stands before it.
//   3. Long names, 999, a typed 0 and larger text stay inside the screen.
// Each: nothing scrolls sideways, no tap target under 44 px, no text under 14 px, and axe finds no serious problem.
// Pictures: test-results/layout-screens/packgive-<frame>-<width>-<scheme>.png, to be set beside the frames.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';
import { openTab } from './playerTabs.ts';

const SIZES = [
  { width: 1440, height: 900 },
  { width: 1180, height: 820 },
  { width: 1024, height: 768 },
  { width: 820, height: 1180 },
  { width: 375, height: 812 },
] as const;

/** The thing's Give sheet, from its row and its pop-up. */
async function openGive(page: Page, thing: RegExp, flag = '1') {
  await page.goto(`/layout.html?as=player&new=pack&p1=four&packPage=${flag}&packParty=${flag}`);
  await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
  await openTab(page, 'Pack');
  await page.locator('.pack-page .thing-row__open').filter({ hasText: thing }).first().click();
  await page.getByRole('dialog').getByRole('button', { name: /^Give to/ }).click();
  const sheet = page.getByRole('dialog', { name: /^Give / });
  await expect(sheet.getByRole('radio', { name: 'Wren' })).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  // A sheet rises from the foot on a phone: only animations that end.
  await page.evaluate(() => Promise.all(document.getAnimations().filter((a) => a.effect?.getComputedTiming().iterations !== Infinity).map((a) => a.finished.catch(() => null))));
  return sheet;
}

/** The page's rules, then its picture. */
async function drawn(page: Page, name: string) {
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page, '[role="dialog"]')).toEqual([]);
  await page.screenshot({ path: `test-results/layout-screens/packgive-${name}.png` });
}

for (const scheme of ['light', 'dark'] as const) {
  for (const size of SIZES) {
    const at = `${size.width}-${scheme}`;
    const phone = size.width < 600;

    test.describe(`Give from the new Pack tab (${size.width} px, ${scheme})`, () => {
      test.use({ viewport: size, colorScheme: scheme, reducedMotion: 'reduce' });

      // Purpose 1: 100-P12 and Q12.
      test('one thing', async ({ page }) => {
        const sheet = await openGive(page, /Eel knife/);
        await expect(sheet.getByRole('textbox', { name: 'How many' })).toHaveCount(0);
        const rows = sheet.getByRole('radio');
        await expect(rows).toHaveCount(8);
        // Two to a line; one on a phone, as the Scene's sheet has it (97-G27).
        expect(new Set(await rows.evaluateAll((all) => all.map((e) => Math.round(e.getBoundingClientRect().x)))).size).toBe(phone ? 1 : 2);
        await sheet.getByRole('radio', { name: 'Wren' }).click();
        await expect(sheet.locator('.dialog__actions button')).toHaveText(['Send to party stash', 'Give']);
        await drawn(page, `${phone ? '100-Q12' : '100-P12'}-${at}`);
      });

      // Purpose 2: 100-P13 and Q13.
      test('part of a stack', async ({ page }) => {
        const sheet = await openGive(page, /Dry rations/);
        await expect(sheet.getByRole('textbox', { name: 'How many' })).toHaveValue('3');
        await sheet.getByRole('radio', { name: 'Wren' }).click();
        await drawn(page, `${phone ? '100-Q13' : '100-P13'}-${at}`);
      });

      // Purpose 3: 999 of a thing and a 52-letter name, then a typed 0 with its reason.
      test('long names, 999 and 0', async ({ page }) => {
        const sheet = await openGive(page, /Rushlights/, 'long');
        const count = sheet.getByRole('textbox', { name: 'How many' });
        await expect(count).toHaveValue('999');
        await drawn(page, `long-${at}`);
        await count.fill('0');
        await sheet.getByRole('button', { name: 'Send to party stash' }).click();
        await expect(page.getByText('Say how many: a whole number, 1 or more.')).toBeInViewport();
        await drawn(page, `zero-${at}`);
      });

      // Purpose 3: the app's larger text.
      test('larger text', async ({ page }) => {
        await page.addInitScript(() => localStorage.setItem('grimoire.textSize', 'larger'));
        await openGive(page, /Rushlights/, 'long');
        await drawn(page, `larger-${at}`);
      });
    });
  }
}
