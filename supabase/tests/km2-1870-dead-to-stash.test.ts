// A dead character's things go to the Party Stash (KM2, #1870; docs/specs/pack-tab.md, PKT2; pkb-27), what only the real
// database shows. A local database or the TEST project only; invented names. What both sides show is in the shared scenarios
// (src/testing/scenarios/deadToStash.scenario.ts and characterDies.scenario.ts).
//   Purpose:
//   1. A gift or coin given at the same moment as the death never stays on the dead: it is in the stash, or was refused.
//   2. The same death sent twice at once moves the coin once.
//   3. Neither the death nor its Undo writes a line about the load, though the stored word for it follows the things.
//   4. A thing nobody has identified keeps what the GM keeps of it in the stash, and no player's read tells it.
//   5. Every function that writes coin refuses a dead character, and the stash still takes and gives.
//   6. A direct call or a direct write puts nothing on a dead character, the GM's neither; a player can't mark one dead.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';
import { tagged } from './sendTwice.ts';

type Coins = Record<string, number>;
type Answer = { data?: unknown; error: { code?: string; message: string } | null };
const DEAD = "Fern is dead and can't carry anything.";
/** What only the GM may read of a thing; too long to stand in an id by chance. */
const CHARGES = 1_907_640_137;

let world: World;
let stashId: string;
let placeId: string;
let packId: string;

beforeAll(async () => {
  world = await buildWorld();
  stashId = must(await world.admin.from('locations').select('id').eq('campaign_id', world.campaignId).eq('kind', 'stash').single()).id as string;
  placeId = must(await world.admin.from('places').insert({ campaign_id: world.campaignId, name: 'The Moth Gallery' }).select('id').single()).id as string;
  // The setting's coin, which a find names.
  packId = must(await world.admin.from('packs').insert({ owner_user_id: world.gm.id, name: 'Reed rules', version: '0.1', kind: 'setting' }).select('id').single()).id as string;
  const data = { id: 'reed-rules', name: 'Reed rules', currency: [{ key: 'heron', label: 'herons', valueInBase: 1 }] };
  must(await world.admin.from('library_entries').insert({ pack_id: packId, kind: 'rulesSet', pack_entry_id: 'reed-rules', name: 'Reed rules', data }).select('id'));
  must(await world.admin.from('campaign_packs').insert({ campaign_id: world.campaignId, pack_id: packId, created_by: world.gm.id, option_choices: {} }).select('id'));
}, 300_000);
afterAll(async () => {
  await world.admin.from('campaign_packs').delete().eq('pack_id', packId);
  await world.admin.from('packs').delete().eq('id', packId);
  await tearDownWorld(world);
}, 60_000);

/** Player A's Fern, holding this coin. */
async function fern(coins: Coins = {}): Promise<string> {
  const id = must(await world.admin.from('actors').insert({ campaign_id: world.campaignId, kind: 'pc', name: 'Fern', owner_type: 'user', owner_user_id: world.playerA.id, approval: 'approved' }).select('id').single()).id as string;
  await setCoins(id, coins);
  return id;
}
const setCoins = async (actor: string, coins: Coins) => void must(await world.admin.from('purses').update({ coins }).eq('actor_id', actor).select('id'));
const setStash = async (coins: Coins) => void must(await world.admin.from('purses').update({ coins }).eq('location_id', stashId).select('id'));
const coinsOf = async (actor: string) => must(await world.admin.from('purses').select('coins').eq('actor_id', actor).single()).coins as Coins;
const stashCoins = async () => must(await world.admin.from('purses').select('coins').eq('location_id', stashId).single()).coins as Coins;
const thing = async (actor: string, values: Record<string, unknown> = {}) =>
  must(await world.admin.from('inventory_lines').insert({ campaign_id: world.campaignId, actor_id: actor, name: 'Bone comb', category: 'gear', qty: 1, how_got: 'found', ...values }).select('id').single()).id as string;
