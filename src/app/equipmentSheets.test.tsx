// @vitest-environment jsdom
// Equipment rules and Equipment lists from the Pack tab (spec pack-tab-lists-and-rules, Equipment rules, Equipment
// lists; page 85, 85-G1, 85-G2, approved 2026-12-10; ticket LR-9 #1030; seam B). Invented packs, rules and things only
// (hard rule 2). Purposes:
//   1. The tab's button group opens Equipment rules: each pack's gear's rules under its own name, the setting's first,
//      the headings as contents; a heading tapped shows its page, its words word for word, its source line under it.
//   2. A panel the pack keeps for the GM never reaches a player's Equipment rules; the GM reads it, marked "Only you".
//   3. With no gear's rules the sheet says so, and nothing else.
//   4. The tab's button group opens Equipment lists: one book table a type, with the columns its items carry and
//      "You have 1" where the character has it; the search, the packs and the type narrow it; nothing found says so.
//   5. A row opens the item's entry to read, with no Move to; ✕ comes back to the lists.
//   6. A player's lists hold what is for sale only, as Add item's do (ruled 2026-10-23).
//   7. Equipment lists' type is chips, the chosen one pressed with ✓ (F-074, 94-8B); 8. on a phone, one picker (94-P4).
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CampaignSetting } from '../modules/library/settingInPlay.ts';
import type { ResolvedEntry } from '../modules/library/stack.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { openTab } from '../testing/playerTabs.ts';
import { Root } from './App.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { gearRulesFor } from './EquipmentSheets.tsx';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

let world: FakeWorld;
let campaign = '';
let wren = '';
type User = ReturnType<typeof userEvent.setup>;

