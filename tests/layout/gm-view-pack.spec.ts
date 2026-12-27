// The Pack in the GM's view as the player (page 32, M3g, M3g2, approved 2026-11-21; row C15e of
// plans/test-feedback-2026-11-19.md), in a real browser on a phone (375 px) and a tablet held sideways (1180 px), in
// light and dark. Purposes, in plain words:
//   1. On Wren's Pack in the view, the wand with a hidden count reads as the player's row: nothing of the count.
//   2. The ring with a long hidden curse opens the player's sheet plus the GM's line, at body size (16 px), with the
//      closed eye, and its eye rows (MG-5, 85-F2) above Give, each eye at least 44 px. No sideways scrolling, no
//      text under 14 px, no small targets, no serious accessibility problem.
//   3. A tap on the curse's eye opens it in place, the sheet staying (the Reveal pop-up is gone with MG-5; the eye
//      rows' own checks: k22-reveal.spec.ts).
//   4. The cursed sword (M3g2) names only what Sam can't see (audit fix 6): Sam's copy shows its "Bonus −1", so
//      the line reads "Cursed." (its lead-in gone: fxl-2, ⚑ 7 B; a capital first letter, SB-7), under the sword's
//      details (audit fix 7), with the curse's eye row.
//   5. An eye tapped from the keyboard keeps focus, and reads its new state (audit fix 3a, MG-5).
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';
import { openTab } from './playerTabs.ts';

async function openPack(page: Page, width: number, height: number, scheme: 'light' | 'dark') {
  await page.emulateMedia({ colorScheme: scheme });
  await page.setViewportSize({ width, height });
  await page.goto('/layout.html?as=gm&new=pack&viewPack=1');
  await page.getByRole('button', { name: /The Drowned Marches/ }).click();
  await openTab(page, 'Players');
  await page.getByRole('button', { name: "Open Wren of the Lantern Wardens’ pack" }).click();
  await expect(page.getByRole('note')).toBeVisible();
}

for (const size of [
  { name: 'phone', width: 375, height: 812 },
  { name: 'tablet held sideways', width: 1180, height: 820 },
] as const) {
  for (const scheme of ['light', 'dark'] as const) {
    test(`the Pack in the view: the player's rows, the GM's line and the eye rows (${size.name}, ${scheme})`, async ({ page }) => {
      await openPack(page, size.width, size.height, scheme);
      const wand = page.getByRole('button', { name: /^Glow wand/ });
      await expect(wand).toBeVisible();
      expect(await wand.textContent()).not.toMatch(/hidden|999|998/);

      await page.getByRole('button', { name: /^Mooring ring/ }).click();
      const sheet = page.getByRole('dialog', { name: 'Mooring ring' });
      const line = sheet.locator('.gm-line');
      await expect(line).toContainText('Cursed, Whoever wears it');
      await expect(line).not.toContainText('Only you see this');
      expect(await line.evaluate((el) => getComputedStyle(el).fontSize)).toBe('16px');
      await expect(line.locator('svg')).toHaveCount(1);
      // After the item's own words (M3g2; audit fix 7).
      expect(await sheet.evaluate((el) => !!(el.querySelector('.item-popup__line')!.compareDocumentPosition(el.querySelector('.gm-line')!) & Node.DOCUMENT_POSITION_FOLLOWING))).toBe(true);
      // The eye rows stand above Give, at the foot (MG-5; 100-P5).
      const order = await sheet.evaluate((el) => {
        const all = [...el.querySelectorAll('button')];
        return { eye: all.findIndex((b) => b.getAttribute('role') === 'switch'), give: all.findIndex((b) => b.textContent?.trim() === 'Give') };
      });
      expect(order.eye).toBeGreaterThanOrEqual(0);
      expect(order.eye).toBeLessThan(order.give);
      const curse = sheet.getByRole('switch', { name: 'Shown to players: Curse' });
      expect((await curse.boundingBox())!.height).toBeGreaterThanOrEqual(44);
      await page.screenshot({ path: `test-results/layout-screens/gm-view-pack-ring-${size.width}-${scheme}.png`, fullPage: true });
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page)).toEqual([]);

      // A tap opens the eye in place; the player's sheet stays.
      await curse.click();
      await expect(curse).toHaveAttribute('aria-checked', 'true');
      await expect(page.getByRole('dialog', { name: 'Mooring ring' })).toBeVisible();
      expect(await layoutProblems(page)).toEqual([]);
    });

    test(`an eye tapped from the keyboard keeps focus (${size.name}, ${scheme})`, async ({ page }) => {
      await openPack(page, size.width, size.height, scheme);
      await page.getByRole('button', { name: /^Mooring ring/ }).click();
      const curse = page.getByRole('dialog', { name: 'Mooring ring' }).getByRole('switch', { name: 'Shown to players: Curse' });
      await curse.focus();
      await page.keyboard.press('Enter');
      await expect(curse).toHaveAttribute('aria-checked', 'true');
      await expect(curse).toBeFocused();
      await expect(page.getByRole('dialog', { name: 'Mooring ring' })).toBeVisible();
    });

    test(`the cursed sword's GM line, in M3g2's words (${size.name}, ${scheme})`, async ({ page }) => {
      await openPack(page, size.width, size.height, scheme);
      await page.getByRole('button', { name: /^Old bronze sword/ }).click();
      const sheet = page.getByRole('dialog', { name: 'Old bronze sword' });
      // Sam's copy shows its bonus, in the one reader's words since FX2-8 (#749, frame 72-B4): "Bonus −1".
      await expect(sheet.locator('.item-popup__line').filter({ hasText: /^Bonus −1$/ })).toBeVisible();
      await expect(sheet.locator('.gm-line')).toHaveText('Cursed.');
      await expect(sheet.getByRole('switch', { name: 'Shown to players: That it’s cursed' })).toBeVisible();
      await page.screenshot({ path: `test-results/layout-screens/gm-view-pack-sword-${size.width}-${scheme}.png`, fullPage: true });
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page)).toEqual([]);
    });
  }
}
