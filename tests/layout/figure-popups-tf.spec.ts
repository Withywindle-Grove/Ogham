// Two of the figure pop-ups ruled on 2026-11-19 (plan test-feedback-2026-11-19 rows C12 and C4; mockup december/26,
// approved 2026-11-19 with fixes, frames M2c, M2d, M2e), on the shared P1-like character (layout.html?as=player&p1=1,
// Brannoch Fenward, a level 3 Lantern Warden; src/testing/layoutP1Character.ts), in a real browser on a phone (375 px)
// and a tablet held sideways (1180 px), in light and dark. Purposes, in plain words:
//   1. A skill's page (Hark) in the new Player tab's Skills book (99-P8; #1838) has one line on the roll: "Succeeds on a
//      6+," in bold, then the d6's glyph and "roll 1d6" in the regular weight, the glyph on the same line as the bold
//      lead (a wrap comes after the die, M2d case 5) and no taller than the line; nothing in the book runs past the
//      screen and nothing is under 14 px (tfs-1).
//   2. The Level pop-up of today's page shows no number in bold under its title and none in its head: its first line is
//      its sentence, "Level 3 Lantern Warden." (tfb-3). It goes with #1850: the level tile opens Experience (ptb-26).
//   3. A skill written "2-in-6" (Forage) has the same line on its low faces, "Succeeds on 1–2,"; an activity rolled on
//      such a skill counts a bonus in the chance, never in the roll (#1891; its form is M2c's, its words new).
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { layoutProblems } from './checks.ts';

async function openPlayer(page: Page, width: number, height: number, scheme: 'light' | 'dark', p1 = '1') {
  await page.emulateMedia({ colorScheme: scheme });
  await page.setViewportSize({ width, height });
  await page.goto(`/layout.html?as=player&p1=${p1}`);
  await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
  await expect(page.getByRole('region', { name: 'Vitals' })).toBeVisible();
  await expect(page.getByText('Opening…')).toHaveCount(0);
  await page.evaluate(() => document.fonts.ready);
}

/** A skill's page in the new Player tab's Skills book (Character, Skills). */
async function openSkill(page: Page, width: number, height: number, scheme: 'light' | 'dark', p1: string, skill: string) {
  await openPlayer(page, width, height, scheme, `${p1}&new=player`);
  await page.getByRole('button', { name: 'Character', exact: true }).click();
  await page.getByRole('button', { name: 'Skills', exact: true }).click();
  const book = page.getByRole('dialog', { name: 'Skills', exact: true });
  await book.getByRole('button', { name: skill, exact: true }).click();
  await expect(book.getByRole('heading', { name: skill, exact: true })).toBeVisible();
  return book;
}