beforeEach(() => {
  world = createFakeDb();
  forgetCampaignSetting();
  localStorage.clear();
  window.history.replaceState(null, '', '/?new=pack');
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const entry = (pack: string, kind: string, id: string, name: string, data: Record<string, unknown>) => ({ id: `entry-${id}`, pack_id: pack, kind, pack_entry_id: id, name, data: { id, name, ...data } });

/** Wren (Sam's) in a campaign with the Fen's rules and a zine: gear's rules in both, weapons and gear in both. */
function gearWorld({ rules = true }: { rules?: boolean } = {}) {
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const sam = world.addPerson('sam@lantern.example', 'Sam');
  campaign = world.addCampaign('The Ash Barrows', gm);
  wren = world.addCharacter(campaign, 'Wren', { ownerId: sam });
  world.addMember(campaign, sam, 'player', wren);
  Object.assign(world.tables.campaigns.find((c) => c.id === campaign)!, { settings: { encumbrance: { mode: 'coin' } } });
  world.tables.packs.push(
    { id: 'pack-fen', owner_user_id: gm, campaign_id: null, name: 'Fen Rules', version: '1', kind: 'setting', format_version: 2, source: '', notes: '', updated_at: '2026-10-18T12:00:00Z' },
    { id: 'pack-zine', owner_user_id: gm, campaign_id: null, name: 'Mire Zine', version: '1', kind: 'supplement', format_version: 2, source: '', notes: '', updated_at: '2026-10-18T12:00:00Z' },
  );
  world.tables.library_entries.push(
    entry('pack-fen', 'rulesSet', 'fen-rules', 'Fen rules', {
      encumbrance: { mode: 'coin', coin: { maxLoadCoin: 1200, tiers: [{ label: 'Light', max: 400, movement: '125' }, { label: 'Laden', max: 1200, movement: '60' }], overMax: 'Stuck in the mud' } },
      currency: [{ key: 'heron', label: 'herons', valueInBase: 1 }],
      itemCategories: [
        { id: 'weapon', name: 'Weapons', order: 1 },
        { id: 'gear', name: 'Gear', order: 2 },
      ],
    }),
    entry('pack-fen', 'item', 'eel-knife', 'Eel knife', { category: 'weapon', weightCoin: 10, value: { heron: 3 }, weapon: { damage: '1d4', qualities: ['Melee', 'Thrown'] }, description: 'A thin blade for gutting eels.' }),
    entry('pack-fen', 'item', 'storm-lantern', 'Storm lantern', { category: 'gear', weightCoin: 30, value: { heron: 4 } }),
    entry('pack-fen', 'item', 'glow-ring', 'Glow ring', { category: 'gear', weightCoin: 1, forSale: false }),
    entry('pack-zine', 'item', 'reed-bow', 'Reed bow', { category: 'weapon', weightCoin: 30, weapon: { damage: '1d6', qualities: ['Missile'] } }),
  );
  if (rules) {
    world.tables.library_entries.push(
      entry('pack-fen', 'gmReferencePanel', 'fen-gear', 'Equipment', {
        title: 'Equipment',
        rulesFor: 'gear',
        entries: [
          { heading: 'Buying gear', text: 'Start with the coin you rolled.', source: 'p. 40' },
          { heading: 'Weight', text: 'Weight is counted in coins.' },
        ],
      }),
      entry('pack-fen', 'gmReferencePanel', 'fen-loads', 'Loads', { title: 'Loads', rulesFor: 'gear', entries: [{ heading: 'Heavy packs', text: 'A heavy pack slows the walker.' }] }),
      entry('pack-fen', 'gmReferencePanel', 'fen-smugglers', 'Smugglers', { title: 'Smugglers', rulesFor: 'gear', gmOnly: true, entries: [{ heading: 'Night market', text: 'They sell at night.' }] }),
      entry('pack-zine', 'gmReferencePanel', 'zine-gear', 'Item loads', { title: 'Item loads', rulesFor: 'gear', entries: [{ heading: 'Counting', text: 'Each thing counts as one.' }] }),
    );
  }
  world.tables.campaign_packs.push(
    { id: 'link-fen', campaign_id: campaign, pack_id: 'pack-fen', pack_name: 'Fen Rules', option_choices: {}, priority: 1 },
    { id: 'link-zine', campaign_id: campaign, pack_id: 'pack-zine', pack_name: 'Mire Zine', option_choices: {}, priority: 2 },
  );
  world.tables.inventory_lines.push({
    id: 'line-knife', campaign_id: campaign, actor_id: wren, location_id: null, library_entry_id: 'entry-eel-knife', name: 'Eel knife', category: 'weapon', weight_coin: 10, slots: null, stack: 1, qty: 1,
    container_line_id: null, equipped: false, how_got: 'found', cost: '', notes: '', item_data: {}, source_pack_id: 'pack-fen', source_entry_id: 'eel-knife', charges_left: null, charges_hidden: false,
    charges_used: 0, spent_shown: false, last_roll: null, pinned: false, at_hand_hidden: false, approval: 'approved', per_units: 1, version: 1, created_at: '2026-10-23T10:00:00Z',
  });
  world.signInAs(sam);
}

async function openSheet(name: 'Equipment rules' | 'Equipment lists'): Promise<User> {
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
  await openTab(user, 'Pack');
  await screen.findByRole('heading', { name: 'Wren’s pack' });
  await user.click(await screen.findByRole('button', { name: 'Equipment' }));
  const opens = within(await screen.findByRole('group', { name: 'Equipment' }));
  await user.click(opens.getByRole('button', { name: name === 'Equipment rules' ? 'Rules' : 'Lists' }));
  await screen.findByRole('dialog', { name });
  return user;
}

const sheet = (name: string) => within(screen.getByRole('dialog', { name }));

describe('Equipment rules (85-G1)', () => {
  it('sets out each pack’s gear’s rules under its name, the headings as contents', async () => {
    gearWorld();
    const user = await openSheet('Equipment rules');
    const rules = sheet('Equipment rules');
    const contents = within(rules.getByRole('navigation', { name: 'Contents' }));
    expect(contents.getAllByRole('heading').map((h) => h.textContent)).toEqual(['Fen Rules', 'Mire Zine']);
    expect(contents.getAllByRole('button').map((b) => b.textContent)).toEqual(['Equipment', 'Loads', 'Item loads']);
    // The first page is open: its words word for word, its sub-headings, its source line.
    expect(contents.getByRole('button', { name: 'Equipment' }).getAttribute('aria-current')).toBe('true');
    const page = within(rules.getByRole('article'));
    expect(page.getByRole('heading', { level: 3 }).textContent).toBe('Equipment');
    expect(page.getAllByRole('heading', { level: 4 }).map((h) => h.textContent)).toEqual(['Buying gear', 'Weight']);
    expect(page.getByText('Start with the coin you rolled.')).toBeTruthy();
    expect(page.getByText('Fen Rules, Equipment, p. 40')).toBeTruthy();
    // Another heading shows its page.
    await user.click(contents.getByRole('button', { name: 'Item loads' }));
    expect(within(rules.getByRole('article')).getByText('Each thing counts as one.')).toBeTruthy();
    expect(within(rules.getByRole('article')).getByText('Mire Zine, Item loads')).toBeTruthy();
  });

  // Purpose (F-072, #1367): a rule a pack writes as plain words, a line each, with bare heading lines and a table
  // whose cells are split by "|", reads as the book sets it out: each heading a heading, each line a paragraph, the
  // table a real table with its head row; never one run of words with the bars in it.
  it('sets out plain words’ lines, heading lines and a “|” table', async () => {
    gearWorld();
    world.tables.library_entries.push(
      entry('pack-fen', 'gmReferencePanel', 'fen-burden', 'Burden', {
        title: 'Burden',
        rulesFor: 'gear',
        entries: [
          {
            heading: 'Carrying',
            text: 'Tracking the load\nCount every coin a walker carries.\nTreasure weights\nTreasure | Weight in coins\nCoin (any kind) | 1\nRing | 10\nThe table is for treasure only.',
          },
        ],
      }),
    );
    const user = await openSheet('Equipment rules');
    const rules = sheet('Equipment rules');
    await user.click(within(rules.getByRole('navigation', { name: 'Contents' })).getByRole('button', { name: 'Burden' }));
    const page = within(rules.getByRole('article'));
    expect(page.getAllByRole('heading', { level: 4 }).map((h) => h.textContent)).toEqual(['Carrying', 'Tracking the load', 'Treasure weights']);
    expect(page.getByText('Count every coin a walker carries.').tagName).toBe('P');
    expect(page.getByText('The table is for treasure only.').tagName).toBe('P');
    const table = within(page.getByRole('table'));
    expect(table.getAllByRole('columnheader').map((c) => c.textContent)).toEqual(['Treasure', 'Weight in coins']);
    expect(table.getAllByRole('row').slice(1).map((r) => within(r).getAllByRole('cell').map((c) => c.textContent))).toEqual([
      ['Coin (any kind)', '1'],
      ['Ring', '10'],
    ]);
    expect(page.queryByText(/\|/)).toBeNull();
  });

  it('never shows a player the GM’s panel', async () => {
    gearWorld();
    await openSheet('Equipment rules');
    expect(sheet('Equipment rules').queryByText('Smugglers')).toBeNull();
    expect(sheet('Equipment rules').queryByText('Only you')).toBeNull();
  });

  it('says so when the setting rules have no gear’s rules', async () => {
    gearWorld({ rules: false });
    await openSheet('Equipment rules');
    expect(sheet('Equipment rules').getByText('These setting rules have no equipment rules yet.')).toBeTruthy();
    expect(sheet('Equipment rules').queryByRole('navigation')).toBeNull();
  });
});

describe('the gear’s rules a reader may read', () => {
  const panel = (id: string, title: string, gmOnly: boolean): ResolvedEntry =>
    ({ packId: 'fen', kind: 'gmReferencePanel', packEntryId: id, name: title, data: { id, title, rulesFor: 'gear', ...(gmOnly ? { gmOnly: true } : {}), entries: [{ heading: 'One', text: 'Words.' }] }, alsoIn: [], preferred: false }) as ResolvedEntry;
  const setting = {
    packs: [],
    items: [],
    rulesSets: [],
    all: [panel('open', 'Open rules', false), panel('secret', 'Secret rules', true)],
    ruleSources: [{ packId: 'fen', name: 'Fen Rules', shortName: 'Fen', kind: 'setting', rules: [], choices: {} }],
  } as unknown as Pick<CampaignSetting, 'packs' | 'all' | 'ownEntries' | 'ruleSources' | 'items' | 'rulesSets' | 'ruleGroups'>;

  // Purpose: the GM reads a panel the pack keeps for the GM, marked as such; a player never does (hard rule 5, B7).
  it('gives the GM the GM’s panel, marked, and a player none', () => {
    expect(gearRulesFor(setting, true)[0]!.sections.map((s) => [s.title, s.gmOnly])).toEqual([
      ['Open rules', false],
      ['Secret rules', true],
    ]);
    expect(gearRulesFor(setting, false)[0]!.sections.map((s) => s.title)).toEqual(['Open rules']);
  });
});

describe('Equipment lists (85-G2)', () => {
  const tableNames = () => sheet('Equipment lists').getAllByRole('table').map((t) => t.querySelector('caption')!.textContent);
  const rowNames = () => sheet('Equipment lists').getAllByRole('button', { name: /^(Eel knife|Reed bow|Storm lantern|Glow ring)/ }).map((b) => b.querySelector('b')!.textContent);

  it('gives one book table a type, with its columns and “You have 1”', async () => {
    gearWorld();
    await openSheet('Equipment lists');
    expect(tableNames()).toEqual(['Weapons', 'Gear']);
    const weapons = within(sheet('Equipment lists').getByRole('region', { name: 'Weapons' }));
    expect(weapons.getAllByRole('columnheader').map((h) => h.textContent)).toEqual(['Item', 'Cost', 'Weight', 'Damage', 'Qualities', '']);
    expect(weapons.getByRole('row', { name: /Eel knife/ }).textContent).toContain('You have 1');
    expect(weapons.getByRole('row', { name: /Eel knife/ }).textContent).toContain('1d4');
    expect(weapons.getByRole('row', { name: /Reed bow/ }).textContent).not.toContain('You have');
    // Both packs have items, so each row names its pack.
    expect(weapons.getByRole('row', { name: /Reed bow/ }).textContent).toContain('Mire Zine');
  });

  // Purpose: a rules set an option switches off names no type and gives no order (#1971): the types keep the setting's.
  it('takes no type’s name from a rules set an option switches off', async () => {
    gearWorld();
    world.tables.library_entries.push(
      entry('pack-zine', 'option', 'zine-words', 'Zine words', { default: 'off', choices: [{ id: 'off', name: 'Off' }, { id: 'on', name: 'On' }] }),
      entry('pack-zine', 'rulesSet', 'zine-rules', 'Zine rules', { option: 'zine-words', itemCategories: [{ id: 'gear', name: 'Oddments', order: 0 }] }),
    );
    await openSheet('Equipment lists');
    expect(tableNames()).toEqual(['Weapons', 'Gear']);
  });

  it('narrows by the search, the packs and the type, and says when nothing is found', async () => {
    gearWorld();
    const user = await openSheet('Equipment lists');
    await user.type(sheet('Equipment lists').getByLabelText('Search the lists'), 'bow');
    expect(rowNames()).toEqual(['Reed bow']);
    await user.clear(sheet('Equipment lists').getByLabelText('Search the lists'));
    await user.click(sheet('Equipment lists').getByRole('button', { name: 'Gear' }));
    expect(tableNames()).toEqual(['Gear']);
    await user.click(sheet('Equipment lists').getByRole('button', { name: 'All' }));
    await user.click(sheet('Equipment lists').getByRole('button', { name: 'All packs ▾' }));
    const packs = within(await screen.findByRole('dialog', { name: 'Packs' }));
    await user.click(packs.getByRole('checkbox', { name: 'Pick Fen Rules' }));
    await user.click(packs.getByRole('button', { name: 'Show 1 pack' }));
    expect(rowNames()).toEqual(['Reed bow']);
    await user.type(sheet('Equipment lists').getByLabelText('Search the lists'), 'lantern');
    expect(sheet('Equipment lists').getByRole('status').textContent).toBe('Nothing found for “lantern”.');
  });

  it('opens a row’s entry to read, with no Move to, and comes back', async () => {
    gearWorld();
    const user = await openSheet('Equipment lists');
    await user.click(sheet('Equipment lists').getByRole('button', { name: /^Eel knife/ }));
    const read = within(await screen.findByRole('dialog', { name: 'Eel knife' }));
    expect(read.getByText('A thin blade for gutting eels.')).toBeTruthy();
    expect(read.queryByText('Move to')).toBeNull();
    await user.click(read.getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog', { name: 'Eel knife' })).toBeNull();
    expect(screen.getByRole('dialog', { name: 'Equipment lists' })).toBeTruthy();
  });

  // 7. F-074 (ff-8; 94-8B; #1374): the type is chips, All first, every type in view; the chosen chip is pressed and
  //    says ✓ before its name, so the choice never leans on colour alone.
  it('shows the type as chips, the chosen one pressed with ✓', async () => {
    gearWorld();
    const user = await openSheet('Equipment lists');
    const group = within(sheet('Equipment lists').getByRole('group', { name: 'Type' }));
    const chips = () => group.getAllByRole('button');
    expect(chips().map((c) => c.textContent)).toEqual(['✓ All', 'Weapons', 'Gear']);
    expect(chips().every((c) => c.classList.contains('chip'))).toBe(true);
    await user.click(group.getByRole('button', { name: 'Gear' }));
    expect(chips().map((c) => c.getAttribute('aria-pressed'))).toEqual(['false', 'false', 'true']);
    expect(group.getByRole('button', { name: 'Gear' }).textContent).toBe('✓ Gear');
    expect(tableNames()).toEqual(['Gear']);
  });

  // 8. F-074 (ff-8; 94-P4; #1374): on a phone the type is one picker, "Type: All ▾"; a type picked from it narrows the
  //    lists, and the face then names it.
  it('shows the type as one picker on a phone', async () => {
    // A phone's width: the pretend browser has no matchMedia, so the test gives one that matches the phone's query only.
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: query === '(max-width: 599px)', media: query, addEventListener: () => undefined, removeEventListener: () => undefined }));
    gearWorld();
    const user = await openSheet('Equipment lists');
    const lists = sheet('Equipment lists');
    expect(lists.queryByRole('group', { name: 'Type' })).toBeNull();
    const picker = lists.getByRole('combobox', { name: 'Type' });
    expect(within(picker).getAllByRole('option').map((o) => o.textContent)).toEqual(['All', 'Weapons', 'Gear']);
    expect(picker.parentElement!.textContent).toContain('Type: All▾');
    await user.selectOptions(picker, 'Weapons');
    expect(tableNames()).toEqual(['Weapons']);
    expect(picker.parentElement!.textContent).toContain('Type: Weapons▾');
  });

  it('holds what is for sale only, for a player', async () => {
    gearWorld();
    await openSheet('Equipment lists');
    expect(rowNames()).toEqual(['Eel knife', 'Reed bow', 'Storm lantern']);
  });
});
