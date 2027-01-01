// What the pack keeps for the GM alone about a way counts in the GM's Move on (#2086's second review): that the way is
// hidden, a part, and a number. A way the GM has shown while its part was on is taken back by the log's Undo alone, now
// that Hidden here is gone (#2364): the part may be off by then. Invented pack and places; the stand-in database.
import { beforeEach, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../app/commandRegistry.ts';
import { runCommand, type CurrentUser } from '../../core/commands.ts';
import type { Db } from '../../core/supabase.ts';
import { undoChange } from '../../core/undo.ts';
import { createFakeDb, type FakeWorld } from '../../testing/fakeDb.ts';
import { revealWay } from './dungeonTurn.ts';
import { loadMoveOn } from './moveOnWays.ts';

let world: FakeWorld;
let campaign: string;
let gm: CurrentUser;
let expedition: string;
const db = () => world.db as unknown as Db;

/** An entry of the pack; `kept` is its part that only the GM reads. */
const entry = (kind: string, id: string, name: string, data: Record<string, unknown>, kept?: Record<string, unknown>) => {
  world.tables.library_entries.push({ id: `entry-${kind}-${id}`, pack_id: 'pack-fen', kind, pack_entry_id: id, name, data: { id, name, ...data }, removed: false });
  if (kept) world.tables.library_entry_secrets.push({ id: `entry-${kind}-${id}`, pack_id: 'pack-fen', data: { ...kept, gmOnly: Object.keys(kept) } });
};
/** A way from the road, a turn long. */
const way = (to: string, data: Record<string, unknown>, kept?: Record<string, unknown>) => entry('route', `road-${to}`, `road-${to}`, { from: 'road', to, travel: { value: 1, unit: 'turn' }, ...data }, kept);
const partOn = (on: boolean) => {
  world.tables.campaign_packs[0]!.option_choices = on ? { '$part:chapel': 'on' } : {};
};
/** The ways Move on lists on the road: where each leads, and whether it is hidden from players. */
const ways = async () => {
  const read = (await loadMoveOn(db(), campaign, expedition))!;
  return read.ways.map((w) => ({ to: w.farEnd, number: read.farEnds.get(w.farEnd)!.number, hidden: w.route.hidden }));
};

beforeEach(async () => {
  world = createFakeDb();
  const priya = world.addPerson('priya@lantern.example', 'Priya');
  campaign = world.addCampaign('The Ash Barrows', priya);
  gm = { id: priya, roles: { [campaign]: 'gm' } } as CurrentUser;
  world.tables.packs.push({ id: 'pack-fen', owner_user_id: priya, campaign_id: null, name: 'Fen Marches', version: '1', kind: 'supplement', format_version: 4, source: '', notes: '', updated_at: '2026-12-23T00:00:00Z', extra_meta: { $parts: [{ id: 'chapel', name: 'The Sunken Chapel', kind: 'adventure' }] } });
  world.tables.campaign_packs.push({ id: 'link-fen', campaign_id: campaign, pack_id: 'pack-fen', pack_name: 'Fen Marches', option_choices: {}, overrides: {}, priority: 1 });
  entry('location', 'road', 'Fen Road', {});
  world.signInAs(priya);
  const started = await world.db.rpc('start_expedition', { campaign, mode_id: 'creep' });
  if (started.error) throw new Error(started.error.message);
  expedition = String(world.tables.expeditions.find((x) => x.campaign_id === campaign)!.id);
  world.tables.places.push({
    id: 'place-road', campaign_id: campaign, name: 'Fen Road', description: '', version: 1, undone: false, created_by: priya, pack_id: 'pack-fen', pack_entry_id: 'road', pack_type: null, pack_parent_id: null, pack_key: null,
    players_name: '', region_id: null, terrain_id: null, safety: null, town: {}, created_at: '2026-12-23T00:00:00Z', updated_at: '2026-12-23T00:00:00Z',
  });
  world.tables.group_places.push({ id: 'visit-road', campaign_id: campaign, expedition_id: expedition, group_number: 1, place_id: 'place-road', shown: true, created_at: '2026-12-23T00:01:00Z', undone: false, moved_on: false });
});

describe('what the pack keeps for the GM about a way', () => {
  // Purpose: that a way is hidden, and a number, may be the GM's alone in the pack: Move on has the way as hidden, with the number.
  it('is read: a way kept hidden is hidden, and its far end has its number', async () => {
    entry('location', 'cellar', 'Cellar', {}, { key: '7' });
    way('cellar', {}, { hidden: true });
    expect(await ways()).toEqual([{ to: 'cellar', number: '7', hidden: true }]);
  });

  // Purpose: a part that the pack keeps for the GM switches its places too: of two hidden ways, the one to the chapel's crypt is left out.
  it('switches its part: a way to a place of a part that is off is left out', async () => {
    entry('location', 'crypt', 'Crypt', {}, { part: 'chapel' });
    entry('location', 'cellar', 'Cellar', {});
    way('crypt', { hidden: true });
    way('cellar', { hidden: true });
    expect((await ways()).map((w) => w.to)).toEqual(['cellar']);
  });
});

describe('a way the GM has shown, its part switched off since', () => {
  // Purpose (#2364): no screen lists the way then, so the log's Undo must still hide it: with the part on again it is hidden.
  it('is hidden again by the log’s Undo', async () => {
    entry('location', 'crypt', 'Crypt', { part: 'chapel' });
    way('crypt', { hidden: true, part: 'chapel' });
    partOn(true);
    expect((await runCommand(createAppRegistry(), db(), gm, revealWay, { campaignId: campaign, packId: 'pack-fen', route: 'road-crypt', label: 'Crypt', shown: true })).ok).toBe(true);
    expect(await ways()).toMatchObject([{ to: 'crypt', hidden: false }]);
    partOn(false);
    expect(await ways()).toEqual([]);
    const line = [...world.tables.events].reverse().find((e) => e.type === 'way.reveal')!;
    expect(await runCommand(createAppRegistry(), db(), gm, undoChange, { campaignId: campaign, eventId: String(line.id), authorUserId: gm.id })).toMatchObject({ ok: true });
    partOn(true);
    expect(await ways()).toMatchObject([{ to: 'crypt', hidden: true }]);
  });
});
