// A table where a spell's notes name it, and links in an item's notes (ticket #623, PP5; docs/specs/player-pack-loop.md,
// pp-9 and pp-10, seam 3; built parts, approved from pictures of the real screen at sitting C, pp-20). The world is
// layout.html's ?magic=1&links=1, as the player: Mire grip's notes name a table Wren may read and a GM-only one; her reed
// lantern's notes link a fen candle (a thing she may read) and a bog lurker (a creature she may not). Purposes, each a
// plain sentence:
//   1. The opened spell draws the named table where it stands, titled, inside the sheet's width; the GM-only table
//      draws nothing, title included; nothing spills sideways, and the layout and accessibility checks find nothing.
//   2. The item's sheet draws its notes' link to the candle as a link with a 44 px tap area, the lurker's name as plain
//      words; a tap opens the candle's entry, and nothing spills or fails a check, in the sheet or its pop-up.
//   3. The player's Setting rules (the rules browser, over the stack) draws the table in Mire grip's Notes line and
//      under the Lantern Warden's "Mud sense", full width; the GM-only table draws nothing; nothing spills or fails.
// At a phone's 375 px, a tablet held sideways (1180 × 820) and a PC (1440 × 900), light and dark. Each picture is saved
// into layout-screens for sitting C.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

const SIZES = [
  { width: 375, height: 812 },
  { width: 1180, height: 820 },
  { width: 1440, height: 900 },
];

async function open(page: Page, scheme: 'light' | 'dark', size: { width: number; height: number }) {
  if (scheme === 'dark') await page.addInitScript(() => localStorage.setItem('grimoire.theme', 'dark'));
  await page.setViewportSize(size);
  await page.goto('/layout.html?as=player&magic=1&links=1');
  await page.getByRole('button', { name: /The Drowned Marches/ }).click();
}

/** The player's ⋯ (a phone's Menu) → Setting rules: the campaign's rules browser, over the player's read. */
async function openRules(page: Page, width: number) {
  if (width < 600) await page.locator('.top-row').getByRole('button', { name: 'Menu' }).click();
  else await page.getByRole('button', { name: 'Character options' }).click();
  await page.getByRole('button', { name: 'Setting rules' }).click();
}

/** Waits for fonts and for any sheet still sliding to come to rest, so what is measured is where it stays. */
async function settled(page: Page) {
  await page.evaluate(() => document.fonts.ready);
  await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running'));
}

for (const scheme of ['light', 'dark'] as const) {
  for (const size of SIZES) {
    test.describe(`${size.width} px, ${scheme}`, () => {
      test(`1. a spell's notes draw the table they name; a GM-only one draws nothing (${size.width}, ${scheme})`, async ({ page }) => {
        await open(page, scheme, size);
        await page.getByRole('navigation', { name: 'Main' }).getByRole('button', { name: 'Magic', exact: true }).click();
        await page.getByRole('button', { name: /^Mire grip/ }).first().click();
        const sheet = page.getByRole('dialog', { name: 'Mire grip' });
        await expect(sheet).toBeVisible();
        const table = sheet.getByRole('table', { name: 'Where the mud lets go' });
        await expect(table).toBeVisible();
        await expect(sheet.getByText('What the mud whispers')).toHaveCount(0);
        await settled(page);
        const [t, s] = [(await table.boundingBox())!, (await sheet.boundingBox())!];
        expect(t.x + t.width, 'the table stays inside the sheet').toBeLessThanOrEqual(s.x + s.width + 1);
        // The die and each range stay on one line beside a long result ("d6", "1–2"), never a letter a line.
        const lines = await table.locator('thead th, tbody td').evaluateAll((cells) =>
          cells
            .filter((c) => c.matches(':first-child'))
            .map((c) => {
              const range = document.createRange();
              range.selectNodeContents(c);
              return new Set([...range.getClientRects()].map((r) => Math.round(r.top))).size;
            }),
        );
        expect(lines, 'the die and the ranges, one line each').toEqual([1, 1, 1, 1]);
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(size.width);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page, '[role="dialog"]')).toEqual([]);
        await page.screenshot({ path: `test-results/layout-screens/pp623-spell-table-${size.width}-${scheme}.png` });
      });

      test(`3. the rules browser draws the table in a spell's notes and a class ability's note (${size.width}, ${scheme})`, async ({ page }) => {
        await open(page, scheme, size);
        await openRules(page, size.width);
        await page.getByText(/^Spells: /).click();
        await page.getByRole('button', { name: /^Mire grip/ }).click();
        const spell = page.getByRole('article', { name: 'Mire grip' });
        const notes = spell.locator('.rules-browser__line').filter({ has: page.getByText('Notes', { exact: true }) });
        await expect(notes.getByRole('table', { name: 'Where the mud lets go' })).toBeVisible();
        await expect(spell.getByText('What the mud whispers')).toHaveCount(0);
        await settled(page);
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(size.width);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
        await page.screenshot({ path: `test-results/layout-screens/pp623-rules-spell-${size.width}-${scheme}.png`, fullPage: true });

        await open(page, scheme, size);
        await openRules(page, size.width);
        await page.getByText(/^Classes: /).click();
        await page.getByRole('button', { name: /^Lantern Warden/ }).click();
        const klass = page.getByRole('article', { name: 'Lantern Warden' });
        const ability = klass.locator('.rules-browser__line').filter({ has: page.getByText('Mud sense', { exact: true }) }).last();
        await expect(ability.getByText('From level 2 the warden reads which way the mud will give.')).toBeVisible();
        await expect(ability.getByRole('table', { name: 'Where the mud lets go' })).toBeVisible();
        await settled(page);
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(size.width);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
        await page.screenshot({ path: `test-results/layout-screens/pp623-rules-ability-${size.width}-${scheme}.png`, fullPage: true });
      });

      test(`2. an item's notes draw their links; the creature's name is words (${size.width}, ${scheme})`, async ({ page }) => {
        await open(page, scheme, size);
        await page.getByRole('navigation', { name: 'Main' }).getByRole('button', { name: 'Pack' }).click();
        await page.getByRole('button', { name: /^Reed lantern/ }).last().click();
        const sheet = page.getByRole('dialog', { name: 'Reed lantern' });
        await expect(sheet).toBeVisible();
        const candle = sheet.getByRole('link', { name: 'fen candle' });
        await expect(candle).toBeVisible();
        await expect(sheet.getByRole('link', { name: 'bog lurker' })).toHaveCount(0);
        await expect(sheet.getByText(/a bog lurker shuns its light\./)).toBeVisible();
        await settled(page);
        // The tap area: 44 px tall by the invisible box over the words (the Link in text, pw-5).
        const tap = await candle.evaluate((el) => {
          const box = el.getBoundingClientRect();
          const after = getComputedStyle(el, '::after');
          return { height: Math.max(box.height, parseFloat(after.height) || 0) };
        });
        expect(Math.round(tap.height), 'the link’s tap area is 44 px tall').toBeGreaterThanOrEqual(44);
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(size.width);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page, '[role="dialog"]')).toEqual([]);
        await page.screenshot({ path: `test-results/layout-screens/pp623-item-links-${size.width}-${scheme}.png` });

        await candle.click();
        const entry = page.getByRole('dialog', { name: 'Fen candle' });
        await expect(entry).toBeVisible();
        await expect(entry.getByText(/A stub of rush and tallow that burns green\./)).toBeVisible();
        await settled(page);
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(size.width);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page, '[role="dialog"]')).toEqual([]);
        await page.screenshot({ path: `test-results/layout-screens/pp623-item-link-entry-${size.width}-${scheme}.png` });
      });
    });
  }
}
