// Fewer toasts on the GM's Rules tab (#1341, Fewer toasts 7e; page 92 part 2, frame 92-8, table 92-T,
// ⚑ 10 and ⚑ 11; tablet frames approved 2026-12-17, phone frames Claude's), in a real browser on the Rules tab of The
// Drowned Marches, River Rules' rules open.
// Purposes:
//   An app rule saved ("Charged items can be recharged") shows no toast, and the quiet "Saved" stands beside the
//   "Rules for this campaign" heading, on one line with it at a tablet, never off the screen at 375 px (⚑ 11).
//   Reset to the books' defaults keeps its toast with Undo; once at the defaults, a second Reset says why in the pop-up
//   from the Reset button, not in a toast, and the pop-up stays on the screen (92-8, ⚑ 10).
//   Nothing scrolls sideways and axe finds no serious problem, in light and dark, at 1180 × 820 and 375 px. Each run
//   saves a named picture into layout-screens, for the built screen beside the approved one.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';
import { openTab } from './playerTabs.ts';

async function openRulesTab(page: Page) {
  await page.goto('/layout.html?as=gm');
  await page.getByRole('button', { name: /The Drowned Marches/ }).click();
  await openTab(page, 'Rules');
  const head = page.getByRole('button', { name: /^Optional rules: River Rules/ });
  await head.scrollIntoViewIfNeeded();
  if ((await head.getAttribute('aria-expanded')) !== 'true') await head.click();
  await expect(page.getByRole('switch', { name: 'Lanterns need oil' })).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

for (const size of [
  { name: 'tablet', width: 1180, height: 820 },
  { name: 'phone', width: 375, height: 812 },
]) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`Rules tab: fewer toasts (${size.width} px, ${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme });

      test('an app rule saved: no toast, the quiet "Saved" beside the heading', async ({ page }) => {
        await openRulesTab(page);
        const items = page.getByRole('button', { name: /^Items and treasure/ });
        await items.scrollIntoViewIfNeeded();
        if ((await items.getAttribute('aria-expanded')) !== 'true') await items.click();
        const rule = page.getByRole('group', { name: 'Charged items can be recharged' });
        const yes = rule.getByRole('button', { name: 'Yes' });
        const choice = (await yes.getAttribute('aria-pressed')) === 'true' ? rule.getByRole('button', { name: 'No' }) : yes;
        await choice.click();
        await expect(choice).toHaveAttribute('aria-pressed', 'true');
        // Rules for this campaign's heading (an h3); Setting rules has its own beside its h2 (⚑ 11).
        const saved = page.locator('.quiet-saved__head:has(> h3) .quiet-saved');
        await expect(saved).toHaveText('Saved');
        await expect(page.locator('.toast')).toHaveCount(0);
        const m = await saved.evaluate((el) => {
          const own = el.getBoundingClientRect();
          const heading = el.closest('.quiet-saved__head')!.querySelector('h3')!.getBoundingClientRect();
          return { right: own.right, sameLine: own.left >= heading.right && own.top < heading.bottom };
        });
        expect(m.right).toBeLessThanOrEqual(size.width);
        if (size.name === 'tablet') expect(m.sameLine, 'Saved on the heading\'s line').toBe(true);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
        const head = page.locator('.quiet-saved__head:has(> h3)');
        await head.scrollIntoViewIfNeeded();
        await page.locator('.campaign-rules__screen').screenshot({ path: `test-results/layout-screens/1341-rules-saved-${size.width}-${scheme}.png` });
      });

      test("Reset with nothing to reset: the pop-up from its button, no toast", async ({ page }) => {
        await openRulesTab(page);
        const reset = page.getByRole('button', { name: "Reset to the books' defaults" });
        await reset.scrollIntoViewIfNeeded();
        // The Drowned Marches has a River Rules rule changed: the first Reset asks (a rule that warns), then keeps its
        // toast with Undo (what it moves is out of sight). Once that toast has gone, nothing is left to reset.
        await reset.click();
        await page.getByRole('dialog', { name: "Reset to the books' defaults?" }).getByRole('button', { name: 'Reset', exact: true }).click();
        await expect(page.locator('.toast').getByRole('button', { name: 'Undo' })).toBeVisible();
        await expect(page.locator('.toast')).toHaveCount(0, { timeout: 15_000 });
        await reset.click();
        const tip = page.locator('.button-tip');
        await expect(tip).toContainText("The optional rules are at the books' defaults already.");
        await expect(page.locator('.toast')).toHaveCount(0);
        const box = (await tip.boundingBox())!;
        expect(box.x).toBeGreaterThanOrEqual(0);
        expect(box.x + box.width).toBeLessThanOrEqual(size.width);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
        await page.screenshot({ path: `test-results/layout-screens/1341-rules-reset-tip-${size.width}-${scheme}.png` });
      });
    });
  }
}
