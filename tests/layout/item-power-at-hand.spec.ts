// An item's spell-like power pinned At hand (loop 9a, RC-10 #988; spec magic-tab-read-and-cast, Further Notes B2, At
// hand on the Player tab; frame 84-I1, approved 2026-12-10). The world is layout.html's
// ?magic=1&embers=divine&magicTab=1&turning=1&itemPower=1: Wren, a Lantern Warden, with Glimmer and Turn the undead
// pinned, carries the Thornhilt blade, whose power casts Unmake fear once a day, pinned after them. With itemPower=long
// the block's title is 72 letters. At 1180 and 375 px, light and dark. Purposes, each a plain sentence:
//   1. The pinned power shows At hand after Turn the undead, as 84-I1 draws it: its title "<item>: <power>", the line
//      "Casts Unmake fear" with a plain ember (lsc-6; "1 of 1 left today" heard, not shown), and Use at the right, a 44 px
//      target inside the block.
//   2. A 72-letter title stays inside its block; nothing spills sideways, and the layout and accessibility checks find
//      nothing.
// Each run saves the frame's picture (`layout-screens/84-I1-item-power-at-hand-<size>-<scheme>.png`).
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';
import { openTab } from './playerTabs.ts';

const SIZES = [
  { name: '1180', width: 1180, height: 820 },
  { name: '375', width: 375, height: 812 },
] as const;

const POWER = 'Thornhilt blade: Bolster courage';

async function open(page: Page, scheme: 'light' | 'dark', itemPower: '1' | 'long' = '1') {
  if (scheme === 'dark') await page.addInitScript(() => localStorage.setItem('grimoire.theme', 'dark'));
  await page.goto(`/layout.html?as=player&magic=1&embers=divine&magicTab=1&turning=1&itemPower=${itemPower}`);
  await page.getByRole('button', { name: /The Drowned Marches/ }).click();
  await page.evaluate(() => document.fonts.ready);
  await openTab(page, 'Player');
}

for (const size of SIZES) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`${size.name} ${scheme}`, () => {
      test.use({ viewport: { width: size.width, height: size.height } });

      test(`1-2. the pinned power after Turn the undead, with its line and Use (${size.name}, ${scheme})`, async ({ page }) => {
        await open(page, scheme);
        const block = page.getByRole('list', { name: 'Pinned item powers' });
        await expect(block).toContainText(POWER);
        // The note on screen and a plain ember for its use left; the count's words for a screen reader alone (lsc-6).
        const line = block.locator('.pack__sub');
        await expect(line).toContainText('Casts Unmake fear, 1 of 1 left today');
        // On screen, the note alone: the text without its words for a screen reader (`.visually-hidden`).
        const shown = await line.evaluate((node) => {
          const copy = node.cloneNode(true) as Element;
          copy.querySelectorAll('.visually-hidden').forEach((h) => h.remove());
          return (copy.textContent ?? '').trim();
        });
        expect(shown).toBe('Casts Unmake fear');
        await expect(line.locator('.embers--plain .embers__ember')).toBeVisible();
        const turning = (await page.getByRole('list', { name: 'Pinned turning' }).boundingBox())!;
        const b = (await block.boundingBox())!;
        expect(turning.y + turning.height, 'Turn the undead comes first').toBeLessThanOrEqual(b.y + 0.5);
        const use = (await block.getByRole('button', { name: `Use ${POWER}` }).boundingBox())!;
        expect(Math.round(use.height), 'Use is 44 px tall').toBeGreaterThanOrEqual(44);
        expect(Math.round(use.width), 'Use is 44 px wide').toBeGreaterThanOrEqual(44);
        expect(use.x + use.width, 'Use stays inside the block').toBeLessThanOrEqual(b.x + b.width + 0.5);
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(size.width);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
        await block.scrollIntoViewIfNeeded();
        await page.screenshot({ path: `test-results/layout-screens/84-I1-item-power-at-hand-${size.name}-${scheme}.png`, fullPage: true });
      });

      test(`2. a 72-letter title stays inside its block (${size.name}, ${scheme})`, async ({ page }) => {
        await open(page, scheme, 'long');
        const block = page.getByRole('list', { name: 'Pinned item powers' });
        await expect(block).toContainText('Bolster the courage of the fearful');
        const b = (await block.boundingBox())!;
        const name = (await block.locator('.pack__name').boundingBox())!;
        expect(name.x + name.width, 'the title stays inside the block').toBeLessThanOrEqual(b.x + b.width + 0.5);
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(size.width);
        expect(await layoutProblems(page)).toEqual([]);
        await page.screenshot({ path: `test-results/layout-screens/item-power-at-hand-long-${size.name}-${scheme}.png`, fullPage: true });
      });
    });
  }
}
