// A removed entry still in use is kept, marked removed (ticket #316; spec supplement-import, "A removed entry kept,
// marked Off"): which entries a save keeps (pure, over the characters and campaigns using the pack), and how the stack
// reads a kept one (off, by name, giving way to a live copy). Invented names.
import { beforeEach, describe, expect, it } from 'vitest';
import { createFakeDb, type FakeWorld } from '../../testing/fakeDb.ts';
import type { CampaignEntry } from './campaignPacks.ts';
import type { UsesCampaign, UsesCharacter } from './entryUses.ts';
import type { CurrentUser } from '../../core/commands.ts';
import { entriesToKeep, keepOnSave } from './keptEntries.ts';
import { entriesInPlay } from './optionGate.ts';
import { entryByRef, REMOVED_OFF, resolveStack, type StackPack } from './stack.ts';

const PACK = 'p-zine';
const entry = (kind: string, packEntryId: string, data: Record<string, unknown> = {}) => ({ kind, packEntryId, data });

const character = (over: Partial<UsesCharacter> & Pick<UsesCharacter, 'id' | 'name'>): UsesCharacter => ({
  campaignId: 'c-reed',
  classes: [],
  raceRef: null,
  spellBook: [],
  play: null,
  creation: {},
  fields: {},
  items: [],
  ...over,
});
const campaign = (over: Partial<UsesCampaign> = {}): UsesCampaign => ({ id: 'c-reed', name: 'The Reed Road', fieldDefinitions: [], packs: [], places: [], ...over });
const pell = character({ id: 'a-pell', name: 'Pell', spellBook: ['mud-step'] });
const world = { campaigns: [campaign()], characters: [pell] };

describe('which removed entries a save keeps', () => {
  // Purpose: a spell the new version leaves out that Pell has in his book is kept; one no one uses is not.
  it('keeps a removed entry someone uses, and only that one', () => {
    const stored = [entry('spell', 'mud-step'), entry('spell', 'bog-hum'), entry('spell', 'reed-call')];
    const incoming = [entry('spell', 'reed-call')];
    expect(entriesToKeep(stored, incoming, world, PACK)).toEqual([{ kind: 'spell', packEntryId: 'mud-step' }]);
  });

  // Purpose: an entry the new version renames (a new entry's `replaces` names it) is not kept: the old id reads the new entry.
  it('keeps nothing for a rename', () => {
    const stored = [entry('spell', 'mud-step')];
    const incoming = [entry('spell', 'mire-step', { replaces: ['mud-step'] })];
    expect(entriesToKeep(stored, incoming, world, PACK)).toEqual([]);
  });

  // Purpose: a character who stored an old id of an entry (its `replaces`) uses it, so the entry is kept when removed.
  it('counts a use by an old id the entry replaced', () => {
    const stored = [entry('spell', 'mire-step', { replaces: ['mud-step'] })];
    expect(entriesToKeep(stored, [entry('spell', 'reed-call')], world, PACK)).toEqual([{ kind: 'spell', packEntryId: 'mire-step' }]);
  });

  // Purpose: an entry already kept is checked again on each save: once no one uses it, it goes.
  it('lets a kept entry go once no one uses it', () => {
    const stored = [entry('spell', 'mud-step'), entry('spell', 'reed-call')];
    const nobody = { campaigns: [campaign()], characters: [character({ id: 'a-pell', name: 'Pell', spellBook: ['reed-call'] })] };
    expect(entriesToKeep(stored, [entry('spell', 'reed-call')], nobody, PACK)).toEqual([]);
  });

  // Purpose: a campaign's rule choice keeps its option, and a place made in play keeps its location, when removed.
  it('keeps an option a campaign chose and a location a place was made from', () => {
    const places = campaign({ packs: [{ packId: PACK, optionChoices: { 'fen-damage': 'bronze' } }], places: [{ name: 'The Weir', packId: PACK, packEntryId: 'weir', undone: false }] });
    const stored = [entry('option', 'fen-damage'), entry('location', 'weir'), entry('location', 'mill')];
    expect(entriesToKeep(stored, [entry('spell', 'reed-call')], { campaigns: [places], characters: [] }, PACK)).toEqual([
      { kind: 'option', packEntryId: 'fen-damage' },
      { kind: 'location', packEntryId: 'weir' },
    ]);
  });

  // Purpose: a held item counts only for the pack it was taken from.
  it('keeps an item held from this pack, not one of the same id from another', () => {
    const tam = character({ id: 'a-tam', name: 'Tam', items: [{ sourcePackId: 'p-other', sourceEntryId: 'reed-lantern' }] });
    expect(entriesToKeep([entry('item', 'reed-lantern')], [entry('spell', 'reed-call')], { campaigns: [campaign()], characters: [tam] }, PACK)).toEqual([]);
  });
});

