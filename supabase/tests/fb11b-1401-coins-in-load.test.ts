// Ticket #1401 (FB-11b, F-086): the database's kept load word counts each carrier's own coins, as the app does since
// FB-11 (supabase/migrations/20261219002000_fb11b_1401_coins_in_load.sql). TEST project only (CI: a local Supabase);
// invented content.
//   Purpose:
//   1. Coin mode: purses of 0, 1, 999 and 2,500 coins put a character in the level the app puts them in, every kind of
//      coin weighing one, and travel reads that level's speed, the sheet's.
//   2. Coin moved by the real commands settles the word at once, for both sides of a give, with its "is now" line; Undo
//      brings the coin and both words back (the new line never blocks Undo).
//   3. Armour mode: the coins are in the treasure load whatever the GM's switch says, and coin alone turns the treasure
//      move on (FB-13, #1411); the GM's switch still wins when set.
//   4. The Party stash's coin is nobody's load; slot mode without `coinsPerSlot` (#1872) and no tracking count no coin.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { loadCampaignSetting } from '../../src/app/campaignSetting.ts';
import { speedFromTier } from '../../src/app/travelView.ts';
import { taggedDb } from '../../src/core/eventTags.ts';
import type { Db } from '../../src/core/supabase.ts';
import { speedOf } from '../../src/modules/inventory/encumbrance.ts';
import { loadInventory } from '../../src/modules/inventory/inventory.ts';
import { carrierLoad } from '../../src/modules/inventory/packView.ts';
import { loadPurse } from '../../src/modules/inventory/purse.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

type Coins = Record<string, number>;
type Mode = 'none' | 'coin' | 'armour' | 'slot';

/** Invented load rules: three levels by weight, three by slots, and one armour row. */
const RULES = {
  encumbrance: {
    coin: {
      maxLoadCoin: 2000,
      overMax: 'Cannot budge',
      tiers: [
        { label: 'Nimble', max: 100, movement: '40 ft' },
        { label: 'Laden', max: 1000, movement: '30 ft' },
        { label: 'Bowed', max: 2000, movement: '20 ft' },
      ],
    },
    slot: { tiers: [{ label: 'Free-handed', maxSlots: 4, movement: '40 ft' }, { label: 'Full-handed', maxSlots: 8, movement: '20 ft' }] },
    armour: { maxLoadCoin: 2000, movement: [{ armour: 'none', withoutTreasure: '120 ft', withTreasure: '90 ft' }], armourTypes: {} },
    treasureWeights: { gem: 1 },
  },
};

let world: World;
let campaignId: string;
let packId: string;
let stashId: string;

beforeAll(async () => {
  world = await buildWorld();
  packId = must(await world.admin.from('packs').insert({ owner_user_id: world.gm.id, name: 'Heron load' }).select('id').single()).id as string;
  must(await world.admin.from('library_entries').insert({ pack_id: packId, kind: 'rulesSet', pack_entry_id: 'heron-load', name: 'Heron load', data: { id: 'heron-load', name: 'Heron load', ...RULES } }).select('id'));
  campaignId = must(await world.admin.from('campaigns').insert({ name: 'The Heron Road', created_by: world.gm.id, settings: { encumbrance: { mode: 'coin' } } }).select('id').single()).id as string;
  must(
    await world.admin
      .from('members')
      .insert([
        { campaign_id: campaignId, user_id: world.gm.id, base_role: 'gm' },
        { campaign_id: campaignId, user_id: world.playerA.id, base_role: 'player' },
        { campaign_id: campaignId, user_id: world.playerB.id, base_role: 'player' },
      ])
      .select(),
  );
  must(await world.admin.from('campaign_packs').insert({ campaign_id: campaignId, pack_id: packId, option_choices: {}, priority: 1 }).select());
  stashId = must(await world.admin.from('locations').select('id').eq('campaign_id', campaignId).eq('kind', 'stash').single()).id as string;
}, 300_000);

