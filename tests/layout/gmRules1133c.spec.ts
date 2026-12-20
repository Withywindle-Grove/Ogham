// #1133 C, group a (Francis, 2026-12-19: "take your advice" on the list's rows R3-23 to R3-37, R4-9 to R4-19 and R4-28
// to R4-30), in a real browser on the layout page: the GM's Setting rules, its homebrew picker, a pack's import
// preview, an entry in the rules browser, and the Rules library's Convert with an AI and delete confirm. Purposes:
//   Each changed screen has no explainer line on its face, its buttons draw their icons at the left of their words,
//   nothing scrolls sideways, no tap target is under 44 px and axe finds no serious problem, at 375 px and 1180 px,
//   light. Saves `test-results/layout-screens/1133c-a-<screen>-<width>-light.png` for Francis's look before any merge.
//   Also pictured: a rule card's ⓘ on Rules for this campaign and on the new campaign's step 3, the import preview's
//   clash block, Compare's head (and its ⓘ opened from inside the Compare pop-up), the rules browser's empty wide pane,
//   the pick list, the player's Setting rules, every opened ⓘ, and (through the page's `la1133cA` scenes) the empty
//   library, the campaign homebrew's buttons, a preset's pop-up, the optional rules step and "Make your edit count?".
//   An ⓘ beside a small-caps label draws as every other ⓘ; on a phone, Convert's ⓘ stays on Copy the instructions'
//   row; each of the rules browser's rows of buttons is one group.
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, allOf, layoutProblems } from './checks.ts';
import { openTab } from './playerTabs.ts';

// Node's own bytes, as Playwright takes a picked file. (Declared here so the project needn't add Node's type definitions.)
declare const Buffer: { from(text: string): never };

const creature = (id: string, name: string) => ({ id, name, hp: '3d8', hpAverage: 13, fields: { AC: '6', Move: '60 ft' }, notes: 'Hides under still water.' });
const ZINE = {
  format: 'tabletop-pack',
  formatVersion: 4,
  meta: { name: 'The Reed Zine', version: '0.1', kind: 'homebrew' },
  statBlocks: [creature('mire-lurker', 'Bog lurker, young'), creature('carrion-heron', 'Carrion heron')],
};

const campaignRow = (page: Page) => page.getByRole('button', { name: /The Drowned Marches/ });

async function openSettingRules(page: Page) {
  await page.goto('/layout.html?as=gm');
  await campaignRow(page).click();
  await openTab(page, 'Rules');
  await expect(page.getByRole('button', { name: 'Browse these rules' })).toBeVisible();
}

/** The account menu's item, not a tab (a name starting "Rules" reads as one to the tab lint). */
const RULES_LIBRARY = 'Rules library';

async function openLibrary(page: Page) {
  await page.goto('/layout.html?as=gm');
  await expect(campaignRow(page)).toBeVisible();
  await page.getByRole('button', { name: 'Account and device options' }).click();
  await page.getByRole('button', { name: RULES_LIBRARY }).click();
  await expect(page.getByText('River Rules')).toBeVisible();
}

/**
 * The wanted buttons (and label-buttons) in the part that are missing or whose first drawn child is not an icon. A
 * name with no visible button comes back as "missing: <name>", so a check can never pass by finding nothing.
 */
const iconless = (page: Page, part: string | Locator, names: readonly string[]) =>
  (typeof part === 'string' ? page.locator(part).first() : part).evaluate(
    (root, wanted) => {
      const shown = [...root.querySelectorAll('button, label.button-secondary, label.button-primary')].filter(
        (el) => el.getClientRects().length > 0 && wanted.includes((el.textContent ?? '').trim()),
      );
      const found = new Set(shown.map((el) => (el.textContent ?? '').trim()));
      return [
        ...wanted.filter((name) => !found.has(name)).map((name) => `missing: ${name}`),
        ...shown.filter((el) => el.firstElementChild?.tagName.toLowerCase() !== 'svg').map((el) => el.textContent?.trim()),
      ];
    },
    names,
  );