describe('what no character carries, and what a kept class names (#1985)', () => {
  const only = (stored: ReturnType<typeof entry>[], uses: Parameters<typeof entriesToKeep>[2]) => entriesToKeep(stored, [entry('spell', 'reed-call')], uses, PACK).map((e) => `${e.kind}/${e.packEntryId}`);

  // Purpose: an item only the Party Stash holds is in use, though no character exists; one from another pack isn't.
  it('keeps an item only the stash holds, from this pack', () => {
    const stash = campaign({ stash: [{ sourcePackId: PACK, sourceEntryId: 'reed-lantern' }, { sourcePackId: 'p-other', sourceEntryId: 'bog-rope' }] });
    expect(only([entry('item', 'reed-lantern'), entry('item', 'bog-rope'), entry('item', 'eel-hook')], { campaigns: [stash], characters: [] })).toEqual(['item/reed-lantern']);
  });

  // Purpose: a condition someone still has is in use, by an old id too; one no one has goes.
  it('keeps a condition someone still has', () => {
    const marked = campaign({ conditions: ['marsh-cough'] });
    expect(only([entry('condition', 'fen-cough', { replaces: ['marsh-cough'] }), entry('condition', 'lamp-blind')], { campaigns: [marked], characters: [] })).toEqual(['condition/fen-cough']);
  });

  // Purpose: a class kept for Pell keeps its XP table, each list she could pick and its known spells' list; those of a
  // class no one has go with it.
  it('keeps the XP table and the spell lists a kept class names', () => {
    const witch = entry('class', 'reed-witch', { xpTableId: 'witch-xp', spellcasting: { listId: ['reed-list', 'mire-list'], known: { listId: 'small-list' } } });
    const keeper = entry('class', 'lamp-keeper', { xpTableId: 'keeper-xp', spellcasting: { listId: 'lamp-list' } });
    const stored = [witch, keeper, ...['witch-xp', 'keeper-xp'].map((id) => entry('xpTable', id)), ...['reed-list', 'mire-list', 'small-list', 'lamp-list'].map((id) => entry('spellList', id))];
    const tam = character({ id: 'a-tam', name: 'Tam', classes: [{ classRef: 'reed-witch', level: 1, xp: 0 }] });
    expect(only(stored, { campaigns: [campaign()], characters: [tam] })).toEqual(['class/reed-witch', 'xpTable/witch-xp', 'spellList/reed-list', 'spellList/mire-list', 'spellList/small-list']);
  });

  // Purpose: a table the new version renames is read there, so the kept class needs no copy of the old one; a table the
  // class names by an old id is kept.
  it('follows a rename of the table a kept class names', () => {
    const tam = character({ id: 'a-tam', name: 'Tam', classes: [{ classRef: 'reed-witch', level: 1, xp: 0 }] });
    const uses = { campaigns: [campaign()], characters: [tam] };
    const witch = entry('class', 'reed-witch', { xpTableId: 'witch-xp' });
    expect(entriesToKeep([witch, entry('xpTable', 'witch-xp')], [entry('xpTable', 'witch-steps', { replaces: ['witch-xp'] })], uses, PACK)).toEqual([{ kind: 'class', packEntryId: 'reed-witch' }]);
    expect(only([witch, entry('xpTable', 'witch-steps', { replaces: ['witch-xp'] })], uses)).toEqual(['class/reed-witch', 'xpTable/witch-steps']);
  });
});

