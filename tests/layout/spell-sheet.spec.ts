// The spell's sheet (loop 9a, RC-7 #985; spec magic-tab-read-and-cast, Solution: The spell's sheet and Cast; frame
// 84-F1 without "What it does in play", approved 2026-12-10). The world is layout.html's
// ?magic=1&embers=arcane&spellSheet=1: Wren, an arcane Lantern Warden whose class says what casting needs, has Mire
// grip ready (reversible at the cast: "Mire release", its own range; a save) and the long lantern's 78-letter name ready
// twice, reversible with a reversed name as long. At 1180 and 375 px, light and dark. Purposes, each a plain sentence:
//   1. Mire grip's sheet reads its facts on one labelled line, its reversed form under its own sub-heading, the "To
//      cast" Notice as a box, its source, and asks which way at its foot with two 44 px buttons; the Pin star and the
//      plain ✕ are 44 px targets; nothing spills sideways and the layout and accessibility checks find nothing.
//   2. The long lantern's Cast opens its sheet with two long names in the two-way Cast: each wraps inside its button
//      (or the buttons stand as a list), never past the sheet's edge, each 44 px tall at least.
// Each run saves a picture of each sheet (`spell-sheet-<size>-<scheme>-mire.png`, `…-long.png`): the built screen
// beside frame 84-F1.
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';
import { openTab } from './playerTabs.ts';

const SIZES = [
  { name: 'tablet', width: 1180, height: 820 },
  { name: 'phone', width: 375, height: 812 },
] as const;

async function toMagicTab(page: Page, scheme: 'light' | 'dark') {
  if (scheme === 'dark') await page.addInitScript(() => localStorage.setItem('grimoire.theme', 'dark'));
  await page.goto('/layout.html?as=player&magic=1&embers=arcane&spellSheet=1');
  await page.getByRole('button', { name: /The Drowned Marches/ }).click();
  await page.evaluate(() => document.fonts.ready);
  await openTab(page, 'Magic');
  await expect(page.getByRole('button', { name: /^Glimmer, 1 of 2 left/ })).toBeVisible();
}

async function settled(page: Page, sheet: Locator) {
  await expect(sheet).toBeVisible();
  // The sheet slides up from the foot: measure once it has come to rest.
  await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running'));
}

async function atLeastATap(target: Locator, what: string) {
  const box = (await target.boundingBox())!;
  expect(Math.round(box.width), `${what} is 44 px wide`).toBeGreaterThanOrEqual(44);
  expect(Math.round(box.height), `${what} is 44 px tall`).toBeGreaterThanOrEqual(44);
  return box;
}

async function withinSheet(sheet: Locator, target: Locator, what: string) {
  const [s, t] = [(await sheet.boundingBox())!, (await target.boundingBox())!];
  expect(t.x, `${what} starts inside the sheet`).toBeGreaterThanOrEqual(s.x - 0.5);
  expect(t.x + t.width, `${what} ends inside the sheet`).toBeLessThanOrEqual(s.x + s.width + 0.5);
}

for (const size of SIZES) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`${size.name} ${scheme}`, () => {
      test.use({ viewport: { width: size.width, height: size.height } });

      test(`1. Mire grip's sheet: facts, reversed form, To cast, which way (${size.name}, ${scheme})`, async ({ page }) => {
        await toMagicTab(page, scheme);
        await page.getByRole('button', { name: /^Mire grip, / }).click();
        const sheet = page.getByRole('dialog', { name: 'Mire grip' });
        await settled(page, sheet);

        await expect(sheet.locator('.spell-sheet__facts')).toHaveText('Level 1, arcane, Range 70 ft, Duration 2 rounds, Save spells');
        await expect(sheet.getByRole('heading', { name: 'Reversed: Mire release' })).toBeVisible();
        await expect(sheet.locator('.spell-sheet__reversed-facts')).toHaveText('Range 30 ft');
        const notice = sheet.getByRole('note');
        await expect(notice).toContainText('To cast: Speak the words aloud');
        expect(await notice.evaluate((el) => getComputedStyle(el).borderTopStyle), 'the Notice is a box').toBe('solid');
        await expect(sheet.getByText('From your setting’s rules: Fen rules p. 12.')).toBeVisible();

        const ways = sheet.getByRole('group', { name: 'Cast which way' });
        await ways.scrollIntoViewIfNeeded();
        for (const name of ['Cast Mire grip', 'Cast Mire release']) {
          const button = ways.getByRole('button', { name });
          await atLeastATap(button, name);
          await withinSheet(sheet, button, name);
        }
        await atLeastATap(sheet.getByRole('button', { name: 'Pin to top' }), 'the Pin star');
        const close = sheet.getByRole('button', { name: 'Close' });
        await atLeastATap(close, '✕');
        await expect(close).toHaveText('✕');

        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(size.width);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page, '[role="dialog"]')).toEqual([]);
        await sheet.evaluate((el) => el.querySelector('.dialog__body, .dialog__scroll')?.scrollTo(0, 0));
        await page.screenshot({ path: test.info().outputPath(`spell-sheet-${size.name}-${scheme}-mire.png`) });
      });

      test(`2. the long lantern's two-way Cast with two long names (${size.name}, ${scheme})`, async ({ page }) => {
        await toMagicTab(page, scheme);
        await page.getByRole('button', { name: /^Cast The long lantern/ }).click();
        const sheet = page.getByRole('dialog', { name: /^The long lantern/ });
        await settled(page, sheet);
        const ways = sheet.getByRole('group', { name: 'Cast which way' });
        await ways.scrollIntoViewIfNeeded();
        for (const name of [/^Cast The long lantern/, /^Cast The long darkness/]) {
          const button = ways.getByRole('button', { name });
          await atLeastATap(button, String(name));
          await withinSheet(sheet, button, String(name));
          expect(await button.evaluate((el) => el.scrollWidth <= el.clientWidth + 1), `${String(name)} wraps inside its button`).toBe(true);
        }
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(size.width);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page, '[role="dialog"]')).toEqual([]);
        await page.screenshot({ path: test.info().outputPath(`spell-sheet-${size.name}-${scheme}-long.png`) });
      });
    });
  }
}