for (const size of [
  { name: 'phone', width: 375, height: 812 },
  { name: 'tablet held sideways', width: 1180, height: 820 },
] as const) {
  for (const scheme of ['light', 'dark'] as const) {
    test(`a "2-in-6" skill's page names the low faces, in the same line (${size.name}, ${scheme})`, async ({ page }) => {
      const dialog = await openSkill(page, size.width, size.height, scheme, 'skills', 'Forage');
      await expect(dialog.locator('.book-page__chance')).toHaveText('33% or lower');
      const top = dialog.locator('.skill-roll');
      await expect(top).toHaveText('Succeeds on 1–2, roll 1d6');
      await expect(top.locator('strong')).toHaveText('Succeeds on 1–2,');
      await expect(top.locator('.skill-roll__lead .die-glyph')).toHaveAttribute('data-die', '6');
      expect(await layoutProblems(page)).toEqual([]);
      await dialog.screenshot({ path: `test-results/layout-screens/low-faces-skill-${size.width}-${scheme}.png` });
    });

    // The scene's activity (src/testing/stepperLimitScenes.tsx, `roll`): Hear noise at 2-in-6, a Lantern Warden's +1
    // that always holds and a whole day's that holds only at times.
    test(`an activity's roll line counts a bonus in the chance (${size.name}, ${scheme})`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme });
      await page.setViewportSize({ width: size.width, height: size.height });
      await page.goto('/layout.html?stepperLimit=roll');
      await page.getByRole('button', { name: 'Listen at the sluice' }).click();
      const dialog = page.getByRole('dialog', { name: 'Listen at the sluice' });
      await expect(dialog.getByText('Roll Hear noise (2-in-6), Succeeds on 1–3, 3 in 6')).toBeVisible();
      await expect(dialog.getByRole('list', { name: 'Modifiers' }).getByRole('listitem')).toHaveText([
        '+1 to the chance, a whole day at it, the rules, then succeeds on 1–4',
        '+1 to the chance, a Lantern Warden in the party',
      ]);
      await page.evaluate(() => document.fonts.ready);
      expect(await layoutProblems(page)).toEqual([]);
      await dialog.screenshot({ path: `test-results/layout-screens/low-faces-activity-${size.width}-${scheme}.png` });
    });

    test(`a skill's page has one line on the roll, bold lead and the glyph with "roll 1d6" (${size.name}, ${scheme})`, async ({ page }) => {
      const dialog = await openSkill(page, size.width, size.height, scheme, '1', 'Hark');
      const top = dialog.locator('.skill-roll');
      await expect(top).toHaveText('Succeeds on a 6+, roll 1d6');
      await expect(dialog.getByText(/Base chance for everyone|is better|counts:/)).toHaveCount(0);
      const parts = await top.evaluate((el) => {
        const strong = el.querySelector('strong')!;
        const lead = strong.getBoundingClientRect();
        const glyph = el.querySelector('.skill-roll__lead .die-glyph')!.getBoundingClientRect();
        const words = getComputedStyle(el);
        return {
          lead: Number(getComputedStyle(strong).fontWeight),
          rest: Number(words.fontWeight),
          // The glyph stays with the bold lead (the line wraps after the die, M2d case 5): its middle inside the
          // lead's line box.
          glyphMiddle: glyph.top + glyph.height / 2,
          leadTop: lead.top,
          leadBottom: lead.bottom,
          glyphHeight: glyph.height,
          fontSize: parseFloat(words.fontSize),
          lineHeight: parseFloat(words.lineHeight) || parseFloat(words.fontSize) * 1.5,
        };
      });
      expect(parts.lead).toBeGreaterThanOrEqual(600);
      expect(parts.rest).toBeLessThan(600);
      expect(parts.glyphMiddle).toBeGreaterThanOrEqual(parts.leadTop - 1);
      expect(parts.glyphMiddle).toBeLessThanOrEqual(parts.leadBottom + 1);
      expect(parts.glyphHeight).toBeLessThanOrEqual(parts.lineHeight + 1);
      expect(parts.fontSize).toBeGreaterThanOrEqual(14);
      expect(await layoutProblems(page)).toEqual([]);
      await dialog.screenshot({ path: `test-results/layout-screens/tf-c12-skill-${size.width}-${scheme}.png` });
    });

    test(`the Level pop-up starts with its sentence and repeats no number (${size.name}, ${scheme})`, async ({ page }) => {
      await openPlayer(page, size.width, size.height, scheme);
      const level = page.locator('.list-row').filter({ hasText: /^Lantern Warden, level 3/ });
      await level.scrollIntoViewIfNeeded();
      await level.click();
      const dialog = page.getByRole('dialog', { name: 'Level' });
      await expect(dialog).toBeVisible();
      await expect(dialog.locator('.breakdown-sheet__figure')).toHaveCount(0);
      await expect(dialog.locator('.dialog__figure')).toHaveCount(0);
      await expect(dialog.locator('p.reading').first()).toHaveText('Level 3 Lantern Warden.');
      expect(await layoutProblems(page)).toEqual([]);
      await dialog.screenshot({ path: `test-results/layout-screens/tf-c4-level-${size.width}-${scheme}.png` });
    });
  }
}