describe("what the campaigns hold, as the owner's app reads it (#1985)", () => {
  let db: FakeWorld;
  let campaignId: string;
  let owner: CurrentUser;
  /** What a save that drops every entry keeps, in order of kind and id; null when it couldn't be read. */
  const keptOf = async (user = owner) => (await keepOnSave(db.db, user, PACK, []))?.map((e) => `${e.kind}/${e.pack_entry_id}`).sort() ?? null;

  beforeEach(() => {
    db = createFakeDb();
    const gm = db.addPerson('priya@lantern.example', 'Priya');
    db.signInAs(gm);
    campaignId = db.addCampaign('The Reed Road', gm);
    owner = { id: gm, roles: { [campaignId]: 'gm' } };
    db.tables.packs.push({ id: PACK, owner_user_id: gm, campaign_id: null, name: 'The Reed Zine', version: '1', kind: 'setting', format_version: 2, source: '', notes: '', extra_meta: {} });
    db.tables.campaign_packs.push({ id: 'l-zine', campaign_id: campaignId, pack_id: PACK, pack_name: 'The Reed Zine', option_choices: {}, priority: 1 });
    for (const [kind, id] of [['item', 'reed-lantern'], ['condition', 'marsh-cough'], ['condition', 'lamp-blind'], ['condition', 'mud-sick']] as const)
      db.tables.library_entries.push({ id: `e-${id}`, pack_id: PACK, kind, pack_entry_id: id, name: id, data: { id } });
    db.tables.inventory_lines.push({ id: 'line-1', campaign_id: campaignId, actor_id: null, name: 'Reed lantern', qty: 1, source_pack_id: PACK, source_entry_id: 'reed-lantern' });
    const status = (id: string, condition: string, over: Record<string, unknown> = {}) =>
      db.tables.character_statuses.push({ id, campaign_id: campaignId, actor_id: 'a-pell', name: condition, condition_id: condition, ended_at: null, undone: false, ...over });
    status('s-1', 'marsh-cough');
    status('s-2', 'lamp-blind', { ended_at: 600 });
    status('s-3', 'mud-sick', { undone: true });
  });

  // Purpose: with no character in the campaign, an Update that drops everything keeps the stash's item and the condition
  // still on someone; a condition that ended, or was taken back with Undo, goes.
  it("keeps the stash's item and the open condition, not an ended or an undone one", async () => {
    expect(await keptOf()).toEqual(['condition/marsh-cough', 'item/reed-lantern']);
  });

  // Purpose (#1233): a status from a secret condition names no condition where players read it; the GM's own row does, so
  // the condition still on someone stays, and one that ended or was taken back goes.
  it('keeps a secret condition still on someone, not an ended or an undone one', async () => {
    for (const status of db.tables.character_statuses) status.condition_id = null;
    for (const [id, condition] of [['s-1', 'marsh-cough'], ['s-2', 'lamp-blind'], ['s-3', 'mud-sick']] as const)
      db.tables.status_hidden_parts.push({ id, campaign_id: campaignId, condition_id: condition, name: condition, note: null, levels: null, players_name: 'Unwell', parts: ['name'], shown: [] });
    expect(await keptOf()).toEqual(['condition/marsh-cough', 'item/reed-lantern']);
  });

  // Purpose (#2035): in a campaign this person is not the GM of, the database shows only part of what is held, and says
  // so nowhere: every entry left out stays.
  it('keeps every entry when a campaign using the pack is not this person’s to read', async () => {
    expect(await keptOf({ ...owner, roles: { [campaignId]: 'player' } })).toEqual(['condition/lamp-blind', 'condition/marsh-cough', 'condition/mud-sick', 'item/reed-lantern']);
  });

  // Purpose (#2035): each entry a campaign's own rows still name stays: an item it knows, the newest stock of a shop, what the GM added to a town's shop, a light
  // still burning (its spell too) and the newest camp's fire with their fuel, the armour a magic one is made on, a reminder's and a pinned table, this pack's mentor, and the
  // spell list and weapon skills picked at creation. What is over goes: older stock, a price the GM cleared, a light burnt out, an older camp,
  // a pin taken off, a mentor taken back, one of another pack, and a weapon typed in.
  it("keeps what the campaign's own rows still name, and lets go what is over", async () => {
    const t = db.tables;
    t.inventory_lines.length = 0;
    t.character_statuses.length = 0;
    const row = { campaign_id: campaignId, undone: false };
    t.known_items.push({ campaign_id: campaignId, item_id: 'known-ring' });
    t.shop_stock.push({ ...row, id: 'k-1', service_id: 'smith', item_id: 'old-stock', day: 3 }, { ...row, id: 'k-2', service_id: 'smith', item_id: 'new-stock', day: 4 });
    // What the GM set at a town's shop (#2257): an item added, and a price cleared again.
    const mark = { ...row, town_id: 'p-market', shop: 'shop:marl', trade: 'tools', make: '' };
    t.town_shop_marks.push({ ...mark, id: 'w-1', item: 'added-hook', what: 'added', value: true }, { ...mark, id: 'w-2', item: 'cleared-hook', what: 'price', value: null });
    t.inventory_lines.push({ id: 'line-2', campaign_id: campaignId, actor_id: null, name: 'Coat of the Fen', qty: 1, source_pack_id: 'p-other', source_entry_id: 'fen-coat', base_armour_id: 'waxed-coat' });
    t.character_lights.push({ ...row, id: 'g-1', actor_id: 'a-pell', type_id: 'reed-glow', fuel_item: 'eel-oil', spell_id: 'fen-light', out_at: null }, { ...row, id: 'g-2', actor_id: 'a-tam', type_id: 'spent-glow', fuel_item: null, out_at: 600 });
    t.camps.push(
      { ...row, id: 'm-1', group_number: 1, fire_type_id: 'old-fire', fuel_item: null, created_at: '2026-12-01T10:00:00Z' },
      { ...row, id: 'm-2', group_number: 1, fire_type_id: 'peat-fire', fuel_item: 'peat', created_at: '2026-12-02T10:00:00Z' },
    );
    // A reminder's table by the pack's id (stored before), and by its library row's id.
    t.reminders.push({ ...row, id: 'r-1', table_id: 'fen-sounds' }, { ...row, id: 'r-2', table_id: 'e-table/fen-bells' });
    t.table_pins.push({ ...row, id: 'n-1', table_id: 'fen-weather', unpinned_at: null }, { ...row, id: 'n-2', table_id: 'loose-pin', unpinned_at: '2026-12-02T10:00:00Z' });
    t.mentors.push(
      { ...row, id: 'o-1', pack_id: PACK, entry_id: 'old-ferryman' },
      { ...row, id: 'o-2', pack_id: PACK, entry_id: 'gone-mentor', undone: true },
      { ...row, id: 'o-3', pack_id: 'p-other', entry_id: 'other-mentor' },
    );
    t.actors.push({ id: 'a-pell', campaign_id: campaignId, name: 'Pell', classes: [], race_ref: null, spell_book: [], fields: {}, creation: { spellList: 'reed-list' }, weapon_skills: [{ itemId: 'eel-spear' }, { itemId: 'typed-club', other: true }] });
    const stays = ['item/known-ring', 'item/new-stock', 'item/added-hook', 'item/eel-oil', 'item/peat', 'item/eel-spear', 'item/waxed-coat', 'spell/fen-light', 'lightType/reed-glow', 'lightType/peat-fire', 'table/fen-sounds', 'table/fen-bells', 'table/fen-weather', 'npc/old-ferryman', 'spellList/reed-list'];
    const goes = ['item/old-stock', 'item/cleared-hook','item/typed-club', 'lightType/spent-glow', 'lightType/old-fire', 'table/loose-pin', 'npc/gone-mentor', 'npc/other-mentor'];
    for (const key of [...stays, ...goes]) {
      const [kind, id] = key.split('/');
      t.library_entries.push({ id: `e-${key}`, pack_id: PACK, kind, pack_entry_id: id, name: id, data: { id } });
    }
    expect(await keptOf()).toEqual([...stays].sort());
  });

  // Purpose: a row that can't be read may name anything, so nothing is answered and the save stops.
  it.each(['known_items', 'shop_stock', 'town_shop_marks', 'character_lights', 'camps', 'reminders', 'table_pins', 'mentors'] as const)("answers nothing when %s can't be read", async (table) => {
    db.failTable(table, 'The connection dropped.');
    expect(await keptOf()).toBeNull();
  });

  // Purpose: when the statuses can't be read, what is in use isn't known, so nothing is answered and the save stops.
  it("answers nothing when the conditions can't be read", async () => {
    db.failTable('character_statuses', 'The connection dropped.');
    expect(await keptOf()).toBeNull();
  });
});

