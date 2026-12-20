// Start encounter on the GM's place card (EN5, #643; page 65, frames 65-2 and 65-7 C, approved 2026-12-05; its own row,
// fx3-4, #863; page 77, frame 77-A1, approved 2026-12-09), in a real browser on the layout page's invented wreck:
// `&carries=1` puts Mother Sedge there (one person to meet); `&details=1` the Ferryman ×3, the Mud crab ×4, an Eel and
// Old Harl (four). What it checks, in plain words:
//   * its row (77-A1): Start encounter on a full row of its own above the foot, the horn beside its word on one line,
//     plain; the foot keeps Piece, Picture and Hide all (no "+" and no count since #1133 B, I1 and G3); on a phone
//     Piece and Picture share a line, Hide all on it or the next (the phone audit's P1);
//   * one person: the tap opens the run's first sheet; the run left, the new "An encounter" card is the place page's
//     tile and waits behind the "!" (notices-for-the-gm, #1334; F-059, 92-12), reads "At 2. The Wreck." with her
//     Detail row, and has no Change and no reveal (65-7 C);
//   * after a run (encounter steps, ES3: es-2; page 78, 78-4, approved 2026-12-09): the card made at a place holds the
//     results one a line, then Again (plain) and Done (the accent, F-059's tiers) on one row, no Reveal and no Message;
//   * the cards are read at every width: on a phone the "!" stands in its top row (#1336, 92-P5);
//   * four: "Who do they meet?" first, each by its name and count, then "All of them" (65-2);
//   * nothing scrolls sideways, every tap is 44 px and 8 px apart, and axe finds no serious problem, at 1180 × 820, the
//     PC (1440) and 375, light and dark.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

async function openWreck(page: Page, people: 'carries' | 'details') {
  await page.goto(`/layout.html?as=gm&placePage=wreck&${people}=1&session=running`);
  await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
  await expect(page.locator('.place-page__name')).toBeVisible();
  await expect(page.getByText('Opening…')).toHaveCount(0);
}

