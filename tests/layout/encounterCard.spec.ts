// The GM's "An encounter" card with the encounter loop (EN4, #642; page 65, frames 65-1, 65-7 A and B, 65-8, 65-11 A
// and B, 65-13 B, 65-14, approved 2026-12-05), in a real browser on the layout page's invented harbour (`&encounter=`).
// The card waits behind the GM's "!" and is read in the Urgent pop-up (notices-for-the-gm, #1334: no accent inside).
// The phone's "!" comes with #1336, so the card's checks run on the tablet and the PC until then; the logs at all three.
// What it checks, in plain words:
//   * before a run (65-1, 65-11 A): Start encounter, the horn at the left of its word (#1130), takes the card's width on a row of its own
//     between the picked line and the three buttons, plain, as Done is; a tap opens the first sheet;
//   * after a run (encounter steps, ES3: es-2; page 78, 78-4, 78-P4, approved 2026-12-09): the results one a line, the
//     step's plain name in a column at the left and the result in ink at the right, the unit in full ("40 feet"); Again
//     on the buttons' row between Reveal and Done, 44 px, the row one line; Done plain; no Message; with
//     steps skipped (78-5 D), only Surprise and Initiative; with a 45-letter name (78-5 C), the result wraps under its
//     own column, inside the card;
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

/** Opens the Urgent pop-up from the GM's "!", where the card waits (notices-for-the-gm). */
async function openUrgent(page: Page) {
  await page.getByRole('button', { name: /^Urgent, \d+ waiting$/ }).click();
  await expect(page.getByRole('dialog', { name: 'Urgent' })).toBeVisible();
}

const card = (page: Page) => page.getByRole('dialog', { name: 'Urgent' }).locator('.waiting-encounter');
const FULL = ['Surprise: Lurkers surprised', 'Distance: 40 feet', 'Initiative: Party first', 'Reaction: Neutral'];

/** The card's results as "<step>: <result>", one a line. */
const results = (page: Page) =>
  card(page)
    .locator('.waiting-encounter__results dt')
    .evaluateAll((dts) => dts.map((dt) => `${dt.textContent}: ${dt.nextElementSibling?.textContent}`));

