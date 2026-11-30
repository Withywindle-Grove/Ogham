// The save notes (l5b-6; spec town-rest, piece M; frames 42-29, 42-28's third picture and 42-19 of december/42,
// approved 2026-11-25), in a real browser, on the shared P1-like character with the save notes
// (layout.html?as=player&p1=savenotes: the rules set above gives a general rule for saves, and Fever its own line).
// Purposes, in plain words:
//   1. The Saves roll line ends with an ⓘ, a 44 px target 8 px or more from the line's words and from the tiles, inside
//      the screen. On a phone (375 px) the line wraps under "Saves" and the ⓘ stays at its end, beside its last words;
//      at 1,024 px the line with its ⓘ takes its own row under "Saves"; at 1,180 px they sit beside "Saves", one row.
//   2. The ⓘ opens one pop-up in the book's format, "Saves" with the roll line, the general rule and the source and
//      "Got it"; Got it closes it and focus is back on the ⓘ.
//   3. Fever's sheet opens with Fever's own line, and no save's sheet says the general rule.
//   4. Light and dark, and nothing runs past the screen, no target under 44 px, no text under 14 px (layoutProblems).
//   5. Without a general rule (p1=1) there is no ⓘ, and the Scores heading is unchanged.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { layoutProblems } from './checks.ts';
import { P1_FEVER_NOTE, P1_SAVE_RULE } from '../../src/testing/layoutP1Character.ts';

const ROLL = "Roll d20: your save's number or higher succeeds.";

async function openPlayer(page: Page, width: number, height: number, scheme: 'light' | 'dark', p1 = 'savenotes') {
  await page.emulateMedia({ colorScheme: scheme });
  await page.setViewportSize({ width, height });
  await page.goto(`/layout.html?as=player&p1=${p1}`);
  await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
  await expect(page.getByRole('heading', { name: 'Saves', exact: true })).toBeVisible();
  await expect(page.getByText('Opening…')).toHaveCount(0);
  await page.evaluate(() => document.fonts.ready);
}

for (const size of [
  { width: 375, height: 812, scheme: 'light', place: 'wrapped' },
  { width: 375, height: 812, scheme: 'dark', place: 'wrapped' },
  { width: 1024, height: 768, scheme: 'light', place: 'own row' },
  { width: 1180, height: 820, scheme: 'dark', place: 'one row' },
] as const) {
  test(`the Saves line's ⓘ, its pop-up and a save's own line (${size.width} px, ${size.scheme})`, async ({ page }) => {
    await openPlayer(page, size.width, size.height, size.scheme);
    const heading = page.getByRole('heading', { name: 'Saves', exact: true });
    const saves = page.getByRole('region', { name: 'Saves' });
    const line = saves.locator('.rule-heading__line');
    const words = line.locator('.roll-row--heading .roll-row__words');
    const info = saves.getByRole('button', { name: 'About saves' });
    await expect(words).toHaveText(ROLL);
    const [h, w, i, tiles] = await Promise.all([heading.boundingBox(), words.boundingBox(), info.boundingBox(), saves.locator('.save-tiles').boundingBox()]);
    // A 44 px target, inside the screen.
    expect(Math.round(i!.width)).toBeGreaterThanOrEqual(44);
    expect(Math.round(i!.height)).toBeGreaterThanOrEqual(44);
    expect(i!.x + i!.width).toBeLessThanOrEqual(size.width + 0.5);
    // At the line's end: after its words, 8 px or more from them, level with them; 8 px or more above the tiles.
    expect(i!.x).toBeGreaterThanOrEqual(w!.x + w!.width + 8 - 0.5);
    expect(i!.y).toBeLessThan(w!.y + w!.height);
    expect(i!.y + i!.height).toBeGreaterThan(w!.y);
    expect(tiles!.y).toBeGreaterThanOrEqual(i!.y + i!.height + 8 - 0.5);
    const lineHeight = await words.evaluate((el) => parseFloat(getComputedStyle(el).lineHeight));
    if (size.place === 'wrapped') {
      // Under "Saves", the words on two lines or more, the ⓘ beside them.
      expect(w!.y).toBeGreaterThanOrEqual(h!.y + h!.height - 0.5);
      expect(w!.height).toBeGreaterThan(lineHeight * 1.5);
    } else if (size.place === 'own row') {
      // Its own row under "Saves", one line.
      expect(w!.y).toBeGreaterThanOrEqual(h!.y + h!.height - 0.5);
      expect(w!.height).toBeLessThan(lineHeight * 1.5);
    } else {
      // Beside "Saves", on the same row.
      expect(w!.x).toBeGreaterThanOrEqual(h!.x + h!.width);
      expect(Math.abs(w!.y + w!.height / 2 - (h!.y + h!.height / 2))).toBeLessThanOrEqual(8);
    }
    expect(await layoutProblems(page)).toEqual([]);

    // The pop-up: the book's format, the roll line, the rule, the source, Got it; focus back on the ⓘ.
    await info.click();
    const pop = page.getByRole('dialog', { name: 'Saves' });
    await expect(pop).toBeVisible();
    await expect(pop).toHaveClass(/dialog--book/);
    await expect(pop.locator('.roll-row')).toHaveText(ROLL);
    await expect(pop.getByText(P1_SAVE_RULE)).toBeVisible();
    await expect(pop.getByText(/^From your setting: /)).toBeVisible();
    expect(await layoutProblems(page)).toEqual([]);
    await pop.getByRole('button', { name: 'Got it' }).click();
    await expect(pop).toHaveCount(0);
    await expect(info).toBeFocused();

    // Fever's sheet: its own line first, no general rule; Mire's: no line of its own.
    await saves.getByRole('button', { name: /^Fever/ }).click();
    const fever = page.getByRole('dialog', { name: 'Fever' });
    await expect(fever.locator('.breakdown-sheet > :first-child')).toHaveText(P1_FEVER_NOTE);
    await expect(fever.getByText(P1_SAVE_RULE)).toHaveCount(0);
    expect(await layoutProblems(page)).toEqual([]);
    await fever.getByRole('button', { name: 'Got it' }).click();
    await saves.getByRole('button', { name: /^Mire/ }).click();
    const mire = page.getByRole('dialog', { name: 'Mire' });
    await expect(mire.locator('.breakdown-sheet__lead')).toHaveCount(0);
    await expect(mire.getByText(P1_SAVE_RULE)).toHaveCount(0);
  });
}

test('without a general rule there is no ⓘ, and the Scores heading has none (375 px)', async ({ page }) => {
  await openPlayer(page, 375, 812, 'light', '1');
  await expect(page.getByRole('region', { name: 'Saves' }).locator('.roll-row--heading')).toHaveText(ROLL);
  await expect(page.getByRole('button', { name: 'About saves' })).toHaveCount(0);
  await expect(page.locator('.rule-heading__line')).toHaveCount(0);
});
