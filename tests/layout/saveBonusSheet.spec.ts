// The save's sheet beside the counted tile (pp-30; row 7 of docs/plans/dec-15-save-bonus.md; frames 42-26 and 42-25 of
// december/42, with 42-19 and 42-20 for the words, approved 2026-11-25; ticket #635), on the shared P1-like character
// (layout.html?as=player&new=player&p1=saves, savesstop, savesmessy; src/testing/layoutSaveBonuses.ts). Purposes, in plain words:
//   1. 42-26's sheets: Fever opens with the pack's line, its two roll lines, "Modifiers" with the class's number, then
//      the quiet "Only at times" label over "Vs venom: +2 from Bog folk → 11"; Wisps' counted row ends on the head's 12.
//      Each row's number sits at the right, on the words' first line, in bold; nothing under 14 px but the Armour class
//      tile's at-times line; nothing runs past the screen. The tile itself says no situation (#2568).
//   2. 42-25 and 42-26's fifth sheet: a row the stop held back says "no lower than 1" in quiet 14 px words under its
//      words; an at-times row past the hard end ends "→ 21".
//   3. The messy data (42-20): a long condition's row wraps at its spaces, its number kept on the first line, at 375 px.
// At 1180 × 820, 1024 × 768 and 375 px, light and dark. Named pictures go to test-results/layout-screens for sitting C.
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { layoutProblems } from './checks.ts';
import { openNewP1 } from './atTimesLines.ts';

const SIZES = [
  { name: 'tablet', width: 1180, height: 820 },
  { name: 'tablet-1024', width: 1024, height: 768 },
  { name: 'phone', width: 375, height: 812 },
] as const;

async function openSheet(page: Page, tile: RegExp): Promise<Locator> {
  await page.locator('.save-tiles').getByRole('button', { name: tile }).click();
  const sheet = page.getByRole('dialog');
  await expect(sheet.getByRole('heading', { name: 'Modifiers' })).toBeVisible();
  return sheet;
}

/** Each working row's words and seen number, and whether the number sits at the right on the words' first line. */
function rowsOf(sheet: Locator, which: 'counted' | 'at-times') {
  return sheet.locator(`.breakdown-sheet__row--${which}`).evaluateAll((rows) =>
    rows.map((row) => {
      const words = row.querySelector('.breakdown-sheet__row-words')!;
      const number = row.querySelector('.breakdown-sheet__row-number')! as HTMLElement;
      const first = document.createRange();
      first.selectNodeContents(words);
      const top = first.getClientRects()[0]!;
      const box = number.getBoundingClientRect();
      const seen = [...number.childNodes].filter((n) => !(n instanceof HTMLElement && n.classList.contains('visually-hidden'))).map((n) => n.textContent).join('');
      return {
        words: words.childNodes[0]!.textContent,
        number: seen,
        bold: Number(getComputedStyle(number).fontWeight) >= 700,
        onFirstLine: Math.abs(box.top + box.height / 2 - (top.top + top.height / 2)) < top.height / 2,
        atRight: Math.abs(box.right - row.getBoundingClientRect().right) <= 1,
      };
    }),
  );
}

