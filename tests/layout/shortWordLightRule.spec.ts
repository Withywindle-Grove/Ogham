// A save's short word and the light's rule (pp-15, ticket #628; frames 64-B1 to B4 of december/64, approved
// 2026-12-05), in a real browser. Purposes, in plain words:
//   1. 64-B1 and B3: with the pack's `short`, Fever's line reads "10 vs rot" on one line and Barrow's "13 vs smoke" (on
//      one line, or at 375 the ruled break "13 vs" / "smoke", nothing else); each tile is heard with the whole words
//      ("Fever 13, 10 against marsh-rot fever"); the row stays five across, the tiles one height.
//   2. 64-B2 and B4: a player's Light pop-up, with Wren's rushlight lit, says under the state the labelled line "The
//      rule." with the light type's `notes`, its link marks as their labels: one the setting holds is a link that opens
//      its entry, one it doesn't is plain words; its foot is as built (no Light button while the light is lit).
//   3. At 1,180 × 820 and 375, light and dark: nothing runs past the screen, no target under 44 px, nothing under 14 px
//      but the at-times line (layoutProblems), and no serious accessibility problem.
// Named pictures go to test-results/layout-screens for sitting C.
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';
import { drawnLines, openP1 } from './atTimesLines.ts';

const SIZES = [
  { name: 'tablet', width: 1180, height: 820 },
  { name: 'phone', width: 375, height: 812 },
] as const;

const shot = (name: string) => `test-results/layout-screens/${name}.png`;

/** Each at-times line of a tile as drawn, top to bottom. */
async function linesOf(tile: Locator): Promise<string[][]> {
  const lines = tile.locator('.stat-tile__at-line');
  const out: string[][] = [];
  for (let i = 0; i < (await lines.count()); i++) out.push(await drawnLines(lines.nth(i)));
  return out;
}

/** The tiles of the Saves row: five across, one top and one height. */
async function fiveAcross(page: Page) {
  const tiles = await page.locator('.save-tiles .stat-tile').evaluateAll((els) => els.map((el) => el.getBoundingClientRect().toJSON() as DOMRect));
  expect(tiles).toHaveLength(5);
  for (const t of tiles) {
    expect(Math.abs(t.top - tiles[0]!.top)).toBeLessThanOrEqual(0.5);
    expect(Math.abs(t.height - tiles[0]!.height)).toBeLessThanOrEqual(0.5);
  }
}

/** The harbour's Scene for a player, with Wren's rushlight lit and its type's rule in its notes; the Light pop-up open. */
async function openLightRule(page: Page, width: number, height: number, scheme: 'light' | 'dark') {
  await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' });
  await page.setViewportSize({ width, height });
  await page.goto('/layout.html?as=player&placePage=spots&session=running&lights=rule');
  await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
  await page.getByRole('navigation', { name: 'Main' }).getByRole('button', { name: 'Scene' }).click();
  await page.getByRole('group', { name: 'Scene facts' }).getByRole('button', { name: /^Light:/ }).click();
  const pop = page.getByRole('dialog', { name: 'Light' });
  await expect(pop).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  return pop;
}

for (const size of SIZES) {
  for (const scheme of ['light', 'dark'] as const) {
    test(`64-B1, B3: the pack's short words on the Save tiles, heard whole (${size.name}, ${scheme})`, async ({ page }) => {
      await openP1(page, 'savesshort', size.width, size.height, scheme);
      await fiveAcross(page);
      const fever = page.getByRole('button', { name: 'Fever 13, 10 against marsh-rot fever: where it comes from' });
      expect(await linesOf(fever)).toEqual([['10 vs rot']]);
      const barrow = page.getByRole('button', { name: 'Barrow 15, 13 against choking marsh smoke: where it comes from' });
      const smoke = await linesOf(barrow);
      // One line, or (at 375) the ruled break after "vs": nothing else.
      expect([JSON.stringify([['13 vs smoke']]), JSON.stringify([['13 vs', 'smoke']])]).toContain(JSON.stringify(smoke));
      if (size.name === 'tablet') expect(smoke).toEqual([['13 vs smoke']]);
      // The short word is only what the eye reads: no tile shows the whole words.
      await expect(page.locator('.save-tiles')).not.toContainText('marsh-rot fever');
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page)).toEqual([]);
      const saves = page.getByRole('region', { name: 'Saves' });
      await saves.evaluate((el) => el.scrollIntoView({ block: 'start' }));
      await saves.screenshot({ path: shot(`${size.name === 'tablet' ? '64-B1-save-short-word-tablet' : '64-B3-save-short-word-375'}-${scheme}`) });
    });

    test(`64-B2, B4: the Light pop-up's "The rule." from the light type's notes, its foot as built (${size.name}, ${scheme})`, async ({ page }) => {
      const pop = await openLightRule(page, size.width, size.height, scheme);
      const rule = pop.locator('.book-line').filter({ has: page.locator('.book-label', { hasText: 'The rule.' }) });
      await expect(rule).toHaveCount(1);
      await expect(rule).toHaveText('The rule.Lights a 30-foot circle. Put down, it keeps burning; dropped in a fight, it goes out on 1–2 on a d6. Hung over the water from an eel trap, it draws eels. A tinder box lights it.');
      // Under the state: the line before it names the lit rushlight.
      const labels = await pop.locator('.book-line .book-label').allTextContents();
      expect(labels.at(-1)).toBe('The rule.');
      expect(labels.slice(0, -1).some((l) => /rushlight/i.test(l))).toBe(true);
      // The foot as built: no Light button while the light is lit.
      await expect(pop.getByRole('button', { name: 'Light', exact: true })).toHaveCount(0);
      await expect(rule.getByRole('link', { name: 'tinder box' })).toHaveCount(0);
      const link = rule.getByRole('link', { name: 'eel trap' });
      await expect(link).toBeVisible();
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page)).toEqual([]);
      await page.screenshot({ path: shot(`${size.name === 'tablet' ? '64-B2-light-the-rule-tablet' : '64-B4-light-the-rule-375'}-${scheme}`) });
      // The link opens its book entry.
      await link.click();
      await expect(page.getByRole('dialog', { name: 'Eel trap' })).toBeVisible();
      expect(await layoutProblems(page)).toEqual([]);
    });
  }
}
