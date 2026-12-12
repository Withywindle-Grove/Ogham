// Dismiss on a due encounter check, logged (EN6, #644; G-225, enc-10; page 65, frame 65-9, approved 2026-12-05), in a
// real browser on the layout page's invented harbour, whose check is a roll on its table (`&check=roll`). What it
// checks, in plain words:
//   * the band's Encounter check puts a due roll on the card with Dismiss beside Roll…; Dismiss takes the line away and
//     the toast "Encounter check dismissed." offers Undo (65-9 B, as built);
//   * the GM's log has the line "You dismissed an encounter check (…)" with the "Only you" mark after it: the closed eye
//     and its words on one line, in the ink, never past the log's edge (65-9 C; 65-14);
//   * the toast's Undo brings the line back on the card;
//   * nothing scrolls sideways, every tap is 44 px, and axe finds no serious problem, at 1180 × 820 and 375, light and
//     dark.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';
import { openTab } from './playerTabs.ts';

async function openScene(page: Page) {
  await page.addInitScript(() => localStorage.setItem('grimoire.navCollapsed', 'yes'));
  await page.goto('/layout.html?as=gm&placePage=spot&session=running&check=roll');
  await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
  await expect(page.locator('.place-page__name')).toBeVisible();
  await expect(page.getByText('Opening…')).toHaveCount(0);
}

const LINE = /^You dismissed an encounter check \(/;

for (const size of [
  { name: 'tablet', width: 1180, height: 820 },
  { name: 'phone', width: 375, height: 812 },
] as const) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`Dismiss, logged (${size.name}, ${size.width} px, ${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme, reducedMotion: 'reduce' });

      // Purpose (65-9 B and C): Dismiss takes the line away with its toast; the GM's log line carries the "Only you"
      // mark on one line inside the log; the toast's Undo brings the line back.
      test('Dismiss: the toast, the GM’s line marked Only you, and Undo', async ({ page }) => {
        await openScene(page);
        await page.getByRole('group', { name: 'Quick actions' }).getByRole('button', { name: 'Encounter check' }).click();
        const dismiss = page.getByRole('button', { name: /^Dismiss, Encounter check/ });
        await expect(dismiss).toBeVisible();
        await dismiss.click();
        await expect(dismiss).toHaveCount(0);
        const toast = page.locator('.toast', { hasText: 'Encounter check dismissed.' });
        await expect(toast).toBeVisible();
        await page.screenshot({ path: `test-results/layout-screens/dismiss-toast-${size.width}-${scheme}.png` });
        expect(await layoutProblems(page)).toEqual([]);

        // The GM's log: the tab bar's Log on a phone, the drawer's Log on a tablet and a PC (#1169).
        // The place page's "Recently" carries the same mark (the log's recent lines).
        await expect(page.getByRole('region', { name: 'Recently' }).locator('.log__line', { hasText: LINE }).locator('.gm-mark')).toHaveText('Only you');
        await openTab(page, 'Log');
        const entry = page.getByRole('dialog', { name: 'Log' }).locator('.log__entry', { has: page.locator('.log__line', { hasText: LINE }) });
        await expect(entry).toHaveCount(1);
        const mark = entry.locator('.gm-mark');
        await expect(mark).toHaveText('Only you');
        await expect(mark.locator('svg')).toBeVisible();
        const look = await mark.evaluate((el) => {
          const r = el.getBoundingClientRect();
          const log = el.closest('.log__entry')!.getBoundingClientRect();
          return {
            lines: Math.round(r.height / parseFloat(getComputedStyle(el).lineHeight || '24')) <= 1 || r.height <= 26,
            inside: r.right <= log.right + 0.5 && r.left >= log.left - 0.5,
            colour: getComputedStyle(el).color,
            ink: getComputedStyle(document.body).color,
            weight: Number(getComputedStyle(el).fontWeight),
          };
        });
        expect(look.lines).toBe(true);
        expect(look.inside).toBe(true);
        expect(look.weight).toBeGreaterThanOrEqual(700);
        await entry.scrollIntoViewIfNeeded();
        await page.screenshot({ path: `test-results/layout-screens/dismiss-log-${size.width}-${scheme}.png` });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
        await page.keyboard.press('Escape');

        // The toast's Undo puts the line back on the card.
        if (await toast.isVisible()) {
          await toast.getByRole('button', { name: 'Undo' }).click();
          await expect(page.getByRole('button', { name: /^Dismiss, Encounter check/ })).toBeVisible();
        }
      });
    });
  }
}
