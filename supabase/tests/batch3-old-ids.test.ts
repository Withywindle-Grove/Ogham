// What an old id (`replaces`) opens and finds in the database, and who may write a camp (migration
// 20270102001390_batch3_old_ids_and_camps.sql). A local stack or the TEST project only. Every name is invented (the Heron
// Mother, her lamp and hood). Which copy of an entry claims an old id is held by src/testing/scenarios/oldIdClaims.scenario.ts.
//
// Purposes, one sentence each:
//   #1858, what players read of a renamed item that is not for sale:
//     - a patron's garb or a starting kit that names its old id opens it, on the row and in the campaign's setting rules;
//     - an old id that two items claim opens neither, and one that another pack's item still has opens that item alone;
//     - a renamed item that no garb and no kit names stays closed, also where a player knew the thing by nothing but its id;
//     - one that keeps its `replaces` for the GM stays closed, and one that starts unidentified comes as its face only;
//     - a player who is in two campaigns with the pack gets in each what that campaign opens;
//     - the two forms of the rule, one item and the whole list, say the same.
//   #2129, of an entry's copies the one in a part that is on claims first, then the GM's exception, then homebrew, then the
//     packs' order; a copy its pack no longer has neither claims an id nor holds it.
//   #483, an old id written with a blank beside it, or that is no id at all, reads as the app reads it: the weather's
//     optional rule, a person, a table.
//   #1727, a camp or a step of one that no camp command writes is refused, on a connection where none has run too.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Db } from '../../src/core/supabase.ts';
import { loadCampaignEntries } from '../../src/modules/library/campaignPacks.ts';
import { runSql } from './sqlQuery.mjs';
import { sqlTarget } from './sqlTarget.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

let world: World;
const packs: string[] = [];
const sql = <T>(text: string) => JSON.parse(runSql(sqlTarget(), text)) as T[];
const asDb = (person: Person) => person.db as unknown as Db;

type Data = Record<string, unknown>;
interface Made {
  kind: string;
  id: string;
  data?: Data;
  hidden?: Data;
}
const item = (id: string, data: Data = {}, hidden?: Data): Made => ({ kind: 'item', id, data: { category: 'clothing', forSale: false, ...data }, ...(hidden ? { hidden } : {}) });
const patron = (...itemIds: string[]): Made => ({ kind: 'patron', id: 'heron-mother', data: { holyGarb: [{ atSpellLevel: 1, text: 'Garb', itemIds }] } });

/** A pack of the GM's with these entries; its id. */
async function pack(entries: Made[], kind = 'setting'): Promise<string> {
  const id = must(await world.admin.from('packs').insert({ owner_user_id: world.gm.id, name: 'Heron shrines', kind }).select('id').single()).id as string;
  packs.push(id);
  const rows = entries.map((e) => ({ id: crypto.randomUUID() as string, pack_id: id, kind: e.kind, pack_entry_id: e.id, name: e.id, data: { id: e.id, name: e.id, ...e.data, ...e.hidden, ...(e.hidden ? { gmOnly: Object.keys(e.hidden) } : {}) } }));
  must(await world.admin.from('library_entries').insert(rows).select('id'));
  return id;
}
/** A campaign of the GM's with player B, on these packs, the first at the bottom. */
async function campaign(...on: string[]): Promise<string> {
  const id = must(await world.admin.from('campaigns').insert({ name: 'The Heron Fen', created_by: world.gm.id }).select('id').single()).id as string;
  must(await world.admin.from('members').insert([{ campaign_id: id, user_id: world.gm.id, base_role: 'gm' }, { campaign_id: id, user_id: world.playerB.id, base_role: 'player' }]).select());
  must(await world.admin.from('campaign_packs').insert(on.map((pack_id, i) => ({ campaign_id: id, pack_id, priority: i + 1 }))).select('id'));
  return id;
}
/** The items the player's device is sent with the campaign's setting rules, by id. */
async function sentTo(person: Person, campaignId: string) {
  const entries = await loadCampaignEntries(asDb(person), campaignId, undefined, async () => {});
  if (!entries) throw new Error('the setting rules could not be read');
  return entries.filter((e) => e.kind === 'item').sort((a, b) => a.packEntryId.localeCompare(b.packEntryId));
}
const idsSentTo = async (person: Person, campaignId: string) => (await sentTo(person, campaignId)).map((e) => e.packEntryId);
/** The items of these packs whose rows the player may read directly, by id. */
const rowsRead = async (packIds: string[]) =>
  [...new Set(must(await world.playerB.db.from('library_entries').select('pack_entry_id').eq('kind', 'item').in('pack_id', packIds)).map((e) => e.pack_entry_id as string))].sort();
