// Who takes and reads a character's coin, and the read behind Draw (#1871; docs/specs/pack-tab.md, KM3;
// supabase/migrations/20261230000010_pt_1871_who_reads_coin.sql; hard rules 3 and 5). A local database or the TEST
// project only; invented names. What both sides show is in the shared scenarios (whoReadsCoin and itemTable,
// src/testing/scenarios); here is what only the real database has: its composed reads, direct calls, the log's own rule,
// and which of several tables of one id is read.
//   Purpose:
//   1. No read of the database sends another player a character's coin, well, Down or dead, a hireling's too: not the
//      table, not public.pack_for_players, not public.scene_for_players; and a line written while it was Down stays
//      closed.
//   2. A direct call to purse_take by a player moves nothing out of any character's purse, their own hireling's too; it
//      serves the stash.
//   3. The GM gives from a character's purse, but not from another person's draft; Undo by either of its two lines
//      leaves both purses as they were; a player can't undo it; the same request sent again gives once.
//   4. public.item_table: the campaign's own version of a table comes first, then the one of the thing's own pack, and
//      the one found never gives way to another; a mark kept among the GM's parts is read; a table of 100 rows comes
//      whole; a line that isn't there, or whose pack is no longer in use, gives nothing.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { taggedDb } from '../../src/core/eventTags.ts';
import type { Db } from '../../src/core/supabase.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

type Coins = Record<string, number>;
type Answer = { data?: unknown; error: { code?: string; message: string } | null };
/** An amount nothing else in the world holds, so any read that tells it is a leak. */
const COINS = 40417;

let world: World;
let stashId: string;
const packs: string[] = [];

const tagged = (person: Person, type: string, requestId: string = crypto.randomUUID()) =>
  taggedDb(person.db as unknown as Db, { type, level: 'simple', requestId }) as unknown as Person['db'];
const coinsOf = async (actorId: string) => must(await world.admin.from('purses').select('coins').eq('actor_id', actorId).single()).coins as Coins;
const stashCoins = async () => must(await world.admin.from('purses').select('coins').eq('location_id', stashId).single()).coins as Coins;
const setCoins = async (where: { actor?: string; stash?: true }, coins: Coins) => {
  const q = world.admin.from('purses').update({ coins });
  must(await (where.stash ? q.eq('location_id', stashId) : q.eq('actor_id', where.actor!)).select('id'));
};
const setActor = async (id: string, values: Record<string, unknown>) => must(await world.admin.from('actors').update(values).eq('id', id).select('id'));
const actorOf = async (owner: Person, values: Record<string, unknown>) =>
  must(await world.admin.from('actors').insert({ campaign_id: world.campaignId, kind: 'pc', name: 'Reed Tam', owner_type: 'user', owner_user_id: owner.id, approval: 'approved', status: 'active', ...values }).select('id').single()).id as string;

type Entry = { kind: string; id: string; data: Record<string, unknown>; hidden?: Record<string, unknown> };
/** An invented pack in use by the campaign, its hidden parts kept where the import keeps them. */
async function pack(name: string, entries: Entry[], values: Record<string, unknown> = {}, priority = packs.length + 1): Promise<string> {
  const id = must(await world.admin.from('packs').insert({ owner_user_id: world.gm.id, name, version: '0.1', kind: 'setting', ...values }).select('id').single()).id as string;
  packs.push(id);
  for (const e of entries) {
    const made = must(await world.admin.from('library_entries').insert({ pack_id: id, kind: e.kind, pack_entry_id: e.id, name: e.id, data: e.data }).select('id').single());
    if (e.hidden) must(await world.admin.from('library_entry_secrets').upsert({ id: made.id, pack_id: id, data: e.hidden }).select('id'));
  }
  must(await world.admin.from('campaign_packs').insert({ campaign_id: world.campaignId, pack_id: id, created_by: world.gm.id, option_choices: {}, priority }).select('id'));
  return id;
}

beforeAll(async () => {
  world = await buildWorld();
  stashId = must(await world.admin.from('locations').select('id').eq('campaign_id', world.campaignId).eq('kind', 'stash').single()).id as string;
  await pack('Fen marks', [{ kind: 'rulesSet', id: 'fen-rules', data: { death: { at: 0 } } }]);
}, 300_000);
afterAll(async () => {
  for (const id of packs) {
    await world.admin.from('campaign_packs').delete().eq('pack_id', id);
    await world.admin.from('packs').delete().eq('id', id);
  }
  await tearDownWorld(world);
}, 60_000);
beforeEach(async () => {
  await setCoins({ actor: world.wrenId }, { heron: 30 });
  await setCoins({ actor: world.ashId }, { heron: COINS });
  await setCoins({ stash: true }, {});
  await setActor(world.ashId, { status: 'active', hp_current: 5 });
});

