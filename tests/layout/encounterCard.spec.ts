// The GM's "An encounter" card with the encounter loop (EN4, #642; page 65, frames 65-1, 65-7 A and B, 65-8, 65-11 A
// and B, 65-13 B, 65-14, approved 2026-12-05), in a real browser on the layout page's invented harbour (`&encounter=`).
// What it checks, in plain words:
//   * before a run (65-1, 65-11 A): Start encounter, the horn over its word, takes the card's width on a row of its own
//     between the picked line and the three buttons, with the accent; Done is plain; a tap opens the first sheet;
//   * after a run (65-7 A, 65-11 B): the results line in bold ink, "Lurkers surprised, 40 ft, Party first, Neutral", wrapping
//     inside the card, Again at its end, 44 px, and Done with the accent; with steps skipped (65-7 B), "Both surprised,
//     Tie";
//   * the GM's log (65-8 A, 65-14): the four lines, the reaction's alone with the "Only you" mark, the closed eye and its
//     words; a player's log (65-8 B, 65-13 B): the three lines with the name in brackets, no reaction;
//   * nothing scrolls sideways, every tap is 44 px and 8 px apart, and axe finds no serious problem, at 1180 × 820, the
//     PC (1440) and 375, light and dark.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

async function openScene(page: Page, state: 'before' | 'after' | 'skipped', as: 'gm' | 'player' = 'gm') {
  await page.addInitScript(() => localStorage.setItem('grimoire.navCollapsed', 'yes'));
  await page.goto(`/layout.html?as=${as}&placePage=spot&session=running&encounter=${state}`);
  await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
  if (as === 'gm') {
    await expect(page.locator('.place-page__name')).toBeVisible();
    await expect(page.getByText('Opening…')).toHaveCount(0);
  }
}

const card = (page: Page) => page.locator('.waiting-encounter');
const FULL = 'Lurkers surprised, 40 ft, Party first, Neutral';

/** The box of an element, rounded. */
const box = async (page: Page, selector: string) =>
  page.locator(selector).first().evaluate((el) => {
    const r = el.getBoundingClientRect();
    return { left: Math.round(r.left), right: Math.round(r.right), top: Math.round(r.top), bottom: Math.round(r.bottom), height: Math.round(r.height), width: Math.round(r.width) };
  });