const lineOf = async (id: string) => must(await world.admin.from('inventory_lines').select('*').eq('id', id).single()) as Record<string, unknown>;
const call = async (person: Person, type: string, fn: string, args: Record<string, unknown>, requestId: string = crypto.randomUUID()) => (await tagged(person, type, requestId).rpc(fn, args)) as Answer;
const dies = (actor: string, requestId?: string) => call(world.gm, 'character.die', 'character_dies', { actor }, requestId);
const deathOf = async (actor: string) => must(await world.admin.from('events').select('id').eq('target_id', actor).eq('type', 'character.die').is('reverts_event_id', null).single()).id as string;
const undoDeath = async (actor: string) => (await world.gm.db.rpc('undo_request_said', { event_id: await deathOf(actor) })) as Answer;

describe("a dead character's things, on the database", () => {
  it('leaves nothing on the dead when a gift lands at the same moment', async () => {
    await setStash({});
    let given = 0;
    for (let round = 0; round < 6; round += 1) {
      const actor = await fern();
      const comb = await thing(world.ashId);
      await setCoins(world.ashId, { heron: 1 });
      const [died, gift, coin] = await Promise.all([
        dies(actor),
        tagged(world.playerB, 'inventory.move', crypto.randomUUID()).from('inventory_lines').update({ actor_id: actor }).eq('id', comb).select('id') as unknown as Promise<Answer>,
        call(world.playerB, 'purse.give', 'purse_give', { campaign: world.campaignId, from_actor: world.ashId, to_actor: actor, to_location: null, coins: { heron: 1 } }),
      ]);
      expect(died.error).toBeNull();
      for (const answer of [gift, coin]) if (answer.error) expect(answer.error.message).toBe(DEAD);
      expect(await lineOf(comb)).toMatchObject(gift.error ? { actor_id: world.ashId, location_id: null } : { actor_id: null, location_id: stashId });
      expect(await coinsOf(actor)).toEqual({});
      expect(await coinsOf(world.ashId)).toEqual(coin.error ? { heron: 1 } : {});
      if (!coin.error) given += 1;
    }
    expect((await stashCoins()).heron ?? 0).toBe(given);
  });

  it('moves the coin once when the same death is sent twice at once', async () => {
    await setStash({});
    const actor = await fern({ heron: 12 });
    const requestId = crypto.randomUUID();
    const both = await Promise.all([dies(actor, requestId), dies(actor, requestId)]);
    expect(both.map((r) => r.error)).toEqual([null, null]);
    expect([await coinsOf(actor), await stashCoins()]).toEqual([{}, { heron: 12 }]);
  });

  it('writes no line about the load, for the death or its Undo', async () => {
    await setStash({});
    const actor = await fern({ heron: 900 });
    await thing(actor, { name: 'Bog iron anvil', weight_coin: 4000 });
    const tier = async () => (must(await world.admin.from('carrier_loads').select('tier').eq('actor_id', actor)) as { tier: string }[])[0]?.tier;
    const lines = async () => (must(await world.admin.from('events').select('id').eq('campaign_id', world.campaignId).eq('type', 'load.tier')) as unknown[]).length;
    const [before, loaded] = [await lines(), await tier()];
    expect((await dies(actor)).error).toBeNull();
    const light = await tier();
    expect((await undoDeath(actor)).error).toBeNull();
    expect([await lines(), await tier()]).toEqual([before, loaded]);
    if (loaded) expect(light).not.toBe(loaded);
  });

  it('keeps an unidentified thing as unknown in the stash as it was', async () => {
    const actor = await fern();
    const wand = await thing(actor, { name: 'Pale stick', appears_as: 'Pale stick', identified: false });
    must(await world.admin.from('inventory_line_secrets').insert({ id: wand, campaign_id: world.campaignId, charges_total: CHARGES }).select('id'));
    const was = await lineOf(wand);
    expect((await dies(actor)).error).toBeNull();
    expect(await lineOf(wand)).toEqual({ ...was, actor_id: null, location_id: stashId, version: expect.anything(), updated_at: expect.anything() });
    for (const player of [world.playerA, world.playerB]) {
      const inStash = must(await player.db.from('inventory_lines').select('*').eq('location_id', stashId));
      const kept = must(await player.db.from('inventory_line_secrets').select('*').eq('id', wand));
      const log = must(await player.db.from('events').select('*').eq('campaign_id', world.campaignId));
      expect(JSON.stringify([inStash, kept, log])).not.toContain(String(CHARGES));
      expect(JSON.stringify(inStash)).toContain(wand);
    }
    must(await world.admin.from('inventory_lines').delete().eq('id', wand).select('id'));
    const undone = await undoDeath(actor);
    expect(undone).toMatchObject({ error: null, data: { notBack: [{ name: 'Pale stick', qty: 1 }] } });
  });

  it('refuses coin to the dead by every function that writes it, and the stash still takes and gives', async () => {
    const actor = await fern();
    await setStash({ heron: 20 });
    await setCoins(world.wrenId, { heron: 20 });
    expect((await dies(actor)).error).toBeNull();
    const campaign = world.campaignId;
    const ways: [string, Answer][] = [
      ['purse_add', await call(world.gm, 'purse.add', 'purse_add', { campaign, actor, location: null, coins: { heron: 1 } })],
      ["a player's purse_add", await call(world.playerA, 'purse.add', 'purse_add', { campaign, actor, location: null, coins: { heron: 1 } })],
      ['purse_give', await call(world.playerA, 'purse.give', 'purse_give', { campaign, from_actor: world.wrenId, to_actor: actor, to_location: null, coins: { heron: 1 } })],
      ['purse_take', await call(world.playerA, 'purse.take', 'purse_take', { campaign, from_actor: null, from_location: stashId, to_actor: actor, coins: { heron: 1 } })],
      ['give_find, coin', await call(world.gm, 'find.give', 'give_find', { campaign, to_actor: actor, place: placeId, things: [], coins: { heron: 1 }, rows: [] })],
      ['give_find, a thing', await call(world.gm, 'find.give', 'give_find', { campaign, to_actor: actor, place: placeId, things: [{ name: 'A silver hook', qty: 1 }], coins: {}, rows: [] })],
      ['divide_stash', await call(world.playerA, 'stash.divide', 'divide_stash', { campaign, stash: stashId, sharers: [world.wrenId, actor], things: [], seen_coins: { heron: 20 } })],
    ];
    for (const [way, answer] of ways) expect([way, answer.error?.message]).toEqual([way, DEAD]);
    expect([await coinsOf(actor), await coinsOf(world.wrenId), await stashCoins()]).toEqual([{}, { heron: 20 }, { heron: 20 }]);

    // The stash is nobody's body: coin still goes in and out of it, and the death still comes back.
    expect((await call(world.playerA, 'purse.give', 'purse_give', { campaign, from_actor: world.wrenId, to_actor: null, to_location: stashId, coins: { heron: 5 } })).error).toBeNull();
    expect((await call(world.playerA, 'purse.take', 'purse_take', { campaign, from_actor: null, from_location: stashId, to_actor: world.wrenId, coins: { heron: 5 } })).error).toBeNull();
    expect(await undoDeath(actor)).toMatchObject({ error: null, data: null });
    expect((await call(world.gm, 'purse.add', 'purse_add', { campaign, actor, location: null, coins: { heron: 1 } })).error).toBeNull();
  });

  it('puts nothing on the dead by a direct write, and no player marks one dead', async () => {
    const actor = await fern();
    for (const player of [world.playerA, world.playerB]) expect((await call(player, 'character.die', 'character_dies', { actor })).error?.code).toBe('42501');
    expect((await dies(actor)).error).toBeNull();
    const comb = await thing(world.wrenId);
    for (const person of [world.gm, world.playerA]) {
      const put = await person.db.from('inventory_lines').insert({ campaign_id: world.campaignId, actor_id: actor, name: 'Bone comb', category: 'gear', qty: 1, how_got: 'found' });
      expect(put.error?.message).toBe(DEAD);
      expect((await person.db.from('inventory_lines').update({ actor_id: actor }).eq('id', comb)).error?.message).toBe(DEAD);
      expect((await person.db.from('purses').update({ coins: { heron: 1 } }).eq('actor_id', actor).select('id')).data ?? []).toEqual([]);
    }
    expect(must(await world.admin.from('inventory_lines').select('id').eq('actor_id', actor))).toEqual([]);
    expect(await coinsOf(actor)).toEqual({});
  });
});