const foot = (page: Page) => page.locator('.place-page__foot');
const start = (page: Page) => page.locator('.place-page__meet').getByRole('button', { name: 'Start encounter' });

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
    test.describe(`Start encounter at a place (${size.name}, ${size.width} px, ${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme, reducedMotion: 'reduce' });

      // Purpose (fx3-4; 77-A1): Start encounter takes a full row of its own above the foot, the horn beside its word
      // on one line, plain; the foot keeps its parts (no count since #1133 B, G3); on a phone Piece and Picture
      // share a line, Hide all on it or the next (P1; without the "+" since #1133 B, I1, it may fit).
      test('its own row above the foot, the foot keeps its parts', async ({ page }) => {
        await openWreck(page, 'carries');
        await expect(start(page)).toBeVisible();
        await expect(start(page)).not.toHaveClass(/button-primary/);
        await expect(foot(page).getByRole('button', { name: 'Start encounter' })).toHaveCount(0);
        await expect(foot(page).getByRole('button', { name: '+ Piece' })).toBeVisible();
        await expect(foot(page).getByRole('button', { name: '+ Picture' })).toBeVisible();
        await expect(foot(page).getByRole('button', { name: 'Hide all' })).toBeVisible();
        // No count at the foot (#1133 B, G3).
        await expect(foot(page).getByText(/ of \d+ shown/)).toHaveCount(0);
        await start(page).scrollIntoViewIfNeeded();
        await page.screenshot({ path: `test-results/layout-screens/77-A1-start-row-${size.width}-${scheme}.png` });
        const s = await box(page, '.place-page__meet .button-secondary');
        const f = await box(page, '.place-page__foot');
        expect(s.height).toBeGreaterThanOrEqual(44);
        expect(s.bottom).toBeLessThanOrEqual(f.top);
        // The whole row: as wide as the foot under it.
        expect(Math.abs(s.width - f.width)).toBeLessThanOrEqual(1);
        // The horn beside its word, on one line (not over it, as a stacked button has it).
        const parts = await start(page).evaluate((el) => {
          const icon = el.querySelector('svg')!.getBoundingClientRect();
          const range = document.createRange();
          range.selectNodeContents(el);
          const text = [...range.getClientRects()].filter((r) => r.width > 0).at(-1)!;
          return { iconRight: Math.round(icon.right), iconTop: Math.round(icon.top), iconBottom: Math.round(icon.bottom), textLeft: Math.round(text.left), textTop: Math.round(text.top), textBottom: Math.round(text.bottom) };
        });
        expect(parts.iconRight).toBeLessThanOrEqual(parts.textLeft);
        expect(parts.iconTop).toBeLessThan(parts.textBottom);
        expect(parts.iconBottom).toBeGreaterThan(parts.textTop);
        if (size.width === 375) {
          const piece = await box(page, '.place-page__foot .place-page__adds > .stacked-button');
          const picture = await foot(page).getByRole('button', { name: '+ Picture' }).evaluate((el) => Math.round(el.getBoundingClientRect().top));
          const hide = await foot(page).getByRole('button', { name: 'Hide all' }).evaluate((el) => Math.round(el.getBoundingClientRect().top));
          expect(picture).toBe(piece.top);
          // Piece and Picture lost their "+" (#1133 B, I1): Hide all may now fit on their row; it never stands above it.
          expect(hide).toBeGreaterThanOrEqual(piece.top);
        }
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });

      // Purpose (65-2, 65-7 C; 92-3b as F-059 changed it, 92-12): one person: the tap opens the first sheet; the run
      // left, the new card is the place page's encounter tile under the title, and the "!" is on; its pop-up holds the
      // card while open, "At 2. The Wreck." with her Detail row and no Change and no eye (nothing to reveal); on a phone
      // the "!" is in its top row (#1336).
      test('one person: the card and the first sheet', async ({ page }) => {
        await openWreck(page, 'carries');
        await start(page).click();
        const sheet = page.getByRole('dialog', { name: /Encounter, stage 1 of / });
        await expect(sheet).toBeVisible();
        await page.screenshot({ path: `test-results/layout-screens/place-encounter-sheet-${size.width}-${scheme}.png` });
        await page.keyboard.press('Escape');
        await expect(sheet).toHaveCount(0);
        await expect(page.locator('.encounter-tile .waiting-encounter')).toHaveCount(1);
        const urgent = page.getByRole('button', { name: 'Urgent, 1 waiting' });
        await expect(urgent).toHaveClass(/urgent-button--on/);
        // 92-3b: the run's end, the "!" on; the card now in its tile (F-059).
        await page.screenshot({ path: `test-results/layout-screens/92-3b-run-ended-${size.width}-${scheme}.png` });
        await urgent.click();
        const card = page.getByRole('dialog', { name: 'Urgent' }).locator('.waiting-encounter');
        await expect(card).toHaveCount(1);
        await expect(card.getByText('At 2. The Wreck.')).toBeVisible();
        await expect(card.getByText(/Mother Sedge/)).toBeVisible();
        await expect(card.getByRole('button', { name: /Change/ })).toHaveCount(0);
        await expect(card.getByRole('button', { name: 'Reveal' })).toHaveCount(0);
        await expect(card.getByRole('switch')).toHaveCount(0);
        await expect(card.getByRole('button', { name: 'Start encounter' })).toBeVisible();
        await expect(page.locator('.encounter-tiles')).toHaveCount(0);
        await card.scrollIntoViewIfNeeded();
        await page.screenshot({ path: `test-results/layout-screens/place-encounter-card-${size.width}-${scheme}.png` });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });

      // Purpose (es-2; 78-4, 78-P4): after a run on the card made at a place, its results stand one a line where Start
      // encounter stood, the names in one column at the left and the results at the right, inside the card; the
      // buttons' row is Again (plain) then Done (the accent), on one line, 44 px each (F-059's tiers, 92-12); no
      // Reveal and no Message. The run is answered through its sheets as the GM would (a distance typed, as this setting
      // gives no average). The card waits behind the "!", on a phone in its top row (#1336).
      test('one person: after a run, the results, Again and Done', async ({ page }) => {
        await openWreck(page, 'carries');
        await start(page).click();
        const run = page.getByRole('dialog', { name: /Encounter, stage 1 of / });
        await run.getByRole('group', { name: 'Who is surprised?' }).getByRole('button', { name: 'Party' }).click();
        const distance = page.getByRole('dialog', { name: /Encounter, stage 2 of .*Distance/ });
        await distance.getByRole('textbox').fill('30');
        await distance.getByRole('button', { name: 'Next' }).click();
        await page.getByRole('dialog', { name: /Initiative/ }).getByRole('group', { name: 'Who won?' }).getByRole('button', { name: 'Party' }).click();
        await expect(page.getByRole('dialog')).toHaveCount(0);
        // 92-3b after a whole run (review of c6ad5cef, nit 3): the run's end, the "!" on, the card in its tile.
        await page.screenshot({ path: `test-results/layout-screens/92-3b-after-run-${size.width}-${scheme}.png` });
        await page.getByRole('button', { name: 'Urgent, 1 waiting' }).click();
        const card = page.getByRole('dialog', { name: 'Urgent' }).locator('.waiting-encounter');
        await expect(card).toHaveCount(1);
        await expect
          .poll(() => card.locator('.waiting-encounter__results dt').evaluateAll((dts) => dts.map((dt) => `${dt.textContent}: ${dt.nextElementSibling?.textContent}`)))
          .toEqual(['Surprise: Party surprised', 'Distance: 30 feet', 'Initiative: Party first']);
        await expect(card.getByText('At 2. The Wreck.')).toBeVisible();
        await expect(card.getByRole('button', { name: 'Start encounter' })).toHaveCount(0);
        await expect(card.getByRole('button', { name: /Reveal|Message/ })).toHaveCount(0);
        await expect(card.getByRole('button', { name: 'Done' })).toHaveClass(/button-primary/);
        await expect(card.getByRole('button', { name: /^Again/ })).not.toHaveClass(/button-primary/);
        const row = await card
          .locator('.waiting-encounter__answers > button')
          .evaluateAll((els) => els.map((el) => ({ words: el.textContent, top: Math.round(el.getBoundingClientRect().top), height: Math.round(el.getBoundingClientRect().height) })));
        expect(row.map((b) => b.words)).toEqual(['Again', 'Done']);
        expect(new Set(row.map((b) => b.top)).size).toBe(1);
        for (const b of row) expect(b.height).toBeGreaterThanOrEqual(44);
        // Done is a plain button, its tick beside the word on one line, as tall as Again (78-4, 78-P4; sitting C fix 2).
        const done = await card.getByRole('button', { name: 'Done' }).evaluate((el) => {
          const tick = el.querySelector('svg')!.getBoundingClientRect();
          const word = el.querySelector('span')!.getBoundingClientRect();
          return { stacked: el.classList.contains('stacked-button'), tickRight: tick.right, wordLeft: word.left, tickMid: tick.top + tick.height / 2, wordMid: word.top + word.height / 2 };
        });
        expect(done.stacked).toBe(false);
        expect(done.tickRight).toBeLessThanOrEqual(done.wordLeft + 0.5);
        expect(Math.abs(done.tickMid - done.wordMid)).toBeLessThan(4);
        expect(new Set(row.map((b) => b.height)).size).toBe(1);
        const lines = await card.locator('.waiting-encounter__result').evaluateAll((els) =>
          els.map((el) => {
            const name = el.querySelector('dt')!.getBoundingClientRect();
            const result = el.querySelector('dd')!.getBoundingClientRect();
            return { nameLeft: name.left, nameRight: name.right, resultLeft: result.left, resultRight: result.right };
          }),
        );
        const whole = await box(page, '.waiting-encounter');
        expect(new Set(lines.map((l) => l.nameLeft)).size).toBe(1);
        expect(new Set(lines.map((l) => l.resultLeft)).size).toBe(1);
        for (const l of lines) {
          expect(l.resultLeft).toBeGreaterThan(l.nameRight);
          expect(l.resultRight).toBeLessThanOrEqual(whole.right + 0.5);
        }
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
        // The whole card, as 78-4 (tablet) draws it, in its pop-up.
        if (size.width !== 1440) {
          await card.screenshot({ path: `test-results/layout-screens/encounter-met-card-after-${size.width}-${scheme}.png` });
        }
      });

      // Purpose (65-2): with more than one to meet, "Who do they meet?" asks first: one row a piece by its name and
      // count, then "All of them", each row 44 px.
      test('two or more: Who do they meet?', async ({ page }) => {
        await openWreck(page, 'details');
        await start(page).click();
        const pick = page.getByRole('dialog', { name: /Who do they meet\?/ });
        await expect(pick).toBeVisible();
        await expect(pick.getByRole('button', { name: 'Ferryman ×3' })).toBeVisible();
        await expect(pick.getByRole('button', { name: 'Mud crab ×4' })).toBeVisible();
        await expect(pick.getByRole('button', { name: 'All of them' })).toBeVisible();
        await page.screenshot({ path: `test-results/layout-screens/place-who-do-they-meet-${size.width}-${scheme}.png` });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });
    });
  }
}
