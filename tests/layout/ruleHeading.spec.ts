// The rule lines in the headings' rows (plan dec-13 C5; sv-3, pf-20, rl-1; frames P1 and P2 of december/14), in a real
// browser, on the shared P1-like character (layout.html ?p1=1: Brannoch Fenward on the invented fixture pack, a rules
// set above it carrying `rolls`).
// Purposes:
//   On a landscape tablet (1180) the Saves heading's row carries the d20 and "Roll d20: your save's number or higher
//   succeeds." beside the heading, on the same line, and the Scores heading's row "Roll d20: your score or lower
//   succeeds."; nothing in either is cut or runs past its section.
//   On a phone (375) the line may wrap under its heading, but stays above the tiles, inside the screen, its glyph
//   beside its words.
//   The saves' line is drawn once (not again under the tiles).
//   The shared character's screen shows the lit storm lantern in the light's tile (79-11, la-5), its turns left inside
//   the ring and its refills in its own pop-up, from its name (lsc-1, lsc-3, lsc-4; 91-PP, 91-R5).
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';

async function openP1(page: Page) {
  await page.goto('/layout.html?as=player&p1=1');
  await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
  await expect(page.getByRole('heading', { name: 'Saves' })).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

const box = async (page: Page, selector: string) => (await page.locator(selector).first().boundingBox())!;

for (const size of [
  { width: 1180, height: 820, sameRow: true },
  { width: 375, height: 812, sameRow: false },
]) {
  test(`the Saves and Scores headings carry their rule lines (${size.width} px)`, async ({ page }) => {
    await page.setViewportSize({ width: size.width, height: size.height });
    await openP1(page);
    for (const [name, words] of [
      ['Saves', "Roll d20: your save's number or higher succeeds."],
      ['Scores', 'Roll d20: your score or lower succeeds.'],
    ] as const) {
      const heading = page.getByRole('heading', { name, exact: true });
      const row = heading.locator('xpath=..');
      await expect(row).toHaveClass(/rule-heading/);
      const line = row.locator('.roll-row--heading');
      await expect(line).toHaveText(words);
      const [h, l, glyph, section] = await Promise.all([heading.boundingBox(), line.boundingBox(), line.locator('.die-glyph').boundingBox(), row.locator('xpath=..').boundingBox()]);
      // Inside its section and the screen.
      expect(l!.x).toBeGreaterThanOrEqual(section!.x - 0.5);
      expect(l!.x + l!.width).toBeLessThanOrEqual(Math.min(section!.x + section!.width, size.width) + 0.5);
      // The glyph sits beside the words, 16 px.
      expect(Math.round(glyph!.height)).toBe(16);
      if (size.sameRow) {
        // Beside the heading, on the same line.
        expect(l!.x).toBeGreaterThanOrEqual(h!.x + h!.width);
        expect(Math.abs(l!.y + l!.height / 2 - (h!.y + h!.height / 2))).toBeLessThanOrEqual(8);
      } else {
        // Wrapped or not, never above the heading's top.
        expect(l!.y).toBeGreaterThanOrEqual(h!.y - 0.5);
      }
    }
    // The saves' line is drawn once.
    await expect(page.getByText("Roll d20: your save's number or higher succeeds.")).toHaveCount(1);
    expect((await box(page, '.roll-row--heading')).width).toBeGreaterThan(0);
  });
}

test("the shared character's lantern: its ring shows the turns left, and its refills are in its pop-up (375 px)", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await openP1(page);
  // The lit lantern sits in its own tile with no Light heading (79-11, la-5), as the light tile (lsc-1; 91-PP): "4"
  // over "turns" inside the ring, no refills line and no Refill on the tile (lsc-4).
  const light = page.locator('.player-tiles__light .light-block--at-hand');
  await expect(light.getByRole('button', { name: 'Put out Storm lantern' })).toBeVisible();
  await expect(light.locator('.light-ring__figure')).toHaveText('4');
  await expect(light.getByText(/refills left/)).toHaveCount(0);
  await expect(light.getByRole('button', { name: /^Refill/ })).toHaveCount(0);
  // The lantern's own pop-up, from its name, holds Refill with its count (lsc-3; 91-R5).
  await light.getByRole('button', { name: 'Storm lantern', exact: true }).click();
  await expect(page.getByRole('dialog').getByRole('button', { name: 'Refill (3 left)' })).toBeVisible();
});
