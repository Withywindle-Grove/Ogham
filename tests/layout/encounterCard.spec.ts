// The encounter panel in the Urgent pop-up (scene-build SB7, "The panel"; #1679; page 97, 97-G13 and 97-G81, approved
// 2026-12-21; until then the "An encounter" card of EN4, #642), and the encounter's lines in the log (page 65, 65-8,
// 65-13 B, 65-14, approved 2026-12-05), in a real browser on the layout page's invented harbour (`&encounter=`).
// The panel waits behind the GM's "!" and is read in the Urgent pop-up (notices-for-the-gm, #1334); the same panel on the
// place page is checked by encounterStage.spec.ts.
// The phone's "!" stands in its top row (#1336, 92-P5), so the panel's checks and the logs run at all three sizes.
// What it checks, in plain words:
//   * before a run: the table line and Change above Done (plain), then Start encounter (the accent, the crossed swords at
//     the left of its word; the last one, std-6, #2321), equal widths, side by side (on a phone one under the other); a tap
//     opens the first sheet;
//   * after a run (es-2; page 78, 78-4): the results one a line, the step's plain name in a column at the left and the
//     result bold in ink at the right, the unit in full ("40 feet"); the table line under them, then Reroll (plain) and
//     Resolve encounter (the accent); with steps skipped (78-5 D), only Surprise and Initiative; with a 45-letter name
//     (78-5 C), the result wraps under its own column, inside the panel;
//   * the GM's log (65-8 A, 65-14): the four lines, the reaction's alone with the "Only you" mark, the closed eye and its
//     words; a player's log (65-8 B, 65-13 B): the three lines with the name in brackets, no reaction;
//   * nothing scrolls sideways, every tap is 44 px and 8 px apart, and axe finds no serious problem, at 1180 × 820, the
//     PC (1440) and 375, light and dark.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';
import { openTab } from './playerTabs.ts';

async function openScene(page: Page, state: 'before' | 'after' | 'skipped' | 'long', as: 'gm' | 'player' = 'gm') {
  await page.goto(`/layout.html?as=${as}&placePage=spot&session=running&encounter=${state}`);
  await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
  if (as === 'gm') {
    await expect(page.locator('.place-page__name')).toBeVisible();
    await expect(page.getByText('Opening…')).toHaveCount(0);
  }
}

/** Opens the Urgent pop-up from the GM's "!", where the panel waits (notices-for-the-gm). */
async function openUrgent(page: Page) {
  await page.getByRole('button', { name: /^Urgent, \d+ waiting$/ }).click();
  await expect(page.getByRole('dialog', { name: 'Urgent' })).toBeVisible();
}

const panel = (page: Page) => page.getByRole('dialog', { name: 'Urgent' }).locator('.encounter-panel');
const FULL = ['Surprise: Lurkers surprised', 'Distance: 40 feet', 'Initiative: Party first', 'Reaction: Neutral'];

/** The panel's results as "<step>: <result>", one a line. */
const results = (page: Page) =>
  panel(page)
    .locator('.encounter-panel__results dt')
    .evaluateAll((dts) => dts.map((dt) => `${dt.textContent}: ${dt.nextElementSibling?.textContent}`));

/** The boxes of the panel's results: each name and each result. */
const resultBoxes = (page: Page) =>
  panel(page)
    .locator('.encounter-panel__results dt')
    .evaluateAll((dts) =>
      dts.map((dt) => {
        const box = (el: Element) => {
          const r = el.getBoundingClientRect();
          return { left: Math.round(r.left), right: Math.round(r.right), top: Math.round(r.top), height: Math.round(r.height) };
        };
        return { name: box(dt), result: box(dt.nextElementSibling!) };
      }),
    );

/** The foot's buttons: their words, place, height and width. */
const foot = (page: Page) =>
  panel(page)
    .locator('.encounter-panel__foot button')
    .evaluateAll((els) =>
      els.map((el) => {
        const r = el.getBoundingClientRect();
        return { words: el.textContent, top: Math.round(r.top), bottom: Math.round(r.bottom), height: Math.round(r.height), width: Math.round(r.width) };
      }),
    );

/** The box of an element, rounded. */
const box = async (page: Page, selector: string) =>
  panel(page)
    .locator(selector)
    .first()
    .evaluate((el) => {
      const r = el.getBoundingClientRect();
      return { left: Math.round(r.left), right: Math.round(r.right), top: Math.round(r.top), bottom: Math.round(r.bottom) };
    });

/** The panel's right edge. */
const rightEdge = (page: Page) => panel(page).evaluate((el) => el.getBoundingClientRect().right);

