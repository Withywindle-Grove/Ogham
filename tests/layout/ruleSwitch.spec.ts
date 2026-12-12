// A two-state optional rule is the bare Switch beside its ⓘ (sp-14, ticket #323; mockup december/56, frames 56-1,
// 56-3 and 56-6, approved 2026-11-30), in a real browser on the GM's Rules tab and on set-up step 3, River Rules'
// rules open: "Lanterns need oil" (Yes / No), "Ferry tolls by the hour" (Yes / No, run by hand) and "Armour class"
// (two named ways, which keeps its segments).
// Purposes:
//   Each on/off rule shows one Switch, read with its row's name, a 44 px target at least 8 px from every other target
//   (its ⓘ, the "Run by hand ›" link, the next row's Switch), at the row's right on a tablet and on a phone alike
//   (56-6: only buttons drop under the words); the two named ways keep their segments; nothing scrolls sideways and
//   axe finds no serious problem, in light and dark, at 1180 × 820 and 375 px. Each run saves a named picture of the
//   rules into layout-screens, for the built screen beside the approved one.
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';
import { openTab } from './playerTabs.ts';

const SWITCHED = ['Lanterns need oil', 'Ferry tolls by the hour'];

async function openRulesTab(page: Page) {
  await page.goto('/layout.html?as=gm');
  await page.getByRole('button', { name: /The Drowned Marches/ }).click();
  await openTab(page, 'Rules');
  const head = page.getByRole('button', { name: /^Optional rules: River Rules/ });
  await head.scrollIntoViewIfNeeded();
  if ((await head.getAttribute('aria-expanded')) !== 'true') await head.click();
  await expect(page.getByRole('switch', { name: 'Lanterns need oil' })).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  return page.locator('.campaign-rules__group', { has: head });
}

async function openSetupStep(page: Page) {
  await page.goto('/layout.html?as=gm&library=1');
  await page.getByRole('button', { name: '+ Start a new campaign (as GM)' }).click();
  await page.getByLabel('Campaign name').fill('The Lantern Road');
  await page.getByRole('button', { name: 'Next: setting rules' }).click();
  await page.getByRole('checkbox', { name: 'Pick River Rules' }).click();
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  await expect(page.getByRole('switch', { name: 'Lanterns need oil' })).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  return page.locator('.rule-group', { has: page.getByRole('switch', { name: 'Lanterns need oil' }) });
}

async function checkSwitches(group: Locator, width: number) {
  for (const name of SWITCHED) {
    const toggle = group.getByRole('switch', { name });
    await toggle.scrollIntoViewIfNeeded();
    const m = await toggle.evaluate((el) => {
      // The gap between two boxes, 0 when they touch or overlap.
      const gap = (a: DOMRect, b: DOMRect) => Math.max(b.left - a.right, a.left - b.right, b.top - a.bottom, a.top - b.bottom, 0);
      const own = el.getBoundingClientRect();
      const row = el.closest('.rule-row')!;
      const text = row.querySelector('.rule-row__text')!.getBoundingClientRect();
      // Every other target near it: in its own row, and the Switches of the rows around it.
      const others = [...document.querySelectorAll('.rule-row button, .rule-row [role="switch"]')].filter((o) => o !== el && !el.contains(o) && !o.contains(el));
      const nearest = Math.min(...others.map((o) => gap(own, o.getBoundingClientRect())));
      return { width: own.width, height: own.height, right: own.right, rowRight: row.getBoundingClientRect().right, beside: own.left >= text.right - 0.5 && own.top < text.bottom, nearest };
    });
    expect(m.height, `${name}: 44 px tall`).toBeGreaterThanOrEqual(44);
    expect(m.width, `${name}: 44 px wide`).toBeGreaterThanOrEqual(44);
    expect(m.nearest, `${name}: 8 px from every other target`).toBeGreaterThanOrEqual(8);
    expect(m.beside, `${name}: at the right of its words, on their line`).toBe(true);
    expect(Math.abs(m.rowRight - m.right), `${name}: at the row's right edge`).toBeLessThanOrEqual(1);
    expect(m.right).toBeLessThanOrEqual(width);
    // Read with its row's name; no On / Off segments are left on the row.
    await expect(group.getByRole('group', { name: `Choose ${name}` })).toHaveCount(0);
  }
  // Two named ways keep their segments (C-2 A).
  await expect(group.getByRole('group', { name: 'Choose Armour class' })).toBeVisible();
  await expect(group.getByRole('switch', { name: 'Armour class' })).toHaveCount(0);
}

for (const size of [
  { name: 'tablet', width: 1180, height: 820 },
  { name: 'phone', width: 375, height: 812 },
]) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`a two-state rule is the Switch (${size.width} px, ${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme });

      test('the Rules tab: one Switch per on/off rule, 44 px, 8 px apart, at the right', async ({ page }) => {
        const group = await openRulesTab(page);
        await checkSwitches(group, size.width);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
        await group.scrollIntoViewIfNeeded();
        await group.screenshot({ path: `test-results/layout-screens/rule-switch-rules-tab-${size.width}-${scheme}.png` });
      });

      test('set-up step 3: the same rows', async ({ page }) => {
        const group = await openSetupStep(page);
        await checkSwitches(group, size.width);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
        await group.scrollIntoViewIfNeeded();
        await group.screenshot({ path: `test-results/layout-screens/rule-switch-setup-${size.width}-${scheme}.png` });
      });
    });
  }
}