/** Each read that sends purses, as this person: the words it answers. */
async function everyRead(person: Person): Promise<Record<string, string>> {
  const campaign = world.campaignId;
  const told = async (name: string) => {
    const { data, error } = (await person.db.rpc(name, { campaign })) as Answer;
    if (error) throw new Error(`${name}: ${error.message}`);
    return JSON.stringify(data);
  };
  return {
    table: JSON.stringify(must(await person.db.from('purses').select('*').eq('campaign_id', campaign))),
    pack_for_players: await told('pack_for_players'),
    scene_for_players: await told('scene_for_players'),
  };
}

describe('1. no read tells another player a character\'s coin', () => {
  it.each([
    { state: 'well', row: { hp_current: 5 } },
    { state: 'Down', row: { hp_current: 0 } },
    { state: 'dead', row: { status: 'dead' } },
  ])("$state: Player A reads neither the coin nor the purse of Player B's character, by any read", async ({ row }) => {
    await setActor(world.ashId, row);
    const ashPurse = must(await world.admin.from('purses').select('id').eq('actor_id', world.ashId).single()).id as string;
    for (const [name, words] of Object.entries(await everyRead(world.playerA))) {
      expect([name, words.includes(String(COINS)), words.includes(ashPurse)]).toEqual([name, false, false]);
    }
    // The same reads do hold it for its own player, so the ones above are not empty for another reason.
    const own = await everyRead(world.playerB);
    expect([own.table!.includes(String(COINS)), own.pack_for_players!.includes(String(COINS)), own.scene_for_players!.includes(ashPurse)]).toEqual([true, true, true]);
  });

  it("a Down hireling's coin is its employer's and the GM's", async () => {
    const pip = await actorOf(world.playerB, { kind: 'hireling', name: 'Pip the link-boy', hp_current: 0, hp_max: 3 });
    await setCoins({ actor: world.ashId }, {});
    await setCoins({ actor: pip }, { heron: COINS });
    for (const [name, words] of Object.entries(await everyRead(world.playerA))) expect([name, words.includes(String(COINS))]).toEqual([name, false]);
    expect((await everyRead(world.playerB)).table).toContain(String(COINS));
    expect((await everyRead(world.gm)).table).toContain(String(COINS));
  });

  it('a line written while the character was Down is closed to another player, then and after', async () => {
    await setActor(world.ashId, { hp_current: 0 });
    const requestId = crypto.randomUUID();
    expect((await tagged(world.playerB, 'purse.spend', requestId).rpc('purse_spend', { campaign: world.campaignId, actor: world.ashId, coins: { heron: 1 } })).error).toBeNull();
    const seen = async (person: Person) => must(await person.db.from('events').select('id').eq('request_id', requestId)).length;
    expect([await seen(world.playerA), await seen(world.playerB), await seen(world.gm)]).toEqual([0, 1, 1]);
    await setActor(world.ashId, { hp_current: 5 });
    expect(await seen(world.playerA)).toBe(0);
  });
});

describe('2. a direct call to purse_take', () => {
  const take = (person: Person, from: { actor?: string; stash?: true }, to: string, n = 1) =>
    tagged(person, 'purse.take').rpc('purse_take', { campaign: world.campaignId, from_actor: from.actor ?? null, from_location: from.stash ? stashId : null, to_actor: to, coins: { heron: n } }) as unknown as Promise<Answer>;

  it("is refused to a player for each character's purse, their own hireling's too, and moves nothing", async () => {
    const pip = await actorOf(world.playerA, { kind: 'hireling', name: 'Pip the link-boy', status: 'dead' });
    await setCoins({ actor: pip }, { heron: 6 });
    for (const row of [{ hp_current: 5 }, { hp_current: 0 }, { status: 'dead' }]) {
      await setActor(world.ashId, row);
      expect((await take(world.playerA, { actor: world.ashId }, world.wrenId)).error?.code).toBe('42501');
    }
    expect((await take(world.playerA, { actor: pip }, world.wrenId)).error?.code).toBe('42501');
    expect([await coinsOf(world.ashId), await coinsOf(pip), await coinsOf(world.wrenId)]).toEqual([{ heron: COINS }, { heron: 6 }, { heron: 30 }]);
  });

  it('serves the stash to a player, and any purse to the GM', async () => {
    await setCoins({ stash: true }, { heron: 9 });
    expect((await take(world.playerA, { stash: true }, world.wrenId, 4)).error).toBeNull();
    expect((await take(world.gm, { actor: world.ashId }, world.wrenId, 17)).error).toBeNull();
    expect([await stashCoins(), await coinsOf(world.wrenId), await coinsOf(world.ashId)]).toEqual([{ heron: 5 }, { heron: 51 }, { heron: COINS - 17 }]);
  });
});

