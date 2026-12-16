// FX2-12 (#753 review): Prepare with nothing chosen, frame 72-P6 (page 72,
// docs/design/mockups/december/72-fixes-loop-2-sitting-a.html), with its line as built: "Level 1, 3 a day. None chosen",
// not the frame's "0 of 3 prepared" (#753 review, Francis 7 Dec 2026: A; docs/09-new/fx2-753-prepare-list.md).
// Purposes, each a plain sentence:
//   1. 72-P6, at 375 px, light and dark: a caster choosing from the whole list with nothing chosen reads the level line
//      "… None chosen", sees every spell as its own row with no name bold, and nothing runs past the screen.
//   2. 72-C2, at every size: the pop-up − at 0 opens has no serious accessibility problem while it is open (the #753
//      review's nit: prepareList.spec.ts checked only its layout).
// The world is layout.html's ?magic=1&prepareList=none or =long. Named pictures go to test-results/layout-screens.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { openTab } from './playerTabs.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';
import { wrapProblems } from './wrapChecks.ts';

const SIZES = [
  { name: 'tablet', width: 1180, height: 820 },
  { name: 'pc', width: 1440, height: 900 },
  { name: 'phone', width: 375, height: 812 },
] as const;
const PHONE = SIZES[2];
const SCHEMES = ['light', 'dark'] as const;

async function openPrepare(page: Page, list: 'none' | 'long', size: (typeof SIZES)[number], scheme: 'light' | 'dark') {
  if (scheme === 'dark') await page.addInitScript(() => localStorage.setItem('grimoire.theme', 'dark'));
  await page.setViewportSize({ width: size.width, height: size.height });
  await page.goto(`/layout.html?as=player&magic=1&prepareList=${list}`);
  await page.getByRole('button', { name: /The Drowned Marches/ }).click();
  await openTab(page, 'Magic');
  await page.getByRole('button', { name: /^(Memorise|Pray)$/ }).click();
  const prepare = page.getByRole('dialog', { name: 'Prepare' });
  await expect(prepare.getByText(/^For Wren of the Lantern Wardens’ next rest\./)).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  return prepare;
}

for (const scheme of SCHEMES) {
  test(`1. nothing chosen: "None chosen", every spell a row, none bold (72-P6, phone, ${scheme})`, async ({ page }) => {
    const prepare = await openPrepare(page, 'none', PHONE, scheme);
    const level = prepare.locator('section.spell-level').filter({ has: page.getByRole('group', { name: 'Glimmer' }) });
    await expect(level.locator('.spell-level__title')).toHaveText('Level 1, 3 a day. None chosen');
    await expect(prepare.getByText(/ of \d+ prepared/)).toHaveCount(0);
    const rows = level.locator('.list-row--control');
    expect(await rows.count()).toBeGreaterThan(1);
    await expect(level.locator('.prepare__chosen')).toHaveCount(0);
    for (const weight of await rows.locator('.list-row__title').evaluateAll((els) => els.map((el) => Number(getComputedStyle(el).fontWeight)))) {
      expect(weight, 'no spell name is bold with nothing chosen').toBeLessThan(700);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(PHONE.width);
    expect(await layoutProblems(page)).toEqual([]);
    expect(await wrapProblems(page)).toEqual([]);
    expect(await accessibilityProblems(page, '.dialog--full')).toEqual([]);
    await page.screenshot({ path: `test-results/layout-screens/72-P6-prepare-none-chosen-phone-${scheme}.png` });
  });

  for (const size of SIZES) {
    test(`2. the pop-up − at 0 opens has no accessibility problem (72-C2, ${size.name}, ${scheme})`, async ({ page }) => {
      const prepare = await openPrepare(page, 'long', size, scheme);
      await prepare.getByRole('button', { name: 'Less Mire grip' }).click();
      const why = page.getByRole('dialog', { name: "Mire grip isn't chosen" });
      await expect(why).toBeVisible();
      expect(await accessibilityProblems(page)).toEqual([]);
    });
  }
}