afterAll(async () => {
  if (packId) await world.admin.from('packs').delete().eq('id', packId);
  await tearDownWorld(world);
}, 60_000);

const setMode = async (mode: Mode) => must(await world.admin.from('campaigns').update({ settings: { encumbrance: { mode } } }).eq('id', campaignId).select('id'));
beforeEach(() => setMode('coin'));

/** A new character of this player's, carrying one thing of 50 weight and 1 slot. */
async function newCharacter(name: string, owner: Person = world.playerA): Promise<string> {
  const id = must(
    await world.admin.from('actors').insert({ campaign_id: campaignId, kind: 'pc', name, owner_type: 'user', owner_user_id: owner.id, approval: 'approved' }).select('id').single(),
  ).id as string;
  must(await world.admin.from('inventory_lines').insert({ campaign_id: campaignId, actor_id: id, name: 'Reed bundle', category: 'gear', weight_coin: 50, slots: 1, qty: 1, how_got: 'found' }).select('id'));
  return id;
}
/** A coin command as the app sends it, with its request id. */
async function coin(person: Person, type: string, fn: 'purse_add' | 'purse_spend' | 'purse_give' | 'purse_take', args: Record<string, unknown>): Promise<string> {
  const requestId = crypto.randomUUID();
  const db = taggedDb(person.db as unknown as Db, { type, level: 'simple', requestId }) as unknown as Person['db'];
  expect((await db.rpc(fn, { campaign: campaignId, ...args })).error).toBeNull();
  return requestId;
}
const add = (actor: string, coins: Coins) => coin(world.gm, 'purse.add', 'purse_add', { actor, location: null, coins });
const keptOf = async (actorId: string) => (must(await world.admin.from('carrier_loads').select('tier').eq('actor_id', actorId)) as { tier: string }[])[0]?.tier;
const coinsOf = async (actorId: string) => must(await world.admin.from('purses').select('coins').eq('actor_id', actorId).single()).coins as Coins;
const wordsLogged = async (actorId: string) =>
  (must(await world.admin.from('events').select('after').eq('type', 'load.tier').eq('target_id', actorId).order('seq', { ascending: true })) as { after: { tier: string } }[]).map((l) => l.after.tier);
const undo = async (person: Person, requestId: string, actorId: string) => {
  const purse = must(await world.admin.from('purses').select('id').eq('actor_id', actorId).single()).id as string;
  const line = must(await world.admin.from('events').select('id').eq('request_id', requestId).eq('target_id', purse).single()).id as string;
  const db = taggedDb(person.db as unknown as Db, { type: 'event.undo', level: 'simple', requestId: crypto.randomUUID() }) as unknown as Person['db'];
  expect((await db.rpc('undo_request', { event_id: line })).error).toBeNull();
};
/** The app's load for this character, read as the GM reads it, the purse with it. */
async function appLoad(actorId: string, mode: 'coin' | 'armour' | 'slot', carrying: boolean | null = null) {
  const db = world.gm.db as unknown as Db;
  const setting = (await loadCampaignSetting(db, world.gm.id, campaignId))!;
  const load = carrierLoad((await loadInventory(db, campaignId))!.lines, actorId, setting.encumbrance, mode, carrying, await loadPurse(db, campaignId, actorId));
  return { load, rules: setting.encumbrance };
}