for (const size of [
  { name: 'tablet', width: 1180, height: 820 },
  { name: 'PC', width: 1440, height: 900 },
  { name: 'phone', width: 375, height: 812 },
] as const) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`The encounter panel in Urgent (${size.name}, ${size.width} px, ${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme, reducedMotion: 'reduce' });

      /** Two buttons of one height and width, 44 px or more, side by side; on a phone one under the other. */
      const footStands = async (page: Page, words: string[]) => {
        const row = await foot(page);
        expect(row.map((b) => b.words?.trim())).toEqual(words);
        for (const b of row) expect(b.height).toBeGreaterThanOrEqual(44);
        expect(new Set(row.map((b) => b.height)).size).toBe(1);
        expect(Math.abs(row[0]!.width - row[1]!.width)).toBeLessThanOrEqual(1);
        if (size.width === 375) expect(row[1]!.top).toBeGreaterThanOrEqual(row[0]!.bottom + 7);
        else expect(Math.abs(row[0]!.top - row[1]!.top)).toBeLessThanOrEqual(1);
        const picked = await box(page, '.encounter-panel__quiet');
        expect(row[0]!.top).toBeGreaterThanOrEqual(picked.bottom);
      };

      // Purpose (97-G13; std-6, #2321): the table line and Change stand above Done (plain), then Start encounter (the accent,
      // the crossed swords at the left of its word); a tap on Start encounter opens the first sheet.
      test('before: Done plain, then Start encounter the accent, in the Urgent pop-up', async ({ page }) => {
        await openScene(page, 'before');
        await openUrgent(page);
        const start = panel(page).getByRole('button', { name: 'Start encounter' });
        await expect(start).toBeVisible();
        await expect(start).toHaveClass(/button-primary/);
        await expect(start.locator('svg')).toBeVisible();
        await expect(panel(page).getByRole('button', { name: 'Done' })).not.toHaveClass(/button-primary/);
        await footStands(page, ['Done', 'Start encounter']);
        // Purpose (sitting C, C1; 65-1): the creature's box shows its stat line under its name, inside the panel.
        const statLine = panel(page).locator('.creature-box .stat-line');
        await expect(statLine).toBeVisible();
        await expect(statLine).toContainText('AC');
        const row = await box(page, '.creature-box');
        const figures = await box(page, '.creature-box .stat-line');
        expect(figures.top).toBeGreaterThanOrEqual(row.top);
        expect(figures.bottom).toBeLessThanOrEqual(row.bottom);
        await panel(page).scrollIntoViewIfNeeded();
        await page.screenshot({ path: `test-results/layout-screens/encounter-card-before-${size.width}-${scheme}.png` });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
        await start.click();
        await expect(page.getByRole('dialog', { name: 'Surprise' })).toBeVisible();
      });

      // Purpose (es-2; 97-G81): after a run the results stand one a line, the names in one column at the left and the
      // results in ink in one column at the right, inside the panel; then the table line with Change, then Reroll (plain)
      // and Resolve encounter (the accent); no Start encounter and no Done.
      test('after: the results one a line, the table line under them, Reroll and Resolve encounter, the accent', async ({ page }) => {
        await openScene(page, 'after');
        await openUrgent(page);
        await expect.poll(() => results(page)).toEqual(FULL);
        await expect(panel(page).getByRole('button', { name: 'Resolve encounter' })).toHaveClass(/button-primary/);
        await expect(panel(page).getByRole('button', { name: 'Reroll' })).not.toHaveClass(/button-primary/);
        await footStands(page, ['Reroll', 'Resolve encounter']);
        const listed = await box(page, '.encounter-panel__results');
        const picked = await box(page, '.encounter-panel__quiet');
        expect(picked.top).toBeGreaterThanOrEqual(listed.bottom);
        const lines = await resultBoxes(page);
        const right = await rightEdge(page);
        expect(new Set(lines.map((l) => l.name.left)).size).toBe(1);
        expect(new Set(lines.map((l) => l.result.left)).size).toBe(1);
        for (const l of lines) {
          expect(l.result.left).toBeGreaterThan(l.name.right);
          expect(l.result.right).toBeLessThanOrEqual(right + 0.5);
        }
        const ink = await panel(page)
          .locator('.encounter-panel__results dd')
          .first()
          .evaluate((el) => [getComputedStyle(el).color, getComputedStyle(document.body).color]);
        expect(ink[0]).toBe(ink[1]);
        // The whole panel. On a phone it is taller than the screen, so the screen is made taller for the picture alone
        // (the width, and so the layout, unchanged).
        if (size.width === 375) await page.setViewportSize({ width: size.width, height: 1600 });
        await panel(page).screenshot({ path: `test-results/layout-screens/encounter-card-after-${size.width}-${scheme}.png` });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });

      // Purpose (78-5 D): steps closed by their ✕ are left out of the list.
      test('skipped: the list holds only what was logged', async ({ page }) => {
        await openScene(page, 'skipped');
        await openUrgent(page);
        await expect.poll(() => results(page)).toEqual(['Surprise: Both surprised', 'Initiative: Tie']);
        await panel(page).scrollIntoViewIfNeeded();
        await page.screenshot({ path: `test-results/layout-screens/encounter-card-skipped-${size.width}-${scheme}.png` });
        expect(await layoutProblems(page)).toEqual([]);
      });

      // Purpose (78-5 C): a 45-letter name and a long reaction wrap under their own column, inside the panel; the names'
      // column stays lined up; 0 reads "0 feet".
      test('long: a 45-letter name wraps under its column', async ({ page }) => {
        await openScene(page, 'long');
        await openUrgent(page);
        await expect.poll(() => results(page)).toEqual([
          'Surprise: No one surprised',
          'Distance: 0 feet',
          'Initiative: Bartholomew Reedwater-Finch of the Lower Fens first',
          'Reaction: Friendly, offers help or company and a seat by the fire',
        ]);
        const lines = await resultBoxes(page);
        const right = await rightEdge(page);
        expect(new Set(lines.map((l) => l.result.left)).size).toBe(1);
        for (const l of lines) expect(l.result.right).toBeLessThanOrEqual(right + 0.5);
        if (size.width === 375) expect(lines[2]!.result.height).toBeGreaterThan(lines[0]!.result.height);
        if (size.width === 375) await page.setViewportSize({ width: size.width, height: 1600 });
        await panel(page).screenshot({ path: `test-results/layout-screens/encounter-card-long-${size.width}-${scheme}.png` });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });

      // Purpose (65-8 A, 65-14): the GM's log has the four lines; the reaction's alone carries the "Only you" mark, the
      // closed eye and its words on one line inside the log, never colour alone.
      test('the GM’s log: four lines, the reaction marked Only you', async ({ page }) => {
        await openScene(page, 'after');
        await openTab(page, 'Log');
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
        await openTab(page, 'Log');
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
