// The grouped Update preview (ticket #384; spec update-at-scale D4; frames 58-4 to 58-6 of december/58, approved
// 2026-12-02), in a real browser on the layout page's Rules library. The GM updates River Rules from a newer file: its
// Lantern Warden renamed to a long name (Wren of the Lantern Wardens holds it), 9,999 new items, its three places
// reworded, and seven changelog notes. With ?refresh=1 the campaign made those places: the mill the GM edited, the
// long-named customs shed whose two pieces players saw, the lock untouched; Reed Hollow uses River Rules but Ada runs it.
// What it checks, in plain words:
//   * the characters stay first; What changed has one row a kind ("Classes", "1 renamed"; "Items", "9,999 new"), 9,999
//     fitting at 375; a kind with nothing changed isn't drawn;
//   * Places in your campaigns: "1 takes the book’s new words", "2 keep your words", the mill "Book’s words changed."
//     and the shed "2 parts players saw kept.", each with Compare; Reed Hollow named as Ada's;
//   * Why it changed: three notes by date, then "4 more" folded;
//   * a kind opened: the renames say who uses them; Items, over 50, has a find field that narrows the list, and a find
//     that matches nothing reads "No item matches “quill”." with no list (sdq-3, frame 74-B1 of december/74), a list
//     the find leaves empty is not drawn (74-B3), and a long find wraps (74-B2);
//   * Compare: the GM's words beside the book's, the book's changed words underlined;
//   * at 1180 × 820 and 375, light and dark; every target 44 px and 8 px apart, nothing sideways, no serious axe problem.
//     Saves `test-results/layout-screens/update-grouped-*.png` (58-4), `update-places-*.png` (58-5),
//     `update-kind-*.png` and `update-renamed-*.png` (58-4, a kind opened), `update-find-one-list-*.png` (74-B3),
//     `update-find-nothing-*.png` (74-B1) and
//     `update-compare-*.png` (58-6).
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

const LONG = 'Lantern Warden of the Long Cinder Roads beyond the Reedmouth Marshes';
const SHED = 'The Customs Shed on the Long Quay below the Seventeen Lanterns of Reedmouth';

const newer = JSON.stringify({
  format: 'tabletop-pack',
  formatVersion: 4,
  meta: {
    name: 'River Rules',
    version: '0.3',
    kind: 'setting',
    changelog: [
      { version: '0.3', date: '2026-11-28', text: 'A Lantern Warden’s chance now rises at levels 4 and 8.' },
      { version: '0.2.6', date: '2026-11-20', text: 'The Sunken Mill rewritten: a second way into the cellar.' },
      { version: '0.2.5', date: '2026-11-12', text: 'Spelling fixed in a great many reed tokens.' },
      { version: '0.2.4', date: '2026-11-10', text: 'The Fen Lock’s gates rust.' },
      { version: '0.2.3', date: '2026-11-06', text: 'The customs shed gets a side door.' },
      { version: '0.2.2', date: '2026-11-04', text: 'Rope is sold by the fathom.' },
      { version: '0.2.1', date: '2026-11-02', text: 'First fixes.' },
    ],
  },
  classes: [{ id: 'cinder-warden', name: LONG, replaces: ['lantern-warden'], hitDie: 'd8' }],
  races: [{ id: 'marsh-folk', name: 'Marsh folk' }],
  items: [{ id: 'rope-50ft', name: 'Rope, 50 ft' }, ...Array.from({ length: 9999 }, (_, i) => ({ id: `reed-token-${i + 1}`, name: `Reed token ${i + 1}` }))],
  spells: [{ id: 'glimmer', name: 'Glimmer', range: '30 ft', duration: { formula: '2 + level', unit: 'turn' }, damage: { formula: '1d6 + level / 2' } }],
  statBlocks: [{ id: 'bog-lurker', name: 'Bog lurker', hp: '3d8', hpAverage: 13, fields: { AC: '6', Move: '60 ft', Attacks: '1 bite (1d6)' }, notes: 'Hides under still water.' }],
  options: [
    { id: 'lantern-oil', name: 'Lanterns need oil', default: 'on', changeLater: 'warn', choices: [{ id: 'on', name: 'Yes' }, { id: 'off', name: 'No' }] },
    { id: 'ac-style', name: 'Armour class', default: 'desc', changeLater: 'never', notes: 'Whether a better armour class is a higher number or a lower one.', choices: [{ id: 'asc', name: 'Ascending', notes: 'Higher is better.' }, { id: 'desc', name: 'Descending', notes: 'Lower is better.' }] },
    { id: 'ferry-tolls', name: 'Ferry tolls by the hour', default: 'off', changeLater: 'warn', manual: true, notes: 'The ferryman charges for every hour the crossing takes.', choices: [{ id: 'on', name: 'Yes' }, { id: 'off', name: 'No' }] },
  ],
  locations: [
    { id: 'sunken-mill', name: 'The Sunken Mill', playerView: { text: 'A tall mill on stilts over the race. Its wheel turns, slowly, over dry mud.', exits: [{ text: 'A plank bridge (east)' }] }, gm: { notes: 'Old Tam keeps it. A trapdoor under the millstone leads to the cellar.' } },
    { id: 'customs-shed', name: SHED, playerView: { text: 'A tarred shed on the quay, its shutters nailed.', exits: [{ text: 'A side door to the river, half sunk' }] }, gm: { notes: 'The clerk takes bribes.' } },
    { id: 'fen-lock', name: 'The Fen Lock', playerView: { text: 'A stone lock, its gates rusted.', exits: [{ text: 'The towpath (north)' }] }, gm: { notes: '' } },
  ],
});

