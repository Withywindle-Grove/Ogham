// FX2-8 (#749): the item's pop-up, as page 72 draws it (docs/design/mockups/december/72-fixes-loop-2-sitting-a.html,
// frames 72-B4, B5, B5b, B5c and P2, approved 2026-12-07), on Wren's Pack with `fx2item=1` (src/testing/layoutHarness.tsx),
// at 1180 × 820, the PC and 375, light and dark. Purposes, each a plain sentence:
//   1. 72-B4, P2, as page 100 draws them now (100-P7, #1875): the reed sling's pop-up reads its ammunition's count and
//      its damage, then its description, Cost, "Qualities" with each quality written out; no raw field (Category, Slot,
//      Blurb, Weapon tags); then Move to, Give and Drop. The weight is on its row.
//   2. 72-B5, B5b, B5c: the coat, the lantern and the brooch each read their kind's own lines.
//   3. The messy case: a 45-letter spear with seven qualities, three with no words, stays inside the screen; its name
//      wraps in the head; 999 herons and 999 coins fit.
//   4. Everywhere: nothing runs past the screen, no target under 44 px, no serious accessibility problem.
// Named pictures go to test-results/layout-screens for sitting C.
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { openTab } from './playerTabs.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

const SIZES = [
  { name: 'tablet', width: 1180, height: 820 },
  { name: 'pc', width: 1440, height: 900 },
  { name: 'phone', width: 375, height: 812 },
] as const;
const SCHEMES = ['light', 'dark'] as const;
const SPEAR = 'The long hooked eel-spear of the drowned ferry';

async function openItem(page: Page, name: string, size: (typeof SIZES)[number], scheme: 'light' | 'dark'): Promise<Locator> {
  await page.emulateMedia({ colorScheme: scheme });
  await page.setViewportSize({ width: size.width, height: size.height });
  await page.goto('/layout.html?as=player&new=pack&fx2item=1');
  await page.getByRole('button', { name: /The Drowned Marches/ }).click();
  await openTab(page, 'Pack');
  await expect(page.getByRole('heading', { name: 'Wren of the Lantern Wardens’ pack' })).toBeAttached();
  await page.getByRole('button', { name: new RegExp(`^${name}`) }).first().click();
  const sheet = page.getByRole('dialog', { name });
  await expect(sheet).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  return sheet;
}

/** The pop-up's labelled lines and its qualities, in order. */
const linesOf = (sheet: Locator) => sheet.locator('.book-line, .item-popup__qualities > li').evaluateAll((ls) => ls.map((l) => (l.textContent ?? '').replace(/\s+/g, ' ').trim()));

const RAW = /Category|Slot|Blurb|Weapon tags|Weight \(coins\)|Damage and use/;

for (const size of SIZES) {
  const weaponFrame = size.name === 'phone' ? '72-P2' : '72-B4';
  for (const scheme of SCHEMES) {
    test(`${weaponFrame}: the weapon's pop-up reads its fields in words, every quality in full (${size.name}, ${scheme})`, async ({ page }) => {
      const sheet = await openItem(page, 'Reed sling', size, scheme);
      await expect(sheet).toContainText('A cord of twisted reed and a leather cup');
      expect(await linesOf(sheet)).toEqual([
        'Cost 3 herons',
        'Qualities Missile (30/60/90), Blunt, Quiet, Snag',
        'Missile. 30/60/90. Close: +1 to hit. Far: −2 to hit.',
        'Blunt. Strikes without an edge.',
        'Quiet. Makes no sound.',
        'Snag. Catches in brush.',
      ]);
      // The damage and what is left stand over the words (100-P7).
      await expect(sheet.locator('.item-popup__figure')).toHaveText('d3 damage');
      await expect(sheet.locator('.thing-popup__left')).toHaveText('12 sling stones');
      await expect(sheet).not.toContainText(RAW);
      await expect(sheet.getByRole('group', { name: 'Move Reed sling to' })).toBeVisible();
      for (const name of ['Give Reed sling', 'Drop Reed sling']) await expect(sheet.getByRole('button', { name })).toBeVisible();
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page, '[role="dialog"]')).toEqual([]);
      await page.screenshot({ path: `test-results/layout-screens/${weaponFrame}-item-weapon-${size.name}-${scheme}.png` });
    });

    // On the new page the weight stands on the thing's row and its icon says its type (100-P1), so neither is a line here.
    for (const [frame, name, lines] of [
      ['72-B5', 'Reed-plate coat', ['Armour Light', 'Armour class 13', 'Cost 30 herons', 'Floats. Worn in water, it keeps its wearer up.']],
      ['72-B5b', 'Storm lantern', ['Burns 4 turns a refill of oil', 'Cost 10 herons']],
      ['72-B5c', 'Silver heron brooch', ['Value 40 herons']],
    ] as const) {
      test(`${frame}: ${name} reads its kind's own lines (${size.name}, ${scheme})`, async ({ page }) => {
        const sheet = await openItem(page, name, size, scheme);
        expect(await linesOf(sheet)).toEqual(lines);
        await expect(sheet).not.toContainText(RAW);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page, '[role="dialog"]')).toEqual([]);
        await page.screenshot({ path: `test-results/layout-screens/${frame}-item-${name.toLowerCase().replace(/\W+/g, '-')}-${size.name}-${scheme}.png` });
      });
    }

    // Purpose (B23): the rules browser still shows an item as the pack writes it (fxl-5's rows, Category among them),
    // unchanged by FX2-8; its picture goes to sitting C.
    test(`B23: the rules browser's item is unchanged (${size.name}, ${scheme})`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme });
      await page.setViewportSize({ width: size.width, height: size.height });
      await page.goto('/layout.html?as=player&fx2item=1');
      await page.getByRole('button', { name: /The Drowned Marches/ }).click();
      await page.locator('.top-row').getByRole('button', { name: 'Menu' }).click();
      await page.getByRole('button', { name: 'Setting rules' }).click();
      await page.getByText(/^Items: /).click();
      await page.getByRole('button', { name: /^Eel trap/ }).click();
      const lines = page.locator('.rules-browser__lines').first();
      await expect(lines).toContainText('Category');
      await expect(page.locator('.item-fields')).toHaveCount(0);
      await page.evaluate(() => document.fonts.ready);
      await page.screenshot({ path: `test-results/layout-screens/B23-rules-browser-item-${size.name}-${scheme}.png` });
    });

    test(`the messy case: a 45-letter spear with seven qualities stays inside the screen (${size.name}, ${scheme})`, async ({ page }) => {
      const sheet = await openItem(page, SPEAR, size, scheme);
      const lines = await linesOf(sheet);
      // Every quality by name, the ones with words in full below; two-handed among them.
      expect(lines.slice(0, 2)).toEqual(['Cost 999 herons', 'Qualities Melee, Snag, Blunt, Hooked, Reach of the long pole, Slow, two-handed']);
      expect(lines).toContain('Melee. Used hand to hand.');
      await expect(sheet.locator('.item-popup__figure')).toHaveText('d10 damage');
      const spill = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(spill).toBeLessThanOrEqual(0);
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page, '[role="dialog"]')).toEqual([]);
      await page.screenshot({ path: `test-results/layout-screens/fx2-item-messy-${size.name}-${scheme}.png` });
    });
  }
}