for (const size of SIZES) {
  for (const scheme of ['light', 'dark'] as const) {
    test(`42-26: Fever's and Wisps' sheets, "Only at times" and "→ 11" (${size.name}, ${scheme})`, async ({ page }) => {
      await openNewP1(page, 'saves', size.width, size.height, scheme);
      const fever = await openSheet(page, /^Fever 13:/);
      await expect(fever.getByText('When struck by a bog lurker’s spit or a cursed draught.')).toBeVisible();
      await expect(fever.locator('.roll-row')).toHaveText(['Roll d20: 13 or higher succeeds.', 'Vs venom: 11 or higher succeeds.']);
      const counted = await rowsOf(fever, 'counted');
      expect(counted[0]).toMatchObject({ words: 'Lantern Warden at level 3', number: '13', bold: true, onFirstLine: true, atRight: true });
      const label = fever.getByText('Only at times', { exact: true });
      await expect(label).toBeVisible();
      expect(await label.evaluate((el) => getComputedStyle(el).fontSize)).toBe('14px');
      const atTimes = await rowsOf(fever, 'at-times');
      expect(atTimes[0]).toMatchObject({ words: 'Vs venom: +2 from Bog folk', number: '→ 11', bold: true, onFirstLine: true, atRight: true });
      // Heard "gives 11", never an arrow.
      await expect(fever.locator('.breakdown-sheet__row--at-times').first()).toContainText('gives 11');
      expect(await layoutProblems(page)).toEqual([]);
      await fever.screenshot({ path: `test-results/layout-screens/42-26-fever-${size.name}-${scheme}.png` });
      await fever.getByRole('button', { name: 'Close', exact: true }).click();

      const wisps = await openSheet(page, /^Wisps 12/);
      const wispsRows = await rowsOf(wisps, 'counted');
      expect(wispsRows.map((r) => [r.words, r.number])).toEqual([
        ['Lantern Warden at level 3', '14'],
        ['+2 from Bog folk', '12'],
      ]);
      await expect(wisps.locator('.roll-row')).toHaveText(['Roll d20: 12 or higher succeeds.']);
      expect(await layoutProblems(page)).toEqual([]);
      await wisps.screenshot({ path: `test-results/layout-screens/42-26-wisps-${size.name}-${scheme}.png` });
    });

    test(`42-25: a held row says "no lower than 1" quietly; past the top "→ 21" (${size.name}, ${scheme})`, async ({ page }) => {
      await openNewP1(page, 'savesstop', size.width, size.height, scheme);
      const mire = await openSheet(page, /^Mire 1\b/);
      expect((await rowsOf(mire, 'counted')).map((r) => [r.words, r.number])).toEqual([
        ['Lantern Warden at level 3', '11'],
        ['+6 from Bog folk', '5'],
        ['+6 from Lantern Warden', '1'],
      ]);
      const quiet = mire.locator('.breakdown-sheet__row--counted').nth(2).locator('.breakdown-sheet__quiet');
      await expect(quiet).toHaveText('no lower than 1');
      expect(await quiet.evaluate((el) => getComputedStyle(el).fontSize)).toBe('14px');
      await expect(mire.locator('.breakdown-sheet__quiet')).toHaveCount(1);
      expect(await layoutProblems(page)).toEqual([]);
      await mire.screenshot({ path: `test-results/layout-screens/42-25-held-${size.name}-${scheme}.png` });
      await mire.getByRole('button', { name: 'Close', exact: true }).click();

      const fever = await openSheet(page, /^Fever 13:/);
      expect((await rowsOf(fever, 'at-times'))[0]).toMatchObject({ words: 'Vs venom: +14 from Bog folk, +1 from Lantern Warden', number: '→ 1', onFirstLine: true, atRight: true });
      await expect(fever.locator('.breakdown-sheet__row--at-times').first().locator('.breakdown-sheet__quiet')).toHaveText('no lower than 1');
      await fever.screenshot({ path: `test-results/layout-screens/42-26-fifth-${size.name}-${scheme}.png` });
      await fever.getByRole('button', { name: 'Close', exact: true }).click();

      const barrow = await openSheet(page, /^Barrow 15:/);
      expect((await rowsOf(barrow, 'at-times'))[0]).toMatchObject({ words: 'Vs venom: −6 from Bog folk', number: '→ 21' });
      await expect(barrow.locator('.roll-row')).toContainText(['Vs venom: 21 or higher succeeds.']);
      expect(await layoutProblems(page)).toEqual([]);
      await barrow.screenshot({ path: `test-results/layout-screens/42-25-top-${size.name}-${scheme}.png` });
    });

    test(`42-20's messy data: a long condition wraps at its spaces, its number on the first line (${size.name}, ${scheme})`, async ({ page }) => {
      await openNewP1(page, 'savesmessy', size.width, size.height, scheme);
      const wisps = await openSheet(page, /^Wisps 14/);
      const row = (await rowsOf(wisps, 'at-times'))[0]!;
      expect(row).toMatchObject({ number: '→ 12', onFirstLine: true, atRight: true });
      expect(row.words).toContain('barrow-lights and will-o’-the-wisps');
      await wisps.getByRole('button', { name: 'Close', exact: true }).click();
      // The word too wide for any tile breaks inside itself on the sheet as well, nothing past the screen.
      const barrow = await openSheet(page, /^Barrow 15/);
      expect((await rowsOf(barrow, 'at-times'))[0]).toMatchObject({ number: '→ 12', atRight: true });
      expect(await layoutProblems(page)).toEqual([]);
      await barrow.screenshot({ path: `test-results/layout-screens/42-20-messy-${size.name}-${scheme}.png` });
    });
  }
}
