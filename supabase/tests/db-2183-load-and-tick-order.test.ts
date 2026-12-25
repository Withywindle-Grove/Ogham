// Issue #2183: two different requests on one character's things and coins never block each other for good. As it
// commits, a change to a pack or a purse works out the load of each character it touched (public.carrier_loads) and
// counts the campaign's tick (public.campaign_ticks). Every request takes the tick before any load, so none holds one of
// the two while it waits for the other (private.record_load_tier, private.refresh_load_tier_on_treasure,
// private.settle_campaign_tiers; supabase/migrations/…_db_2183_tick_before_load.sql).
// TEST project or CI's local database; invented names, coins and load rules.
//   Purpose (each with no deadlock counted by the database, which can stop a load and tell neither request):
//   1. A split of Wren's stack that waits at Wren's load, and a give from Ash to Wren that comes there after it, both go
//      through, and both characters' load words are right.
//   2. Two things handed over at once, one each way, leave the right load words on both characters.
//   3. Wren's "carrying treasure" switch and a split of Wren's stack at the same moment both go through.
//   4. A change of the campaign's load rules and the delete of a character at the same moment both go through, and every
//      character left has its new load words.
import { afterAll, beforeAll, expect, it } from 'vitest';
import { holdWhile, tagged } from './sendTwice.ts';
import { runSql } from './sqlQuery.mjs';
import { sqlTarget } from './sqlTarget.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

let world: World;
let packId: string;

beforeAll(async () => {
  world = await buildWorld();
  packId = must(await world.admin.from('packs').insert({ owner_user_id: world.gm.id, name: 'Heron load' }).select('id').single()).id as string;
  const encumbrance = {
    coin: { tiers: [{ label: 'Nimble', max: 500 }, { label: 'Laden', max: 1200 }, { label: 'Bowed', max: 3000 }] },
    slot: { tiers: [{ label: 'Free-handed', maxSlots: 50 }] },
  };
  must(await world.admin.from('library_entries').insert({ pack_id: packId, kind: 'rulesSet', pack_entry_id: 'heron-load', name: 'Heron load', data: { id: 'heron-load', name: 'Heron load', encumbrance } }).select('id'));
  must(await world.admin.from('campaigns').update({ settings: { encumbrance: { mode: 'coin' } } }).eq('id', world.campaignId).select('id'));
  must(await world.admin.from('campaign_packs').insert({ campaign_id: world.campaignId, pack_id: packId, option_choices: {}, priority: 9 }).select());
}, 300_000);
afterAll(async () => {
  if (packId) await world.admin.from('packs').delete().eq('id', packId);
  await tearDownWorld(world);
}, 60_000);

type Send = () => PromiseLike<{ error: unknown }>;
const as = (person: Person, type: string) => tagged(person, type, crypto.randomUUID());
const carry = async (actor: string, name: string, qty: number, weight = 0) =>
  must(
    await world.admin
      .from('inventory_lines')
      .insert({ campaign_id: world.campaignId, actor_id: actor, name, category: 'gear', stack: 20, qty, weight_coin: weight, how_got: 'found' })
      .select('id')
      .single(),
  ).id as string;
/** Puts so many coins in both purses; each coin weighs one. */
async function setHerons(wren: number, ash: number): Promise<void> {
  must(await world.admin.from('purses').update({ coins: { heron: wren } }).eq('actor_id', world.wrenId).select('id').single());
  must(await world.admin.from('purses').update({ coins: { heron: ash } }).eq('actor_id', world.ashId).select('id').single());
}
/** The load words the database keeps for Wren and Ash. */
async function words(): Promise<(string | undefined)[]> {
  const kept = must(await world.admin.from('carrier_loads').select('actor_id, tier').in('actor_id', [world.wrenId, world.ashId])) as { actor_id: string; tier: string }[];
  return [world.wrenId, world.ashId].map((id) => kept.find((k) => k.actor_id === id)?.tier);
}
const split =
  (line: string): Send =>
  () =>
    as(world.playerA, 'inventory.split').rpc('split_inventory_line', { line, how_many: 5 });
const stacksOf = async (name: string) =>
  (must(await world.admin.from('inventory_lines').select('qty').eq('actor_id', world.wrenId).eq('name', name)) as { qty: number }[]).map((l) => l.qty).sort((a, b) => a - b);

/** How many deadlocks the database has counted: one that stops a load reaches no answer (private.settle_load_tier). */
const deadlocks = () =>
  (JSON.parse(runSql(sqlTarget(), 'select deadlocks::int as n from pg_stat_database where datname = current_database()')) as { n: number }[])[0]!.n;