// Node's own bytes, as Playwright takes a picked file. (Declared here so the project needn't add Node's type definitions.)
declare const Buffer: { from(text: string): never };

/** Opens the Rules library and picks the newer River Rules under its Update. */
async function openUpdate(page: Page) {
  await page.goto('/layout.html?as=gm&magic=1&refresh=1');
  await page.getByRole('button', { name: 'Account and device options' }).click();
  await page.getByRole('button', { name: 'Rules library' }).click();
  await expect(page.getByText('River Rules').first()).toBeVisible();
  await page.getByLabel('Update River Rules from a file').setInputFiles({ name: 'river-rules.json', mimeType: 'application/json', buffer: Buffer.from(newer) });
  await expect(page.getByRole('heading', { name: 'Update River Rules' })).toBeVisible();
}

for (const size of [
  { name: 'phone', width: 375, height: 812 },
  { name: 'tablet', width: 1180, height: 820 },
] as const) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`the grouped Update preview (${size.name}, ${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme });

      // Purpose (58-4, 58-5): the characters first, then one row a kind with 9,999 fitting, the places refreshed and
      // kept with Compare and the other GM's campaign, and why it changed folded after three; 44 px, no axe problem.
      test('groups what changed, lists the places and says why', async ({ page }) => {
        await openUpdate(page);
        const preview = page.getByRole('region', { name: 'Preview' });
        const characters = preview.getByRole('heading', { name: '1 character it changes' });
        await expect(characters).toBeVisible();
        const kinds = preview.getByRole('group', { name: 'What changed' }).or(preview.getByRole('region', { name: 'What changed' }));
        expect((await characters.boundingBox())!.y).toBeLessThan((await kinds.boundingBox())!.y);
        await expect(preview.getByRole('button', { name: `Classes, 1 renamed` })).toBeVisible();
        const items = preview.getByRole('button', { name: /^Items, (\d+ removed, )?9,999 new$/ });
        await expect(items).toBeVisible();
        expect(await items.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
        await expect(preview.getByRole('button', { name: /^Races/ })).toHaveCount(0);

        await expect(preview.getByRole('heading', { name: 'Places in your campaigns' })).toBeVisible();
        await expect(preview.getByRole('button', { name: '1 takes the book’s new words, In The Drowned Marches of the Lantern Coast' })).toBeVisible();
        await expect(preview.getByText('2 keep your words')).toBeVisible();
        await expect(preview.getByRole('button', { name: 'Compare The Sunken Mill, The Drowned Marches of the Lantern Coast' })).toBeVisible();
        await expect(preview.getByText('The Drowned Marches of the Lantern Coast. Book’s words changed. 2 parts players saw kept.')).toBeVisible();
        await expect(preview.getByText('Reed Hollow is run by Ada: its places stay as they are.')).toBeVisible();

        await expect(preview.getByRole('heading', { name: 'Why it changed' })).toBeVisible();
        await expect(preview.getByText('28 November')).toBeVisible();
        await expect(preview.getByText('Spelling fixed in a great many reed tokens.')).toBeVisible();
        await expect(preview.getByText('4 more')).toBeVisible();
        await expect(preview.getByText('First fixes.')).toBeHidden();
        await page.screenshot({ path: `test-results/layout-screens/update-grouped-${size.width}-${scheme}.png`, fullPage: true });
        await preview.getByRole('heading', { name: 'Places in your campaigns' }).scrollIntoViewIfNeeded();
        await page.screenshot({ path: `test-results/layout-screens/update-places-${size.width}-${scheme}.png` });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });

      // Purpose (58-4, critique 3; sdq-3): a kind opened lists its names; Items, over 50, has a find field that narrows
      // it, a list it leaves empty not drawn (74-B3) and a find that matches nothing one line, "No item matches
      // “quill”." (74-B1), a long one wrapping (74-B2); the renames say who uses them.
      test('a kind opens its list, with a find field over 50', async ({ page }) => {
        await openUpdate(page);
        await page.getByRole('button', { name: /^Items, (\d+ removed, )?9,999 new$/ }).click();
        const dialog = page.getByRole('dialog');
        const find = dialog.getByRole('searchbox', { name: 'Find an item' });
        await expect(find).toBeVisible();
        await find.fill('token 9999');
        await expect(dialog.getByRole('listitem')).toHaveCount(1);
        // sdq-3 (frame 74-B3): the Removed list matches nothing, so it is not drawn, its head included.
        await expect(dialog.getByText('Removed', { exact: true })).toHaveCount(0);
        await expect(dialog.getByRole('status')).toHaveText('');
        await page.screenshot({ path: `test-results/layout-screens/update-find-one-list-${size.width}-${scheme}.png` });
        // Axe reads the pop-up narrowed to one row: 9,999 rows outlast its time, and every row is alike.
        expect(await accessibilityProblems(page)).toEqual([]);
        // sdq-3 (frame 74-B1): a find that matches nothing shows one quiet line, no list and no head.
        await find.fill('quill');
        await expect(dialog.getByRole('status')).toHaveText('No item matches “quill”.');
        await expect(dialog.getByRole('listitem')).toHaveCount(0);
        await expect(dialog.getByText('New', { exact: true })).toHaveCount(0);
        await page.screenshot({ path: `test-results/layout-screens/update-find-nothing-${size.width}-${scheme}.png` });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
        // sdq-3 (frame 74-B2): a long find with no space wraps inside the pop-up, nothing sideways at 375.
        await find.fill('lanternwardenofthelongcinderroadsbeyondthereedmouthmarshes');
        await expect(dialog.getByRole('status')).toContainText('No item matches');
        expect(await layoutProblems(page)).toEqual([]);
        await find.fill('');
        await page.screenshot({ path: `test-results/layout-screens/update-kind-${size.width}-${scheme}.png` });
        expect(await layoutProblems(page)).toEqual([]);
        await page.keyboard.press('Escape');

        await page.getByRole('button', { name: 'Classes, 1 renamed' }).click();
        await expect(page.getByRole('dialog').getByText('was Lantern Warden. Wren of the Lantern Wardens uses it.')).toBeVisible();
        await page.screenshot({ path: `test-results/layout-screens/update-renamed-${size.width}-${scheme}.png` });
        expect(await layoutProblems(page)).toEqual([]);
      });

      // Purpose (58-6, critique 4): Compare shows the GM's words beside the book's, only the parts that differ, the
      // book's changed words underlined; nothing sideways at 375.
      test('Compare shows the GM’s words beside the book’s', async ({ page }) => {
        await openUpdate(page);
        await page.getByRole('button', { name: 'Compare The Sunken Mill, The Drowned Marches of the Lantern Coast' }).click();
        const dialog = page.getByRole('dialog', { name: 'The Sunken Mill' });
        await expect(dialog.getByText('Your notes')).toBeVisible();
        await expect(dialog.getByText('What the players see')).toBeVisible();
        await expect(dialog.getByText('Owes the party a favour since the flood.', { exact: false })).toBeVisible();
        await expect(dialog.locator('u').first()).toBeVisible();
        await page.screenshot({ path: `test-results/layout-screens/update-compare-${size.width}-${scheme}.png` });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });
    });
  }
}
