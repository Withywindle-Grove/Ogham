// @vitest-environment jsdom
// A table where a spell's notes name it, and links in an item's notes (ticket #623, PP5; docs/specs/player-pack-loop.md,
// pp-9 and pp-10, seam 2; rulings pp-9 and pp-10 in docs/design/rulings/player-pack-loop-a-2026-12-05.md). The screens
// rendered over an invented setting read by the setting reader, on the stand-in database. Invented names only (hard
// rule 2). Purposes:
//   On the Magic tab, a player's opened spell draws the table its notes name by id where it stands, titled with the
//   table's name, its die over the rows' ranges and each row's result.
//   A GM-only table its notes name draws nothing for a player, not even its title, and a reference naming no table
//   draws nothing; the rest of the notes still read.
//   In the rules browser, a spell's notes in blocks draw the table they name, in the notes' place.
//   On the library's browse page, a class ability's note draws the table it names under the ability's name.
//   On the Pack tab, an item's notes draw their link marks as links: one naming a thing the player's setting holds
//   opens its book entry, without the fields the pack keeps from players; one naming what the player may not see (a
//   creature, GM-only) is its label in plain words, never the raw mark.
//   On the Pack tab, a spell that an item's notes name opens the spell's pop-up, to read, with no Cast (#2143); one the
//   player's setting lacks is its label. The item's row reads the same words with no raw mark. Where no character reads, a spell's link is its label.
//   An item's entry (a shop row's, Add item's) draws its notes' links the same way, over what the reader's setting
//   holds: the GM's read, which holds the creature, opens it; the screen decides nothing.
import { cleanup, render, screen, within } from '@testing-library/react';
import { openTab } from '../testing/playerTabs.ts';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { forgetFileLinks } from '../core/files.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import type { EntryKind } from '../modules/library/packFile.ts';
import { Root } from './App.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { ItemEntry } from './ItemEntry.tsx';
import { linkDetailsOf } from './placeLinesAtHand.ts';
import { RulesBrowser } from './RulesBrowser.tsx';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

let world: FakeWorld;

