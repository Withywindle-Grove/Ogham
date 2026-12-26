// Pray (specs/magic-tab.md, MGT8, #2138; page 104, frame 104-C2, approved 2026-12-23, and Q7, the phone, 2026-12-24), in
// the app: layout.html's ?magic=1&embers=divine&magicTab=1&pray=…&levels=pray, the Magic tab, then Pray. At 1440, 1180,
// 1024, 820 and 375 px, light and dark. Purposes, each a plain sentence:
//   1. Pray is Memorise's pop-up with the class's own list: two tiles over eight spells.
//   2. In disfavour the Notice (84-D2) stands over the strip, and a withheld level's spells are grey, with nothing to take off.
//   Each: 44 px targets, nothing past the screen, and the layout and accessibility checks find nothing.
// Named pictures go to test-results/layout-screens (2138-*), beside the approved frames. Memorise: memorise-104.spec.ts.
import { expect } from '@playwright/test';
import { test } from '../fails.ts';
import { openLevels, shot, SIZES, sound, strip } from './spellLevels.ts';

for (const size of SIZES) {
  for (const scheme of ['light', 'dark'] as const) {
    const at = `${size.width}-${scheme}`;

    test.describe(`${size.width} px, ${scheme}`, () => {
      test.use({ viewport: size });

      test(`1. Pray (${at})`, async ({ page }) => {
        const sheet = await openLevels(page, scheme, 'Pray', 'pray=1&levels=pray');
        await strip(sheet, 2, 2);
        await expect(sheet.getByRole('listitem')).toHaveCount(8);
        await sound(page, sheet);
        await shot(page, `C2-pray-${at}`);
      });

      test(`2. Pray in disfavour (${at})`, async ({ page }) => {
        const sheet = await openLevels(page, scheme, 'Pray', 'pray=displeased&levels=pray');
        await expect(sheet.getByRole('note')).toContainText('The Lantern Saint of the Drowned Abbey Bells is displeased.');
        await expect(sheet.getByRole('note')).toContainText('level 2 spells are withheld until you atone.');
        await sheet.getByRole('button', { name: 'Level 2, withheld' }).click();
        await expect(sheet.getByRole('button', { name: 'Less Verse of the second bell' })).toHaveCount(0);
        await sound(page, sheet);
        await shot(page, `pray-displeased-${at}`);
      });
    });
  }
}
