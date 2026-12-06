// A trait's powers at the pick step (spec magic-loop, MG4, #664; mg-12; frames 68-E1 and 68-E2 of
// docs/design/mockups/december/68-magic-loop-sitting-a.html, approved 2026-12-05), in a real browser on the creation
// world (?as=new&creation=full&powers=1: the stone kin's Causeway mason grants Set stone and Mason's glimmer, which
// casts Glimmer). What it checks, in plain words:
//   * the entry opened from its row lists Powers after Rules, one line a power, under the label, in the pack's order;
//   * "Casts Glimmer" is a link with a 44 × 44 px tap area; a tap opens Glimmer's entry, whose way back returns;
//   * the pick row is unchanged: its blurb, no power on it;
//   * at 1180 × 820 and 375 px, light and dark: the layout and accessibility checks find nothing.
// It saves pictures in test-results/layout-screens for sitting C to set beside 68-E1 and 68-E2; not compared pixel by
// pixel. Every name is invented (hard rule 2).
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

type Scheme = 'light' | 'dark';

/** Creation in the creation world, walked to the stone kin's Background step (the steps before it decided later). */
async function backgroundStep(page: Page, width: number, height: number, scheme: Scheme) {
  if (scheme === 'dark') await page.addInitScript(() => localStorage.setItem('grimoire.theme', 'dark'));
  await page.setViewportSize({ width, height });
  await page.goto('/layout.html?as=new&creation=full&powers=1');
  const h1 = page.getByRole('heading', { level: 1 }).first();
  const next = () => page.getByRole('button', { name: 'Next', exact: true }).click();
  const later = () => page.getByRole('button', { name: 'Decide later', exact: true }).click();
  await page.getByRole('button', { name: /The Fen Census/ }).click();
  await page.getByRole('button', { name: 'Create your character' }).click();
  await page.getByRole('button', { name: /^Guided/ }).click();
  await page.getByRole('checkbox', { name: 'Pick Kindred, then calling' }).click();
  await next();
  await page.getByLabel('Wit', { exact: true }).fill('10');
  await page.getByLabel('Lore', { exact: true }).fill('13');
  await next();
  await page.getByRole('checkbox', { name: 'Pick Stone kin' }).click();
  await expect(h1).toHaveText('Class');
  await page.getByRole('checkbox', { name: 'Pick Reed Witch' }).click();
  await expect(h1).toHaveText('Patron');
  await later();
  await expect(h1).toHaveText('Adjust scores');
  await next();
  await expect(h1).toHaveText('Who they are');
  await page.getByLabel('Name', { exact: true }).fill('Wren');
  await page.getByRole('checkbox').first().click();
  await next();
  await expect(h1).toHaveText('First spells');
  await later();
  await expect(h1).toHaveText('Gear');
  await later();
  await expect(h1).toHaveText('Languages');
  await page.getByRole('checkbox').first().click();
  await next();
  await expect(h1).toHaveText('Weapon skills');
  await later();
  await expect(h1).toHaveText('Stone kin backgrounds');
  // The walk's toasts gone, so the pictures show the entry alone.
  await expect(page.locator('.toast')).toHaveCount(0, { timeout: 15_000 });
}

/** The pop-up once its opening has come to rest. */
async function settled(dialog: Locator) {
  await expect(dialog).toBeVisible();
  await dialog.evaluate(() => document.fonts.ready);
  await dialog.evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)));
}

/** Whether a tap 21.5 px above, below, left and right of the link's middle lands on it (a 44 px box). */
async function tapArea(link: Locator): Promise<boolean[]> {
  return link.evaluate((el) => {
    const box = el.getBoundingClientRect();
    const [x, y] = [box.left + box.width / 2, box.top + box.height / 2];
    return [
      [x, y - 21.5],
      [x, y + 21.5],
      [x - 21.5, y],
      [x + 21.5, y],
    ].map(([px, py]) => {
      const hit = document.elementFromPoint(px!, py!);
      return !!hit && (hit === el || el.contains(hit));
    });
  });
}

for (const size of [
  { name: 'tablet', width: 1180, height: 820, frame: '68-E1' },
  { name: 'phone', width: 375, height: 812, frame: '68-E2' },
] as const) {
  for (const scheme of ['light', 'dark'] as const) {
    // Purpose: the entry lists its powers under Powers after Rules, Casts opens the spell's entry and comes back, and
    // the screen passes the layout and accessibility checks (frames 68-E1, 68-E2).
    test(`a trait's powers at the pick step (${size.name} ${size.width}, ${scheme})`, async ({ page }) => {
      await backgroundStep(page, size.width, size.height, scheme);
      // The pick row is unchanged: its blurb, no power.
      const row = page.getByRole('button', { name: /^1–2: Causeway mason/ });
      const whole = page.locator('.pick-row', { has: row });
      await expect(whole).toContainText('Lays stone where the bog allows.');
      await expect(whole).not.toContainText('Set stone');
      await row.click();
      const entry = page.getByRole('dialog', { name: 'Causeway mason' });
      await settled(entry);
      await expect(entry.locator('.book-label')).toHaveText(['Roll', 'In short', 'Rules', 'Powers']);
      const lines = entry.locator('.trait-powers__line');
      await expect(lines).toHaveText(['Set stone, 1 use a day', 'Mason’s glimmer, 1 use a day. Casts Glimmer']);
      // Each power on its own line, under the label.
      const [label, first, second] = await Promise.all([entry.locator('.book-label', { hasText: 'Powers' }).boundingBox(), lines.nth(0).boundingBox(), lines.nth(1).boundingBox()]);
      expect(first!.y).toBeGreaterThanOrEqual(label!.y + label!.height - 1);
      expect(second!.y).toBeGreaterThan(first!.y);
      const link = entry.getByRole('link', { name: 'Glimmer' });
      expect(await tapArea(link)).toEqual([true, true, true, true]);
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page)).toEqual([]);
      await page.screenshot({ path: `test-results/layout-screens/${size.frame}-trait-powers-${size.width}-${scheme}.png` });
      await link.click();
      const spell = page.getByRole('dialog', { name: 'Glimmer' });
      await settled(spell);
      expect(await layoutProblems(page)).toEqual([]);
      await spell.getByRole('button', { name: 'Back to Causeway mason' }).click();
      await settled(page.getByRole('dialog', { name: 'Causeway mason' }));
    });
  }
}
