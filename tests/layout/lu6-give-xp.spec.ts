// LU6 (#829; the level-up loop; frames 75-G1, 75-G2, 75-P5 and 75-P6 of
// docs/design/mockups/december/75-level-up-loop-sitting-a.html, approved 2026-12-08): "Give XP or a level…" under the
// GM console's ⋯ (Time options), its pop-up with XP · A level, To, How much each and Why, and Give to with Party XP and
// the party's circles (`layout.html?as=gm&givexp=1`, src/testing/layoutHarness.tsx). Tablet 1180 × 820, the PC
// 1440 × 900 and a phone 375 × 812, light and dark; `givexp=messy`: long names and 99,999 XP.
// It saves pictures in test-results/layout-screens for sitting C to set beside the frames; not compared pixel by pixel.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

type Scheme = 'light' | 'dark';

const SIZES = [
  { name: 'tablet', width: 1180, height: 820 },
  { name: 'pc', width: 1440, height: 900 },
  { name: 'phone', width: 375, height: 812 },
] as const;

async function openGive(page: Page, width: number, height: number, scheme: Scheme, flag: '1' | 'messy' = '1') {
  if (scheme === 'dark') await page.addInitScript(() => localStorage.setItem('grimoire.theme', 'dark'));
  await page.setViewportSize({ width, height });
  await page.goto(`/layout.html?as=gm&givexp=${flag}`);
  await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).first().click();
  await page.getByRole('button', { name: 'Time options' }).click();
  await page.getByRole('button', { name: 'Give XP or a level…' }).click();
  const pop = page.getByRole('dialog', { name: 'Give XP or a level' });
  await expect(pop).toBeVisible();
  await expect(pop.getByText(/^Wren.*, Odo, Sister Hale/)).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  return pop;
}

const shot = (width: number) => (width === 375 ? '375' : String(width));

