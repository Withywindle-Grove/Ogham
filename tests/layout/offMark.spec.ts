// The Off mark on a kept class, kindred, patron and spell (ticket #467; page 61, frames 61-3, 61-4, 61-7 and 61-8,
// approved 2026-12-03), in a real browser, in light and dark at 1180 × 820 and 375 px. The world is layout.html's
// ?magic=1&offmark=1: The Reed Zine removed Wren's class, kindred, patron and two of her spells, and she keeps them.
// Purposes, each a plain sentence:
//   1. The full sheet: one muted Off line under the identity line names the class and the kindred in that line's
//      order; the patron's own Off line sits under her heading, her ladder still shown; each line is 44 px tall, wraps
//      inside its column, and nothing scrolls sideways; axe finds nothing serious.
//   2. A tap on the identity's Off line opens a pop-up that says she keeps them and still levels up; a tap on the
//      patron's says she keeps her patron and her ladder (61-7).
//   3. The Magic tab: each removed spell's line starts with its Off mark, wrapping inside its row, Cast as built (61-4).
//   4. The focus ring shows on the Off line when it is reached by the keyboard (61-8).
// Each run saves named pictures into layout-screens, for the built screen beside the approved one:
// off-mark-sheet-, off-mark-popup-, off-mark-patron-, off-mark-magic- and off-mark-focus-<width>-<scheme>.png.
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';
import { openFullSheetFromMenu } from './fullSheetMenu.ts';

const IDENTITY_OFF = 'Off: Reed Warden and Ash-kin, no longer in The Reed Zine';
const WREN = 'Wren Ashgrove-Underhill of the Cinder Roads';
const shot = (name: string, width: number, scheme: string) => `test-results/layout-screens/off-mark-${name}-${width}-${scheme}.png`;

async function open(page: Page, scheme: 'light' | 'dark') {
  if (scheme === 'dark') await page.addInitScript(() => localStorage.setItem('grimoire.theme', 'dark'));
  await page.goto('/layout.html?as=player&magic=1&offmark=1');
  await page.getByRole('button', { name: /The Drowned Marches/ }).click();
  await expect(page.getByRole('region', { name: 'Vitals' })).toBeVisible();
  await expect(page.getByText('Opening…')).toHaveCount(0);
}

/** The line is at least 44 px tall and inside the page's width. */
async function fits(line: Locator, width: number) {
  const box = (await line.boundingBox())!;
  expect(Math.round(box.height), 'the Off line is 44 px tall').toBeGreaterThanOrEqual(44);
  expect(box.x + box.width, 'the Off line stays inside the page').toBeLessThanOrEqual(width + 1);
}

async function settled(page: Page) {
  await page.evaluate(() => document.fonts.ready);
  await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running'));
}

for (const size of [
  { width: 1180, height: 820 },
  { width: 375, height: 812 },
]) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`the Off mark (${size.width} px, ${scheme})`, () => {
      test.use({ viewport: size });

      // At 1180 px an approved character has no full sheet page of its own (the ⋯ has no Full character sheet there:
      // the Player tab draws its rows), so the identity's Off line is checked at 375 px; see pr-text's departures.
      test('1, 2, 4. the full sheet: the identity’s and the patron’s Off lines, their pop-ups and the focus ring', async ({ page }) => {
        test.skip(size.width >= 600, 'no full sheet page on a tablet: the Player tab draws its rows');
        await open(page, scheme);
        await openFullSheetFromMenu(page);
        const line = page.getByRole('button', { name: IDENTITY_OFF });
        await expect(line).toBeVisible();
        await settled(page);
        await fits(line, size.width);
        const patron = page.getByRole('region', { name: 'Patron' });
        const patronLine = patron.getByRole('button', { name: 'Off: no longer in The Reed Zine' });
        await expect(patronLine).toBeVisible();
        await expect(patron.getByText('Prays knee-deep at the first light.')).toBeVisible();
        await fits(patronLine, size.width);
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(size.width);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
        await page.screenshot({ path: shot('sheet', size.width, scheme), fullPage: true });

        // 4. Reached by the keyboard, the line draws base.css's focus ring.
        await line.focus();
        await page.keyboard.press('Shift+Tab');
        await page.keyboard.press('Tab');
        await expect(line).toBeFocused();
        const ring = await line.evaluate((el) => getComputedStyle(el).outlineStyle);
        expect(ring, 'the focus ring shows').not.toBe('none');
        await line.screenshot({ path: shot('focus', size.width, scheme) });

        await line.click();
        const pop = page.getByRole('dialog', { name: 'Reed Warden and Ash-kin are off' });
        await expect(pop.getByText(`Reed Warden and Ash-kin are no longer in The Reed Zine. ${WREN} keeps them and still levels up.`)).toBeVisible();
        await settled(page);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page, '[role="dialog"]')).toEqual([]);
        await page.screenshot({ path: shot('popup', size.width, scheme) });
        await pop.getByRole('button', { name: 'Close' }).click();
        await expect(pop).toBeHidden();

        await patronLine.click();
        const patronPop = page.getByRole('dialog', { name: 'The Mother of Reeds is off' });
        await expect(patronPop.getByText(`The Mother of Reeds is no longer in The Reed Zine. ${WREN} keeps her patron and her ladder.`)).toBeVisible();
        await settled(page);
        expect(await accessibilityProblems(page, '[role="dialog"]')).toEqual([]);
        await page.screenshot({ path: shot('patron', size.width, scheme) });
      });

      test('3. the Magic tab: a removed spell’s line starts with its Off mark, Cast as built', async ({ page }) => {
        await open(page, scheme);
        await page.getByRole('button', { name: 'Magic', exact: true }).click();
        const mud = page.getByRole('button', { name: /^Mud step, off, / });
        await expect(mud).toContainText('Off: no longer in The Reed Zine, ');
        await expect(page.getByRole('button', { name: 'Cast Mud step, off' })).toBeVisible();
        const long = page.getByRole('button', { name: /^Call the slow lantern-light .*, off, / });
        await expect(long).toBeVisible();
        await settled(page);
        for (const row of [mud, long]) {
          const box = (await row.boundingBox())!;
          expect(box.x + box.width, 'the row stays inside the page').toBeLessThanOrEqual(size.width + 1);
        }
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(size.width);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
        await page.screenshot({ path: shot('magic', size.width, scheme), fullPage: true });
      });

      test('1, 2. on a tablet, the sheet beside the Magic tab shows the patron’s Off line and its pop-up', async ({ page }) => {
        test.skip(size.width < 600, 'the sheet sits beside the Magic tab only on a tablet');
        await open(page, scheme);
        await page.getByRole('button', { name: 'Magic', exact: true }).click();
        const sheet = page.getByRole('region', { name: 'Full character sheet' });
        const patronLine = sheet.getByRole('region', { name: 'Patron' }).getByRole('button', { name: 'Off: no longer in The Reed Zine' });
        await expect(patronLine).toBeVisible();
        await settled(page);
        await fits(patronLine, size.width);
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(size.width);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
        await page.screenshot({ path: shot('beside', size.width, scheme), fullPage: true });
        await patronLine.click();
        const patronPop = page.getByRole('dialog', { name: 'The Mother of Reeds is off' });
        await expect(patronPop.getByText(`The Mother of Reeds is no longer in The Reed Zine. ${WREN} keeps her patron and her ladder.`)).toBeVisible();
        await settled(page);
        expect(await accessibilityProblems(page, '[role="dialog"]')).toEqual([]);
        await page.screenshot({ path: shot('patron', size.width, scheme) });
      });
    });
  }
}