/**
 * The checks, then the picture: the whole page, or (`at`) the window with that part scrolled to its middle, so a phone's
 * bottom bar never covers it.
 */
async function check(page: Page, picture: string, at?: Locator) {
  await page.evaluate(() => document.fonts.ready);
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page)).toEqual([]);
  const size = page.viewportSize()!;
  const path = `test-results/layout-screens/1133c-a-${picture}-${size.width}-light.png`;
  if (at) {
    await at.evaluate((el) => el.scrollIntoView({ block: 'center' }));
    await page.screenshot({ path });
  } else await page.screenshot({ path, fullPage: true });
}

/** Opens the ⓘ named by its words, checks its pop-up holds them, pictures it, and closes it with Got it. */
async function openInfo(page: Page, words: string, title: string, picture: string, scope: Page | Locator = page) {
  await scope.getByRole('button', { name: words }).first().click();
  const dialog = page.getByRole('dialog', { name: title });
  await expect(dialog.getByText(words)).toBeVisible();
  // The window, not the whole page: a pop-up's scrim covers the window only.
  await check(page, picture, dialog);
  await dialog.getByRole('button', { name: 'Got it' }).click();
  await expect(dialog).toHaveCount(0);
}

/**
 * A row of buttons drawn as one group (la-4): the problems found, none when its visible buttons stand at least 8 px
 * apart and, side by side, share one height (as the group's list, one under another, each keeps its own, as
 * ButtonGroup.css draws every list).
 */
const oneGroup = (row: Locator) =>
  row.evaluate((el) => {
    const boxes = [...el.querySelectorAll('button')].filter((b) => b.getClientRects().length > 0).map((b) => b.getBoundingClientRect());
    const problems: string[] = boxes.length === 0 ? ['no visible button'] : [];
    const sideBySide = boxes.every((b) => Math.abs(b.top - boxes[0]!.top) < 1);
    if (sideBySide && new Set(boxes.map((b) => Math.round(b.height))).size > 1) problems.push(`heights ${boxes.map((b) => Math.round(b.height)).join(', ')}`);
    for (let i = 1; i < boxes.length; i++) {
      const [a, b] = [boxes[i - 1]!, boxes[i]!];
      const gap = Math.abs(b.top - a.top) < 1 ? b.left - a.right : b.top - a.bottom;
      if (gap < 7.5) problems.push(`gap ${Math.round(gap)} px`);
    }
    return problems;
  });

/**
 * Whether the card's ⓘ stands 0 to 12 px after the end of its fold row's drawn words. The words are measured by their
 * text nodes only: a range over the whole button also returns the boxes of its spans, and the label's span stretches
 * across its grid column, so it would measure the row, not the words.
 */
async function infoAfterWords(card: Locator, row: RegExp, words: string) {
  const [wordsEnd, info] = await Promise.all([
    card.getByRole('button', { name: row }).evaluate((el) => {
      const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      let end = -Infinity;
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        if (!node.textContent?.trim()) continue;
        const range = document.createRange();
        range.selectNodeContents(node);
        for (const rect of range.getClientRects()) end = Math.max(end, rect.right);
      }
      return end;
    }),
    card.getByRole('button', { name: words }).boundingBox(),
  ]);
  const gap = info!.x - wordsEnd;
  return gap >= 0 && gap <= 12 ? true : `the ⓘ is ${Math.round(gap)} px after the words`;
}

/** The ⓘ's drawn glyph: its form (small caps or not) and its height, to compare two ⓘ on one screen. */
const glyph = (info: Locator) =>
  info.locator('span').evaluate((el) => ({ variant: getComputedStyle(el).fontVariantCaps, height: Math.round(el.getBoundingClientRect().height) }));

