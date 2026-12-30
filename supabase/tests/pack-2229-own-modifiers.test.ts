// #2229 (docs/specs/pack-tab.md, PKT13; migration 20261230000150_pack_2229_own_modifiers.sql): a made thing's modifiers. The
// rules met through the app are the shared scenarios' (src/testing/scenarios/madeModifiers.scenario.ts, run on this database
// by scenarios.test.ts). Here: what only the real database can answer. Invented names only.
//   Purpose:
//   1. A modifier's weight is in the load word the database keeps, the same as the app's, in coins and in slots, for one thing
//      and for two, for a small thing and never under 0; ended, the word goes back.
//   2. The canary (hard rule 5): no player reads a modifier or an own quality of an unidentified thing, from the table, the
//      log, the lists or the screens' reads, until all of it is told; nor after it is hidden again. The same for the bare
//      name of a quality that a person typed, on the form or in the GM's Edit; "Melee" stays, or the thing can't be rolled.
//   3. The conditions stored before effects read and end as they did, and weigh nothing.
//   4. A device writes no condition by itself, and only the GM changes what an item says, so a player adds no modifier to a
//      line that is there. The inner functions can't be called.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { loadCampaignSetting } from '../../src/app/campaignSetting.ts';
import { homebrewItem, madeHomebrewItem, tierWords } from '../../src/app/packHelpers.ts';
import { runCommand, type Command, type CurrentUser } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import type { Db } from '../../src/core/supabase.ts';
import { addItem, approveItem, loadInventory, tellItem, untellItem, type CarrierRef, type ItemCopy } from '../../src/modules/inventory/inventory.ts';
import { blankMake, checkMake, madeEdits, valuesOfLine, type MakeRules, type MakeType, type MakeValues } from '../../src/modules/inventory/makeItem.ts';
import { endCondition } from '../../src/modules/inventory/markCondition.ts';
import { carrierLoad } from '../../src/modules/inventory/packView.ts';
import { attachPack } from '../../src/modules/library/campaignPacks.ts';
import { findHomebrewItem, saveHomebrewEntry } from '../../src/modules/library/homebrew.ts';
import { itemFields } from '../../src/modules/library/itemFields.ts';
import { importPack } from '../../src/modules/library/library.ts';
import { readPackJson } from '../../src/modules/library/packFile.ts';
import { runSql } from './sqlQuery.mjs';
import { sqlTarget } from './sqlTarget.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

type Row = Record<string, unknown>;
const registry = createAppRegistry();
let world: World;
let packId = '';

const TIERS = [{ label: 'Nimble', max: 20 }, { label: 'Laden', max: 60 }, { label: 'Bowed', max: 1000 }];
const PACK = {
  format: 'tabletop-pack',
  formatVersion: 4,
  meta: { id: 'fen-wear', name: 'Fen wear', version: '1.0.0', kind: 'setting' },
  rulesSets: [
    {
      id: 'fen-wear-rules',
      name: 'Fen wear rules',
      itemCategories: [
        { id: 'relic', name: 'Relics', singular: 'Relic', unidentified: true },
        ...['weapon', 'armour', 'gear'].map((type) => ({ id: `odd-${type}`, name: `Odd ${type}`, singular: `Odd ${type}`, unidentified: true })),
      ],
      encumbrance: { coin: { maxLoadCoin: 1000, tiers: TIERS }, slot: { tiers: TIERS.map(({ label, max }) => ({ label, maxSlots: max })) } },
    },
  ],
  items: [
    {
      id: 'relic-7',
      name: 'Eelbane of the Drowned Abbot',
      category: 'relic',
      cursed: true,
      appearsAs: 'Pale hooks',
      modifiers: [{ custom: true, name: 'Canary hum', words: 'Canary lore', effects: { attack: 2 } }],
      ownQualities: [{ name: 'Canary bane', words: 'Canary dread' }],
    },
  ],
};
const SECRETS = ['Canary hum', 'Canary lore', 'Canary bane', 'Canary dread'];