/** The items open to players by each form of the rule: asked one by one, and as the whole list. */
const openBy = (campaignId: string) =>
  sql<{ one: string[]; whole: string[] }>(
    `select coalesce((select jsonb_agg(distinct e.pack_entry_id order by e.pack_entry_id) from public.campaign_packs cp join public.library_entries e on e.pack_id = cp.pack_id and e.kind = 'item' where cp.campaign_id = c.id and private.item_open_in(c.id, e.pack_entry_id)), '[]') as one, coalesce((select jsonb_agg(distinct o.item order by o.item) from private.items_open_in(c.id) o(item) where exists (select 1 from public.campaign_packs cp join public.library_entries e on e.pack_id = cp.pack_id and e.kind = 'item' and e.pack_entry_id = o.item where cp.campaign_id = c.id)), '[]') as whole from public.campaigns c where c.id = '${campaignId}'`,
  )[0]!;

beforeAll(async () => {
  world = await buildWorld();
}, 300_000);

afterAll(async () => {
  for (const id of packs) await world.admin.from('packs').delete().eq('id', id);
  await tearDownWorld(world);
}, 60_000);

describe('an item that an Update renamed, and that is not for sale (#1858)', () => {
  it('#1858:is open to players through a patron’s garb and a starting kit that name its old id, and by nothing else', async () => {
    const fen = await pack([
      patron('reed-mantle', 'old-lamp'),
      { kind: 'startingKit', id: 'pilgrim', data: { items: [{ itemId: 'old-staff', qty: 1 }], rolls: [{ rows: [{ items: [{ itemId: 'old-bowl' }] }] }] } },
      item('reed-mantle'),
      item('heron-lamp', { replaces: ['older-lamp', ' old-lamp '] }),
      item('heron-staff', { replaces: ['old-staff'] }),
      item('heron-bowl', { replaces: ['old-bowl'] }),
      // Named by nothing, under its new id or its old one.
      item('heron-veil', { replaces: ['old-veil'] }),
    ]);
    const c = await campaign(fen);
    const open = ['heron-bowl', 'heron-lamp', 'heron-staff', 'reed-mantle'];
    expect(await idsSentTo(world.playerB, c)).toEqual(open);
    expect(await rowsRead([fen])).toEqual(open);
    expect(openBy(c)).toEqual({ one: open, whole: open });
    expect(await idsSentTo(world.gm, c)).toEqual([...open, 'heron-veil'].sort());
  });

  it('#1858:is open to nobody by an old id that two items claim, or that another pack’s item still has', async () => {
    const fen = await pack([patron('old-bell', 'old-drum'), item('tin-bell', { replaces: ['old-bell'] }), item('horn-bell', { replaces: ['old-bell'] }), item('hide-drum', { replaces: ['old-drum'] })]);
    const moor = await pack([item('old-drum')]);
    const c = await campaign(fen, moor);
    expect(await idsSentTo(world.playerB, c)).toEqual(['old-drum']);
    expect(await rowsRead([fen, moor])).toEqual(['old-drum']);
    expect(openBy(c)).toEqual({ one: ['old-drum'], whole: ['old-drum'] });
  });

  it('#1858:stays closed where the pack keeps its old id for the GM, and an old id of the GM’s makes a second claim', async () => {
    const fen = await pack([
      patron('old-ring', 'old-comb'),
      item('grey-ring', {}, { replaces: ['old-ring'] }),
      item('bone-comb', { replaces: ['old-comb'] }),
      item('horn-comb', {}, { replaces: ['old-comb'] }),
    ]);
    const c = await campaign(fen);
    expect(await idsSentTo(world.playerB, c)).toEqual([]);
    expect(await rowsRead([fen])).toEqual([]);
    expect(openBy(c)).toEqual({ one: [], whole: [] });
    // Two copies of one item, and one of them keeps the old id for the GM: closed too.
    const high = await pack([patron('old-bowl'), item('reed-bowl', {}, { replaces: ['old-bowl'] })]);
    const low = await pack([item('reed-bowl', { replaces: ['old-bowl'] })]);
    expect(openBy(await campaign(low, high))).toEqual({ one: [], whole: [] });
  });

  it('#1858:comes as its face only when it starts unidentified', async () => {
    const fen = await pack([patron('old-hood'), item('heron-hood', { name: 'Hood of the Drowned King', category: 'gear', description: 'It whispers at dusk.', startsUnidentified: true, unidentifiedName: 'Damp hood', replaces: ['old-hood'] })]);
    const c = await campaign(fen);
    const [hood, ...others] = await sentTo(world.playerB, c);
    expect(others).toEqual([]);
    expect(hood?.packEntryId).toBe('heron-hood');
    expect(JSON.stringify(hood)).not.toMatch(/Drowned King|whispers|old-hood/);
  });

  it('#1858:is open in each campaign by that campaign’s own packs', async () => {
    const things = await pack([item('heron-lamp', { replaces: ['old-lamp'] })]);
    const shrine = await pack([patron('old-lamp')]);
    const [named, plain] = [await campaign(things, shrine), await campaign(things)];
    expect(await idsSentTo(world.playerB, named)).toEqual(['heron-lamp']);
    expect(await idsSentTo(world.playerB, plain)).toEqual([]);
    // The row itself is read in no campaign's name, so it needs every one of the player's campaigns to open it (hd-2).
    expect(await rowsRead([things])).toEqual([]);
  });

  it('#1858:is not opened by the claim of a copy that another pack’s copy covers', async () => {
    const fen = await pack([patron('old-lamp'), item('heron-lamp', { replaces: ['old-lamp'] })]);
    const moor = await pack([item('heron-lamp')]);
    const c = await campaign(fen, moor);
    expect(openBy(c)).toEqual({ one: [], whole: [] });
    expect(await idsSentTo(world.playerB, c)).toEqual([]);
  });
});

