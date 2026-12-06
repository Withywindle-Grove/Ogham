// The GM's approval card names the spell list the player picked from the class's choice (cl-18, a5-6; the card's line
// has no frame and is approved from these pictures at sitting C, cl-10), in a real browser on a phone (375 px) and a
// tablet held sideways (1180 px), in light and dark. Purpose, in plain words:
//   Tam, a Reed Witch whose class offers two lists, waits for the GM with the long-named list picked: the card's first
//   section, Who they are, reads "Spell list: <list>" as a plain line with no control of its own; the long name wraps,
//   nothing runs past the screen, nothing is under 14 px, and it passes the accessibility check.
import { expect } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

const LONG = 'Lamp lore of the Lantern Wardens’ Long Night, as the zine’s last issue writes it';

for (const size of [
  { name: 'phone', width: 375, height: 812 },
  { name: 'tablet held sideways', width: 1180, height: 820 },
] as const) {
  for (const scheme of ['light', 'dark'] as const) {
    test(`The GM's approval card: the picked spell list in Who they are (${size.name}, ${scheme})`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme });
      await page.setViewportSize({ width: size.width, height: size.height });
      await page.goto('/layout.html?as=gm&gmWaiting=1&spelllist=1');
      await page.getByRole('button', { name: /The Fen Reckoning/ }).click();
      await page.getByRole('navigation', { name: 'Campaign sections' }).getByRole('button', { name: /^Players/ }).click();
      const card = page.locator('.gm__approval', { hasText: 'New character waiting: Tam' });
      await expect(card).toBeVisible();

      const first = card.locator('.review__section').first();
      await expect(first.locator('.review__title')).toHaveText('Who they are');
      const line = first.locator('.review__line', { hasText: 'Spell list:' });
      await expect(line).toHaveText(`Spell list: ${LONG}`);
      await expect(first.locator('button, a, input')).toHaveCount(0);

      expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
      expect(await line.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
      expect(await card.evaluate((el) => Math.min(...[...el.querySelectorAll('*')].filter((e) => e.textContent?.trim() && !e.children.length).map((e) => parseFloat(getComputedStyle(e).fontSize))))).toBeGreaterThanOrEqual(14);
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page)).toEqual([]);
      await first.scrollIntoViewIfNeeded();
      await card.screenshot({ path: `test-results/layout-screens/gm-card-spell-list-${size.width}-${scheme}.png` });
    });
  }
}
