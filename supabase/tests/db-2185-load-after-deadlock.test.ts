// Issue #2185: a load worked out as a change commits can be the one that the database stops for another save ("deadlock
// detected", 40P01). The change must then fail whole, so that the app's own connection (createDb, #1512) sends it again;
// before, the fault was caught, and the change was saved with the old load word
// (supabase/migrations/20270102001410_db_2185_load_after_deadlock.sql).
// TEST project or CI's local database; invented names, coins and load rules.
//   Purpose (each with the change stopped once, saved once, and the other save through):
//   1. A change of a carried stack leaves the right load word, with one line in the log.
//   2. So does a change of a purse, and its coin moves once.
//   3. So does a change of the score that moves the limit.
//   4. So does a change of the campaign's load rules.
//   5. So does a pack taken off the campaign.
//   (Any other fault still leaves the change standing, with the word as it was: pack-1872-coin-in-slots.test.ts, 3.)
import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest';
import { taggedDb, type LogLevel } from '../../src/core/eventTags.ts';
import { createDb, type Db } from '../../src/core/supabase.ts';
import { COIN_SLOT_RULES } from '../../src/testing/coinSlotCases.ts';
import { deadlocks, stopTheNextChange } from './sendTwice.ts';
import { buildWorld, must, tearDownWorld, type World } from './world.ts';

let world: World;
/** The GM's connection as the app makes it; the test world's own clients send nothing again. */
let app: Db;
/** A character with a bundle of 1 slot and 200 coins (2 slots): over the first level of 2. */
let coot: string;
const packs: string[] = [];

async function attachPack(name: string, encumbrance: unknown, priority: number): Promise<string> {
  const id = must(await world.admin.from('packs').insert({ owner_user_id: world.gm.id, name }).select('id').single()).id as string;
  packs.push(id);
  must(await world.admin.from('library_entries').insert({ pack_id: id, kind: 'rulesSet', pack_entry_id: 'heron-load', name, data: { id: 'heron-load', name, encumbrance } as never }).select('id'));
  must(await world.admin.from('campaign_packs').insert({ campaign_id: world.campaignId, pack_id: id, option_choices: {}, priority }).select());
  return id;
}

beforeAll(async () => {
  world = await buildWorld();
  app = createDb({ supabaseUrl: world.project.url, supabasePublishableKey: world.project.publishableKey });
  const { data } = await world.gm.db.auth.getSession();
  const signedIn = await app.auth.setSession({ access_token: data.session!.access_token, refresh_token: data.session!.refresh_token });
  if (signedIn.error) throw signedIn.error;
  await attachPack('Heron load', { ...COIN_SLOT_RULES.score, coin: { tiers: [{ label: 'Nimble', max: 5000 }] } }, 1);
}, 300_000);
afterAll(async () => {
  await app?.auth.stopAutoRefresh();
  for (const id of packs) await world.admin.from('packs').delete().eq('id', id);
  await tearDownWorld(world);
}, 60_000);
beforeEach(async () => {
  must(await world.admin.from('campaigns').update({ settings: { encumbrance: { mode: 'slot' } } }).eq('id', world.campaignId).select('id'));
  coot = must(
    await world.admin
      .from('actors')
      .insert({ campaign_id: world.campaignId, kind: 'pc', name: 'Coot', owner_type: 'user', owner_user_id: world.playerA.id, approval: 'approved', fields: { grit: 4 } })
      .select('id')
      .single(),
  ).id as string;
  must(await world.admin.from('inventory_lines').insert({ campaign_id: world.campaignId, actor_id: coot, name: 'Reed bundle', category: 'gear', weight_coin: 50, slots: 1, qty: 1, how_got: 'found' }).select('id'));
  must(await world.admin.from('purses').update({ coins: { heron: 200 } }).eq('actor_id', coot).select('id').single());
  expect(await word()).toBe('Full-handed');
});

