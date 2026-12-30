// The rules library in the standard look (#2523; project files 2479/7-rules-library, approved by Francis 2026-12-29), in
// a real browser on the layout page. Invented names only. Purposes, in plain words:
//   1. The list: the filters are one joined pill with Find a pack over it, each kind's packs one raised tile, and a pack
//      just imported keeps its wash over the tile's full width.
//   2. An open pack, the previews, the import's card, the delete question, a kind's list, an empty library and a preview
//      with skipped entries: the standard look; Cancel at the left (or on top), the main button at the right (or below),
//      one size, 56 px high.
//   3. On a phone the bar with Import a file covers a pack's three dots, at the top and at the end of the scroll.
//   Each at 1180 and 375 px, light and dark; the list and a preview in Larger text too. Saves
//   `test-results/layout-screens/2523-<state>-<width>-<scheme>.png`.
import { expect, type Page } from '@playwright/test';
import { lookFaults } from '../../scripts/look-check.mjs';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

declare const Buffer: { from(text: string): never };

const SIZES = [
  { width: 1180, height: 820 },
  { width: 375, height: 812 },
];
const LONG = 'The Sunken Mill below the Long Cinder Roads, with every cellar, race and loft that the ferrymen remember';

const mill = JSON.stringify({
  format: 'tabletop-pack',
  formatVersion: 2,
  meta: { id: 'the-sunken-mill', name: 'The Sunken Mill', kind: 'adventure', version: '1', description: 'A mill on stilts over the race.' },
  locations: Array.from({ length: 14 }, (_, i) => ({ id: `place-${i}`, name: `Mill place ${i}` })),
});
const faulty = JSON.stringify({
  format: 'tabletop-pack',
  formatVersion: 2,
  meta: { id: 'long-mill', name: LONG, kind: 'adventure', version: '999' },
  locations: [{ id: 'race', name: 'The race' }],
  items: [{ name: 'A rope with no id' }, { id: 'nameless' }, { id: 'reed', name: 'Reed' }],
});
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
    ],
  },
  classes: [{ id: 'cinder-warden', name: 'Cinder Warden', replaces: ['lantern-warden'], hitDie: 'd8' }],
  races: [{ id: 'marsh-folk', name: 'Marsh folk' }],
  items: [{ id: 'rope-50ft', name: 'Rope, 50 ft' }, ...Array.from({ length: 60 }, (_, i) => ({ id: `reed-token-${i + 1}`, name: `Reed token ${i + 1}` }))],
  spells: [{ id: 'glimmer', name: 'Glimmer', range: '30 ft' }],
});
const file = (name: string, words: string) => ({ name, mimeType: 'application/json', buffer: Buffer.from(words) });

async function openLibrary(page: Page, query = '?as=gm&library=1') {
  await page.goto(`/layout.html${query}`);
  await page.getByRole('button', { name: 'Account and device options' }).click();
  // A row of the ⋯ menu, not a tab: the open-tab rule's name match is a false positive here.
  // eslint-disable-next-line tome/layout-open-tab
  await page.getByRole('button', { name: 'Rules library' }).click();
  await expect(page.getByRole('heading', { name: 'Rules library' })).toBeVisible();
  await expect(page.getByText('Opening…')).toHaveCount(0);
}