for (const size of [
  { name: 'tablet', width: 1180, height: 820 },
  { name: 'PC', width: 1440, height: 900 },
  { name: 'phone', width: 375, height: 812 },
] as const) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`The encounter card (${size.name}, ${size.width} px, ${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme, reducedMotion: 'reduce' });

      // Purpose (65-1, 65-11 A): Start encounter is the stacked button's wide variant with the horn, on a row of its
      // own between the picked line and the three buttons, the card's width, with the accent; Done is plain; a tap
      // opens the first sheet.
      test('before: Start encounter with the accent, Done plain', async ({ page }) => {
        await openScene(page, 'before');
        const start = card(page).getByRole('button', { name: 'Start encounter' });
        await expect(start).toBeVisible();
        await expect(start).toHaveClass(/button-primary/);
        await expect(start.locator('svg')).toBeVisible();
        await expect(card(page).getByRole('button', { name: 'Done' })).not.toHaveClass(/button-primary/);
        const s = await box(page, '.waiting-encounter .stacked-button--wide');
        const picked = await box(page, '.waiting-encounter .waiting-encounter__picked');
        const group = await box(page, '.waiting-encounter > .stacked-group');
        expect(s.height).toBeGreaterThanOrEqual(44);
        expect(s.top).toBeGreaterThanOrEqual(picked.bottom + 8);
        expect(group.top).toBeGreaterThanOrEqual(s.bottom + 8);
        expect(Math.abs(s.width - group.width)).toBeLessThanOrEqual(1);
        // Purpose (sitting C, C1; 65-1): the creature's row shows its stat line under its name, inside the card.
        const statLine = card(page).locator('.book-detail .stat-line');
        await expect(statLine).toBeVisible();
        await expect(statLine).toContainText('AC');
        const row = await box(page, '.waiting-encounter .book-detail');
        const figures = await box(page, '.waiting-encounter .book-detail .stat-line');
        expect(figures.top).toBeGreaterThanOrEqual(row.top);
        expect(figures.bottom).toBeLessThanOrEqual(row.bottom);
        await card(page).scrollIntoViewIfNeeded();
        await page.screenshot({ path: `test-results/layout-screens/encounter-card-before-${size.width}-${scheme}.png` });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
        await start.click();
        await expect(page.getByRole('dialog', { name: /Encounter, stage 1 of 4/ })).toBeVisible();
      });

      // Purpose (65-7 A, 65-11 B): after a run the results line stands where Start encounter stood, in bold ink, inside the
      // card; Again sits at its end, 44 px and 8 px from the words; Done has the accent.
      test('after: the results line, Again, Done the accent', async ({ page }) => {
        await openScene(page, 'after');
        const line = card(page).locator('.waiting-encounter__results');
        await expect(line).toHaveText(FULL);
        await expect(card(page).getByRole('button', { name: 'Start encounter' })).toHaveCount(0);
        await expect(card(page).getByRole('button', { name: 'Done' })).toHaveClass(/button-primary/);
        const again = await box(page, '.waiting-encounter .waiting-encounter__picked:has(.waiting-encounter__results) > button');
        const words = await box(page, '.waiting-encounter__results');
        const whole = await box(page, '.waiting-encounter');
        expect(again.height).toBeGreaterThanOrEqual(44);
        expect(again.left).toBeGreaterThanOrEqual(words.right + 8);
        expect(again.right).toBeLessThanOrEqual(whole.right + 0.5);
        const ink = await line.evaluate((el) => [getComputedStyle(el).color, getComputedStyle(document.body).color]);
        expect(ink[0]).toBe(ink[1]);
        // Bold, as every frame draws it (65-7 A to C, 65-11 B; review of #647, finding 1): the weight token's 700.
        expect(await line.evaluate((el) => getComputedStyle(el).fontWeight)).toBe('700');
        await card(page).scrollIntoViewIfNeeded();
        await page.screenshot({ path: `test-results/layout-screens/encounter-card-after-${size.width}-${scheme}.png` });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });

      // Purpose (65-7 B): steps closed by their ✕ are left out of the line.
      test('skipped: the line says only what was logged', async ({ page }) => {
        await openScene(page, 'skipped');
        await expect(card(page).locator('.waiting-encounter__results')).toHaveText('Both surprised, Tie');
        await card(page).scrollIntoViewIfNeeded();
        await page.screenshot({ path: `test-results/layout-screens/encounter-card-skipped-${size.width}-${scheme}.png` });
        expect(await layoutProblems(page)).toEqual([]);
      });

      // Purpose (65-8 A, 65-14): the GM's log has the four lines; the reaction's alone carries the "Only you" mark, the
      // closed eye and its words on one line inside the log, never colour alone.
      test('the GM’s log: four lines, the reaction marked Only you', async ({ page }) => {
        await openScene(page, 'after');
        await page.getByRole('button', { name: 'Log', exact: true }).first().click();
        const log = page.getByRole('dialog', { name: 'Log' });
        for (const words of ['The other side was surprised (Lurkers).', 'They met at 40 feet.', 'The party won initiative.']) {
          const entry = log.locator('.log__entry', { has: page.locator('.log__line', { hasText: words }) });
          await expect(entry).toHaveCount(1);
          await expect(entry.locator('.gm-mark')).toHaveCount(0);
        }
        const reaction = log.locator('.log__entry', { has: page.locator('.log__line', { hasText: 'The reaction was Neutral (Lurkers).' }) });
        await expect(reaction).toHaveCount(1);
        const mark = reaction.locator('.gm-mark');
        await expect(mark).toHaveText('Only you');
        await expect(mark.locator('svg')).toBeVisible();
        const inside = await mark.evaluate((el) => {
          const r = el.getBoundingClientRect();
          const e = el.closest('.log__entry')!.getBoundingClientRect();
          return r.right <= e.right + 0.5 && r.left >= e.left - 0.5;
        });
        expect(inside).toBe(true);
        await reaction.scrollIntoViewIfNeeded();
        await page.screenshot({ path: `test-results/layout-screens/encounter-log-gm-${size.width}-${scheme}.png` });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });

      // Purpose (65-8 B, 65-13 B): a player's log has the GM's three lines with the short name in brackets, and no
      // reaction.
      test('a player’s log: three lines, no reaction', async ({ page }) => {
        await openScene(page, 'after', 'player');
        await page.getByRole('button', { name: 'Log', exact: true }).first().click();
        const log = page.getByRole('dialog', { name: 'Log' });
        await expect(log.locator('.log__line', { hasText: 'The other side was surprised (Lurkers).' })).toHaveCount(1);
        await expect(log.locator('.log__line', { hasText: 'They met at 40 feet.' })).toHaveCount(1);
        await expect(log.locator('.log__line', { hasText: 'The party won initiative.' })).toHaveCount(1);
        await expect(log.locator('.log__line', { hasText: /reaction/i })).toHaveCount(0);
        await expect(log.locator('.gm-mark')).toHaveCount(0);
        await page.screenshot({ path: `test-results/layout-screens/encounter-log-player-${size.width}-${scheme}.png` });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });
    });
  }
}
