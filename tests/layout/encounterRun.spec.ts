// The encounter run's sheets (the encounter loop, EN3a; docs/specs/encounter-loop.md, "EN3. The run of sheets", Seam 4;
// page 65, frames 65-3 to 65-6, 65-10, 65-12 A to D, 65-13 A, approved 2026-12-05; EN3a and EN3b), in a real browser
// on the layout page's run (`?encounterRun=1|long|yards|surprised|b|wordy`, src/gallery/EncounterRunSpecimens.tsx; invented
// words and names). What it checks, in plain words:
//   * Distance as drawn: the average in the field with its quiet line, the minus and the plus either side, the unit,
//     Next the sheet's one accent; in yards (65-4 B); after "Party surprised", the surprised roll's average and its
//     own quiet line (encounter steps, ET4; es-1; 78-2, 78-P2, approved 2026-12-09);
//   * Actions as drawn: the Modifier lines, the reaction rows 52 px each, no accent (65-6 A and B);
//   * on a phone the answers are pinned at the sheet's foot while the words scroll; on a 667 px phone the Modifier lines
//     scroll with the words and only the rows stay pinned (65-12);
//   * Surprise and Initiative as drawn: the counter over the heading, the pack's words and source line, the question,
//     the answers on one row of equal buttons; with a 45-letter name, one under another (the vertical list);
//   * the head and the foot (encounter steps, ET3; page 78, 78-1, 78-3, 78-5 A, 78-P1, 78-P3, approved 2026-12-09): the
//     counter "Encounter, stage 1 of 4" alone at the head's left, "Encounter" a 44 px tall link; ‹ Back at the foot's
//     left from the second sheet; the rules over the sheet in the Spread pages (on a phone the sheet from the foot, the
//     chevrons beside the count, 78-P3), and Escape back to the same sheet with focus on the link; with no rules, "Encounter" plain words;
//   * every sheet (Surprise, Distance, Initiative, Actions) is one width, 560 px, centred, on a tablet and the PC (ff-3;
//     page 94, 94-2, approved 2026-12-18); a sheet from the foot the full width on a phone;
//   * every target (Back, the X, each answer) is at least 44 px and 8 px from the next; no answer has the accent;
//   * nothing scrolls sideways, and axe finds no serious problem, at 1180 × 820, 1440 and 375, light and dark.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

const sheet = (page: Page) => page.getByRole('dialog');

async function open(page: Page, state: '1' | 'long' | 'yards' | 'surprised' | 'b' | 'wordy') {
  await page.goto(`/layout.html?encounterRun=${state}`);
  await expect(page.getByRole('dialog', { name: 'Encounter, stage 1 of 4: Surprise' })).toBeVisible();
}

/** From Surprise to Distance: an answer on Surprise. */
async function toDistance(page: Page) {
  await sheet(page).getByRole('group', { name: 'Who is surprised?' }).getByRole('button', { name: 'Party' }).click();
  await expect(page.getByRole('dialog', { name: 'Encounter, stage 2 of 4: Encounter distance' })).toBeVisible();
}

/** From Surprise to Initiative: an answer on Surprise, then Next on Distance (the average logged). */
async function toInitiative(page: Page) {
  await toDistance(page);
  await sheet(page).getByRole('button', { name: 'Next' }).click();
  await expect(page.getByRole('dialog', { name: 'Encounter, stage 3 of 4: Initiative' })).toBeVisible();
}

/** From Surprise to Actions. */
async function toActions(page: Page) {
  await toInitiative(page);
  await sheet(page).getByRole('group', { name: 'Who won?' }).getByRole('button', { name: 'Party' }).click();
  await expect(page.getByRole('dialog', { name: 'Encounter, stage 4 of 4: Actions' })).toBeVisible();
}

/** The sheet at rest: its slide up from the foot on a phone has run. */
const settled = (page: Page) => sheet(page).evaluate((card) => Promise.all(card.getAnimations().map((a) => a.finished)));

