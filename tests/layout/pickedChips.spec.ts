// The "Picked: <list name>" chip group on Traits (ticket #691, PP8c; frames 64-A1, 64-A4 and 64-A5 of december/64,
// approved 2026-12-05), in a real browser on the shared P1-like character (layout.html?as=player&p1=traits and
// &p1=pickedlong; src/testing/layoutSaveBonuses.ts).
// Purposes, in plain words:
//   1. Two picks (`traits`: Bark hide and the 48-letter gift): Traits shows "Picked: Hedge gifts" over two chips, the
//      48-letter name wrapping inside its chip, at 1,180 × 820 (64-A1), 1,440 × 900 (64-A4) and 375 (64-A5), light and
//      dark; the second chip opens its own entry.
//   2. One pick from a list named at length (`pickedlong`): the label wraps whole, one chip under it.
//   3. Everywhere: nothing runs past the screen, every chip 44 px tall and 8 px apart, nothing too small
//      (layoutProblems), and no serious accessibility problem.
// On a tablet and a PC the sheet beside the Player screen has Traits as a row opening a sheet (tfr-5); a phone's full
// sheet shows it in place, and its Player tab's Traits row opens the sheet. Named
// pictures go to test-results/layout-screens for sitting C.
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';
import { openP1 } from './atTimesLines.ts';
import { openFullSheetFromMenu } from './fullSheetMenu.ts';
import { P1_LONG_LIST, P1_LONG_TRAIT } from '../../src/testing/layoutSaveBonuses.ts';

const SIZES = [
  { name: 'tablet', frame: '64-A1', width: 1180, height: 820 },
  { name: 'pc', frame: '64-A4', width: 1440, height: 900 },
  { name: 'phone', frame: '64-A5', width: 375, height: 812 },
] as const;

/**
 * Where the Traits section is read: on a tablet and a PC the full sheet stands beside the Player screen and its Traits
 * is a row that opens the section in a sheet (tfr-5); on a phone the Player tab's Traits row does the same, and with
 * `fullSheet` the full sheet's own page (from the menu) shows the section in place.
 */
async function traitsView(page: Page, fullSheet: boolean): Promise<Locator> {
  if (fullSheet && page.viewportSize()!.width < 600) {
    await openFullSheetFromMenu(page);
    const traits = page.getByRole('region', { name: 'Traits' });
    await traits.scrollIntoViewIfNeeded();
    return traits;
  }
  const row = page.getByRole('region', { name: 'Traits' }).getByRole('button', { name: /^Traits/ });
  await row.scrollIntoViewIfNeeded();
  await row.click();
  const sheet = page.getByRole('dialog', { name: 'Traits' });
  // A phone's sheet slides up (200 ms, sheet-up): measured once it has come to rest, or each chip's box is read at a
  // different point of the slide and the gap between them comes out short (WebKit, #651).
  await expect(sheet).toBeVisible();
  await sheet.evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)));
  return sheet;
}

/** Each chip at least 44 px tall, and chips on one row 8 px apart or more. */
async function chipsClear(group: Locator) {
  const boxes = await Promise.all((await group.getByRole('button').all()).map(async (c) => (await c.boundingBox())!));
  for (const b of boxes) expect(b.height).toBeGreaterThanOrEqual(44);
  for (let i = 1; i < boxes.length; i++) {
    const [a, b] = [boxes[i - 1]!, boxes[i]!];
    if (Math.abs(a.y - b.y) < 1) expect(b.x - (a.x + a.width)).toBeGreaterThanOrEqual(8);
    else expect(b.y - (a.y + a.height)).toBeGreaterThanOrEqual(8);
  }
}

for (const size of SIZES) {
  for (const scheme of ['light', 'dark'] as const) {
    test(`${size.frame}: two picks show as "Picked: Hedge gifts" over a chip each (${size.name}, ${scheme})`, async ({ page }) => {
      await openP1(page, 'traits', size.width, size.height, scheme);
      const traits = await traitsView(page, true);
      const group = traits.getByRole('group', { name: 'Picked: Hedge gifts' });
      await expect(group.getByRole('heading', { name: 'Picked: Hedge gifts' })).toBeVisible();
      await expect(group.getByRole('button')).toHaveText(['Bark hide', P1_LONG_TRAIT]);
      await chipsClear(group);
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page)).toEqual([]);
      await traits.screenshot({ path: `test-results/layout-screens/${size.frame}-picked-chips-${size.name}-${scheme}.png` });
      // The second chip opens its own entry (before #691 only the first could be opened).
      await group.getByRole('button', { name: `${P1_LONG_TRAIT}: open its entry` }).click();
      await expect(page.getByRole('dialog', { name: P1_LONG_TRAIT })).toBeVisible();
    });

    test(`${size.frame}: one pick from a long-named list, the label wrapping whole (${size.name}, ${scheme})`, async ({ page }) => {
      await openP1(page, 'pickedlong', size.width, size.height, scheme);
      const traits = await traitsView(page, true);
      const group = traits.getByRole('group', { name: `Picked: ${P1_LONG_LIST}` });
      await expect(group.getByRole('heading', { name: `Picked: ${P1_LONG_LIST}` })).toBeVisible();
      await expect(group.getByRole('button')).toHaveText(['Bark hide']);
      await chipsClear(group);
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page)).toEqual([]);
      await traits.screenshot({ path: `test-results/layout-screens/${size.frame}-picked-chips-long-${size.name}-${scheme}.png` });
    });

    // On a tablet and a PC the test above already reads the Traits row's sheet.
    if (size.name !== 'phone') continue;
    test(`${size.frame}: the Player tab's Traits row opens a sheet with the Picked group (${size.name}, ${scheme})`, async ({ page }) => {
      await openP1(page, 'traits', size.width, size.height, scheme);
      const sheet = await traitsView(page, false);
      const group = sheet.getByRole('group', { name: 'Picked: Hedge gifts' });
      await expect(group.getByRole('button')).toHaveText(['Bark hide', P1_LONG_TRAIT]);
      await chipsClear(group);
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page)).toEqual([]);
      await sheet.screenshot({ path: `test-results/layout-screens/${size.frame}-picked-chips-player-${size.name}-${scheme}.png` });
    });
  }
}
