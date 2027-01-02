// The Update preview names the characters it changes (ticket #318; spec supplement-import, "The Update preview's
// names"; frame 56-5 of december/56, approved 2026-11-30), in a real browser on the layout page's Rules library. The
// GM updates River Rules from a newer file: its Lantern Warden renamed (by `replaces`) to a long name, its Glimmer
// spell left out, and 999 new items. What it checks, in plain words:
//   * Wren of the Lantern Wardens is named, with the long campaign name and a sentence each for the rename and the
//     removal; long names wrap;
//   * what changed reads one row a kind (58-4, #384): "Classes, 1 renamed", "Spells, N removed", "Items, 999 new"; a
//     kind with nothing changed (Races) isn't drawn; 999 fits;
//   * the one accent button says "Update in 1 campaign"; every target is 44 px and 8 px apart, nothing scrolls
//     sideways and axe finds no serious problem;
//   * after the Update, the import's card's Undo (FX2-15, B3; the toast's before) is 44 px with 8 px clear around it,
//     and Undo puts the older River Rules back (#317; auto-review of spec supplement-import, finding 1);
//   * in the campaign's Setting rules, an Update that renames Glimmer to a long id Fen Rules still names draws "Good to
//     know" with that note (#343), the long id wrapping at 375 (auto-review, nit 2);
//   * at 1180 × 820 and 375, light and dark. Saves `test-results/layout-screens/update-names-*.png` (frame 56-5),
//     `update-undo-toast-*.png` and `renamed-id-note-*.png`.
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';
import { openTab } from './playerTabs.ts';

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

// River Rules again, its Glimmer renamed (by `replaces`) to a long id that Fen Rules' Lamp lore and its Lantern Warden
// still name with ?magic=1 (#343). One unbroken word, longer than a phone is wide.
const LONG_ID = 'glimmer-of-the-long-cinder-roads-beyond-the-reedmouth-marshes-at-dusk';
const renamed = JSON.stringify({
  ...JSON.parse(newer),
  classes: [{ id: 'lantern-warden', name: 'Lantern Warden', hitDie: 'd8' }],
  items: [{ id: 'rope-50ft', name: 'Rope, 50 ft' }],
  spells: [{ id: LONG_ID, name: 'Glimmer', replaces: ['glimmer'], range: '30 ft' }],
});