const ORDER = 'When two have the same entry, the higher one wins.';
const FROM = 'From your library, or import a JSON or Markdown file. Newer additions sit on top, under any homebrew.';
const PRIVATE = 'Packs stay private to your account. Keep to what your table needs: names, numbers and short notes.';
const EMPTY = 'Import a pack file (JSON or Markdown, made with the converter skill or by hand), or convert a book with an AI.';
const TWO = 'Two packs offer it; one choice counts.';
const SAME_ID = 'The pack on top wins; the other copy stays one tap away in Rules.';
const UNDERLINED = 'The book’s changed words are underlined.';

/** A homebrew pack holding River Rules' rope under the same id, so its import preview lists the clash. */
const ROPE_ZINE = {
  format: 'tabletop-pack',
  formatVersion: 4,
  meta: { name: 'The Rope Zine', version: '0.1', kind: 'homebrew' },
  items: [{ id: 'rope-50ft', name: 'Rope, 50 ft' }],
};

/** River Rules' newer file: The Sunken Mill rewritten, so the update keeps the GM's words and offers Compare. */
const NEWER_RIVER = {
  format: 'tabletop-pack',
  formatVersion: 4,
  meta: { name: 'River Rules', version: '0.3', kind: 'setting' },
  classes: [{ id: 'lantern-warden', name: 'Lantern Warden', hitDie: 'd8' }],
  races: [{ id: 'marsh-folk', name: 'Marsh folk' }],
  items: [{ id: 'rope-50ft', name: 'Rope, 50 ft' }],
  statBlocks: [{ id: 'bog-lurker', name: 'Bog lurker', hp: '3d8', hpAverage: 13, fields: { AC: '6', Move: '60 ft', Attacks: '1 bite (1d6)' }, notes: 'Hides under still water.' }],
  options: [
    { id: 'lantern-oil', name: 'Lanterns need oil', default: 'on', changeLater: 'warn', choices: [{ id: 'on', name: 'Yes' }, { id: 'off', name: 'No' }] },
    { id: 'ac-style', name: 'Armour class', default: 'desc', changeLater: 'never', notes: 'Whether a better armour class is a higher number or a lower one.', choices: [{ id: 'asc', name: 'Ascending', notes: 'Higher is better.' }, { id: 'desc', name: 'Descending', notes: 'Lower is better.' }] },
    { id: 'ferry-tolls', name: 'Ferry tolls by the hour', default: 'off', changeLater: 'warn', manual: true, notes: 'The ferryman charges for every hour the crossing takes.', choices: [{ id: 'on', name: 'Yes' }, { id: 'off', name: 'No' }] },
  ],
  locations: [
    { id: 'sunken-mill', name: 'The Sunken Mill', playerView: { text: 'A tall mill on stilts over the race. Its wheel turns, slowly, over dry mud.', exits: [{ text: 'A plank bridge (east)' }] }, gm: { notes: 'Old Tam keeps it. A trapdoor under the millstone leads to the cellar.' } },
  ],
};