describe("1. coin mode: each of the carrier's own coins weighs one", () => {
  it.each([
    { coins: 0, word: 'Nimble', speed: 40 },
    { coins: 1, word: 'Nimble', speed: 40 },
    { coins: 999, word: 'Bowed', speed: 20 },
    { coins: 2500, word: 'Cannot budge', speed: null },
  ])('a purse of $coins coins reads $word, in the database and the app alike', async ({ coins, word, speed }) => {
    const id = await newCharacter(`Sedge ${coins}`);
    if (coins > 0) await add(id, { heron: coins });
    expect(await keptOf(id)).toBe(word);
    const { load, rules } = await appLoad(id, 'coin');
    expect(load).toMatchObject({ mode: 'coin', load: 50 + coins });
    expect(load.mode === 'coin' && (load.over ? load.overMax : load.tier?.label)).toBe(word);
    // Travel reads the kept word's speed: the sheet's own while within the limit; over it, travel asks the GM.
    expect(speedFromTier(rules, 'coin', word)).toBe(speed);
    if (speed !== null) expect(speedOf(load)).toBe(speed);
  });

  it('counts every kind of coin alike, one a coin, right at the edge of a level', async () => {
    const id = await newCharacter('Teal');
    await add(id, { heron: 20, bit: 30 });
    expect(await keptOf(id)).toBe('Nimble'); // 50 carried and 50 coins: 100, the level's limit
    await add(id, { bit: 1 });
    expect(await keptOf(id)).toBe('Laden');
    expect(await wordsLogged(id)).toEqual(['Laden']);
  });

  it('counts coin for a character who carries no item at all', async () => {
    const id = must(
      await world.admin.from('actors').insert({ campaign_id: campaignId, kind: 'pc', name: 'Rail', owner_type: 'user', owner_user_id: world.playerA.id, approval: 'approved' }).select('id').single(),
    ).id as string;
    await add(id, { heron: 101 });
    expect(await keptOf(id)).toBe('Laden');
  });
});

describe('a change of the load rules (#1408)', () => {
  // Purpose: a character with coin and no item, whose word was never worked out (coin from before #1401), gets it when the
  // campaign changes to coin or armour mode; one with neither coin nor item gets none.
  it.each([
    { mode: 'coin' as const, word: 'Laden' },
    { mode: 'armour' as const, word: 'Move 90 ft' },
  ])('works out the word of a character with coin alone at a change to $mode mode', async ({ mode, word }) => {
    await setMode('none');
    const [rail, crake] = (must(
      await world.admin.from('actors').insert(['Rail', 'Crake'].map((name) => ({ campaign_id: campaignId, kind: 'pc', name, owner_type: 'user', owner_user_id: world.playerA.id, approval: 'approved' }))).select('id, name'),
    ) as { id: string; name: string }[]).sort((a, b) => b.name.localeCompare(a.name)).map((a) => a.id) as [string, string];
    await add(rail, { heron: 101 });
    must(await world.admin.from('carrier_loads').delete().in('actor_id', [rail, crake]).select('actor_id'));
    await setMode(mode);
    expect([await keptOf(rail), await keptOf(crake)]).toEqual([word, undefined]);
  });
});

describe('2. coin on the move, and Undo', () => {
  it('a give settles both sides, and the giver’s Undo brings the coin and both words back', async () => {
    const wren = await newCharacter('Wren');
    const ash = await newCharacter('Ash', world.playerB);
    await add(wren, { heron: 200 });
    expect([await keptOf(wren), await keptOf(ash)]).toEqual(['Laden', 'Nimble']);
    const give = await coin(world.playerA, 'purse.give', 'purse_give', { from_actor: wren, to_actor: ash, to_location: null, coins: { heron: 180 } });
    expect([await keptOf(wren), await keptOf(ash)]).toEqual(['Nimble', 'Laden']);
    await undo(world.playerA, give, wren);
    expect([await coinsOf(wren), await coinsOf(ash)]).toEqual([{ heron: 200 }, {}]);
    expect([await keptOf(wren), await keptOf(ash)]).toEqual(['Laden', 'Nimble']);
    expect(await wordsLogged(ash)).toEqual(['Laden', 'Nimble']);
  });

  it('a spend that lightens the load can be undone by the player, and an add by the GM', async () => {
    const id = await newCharacter('Plover');
    const given = await add(id, { heron: 200 });
    const spent = await coin(world.playerA, 'purse.spend', 'purse_spend', { actor: id, coins: { heron: 190 }, what_for: 'Eel pie' });
    expect(await keptOf(id)).toBe('Nimble');
    await undo(world.playerA, spent, id);
    expect([await coinsOf(id), await keptOf(id)]).toEqual([{ heron: 200 }, 'Laden']);
    await undo(world.gm, given, id);
    expect([await coinsOf(id), await keptOf(id)]).toEqual([{}, 'Nimble']);
  });
});