const asDb = (person: Person) => person.db as unknown as Db;
async function ok<I, T, O>(person: Person, command: Command<I, T, O>, input: I): Promise<O> {
  const done = await runCommand(registry, asDb(person), (await loadCurrentUser(asDb(person))) as CurrentUser, command, input);
  if (!done.ok) throw new Error(`${command.name}: ${done.message}`);
  return done.value;
}
const carrier = (actorId: string): CarrierRef => ({ campaignId: world.campaignId, actorId, locationId: null, ownerUserId: world.playerA.id, archived: false });
const lineOf = async (id: string) => (must(await world.admin.from('inventory_lines').select('*').eq('id', id)) as Row[])[0]!;

beforeAll(async () => {
  world = await buildWorld();
  const read = readPackJson(JSON.stringify(PACK));
  if (!read.ok) throw new Error(read.message);
  packId = await ok(world.gm, importPack, { pack: read.pack });
  await ok(world.gm, attachPack, { campaignId: world.campaignId, packId });
}, 120_000);
afterAll(async () => {
  await tearDownWorld(world);
}, 60_000);

describe('a modifier’s weight in the load the database keeps', () => {
  const thing = (weight: Partial<ItemCopy>, adds: number): ItemCopy => ({
    libraryEntryId: null,
    name: 'Eel hook',
    category: 'gear',
    weightCoin: null,
    slots: null,
    stack: 1,
    ...weight,
    details: { modifiers: [{ custom: true, name: 'Heavy', words: '', effects: { weight: adds } }] },
  });
  const words = async (actorId: string, mode: 'coin' | 'slot') => {
    const kept = (must(await world.admin.from('carrier_loads').select('tier').eq('actor_id', actorId)) as Row[])[0]?.tier;
    const setting = await loadCampaignSetting(asDb(world.gm), world.gm.id, world.campaignId);
    const inventory = await loadInventory(asDb(world.gm), world.campaignId);
    return { kept, app: tierWords(carrierLoad(inventory!.lines, actorId, setting!.encumbrance, mode, null, null)) };
  };

  it.each(['coin', 'slot'] as const)('is the app’s word, in %s mode', async (mode) => {
    must(await world.admin.from('campaigns').update({ settings: { encumbrance: { mode } } }).eq('id', world.campaignId).select('id'));
    const own = (weight: number): Partial<ItemCopy> => (mode === 'coin' ? { weightCoin: weight } : { slots: weight });
    const cases: [string, ItemCopy, number, string][] = [
      ['a heavier one', thing(own(10), 30), 1, 'Laden'],
      ['two of them', thing(own(10), 30), 2, 'Bowed'],
      ['a lighter one, never under 0', thing(own(30), -500), 1, 'Nimble'],
      ['a small one made heavier', thing({}, 30), 1, 'Laden'],
      ['a small one made lighter', thing({}, -30), 1, 'Nimble'],
    ];
    for (const [what, item, qty, word] of cases) {
      const actorId = must(
        await world.admin.from('actors').insert({ campaign_id: world.campaignId, kind: 'pc', name: 'Sedge', owner_type: 'user', owner_user_id: world.playerA.id, approval: 'approved' }).select('id').single(),
      ).id as string;
      const line = await ok(world.playerA, addItem, { carrier: carrier(actorId), item, qty, howGot: 'found' });
      expect(await words(actorId, mode), what).toEqual({ kept: word, app: word });
      if (word === 'Nimble') continue;
      await ok(world.playerA, endCondition, { line: { id: line.id, carrier: carrier(actorId) }, conditionId: String(((await lineOf(line.id)).conditions as Row[])[0]!.id) });
      expect(await words(actorId, mode), `${what}, ended`).toEqual({ kept: 'Nimble', app: 'Nimble' });
    }
  });
});

