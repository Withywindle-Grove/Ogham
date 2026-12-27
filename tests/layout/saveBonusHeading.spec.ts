// The save notes (l5b-6; spec town-rest, piece M; frames 42-29, 42-28's third picture and 42-19 of december/42,
// approved 2026-11-25), in a real browser, on the shared P1-like character with the save notes
// (layout.html?as=player&new=player&p1=savenotes: the rules set above gives a general rule for saves, and Fever its own
// line). On the new Player tab the general rule is behind the book at the Saves heading (99-P1, approved 2026-12-22).
// Purposes, in plain words:
//   1. The Saves heading's row ends with the book, a 44 px target 8 px or more from the line's words, level with them,
//      over the tiles and inside the screen, at 375, 1,024 and 1,180 px.
//   2. The book opens one pop-up in the book's format, "Saves" with the roll line, the general rule and the source;
//      ✕ closes it and focus is back on the book.
//   3. Fever's sheet opens with Fever's own line, and no save's sheet says the general rule.
//   4. Light and dark, and nothing runs past the screen, no target under 44 px, no text under 14 px (layoutProblems).
//   5. Without a general rule (p1=1) there is no book, and the Scores heading has none either.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { layoutProblems } from './checks.ts';
import { P1_FEVER_NOTE, P1_SAVE_RULE } from '../../src/testing/layoutP1Character.ts';

const LINE = 'd20, the number or higher';
const ROLL = "Roll d20: your save's number or higher succeeds.";

async function openPlayer(page: Page, width: number, height: number, scheme: 'light' | 'dark', p1 = 'savenotes') {
  await page.emulateMedia({ colorScheme: scheme });
  await page.setViewportSize({ width, height });
  await page.goto(`/layout.html?as=player&new=player&p1=${p1}`);
  await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
  await expect(page.getByRole('heading', { name: 'Saves', exact: true })).toBeVisible();
  await expect(page.getByText('Opening…')).toHaveCount(0);
  await page.evaluate(() => document.fonts.ready);
}

for (const size of [
  { width: 375, height: 812, scheme: 'light' },
  { width: 375, height: 812, scheme: 'dark' },
  { width: 1024, height: 768, scheme: 'light' },
  { width: 1180, height: 820, scheme: 'dark' },
] as const) {
  test(`the book at Saves, its pop-up and a save's own line (${size.width} px, ${size.scheme})`, async ({ page }) => {
    await openPlayer(page, size.width, size.height, size.scheme);
    const saves = page.getByRole('region', { name: 'Saves' });
    const words = saves.locator('.page-figures__line');
    const rule = saves.getByRole('button', { name: 'Saves rule' });
    await expect(words).toHaveText(LINE);
    const [w, b, tiles] = await Promise.all([words.boundingBox(), rule.boundingBox(), saves.locator('.save-tiles').boundingBox()]);
    // A 44 px target, inside the screen.
    expect(Math.round(b!.width)).toBeGreaterThanOrEqual(44);
    expect(Math.round(b!.height)).toBeGreaterThanOrEqual(44);
    expect(b!.x + b!.width).toBeLessThanOrEqual(size.width + 0.5);
    // At the row's end: after its words, 8 px or more from them, level with them, over the tiles.
    expect(b!.x).toBeGreaterThanOrEqual(w!.x + w!.width + 8 - 0.5);
    expect(Math.abs(b!.y + b!.height / 2 - (w!.y + w!.height / 2))).toBeLessThanOrEqual(8);
    expect(tiles!.y).toBeGreaterThanOrEqual(b!.y + b!.height - 0.5);
    expect(await layoutProblems(page)).toEqual([]);

    // The pop-up: the book's format, the roll line, the rule, the source; ✕, focus back on the book.
    await rule.click();
    const pop = page.getByRole('dialog', { name: 'Saves' });
    await expect(pop).toBeVisible();
    await expect(pop).toHaveClass(/dialog--book/);
    await expect(pop.getByText(ROLL)).toBeVisible();
    await expect(pop.getByText(P1_SAVE_RULE)).toBeVisible();
    await expect(pop.getByText(/^From your setting: /)).toBeVisible();
    expect(await layoutProblems(page)).toEqual([]);
    await pop.getByRole('button', { name: 'Close', exact: true }).click();
    await expect(pop).toHaveCount(0);
    await expect(rule).toBeFocused();

    // Fever's sheet: its own line first, no general rule; Mire's: no line of its own.
    await saves.getByRole('button', { name: /^Fever/ }).click();
    const fever = page.getByRole('dialog', { name: 'Fever' });
    await expect(fever.locator('.breakdown-sheet > :first-child')).toHaveText(P1_FEVER_NOTE);
    await expect(fever.getByText(P1_SAVE_RULE)).toHaveCount(0);
    expect(await layoutProblems(page)).toEqual([]);
    await fever.getByRole('button', { name: 'Close', exact: true }).click();
    await saves.getByRole('button', { name: /^Mire/ }).click();
    const mire = page.getByRole('dialog', { name: 'Mire' });
    await expect(mire).toBeVisible();
    await expect(mire.locator('.breakdown-sheet__lead')).toHaveCount(0);
    await expect(mire.getByText(P1_SAVE_RULE)).toHaveCount(0);
  });
}

test('without a general rule there is no book at Saves, and the Scores heading has none (375 px)', async ({ page }) => {
  await openPlayer(page, 375, 812, 'light', '1');
  await expect(page.getByRole('region', { name: 'Saves' }).locator('.page-figures__line')).toHaveText(LINE);
  await expect(page.getByRole('button', { name: 'Saves rule' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Scores rule' })).toHaveCount(0);
  await expect(page.locator('.page-figures__head .rule-book')).toHaveCount(0);
});