const word = async () => (must(await world.admin.from('carrier_loads').select('tier').eq('actor_id', coot).single()) as { tier: string }).tier;
/** The words of the character's "is now" lines in the log, oldest first. */
const loadLines = async () =>
  (must(await world.admin.from('events').select('after').eq('type', 'load.tier').eq('target_id', coot).order('seq', { ascending: true })) as { after: { tier: string } }[]).map((l) => l.after.tier);
/**
 * Sends the change, which the database stops at its commit, where the load is worked out, for another save that asks for
 * `changed`, a row that the change holds. Gives back what came of both, with the load lines written since.
 */
async function stoppedOnce(tag: { type: string; level: LogLevel }, changed: string, change: (db: Db) => PromiseLike<{ error: unknown }>) {
  const before = deadlocks();
  const linesBefore = (await loadLines()).length;
  const other = await stopTheNextChange(world.campaignId, changed);
  const { error } = await change(taggedDb(app, { ...tag, requestId: crypto.randomUUID() }));
  const otherSave = await other.ended.then(
    () => 'through',
    () => 'stopped',
  );
  const result = { error, otherSave, word: await word(), lines: (await loadLines()).slice(linesBefore) };
  await expect.poll(deadlocks, { timeout: 10_000 }).toBeGreaterThan(before);
  return result;
}
const savedWith = (tier: string) => ({ error: null, otherSave: 'through', word: tier, lines: [tier] });

it('a change of a carried stack that the database stops once is saved with the right load', async () => {
  const change = (db: Db) => db.from('inventory_lines').update({ qty: 3 }).eq('actor_id', coot).select('id').single();
  expect(await stoppedOnce({ type: 'inventory.setQty', level: 'verbose' }, `public.inventory_lines where actor_id = '${coot}'`, change)).toEqual(savedWith('Rooted'));
}, 90_000);

it('a change of a purse that the database stops once is saved with the right load, and the coin moves once', async () => {
  const change = (db: Db) => db.rpc('purse_add', { campaign: world.campaignId, actor: coot, location: null as unknown as string, coins: { heron: 200 } });
  expect(await stoppedOnce({ type: 'purse.add', level: 'simple' }, `public.purses where actor_id = '${coot}'`, change)).toEqual(savedWith('Rooted'));
  expect(must(await world.admin.from('purses').select('coins').eq('actor_id', coot).single())).toEqual({ coins: { heron: 400 } });
}, 90_000);

it('a change of the score that the database stops once is saved with the right load', async () => {
  const change = (db: Db) => db.from('actors').update({ fields: { grit: 13 } }).eq('id', coot).select('id').single();
  expect(await stoppedOnce({ type: 'character.edit', level: 'simple' }, `public.actors where id = '${coot}'`, change)).toEqual(savedWith('Free-handed'));
}, 90_000);

it('a change of the load rules that the database stops once is saved with the right loads', async () => {
  const change = (db: Db) => db.from('campaigns').update({ settings: { encumbrance: { mode: 'coin' } } }).eq('id', world.campaignId).select('id').single();
  expect(await stoppedOnce({ type: 'campaign.update', level: 'simple' }, `public.campaigns where id = '${world.campaignId}'`, change)).toEqual(savedWith('Nimble'));
}, 90_000);

it('a pack taken off that the database stops once leaves the right loads', async () => {
  // Above the first pack: its limits are wider, so the load is light while it is on.
  const wide = await attachPack('Wide heron load', { slot: { tiers: [{ label: 'Airy', maxSlots: 50 }] } }, 9);
  expect(await word()).toBe('Airy');
  const change = (db: Db) => db.from('campaign_packs').delete().eq('campaign_id', world.campaignId).eq('pack_id', wide).select('pack_id').single();
  expect(await stoppedOnce({ type: 'rules.detach', level: 'simple' }, `public.campaign_packs where campaign_id = '${world.campaignId}' and pack_id = '${wide}'`, change)).toEqual(savedWith('Full-handed'));
}, 90_000);
