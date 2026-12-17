// Memorise (loop 9b, MP-3 #991; page 84, frames 84-C1, 84-C2 and 84-P2, approved 2026-12-10), in a real browser, at
// 1180 × 820 (a tablet held sideways) and 375 × 812 (a phone), light and dark. The world is layout.html's
// ?magic=1&memorise=1: Wren, an arcane caster, opens Memorise from the Magic tab; Mire grip is reversible and memorised
// as Mire release; the long lantern's 78-letter name sits at level 2. 84-C2 opens from the component gallery's "Open
// Memorise, no book at hand": the app reaches it only once loop 9c gives books a state (SB-6 #1000). Purposes, each a
// plain sentence:
//   1. The sheet fits: nothing scrolls sideways, the layout and accessibility checks find nothing (44 px targets, no
//      text under 14 px, contrast), the rule Notice comes first, and the foot's Same as today and Memorise are one
//      height, 56 px (mt-18), Memorise the sheet's one accent.
//   2. The long spell name wraps over more than one line beside its stepper, which stays on its row at the right and on
//      the screen (story 60); the reversible spell's two ways sit under its name, each 44 px.
//   3. A class that memorises each spell once: + on a chosen spell opens its pop-up over the sheet, in its own form
//      (CLAUDE.md: a pop-up from inside a sheet), the sheet still open under it, and it fits too.
//   4. With no book at hand (84-C2) the sheet fits: the warning Notice, what stays, and Spellbook; no stepper.
//   5. On the Magic tab a spell memorised the reversed way says "⇄ memorised as Mire release" under its name (story 10;
//      84-A1), and the tab still fits.
// The pictures go to test-results/layout-screens/84-C1-memorise-*, 84-P2-memorise-* and 84-C2-no-book-* for sitting C.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { openTab } from './playerTabs.ts';
import { accessibilityProblems, allOf, layoutProblems } from './checks.ts';

const SIZES = [
  { name: 'tablet', width: 1180, height: 820 },
  { name: 'phone', width: 375, height: 812 },
] as const;
const SCHEMES = ['light', 'dark'] as const;
const LONG = 'The long lantern of the drowned abbey that burns beneath the black water until dawn';

async function openMemorise(page: Page, size: (typeof SIZES)[number], scheme: 'light' | 'dark', flag: '1' | 'once' = '1') {
  await page.setViewportSize({ width: size.width, height: size.height });
  if (scheme === 'dark') await page.addInitScript(() => localStorage.setItem('grimoire.theme', 'dark'));
  await page.goto(`/layout.html?as=player&magic=1&memorise=${flag}`);
  await page.getByRole('button', { name: /The Drowned Marches/ }).click();
  await openTab(page, 'Magic');
  await page.getByRole('button', { name: 'Memorise', exact: true }).click();
  const sheet = page.getByRole('dialog', { name: 'Memorise' });
  await expect(sheet.getByRole('note')).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  await sheet.evaluate((el) => Promise.all(el.getAnimations({ subtree: true }).map((a) => a.finished)));
  return sheet;
}

const shotOf = (size: (typeof SIZES)[number]) => (size.name === 'phone' ? '84-P2-memorise' : '84-C1-memorise');

