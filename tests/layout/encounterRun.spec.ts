// The encounter run's sheets (the encounter loop, EN3a and EN3b; redrawn for the new Scene, scene-build SB7, #1678: page 97,
// frames 97-G14 to 97-G18, approved by Francis 2026-12-21), in a real browser on the layout page's run
// (`?encounterRun=1|yards|surprised|noroll|b|wordy`, src/gallery/EncounterRunSpecimens.tsx; invented words and names). The
// run in the app's own screen: encounterSheet.spec.ts and meetAtPlace.spec.ts. What it checks, in plain words:
//   * Surprise and Initiative as drawn: the pack's heading in the book's red, the roll beside its die, the answers one
//     joined row of equal buttons; no step count, no Back;
//   * Distance as drawn: "If surprised" in its box, this way's roll over the stepper, Set distance the one accent; with no
//     roll, the pack's words;
//   * Reaction as drawn: the caller's modifier and the highest side by side (one under the other on a phone), one row a
//     result; "Reaction modifiers" opens over the sheet as a card of its own on every screen, and closes alone;
//   * the source line last on every sheet; one width, 820 px at most, off the phone, never wider than the screen;
//   * on a phone the sheet stands from the foot, 90 % high at most, the answers in view while the words scroll;
//   * every target is at least 44 px; nothing scrolls sideways, and axe finds no serious problem, at 1180, 1024, 820, 1440
//     and 375 px, light and dark.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

const sheet = (page: Page, name: string) => page.getByRole('dialog', { name, exact: true });

async function open(page: Page, state: '1' | 'yards' | 'surprised' | 'noroll' | 'b' | 'wordy') {
  await page.goto(`/layout.html?encounterRun=${state}`);
  await expect(sheet(page, 'Surprise')).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}
async function toDistance(page: Page, answer = 'Party') {
  await sheet(page, 'Surprise').getByRole('button', { name: answer }).click();
  await expect(sheet(page, 'Encounter distance')).toBeVisible();
}
async function toInitiative(page: Page) {
  await toDistance(page);
  await sheet(page, 'Encounter distance').getByRole('button', { name: 'Set distance' }).click();
  await expect(sheet(page, 'Initiative')).toBeVisible();
}
async function toReaction(page: Page) {
  await toInitiative(page);
  await sheet(page, 'Initiative').getByRole('button', { name: 'Party' }).click();
  await expect(sheet(page, 'Reaction')).toBeVisible();
}

/** A sheet measured: its box, its targets, its answers, its accents, and whether the source line stands last. */
async function measure(page: Page, name: string) {
  return sheet(page, name).evaluate((card) => {
    const box = (el: Element) => {
      const r = el.getBoundingClientRect();
      return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width, height: r.height };
    };
    const targets = [...card.querySelectorAll('button')].map((b) => ({ name: (b.getAttribute('aria-label') ?? b.textContent ?? '').trim(), ...box(b) }));
    const title = card.querySelector('.dialog__title')!;
    const probe = document.createElement('span');
    probe.style.color = 'var(--book-label)';
    title.parentElement!.append(probe);
    const label = getComputedStyle(probe).color;
    probe.remove();
    return {
      card: box(card),
      targets,
      answers: [...card.querySelectorAll('.button-row--answers > button')].map(box),
      boxes: [...card.querySelectorAll('.encounter-run__box')].map(box),
      accents: [...card.querySelectorAll('.button-primary')].map((b) => b.textContent),
      sourceLast: card.querySelector('.encounter-run')!.lastElementChild!.classList.contains('book-source'),
      red: getComputedStyle(title).color === label,
      scrolls: card.scrollHeight > card.clientHeight + 1,
    };
  });
}

