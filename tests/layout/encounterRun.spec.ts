// The encounter run's sheets (the encounter loop, EN3a; docs/specs/encounter-loop.md, "EN3. The run of sheets", Seam 4;
// page 65, frames 65-3, 65-5 A and B, 65-10, 65-12 A and C, 65-13 A, approved 2026-12-05), in a real browser on the
// layout page's run (`?encounterRun=1|long`, src/gallery/EncounterRunSpecimens.tsx; invented words and names). What it
// checks, in plain words:
//   * Surprise and Initiative as drawn: the counter over the heading, the pack's words and source line, the question,
//     the answers on one row of equal buttons; with a 44-letter name, one under another (the vertical list);
//   * the sheet is the Wide pop-up's width, centred, on a tablet and the PC; a sheet from the foot the full width on a phone;
//   * every target (Back, the X, each answer) is at least 44 px and 8 px from the next; no answer has the accent;
//   * nothing scrolls sideways, and axe finds no serious problem, at 1180 × 820, 1440 and 375, light and dark.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

const sheet = (page: Page) => page.getByRole('dialog');

async function open(page: Page, state: '1' | 'long') {
  await page.goto(`/layout.html?encounterRun=${state}`);
  await expect(page.getByRole('dialog', { name: 'An encounter, 1 of 4: Surprise' })).toBeVisible();
}

/** From Surprise to Initiative: an answer on Surprise, then Next on Distance (a step of words until EN3b). */
async function toInitiative(page: Page) {
  await sheet(page).getByRole('group', { name: 'Who is surprised?' }).getByRole('button', { name: 'Party' }).click();
  await expect(page.getByRole('dialog', { name: 'An encounter, 2 of 4: Encounter distance' })).toBeVisible();
  await sheet(page).getByRole('button', { name: 'Next' }).click();
  await expect(page.getByRole('dialog', { name: 'An encounter, 3 of 4: Initiative' })).toBeVisible();
}

/** The open sheet measured: its box, the window, each target's box and name, and the answers' boxes. */
async function measure(page: Page) {
  return sheet(page).evaluate((card) => {
    const box = (el: Element) => {
      const r = el.getBoundingClientRect();
      return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width, height: r.height };
    };
    const targets = [...card.querySelectorAll('button')].map((b) => ({ name: (b.getAttribute('aria-label') ?? b.textContent ?? '').trim(), ...box(b) }));
    const answers = [...card.querySelectorAll('.button-row--answers > button')].map(box);
    return { card: box(card), window: { width: window.innerWidth, height: window.innerHeight }, targets, answers, accents: card.querySelectorAll('.button-primary').length };
  });
}

/** Pairs of targets closer than 8 px (neither inside the other). */
function tooClose(targets: { name: string; left: number; right: number; top: number; bottom: number }[]): string[] {
  const near: string[] = [];
  for (let i = 0; i < targets.length; i++) {
    for (let j = i + 1; j < targets.length; j++) {
      const [a, b] = [targets[i]!, targets[j]!];
      const dx = Math.max(b.left - a.right, a.left - b.right);
      const dy = Math.max(b.top - a.bottom, a.top - b.bottom);
      if (Math.max(dx, dy) < 7.5) near.push(`${a.name} and ${b.name} (${Math.round(Math.max(dx, dy))} px)`);
    }
  }
  return near;
}