describe('a kept removed entry in the campaign', () => {
  const packs: StackPack[] = [
    { id: 'l-zine', packId: PACK, name: 'The Reed Zine', priority: 2, kind: 'setting', overrides: {} },
    { id: 'l-fen', packId: 'p-fen', name: 'Fen Book', priority: 1, kind: 'setting', overrides: {} },
  ];
  const kept: CampaignEntry = { packId: PACK, kind: 'spell', packEntryId: 'mud-step', name: 'Mud step', data: {}, removed: true };

  // Purpose: the kept spell still reads by name (never a raw id), is marked Off with its pack named, and is offered nowhere.
  it('reads by name, marked Off, and is offered nowhere', () => {
    const all = resolveStack([kept, { packId: PACK, kind: 'spell', packEntryId: 'reed-call', name: 'Reed call', data: {} }], packs);
    const found = entryByRef(all, 'spell', 'mud-step');
    expect(found?.name).toBe('Mud step');
    expect(found?.optionOff).toBe(REMOVED_OFF);
    expect(found?.offLabel).toBe('Off: no longer in The Reed Zine');
    expect(entriesInPlay(all).map((e) => e.packEntryId)).toEqual(['reed-call']);
  });

  // Purpose: a copy of the same entry still in another pack wins over the kept one, whatever the order, and is in play.
  it('gives way to a live copy in another pack', () => {
    const all = resolveStack([kept, { packId: 'p-fen', kind: 'spell', packEntryId: 'mud-step', name: 'Mud step', data: {} }], packs);
    expect(all).toHaveLength(1);
    expect(all[0]?.packId).toBe('p-fen');
    expect(all[0]?.optionOff).toBeUndefined();
  });
});