for (const size of SIZES) {
  for (const scheme of SCHEMES) {
    test(`1. Memorise fits, the rule first, the foot one height (${shotOf(size)}, ${size.name}, ${scheme})`, async ({ page }) => {
      const sheet = await openMemorise(page, size, scheme);
      await page.screenshot({ path: `test-results/layout-screens/${shotOf(size)}-${size.width}-${scheme}.png` });
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(size.width);
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page, '[role="dialog"]')).toEqual([]);
      // The rule Notice is the sheet's first content, above the first level.
      const notice = (await sheet.getByRole('note').boundingBox())!;
      const level = (await sheet.getByRole('region', { name: 'Level 1' }).boundingBox())!;
      expect(notice.y).toBeLessThan(level.y);
      // Same as today and Memorise: one height, 56 px; Memorise the one accent.
      const today = (await sheet.getByRole('button', { name: 'Same as today' }).boundingBox())!;
      const memorise = (await sheet.getByRole('button', { name: 'Memorise', exact: true }).boundingBox())!;
      expect(Math.round(today.height)).toBe(Math.round(memorise.height));
      expect(Math.round(memorise.height)).toBeGreaterThanOrEqual(56);
      expect(await sheet.locator('.button-primary').count()).toBe(1);
    });

    test(`2. a long name wraps beside its stepper; the two ways sit under the name (${size.name}, ${scheme})`, async ({ page }) => {
      const sheet = await openMemorise(page, size, scheme);
      const row = sheet.locator('.list-row--control').filter({ hasText: LONG });
      await row.scrollIntoViewIfNeeded();
      const found = await row.evaluate((el) => {
        const title = el.querySelector('.list-row__title')!;
        const words = document.createRange();
        words.selectNodeContents(title);
        const lines = new Set([...words.getClientRects()].filter((r) => r.width > 0).map((r) => Math.round(r.top))).size;
        const stepper = el.querySelector('.stepper')!.getBoundingClientRect();
        const body = el.querySelector('.list-row__body')!.getBoundingClientRect();
        return { lines, beside: stepper.left >= body.right - 1, onScreen: stepper.right <= window.innerWidth };
      });
      expect(found.lines).toBeGreaterThan(1);
      expect(found.beside).toBe(true);
      expect(found.onScreen).toBe(true);
      const ways = sheet.getByRole('group', { name: 'Mire grip: which way' });
      await ways.scrollIntoViewIfNeeded();
      await expect(ways.getByRole('button', { name: 'Mire release' })).toHaveAttribute('aria-pressed', 'true');
      for (const button of await allOf(ways.getByRole('button'), { atLeast: 2 })) expect(Math.round((await button.boundingBox())!.height)).toBeGreaterThanOrEqual(44);
      const nameBox = (await sheet.locator('.list-row--control').filter({ hasText: 'Mire grip' }).boundingBox())!;
      expect((await ways.boundingBox())!.y).toBeGreaterThanOrEqual(nameBox.y + nameBox.height - 1);
    });

    test(`3. once only: + on a chosen spell explains in its own pop-up over the sheet (${size.name}, ${scheme})`, async ({ page }) => {
      const sheet = await openMemorise(page, size, scheme, 'once');
      await sheet.getByRole('button', { name: 'More Glimmer' }).click();
      const why = page.getByRole('dialog', { name: 'Glimmer is chosen already' });
      await expect(why).toBeVisible();
      await why.evaluate((el) => Promise.all(el.getAnimations({ subtree: true }).map((a) => a.finished)));
      // Its own form (the blocked pop-up is always the Sheet: `BlockedSheet`), over the Memorise sheet, which stays open.
      await expect(why.getByText('Wren of the Lantern Wardens’ class memorises each spell once only. Choose another spell.')).toBeVisible();
      await expect(sheet).toBeVisible();
      await page.screenshot({ path: `test-results/layout-screens/84-C1-memorise-once-${size.width}-${scheme}.png` });
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(size.width);
      expect(await layoutProblems(page)).toEqual([]);
    });

    test(`5. the tab says "⇄ memorised as Mire release" under the name, and the page fits (84-A1, ${size.name}, ${scheme})`, async ({ page }) => {
      await page.setViewportSize({ width: size.width, height: size.height });
      if (scheme === 'dark') await page.addInitScript(() => localStorage.setItem('grimoire.theme', 'dark'));
      await page.goto('/layout.html?as=player&magic=1&memorise=1');
      await page.getByRole('button', { name: /The Drowned Marches/ }).click();
      await openTab(page, 'Magic');
      const row = page.getByRole('button', { name: /^Mire grip, ⇄ memorised as Mire release/ });
      await expect(row).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      await row.scrollIntoViewIfNeeded();
      await page.screenshot({ path: `test-results/layout-screens/84-A1-memorised-as-${size.width}-${scheme}.png` });
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(size.width);
      expect(await layoutProblems(page)).toEqual([]);
    });

    test(`4. no book at hand: the warning, what stays and Spellbook fit (84-C2, ${size.name}, ${scheme})`, async ({ page }) => {
      await page.setViewportSize({ width: size.width, height: size.height });
      await page.goto(`/gallery.html?theme=${scheme}`);
      await expect(page.getByRole('heading', { name: 'Component gallery' })).toBeVisible();
      await page.getByRole('button', { name: 'Open Memorise, no book at hand' }).click();
      const sheet = page.getByRole('dialog', { name: 'Memorise' });
      await expect(sheet.getByText('Your spell book is not with you.')).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      await sheet.evaluate((el) => Promise.all(el.getAnimations({ subtree: true }).map((a) => a.finished)));
      await page.screenshot({ path: `test-results/layout-screens/84-C2-no-book-${size.width}-${scheme}.png` });
      await expect(sheet.getByText('You keep the spells already in memory until you cast them.')).toBeVisible();
      await expect(sheet.getByRole('button', { name: 'Spellbook' })).toBeVisible();
      await expect(sheet.locator('.stepper')).toHaveCount(0);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(size.width);
      expect(await accessibilityProblems(page, '[role="dialog"]')).toEqual([]);
    });
  }
}