for (const size of [
  { name: 'tablet', width: 1180, height: 820 },
  { name: 'pc', width: 1440, height: 900 },
  { name: 'phone', width: 375, height: 812 },
] as const) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`The encounter run (${size.name}, ${size.width} px, ${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme });

      // Purpose (65-3, 65-10, 65-12 A): Surprise: the counter, the words and source, four answers on one row of equal
      // buttons, no accent, every target 44 px and 8 px apart; the Wide pop-up centred (a sheet from the foot on a phone).
      test('Surprise', async ({ page }) => {
        await open(page, '1');
        await expect(sheet(page).getByText('From your setting: Fen Rules, p. 41')).toBeVisible();
        await expect(sheet(page).getByText('Who is surprised?')).toBeVisible();
        // The layout check waits for the sheet to come to rest (on a phone it slides up from the foot).
        expect(await layoutProblems(page)).toEqual([]);
        // On a phone the sheet slides up from the foot: measured once its animation has run.
        await sheet(page).evaluate((card) => Promise.all(card.getAnimations().map((a) => a.finished)));
        const m = await measure(page);
        expect(m.accents).toBe(0);
        expect(m.answers).toHaveLength(4);
        expect(new Set(m.answers.map((a) => Math.round(a.top))).size).toBe(1);
        expect(Math.max(...m.answers.map((a) => a.width)) - Math.min(...m.answers.map((a) => a.width))).toBeLessThan(1);
        for (const t of m.targets) expect(t.height, t.name).toBeGreaterThanOrEqual(43.5);
        expect(tooClose(m.targets)).toEqual([]);
        if (size.name === 'phone') {
          expect(Math.round(m.card.width)).toBe(size.width);
          expect(Math.round(m.card.bottom)).toBe(size.height);
        } else {
          expect(Math.round(m.card.width)).toBe(720);
          expect(Math.abs(m.card.left + m.card.width / 2 - size.width / 2)).toBeLessThan(1);
        }
        expect(await accessibilityProblems(page, '[role="dialog"]')).toEqual([]);
        await sheet(page).screenshot({ path: `test-results/layout-screens/encounter-run-surprise-${size.width}-${scheme}.png` });
      });

      // Purpose (65-5 A, 65-12 C): Initiative: "‹ Back" at the head's left, spoken "Back to Encounter distance", three
      // answers on one row; every target 44 px and 8 px apart.
      test('Initiative, with Back', async ({ page }) => {
        await open(page, '1');
        await toInitiative(page);
        const back = sheet(page).getByRole('button', { name: 'Back to Encounter distance' });
        await expect(back).toBeVisible();
        await expect(back).toHaveText(/Back/);
        const m = await measure(page);
        expect(m.accents).toBe(0);
        expect(m.answers).toHaveLength(3);
        expect(new Set(m.answers.map((a) => Math.round(a.top))).size).toBe(1);
        for (const t of m.targets) expect(t.height, t.name).toBeGreaterThanOrEqual(43.5);
        expect(tooClose(m.targets)).toEqual([]);
        const backBox = m.targets.find((t) => t.name === 'Back to Encounter distance')!;
        expect(backBox.width).toBeGreaterThanOrEqual(43.5);
        expect(backBox.left - m.card.left).toBeLessThan(40);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page, '[role="dialog"]')).toEqual([]);
        await sheet(page).screenshot({ path: `test-results/layout-screens/encounter-run-initiative-${size.width}-${scheme}.png` });
      });

      // Purpose (65-5 B, 65-13 A): a 44-letter name with no short name stands the answers one under another, the
      // row's whole width, the name wrapping inside its button; nothing scrolls sideways.
      test('a long name: the answers one under another', async ({ page }) => {
        await open(page, 'long');
        const m = await measure(page);
        expect(m.answers).toHaveLength(4);
        const tops = m.answers.map((a) => a.top);
        for (let i = 1; i < tops.length; i++) expect(tops[i]!).toBeGreaterThan(m.answers[i - 1]!.bottom);
        expect(new Set(m.answers.map((a) => Math.round(a.width))).size).toBe(1);
        expect(tooClose(m.targets)).toEqual([]);
        expect(await layoutProblems(page)).toEqual([]);
        await sheet(page).screenshot({ path: `test-results/layout-screens/encounter-run-long-${size.width}-${scheme}.png` });
        await toInitiative(page);
        const init = await measure(page);
        for (let i = 1; i < init.answers.length; i++) expect(init.answers[i]!.top).toBeGreaterThan(init.answers[i - 1]!.bottom);
        expect(await layoutProblems(page)).toEqual([]);
        await sheet(page).screenshot({ path: `test-results/layout-screens/encounter-run-long-initiative-${size.width}-${scheme}.png` });
      });

      // Purpose (enc-22 finding 5): a tap outside the sheet ends the whole run, in a real browser.
      test('a tap outside ends the run', async ({ page }) => {
        await open(page, '1');
        await page.mouse.click(4, 4);
        await expect(page.getByRole('dialog')).toHaveCount(0);
        await expect(page.getByText('The run ended.')).toBeVisible();
      });
    });
  }
}