/** The boxes of the card's results: each name and each result. */
const resultBoxes = (page: Page) =>
  card(page)
    .locator('.waiting-encounter__results dt')
    .evaluateAll((dts) =>
      dts.map((dt) => {
        const box = (el: Element) => {
          const r = el.getBoundingClientRect();
          return { left: Math.round(r.left), right: Math.round(r.right), top: Math.round(r.top), height: Math.round(r.height) };
        };
        return { name: box(dt), result: box(dt.nextElementSibling!) };
      }),
    );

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

      // The card's checks need the "!", which a phone gets with #1336. (Widened so the phone's lines below stay
      // typed for when #1336 brings them back.)
      if ((size.width as number) !== 375) {
      // Purpose (65-1, 65-11 A; notices-for-the-gm): Start encounter is the stacked button's wide variant with the horn,
      // on a row of its own between the picked line and the three buttons, the card's width, plain inside the Urgent
      // pop-up, as Done is; a tap opens the first sheet.
      test('before: Start encounter and Done plain in the Urgent pop-up', async ({ page }) => {
        await openScene(page, 'before');
        await openUrgent(page);
        const start = card(page).getByRole('button', { name: 'Start encounter' });
        await expect(start).toBeVisible();
        await expect(start).not.toHaveClass(/button-primary/);
        await expect(start.locator('svg')).toBeVisible();
        await expect(card(page).getByRole('button', { name: 'Done' })).not.toHaveClass(/button-primary/);
        const s = await box(page, '.waiting-encounter .stacked-button--wide');
        const picked = await box(page, '.waiting-encounter .waiting-encounter__picked');
        const group = await box(page, '.waiting-encounter > .waiting-encounter__answers');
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

      // Purpose (es-2; 78-4, 78-P4): after a run the results stand where Start encounter stood, one a line, the names in
      // one column at the left and the results in ink in one column at the right, inside the card; Again sits on the
      // buttons' row between Reveal and Done, every button 44 px and on one line; Done is plain inside the Urgent pop-up
      // (notices-for-the-gm); no Message. On a phone (from #1336) the three stand one under another, Reveal first, each
      // the card's width (#1130: with each icon at the left of its word, "Revealed" no longer fits a third of a phone's
      // card).
      test('after: the results one a line, Again between Reveal and Done (one under another on a phone, each the card’s width), Done plain', async ({ page }) => {
        await openScene(page, 'after');
        await openUrgent(page);
        await expect.poll(() => results(page)).toEqual(FULL);
        await expect(card(page).getByRole('button', { name: 'Start encounter' })).toHaveCount(0);
        await expect(card(page).getByRole('button', { name: /Message/ })).toHaveCount(0);
        await expect(card(page).getByRole('button', { name: 'Done' })).not.toHaveClass(/button-primary/);
        const row = await card(page)
          .locator('.waiting-encounter__answers > button')
          .evaluateAll((els) => els.map((el) => ({ words: el.textContent, top: Math.round(el.getBoundingClientRect().top), height: Math.round(el.getBoundingClientRect().height) })));
        expect(row.map((b) => b.words)).toEqual(['Reveal', 'Again', 'Done']);
        if (size.width === 375) {
          for (const [i, b] of row.entries()) if (i > 0) expect(b.top).toBeGreaterThanOrEqual(row[i - 1]!.top + row[i - 1]!.height);
          // Each the card's width: the group's, which spans the card inside its padding.
          const group = await box(page, '.waiting-encounter > .waiting-encounter__answers');
          const widths = await card(page).locator('.waiting-encounter__answers > button').evaluateAll((els) => els.map((el) => Math.round(el.getBoundingClientRect().width)));
          for (const w of widths) expect(Math.abs(w - group.width)).toBeLessThanOrEqual(1);
        } else expect(new Set(row.map((b) => b.top)).size).toBe(1);
        for (const b of row) expect(b.height).toBeGreaterThanOrEqual(44);
        // Done is a plain button, its tick beside the word on one line, as tall as Again (78-4, 78-P4; sitting C fix 2).
        const done = await card(page).getByRole('button', { name: 'Done' }).evaluate((el) => {
          const tick = el.querySelector('svg')!.getBoundingClientRect();
          const word = el.querySelector('span')!.getBoundingClientRect();
          return { stacked: el.classList.contains('stacked-button'), tickRight: tick.right, wordLeft: word.left, tickMid: tick.top + tick.height / 2, wordMid: word.top + word.height / 2 };
        });
        expect(done.stacked).toBe(false);
        expect(done.tickRight).toBeLessThanOrEqual(done.wordLeft + 0.5);
        expect(Math.abs(done.tickMid - done.wordMid)).toBeLessThan(4);
        expect(new Set(row.map((b) => b.height)).size).toBe(1);
        const lines = await resultBoxes(page);
        const whole = await box(page, '.waiting-encounter');
        expect(new Set(lines.map((l) => l.name.left)).size).toBe(1);
        expect(new Set(lines.map((l) => l.result.left)).size).toBe(1);
        for (const l of lines) {
          expect(l.result.left).toBeGreaterThan(l.name.right);
          expect(l.result.right).toBeLessThanOrEqual(whole.right + 0.5);
        }
        const ink = await card(page)
          .locator('.waiting-encounter__results dd')
          .first()
          .evaluate((el) => [getComputedStyle(el).color, getComputedStyle(document.body).color]);
        expect(ink[0]).toBe(ink[1]);
        // The whole card, its buttons' row too: 78-4 and 78-P4 draw the card. On a phone the card is taller than the
        // screen, so the screen is made taller for the picture alone (the width, and so the layout, unchanged).
        if (size.width === 375) await page.setViewportSize({ width: size.width, height: 1600 });
        await card(page).screenshot({ path: `test-results/layout-screens/encounter-card-after-${size.width}-${scheme}.png` });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });

      // Purpose (78-5 D): steps closed by their ✕ are left out of the list.
      test('skipped: the list holds only what was logged', async ({ page }) => {
        await openScene(page, 'skipped');
        await openUrgent(page);
        await expect.poll(() => results(page)).toEqual(['Surprise: Both surprised', 'Initiative: Tie']);
        await card(page).scrollIntoViewIfNeeded();
        await page.screenshot({ path: `test-results/layout-screens/encounter-card-skipped-${size.width}-${scheme}.png` });
        expect(await layoutProblems(page)).toEqual([]);
      });

      // Purpose (78-5 C): a 45-letter name and a long reaction wrap under their own column, inside the card; the names'
      // column stays lined up; 0 reads "0 feet".
      test('long: a 45-letter name wraps under its column', async ({ page }) => {
        await openScene(page, 'long');
        await openUrgent(page);
        await expect.poll(() => results(page)).toEqual([
          'Surprise: No surprise',
          'Distance: 0 feet',
          'Initiative: Bartholomew Reedwater-Finch of the Lower Fens first',
          'Reaction: Friendly, offers help or company and a seat by the fire',
        ]);
        const lines = await resultBoxes(page);
        const whole = await box(page, '.waiting-encounter');
        expect(new Set(lines.map((l) => l.result.left)).size).toBe(1);
        for (const l of lines) expect(l.result.right).toBeLessThanOrEqual(whole.right + 0.5);
        if (size.width === 375) expect(lines[2]!.result.height).toBeGreaterThan(lines[0]!.result.height);
        // The whole card, its buttons' row too: 78-4 and 78-P4 draw the card. On a phone the card is taller than the
        // screen, so the screen is made taller for the picture alone (the width, and so the layout, unchanged).
        if (size.width === 375) await page.setViewportSize({ width: size.width, height: 1600 });
        await card(page).screenshot({ path: `test-results/layout-screens/encounter-card-long-${size.width}-${scheme}.png` });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });
      }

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
