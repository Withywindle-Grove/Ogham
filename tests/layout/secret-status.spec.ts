// KG-4 (#970; spec docs/specs/keep-pack-gaps.md, "Secret conditions: the screens (page 83)"): a status from a secret
// condition on the player's own screen, against frames 83-2 (tablet) and 83-P1 (phone) of
// docs/design/mockups/december/83-keep-pack-gaps-sitting-a.html, approved 2026-12-10, on the P1 test character's
// `secret` head (`layout.html?as=player&p1=secret`, src/testing/layoutSecretStatus.ts): "Fen lure", which players see
// as "Restless", its name, effect and length secret. Purposes, each a test below, at 1180 × 820 and 375, light and dark:
//   1. 83-2 / 83-P1: the ring in the head keeps the condition's colour and the letter of the name players see, with no
//      arc and no time words; its sheet shows "Restless" and whose it is, no effect line and no time line, and nothing
//      that says something is hidden; the true name and effect are nowhere on the page. Its Source reads "The GM",
//      with no Set by row (Francis, sitting C, 2026-12-12), and it has no Remove (kpgc-2).
//   2. Messy data (`secretmessy`): a long name players see and 99 stacks (the most the database stacks): the sheet
//      keeps to the screen.
// Each with the shared checks (no sideways scroll, 44 px targets, nothing under 14 px, axe). Named pictures go to
// test-results/layout-screens/ for sitting C.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems, waitForSettled } from './checks.ts';

const SIZES = [
  { name: 'tablet', width: 1180, height: 820 },
  { name: 'phone', width: 375, height: 812 },
] as const;
const SCHEMES = ['light', 'dark'] as const;
const LONG_NAME = 'Restless under the long-drowned lantern-bearer’s marsh lights';

async function openSecret(page: Page, head: 'secret' | 'secretmessy' | 'secretlevels') {
  await page.goto(`/layout.html?as=player&p1=${head}`);
  await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
  await expect(page.locator('.player-head .status-ring').first()).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

const shot = (name: string) => `test-results/layout-screens/${name}.png`;
/** Words that would give a secret away, or say that something is hidden. */
const SECRET_WORDS = /Fen lure|marsh lights at night|still water|time hidden|Time left is the GM|days? left|Only the GM|Ends when|Ends after|Lasts/;

for (const size of SIZES) {
  for (const scheme of SCHEMES) {
    test.describe(`a secret condition's status, as players see it, ${size.name} (${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme });

      test(`83-2 / 83-P1: the ring and the sheet show only the readable parts (${size.name}, ${scheme})`, async ({ page }) => {
        await openSecret(page, 'secret');
        const ring = page.locator('.player-head .status-ring').first();
        await expect(ring).toHaveAccessibleName(/^Restless, active\. Details$/);
        // kpg-5: the condition's colour; no symbol, so the first letter of the name players see. P-3: no arc.
        await expect(ring.locator('.status-ring__mark')).toHaveAttribute('data-tone', 'harm');
        await expect(ring.locator('.status-ring__letter')).toHaveText('R');
        await expect(ring.locator('.status-ring__words')).toHaveCount(0);
        await ring.click();
        const sheet = page.getByRole('dialog', { name: 'Restless' });
        await expect(sheet.getByText('Brannoch Fenward')).toBeVisible();
        await expect(sheet.locator('.status-sheet__rules')).toHaveCount(0);
        await expect(sheet.locator('.status-sheet__head .auth__meta')).toHaveCount(0);
        await expect(sheet.locator('.status-sheet__count')).toHaveCount(0);
        await expect(sheet.locator('.status-ring__mark').first()).toHaveAttribute('data-tone', 'harm');
        // Frame 83-2 (Francis, sitting C, 2026-12-12): Source reads "The GM"; no Set by row (the planted status has no
        // log events, so no Log row here either).
        // The player screen's sheet is the book's pop-up (tfb-1): Source is a labelled line, "Source The GM".
        await expect(sheet.getByText(/^Source\s*The GM$/)).toBeVisible();
        await expect(sheet.getByText('Set by')).toHaveCount(0);
        await expect(sheet.getByText("From the setting's conditions")).toHaveCount(0);
        // The frame draws no Remove: the status is the GM's alone to end (kpgc-2, #1273).
        await expect(sheet.getByRole('button', { name: 'Remove' })).toHaveCount(0);
        expect(await page.locator('body').innerText()).not.toMatch(SECRET_WORDS);
        await waitForSettled(page, '83-2 picture');
        await page.screenshot({ path: shot(`${size.name === 'phone' ? '83-P1' : '83-2'}-player-secret-sheet-${size.width}-${scheme}`) });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page, '[role="dialog"]')).toEqual([]);
      });

      // No frame draws a secret status with levels (#1273): at its first level only Step up is there, as a step down
      // would end it; at a higher level Step down is too. Never Remove.
      test(`levels: the sheet has no way to end it (${size.name}, ${scheme})`, async ({ page }) => {
        await openSecret(page, 'secretlevels');
        await page.locator('.player-head .status-ring').first().click();
        const sheet = page.getByRole('dialog', { name: 'Restless' });
        const actions = sheet.locator('.dialog__actions button');
        await expect(actions).toHaveText(['Step up']);
        await waitForSettled(page, '1273 levels picture');
        await page.screenshot({ path: shot(`1273-player-secret-levels-${size.width}-${scheme}`) });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page, '[role="dialog"]')).toEqual([]);
        await actions.first().click();
        await expect(actions).toHaveText(['Step up', 'Step down']);
        expect(await page.locator('body').innerText()).not.toMatch(SECRET_WORDS);
      });

      test(`messy data: a long name players see and 99 stacks (${size.name}, ${scheme})`, async ({ page }) => {
        await openSecret(page, 'secretmessy');
        await page.locator('.player-head .status-ring').first().click();
        const sheet = page.getByRole('dialog', { name: LONG_NAME });
        await expect(sheet.getByText('99 stacks')).toBeVisible();
        const box = (await sheet.boundingBox())!;
        expect(box.x + box.width).toBeLessThanOrEqual(size.width);
        expect(await page.locator('body').innerText()).not.toMatch(SECRET_WORDS);
        await waitForSettled(page, '83-2 messy picture');
        await page.screenshot({ path: shot(`${size.name === 'phone' ? '83-P1' : '83-2'}-player-secret-sheet-messy-${size.width}-${scheme}`) });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page, '[role="dialog"]')).toEqual([]);
      });
    });
  }
}