describe("3. the GM gives from a character's purse", () => {
  const give = (person: Person, from: string, to: { actor?: string; stash?: true }, requestId: string = crypto.randomUUID()) =>
    tagged(person, 'purse.give', requestId).rpc('purse_give', { campaign: world.campaignId, from_actor: from, to_actor: to.actor ?? null, to_location: to.stash ? stashId : null, coins: { heron: 5 } }) as unknown as Promise<Answer>;
  const linesOf = async (requestId: string) =>
    must(await world.admin.from('events').select('id, type, audience, reason').eq('request_id', requestId).order('seq')) as { id: string; type: string; audience: string; reason: string }[];
  const undo = (person: Person, id: string) => tagged(person, 'event.undo').rpc('undo_request', { event_id: id }) as unknown as Promise<Answer>;

  it('to a character and to the stash; Undo by either line leaves both purses as they were, and a player can\'t undo it', async () => {
    for (const to of [{ actor: world.ashId }, { stash: true as const }]) {
      const now = async () => [await coinsOf(world.wrenId), to.actor ? await coinsOf(to.actor) : await stashCoins()];
      const before = await now();
      for (const side of [0, 1]) {
        const requestId = crypto.randomUUID();
        expect((await give(world.gm, world.wrenId, to, requestId)).error).toBeNull();
        expect((await now())[0]).toEqual({ heron: 25 });
        const lines = await linesOf(requestId);
        expect(lines.map((l) => l.type)).toEqual(['purse.give', 'purse.give']);
        expect((await undo(world.playerA, lines[side]!.id)).error).not.toBeNull();
        expect((await now())[0]).toEqual({ heron: 25 });
        expect((await undo(world.gm, lines[side]!.id)).error).toBeNull();
        expect(await now()).toEqual(before);
      }
    }
  });

  it("from an archived character's purse, never from another person's draft, and the same request once", async () => {
    const bram = await actorOf(world.playerA, { name: 'Old Bram', status: 'archived' });
    const fern = await actorOf(world.playerA, { name: 'Fern', approval: 'draft' });
    for (const id of [bram, fern]) await setCoins({ actor: id }, { heron: 12 });
    const requestId = crypto.randomUUID();
    for (let i = 0; i < 2; i += 1) expect((await give(world.gm, bram, { stash: true }, requestId)).error).toBeNull();
    expect((await give(world.gm, fern, { stash: true })).error?.code).toBe('42501');
    expect([await coinsOf(bram), await coinsOf(fern), await stashCoins()]).toEqual([{ heron: 7 }, { heron: 12 }, { heron: 5 }]);
  });

  it("another player and an outsider still can't", async () => {
    for (const person of [world.playerB, world.outsider]) expect((await give(person, world.wrenId, { stash: true })).error?.code).toBe('42501');
    expect(await coinsOf(world.wrenId)).toEqual({ heron: 30 });
  });
});

