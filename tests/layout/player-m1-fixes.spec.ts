// Francis's five fixes to the Player tab as built (#1070; "Approve with fixes", 2026-11-20, from the as-built pictures),
// each to page M1 (frames M1a, M1e, M1f), on the shared P1-like character (layout.html?as=player&p1=…). Purposes, in
// plain words:
//   1. In the notices sheet, "To finish" is no card: "You can play now." a plain line, each step a row with its chevron
//      and a thin solid rule under it (M1e; solid by the standard look), and a step still opens.
//   The full sheet's own page keeps its own headings and its languages in bold.
// (2 to 5 were of the old page's headings, foot, languages and cards, gone with #1850.)
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { layoutProblems } from './checks.ts';
import { openFullSheetFromMenu } from './fullSheetMenu.ts';

const SIZES = [
  { name: 'phone', width: 375, height: 812 },
  { name: 'tablet', width: 1024, height: 768 },
] as const;
const SCHEMES = ['light', 'dark'] as const;
const NOTICES = '.top-row .notices-button';

/** The Player tab (page 99): its header has Notices at every width. */
async function openPlayer(page: Page, flag = '1') {
  await page.goto(`/layout.html?as=player&p1=${flag}`);
  await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
  await expect(page.locator(NOTICES)).toBeVisible();
  await expect(page.locator('.player-page')).toBeVisible();
  await expect(page.getByText('Opening…')).toHaveCount(0);
  await page.evaluate(() => document.fonts.ready);
}

const settled = (page: Page) => page.waitForFunction(() => [...document.querySelectorAll('.dialog__backdrop')].every((b) => b.getAnimations({ subtree: true }).every((a) => a.playState !== 'running')));

/** A heading's type as drawn: its size, its capitals and their spacing. */
const typeOf = (page: Page, selector: string) =>
  page.locator(selector).first().evaluate((el) => {
    const s = getComputedStyle(el);
    return { size: s.fontSize, caps: s.fontVariantCaps, transform: s.textTransform, family: s.fontFamily, weight: s.fontWeight, spacing: s.letterSpacing };
  });

for (const scheme of SCHEMES) {
  test.describe(`the Player tab's fixes of 20 Nov (${scheme})`, () => {
    test.use({ colorScheme: scheme });

    for (const size of SIZES) {
      test(`1. "To finish" in the notices sheet: a plain line and rows with chevrons, no card (${size.name}, ${scheme})`, async ({ page }) => {
        await page.setViewportSize({ width: size.width, height: size.height });
        await openPlayer(page, 'finish');
        await page.locator(NOTICES).first().click();
        const sheet = page.getByRole('dialog', { name: 'Notices' });
        await sheet.getByRole('button', { name: 'Next' }).click();
        await settled(page);
        const card = sheet.getByRole('region', { name: 'To finish' });
        // No card: no edge, no fill.
        const box = await card.evaluate((el) => {
          const s = getComputedStyle(el);
          return { edge: parseFloat(s.borderTopWidth), fill: s.backgroundColor, padding: parseFloat(s.paddingTop) };
        });
        expect(box).toEqual({ edge: 0, fill: 'rgba(0, 0, 0, 0)', padding: 0 });
        // "You can play now." a plain line, not a heading.
        await expect(card.locator('p', { hasText: /^You can play now\.$/ })).toBeVisible();
        await expect(card.getByRole('heading')).toHaveCount(0);
        // The step a row with its chevron (an icon, never "›") and a thin solid rule under it; no boxed button.
        const row = card.locator('.list-row').filter({ hasText: /^Languages$/ });
        await expect(row.locator('.list-row__chevron svg')).toBeVisible();
        await expect(card.getByText('›')).toHaveCount(0);
        expect(await row.evaluate((el) => getComputedStyle(el).borderBottomStyle)).toBe('solid');
        expect(await card.locator('.button-secondary').count()).toBe(0);
        expect((await row.boundingBox())!.height).toBeGreaterThanOrEqual(44);
        expect(await layoutProblems(page)).toEqual([]);
        // The step still opens.
        await card.getByRole('button', { name: /Languages/ }).click();
        await expect(page.getByRole('dialog', { name: 'Languages' })).toBeVisible();
      });
    }
  });
}

test('the full sheet’s own page keeps its headings and its bold language boxes', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await openPlayer(page);
  await openFullSheetFromMenu(page);
  const heading = await typeOf(page, 'section[aria-label="Scores"] h2.sheet__label');
  expect(heading.transform).toBe('none');
  expect(heading.caps).toBe('small-caps');
  const box = page.getByRole('region', { name: 'Languages' }).locator('.sheet__box').first();
  await expect(box).toBeVisible();
  expect(await box.evaluate((el) => getComputedStyle(el).fontWeight)).toBe('700');
});
