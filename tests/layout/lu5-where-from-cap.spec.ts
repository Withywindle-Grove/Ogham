// LU5 (#828; the level-up loop; frames 75-B3 and 75-M1 of docs/design/mockups/december/75-level-up-loop-sitting-a.html,
// approved 2026-12-08): where-from, opened by a tap anywhere on a row of the split (critique finding 1), and the
// one-level cap, "Capped, N lost" under the name with Keep beside the figure (`layout.html?as=gm&share=1`, and
// `share=capped`: 28,000 party XP, a capped level 3 warden and a 45-letter name; src/testing/layoutHarness.tsx).
// Tablet 1180 × 820, the PC 1440 × 900 and a phone 375 × 812, light and dark.
// It saves pictures in test-results/layout-screens for sitting C to set beside the frames; not compared pixel by pixel.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';
import { departStart } from './depart.ts';
import { endExpeditionAt } from './endExpedition.ts';

type Scheme = 'light' | 'dark';

const SIZES = [
  { name: 'tablet', width: 1180, height: 820 },
  { name: 'pc', width: 1440, height: 900 },
  { name: 'phone', width: 375, height: 812 },
] as const;

async function openSheet(page: Page, width: number, height: number, scheme: Scheme, flag: '1' | 'capped') {
  if (scheme === 'dark') await page.addInitScript(() => localStorage.setItem('grimoire.theme', 'dark'));
  await page.setViewportSize({ width, height });
  await page.goto(`/layout.html?as=gm&share=${flag}`);
  await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).first().click();
  await page.getByRole('button', { name: 'Start session' }).click();
  await page.getByRole('button', { name: 'Depart' }).click();
  await departStart(page);
  await page.getByRole('button', { name: 'Time options' }).click();
  await page.getByRole('button', { name: 'End expedition' }).click();
  await endExpeditionAt(page);
  const card = page.getByRole('region', { name: 'Expedition ended' });
  await expect(card).toBeVisible();
  await card.getByRole('radio', { name: 'Yes' }).or(card.getByRole('button', { name: 'Yes', exact: true })).first().click();
  await card.getByRole('button', { name: /^Share party XP, / }).click();
  const sheet = page.getByRole('dialog', { name: 'Share party XP' });
  await expect(sheet).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  // The "Expedition ended" toast goes before a picture is taken: it covers the sheet's foot (review of #1049, nit 11).
  await expect(page.locator('.toast')).toHaveCount(0, { timeout: 15_000 });
  return sheet;
}

/** Puts every person who can share into the split (those who did not go start left out, E36). */
async function chooseAll(page: Page) {
  const sheet = page.getByRole('dialog', { name: 'Share party XP' });
  for (const name of ['Odo', 'Bartholomew Reedwater-Finch of the Lower Fens']) {
    const circle = sheet.getByRole('button', { name: `${name}, Full share` });
    if ((await circle.count()) > 0 && (await circle.getAttribute('aria-pressed')) === 'false') await circle.click();
  }
}

for (const size of SIZES) {
  for (const scheme of ['light', 'dark'] as const) {
    // Purpose (75-B3, story 28): a tap on the row's Share cell, not its name, opens where-from as a pop-up over the
    // sheet with its own form: the share's table, each source's part and what the person gets.
    test(`where-from from a row of the split (${size.name} ${size.width}, ${scheme})`, async ({ page }) => {
      const sheet = await openSheet(page, size.width, size.height, scheme, '1');
      const split = sheet.getByRole('table', { name: 'The split' });
      const row = split.getByRole('row').filter({ has: page.getByRole('button', { name: /^Wren of the Lantern Wardens: where / }) });
      await row.scrollIntoViewIfNeeded();
      const box = await row.boundingBox();
      expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
      // A tap over the Share cell, well right of the name: the row's own tap (the stretched button takes it).
      await row.click({ position: { x: (box?.width ?? 0) * 0.6, y: (box?.height ?? 0) / 2 } });
      const pop = page.getByRole('dialog', { name: /^Wren of the Lantern Wardens’ [\d,]+ XP$/ });
      await expect(pop).toBeVisible();
      await expect(pop.getByRole('table', { name: 'Wren of the Lantern Wardens’ share' })).toBeVisible();
      await expect(pop.getByText(/^Foes: share of /)).toBeVisible();
      await expect(pop.getByRole('button', { name: 'Got it' })).toBeVisible();
      // The pop-up keeps its own form (SheetScope.Provider value={false}): nothing of it lands in the sheet's foot.
      await expect(page.locator('.share-xp__foot').getByRole('button', { name: 'Got it' })).toHaveCount(0);
      await page.screenshot({ path: `test-results/layout-screens/75-B3-where-from-${size.width}-${scheme}.png` });
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page)).toEqual([]);
    });

    // Purpose (75-M1, stories 29 and 86; #1133 rule 4, R4-43): a capped share reads "Capped, N lost" with Keep (44 px)
    // and the ⓘ beside its figure that says where it stops (no longer a line under the split), the foot counts the
    // loss, a 45-letter name and five-digit figures fit with nothing cut, and Keep gives the whole share.
    test(`the one-level cap with Keep (${size.name} ${size.width}, ${scheme})`, async ({ page }) => {
      const sheet = await openSheet(page, size.width, size.height, scheme, 'capped');
      await chooseAll(page);
      const split = sheet.getByRole('table', { name: 'The split' });
      await expect(split.getByText(/^Capped, [\d,]+ lost$/)).toBeVisible();
      await expect(split.getByText('Bartholomew Reedwater-Finch of the Lower Fens')).toBeVisible();
      await expect(sheet.getByText(/^Capped: one level at a time\./)).toHaveCount(0);
      await expect(split.getByRole('button', { name: 'Capped: one level at a time. Wren of the Lantern Wardens stops at 12,999, one short of level 5.' })).toBeVisible();
      await expect(sheet.locator('.share-xp__say')).toContainText('lost');
      const keep = split.getByRole('button', { name: /^Keep: Wren of the Lantern Wardens keeps/ });
      expect((await keep.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
      expect(await sheet.locator('.button-primary').count()).toBe(1);
      await split.scrollIntoViewIfNeeded();
      await page.screenshot({ path: `test-results/layout-screens/75-M1-capped-${size.width}-${scheme}.png` });
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page)).toEqual([]);
      await keep.click();
      await expect(split.getByRole('button', { name: /^Kept: Wren of the Lantern Wardens keeps/ })).toHaveAttribute('aria-pressed', 'true');
      await expect(sheet.locator('.share-xp__say')).not.toContainText('lost');
    });
  }
}
