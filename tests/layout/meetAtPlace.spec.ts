// Someone met at a place (EN5, #643; page 65, frame 65-7 C, approved 2026-12-05; from the Encounter tile's Location,
// #1678; frame 97-G12, approved 2026-12-21), in a real browser on the layout page's invented wreck: `&carries=1` puts
// Mother Sedge there (one person to meet). What it checks, in plain words:
//   * the place's card has no Start encounter (the tile's, #1678), no Knowledge or Rules (behind Region, #1669), no Notes
//     (#1671), and no "+ Piece", "+ Picture" or "Hide all" (gpp-1);
//   * one person: Start encounter opens the run's first sheet; the run left, the new "An encounter" card is the place page's
//     tile and waits behind the "!" (notices-for-the-gm, #1334; F-059, 92-12), reads "At 2. The Wreck." with her
//     Detail row, and has no Change and no reveal (65-7 C);
//   * after a run (encounter steps, ES3: es-2; page 78, 78-4, approved 2026-12-09): the card made at a place holds the
//     results one a line, then Again (plain) and Done (the accent, F-059's tiers) on one row, no Reveal and no Message;
//   * the cards are read at every width: on a phone the "!" stands in its top row (#1336, 92-P5);
//   * nothing scrolls sideways, every tap is 44 px and 8 px apart, and axe finds no serious problem, at 1180 × 820, the
//     PC (1440) and 375, light and dark.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

async function openWreck(page: Page) {
  await page.goto('/layout.html?as=gm&placePage=wreck&carries=1&session=running');
  await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
  await expect(page.locator('.place-page__name')).toBeVisible();
  await expect(page.getByText('Opening…')).toHaveCount(0);
}

/** Mother Sedge met from the Encounter tile's Location: the run's first sheet. */
async function meetSedge(page: Page) {
  await page.getByRole('button', { name: 'Encounter', exact: true }).click();
  const pick = page.getByRole('dialog', { name: 'Encounter' });
  await pick.getByRole('button', { name: 'Location' }).click();
  await pick.getByRole('checkbox', { name: /^Mother Sedge/ }).click();
  await pick.getByRole('button', { name: 'Start encounter' }).click();
  return page.getByRole('dialog', { name: 'Surprise' });
}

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

      // Purpose (#1678; #1669; #1671; gpp-1): with someone to meet, the card has no Start encounter (it is the Encounter
      // tile's), and no Knowledge, Rules, Notes, "+ Piece", "+ Picture" or "Hide all".
      test('the card has no Start encounter and no + Piece row', async ({ page }) => {
        await openWreck(page);
        const card = page.locator('.place-page__card');
        await expect(card.locator('.book-rows')).toBeVisible();
        for (const name of ['Start encounter', '+ Piece', '+ Picture', 'Hide all', 'Knowledge', 'Rules', 'Notes']) await expect(card.getByRole('button', { name, exact: true })).toHaveCount(0);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });

      // Purpose (65-2, 65-7 C; 92-3b as F-059 changed it, 92-12): one person: the tap opens the first sheet; the run
      // left, the new card is the place page's encounter tile under the title, and the "!" is on; its pop-up holds the
      // card while open, "At 2. The Wreck." with her Detail row and no Change and no eye (nothing to reveal); on a phone
      // the "!" is in its top row (#1336).
      test('one person: the card and the first sheet', async ({ page }) => {
        await openWreck(page);
        const sheet = await meetSedge(page);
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
      // gives no average; in yards, as a place with no mark and no dungeon Area is explored as Wilderness: SB1). The card
      // waits behind the "!", on a phone in its top row (#1336).
      test('one person: after a run, the results, Again and Done', async ({ page }) => {
        await openWreck(page);
        const run = await meetSedge(page);
        await run.getByRole('group', { name: 'Who is surprised?' }).getByRole('button', { name: 'Party' }).click();
        const distance = page.getByRole('dialog', { name: 'Distance' });
        await distance.getByRole('textbox').fill('30');
        await distance.getByRole('button', { name: 'Set distance' }).click();
        await page.getByRole('dialog', { name: /Initiative/ }).getByRole('group', { name: 'Who won?' }).getByRole('button', { name: 'Party' }).click();
        await expect(page.getByRole('dialog')).toHaveCount(0);
        // 92-3b after a whole run (review of c6ad5cef, nit 3): the run's end, the "!" on, the card in its tile.
        await page.screenshot({ path: `test-results/layout-screens/92-3b-after-run-${size.width}-${scheme}.png` });
        await page.getByRole('button', { name: 'Urgent, 1 waiting' }).click();
        const card = page.getByRole('dialog', { name: 'Urgent' }).locator('.waiting-encounter');
        await expect(card).toHaveCount(1);
        await expect
          .poll(() => card.locator('.waiting-encounter__results dt').evaluateAll((dts) => dts.map((dt) => `${dt.textContent}: ${dt.nextElementSibling?.textContent}`)))
          .toEqual(['Surprise: Party surprised', 'Distance: 30 yards', 'Initiative: Party first']);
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
      });    });
  }
}
