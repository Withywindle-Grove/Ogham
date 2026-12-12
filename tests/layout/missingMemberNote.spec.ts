// The import preview's line for a patch change that isn't made (cl-3, ticket #607; docs/specs/creation-loop.md; review
// finding 2 of the creation loop), in a real browser on a campaign's Setting rules. The GM imports a supplement whose
// patch names an ability the attached Lantern Warden doesn't have, by a long name. What it checks, in plain words:
//   * the preview says, under "Good to know", "The Reed Zine of the Cinder Roads’s change to Lantern Warden can’t find
//     “…” in its abilities, so it isn’t made.";
//   * the long name wraps inside the preview (more than two lines at 375); nothing runs past the screen, every target
//     is 44 px and 8 px apart, and axe finds no serious problem;
//   * at 1180 × 820 and 375, light and dark. Saves `test-results/layout-screens/607-missing-member-note-*.png` for
//     sitting C. Every name is invented (hard rule 2).
import { expect } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';
import { openTab } from './playerTabs.ts';

const PACK = 'The Reed Zine of the Cinder Roads';
const MEMBER = 'Read the old runes of the drowned abbey beneath the Reedmouth marshes at dusk';

const zine = JSON.stringify({
  format: 'tabletop-pack',
  formatVersion: 2,
  meta: { name: PACK, version: '1', kind: 'setting' },
  options: [{ id: 'lamps', name: 'Lamps', choices: [{ id: 'on', name: 'On' }, { id: 'off', name: 'Off' }] }],
  patches: [{ byOption: 'lamps=on', match: { kind: 'class', ids: ['lantern-warden'] }, change: { [`abilities[name=${MEMBER}].level`]: 1 } }],
});

// Node's own bytes, as Playwright takes a picked file. (Declared here so the project needn't add Node's type definitions.)
declare const Buffer: { from(text: string): never };

for (const size of [
  { name: 'tablet', width: 1180, height: 820 },
  { name: '375', width: 375, height: 812 },
] as const)
  for (const scheme of ['light', 'dark'] as const) {
    // Purpose: importing a supplement into a campaign whose class lacks the ability its patch names shows the line
    // under "Good to know", wrapped inside the preview, at this size and scheme.
    test(`#607: the preview names a patch change that isn't made (${size.name}, ${scheme})`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme });
      await page.setViewportSize({ width: size.width, height: size.height });
      // magic=1: Fen Rules' Lantern Warden is attached to The Drowned Marches.
      await page.goto('/layout.html?as=gm&magic=1');
      await page.getByRole('button', { name: /The Drowned Marches/ }).click();
      await openTab(page, 'Rules');
      await page.getByLabel('Import a file').setInputFiles({ name: 'reed-zine.json', mimeType: 'application/json', buffer: Buffer.from(zine) });
      const preview = page.getByRole('region', { name: 'Preview' });
      await expect(preview.getByRole('heading', { name: `Import ${PACK}?` })).toBeVisible();
      await expect(preview.getByText('Good to know')).toBeVisible();
      const line = preview.getByRole('listitem').filter({ hasText: `${PACK}’s change to Lantern Warden can’t find “${MEMBER}” in its abilities, so it isn’t made.` });
      await expect(line).toBeVisible();
      const fits = await line.evaluate((el) => ({ inside: el.scrollWidth <= el.clientWidth + 1, right: el.getBoundingClientRect().right, lines: Math.round(el.getBoundingClientRect().height / parseFloat(getComputedStyle(el).lineHeight)) }));
      expect(fits.inside, 'the line wraps inside the preview').toBe(true);
      expect(fits.right).toBeLessThanOrEqual(size.width);
      if (size.width === 375) expect(fits.lines).toBeGreaterThan(2);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), 'nothing past the screen').toBe(true);
      await line.scrollIntoViewIfNeeded();
      await page.screenshot({ path: `test-results/layout-screens/607-missing-member-note-${size.name}-${scheme}.png` });
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page)).toEqual([]);
    });
  }