for (const size of SIZES) {
  for (const scheme of ['light', 'dark'] as const) {
    // Purpose (75-G1, P6): the pop-up as drawn: XP · A level, To with the chosen circles, How much each, Why, the line
    // on what happens and one accent naming what and how many; a sheet from the foot on a phone; 44 px targets.
    test(`Give XP or a level (${size.name} ${size.width}, ${scheme})`, async ({ page }) => {
      const pop = await openGive(page, size.width, size.height, scheme);
      await pop.getByLabel('How much each').fill('150');
      await pop.getByLabel('Why').fill('At the keep’s door');
      const give = pop.getByRole('button', { name: 'Give 150 XP to 3' });
      await expect(give).toBeVisible();
      expect(await page.locator('.dialog .button-primary').count()).toBe(1);
      for (const target of [give, pop.getByRole('button', { name: 'XP', exact: true }), pop.getByRole('button', { name: 'A level' }), pop.getByRole('button', { name: /^To/ })]) {
        expect((await target.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
      }
      // A sheet from the foot on a phone (75-P6): its box ends at the screen's foot, the full width.
      if (size.width < 700) {
        const box = await page.locator('.dialog').boundingBox();
        expect(Math.round((box?.y ?? 0) + (box?.height ?? 0))).toBe(size.height);
        expect(Math.round(box?.width ?? 0)).toBe(size.width);
      }
      await page.screenshot({ path: `test-results/layout-screens/75-G1-give-xp-${shot(size.width)}-${scheme}.png` });
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page)).toEqual([]);
    });

    // Purpose (75-G2, P5): Give to as drawn: Party XP with the sack first, the characters chosen, the hireling left out;
    // picking Party XP clears the people; Done goes back with "Party XP" in To.
    test(`Give to (${size.name} ${size.width}, ${scheme})`, async ({ page }) => {
      const pop = await openGive(page, size.width, size.height, scheme);
      await pop.getByRole('button', { name: /^To/ }).click();
      const to = page.getByRole('dialog', { name: 'Give to' });
      await expect(to).toBeVisible();
      await expect(to.getByRole('button', { name: /^Wren.*, Level 3$/ })).toHaveAttribute('aria-pressed', 'true');
      await expect(to.getByRole('button', { name: 'Pip, A hireling' })).toHaveAttribute('aria-pressed', 'false');
      for (const circle of await to.locator('.party-circle--toggle').all()) {
        expect((await circle.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
      }
      expect(await page.locator('.dialog .button-primary').count()).toBe(1);
      await page.screenshot({ path: `test-results/layout-screens/75-G2-give-to-${shot(size.width)}-${scheme}.png` });
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page)).toEqual([]);
      await to.getByRole('button', { name: 'Party XP, waits for safety' }).click();
      await expect(to.getByRole('button', { name: /^Wren.*, Level 3$/ })).toHaveAttribute('aria-pressed', 'false');
      await to.getByRole('button', { name: 'Done' }).click();
      await expect(page.getByRole('dialog', { name: 'Give XP or a level' }).getByText('Party XP', { exact: true })).toBeVisible();
    });

    // Purpose (hard rule 10, the SheetScope rule): A level stays tappable and opens its own pop-up over Give XP, in its
    // own form (the blocked-action pop-up's), whole on the screen, with none of Give XP's fields or buttons inside it.
    test(`A level says it comes with the level-up (${size.name} ${size.width}, ${scheme})`, async ({ page }) => {
      const pop = await openGive(page, size.width, size.height, scheme);
      await pop.getByRole('button', { name: 'A level' }).click();
      const why = page.getByRole('dialog', { name: 'A level comes with the level-up' });
      await expect(why).toBeVisible();
      await expect(why.getByText(/Giving a level arrives with the level-up screens/)).toBeVisible();
      await expect(why.getByRole('textbox')).toHaveCount(0);
      await expect(why.locator('.button-primary')).toHaveCount(0);
      const box = await why.boundingBox();
      expect((box?.y ?? -1) >= 0 && (box?.y ?? 0) + (box?.height ?? 0) <= size.height + 1).toBe(true);
      await page.screenshot({ path: `test-results/layout-screens/75-G1-a-level-later-${shot(size.width)}-${scheme}.png` });
      await expect(pop).toBeVisible();
      expect(await layoutProblems(page)).toEqual([]);
    });
  }

  // Purpose (messy data): long names and 99,999 XP fit the pop-up and Give to with nothing past their boxes.
  test(`Give XP with messy data (${size.name} ${size.width})`, async ({ page }) => {
    const pop = await openGive(page, size.width, size.height, 'light', 'messy');
    await pop.getByLabel('How much each').fill('99999');
    await expect(pop.getByRole('button', { name: 'Give 99,999 XP to 3' })).toBeVisible();
    await page.screenshot({ path: `test-results/layout-screens/75-G1-give-xp-messy-${shot(size.width)}.png` });
    expect(await layoutProblems(page)).toEqual([]);
    await pop.getByRole('button', { name: /^To/ }).click();
    await expect(page.getByRole('dialog', { name: 'Give to' })).toBeVisible();
    await page.screenshot({ path: `test-results/layout-screens/75-G2-give-to-messy-${shot(size.width)}.png` });
    expect(await layoutProblems(page)).toEqual([]);
  });
}

// Purpose (lu-29, story 78): Give takes the XP at once, closes the pop-up and shows the toast with Undo.
test('Give XP gives at once with an Undo toast (tablet)', async ({ page }) => {
  const pop = await openGive(page, 1180, 820, 'light');
  await pop.getByLabel('How much each').fill('150');
  await pop.getByLabel('Why').fill('At the keep’s door');
  await pop.getByRole('button', { name: 'Give 150 XP to 3' }).click();
  await expect(pop).toBeHidden();
  await expect(page.getByText('Gave 150 XP each to 3')).toBeVisible();
});