for (const size of [
  { width: 375, height: 812 },
  { width: 1180, height: 820 },
]) {
  test.describe(`#1133 C, group a (${size.width} px, light)`, () => {
    test.use({ viewport: size, colorScheme: 'light' });

    test('Setting rules: icons on the foot and a pack row, the homebrew picker, no order lines on the face', async ({ page }) => {
      await openSettingRules(page);
      await expect(page.getByText('Press and hold a row to move it.')).toHaveCount(0);
      await expect(page.getByText('When two have the same entry, the higher one wins.')).toHaveCount(0);
      await expect(page.getByText(/^From your library, or import/)).toHaveCount(0);
      expect(await iconless(page, '.setting-rules', ['Browse these rules', 'New homebrew entry', 'Update from a new file', 'Remove'])).toEqual([]);
      await check(page, 'setting-rules');
      // The ⓘ beside the heading and the one beside Add more setting rules draw alike: the second no longer sits inside
      // the label's small caps (finding 2).
      const [order, add] = await Promise.all([glyph(page.getByRole('button', { name: ORDER })), glyph(page.getByRole('button', { name: FROM }))]);
      expect(add).toEqual(order);
      expect(add.variant).toBe('normal');
      await openInfo(page, ORDER, 'The order of the setting rules', 'setting-rules-order-info');
      await openInfo(page, FROM, 'Add more setting rules', 'setting-rules-add-info');
      await page.getByRole('button', { name: '+ New homebrew entry' }).click();
      await expect(page.getByRole('group', { name: 'New homebrew entry' })).toBeVisible();
      expect(await iconless(page, '.setting-rules__confirm', ['Cancel'])).toEqual([]);
      await check(page, 'homebrew-picker');
    });

    test('Setting rules: a pack removed asks with icons on Remove and Cancel', async ({ page }) => {
      await openSettingRules(page);
      await page.getByRole('button', { name: /^Remove .* from this campaign$/ }).first().click();
      expect(await iconless(page, '.setting-rules', ['Remove', 'Cancel'])).toEqual([]);
      await check(page, 'remove-pack');
    });

    test('the import preview’s clash block: its ⓘ beside the label, drawn as every other ⓘ', async ({ page }) => {
      await openSettingRules(page);
      await page.getByLabel('Import a file').setInputFiles({ name: 'rope.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(ROPE_ZINE)) });
      await expect(page.getByText('Same item id as an attached pack')).toBeVisible();
      await expect(page.getByText(SAME_ID)).toHaveCount(0);
      expect((await glyph(page.getByRole('button', { name: SAME_ID }))).variant).toBe('normal');
      await check(page, 'pack-preview-clash');
      await openInfo(page, SAME_ID, 'Same item id as an attached pack', 'pack-preview-clash-info');
    });

    test('Rules for this campaign: a rule two packs offer, its ⓘ beside the folded row', async ({ page }) => {
      await page.goto('/layout.html?as=gm&clash=1');
      await campaignRow(page).click();
      await openTab(page, 'Rules');
      const card = page.locator('.rule-card', { has: page.getByRole('button', { name: /^Initiative ties/ }) });
      await expect(card.getByRole('button', { name: TWO })).toBeVisible();
      await expect(page.getByText(TWO)).toHaveCount(0);
      // The ⓘ beside the rule's words, as the optional rules' ⓘ beside their names: measured from the end of the drawn
      // words (not the fold row's box) on the short card, whose words fit one line at both widths.
      const short = page.locator('.rule-card', { has: page.getByRole('button', { name: /^Ac style/ }) });
      expect(await infoAfterWords(short, /^Ac style/, TWO)).toBe(true);
      await check(page, 'rule-card', card);
      await openInfo(page, TWO, 'Initiative ties between two lantern wardens on the same count', 'rule-card-info', card);
    });

    test('Setting rules: the New choice card a newly added pack offers, its ⓘ beside the rule’s words', async ({ page }) => {
      await page.goto('/layout.html?as=gm&la1133cA=rival');
      await campaignRow(page).click();
      await openTab(page, 'Rules');
      await page.getByRole('button', { name: 'From your library', exact: true }).click();
      await page.getByRole('button', { name: 'Add The Marsh Ledger to this campaign' }).click();
      // The ledger has an optional rule, so its choices come first.
      await page.getByRole('button', { name: 'Add to this campaign' }).click();
      const words = 'Two packs offer it; one choice counts for the campaign.';
      const card = page.locator('.rule-card', { has: page.getByRole('button', { name: words }) });
      await expect(card).toBeVisible();
      expect(await infoAfterWords(card, /^New choice for/, words)).toBe(true);
      await check(page, 'new-choice-card', card);
      await openInfo(page, words, 'New choice for ac style', 'new-choice-card-info', card);
    });

    test('a new campaign’s step 3: the rule card’s ⓘ beside its row', async ({ page }) => {
      await page.goto('/layout.html?as=gm&library=1');
      await page.getByRole('button', { name: '+ Start a new campaign (as GM)' }).click();
      await page.getByLabel('Campaign name').fill('The Lantern Road');
      await page.getByRole('button', { name: 'Next: setting rules' }).click();
      await page.getByRole('checkbox', { name: 'Pick River Rules' }).click();
      await page.getByRole('checkbox', { name: /^Pick A Very Long Homebrew/ }).click();
      await page.getByRole('button', { name: 'Next', exact: true }).click();
      const choice = page.getByRole('group', { name: 'Choice for ac style' });
      await expect(choice).toBeVisible();
      await check(page, 'new-campaign-rule-card', choice);
    });

    test('the pick list’s Allow all and Allow none', async ({ page }) => {
      await page.goto('/layout.html?as=gm&supplement=1');
      await page.getByRole('button', { name: '+ Start a new campaign (as GM)' }).click();
      await page.getByLabel('Campaign name').fill('The Lantern Road');
      await page.getByRole('button', { name: 'Next: setting rules' }).click();
      await page.getByRole('checkbox', { name: 'Pick River Rules' }).click();
      await page.getByRole('checkbox', { name: /^Pick The Reed Zine/ }).click();
      await page.getByRole('button', { name: 'Next', exact: true }).click();
      await page.getByRole('button', { name: 'Kin-classes: 0 of 16 allowed. Change' }).click();
      const list = page.getByRole('dialog', { name: 'Kin-classes' });
      await expect(list).toBeVisible();
      expect(await iconless(page, list, ['Allow all 16', 'Allow none'])).toEqual([]);
      await check(page, 'pick-list');
      // A preset's Use and Not now (R3-24) are not pictured: no preset on the layout page changes a rule, so its
      // pop-up has no buttons. Their icons are checked in jsdom (src/ui/ruleRows.test.tsx).
    });

    test('Compare: the ⓘ beside the book’s head, opened from inside the Compare pop-up', async ({ page }) => {
      await page.goto('/layout.html?as=gm&magic=1&refresh=1');
      await page.getByRole('button', { name: 'Account and device options' }).click();
      await page.getByRole('button', { name: RULES_LIBRARY }).click();
      await expect(page.getByText('River Rules').first()).toBeVisible();
      await page.getByLabel('Update River Rules from a file').setInputFiles({ name: 'river-rules.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(NEWER_RIVER)) });
      await expect(page.getByRole('heading', { name: 'Update River Rules' })).toBeVisible();
      await page.getByRole('button', { name: 'Compare The Sunken Mill, The Drowned Marches of the Lantern Coast' }).click();
      const compare = page.getByRole('dialog', { name: 'The Sunken Mill' });
      await expect(compare.getByText(UNDERLINED)).toHaveCount(0);
      // One ⓘ shows at each width: the top head's on a wide screen, the first part's on a narrow one.
      await expect(compare.getByRole('button', { name: UNDERLINED }).filter({ visible: true })).toHaveCount(1);
      // The head with its ⓘ stays level with "Your words" beside it (wide screen: both top heads show).
      if (size.width >= 1024) {
        const [mine, book] = await Promise.all([compare.getByText('Your words').first().boundingBox(), compare.locator('.library__compare-head--top').nth(1).boundingBox()]);
        expect(Math.abs(mine!.y + mine!.height / 2 - (book!.y + book!.height / 2)), 'level heads').toBeLessThanOrEqual(2);
      }
      await check(page, 'compare', compare);
      // The pop-up opened from inside a pop-up keeps its own form (CLAUDE.md; nit 8): its own reading pop-up, on top.
      await compare.getByRole('button', { name: UNDERLINED }).filter({ visible: true }).click();
      const info = page.getByRole('dialog', { name: 'The book’s new words' });
      await expect(info.getByText(UNDERLINED)).toBeVisible();
      await check(page, 'compare-info', info);
      await info.getByRole('button', { name: 'Got it' }).click();
      await expect(compare).toBeVisible();
    });

    // The three tests below open the layout page's scenes for this group (`?la1133cA=`, src/testing/la1133cAScenes.ts).
    test('the empty Rules library: the ⓘ beside Import a file', async ({ page }) => {
      await page.goto('/layout.html?as=gm&la1133cA=empty');
      await expect(campaignRow(page)).toBeVisible();
      await page.getByRole('button', { name: 'Account and device options' }).click();
      await page.getByRole('button', { name: RULES_LIBRARY }).click();
      await expect(page.getByText('Nothing in your library yet.')).toBeVisible();
      await expect(page.getByText(EMPTY)).toHaveCount(0);
      // The ⓘ at the right of Import a file, where an ⓘ stands beside what it explains.
      const [file, info] = await Promise.all([page.locator('.library__file-button').boundingBox(), page.getByRole('button', { name: EMPTY }).boundingBox()]);
      expect(info!.x, 'at the right').toBeGreaterThanOrEqual(file!.x + file!.width);
      await check(page, 'library-empty');
      await openInfo(page, EMPTY, 'Import a file', 'library-empty-info');
    });

    test('a preset’s Use and Not now, and adding a pack with an optional rule', async ({ page }) => {
      await page.goto('/layout.html?as=gm&la1133cA=options');
      await campaignRow(page).click();
      await openTab(page, 'Rules');
      // R3-24: Lamplit river turns Lanterns need oil back on, so its pop-up offers Use and Not now.
      await page.getByRole('button', { name: 'Optional rules, 1 changed' }).click();
      await page.getByRole('button', { name: 'Change rules for this campaign' }).click();
      await page.getByRole('group', { name: 'Presets' }).getByRole('button', { name: 'Lamplit river' }).click();
      const preset = page.getByRole('dialog', { name: 'Use Lamplit river?' });
      await expect(preset).toBeVisible();
      expect(await iconless(page, preset, ['Use Lamplit river', 'Not now'])).toEqual([]);
      await check(page, 'preset', preset);
      await preset.getByRole('button', { name: 'Not now' }).click();
      // R3-29: The Reed Almanac asks for its optional rule before it is added.
      await page.getByRole('button', { name: 'From your library', exact: true }).click();
      await page.getByRole('button', { name: 'Add The Reed Almanac to this campaign' }).click();
      await expect(page.getByRole('heading', { name: 'Optional rules for The Reed Almanac' })).toBeVisible();
      const choose = page.locator('.setting-rules', { has: page.getByRole('heading', { name: 'Optional rules for The Reed Almanac' }) });
      expect(await iconless(page, choose, ['Add to this campaign', 'Cancel'])).toEqual([]);
      await check(page, 'choose-options', choose.getByRole('button', { name: 'Add to this campaign' }));
    });

    test('the campaign’s homebrew: its buttons, the sheet layout offer, and its entry in the rules browser', async ({ page }) => {
      await page.goto('/layout.html?as=gm&la1133cA=homebrew');
      await campaignRow(page).click();
      await openTab(page, 'Rules');
      await page.getByRole('button', { name: "What's in it" }).click();
      const panel = page.getByRole('region', { name: "What's in The Drowned Marches homebrew" });
      await expect(panel).toBeVisible();
      expect(await iconless(page, '.setting-rules', ["What's in it", 'Edit character fields', 'Use this sheet layout'])).toEqual([]);
      // The window twice, the panel's buttons then River Rules' row in its middle: a phone's tab bar stays over the
      // middle of a whole-page picture.
      await check(page, 'homebrew-contents', panel.getByRole('button', { name: 'Edit character fields' }));
      await check(page, 'homebrew-contents-river', page.getByRole('button', { name: 'Sheet layout', exact: true }));
      await panel.getByRole('button', { name: 'Use this sheet layout' }).click();
      const offer = panel.getByRole('group', { name: 'Sheet layout of River Rules' });
      await expect(offer).toBeVisible();
      expect(await iconless(page, offer, ['Use this sheet layout', 'Not now'])).toEqual([]);
      await check(page, 'sheet-layout-offer', offer);

      await page.getByRole('button', { name: 'Browse these rules' }).click();
      await page.getByText(/^Spells: /).click();
      await page.locator('.rules-browser__entry').filter({ hasText: 'Glimmer' }).click();
      const level = page.getByRole('group', { name: 'Work out at level' });
      for (const name of ['Lower level', 'Higher level']) {
        const step = level.getByRole('button', { name });
        await expect(step.locator('svg')).toHaveCount(1);
        await expect(step).toHaveText('');
      }
      await check(page, 'rules-browser-level', level);

      // A narrow screen shows the entry alone, with its way back; a wide one keeps the list beside it.
      if (size.width < 1024) await page.getByRole('button', { name: '‹ Back to the list' }).click();
      await page.getByText(/^Items: /).click();
      await page.locator('.rules-browser__entry').filter({ hasText: 'Rope, 50 ft' }).click();
      const article = page.getByRole('article', { name: 'Rope, 50 ft' });
      await expect(article).toBeVisible();
      const other = article.getByRole('button', { name: /^See .* version$/ });
      await expect(other.locator('svg')).toHaveCount(1);
      expect(await iconless(page, article, ['Edit', 'Delete from homebrew'])).toEqual([]);
      // Two rows: the other version's, and Edit with Delete from homebrew.
      for (const row of await allOf(article.locator('.rules-browser__version-actions'), { atLeast: 2 })) expect(await oneGroup(row)).toEqual([]);
      await check(page, 'rules-browser-homebrew', article);
      await article.getByRole('button', { name: 'Delete from homebrew' }).click();
      const confirm = article.getByRole('group', { name: 'Delete Rope, 50 ft from the homebrew' });
      expect(await iconless(page, confirm, ['Delete', 'Cancel'])).toEqual([]);
      expect(await oneGroup(confirm.locator('.rules-browser__version-actions'))).toEqual([]);
      await check(page, 'rules-browser-delete', confirm);
      await confirm.getByRole('button', { name: 'Cancel' }).click();
      await other.click();
      expect(await iconless(page, article, ['Back to the one used', 'Use this version'])).toEqual([]);
      expect(await oneGroup(article.locator('.rules-browser__version-actions').first())).toEqual([]);
      await check(page, 'rules-browser-other-version', article);
      // R3-33's Back to the stack order: once River Rules' version is used by choice.
      await article.getByRole('button', { name: 'Use this version' }).click();
      await expect(article.getByRole('button', { name: 'Back to the stack order' })).toBeVisible();
      expect(await iconless(page, article, ['Back to the stack order'])).toEqual([]);
      await check(page, 'rules-browser-stack-order', article);
    });

    test('after an edit: “Make your edit count?” both ways', async ({ page }) => {
      await page.goto('/layout.html?as=gm&la1133cA=edit');
      await campaignRow(page).click();
      await openTab(page, 'Rules');
      await page.getByRole('button', { name: 'Browse these rules' }).click();
      await page.getByText(/^Items: /).click();
      await page.locator('.rules-browser__entry').filter({ hasText: 'Rope, 50 ft' }).click();
      await page.getByRole('article', { name: 'Rope, 50 ft' }).getByRole('button', { name: 'Edit as homebrew' }).click();
      const form = page.getByRole('form', { name: 'Edit Rope, 50 ft' });
      await form.getByLabel('Weight (coins)').fill('20');
      // Exact: the form's ⓘ beside Save is a button whose name starts "Saved in this campaign's homebrew" (group b).
      await form.getByRole('button', { name: 'Save', exact: true }).click();
      let ask = page.getByRole('dialog', { name: 'Make your edit count?' });
      await expect(ask.getByRole('button', { name: 'Put yours on top' })).toBeVisible();
      expect(await iconless(page, ask, ['Put yours on top', 'Keep the order'])).toEqual([]);
      await check(page, 'edit-higher', ask);
      await ask.getByRole('button', { name: 'Keep the order' }).click();
      ask = page.getByRole('dialog', { name: 'Make your edit count?' });
      await expect(ask.getByRole('button', { name: 'Use your edit' })).toBeVisible();
      expect(await iconless(page, ask, ['Use your edit', 'Keep the exception'])).toEqual([]);
      await check(page, 'edit-exception', ask);
    });

    test('a player’s Setting rules: the browser’s list, no line in the wide pane', async ({ page }) => {
      await page.goto('/layout.html?as=player');
      await campaignRow(page).click();
      await page.locator('.top-row').getByRole('button', { name: 'Menu' }).click();
      await page.getByRole('button', { name: 'Setting rules' }).click();
      await page.getByText(/^Items: /).click();
      await expect(page.getByText('Tap an entry to read it.')).toHaveCount(0);
      await check(page, 'player-rules-browser');
    });

    test('a pack’s import preview, then an entry in the rules browser', async ({ page }) => {
      await openSettingRules(page);
      await page.getByLabel('Import a file').setInputFiles({ name: 'zine.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(ZINE)) });
      await expect(page.getByRole('button', { name: 'Save to your library' })).toBeVisible();
      expect(await iconless(page, '.library__actions', ['Cancel'])).toEqual([]);
      await check(page, 'pack-preview');
      await page.getByRole('button', { name: 'Save to your library' }).click();
      await page.getByRole('button', { name: 'Browse these rules' }).click();
      await page.getByText(/^Stat blocks: /).click();
      await expect(page.getByText('Tap an entry to read it.')).toHaveCount(0);
      // Before a tap: on a wide screen the reading pane beside the list is empty (R4-28).
      await check(page, 'rules-browser-list');
      await page.locator('.rules-browser__entry').filter({ hasText: 'Carrion heron' }).click();
      // An entry of a library pack offers Edit as homebrew only; Edit is a homebrew entry's (jsdom: rulesIcons1133.test.tsx).
      expect(await iconless(page, '.rules-browser', ['Edit as homebrew'])).toEqual([]);
      await check(page, 'rules-browser');
    });

    test('the Rules library: Convert with an AI and the delete confirm', async ({ page }) => {
      await openLibrary(page);
      await page.getByRole('button', { name: 'Convert a book with an AI' }).click();
      await expect(page.getByText(/^Packs stay private/)).toHaveCount(0);
      await expect(page.getByRole('button', { name: /^Packs stay private/ })).toBeVisible();
      // The ⓘ on Copy the instructions' row at every width, at its right (finding 3).
      const [copy, info] = await Promise.all([page.getByRole('button', { name: 'Copy the instructions' }).boundingBox(), page.getByRole('button', { name: PRIVATE }).boundingBox()]);
      expect(Math.abs(copy!.y + copy!.height / 2 - (info!.y + info!.height / 2)), 'one row').toBeLessThanOrEqual(1);
      expect(info!.x, 'at the right of Copy').toBeGreaterThanOrEqual(copy!.x + copy!.width);
      await check(page, 'convert');
      await openInfo(page, PRIVATE, 'Your packs', 'convert-info');
      await openLibrary(page);
      await page.getByRole('button', { name: 'More for River Rules' }).click();
      await page.getByRole('button', { name: /^Delete from your library/ }).click();
      expect(await iconless(page, '.library', ['Delete for good', 'Cancel'])).toEqual([]);
      // The confirm in the middle of the window: on a phone the sticky Import a file bar covers it in a whole-page
      // picture.
      await check(page, 'library-delete', page.getByRole('button', { name: /^Delete for good/ }));
    });
  });
}