describe('which copy of an entry claims an old id (#2129)', () => {
  /** Whose "old-lamp" is, by private.claimant_of; `allowed`: a pack whose copy of the lamp is looked at as if its part were on. */
  const claimant = (campaignId: string, allowed?: string) =>
    sql<{ id: string | null }>(
      `select private.claimant_of('${campaignId}', 'item', 'old-lamp', ${allowed ? `(select e.id from public.library_entries e where e.pack_id = '${allowed}' and e.pack_entry_id = 'heron-lamp')` : 'null'}) as id`,
    )[0]!.id;
  const claims = (more: Data = {}) => item('heron-lamp', { replaces: ['old-lamp'], ...more });
  /** The GM's exception: this pack's copy of the lamp, whatever the order. */
  const prefer = async (campaignId: string, packId: string) => {
    const link = must(await world.admin.from('campaign_packs').select('id').eq('campaign_id', campaignId).eq('pack_id', packId).single()).id as string;
    must(await world.admin.from('campaign_pack_secrets').upsert({ id: link, campaign_id: campaignId, overrides: { 'item:heron-lamp': 'Heron shrines' } }).select('id'));
  };

  // Each pair is two rules that point to different copies: the first rule of the pair decides.
  it('#2129:asks first whether its part is on, then the GM’s exception, then homebrew, then the order', async () => {
    const off = await pack([claims({ part: 'cellars' })]);
    must(await world.admin.from('packs').update({ extra_meta: { $parts: [{ id: 'cellars', name: 'The Drowned Cellars', kind: 'adventure' }] } }).eq('id', off).select('id'));
    const plain = await pack([item('heron-lamp')]);
    const c = await campaign(plain, off);
    await prefer(c, off);
    expect(claimant(c), 'a part that is off gives way, though the GM picked it').toBeNull();
    expect(claimant(c, off), 'looked at as if its part were on').toBe('heron-lamp');

    const home = await pack([claims()], 'homebrew');
    const above = await pack([item('heron-lamp')]);
    const h = await campaign(home, above);
    expect(claimant(h), 'homebrew comes before the order').toBe('heron-lamp');
    await prefer(h, above);
    expect(claimant(h), 'the exception comes before homebrew').toBeNull();
  });

  it('#2129:passes over a copy that its pack no longer has, as a claim and as the holder of the id', async () => {
    const gone = async (packId: string, id: string) => must(await world.admin.from('library_entries').update({ removed: true }).eq('pack_id', packId).eq('pack_entry_id', id).select('id'));
    const fen = await pack([claims(), item('marsh-lamp', { replaces: ['old-lamp'] }), item('old-lamp')]);
    const c = await campaign(fen);
    await gone(fen, 'old-lamp');
    expect(claimant(c), 'two claim it').toBeNull();
    await gone(fen, 'marsh-lamp');
    expect(claimant(c), 'one of the two is gone').toBe('heron-lamp');
  });
});