describe('the modifiers of an unidentified thing', () => {
  it('reach no player until all of it is told, nor once it is hidden again', async () => {
    const entry = must(await world.gm.db.from('library_entries').select('id').eq('pack_id', packId).eq('pack_entry_id', 'relic-7').single()) as { id: string };
    const item: ItemCopy = { libraryEntryId: entry.id, name: 'Eelbane of the Drowned Abbot', category: 'relic', weightCoin: null, slots: null, stack: 1 };
    const line = await ok(world.gm, addItem, { carrier: carrier(world.wrenId), item, qty: 1, howGot: 'found' });
    const ref = { id: line.id, carrier: carrier(world.wrenId) };
    const seen = async (player: Person) => {
      const lines = await player.db.from('inventory_lines').select('*').eq('campaign_id', world.campaignId);
      const events = await player.db.from('events').select('*').eq('campaign_id', world.campaignId);
      const reads = await Promise.all(['scene_for_players', 'player_tab_for_players', 'pack_for_players', 'log_names', 'campaign_library'].map((name) => player.db.rpc(name, { campaign: world.campaignId })));
      for (const { error } of [lines, events, ...reads]) expect(error).toBeNull();
      const read = JSON.stringify([lines.data, events.data, reads.map((r) => r.data as unknown)]);
      expect(read.includes('Pale hooks') || read.includes('Eelbane')).toBe(true);
      return SECRETS.filter((word) => read.includes(word));
    };
    for (const player of [world.playerA, world.playerB]) expect(await seen(player), 'added').toEqual([]);
    await ok(world.gm, tellItem, { line: ref, fact: 'name' });
    for (const player of [world.playerA, world.playerB]) expect(await seen(player), 'its name told').toEqual([]);
    await ok(world.gm, tellItem, { line: ref, fact: 'everything' });
    expect((await lineOf(line.id)).conditions).toMatchObject([{ custom: true, name: 'Canary hum', effects: { attack: 2 } }]);
    for (const player of [world.playerA, world.playerB]) expect(await seen(player), 'told').toEqual(SECRETS);
    await ok(world.gm, untellItem, { line: ref, fact: 'everything' });
    expect((await lineOf(line.id)).conditions).toEqual([]);
    for (const player of [world.playerA, world.playerB]) expect(await seen(player), 'hidden again').toEqual([]);
  });
});

describe('a quality a person typed, on a thing whose category starts unidentified', () => {
  const FORM: MakeRules = { mode: 'coin', denominations: [], ascending: true, categories: new Map(['odd-weapon', 'odd-armour', 'odd-gear'].map((id) => [id, {}])), named: [] };
  const typed = (values: MakeValues): MakeValues => ({ ...values, qualities: [...values.qualities, { name: 'Melee', words: '' }, { name: 'Canary slayer', words: '' }] });
  const made = (values: MakeValues) => {
    const checked = checkMake(values, FORM);
    if (!checked.ok) throw new Error(checked.problem);
    return checked;
  };
  const form = (type: MakeType): MakeValues => ({ ...blankMake('Canary thing'), type, damage: '1d6', armourClass: '13' });
  const intoLists = async (data: Row) => {
    const id = await ok(world.gm, saveHomebrewEntry, { campaignId: world.campaignId, campaignName: 'The Mossy Steps', kind: 'item', data });
    return (await findHomebrewItem(asDb(world.gm), world.campaignId, id))!;
  };
  /** The GM's own form: into the lists, as CustomItem.tsx does. */
  const byMake = (type: MakeType) => {
    const { item } = made(typed(form(type)));
    return intoLists(homebrewItem({ ...item, details: item.details ?? {} }));
  };
  /** A player's thing, the quality typed in the GM's Edit, approved and added to the lists, as MadeThingSheet.tsx does. */
  const byEdit = async (type: MakeType) => {
    const carried = carrier(world.wrenId);
    const line = await ok(world.playerA, addItem, { carrier: carried, item: made(form(type)).item, qty: 1, howGot: 'found' });
    const edits = madeEdits(line, made(typed(valuesOfLine(line, FORM))), FORM);
    await ok(world.gm, approveItem, { line: { id: line.id, carrier: carried }, edits });
    const entry = await intoLists(madeHomebrewItem(line, edits));
    // The approved thing itself is known: its players read all of it. It goes, so what is left to read is the new copy's.
    must(await world.admin.from('events').delete().eq('target_id', line.id).select('id'));
    must(await world.admin.from('inventory_lines').delete().eq('id', line.id).select('id'));
    must(await world.admin.from('events').delete().eq('target_id', line.id).select('id'));
    return entry;
  };
  const paths = (['weapon', 'armour', 'gear'] as const).flatMap((type) => [[type, 'made', byMake] as const, [type, 'edited', byEdit] as const]);

  it.each(paths)('reaches no player until all of it is told, nor once it is hidden again: %s, %s', async (type, _how, make) => {
    const entry = await make(type);
    const line = await ok(world.gm, addItem, { carrier: carrier(world.wrenId), item: { libraryEntryId: entry, name: 'x', category: 'x', weightCoin: null, slots: null, stack: 1 }, qty: 1, howGot: 'found' });
    expect(await lineOf(line.id)).toMatchObject({ identified: false });
    const ref = { id: line.id, carrier: carrier(world.wrenId) };
    const seen = async (person: Person) => {
      const lines = await person.db.from('inventory_lines').select('*').eq('id', line.id);
      const events = await person.db.from('events').select('*').eq('campaign_id', world.campaignId);
      const entries = await person.db.from('library_entries').select('*').eq('id', entry);
      const reads = await Promise.all(['scene_for_players', 'player_tab_for_players', 'pack_for_players', 'log_names', 'campaign_library'].map((name) => person.db.rpc(name, { campaign: world.campaignId })));
      for (const { error } of [lines, events, entries, ...reads]) expect(error).toBeNull();
      // What the pop-up lists of it.
      const popUp = itemFields({ name: line.name, data: lines.data![0]!.item_data as Row }).qualities.map((q) => q.label);
      expect(popUp).toContain('Melee');
      return JSON.stringify([lines.data, popUp, events.data, entries.data, reads.map((r) => r.data as unknown)]).includes('Canary slayer');
    };
    const both = async () => [await seen(world.playerA), await seen(world.playerB)];
    expect(await both(), 'added').toEqual([false, false]);
    await ok(world.gm, tellItem, { line: ref, fact: 'everything' });
    expect(await both(), 'told').toEqual([true, true]);
    await ok(world.gm, untellItem, { line: ref, fact: 'everything' });
    expect(await both(), 'hidden again').toEqual([false, false]);
  });
});