/** The open sheet's scroll, its foot, the reaction rows and the Modifier lines, measured. */
async function feet(page: Page) {
  return sheet(page).evaluate((card) => {
    const box = (el: Element | null) => {
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { top: r.top, bottom: r.bottom, height: r.height };
    };
    return {
      card: box(card)!,
      scrolls: card.scrollHeight > card.clientHeight + 1,
      foot: box(card.querySelector('.encounter-run__foot')),
      rows: [...card.querySelectorAll('.button-row--reaction > button')].map((b) => box(b)!),
      modifiers: box(card.querySelector('.encounter-run__modifiers')),
      words: box(card.querySelector('.encounter-run > :first-child')),
    };
  });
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
      // buttons, no accent, every target 44 px and 8 px apart; the run's 560 px sheet centred (ff-3, 94-2: the four
      // answers still on one row), a sheet from the foot on a phone.
      test('Surprise', async ({ page }) => {
        await open(page, '1');
        // The counter (78-1): alone at the head's left, over the heading; "Encounter" a link 44 px tall at least.
        await expect(sheet(page).locator('.dialog__over')).toHaveText('Encounter, stage 1 of 4');
        const link = sheet(page).getByRole('link', { name: 'Encounter: read the encounter rules' });
        const linkBox = (await link.boundingBox())!;
        expect(linkBox.height).toBeGreaterThanOrEqual(43.5);
        expect(linkBox.width).toBeGreaterThanOrEqual(43.5);
        const titleBox = (await sheet(page).locator('.dialog__title').boundingBox())!;
        expect(linkBox.y + linkBox.height).toBeLessThanOrEqual(titleBox.y + 0.5);
        // The heading is the book's red name (cef-2; 78-1, sitting C fix 1): Bitter 700 in `--book-label`, at the
        // pop-up's 24 px heading size, inside the head.
        const look = await sheet(page)
          .locator('.dialog__title')
          .evaluate((h) => {
            const probe = document.createElement('span');
            probe.style.color = 'var(--book-label)';
            probe.style.fontSize = 'var(--text-24)';
            h.parentElement!.append(probe);
            const want = { color: getComputedStyle(probe).color, size: getComputedStyle(probe).fontSize };
            probe.remove();
            const s = getComputedStyle(h);
            return { color: s.color, weight: s.fontWeight, size: s.fontSize, family: s.fontFamily, want };
          });
        expect(look.color).toBe(look.want.color);
        expect(look.size).toBe(look.want.size);
        expect(look.weight).toBe('700');
        expect(look.family).toMatch(/Bitter/);
        const headBox = (await sheet(page).locator('.dialog__head').boundingBox())!;
        expect(titleBox.y + titleBox.height).toBeLessThanOrEqual(headBox.y + headBox.height + 0.5);
        await expect(sheet(page).getByText('From your setting’s rules: Fen Rules, p. 41.')).toBeVisible();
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
          expect(Math.round(m.card.width)).toBe(560);
          expect(Math.abs(m.card.left + m.card.width / 2 - size.width / 2)).toBeLessThan(1);
        }
        expect(await accessibilityProblems(page, '[role="dialog"]')).toEqual([]);
        await sheet(page).screenshot({ path: `test-results/layout-screens/encounter-run-surprise-${size.width}-${scheme}.png` });
      });

      // Purpose (65-5 A, 65-12 C; es-4): Initiative: "‹ Back" at the foot's left, under the answers, spoken "Back to
      // Encounter distance", three answers on one row; every target 44 px and 8 px apart.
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
        expect(backBox.top).toBeGreaterThan(Math.max(...m.answers.map((a) => a.bottom)));
        await expect(sheet(page).locator('.dialog__head').getByRole('button', { name: /^Back/ })).toHaveCount(0);
        // ff-3 (94-2): the same width as every run sheet.
        if (size.name !== 'phone') expect(Math.round(m.card.width)).toBe(560);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page, '[role="dialog"]')).toEqual([]);
        await sheet(page).screenshot({ path: `test-results/layout-screens/encounter-run-initiative-${size.width}-${scheme}.png` });
      });

      // Purpose (65-5 B, 65-13 A): a 45-letter name with no short name stands the answers one under another, the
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
        // No encounter rules in the setting (78-5 A): "Encounter" is plain words.
        await expect(sheet(page).locator('.dialog__over')).toHaveText('Encounter, stage 1 of 4');
        await expect(sheet(page).getByRole('link')).toHaveCount(0);
        await sheet(page).screenshot({ path: `test-results/layout-screens/encounter-run-long-${size.width}-${scheme}.png` });
        await toInitiative(page);
        const init = await measure(page);
        for (let i = 1; i < init.answers.length; i++) expect(init.answers[i]!.top).toBeGreaterThan(init.answers[i - 1]!.bottom);
        expect(await layoutProblems(page)).toEqual([]);
        await sheet(page).screenshot({ path: `test-results/layout-screens/encounter-run-long-initiative-${size.width}-${scheme}.png` });
      });

      // Purpose (65-4 A, 65-12 B): Distance opens at the average with its quiet line; the minus and the plus either side
      // of the field, the unit after it, Next the sheet's one accent; every target 44 px and 8 px apart; two taps on the
      // plus give 65 and the quiet line goes.
      test('Distance', async ({ page }) => {
        await open(page, '1');
        await toDistance(page);
        await settled(page);
        await expect(sheet(page).getByRole('textbox', { name: 'Distance in feet' })).toHaveValue('45');
        await expect(sheet(page).getByText('The average of the roll. Set it to what was rolled.')).toBeVisible();
        const m = await measure(page);
        expect(m.accents).toBe(1);
        // es-4 (78-2): Back at the foot's left, Next at its right, on one line.
        const back = m.targets.find((t) => t.name === 'Back to Surprise')!;
        const next = m.targets.find((t) => t.name === 'Next')!;
        expect(Math.abs(back.top - next.top)).toBeLessThan(1);
        expect(back.left - m.card.left).toBeLessThan(40);
        expect(m.card.right - next.right).toBeLessThan(40);
        // ff-3 (94-2): 560 px, no empty space beside the words (F-057).
        if (size.name !== 'phone') expect(Math.round(m.card.width)).toBe(560);
        for (const t of m.targets) expect(t.height, t.name).toBeGreaterThanOrEqual(43.5);
        expect(tooClose(m.targets)).toEqual([]);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page, '[role="dialog"]')).toEqual([]);
        await sheet(page).screenshot({ path: `test-results/layout-screens/encounter-run-distance-${size.width}-${scheme}.png` });
        if (size.name === 'phone') {
          const f = await feet(page);
          expect(Math.round(f.foot!.bottom)).toBe(Math.round(f.card.bottom));
        }
        await sheet(page).getByRole('button', { name: 'Raise Distance in feet' }).click();
        await sheet(page).getByRole('button', { name: 'Raise Distance in feet' }).click();
        await expect(sheet(page).getByRole('textbox', { name: 'Distance in feet' })).toHaveValue('65');
        await expect(sheet(page).getByText('The average of the roll. Set it to what was rolled.')).toHaveCount(0);
      });

      // Purpose (65-4 B): outdoors, in yards, opened at 65; six taps on the plus give 125; nothing overflows.
      test('Distance in yards', async ({ page }) => {
        await open(page, 'yards');
        await toDistance(page);
        await settled(page);
        await expect(sheet(page).getByRole('textbox', { name: 'Distance in yards' })).toHaveValue('65');
        for (let i = 0; i < 6; i++) await sheet(page).getByRole('button', { name: 'Raise Distance in yards' }).click();
        await expect(sheet(page).getByRole('textbox', { name: 'Distance in yards' })).toHaveValue('125');
        expect(await layoutProblems(page)).toEqual([]);
        await sheet(page).screenshot({ path: `test-results/layout-screens/encounter-run-distance-yards-${size.width}-${scheme}.png` });
      });

      // Purpose (es-1; 78-2, 78-P2): after "Party surprised", Distance opens at the surprised roll's average, 30 yards,
      // with its own quiet line; Back and Next share the foot; every target 44 px and 8 px apart; nothing overflows.
      test('Distance after a surprise', async ({ page }) => {
        await open(page, 'surprised');
        await toDistance(page);
        await settled(page);
        await expect(sheet(page).getByRole('textbox', { name: 'Distance in yards' })).toHaveValue('30');
        await expect(sheet(page).getByText('The average of the roll when someone is surprised. Set it to what was rolled.')).toBeVisible();
        const m = await measure(page);
        expect(m.accents).toBe(1);
        for (const t of m.targets) expect(t.height, t.name).toBeGreaterThanOrEqual(43.5);
        expect(tooClose(m.targets)).toEqual([]);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page, '[role="dialog"]')).toEqual([]);
        await sheet(page).screenshot({ path: `test-results/layout-screens/encounter-run-distance-surprised-${size.width}-${scheme}.png` });
        await sheet(page).getByRole('button', { name: 'Raise Distance in yards' }).click();
        await expect(sheet(page).getByRole('textbox', { name: 'Distance in yards' })).toHaveValue('40');
      });

      // Purpose (65-6 A, 65-12 D): Actions: the two Modifier lines, five reaction rows each 52 px or more, one under
      // another the list's width, no accent; every target 44 px and 8 px apart; on a tall phone the lines and the rows
      // are pinned at the sheet's foot.
      test('Actions', async ({ page }) => {
        await open(page, '1');
        await toActions(page);
        await settled(page);
        await expect(sheet(page).getByText('+1, Wren (the caller)')).toBeVisible();
        await expect(sheet(page).getByText('+2, Ash (the party’s highest)')).toBeVisible();
        const m = await measure(page);
        expect(m.accents).toBe(0);
        for (const t of m.targets) expect(t.height, t.name).toBeGreaterThanOrEqual(43.5);
        expect(tooClose(m.targets)).toEqual([]);
        const f = await feet(page);
        expect(f.rows).toHaveLength(5);
        for (const r of f.rows) expect(r.height).toBeGreaterThanOrEqual(51.5);
        if (size.name === 'phone') expect(Math.round(f.foot!.bottom)).toBe(Math.round(f.card.bottom));
        // ff-3 (94-2): the same width as every run sheet.
        else expect(Math.round(m.card.width)).toBe(560);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page, '[role="dialog"]')).toEqual([]);
        await sheet(page).screenshot({ path: `test-results/layout-screens/encounter-run-actions-${size.width}-${scheme}.png` });
      });

      // Purpose (65-6 B): no caller, two sharing the highest, a three-row table.
      test('Actions, no caller and three rows', async ({ page }) => {
        await open(page, 'b');
        await toActions(page);
        await settled(page);
        await expect(sheet(page).getByText('—, No caller')).toBeVisible();
        await expect(sheet(page).getByText('+2, Ash, Moss (the party’s highest)')).toBeVisible();
        expect((await feet(page)).rows).toHaveLength(3);
        expect(await layoutProblems(page)).toEqual([]);
        await sheet(page).screenshot({ path: `test-results/layout-screens/encounter-run-actions-b-${size.width}-${scheme}.png` });
      });

      if (size.name === 'phone') {
        // Purpose (65-12 D): with long words the sheet scrolls, the Modifier lines and the rows stay pinned at its foot
        // and the words go under them; scrolled to the end, the words' start has gone up under the head.
        test('Actions with long words: the foot stays pinned', async ({ page }) => {
          await open(page, 'wordy');
          await toActions(page);
          await settled(page);
          const f = await feet(page);
          expect(f.scrolls).toBe(true);
          expect(Math.round(f.foot!.bottom)).toBe(Math.round(f.card.bottom));
          expect(f.modifiers!.top).toBeGreaterThanOrEqual(f.foot!.top);
          for (const r of f.rows) expect(r.bottom).toBeLessThanOrEqual(f.card.bottom + 0.5);
          expect(await layoutProblems(page)).toEqual([]);
          await sheet(page).screenshot({ path: `test-results/layout-screens/encounter-run-actions-wordy-${size.width}-${scheme}.png` });
        });

        // Purpose (65-12, Claude's fix): on a 667 px phone the Modifier lines scroll with the words; only the rows stay
        // pinned at the foot, each in view, and the lines come into view when scrolled.
        test('Actions on a short phone: the Modifier lines scroll', async ({ page }) => {
          await page.setViewportSize({ width: 375, height: 667 });
          await open(page, 'wordy');
          await toActions(page);
          await settled(page);
          const f = await feet(page);
          expect(f.scrolls).toBe(true);
          for (const r of f.rows) expect(r.bottom).toBeLessThanOrEqual(f.card.bottom + 0.5);
          expect(f.modifiers!.top).toBeGreaterThan(f.rows[0]!.top);
          await sheet(page).evaluate((card) => card.scrollTo({ top: card.scrollHeight }));
          await expect(sheet(page).getByText('+1, Wren (the caller)')).toBeInViewport();
          expect(await layoutProblems(page)).toEqual([]);
          await sheet(page).screenshot({ path: `test-results/layout-screens/encounter-run-actions-667-${scheme}.png` });
        });
      }

      // Purpose (es-3; 78-3, 78-P3): "Encounter" opens the rules over the sheet, in pages, titled "Encounters", with the
      // source line and Got it; on a phone it is the sheet from the foot, the full width, the chevrons beside the page
      // count (78-P3, the driver's ruling on #856's ⚑ 1), and the centred card from 700 px; every target 44 px; Escape
      // brings back the same sheet, focus on the link, the run still open.
      test('the encounter rules over the sheet', async ({ page }) => {
        await open(page, '1');
        await settled(page);
        const link = sheet(page).getByRole('link', { name: 'Encounter: read the encounter rules' });
        await link.click();
        const rules = page.getByRole('dialog', { name: 'Encounters' });
        await expect(rules).toBeVisible();
        await rules.evaluate((card) => Promise.all(card.getAnimations().map((a) => a.finished)));
        await expect(rules.getByText('From your setting’s rules: Fen Almanac, pp. 40 to 41.')).toBeVisible();
        await expect(rules.getByRole('button', { name: 'Got it' })).toBeVisible();
        const form = await rules.evaluate((card) => {
          const r = card.getBoundingClientRect();
          const foot = card.querySelector('.spread-pages__foot');
          const turn = foot?.querySelector('.spread-pages__turn');
          const count = turn?.querySelector('.spread-pages__count')?.getBoundingClientRect();
          const next = turn?.querySelector('.spread-pages__next')?.getBoundingClientRect();
          return {
            sheet: card.classList.contains('dialog--sheet'),
            left: r.left,
            right: r.right,
            bottom: r.bottom,
            count: count ? { right: count.right, top: count.top, bottom: count.bottom } : null,
            next: next ? { left: next.left, top: next.top, bottom: next.bottom } : null,
          };
        });
        expect(form.sheet).toBe(true);
        if (size.width < 700) {
          expect(Math.round(form.bottom)).toBe(size.height);
          expect(Math.round(form.left)).toBe(0);
          expect(Math.round(form.right)).toBe(size.width);
          // The chevrons beside the count, in the foot (78-P3): page 1 of 2, so the next one beside "1 of 2".
          expect(form.count).not.toBeNull();
          expect(form.next).not.toBeNull();
          expect(form.next!.left).toBeGreaterThanOrEqual(form.count!.right);
          expect(form.next!.left - form.count!.right).toBeLessThanOrEqual(16.5);
          expect(form.next!.top).toBeLessThan(form.count!.bottom);
          expect(form.next!.bottom).toBeGreaterThan(form.count!.top);
          await expect(rules.getByText('1 of 2')).toBeVisible();
        } else {
          // From 700 px the sheet is the centred card (Dialog's SHEET_PHONE).
          expect(Math.abs(form.left - (size.width - form.right))).toBeLessThanOrEqual(1);
          expect(form.bottom).toBeLessThan(size.height);
        }
        const targets = await rules.evaluate((card) => [...card.querySelectorAll('button')].map((b) => ({ name: b.getAttribute('aria-label') ?? b.textContent ?? '', height: b.getBoundingClientRect().height })));
        for (const t of targets) expect(t.height, t.name).toBeGreaterThanOrEqual(43.5);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page, '[role="dialog"][aria-label="Encounters"]')).toEqual([]);
        await page.screenshot({ path: `test-results/layout-screens/encounter-run-rules-${size.width}-${scheme}.png` });
        await page.keyboard.press('Escape');
        await expect(rules).toHaveCount(0);
        await expect(page.getByRole('dialog', { name: 'Encounter, stage 1 of 4: Surprise' })).toBeVisible();
        await expect(link).toBeFocused();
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
