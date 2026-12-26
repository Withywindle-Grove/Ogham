// #2229 (docs/specs/pack-tab.md, PKT13; migration 20261230000150_pack_2229_own_modifiers.sql): a made thing's modifiers. The
// rules met through the app are the shared scenarios' (src/testing/scenarios/madeModifiers.scenario.ts, run on this database
// by scenarios.test.ts). Here: what only the real database can answer. Invented names only.
//   Purpose:
//   1. A modifier's weight is in the load word the database keeps, the same as the app's, in coins and in slots, for a stack
//      whose weight is for several, for a small thing and never under 0; ended, the word goes back.
//   2. The canary (hard rule 5): no player reads a modifier or an own quality of an unidentified thing, from the table, the
//      log, the lists or the screens' reads, until all of it is told; nor after it is hidden again.
//   3. The conditions stored before effects read and end as they did, and weigh nothing.
//   4. A device writes no condition by itself, and only the GM changes what an item says, so a player adds no modifier to a
//      line that is there. The inner functions can't be called.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { loadCampaignSetting } from '../../src/app/campaignSetting.ts';
import { tierWords } from '../../src/app/packHelpers.ts';
import { runCommand, type Command, type CurrentUser } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import type { Db } from '../../src/core/supabase.ts';
import { addItem, loadInventory, tellItem, untellItem, type CarrierRef, type ItemCopy } from '../../src/modules/inventory/inventory.ts';
import { endCondition } from '../../src/modules/inventory/markCondition.ts';
import { carrierLoad } from '../../src/modules/inventory/packView.ts';
import { attachPack } from '../../src/modules/library/campaignPacks.ts';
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
      itemCategories: [{ id: 'relic', name: 'Relics', singular: 'Relic', unidentified: true }],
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
