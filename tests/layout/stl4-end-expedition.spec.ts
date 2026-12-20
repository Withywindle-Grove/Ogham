// End expedition's pop-up and the GM's arrival card (STL4, #1142; page 87, 87-D1 and 87-D2, approved 2026-12-11,
// redrawn and approved 2026-12-17), in a real browser on the layout page's town with the party in it during an
// expedition (`?as=gm&gmTown=under`: Reedmouth, a settlement; `&name=long` its 72-character name). Purposes, in plain
// words:
//   1. 87-D2: the arrival card is one row: the settlement's name, End expedition · Not now as one group of one height
//      and width, each with its icon left of its word, none the accent; with the long name it wraps and still fits.
//   2. 87-D1: the card's End expedition opens the pop-up with the settlement picked: Where?, Transit time with its
//      stepper, Asynchronous with its ⓘ, then Cancel · End expedition as one group, End expedition the one accent.
//   3. At 1,180 × 820 and 375, light and dark: nothing runs past the screen, no target under 44 px, nothing too small
//      (layoutProblems), and no serious accessibility problem, with the card and with the pop-up open.
// Named pictures go to test-results/layout-screens for sitting C.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';
import { endSheet } from './endExpedition.ts';

const SIZES = [
  { name: 'tablet', width: 1180, height: 820 },
  { name: 'phone', width: 375, height: 812 },
] as const;

async function openTown(page: Page, width: number, height: number, scheme: 'light' | 'dark', extra = '') {
  if (scheme === 'dark') await page.addInitScript(() => localStorage.setItem('grimoire.theme', 'dark'));
  await page.setViewportSize({ width, height });
  await page.goto(`/layout.html?as=gm&gmTown=under${extra}`);
  await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
  await expect(page.locator('.place-page__name')).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

/** The two buttons share one height and width, each icon left of its word. */
async function oneGroup(first: ReturnType<Page['getByRole']>, second: ReturnType<Page['getByRole']>) {
  const [a, b] = [(await first.boundingBox())!, (await second.boundingBox())!];
  expect(Math.round(a.height)).toBe(Math.round(b.height));
  expect(Math.abs(a.width - b.width)).toBeLessThanOrEqual(1);
  for (const button of [first, second]) {
    const [icon, word] = [(await button.locator('svg').boundingBox())!, (await button.locator('span').last().boundingBox())!];
    expect(icon.x + icon.width).toBeLessThanOrEqual(word.x + 1);
  }
}

for (const size of SIZES) {
  for (const scheme of ['light', 'dark'] as const) {
    test(`87-D2: the arrival card, one row (${size.name}, ${scheme})`, async ({ page }) => {
      await openTown(page, size.width, size.height, scheme);
      const card = page.getByRole('region', { name: 'Arrived at Reedmouth' });
      await expect(card).toBeVisible();
      const end = card.getByRole('button', { name: 'End expedition at Reedmouth' });
      const notNow = card.getByRole('button', { name: 'Not now' });
      await oneGroup(end, notNow);
      await expect(end).not.toHaveClass(/button-primary/);
      await expect(notNow).not.toHaveClass(/button-primary/);
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page, '.arrival-card')).toEqual([]);
      await card.screenshot({ path: `test-results/layout-screens/87-D2-arrival-card-${size.name}-${scheme}.png` });
    });

    test(`87-D1: End expedition's pop-up, the settlement picked (${size.name}, ${scheme})`, async ({ page }) => {
      await openTown(page, size.width, size.height, scheme);
      await page.getByRole('button', { name: 'End expedition at Reedmouth' }).click();
      const sheet = endSheet(page);
      await expect(sheet).toBeVisible();
      await expect(sheet.getByRole('button', { name: 'Where?: Reedmouth' })).toBeVisible();
      await expect(sheet.getByRole('group', { name: 'Transit time' })).toContainText('No time');
      await expect(sheet.getByRole('switch', { name: 'Asynchronous' })).toHaveAttribute('aria-checked', 'false');
      await expect(sheet.getByRole('button', { name: 'About Asynchronous' })).toBeVisible();
      const cancel = sheet.getByRole('button', { name: 'Cancel' });
      const end = sheet.getByRole('button', { name: 'End expedition' });
      await oneGroup(cancel, end);
      await expect(end).toHaveClass(/button-primary/);
      await expect(sheet.locator('.button-primary')).toHaveCount(1);
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page, '[role="dialog"]')).toEqual([]);
      await sheet.screenshot({ path: `test-results/layout-screens/87-D1-end-expedition-${size.name}-${scheme}.png` });
    });
  }

  // Purpose: a 72-character settlement name wraps in the card and the pop-up's Where?, and still fits.
  test(`87-D2 and 87-D1 with a long name (${size.name}, light)`, async ({ page }) => {
    await openTown(page, size.width, size.height, 'light', '&name=long');
    const card = page.getByRole('region', { name: /^Arrived at Reedmouth-under/ });
    await expect(card).toBeVisible();
    expect(await layoutProblems(page)).toEqual([]);
    await card.screenshot({ path: `test-results/layout-screens/87-D2-arrival-card-long-${size.name}-light.png` });
    await card.getByRole('button', { name: /^End expedition at / }).click();
    const sheet = endSheet(page);
    await expect(sheet.getByRole('button', { name: /^Where\?: Reedmouth-under/ })).toBeVisible();
    await sheet.getByRole('button', { name: 'More Transit time' }).click();
    await expect(sheet.getByRole('group', { name: 'Transit time' })).toContainText('1 day');
    expect(await layoutProblems(page)).toEqual([]);
    await sheet.screenshot({ path: `test-results/layout-screens/87-D1-end-expedition-long-${size.name}-light.png` });
  });
}