describe('an old id as the pack wrote it (#483)', () => {
  /** How often the weather is rolled in a campaign whose rule was switched on under an old id; null: never. */
  async function weatherEvery(options: Made[], choices: Record<string, string>) {
    const fen = await pack([{ kind: 'rulesSet', id: 'fen', data: { weather: { tables: { any: 'fen-sky' }, option: 'lamp-oil=on' } } }, ...options]);
    const c = await campaign(fen);
    must(await world.admin.from('campaign_packs').update({ option_choices: choices }).eq('campaign_id', c).select('id'));
    return sql<{ every: number | null }>(`select private.weather_every('${c}', 'wilderness', null)::integer as every`)[0]!.every;
  }
  const oil = (id: string, replaces: unknown[]): Made => ({ kind: 'option', id, data: { default: 'off', choices: [{ id: 'on', name: 'On' }, { id: 'off', name: 'Off' }], replaces } });

  it('#483:finds the choice of the weather’s rule under an old id with a blank beside it, and none under what is no id', async () => {
    expect(await weatherEvery([oil('lamp-oil', [' lantern-oil '])], { 'lantern-oil': 'on' })).toBe(86_400);
    expect(await weatherEvery([oil('lamp-oil', [7, 'Lantern Oil'])], { 'Lantern Oil': 'on', '7': 'on' })).toBeNull();
    // Two options claim it, one with a blank: it is neither's.
    expect(await weatherEvery([oil('lamp-oil', ['lantern-oil']), oil('whale-oil', ['lantern-oil '])], { 'lantern-oil': 'on' })).toBeNull();
  });

  it('#483:finds a person by an old id with a blank beside it, and nobody when two claim it', async () => {
    const being = (packId: string, id: string) => sql<{ found: string[] }>(`select coalesce(jsonb_agg(e.pack_entry_id), '[]') as found from private.pack_being('${packId}', 'npc', '${id}') e`)[0]!.found;
    const one = await pack([{ kind: 'npc', id: 'ferryman', data: { replaces: ['old-ferryman ', 7, 'Old Ferryman'] } }]);
    expect(['old-ferryman', '7', 'Old Ferryman'].map((id) => being(one, id)), 'by the id, and by nothing that is none').toEqual([['ferryman'], [], []]);
    const two = await pack([{ kind: 'npc', id: 'ferryman', data: { replaces: ['old-ferryman '] } }, { kind: 'npc', id: 'ferrywoman', data: { replaces: ['old-ferryman'] } }]);
    expect(being(two, 'old-ferryman')).toEqual([]);
  });

  it('#483:finds the treasure of a table, and what a person holds, by an old id with a blank beside it', async () => {
    const fen = await pack([
      { kind: 'table', id: 'eel-hoard', data: { rows: [{ treasure: [{ itemId: 'rope' }] }], replaces: [' old-hoard', 7, 'old_hoard'] } },
      { kind: 'npc', id: 'ferryman', data: { holds: [{ itemId: 'rope' }], replaces: ['old-ferryman ', 7, 'old_ferryman'] } },
    ]);
    const c = await campaign(fen);
    const at = (key: string) => sql<{ found: string[] }>(`select coalesce(jsonb_agg(k.source), '[]') as found from private.magic_key('${c}', null, '${key}') k`)[0]!.found;
    expect(at('table:old-hoard:0:0')).toEqual(['table:eel-hoard']);
    expect(at('held:old-ferryman:rope')).toEqual(['npc:ferryman']);
    // A number and a word that is no id are no claim.
    for (const key of ['table:7:0:0', 'table:old_hoard:0:0', 'held:7:rope', 'held:old_ferryman:rope']) expect(at(key), key).toEqual([]);
  });

  it('#483:shows the row of a table that a place’s text names by an old id with a blank beside it', async () => {
    const fen = await pack([
      { kind: 'location', id: 'weir', data: { gm: { text: { blocks: [{ id: 'finds', tableRef: 'old-finds' }, { id: 'none', tableRef: 'Old Finds' }] } } } },
      { kind: 'table', id: 'weir-finds', data: { rows: [{ result: 'A wet boot' }], replaces: [' old-finds ', 7, 'Old Finds'] } },
    ]);
    const c = await campaign(fen);
    expect(() => sql(`select w.words from private.place_row_words('${c}', '${fen}', 'weir', 'none', 0) w`), 'by words that are no id').toThrow('That row isn');
    expect(JSON.stringify(sql(`select w.words from private.place_row_words('${c}', '${fen}', 'weir', 'finds', 0) w`))).toContain('A wet boot');
  });
});

describe('who writes a camp (#1727)', () => {
  /** A direct write on a connection where no camp command has run: what the database answers. Nothing is kept. */
  const answer = (statement: string) => {
    try {
      runSql(sqlTarget(), `do $do$ begin ${statement} raise exception 'it was let through'; end $do$`);
      return 'kept';
    } catch (error) {
      return String(error);
    }
  };

  it('#1727:refuses a row of a camp that no camp command writes, on a connection where none has run', async () => {
    const trip = must(await world.admin.from('expeditions').insert({ campaign_id: world.campaignId, mode: 'dungeon' }).select('id').single()).id as string;
    const camp = `insert into public.camps (campaign_id, expedition_id, group_number, day) values ('${world.campaignId}', '${trip}', 1, 0);`;
    expect(answer(camp)).toContain("You don't have permission to do that.");
    // Neither the row nor a change of it: the camp itself is written here as a command writes it.
    const asCommand = `perform set_config('grimoire.camp_write', 'on', true); ${camp} perform set_config('grimoire.camp_write', null, true);`;
    expect(answer(asCommand)).toContain('it was let through');
    expect(answer(`${asCommand} update public.camps set undone = true where expedition_id = '${trip}';`)).toContain("That can't be changed.");
  });
});