describe("4. a thing's own table", () => {
  const use = ['treasure.itemUse'];
  const item = (id: string, tableId: string): Entry => ({ kind: 'item', id, data: { id, name: id, category: 'gear', refs: { tableId } } });
  const drawsOf = (id: string, word: string, more: Record<string, unknown> = {}): Entry => ({ kind: 'table', id, data: { id, name: id, uses: use, rows: [{ key: word, result: `${word} speaks.` }], ...more } });
  /** One of the pack's things on Wren, as the database keeps it. */
  const held = async (packId: string, entryId: string) =>
    must(await world.admin.from('inventory_lines').insert({ campaign_id: world.campaignId, actor_id: world.wrenId, name: entryId, how_got: 'found', source_pack_id: packId, source_entry_id: entryId }).select('id').single()).id as string;
  const read = async (person: Person, line: string, at?: number) => {
    const { data, error } = (await person.db.rpc('item_table', { the_line: line, ...(at === undefined ? {} : { row_at: at }) })) as Answer;
    if (error) throw new Error(error.message);
    return data as { die?: string; rows?: { at: number; name?: string }[]; name?: string; words?: { text: unknown }[] } | null;
  };
  const names = async (person: Person, line: string) => (await read(person, line))?.rows?.map((r) => r.name) ?? null;

  it("the campaign's own version of a table first, then the thing's own pack's, then another pack's", async () => {
    const own = await pack('Fen decks', [item('deck', 'draws'), item('far-deck', 'far-draws'), drawsOf('draws', 'Own heron')]);
    await pack('Bog decks', [drawsOf('draws', 'Bog toad'), drawsOf('far-draws', 'Far moon')]);
    const deck = await held(own, 'deck');
    expect(await names(world.playerA, deck)).toEqual(['Own heron']);
    expect(await names(world.playerA, await held(own, 'far-deck'))).toEqual(['Far moon']);
    await pack('House rules', [drawsOf('draws', 'House eel')], { kind: 'homebrew', campaign_id: world.campaignId });
    expect(await names(world.playerA, deck)).toEqual(['House eel']);
  });

  it('a table that is not for the reader never gives way to another pack\'s of the same id', async () => {
    const own = await pack('Moss decks', [item('moss-deck', 'moss-draws'), drawsOf('moss-draws', 'Moss king', { uses: ['treasure.itemFound'] })]);
    await pack('Moss copies', [drawsOf('moss-draws', 'Copied king')]);
    const deck = await held(own, 'moss-deck');
    expect([await names(world.playerA, deck), await names(world.gm, deck)]).toEqual([null, null]);
  });

  it("a mark or a use the pack keeps among the GM's parts is read: the player gets nothing, the GM the table", async () => {
    const own = await pack('Reed decks', [
      item('reed-deck', 'reed-draws'),
      { ...drawsOf('reed-draws', 'Reed queen'), hidden: { uses: [...use, 'treasure.itemReference'] } },
      item('sill-deck', 'sill-draws'),
      { kind: 'table', id: 'sill-draws', data: { id: 'sill-draws', name: 'sill-draws', uses: use, gmOnly: ['rows'] }, hidden: { rows: [{ key: 'Sill wight', result: 'It waits.' }] } },
    ]);
    for (const [entry, name] of [['reed-deck', 'Reed queen'], ['sill-deck', 'Sill wight']] as const) {
      const deck = await held(own, entry);
      expect([await names(world.playerA, deck), await names(world.gm, deck)], entry).toEqual([null, [name]]);
    }
  });

  it('a table of 100 rows comes whole by name, and its last row by itself; names only in the list', async () => {
    const rows = Array.from({ length: 100 }, (_, i) => ({ min: i + 1, max: i + 1, cells: [`Eel ${i + 1}`, `It weighs ${i + 1} reeds.`] }));
    const own = await pack('Eel lists', [item('eel-pot', 'eels'), { kind: 'table', id: 'eels', data: { id: 'eels', name: 'Eels', use: 'treasure.itemUse', die: 'd100', columns: ['Eel', 'Weight'], rows } }]);
    const pot = await held(own, 'eel-pot');
    const list = await read(world.playerA, pot);
    expect([list?.die, list?.rows?.length, JSON.stringify(list).includes('weighs')]).toEqual(['d100', 100, false]);
    expect(await read(world.playerA, pot, 99)).toEqual({ at: 99, roll: '100', name: 'Eel 100', words: [{ lead: 'Weight', text: 'It weighs 100 reeds.' }] });
    expect(await read(world.playerA, pot, -1)).toBeNull();
  });

  it('a line that is not there gives nothing, and a thing whose pack is no longer in use gives nothing', async () => {
    expect(await read(world.gm, crypto.randomUUID())).toBeNull();
    const own = await pack('Loft decks', [item('loft-deck', 'loft-draws'), drawsOf('loft-draws', 'Loft owl')]);
    const deck = await held(own, 'loft-deck');
    expect(await names(world.playerA, deck)).toEqual(['Loft owl']);
    must(await world.admin.from('campaign_packs').delete().eq('pack_id', own).select('id'));
    expect([await read(world.playerA, deck), await read(world.gm, deck)]).toEqual([null, null]);
  });
});