/**
 * Two requests that come to one row, `meeting`, in this order: another session holds the row until both wait, and one
 * more holds `gate`, a row the second request needs first, until the first one waits at its commit.
 */
async function meetInOrder(meeting: string, first: Send, gate: string, second: Send): Promise<{ errors: unknown[]; deadlocks: number }> {
  const before = deadlocks();
  // Both wait, and the gate (the one other session of holdWhile) is open.
  const met = await holdWhile(
    `perform 1 from ${meeting} for update;`,
    `count(*) filter (where s.wait_event_type = 'Lock') >= 2 and count(*) filter (where s.state = 'active' and s.query like '%send-twice hold%') = 0`,
  );
  const gated = await holdWhile(`perform 1 from ${gate} for no key update;`, `count(*) filter (where s.wait_event_type = 'Lock' and s.query = 'COMMIT') >= 1`);
  const answers = await Promise.all([first(), second()]);
  await Promise.all([met.ended, gated.ended]);
  return { errors: answers.map((answer) => answer.error), deadlocks: deadlocks() - before };
}
const bothThrough = { errors: [null, null], deadlocks: 0 };
const wrensLoad = () => `public.carrier_loads where actor_id = '${world.wrenId}'`;
const campaignTick = () => `public.campaign_ticks where campaign_id = '${world.campaignId}' and user_id is null`;

it('a split and a give that meet at one load both go through', async () => {
  await setHerons(100, 700);
  const line = await carry(world.wrenId, 'Tallow candles', 20);
  expect(await words()).toEqual(['Nimble', 'Laden']);
  const give: Send = () =>
    as(world.playerB, 'purse.give').rpc('purse_give', { campaign: world.campaignId, from_actor: world.ashId, to_actor: world.wrenId, to_location: null, coins: { heron: 600 } });
  expect(await meetInOrder(wrensLoad(), split(line), `public.purses where actor_id = '${world.ashId}'`, give)).toEqual(bothThrough);
  expect(await stacksOf('Tallow candles')).toEqual([5, 15]);
  expect(await words()).toEqual(['Laden', 'Nimble']);
}, 90_000);

it('two things handed over at once, one each way, leave each character with the right load', async () => {
  await setHerons(100, 100);
  // A load worked out as if only one of the two had moved is "Bowed".
  const [anvil, keg] = [await carry(world.wrenId, 'Fen anvil', 1, 1000), await carry(world.ashId, 'Reed keg', 1, 300)];
  expect(await words()).toEqual(['Laden', 'Nimble']);
  const hand =
    (line: string, to: string): Send =>
    () =>
      as(world.gm, 'inventory.move').from('inventory_lines').update({ actor_id: to }).eq('id', line).select('id').single();
  expect(await meetInOrder(wrensLoad(), hand(anvil, world.ashId), `public.inventory_lines where id = '${keg}'`, hand(keg, world.wrenId))).toEqual(bothThrough);
  expect(await words()).toEqual(['Nimble', 'Laden']);
}, 90_000);

it('a carrying treasure switch and a split at the same moment both go through', async () => {
  const line = await carry(world.wrenId, 'Fen matches', 20);
  const flip: Send = () => as(world.gm, 'inventory.carryingTreasure').from('actors').update({ carrying_treasure: true }).eq('id', world.wrenId).select('id').single();
  expect(await meetInOrder(campaignTick(), split(line), `public.actors where id = '${world.wrenId}'`, flip)).toEqual(bothThrough);
  expect(await stacksOf('Fen matches')).toEqual([5, 15]);
}, 90_000);

// The change of the rules comes first and the delete waits for it: the order that crossed.
it("a change of the load rules and a character's delete at the same moment both go through", async () => {
  const sedge = must(
    await world.admin
      .from('actors')
      .insert({ campaign_id: world.campaignId, kind: 'pc', name: 'Sedge', owner_type: 'user', owner_user_id: world.playerA.id })
      .select('id')
      .single(),
  ).id as string;
  await carry(sedge, 'Reed bundle', 1, 10);
  const bySlots: Send = () => as(world.gm, 'campaign.update').from('campaigns').update({ settings: { encumbrance: { mode: 'slot' } } }).eq('id', world.campaignId).select('id').single();
  const remove: Send = () => as(world.gm, 'character.delete').from('actors').delete().eq('id', sedge).select('id').single();
  expect(await meetInOrder(campaignTick(), bySlots, `public.actors where id = '${sedge}'`, remove)).toEqual(bothThrough);
  expect(await words()).toEqual(['Free-handed', 'Free-handed']);
  expect(must(await world.admin.from('actors').select('id').eq('id', sedge))).toEqual([]);
}, 90_000);
