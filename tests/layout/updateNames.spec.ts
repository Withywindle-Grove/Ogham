// The Update preview names the characters it changes (ticket #318; spec supplement-import, "The Update preview's
// names"; frame 56-5 of december/56, approved 2026-11-30), in a real browser on the layout page's Rules library. The
// GM updates River Rules from a newer file: its Lantern Warden renamed (by `replaces`) to a long name, its Glimmer
// spell left out, and 999 new items. What it checks, in plain words:
//   * Wren of the Lantern Wardens is named, with the long campaign name and a sentence each for the rename and the
//     removal; long names wrap;
//   * the counts read "Renamed: 1", "Removed: N", "New: 999"; a count of 0 (Changed) isn't drawn; 999 fits;
//   * the one accent button says "Update in 1 campaign"; every target is 44 px and 8 px apart, nothing scrolls
//     sideways and axe finds no serious problem;
//   * at 1180 × 820 and 375, light and dark. Saves `test-results/layout-screens/update-names-*.png` (frame 56-5).
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

const LONG = 'Lantern Warden of the Long Cinder Roads beyond the Reedmouth Marshes';

const newer = JSON.stringify({
  format: 'tabletop-pack',
  formatVersion: 4,
  meta: { name: 'River Rules', version: '0.3', kind: 'setting' },
  classes: [{ id: 'cinder-warden', name: LONG, replaces: ['lantern-warden'], hitDie: 'd8' }],
  races: [{ id: 'marsh-folk', name: 'Marsh folk' }],
  items: [{ id: 'rope-50ft', name: 'Rope, 50 ft' }, ...Array.from({ length: 999 }, (_, i) => ({ id: `reed-token-${i + 1}`, name: `Reed token ${i + 1}` }))],
  statBlocks: [{ id: 'bog-lurker', name: 'Bog lurker', hp: '3d8', hpAverage: 13, fields: { AC: '6', Move: '60 ft', Attacks: '1 bite (1d6)' }, notes: 'Hides under still water.' }],
  options: [
    { id: 'lantern-oil', name: 'Lanterns need oil', default: 'on', changeLater: 'warn', choices: [{ id: 'on', name: 'Yes' }, { id: 'off', name: 'No' }] },
    { id: 'ac-style', name: 'Armour class', default: 'desc', changeLater: 'never', notes: 'Whether a better armour class is a higher number or a lower one.', choices: [{ id: 'asc', name: 'Ascending', notes: 'Higher is better.' }, { id: 'desc', name: 'Descending', notes: 'Lower is better.' }] },
    { id: 'ferry-tolls', name: 'Ferry tolls by the hour', default: 'off', changeLater: 'warn', manual: true, notes: 'The ferryman charges for every hour the crossing takes.', choices: [{ id: 'on', name: 'Yes' }, { id: 'off', name: 'No' }] },
  ],
});

/** Opens the Rules library and picks the newer River Rules under its Update. */
async function openUpdate(page: Page) {
  // magic=1: Wren is a Lantern Warden with Glimmer in her book.
  await page.goto('/layout.html?as=gm&magic=1');
  await page.getByRole('button', { name: 'Account and device options' }).click();
  await page.getByRole('button', { name: 'Rules library' }).click();
  await expect(page.getByText('River Rules').first()).toBeVisible();
  await page.getByLabel('Update River Rules from a file').setInputFiles({ name: 'river-rules.json', mimeType: 'application/json', buffer: Buffer.from(newer) });
  await expect(page.getByRole('heading', { name: 'Update River Rules' })).toBeVisible();
}

// Node's own bytes, as Playwright takes a picked file. (Declared here so the project needn't add Node's type definitions.)
declare const Buffer: { from(text: string): never };

for (const size of [
  { name: 'phone', width: 375, height: 812 },
  { name: 'tablet', width: 1180, height: 820 },
] as const) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`the Update preview's names (${size.name}, ${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme });

      // Purpose (56-5): the character a rename changes is named with their campaign and sentence, the counts fit at
      // 999 with 0 left out, and the button says the campaigns; long names wrap, 44 px targets, no serious axe problem.
      test('names who changes, then the counts, then Update in 1 campaign', async ({ page }) => {
        await openUpdate(page);
        const preview = page.getByRole('region', { name: 'Preview' });
        await expect(preview.getByText('1 character it changes')).toBeVisible();
        await expect(preview.getByText('Wren of the Lantern Wardens', { exact: true })).toBeVisible();
        await expect(preview.getByText(`Wren of the Lantern Wardens's class Lantern Warden is now called ${LONG}. Wren of the Lantern Wardens keeps it.`)).toBeVisible();
        await expect(preview.getByText("Wren of the Lantern Wardens's spell Glimmer is no longer in River Rules. It stays on Wren of the Lantern Wardens's sheet, marked Off.")).toBeVisible();
        await expect(preview.getByText('The Drowned Marches of the Lantern Coast')).toBeVisible();
        await expect(preview.getByRole('button', { name: /^Removed: \d+$/ })).toBeVisible();
        for (const count of ['Renamed: 1', 'New: 999']) await expect(preview.getByRole('button', { name: count })).toBeVisible();
        await expect(preview.getByText(/^Changed:/)).toHaveCount(0);
        await expect(preview.getByRole('button', { name: 'Update in 1 campaign' })).toBeVisible();
        await page.screenshot({ path: `test-results/layout-screens/update-names-${size.width}-${scheme}.png`, fullPage: true });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });

      // Purpose: a count's row opens its list, 999 names in a pop-up that scrolls, nothing sideways.
      test('a count opens its list', async ({ page }) => {
        await openUpdate(page);
        await page.getByRole('button', { name: 'New: 999' }).click();
        const dialog = page.getByRole('dialog');
        await expect(dialog.getByText('Reed token 999', { exact: true })).toBeAttached();
        await page.screenshot({ path: `test-results/layout-screens/update-names-new-${size.width}-${scheme}.png` });
        expect(await layoutProblems(page)).toEqual([]);
      });
    });
  }
}