beforeEach(() => {
  world = createFakeDb();
  forgetFileLinks();
  forgetCampaignSetting();
  sessionStorage.clear();
  localStorage.clear();
  window.history.replaceState(null, '', '/');
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

/** A table players may read (`gmOnly: false`, 07 GM-only sections): where a marsh light drifts. */
const DRIFT = {
  gmOnly: false,
  die: 'd4',
  rows: [
    { min: 1, max: 2, result: 'Toward the water' },
    { min: 3, max: 4, result: 'Toward the caster' },
  ],
};
/** A table the GM alone reads (a table is the GM's unless marked): what the lurker whispers. */
const WHISPER = { die: 'd6', rows: [{ min: 1, max: 6, result: 'Your name, backwards' }] };

const MARSH_LIGHT_NOTES = {
  blocks: [{ p: 'A pale light over still water.' }, { tableRef: 'light-drift' }, { tableRef: 'lurker-whisper' }, { tableRef: 'no-such-table' }, { p: 'It fades at dawn.' }],
};

/** Reed, a level 1 Lantern Warden whose prepared Marsh light names two tables in its notes, on the Magic tab. */
async function reedOnTheMagicTab() {
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const me = world.addPerson('sam@lantern.example', 'Sam');
  const campaign = world.addCampaign('The Ash Barrows', gm);
  world.tables.packs.push({ id: 'pack-fen', owner_user_id: gm, campaign_id: null, name: 'Fen Rules', version: '1', kind: 'setting', format_version: 2, source: '', notes: '', updated_at: '2026-10-18T12:00:00Z' });
  const entry = (kind: string, id: string, name: string, data: Record<string, unknown>) =>
    world.tables.library_entries.push({ id: `entry-${id}`, pack_id: 'pack-fen', kind, pack_entry_id: id, name, data: { id, name, ...data } });
  entry('rulesSet', 'fen-rules', 'Fen rules', { abilities: [{ key: 'STR', short: 'Strength', name: 'Strength' }], saveCategories: [{ key: 'R', name: 'Save vs river' }] });
  entry('class', 'lantern-warden', 'Lantern Warden', {
    spellcasting: { listId: 'warden-list', type: 'divine', castingType: 'divine' },
    progression: [{ level: 1, hitDice: '1d8', thac0: 19, saves: { R: 12 }, spellSlots: [2] }],
  });
  entry('hook', 'fill-level', 'fill-level', { kind: 'fill', when: 'levelUp', from: 'classProgression', target: ['hitDice', 'attack', 'saves', 'spellSlots'] });
  entry('spell', 'marsh-light', 'Marsh light', { range: '30 ft', notes: MARSH_LIGHT_NOTES });
  entry('spellList', 'warden-list', 'Warden spells', { levels: [{ level: 1, spells: ['marsh-light'] }] });
  entry('table', 'light-drift', 'Where the light drifts', DRIFT);
  entry('table', 'lurker-whisper', 'What the lurker whispers', WHISPER);
  world.tables.campaign_packs.push({ id: 'link-fen', campaign_id: campaign, pack_id: 'pack-fen', pack_name: 'Fen Rules', option_choices: {}, overrides: {}, priority: 1 });
  const reed = world.addCharacter(campaign, 'Reed', { ownerId: me });
  Object.assign(world.tables.actors.find((a) => a.id === reed)!, { level: 1, hp_current: 6, hp_max: 6, fields: { STR: 10 }, classes: [{ classRef: 'lantern-warden', level: 1, xp: 0 }] });
  world.tables.character_play.push({ actor_id: reed, campaign_id: campaign, prepared: [{ spell: 'marsh-light', level: 1 }], spells_cast: {}, uses_spent: {}, ac_override: null, form_id: null, version: 1 });
  world.addMember(campaign, me, 'player', reed);
  world.signInAs(me);
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
  await openTab(user, 'Magic');
  const level = within(await screen.findByRole('region', { name: 'Level 1, 2 a day' }));
  await user.click(await level.findByRole('button', { name: /^Marsh light, / }));
  return within(await screen.findByRole('dialog', { name: 'Marsh light, 1 of 1 left today' }));
}

/** A table's words as drawn: its caption, then each row's cells, header row first. */
const tableWords = (table: HTMLElement) => [table.querySelector('caption')?.textContent ?? '', ...[...table.querySelectorAll('tr')].map((tr) => [...tr.children].map((c) => c.textContent).join(' | '))];

describe('a table a spell’s notes name (pp-9)', () => {
  it('the Magic tab’s opened spell draws it where it stands, titled, its die over the rows', async () => {
    const sheet = await reedOnTheMagicTab();
    const table = sheet.getByRole('table', { name: 'Where the light drifts' });
    expect(tableWords(table)).toEqual(['Where the light drifts', 'd4 | ', '1–2 | Toward the water', '3–4 | Toward the caster']);
    // Where it stands: after the first paragraph, before the last.
    const text = sheet.getByText('A pale light over still water.').closest('.rule-text')!;
    const order = [...text.children].map((c) => (c.querySelector('table') ? 'table' : c.textContent));
    expect(order).toEqual(['A pale light over still water.', 'table', 'It fades at dawn.']);
  });

  it('a GM-only table draws nothing for a player, title included, and a reference naming none draws nothing', async () => {
    const sheet = await reedOnTheMagicTab();
    expect(sheet.getAllByRole('table')).toHaveLength(1);
    expect(sheet.queryByText(/lurker whispers/)).toBeNull();
    expect(sheet.queryByText(/Your name, backwards/)).toBeNull();
    expect(sheet.queryByText(/no-such-table|No such table/i)).toBeNull();
    expect(sheet.getByText('It fades at dawn.')).toBeTruthy();
  });
});

const entry = (packId: string, kind: EntryKind, packEntryId: string, name: string, data: Record<string, unknown> = {}) => ({ packId, kind, packEntryId, name, data: { id: packEntryId, name, ...data } });

describe('the rules browser and the library’s browse page (pp-9)', () => {
  it('the rules browser draws the table a spell’s notes name, in the notes’ place', async () => {
    // A player's read of the setting: the GM-only table never reached the device.
    const entries = [entry('fen', 'spell', 'marsh-light', 'Marsh light', { range: '30 ft', notes: MARSH_LIGHT_NOTES }), entry('fen', 'table', 'light-drift', 'Where the light drifts', DRIFT)];
    render(<RulesBrowser gm={false} entries={entries} />);
    await userEvent.click(screen.getByRole('button', { name: /Marsh light/ }));
    const notes = screen.getByText('Notes').closest('.rules-browser__line') as HTMLElement;
    expect(tableWords(within(notes).getByRole('table', { name: 'Where the light drifts' }))).toEqual(['Where the light drifts', 'd4 | ', '1–2 | Toward the water', '3–4 | Toward the caster']);
    expect(within(notes).getByText('A pale light over still water.')).toBeTruthy();
    expect(within(notes).getAllByRole('table')).toHaveLength(1);
    expect(screen.queryByText(/lurker whispers/)).toBeNull();
  });

  it('a class ability’s note on the library’s browse page draws the table it names under the ability', async () => {
    // One pack's entries without a stack: the library's Browse.
    const entries = [
      entry('fen', 'class', 'lantern-warden', 'Lantern Warden', {
        abilities: [{ name: 'Lantern sight', note: { blocks: [{ p: 'The warden reads the drifting light.' }, { tableRef: 'light-drift' }] } }],
      }),
      entry('fen', 'table', 'light-drift', 'Where the light drifts', DRIFT),
    ];
    render(<RulesBrowser gm={false} entries={entries} />);
    await userEvent.click(screen.getByRole('button', { name: /Lantern Warden/ }));
    const ability = screen.getByText('Lantern sight').closest('.rules-browser__line') as HTMLElement;
    expect(within(ability).getByText('The warden reads the drifting light.')).toBeTruthy();
    expect(tableWords(within(ability).getByRole('table', { name: 'Where the light drifts' }))).toEqual(['Where the light drifts', 'd4 | ', '1–2 | Toward the water', '3–4 | Toward the caster']);
  });
});

const LANTERN_NOTES = 'Burns a [[item:fen-candle|fen candle]] a night; a [[statBlock:bog-lurker|bog lurker]] shuns it.';

/** Wren of the Ash Barrows, holding a reed lantern whose notes name a candle (an item) and a bog lurker (a creature). */
function lanternWorld() {
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const sam = world.addPerson('wren@lantern.example', 'Sam');
  const campaign = world.addCampaign('The Ash Barrows', gm);
  world.tables.packs.push({ id: 'pack-fen', owner_user_id: gm, campaign_id: null, name: 'Fen Rules', version: '1', kind: 'setting', format_version: 2, source: '', notes: '', updated_at: '2026-10-18T12:00:00Z' });
  const add = (kind: string, id: string, name: string, data: Record<string, unknown>) =>
    world.tables.library_entries.push({ id: `entry-${id}`, pack_id: 'pack-fen', kind, pack_entry_id: id, name, data: { id, name, ...data } });
  add('rulesSet', 'fen-rules', 'Fen rules', { abilities: [{ key: 'STR', short: 'Strength', name: 'Strength' }] });
  const notes = LANTERN_NOTES;
  add('item', 'reed-lantern', 'Reed lantern', { category: 'gear', weightCoin: 10, value: { gp: 2 }, notes });
  // The candle's maker is the GM's: kept apart, where players can't read it (as the database does on import).
  add('item', 'fen-candle', 'Fen candle', { category: 'gear', weightCoin: 1, description: 'A stub of rush and tallow.' });
  world.tables.library_entry_secrets.push({ id: 'entry-fen-candle', pack_id: 'pack-fen', data: { gmOnly: ['maker'], maker: 'The drowned chandler' } });
  add('statBlock', 'bog-lurker', 'Bog lurker', { description: 'A thing of reeds and mud.' });
  world.tables.campaign_packs.push({ id: 'link-fen', campaign_id: campaign, pack_id: 'pack-fen', pack_name: 'Fen Rules', option_choices: {}, overrides: {}, priority: 1 });
  const wren = world.addCharacter(campaign, 'Wren', { ownerId: sam, approval: 'approved' });
  world.addMember(campaign, sam, 'player', wren);
  world.tables.inventory_lines.push({
    id: 'line-lantern', campaign_id: campaign, actor_id: wren, location_id: null, library_entry_id: 'entry-reed-lantern', name: 'Reed lantern',
    category: 'gear', weight_coin: 10, slots: null, stack: 1, qty: 1, container_line_id: null, equipped: false, how_got: 'found', cost: '', notes: '',
    item_data: { id: 'reed-lantern', name: 'Reed lantern', category: 'gear', notes }, source_pack_id: 'pack-fen', source_entry_id: 'reed-lantern', charges_left: null, charges_hidden: false, charges_used: 0, spent_shown: false, last_roll: null,
    pinned: false, at_hand_hidden: false, approval: 'approved', per_units: 1, version: 1, created_at: '2026-11-18T10:00:00Z',
  });
  world.signInAs(sam);
}

async function openPack() {
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
  await openTab(user, 'Pack');
  await screen.findByRole('heading', { name: 'Wren’s pack' });
  return user;
}

describe('links in an item’s notes (pp-10)', () => {
  it('the Pack tab’s item sheet draws them: a thing the player may read opens its entry, a creature stays words', async () => {
    lanternWorld();
    const user = await openPack();
    const rows = await screen.findAllByRole('button', { name: /^Reed lantern/ });
    await user.click(rows[rows.length - 1]!);
    const sheet = within(await screen.findByRole('dialog', { name: 'Reed lantern' }));
    const words = sheet.getByText((_, el) => el?.tagName === 'P' && /^Burns a fen candle a night; a bog lurker shuns it\.$/.test(el.textContent ?? ''));
    expect(words.textContent).not.toContain('[[');
    // The creature is GM-only: never on the player's device, so its label is plain words, not a link.
    expect(within(words).queryByRole('link', { name: 'bog lurker' })).toBeNull();
    const candle = await within(words).findByRole('link', { name: 'fen candle' });
    await user.click(candle);
    const entry = within(await screen.findByRole('dialog', { name: 'Fen candle' }));
    expect(entry.getByText(/A stub of rush and tallow\./)).toBeTruthy();
    expect(entry.queryByText(/drowned chandler/)).toBeNull();
  });

  it('a spell an item’s notes name opens its pop-up with no Cast; one the setting lacks is its label', async () => {
    lanternWorld();
    const notes = 'Scratched with [[spell:marsh-light|a pale word]] and [[spell:lost-word|a lost one]].';
    world.tables.library_entries.push({ id: 'entry-marsh-light', pack_id: 'pack-fen', kind: 'spell', pack_entry_id: 'marsh-light', name: 'Marsh light', data: { id: 'marsh-light', name: 'Marsh light', range: '30 ft', notes: 'A pale light over still water.' } });
    (world.tables.inventory_lines[0]!.item_data as Record<string, unknown>).notes = notes;
    const user = await openPack();
    const rows = await screen.findAllByRole('button', { name: /^Reed lantern/ });
    expect(rows[rows.length - 1]!.textContent).toContain('Scratched with a pale word and a lost one.');
    expect(document.body.textContent).not.toContain('[[');
    await user.click(rows[rows.length - 1]!);
    const sheet = within(await screen.findByRole('dialog', { name: 'Reed lantern' }));
    await user.click(await sheet.findByRole('link', { name: 'a pale word' }));
    const spell = within(await screen.findByRole('dialog', { name: 'Marsh light' }));
    expect(spell.getByText('A pale light over still water.')).toBeTruthy();
    expect(spell.queryByRole('button', { name: /^Cast/ })).toBeNull();
    await user.click(spell.getByRole('button', { name: 'Close' }));
    expect(sheet.getAllByRole('link').map((l) => l.textContent)).toEqual(['a pale word']);
    expect(sheet.getByText((_, el) => el?.tagName === 'P' && el.textContent === 'Scratched with a pale word and a lost one.')).toBeTruthy();
    cleanup();

    const lantern = { packId: 'pack-fen', kind: 'item', packEntryId: 'reed-lantern', name: 'Reed lantern', data: { notes } };
    const word = { packId: 'pack-fen', kind: 'spell', packEntryId: 'marsh-light', name: 'Marsh light', data: { notes: 'A pale light over still water.' } };
    render(<ItemEntry item={lantern} links={linkDetailsOf({ packs: [{ packId: 'pack-fen', shortName: 'Fen Rules' }], entries: [lantern, word] })} onClose={() => undefined} />);
    expect(screen.queryByRole('link')).toBeNull();
  });

  it('an item’s entry (a shop row’s, Add item’s) draws them the same way, over what the reader’s setting holds', async () => {
    const pack = { packId: 'pack-fen', shortName: 'Fen Rules' };
    const lantern = { packId: 'pack-fen', kind: 'item', packEntryId: 'reed-lantern', name: 'Reed lantern', data: { notes: LANTERN_NOTES } };
    const candle = { packId: 'pack-fen', kind: 'item', packEntryId: 'fen-candle', name: 'Fen candle', data: { name: 'Fen candle', description: 'A stub of rush and tallow.' } };
    const lurker = { packId: 'pack-fen', kind: 'statBlock', packEntryId: 'bog-lurker', name: 'Bog lurker', data: { description: 'A thing of reeds and mud.' } };
    const paragraph = () => screen.getByText((_, el) => el?.tagName === 'P' && /^Burns a fen candle a night; a bog lurker shuns it\.$/.test(el.textContent ?? ''));

    // A player's read: the creature never reached the device, so its name is words.
    render(<ItemEntry item={lantern} links={linkDetailsOf({ packs: [pack], entries: [lantern, candle] })} onClose={() => undefined} />);
    expect(within(paragraph()).queryByRole('link', { name: 'bog lurker' })).toBeNull();
    await userEvent.click(within(paragraph()).getByRole('link', { name: 'fen candle' }));
    expect(await screen.findByRole('dialog', { name: 'Fen candle' })).toBeTruthy();
    cleanup();

    // The GM's read holds the creature: the same note opens it. The read decides, never the screen.
    render(<ItemEntry item={lantern} links={linkDetailsOf({ packs: [pack], entries: [lantern, candle, lurker] })} onClose={() => undefined} />);
    expect(within(paragraph()).getByRole('link', { name: 'bog lurker' })).toBeTruthy();
  });
});