/** The gaps, in px, between `target` and every other visible tap target on the page (the nearest first). */
async function gapsAround(target: Locator): Promise<number[]> {
  return target.evaluate((el) => {
    const box = el.getBoundingClientRect();
    const gaps: number[] = [];
    for (const other of document.querySelectorAll('button, a[href], [role=button], input, select, textarea, label[for]')) {
      if (other === el || other.contains(el) || el.contains(other)) continue;
      const o = other.getBoundingClientRect();
      if (o.width <= 2 || o.height <= 2) continue;
      const dx = Math.max(o.left - box.right, box.left - o.right, 0);
      const dy = Math.max(o.top - box.bottom, box.top - o.bottom, 0);
      gaps.push(Math.max(dx, dy));
    }
    return gaps.sort((a, b) => a - b);
  });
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
        await expect(preview.getByText(`Wren of the Lantern Wardens’ class Lantern Warden is now called ${LONG}. Wren of the Lantern Wardens keeps it.`)).toBeVisible();
        await expect(preview.getByText("Wren of the Lantern Wardens’ spell Glimmer is no longer in River Rules. It stays on Wren of the Lantern Wardens’ sheet, marked Off.")).toBeVisible();
        await expect(preview.getByText('The Drowned Marches of the Lantern Coast')).toBeVisible();
        // What changed, grouped by kind (58-4, #384): a kind with nothing changed is not drawn.
        await expect(preview.getByRole('button', { name: /^Spells, \d+ removed$/ })).toBeVisible();
        for (const count of ['Classes, 1 renamed', /^Items, (\d+ removed, )?999 new$/]) await expect(preview.getByRole('button', { name: count })).toBeVisible();
        await expect(preview.getByRole('button', { name: /^Races,/ })).toHaveCount(0);
        await expect(preview.getByRole('button', { name: 'Update in 1 campaign' })).toBeVisible();
        await page.screenshot({ path: `test-results/layout-screens/update-names-${size.width}-${scheme}.png`, fullPage: true });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });

      // Purpose: a count's row opens its list, 999 names in a pop-up that scrolls, nothing sideways.
      test('a count opens its list', async ({ page }) => {
        await openUpdate(page);
        await page.getByRole('button', { name: /^Items, (\d+ removed, )?999 new$/ }).click();
        const dialog = page.getByRole('dialog');
        await expect(dialog.getByText('Reed token 999', { exact: true })).toBeAttached();
        await page.screenshot({ path: `test-results/layout-screens/update-names-new-${size.width}-${scheme}.png` });
        expect(await layoutProblems(page)).toEqual([]);
      });

      // Purpose (#317; on the import's card since FX2-15, B3): after an Update the card offers Undo, a 44 px target with
      // 8 px clear around it, on the screen with nothing sideways and no serious axe problem; Undo puts the older River
      // Rules back, its Lantern Warden again.
      test("the Update's card offers Undo, and Undo puts the older pack back", async ({ page }) => {
        await openUpdate(page);
        await page.getByRole('button', { name: 'Update in 1 campaign' }).click();
        const card = page.locator('.import-card');
        await expect(card.getByRole('heading', { name: 'River Rules was updated.' })).toBeVisible();
        const undo = card.getByRole('button', { name: 'Undo' });
        const box = (await undo.boundingBox())!;
        expect(box.height).toBeGreaterThanOrEqual(44);
        expect(box.width).toBeGreaterThanOrEqual(44);
        expect(box.x + box.width).toBeLessThanOrEqual(size.width);
        expect((await gapsAround(undo))[0]).toBeGreaterThanOrEqual(8);
        await page.screenshot({ path: `test-results/layout-screens/update-undo-toast-${size.width}-${scheme}.png` });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);

        await undo.click();
        await page.getByRole('button', { name: 'Browse River Rules' }).click();
        // The older version: its Glimmer back (Spells: 1), not the 999 new items, and its class under its old name.
        await expect(page.getByText('Spells: 1', { exact: true })).toBeVisible();
        await expect(page.getByText('Items: 2', { exact: true })).toBeVisible();
        await page.getByText('Classes: 1').click();
        await expect(page.getByRole('button', { name: /^Lantern Warden/ })).toBeVisible();
        await expect(page.getByText(LONG)).toHaveCount(0);
      });

      // Purpose (#343): an Update from the campaign's Setting rules that renames an id another attached pack still
      // names says so under "Good to know"; the long id wraps inside the preview at 375, nothing scrolls sideways.
      test('a renamed id another pack still names is a note, and a long id wraps', async ({ page }) => {
        await page.goto('/layout.html?as=gm&magic=1');
        await page.getByRole('button', { name: /The Drowned Marches/ }).click();
        await openTab(page, 'Rules');
        await page.getByLabel('Update River Rules from a new file').setInputFiles({ name: 'river-rules.json', mimeType: 'application/json', buffer: Buffer.from(renamed) });
        const preview = page.getByRole('region', { name: 'Preview' });
        await expect(preview.getByText('Good to know')).toBeVisible();
        const note = preview.getByRole('listitem').filter({ hasText: /^Glimmer has a new id in River Rules\. In Fen Rules: .+ still uses? its old id\./ });
        await expect(note).toBeVisible();
        await expect(note).toContainText(`New id: ${LONG_ID}`);
        const fits = await note.evaluate((el) => ({ inside: el.scrollWidth <= el.clientWidth + 1, right: el.getBoundingClientRect().right, lines: Math.round(el.getBoundingClientRect().height / parseFloat(getComputedStyle(el).lineHeight)) }));
        expect(fits.inside).toBe(true);
        expect(fits.right).toBeLessThanOrEqual(size.width);
        if (size.width === 375) expect(fits.lines).toBeGreaterThan(2);
        await note.scrollIntoViewIfNeeded();
        await page.screenshot({ path: `test-results/layout-screens/renamed-id-note-${size.width}-${scheme}.png` });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });
    });
  }
}