for (const { width, height } of [
  { width: 1180, height: 820 },
  { width: 1024, height: 768 },
  { width: 820, height: 1180 },
  { width: 1440, height: 900 },
  { width: 375, height: 812 },
] as const) {
  const phone = width === 375;
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`The encounter run (${width} px, ${scheme})`, () => {
      test.use({ viewport: { width, height }, colorScheme: scheme, reducedMotion: 'reduce' });

      /** What every sheet of the run keeps, and its picture. */
      async function drawn(page: Page, name: string, picture: string) {
        const m = await measure(page, name);
        for (const t of m.targets) expect(t.height, t.name).toBeGreaterThanOrEqual(43.5);
        expect(m.sourceLast).toBe(true);
        expect(m.red).toBe(true);
        await expect(sheet(page, name).getByText(/stage|\d of \d/)).toHaveCount(0);
        await expect(sheet(page, name).getByRole('button', { name: /^Back/ })).toHaveCount(0);
        if (phone) {
          expect(Math.round(m.card.width)).toBe(width);
          expect(Math.round(m.card.bottom)).toBe(height);
          expect(m.card.height).toBeLessThanOrEqual(height * 0.9 + 1);
        } else {
          expect(m.card.width).toBeLessThanOrEqual(820.5);
          expect(m.card.width).toBeGreaterThan(780);
          expect(Math.abs(m.card.left + m.card.right - width)).toBeLessThan(2);
        }
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page, '[role="dialog"]')).toEqual([]);
        await page.screenshot({ path: `test-results/layout-screens/encounter-run-${picture}-${width}-${scheme}.png` });
        return m;
      }
      /** The answers one row of equal buttons, joined with no gap. */
      function joined(answers: { left: number; right: number; top: number; width: number }[], count: number) {
        expect(answers).toHaveLength(count);
        expect(new Set(answers.map((a) => Math.round(a.top))).size).toBe(1);
        expect(Math.max(...answers.map((a) => a.width)) - Math.min(...answers.map((a) => a.width))).toBeLessThan(2);
        for (let i = 1; i < answers.length; i++) expect(answers[i]!.left - answers[i - 1]!.right).toBeLessThan(1.5);
      }

      // Purpose (97-G14, 97-G16; #2358): the roll beside its die, Surprise's box over its words, joined answers, no accent.
      test('Surprise and Initiative', async ({ page }) => {
        await open(page, '1');
        await expect(sheet(page, 'Surprise').locator('.encounter-roll .die-glyph')).toBeVisible();
        const surprise = await drawn(page, 'Surprise', 'surprise');
        // The roll's box over the words, as wide as they are (#2358).
        const [roll, words] = await sheet(page, 'Surprise').evaluate((card) => {
          const run = card.querySelector('.encounter-run')!.getBoundingClientRect();
          const box = card.querySelector('.encounter-run__box')!.getBoundingClientRect();
          const under = card.querySelector('.encounter-run__box ~ *')!.getBoundingClientRect();
          return [{ wide: Math.round(run.width - box.width), bottom: box.bottom }, { top: under.top }] as const;
        });
        expect(roll.wide).toBeLessThanOrEqual(1);
        expect(words.top).toBeGreaterThanOrEqual(roll.bottom);
        expect(surprise.accents).toEqual([]);
        joined(surprise.answers, 4);
        await toInitiative(page);
        const initiative = await drawn(page, 'Initiative', 'initiative');
        joined(initiative.answers, 3);
        expect(initiative.boxes).toHaveLength(2);
        // Side by side, one under the other on a phone.
        expect(Math.abs(initiative.boxes[0]!.top - initiative.boxes[1]!.top) < 1).toBe(!phone);
      });

      // Purpose (97-G15; es-1): after the party is surprised the field opens at the surprised roll's average; the plus steps
      // by ten; Set distance the one accent.
      test('Distance', async ({ page }) => {
        await open(page, 'surprised');
        await toDistance(page);
        const card = sheet(page, 'Encounter distance');
        await expect(card.getByRole('textbox', { name: 'Distance in yards' })).toHaveValue('30');
        await expect(card.getByText('If surprised')).toBeVisible();
        const m = await drawn(page, 'Encounter distance', 'distance');
        expect(m.accents).toEqual(['Set distance']);
        await card.getByRole('button', { name: 'Raise Distance in yards' }).click();
        await expect(card.getByRole('textbox', { name: 'Distance in yards' })).toHaveValue('40');
        await card.getByRole('textbox', { name: 'Distance in yards' }).fill('999');
        expect(await layoutProblems(page)).toEqual([]);
      });

      // Purpose: with no roll the app reads, the pack's own words and the unit beside the empty field.
      test('Distance with no roll', async ({ page }) => {
        await open(page, 'noroll');
        await toDistance(page);
        await expect(sheet(page, 'Encounter distance').getByRole('textbox', { name: 'Distance in yards' })).toHaveValue('');
        await drawn(page, 'Encounter distance', 'distance-no-roll');
      });

      // Purpose (97-G17, 97-G18): the two modifiers and the rows; the caller's box opens "Reaction modifiers", a card of its
      // own in the middle on a phone too, never a second sheet from the foot; Escape closes it alone, focus back on the box.
      test('Reaction, and its modifiers', async ({ page }) => {
        await open(page, '1');
        await toReaction(page);
        const m = await drawn(page, 'Reaction', 'reaction');
        expect(m.accents).toEqual([]);
        expect(m.answers).toHaveLength(5);
        for (const a of m.answers) expect(a.width).toBeCloseTo(m.answers[0]!.width, 0);
        const caller = sheet(page, 'Reaction').getByRole('button', { name: /^Modifier \(Caller\)/ });
        await caller.click();
        const over = sheet(page, 'Reaction modifiers');
        await expect(over).toBeVisible();
        await expect(over).not.toHaveClass(/dialog--sheet/);
        const box = (await over.boundingBox())!;
        expect(Math.abs(box.x + box.width / 2 - width / 2)).toBeLessThan(2);
        expect(box.y + box.height).toBeLessThan(height - 8);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page, '[role="dialog"][aria-label="Reaction modifiers"]')).toEqual([]);
        await page.screenshot({ path: `test-results/layout-screens/encounter-run-modifiers-${width}-${scheme}.png` });
        await page.keyboard.press('Escape');
        await expect(over).toHaveCount(0);
        await expect(sheet(page, 'Reaction')).toBeVisible();
        await expect(caller).toBeFocused();
      });

      // Purpose (65-6 B): no caller, two sharing the highest, one of a long name, a three-row table.
      test('Reaction, no caller and three rows', async ({ page }) => {
        await open(page, 'b');
        await toReaction(page);
        await expect(sheet(page, 'Reaction').getByText('No caller')).toBeVisible();
        expect((await drawn(page, 'Reaction', 'reaction-b')).answers).toHaveLength(3);
      });

      if (phone) {
        // Purpose (65-12 D; 97-G18): with long words every row stays in view on the sheet, which holds the roll alone; the
        // modifiers' pop-up stays on the screen and scrolls to its last line.
        test('Reaction with long words: the rows stay in view, the pop-up scrolls', async ({ page }) => {
          await open(page, 'wordy');
          await toReaction(page);
          const m = await drawn(page, 'Reaction', 'reaction-wordy');
          for (const a of m.answers) expect(a.bottom).toBeLessThanOrEqual(height + 0.5);
          await sheet(page, 'Reaction').getByRole('button', { name: /^Modifier \(Caller\)/ }).click();
          const over = sheet(page, 'Reaction modifiers');
          const box = (await over.boundingBox())!;
          expect(box.y).toBeGreaterThanOrEqual(0);
          expect(box.y + box.height).toBeLessThanOrEqual(height);
          await over.getByText(/^From your setting/).scrollIntoViewIfNeeded();
          await expect(over.getByText(/^From your setting/)).toBeInViewport();
          await page.screenshot({ path: `test-results/layout-screens/encounter-run-modifiers-wordy-${width}-${scheme}.png` });
        });
      }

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