describe('what a device may write', () => {
  const plain = async (values: Row = {}) =>
    must(await world.admin.from('inventory_lines').insert({ campaign_id: world.campaignId, actor_id: world.wrenId, name: 'Eel spear', category: 'gear', qty: 1, how_got: 'found', ...values }).select('id').single()).id as string;

  it('a condition stored before effects is as it was, and ends', async () => {
    const old = [{ id: 'old-1', custom: true, name: 'Damp', words: 'Drips.' }, { id: 'bent', name: 'Bent' }];
    const id = await plain({ conditions: old });
    expect((await world.playerA.db.from('inventory_lines').update({ notes: 'Mine' }).eq('id', id).select('id')).error).toBeNull();
    expect((await lineOf(id)).conditions).toEqual(old);
    await ok(world.playerA, endCondition, { line: { id, carrier: carrier(world.wrenId) }, conditionId: 'old-1' });
    expect((await lineOf(id)).conditions).toEqual([old[1]]);
  });

  it('no player adds a modifier to a line that is there, and no device writes a condition itself', async () => {
    const id = await plain();
    const forged = { custom: true, name: 'Forged', words: '', effects: { attack: 99 } };
    expect((await world.playerA.db.from('inventory_lines').update({ item_data: { modifiers: [forged] } }).eq('id', id).select('id')).error?.code).toBe('42501');
    for (const person of [world.gm, world.playerA]) {
      expect((await person.db.from('inventory_lines').update({ conditions: [{ id: 'x', ...forged }] }).eq('id', id).select('id')).error?.code).toBe('42501');
    }
    const row = { campaign_id: world.campaignId, actor_id: world.wrenId, name: 'Forged spear', qty: 1, how_got: 'found' };
    expect((await world.playerB.db.from('inventory_lines').insert({ ...row, item_data: { modifiers: [forged] } }).select('id')).error?.code).toBe('42501');
    expect((await lineOf(id)).conditions).toEqual([]);
  });

  it('keeps its inner functions to itself', () => {
    const open = runSql(
      sqlTarget(),
      `select p.proname, r.rolname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
         cross join (select unnest(array['anon', 'authenticated']) as rolname) r
       where n.nspname = 'private' and p.proname in ('own_effects', 'with_modifiers', 'modifiers_weight', 'guard_conditions', 'load_lines_by_fill')
         and has_function_privilege(r.rolname, p.oid, 'execute');`,
    );
    expect(JSON.parse(String(open))).toEqual([]);
  });
});