describe('3. armour mode: coins are treasure, by weight and for the move', () => {
  const carry = async (id: string, on: boolean | null) => must(await world.admin.from('actors').update({ carrying_treasure: on }).eq('id', id).select('id'));

  it.each([
    { coins: 0, word: 'Move 120 ft', movement: '120 ft' },
    { coins: 1, word: 'Move 90 ft', movement: '90 ft' },
    { coins: 999, word: 'Move 90 ft', movement: '90 ft' },
    { coins: 2500, word: 'Over the limit', movement: '90 ft' },
  ])('a purse of $coins coins alone reads $word, as in the app ($movement)', async ({ coins, word, movement }) => {
    await setMode('armour');
    const id = await newCharacter(`Coot ${coins}`);
    if (coins > 0) await add(id, { heron: coins });
    expect(await keptOf(id)).toBe(word);
    const { load } = await appLoad(id, 'armour');
    expect(load).toMatchObject({ mode: 'armour', load: coins, over: coins > 2000, movement });
  });

  it("the GM's switch wins over the coins for the move when set, never whether the coins weigh", async () => {
    await setMode('armour');
    const id = await newCharacter('Grebe');
    await add(id, { heron: 999 });
    await carry(id, true);
    expect(await keptOf(id)).toBe('Move 90 ft');
    await carry(id, false);
    expect(await keptOf(id)).toBe('Move 120 ft');
    // Set back to unset, the coins alone turn the treasure move on again.
    await carry(id, null);
    expect(await keptOf(id)).toBe('Move 90 ft');
    await add(id, { heron: 1501 });
    expect(await keptOf(id)).toBe('Over the limit');
    expect((await appLoad(id, 'armour', false)).load).toMatchObject({ load: 2500, over: true });
  });
});

describe('4. what never counts', () => {
  it("the Party stash's coin is nobody's load", async () => {
    const id = await newCharacter('Dunlin');
    await coin(world.gm, 'purse.add', 'purse_add', { actor: null, location: stashId, coins: { heron: 2500 } });
    // A change to the character's own things works the word out again, the stash full: still light.
    must(await world.admin.from('inventory_lines').update({ qty: 2 }).eq('actor_id', id).select('id'));
    expect(await keptOf(id)).toBe('Nimble');
    await coin(world.playerA, 'purse.take', 'purse_take', { from_actor: null, from_location: stashId, to_actor: id, coins: { heron: 1 } });
    expect(await keptOf(id)).toBe('Laden'); // 100 carried and the one coin that is now their own
  });

  it('slot mode without `coinsPerSlot` counts no coin, and no tracking keeps no word for it', async () => {
    await setMode('slot');
    const slotted = await newCharacter('Snipe');
    await add(slotted, { heron: 2500 });
    expect(await keptOf(slotted)).toBe('Free-handed');
    expect(await wordsLogged(slotted)).toEqual([]);
    await setMode('none');
    const free = await newCharacter('Godwit');
    await add(free, { heron: 2500 });
    expect(await keptOf(free)).toBe('');
    expect(await wordsLogged(free)).toEqual([]);
  });

  // Purpose: the mode changed to coins afterwards finds the purse too, so nothing waits for the next coin.
  it('a campaign switched to coin weights counts the purses already full', async () => {
    await setMode('none');
    const id = await newCharacter('Curlew');
    await add(id, { heron: 999 });
    await setMode('coin');
    expect(await keptOf(id)).toBe('Bowed');
  });
});