/** Every check of a drawn state, then its picture: the whole page, or the open pop-up. */
async function check(page: Page, state: string) {
  await page.evaluate(() => document.fonts.ready);
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page)).toEqual([]);
  const dialog = (await page.locator('.dialog').count()) > 0;
  const faults = (await lookFaults(page, dialog ? '.dialog' : '.library')) ?? [];
  expect(faults.filter((fault) => fault.sure)).toEqual([]);
  const scheme = await page.evaluate(() => (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'));
  const size = page.viewportSize()!;
  if (!dialog) {
    const height = await page.evaluate(() => Math.ceil(document.documentElement.scrollHeight));
    await page.setViewportSize({ width: size.width, height: Math.min(4000, Math.max(size.height, height)) });
    await page.evaluate(() => scrollTo(0, 0));
  }
  await page.screenshot({ path: `test-results/layout-screens/2523-${state}-${size.width}-${scheme}.png` });
  await page.setViewportSize(size);
}

/** The two buttons of a pair: one size, 56 px high, 8 px apart, Cancel first and the other after or under it. */
async function pair(page: Page, main: RegExp) {
  const buttons = page.locator('.library__foot > button');
  await expect(buttons).toHaveText(['Cancel', main]);
  const [cancel, other] = await buttons.evaluateAll((els) => els.map((el) => el.getBoundingClientRect().toJSON() as DOMRect));
  expect(Math.abs(cancel!.width - other!.width)).toBeLessThan(1);
  expect(Math.abs(cancel!.height - other!.height)).toBeLessThan(1);
  expect(cancel!.height).toBeGreaterThanOrEqual(56);
  const beside = Math.abs(cancel!.top - other!.top) < 1;
  expect(Math.round(beside ? other!.left - cancel!.right : other!.top - cancel!.bottom)).toBe(8);
}

for (const size of SIZES) {
  const phone = size.width < 700;
  for (const colorScheme of ['light', 'dark'] as const) {
    test.describe(`Rules library (${size.width} px, ${colorScheme})`, () => {
      test.use({ viewport: size, colorScheme });

      // Purpose 1.
      test('the list: one pill, one tile for each kind, thin lines', async ({ page }) => {
        await openLibrary(page);
        const pill = page.getByRole('group', { name: 'Show' });
        await expect(pill).toHaveAttribute('data-shape', phone ? 'two' : 'row');
        await expect(pill.getByRole('button', { name: /^All: / })).toHaveAttribute('aria-pressed', 'true');
        const lines = await page.locator('.kind-group__list').evaluateAll((lists) =>
          lists.map((list) => [...list.children].map((row) => [parseFloat(getComputedStyle(row).borderTopWidth) > 0, parseFloat(getComputedStyle(row).borderBottomWidth) > 0])),
        );
        for (const rows of lines) expect(rows).toEqual(rows.map((_, i) => [i > 0, false]));
        await check(page, 'library');
        await pill.getByRole('button', { name: /^Homebrew: / }).click();
        await expect(page.locator('.kind-group')).toHaveCount(1);
      });

      // Purpose 1: the wash; purpose 2: the import's preview and its card.
      test('an import: its preview, then its card and the new pack’s wash', async ({ page }) => {
        await openLibrary(page);
        await page.getByLabel('Import a file').setInputFiles(file('mill.json', mill));
        await pair(page, /^Save to your library$/);
        await check(page, 'import');
        await page.getByRole('button', { name: 'Save to your library' }).click();
        const browse = page.locator('.import-card').getByRole('button', { name: 'Browse it' });
        await expect(browse).toBeVisible();
        const [row, tile, button, foot] = await page.evaluate(() =>
          ['.pack-row--new', '.kind-group__list:has(.pack-row--new)', '.import-card__foot > button', '.import-card__foot'].map((s) => document.querySelector(s)!.getBoundingClientRect().width),
        );
        expect(Math.abs(row! - tile!)).toBeLessThan(1);
        expect(Math.abs(button! - foot!)).toBeLessThan(1);
        const [find, filters] = await page.evaluate(() => ['.library > .field__input', '.library__tools'].map((s) => document.querySelector(s)!.getBoundingClientRect().toJSON() as DOMRect));
        expect(find!.bottom).toBeLessThanOrEqual(filters!.top);
        await check(page, 'import-done');
      });

      // Purpose 2.
      test('an update: its preview, a kind’s list and Cancel', async ({ page }) => {
        await openLibrary(page);
        await page.getByLabel('Update River Rules from a file').setInputFiles(file('river-rules.json', newer));
        await expect(page.getByRole('heading', { name: 'Update River Rules' })).toBeVisible();
        await pair(page, /^Update/);
        await check(page, 'update');
        await page.getByRole('button', { name: /^Items/ }).click();
        await expect(page.getByRole('dialog')).toBeVisible();
        await check(page, 'update-items');
        await page.getByRole('dialog').getByRole('button', { name: 'Close' }).click();
        await page.locator('.library__foot').getByRole('button', { name: 'Cancel' }).click();
        await expect(page.locator('.library__preview')).toHaveCount(0);
      });

      // Purpose 2.
      test('the delete question in the pack’s own row, with no frame', async ({ page }) => {
        await openLibrary(page);
        await page.getByRole('button', { name: 'More for Fen Rules' }).click();
        await page.getByRole('button', { name: /^Delete from/ }).click();
        const question = page.getByRole('group', { name: 'Delete Fen Rules' });
        await expect(question).toBeVisible();
        expect(await question.evaluate((el) => getComputedStyle(el).borderTopWidth)).toBe('0px');
        await pair(page, /^Delete for good$/);
        await check(page, 'delete');
      });

      // Purpose 2.
      test('an open pack', async ({ page }) => {
        await openLibrary(page);
        await page.getByRole('button', { name: 'Browse Fen Rules' }).click();
        await page.locator('summary').first().click();
        // The arrow at the group's left, down while it is open; the open entry on the wash in the list beside it.
        await expect(page.locator('.rules-browser__summary .rules-browser__chevron').first()).toBeVisible();
        await expect(page.locator('.rules-browser__entry').first()).toBeVisible();
        if (!phone) {
          const plain = await page.locator('.rules-browser__entry').first().evaluate((el) => getComputedStyle(el).backgroundColor);
          await page.locator('.rules-browser__entry').first().click();
          await expect(page.locator('.rules-browser__entry[aria-current="true"]')).toHaveCount(1);
          await expect(page.locator('.rules-browser__entry[aria-current="true"]')).not.toHaveCSS('background-color', plain);
          await expect(page.locator('.rules-browser__detail .tile-surface').first()).toBeVisible();
        }
        await check(page, 'book');
      });

      // Purpose 2.
      test('an empty library, and a preview with a long name and skipped entries', async ({ page }) => {
        await openLibrary(page, '?as=player');
        const none = page.getByText('Nothing in your library yet.');
        await expect(none).toBeVisible();
        // look.md, Error, empty: muted words, 16 px.
        const [size16, color, muted] = await none.evaluate((el) => {
          const probe = document.createElement('i');
          probe.style.color = 'var(--muted)';
          el.append(probe);
          const found = [getComputedStyle(el).fontSize, getComputedStyle(el).color, getComputedStyle(probe).color];
          probe.remove();
          return found;
        });
        expect(size16).toBe('16px');
        expect(color).toBe(muted);
        await check(page, 'empty');
        await page.getByLabel('Import a file').first().setInputFiles(file('long.json', faulty));
        await expect(page.getByRole('heading', { name: 'Skipped' })).toBeVisible();
        await pair(page, /^Save to your library$/);
        await check(page, 'import-skipped');
      });
    });
  }

  test.describe(`Rules library in Larger text (${size.width} px)`, () => {
    test.use({ viewport: size, colorScheme: 'light' });

    // Purposes 1 and 2, with the letters larger: nothing is cut and nothing scrolls sideways.
    test('the list and a preview hold their words', async ({ page }) => {
      await page.addInitScript(() => localStorage.setItem('grimoire.textSize', 'larger'));
      await openLibrary(page);
      await check(page, 'library-larger');
      await page.getByLabel('Import a file').setInputFiles(file('long.json', faulty));
      await pair(page, /^Save to your library$/);
      await check(page, 'import-larger');
    });
  });
}

test.describe('the bar at the foot of a phone', () => {
  test.use({ viewport: { width: 375, height: 812 } });

  // Purpose 3.
  test('covers a pack’s three dots, at the top and at the end of the scroll', async ({ page }) => {
    await openLibrary(page);
    const middle = (await page.locator('.action-bar').boundingBox())!;
    // Each pack's dots are brought under the bar in turn; what is drawn there must be the bar.
    const shown = await page.locator('.more-menu__button').evaluateAll((dots, at) => {
      const found: string[] = [];
      for (const dot of dots.filter((d) => d.closest('.pack-row'))) {
        scrollBy(0, dot.getBoundingClientRect().top + 22 - at);
        const { left, top, width, height } = dot.getBoundingClientRect();
        const over = document.elementFromPoint(left + width / 2, top + height / 2);
        const bar = document.querySelector('.action-bar')!.getBoundingClientRect();
        if (top + height / 2 > bar.top && top + height / 2 < bar.bottom) found.push(over?.closest('.action-bar') ? 'bar' : 'dots');
      }
      return found;
    }, middle.y + middle.height / 2);
    expect(shown.length).toBeGreaterThan(1);
    expect(shown.filter((what) => what !== 'bar')).toEqual([]);
    // An open menu still stands over the bar.
    await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
    await page.locator('.pack-row .more-menu__button').last().click();
    await expect(page.getByRole('button', { name: /^Export/ })).toBeVisible();
  });
});
