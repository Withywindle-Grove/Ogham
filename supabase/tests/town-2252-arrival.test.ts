// The arrival in a town, on the real database alone (#2252; the migration …_town_2252_arrival.sql). What a player may read,
// the ways of arriving and Undo are in the shared scenarios (townArrival.scenario.ts, townArrivalHidden.scenario.ts). Here:
//   1. two answers, and two copies of the art, sent at one moment: one line each, and one copy that all players have;
//   2. a request sent again for another campaign tells and changes nothing of either;
//   3. the answer moves the campaign's tick, and no live message or table tells a player of it;
//   4. the start of Fast travel (#2255) is an arrival, and so is the campaign's first plain start (#2844), for its groups
//      together; a later plain start is none;
//   5. nobody but the server's own functions reads the table or asks the helpers.
// TEST project or a local stack only. Every name is invented.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { taggedDb } from '../../src/core/eventTags.ts';
import type { Db } from '../../src/core/supabase.ts';
import { runSql } from './sqlQuery.mjs';
import { sqlTarget } from './sqlTarget.ts';
import { BUCKET, buildWorld, must, PACK_BUCKET, tearDownWorld, type World } from './world.ts';

let world: World;
let packId: string;
let quay: string;

beforeAll(async () => {
  world = await buildWorld();
  packId = must(await world.admin.from('packs').insert({ owner_user_id: world.gm.id, campaign_id: world.campaignId, name: 'The lamp quay', kind: 'homebrew' }).select('id').single()).id as string;
  must(await world.admin.from('campaign_packs').insert({ campaign_id: world.campaignId, pack_id: packId, priority: 100 }).select('id'));
  const data = { id: 'quay', name: 'Lamp Quay', settlement: { size: 'Village', arrival: 'quay-art' } };
  must(await world.admin.from('library_entries').insert({ pack_id: packId, kind: 'location', pack_entry_id: 'quay', name: 'Lamp Quay', data }).select('id'));
  must(await world.admin.storage.from(PACK_BUCKET).upload(`${packId}/quay-art`, new Blob(['lamps'], { type: 'image/png' })));
  quay = must(await world.admin.from('places').insert({ campaign_id: world.campaignId, name: 'Lamp Quay', pack_id: packId, pack_entry_id: 'quay', settlement: { size: 'Village' } }).select('id').single()).id as string;
}, 120_000);
afterAll(async () => {
  await tearDownWorld(world);
}, 60_000);

const ask = (sql: string) => JSON.parse(runSql(sqlTarget(), sql)) as Record<string, unknown>[];
interface Arrival {
  id: string;
  groups: number[];
  copied: boolean;
}
const arrivalNow = async (): Promise<Arrival | null> =>
  ((await world.gm.db.rpc('scene_for_gm' as never, { campaign: world.campaignId } as never)).data as { parts: { town: { arrival: Arrival | null } } } | null)!.parts.town.arrival;
const playersArrivals = async () =>
  ((await world.playerA.db.rpc('scene_now_for_players', { campaign: world.campaignId })).data as { parts: { town: { arrival: { id: string; picture: string | null }[] } } } | null)!.parts.town.arrival;

/** The expedition before is over: a campaign has one under way. */
const over = async () => must(await world.admin.from('expeditions').update({ undone: true }).eq('campaign_id', world.campaignId).eq('undone', false).select('id'));
/** The party on an expedition, just arrived at the quay. An arrival before it leaves no copy of the art behind. */
async function arrived(): Promise<{ arrivalId: string }> {
  await over();
  must(await world.admin.from('assets').delete().eq('campaign_id', world.campaignId).eq('kind', 'mapView').select('id'));
  const trip = must(await world.admin.from('expeditions').insert({ campaign_id: world.campaignId, mode: 'dungeon' }).select('id').single()).id as string;
  must(await world.admin.from('group_places').insert({ campaign_id: world.campaignId, expedition_id: trip, group_number: 1, place_id: quay }).select('id'));
  return { arrivalId: (await arrivalNow())!.id };
}
const asGm = (type: string, requestId: string) => taggedDb(world.gm.db as unknown as Db, { type, level: 'verbose', requestId } as Parameters<typeof taggedDb>[1]);
const linesOf = async (requests: string[]) => must(await world.admin.from('events').select('type, audience, target_table').in('request_id', requests)) as { type: string; audience: string; target_table: string }[];
async function copyOfArt(): Promise<string> {
  const id = must(await world.admin.from('assets').insert({ campaign_id: world.campaignId, kind: 'mapView', visibility: 'gm' }).select('id').single()).id as string;
  must(await world.admin.storage.from(BUCKET).upload(`${world.campaignId}/${id}`, new Blob(['lamps for players'], { type: 'image/png' })));
  return id;
}

describe('the arrival in a town', () => {
  // Purpose: two of the GM's devices say Not now at one moment, or one says it twice: answered once, with one line of the log.
  it('is answered once when two requests come at one moment, and when one comes twice', async () => {
    const { arrivalId } = await arrived();
    const requests = [crypto.randomUUID(), crypto.randomUUID()];
    const send = (requestId: string) => asGm('arrival.notNow', requestId).rpc('arrival_not_now', { campaign: world.campaignId, arrival: arrivalId });
    const answers = await Promise.all([send(requests[0]!), send(requests[1]!), send(requests[0]!)]);
    expect(answers.map((a) => a.error)).toEqual([null, null, null]);
    expect(await arrivalNow()).toBeNull();
    expect(await linesOf(requests)).toEqual([{ type: 'arrival.notNow', audience: 'gm', target_table: 'town_arrivals' }]);
  });

  // Purpose: two of the GM's devices make a copy of the art at one moment: all players have the same one, and both devices
  // are told which.
  it('has one copy of the art when two come at one moment', async () => {
    const { arrivalId } = await arrived();
    const copies = [await copyOfArt(), await copyOfArt()];
    const requests = [crypto.randomUUID(), crypto.randomUUID()];
    const answers = await Promise.all(copies.map((copy, i) => asGm('arrival.addPicture', requests[i]!).rpc('add_arrival_picture', { campaign: world.campaignId, arrival: arrivalId, players_copy: copy })));
    expect(answers.map((a) => a.error)).toEqual([null, null]);
    const kept = answers[0]!.data!;
    expect(copies).toContain(kept);
    expect(answers[1]!.data).toBe(kept);
    expect(await playersArrivals()).toMatchObject([{ id: arrivalId, picture: kept }]);
    expect(await linesOf(requests)).toHaveLength(1);
  });

  // Purpose: the same request sent again for another campaign gets nothing of the first, and changes neither.
  it('tells and changes nothing for a request sent again to another campaign', async () => {
    const { arrivalId } = await arrived();
    const other = must(await world.admin.from('campaigns').insert({ name: 'The other fen', created_by: world.gm.id }).select('id').single()).id as string;
    must(await world.admin.from('members').upsert({ campaign_id: other, user_id: world.gm.id, base_role: 'gm' }, { onConflict: 'campaign_id,user_id' }).select('user_id'));
    try {
      const copy = await copyOfArt();
      const request = crypto.randomUUID();
      expect((await asGm('arrival.addPicture', request).rpc('add_arrival_picture', { campaign: world.campaignId, arrival: arrivalId, players_copy: copy })).data).toBe(copy);
      const again = await asGm('arrival.addPicture', request).rpc('add_arrival_picture', { campaign: other, arrival: arrivalId, players_copy: copy });
      const notNow = await asGm('arrival.notNow', request).rpc('arrival_not_now', { campaign: other, arrival: arrivalId });
      expect([again, notNow].map((a) => [a.data, a.error?.message])).toEqual([[null, "That arrival isn't there any more."], [null, "That arrival isn't there any more."]]);
      expect((await arrivalNow())?.id, 'the first one still waits').toBe(arrivalId);
    } finally {
      must(await world.admin.from('campaigns').delete().eq('id', other).select('id'));
    }
  });

  // Purpose: the players' devices ask again when the GM answers, and all they are told is that bare number.
  it('moves the tick of the campaign with the answer', async () => {
    const { arrivalId } = await arrived();
    const ticks = async () => must(await world.playerA.db.from('campaign_ticks').select('*').eq('campaign_id', world.campaignId)) as Record<string, unknown>[];
    const before = await ticks();
    expect((await world.gm.db.rpc('arrival_not_now', { campaign: world.campaignId, arrival: arrivalId })).error).toBeNull();
    const after = await ticks();
    expect(after).not.toEqual(before);
    expect(JSON.stringify(after)).not.toContain(arrivalId);
    expect(await playersArrivals()).toEqual([]);
    expect(must(await world.playerA.db.from('events').select('id').eq('campaign_id', world.campaignId).eq('target_table', 'town_arrivals'))).toEqual([]);
    expect(ask(`select count(*)::int as n from pg_catalog.pg_publication_tables where tablename = 'town_arrivals'`)).toEqual([{ n: 0 }]);
  });

  // Purpose: a plain start in the town and Fast travel to it both make the expedition and put the groups there in one step.
  // The campaign's first start is an arrival (#2844); a later plain start is none, for the party was there already; Fast
  // travel always is one. The groups come together: one arrival, one answer.
  it('is one for the groups of the first start and of Fast travel, and none for a later plain start', async () => {
    const started = async (type: string) => {
      const tag = JSON.stringify({ type, level: 'simple', requestId: crypto.randomUUID() });
      ask(`with tag as materialized (select set_config('request.headers', jsonb_build_object('x-grimoire-command', encode(convert_to($tag$${tag}$tag$, 'UTF8'), 'base64'))::text, true) as said),
        trip as (insert into public.expeditions (campaign_id, mode, undone) select '${world.campaignId}', 'dungeon', false from tag where tag.said is not null returning id)
        insert into public.group_places (campaign_id, expedition_id, group_number, place_id)
        select '${world.campaignId}', trip.id, g.n, '${quay}' from trip cross join (values (1), (2)) g(n) returning group_number`);
    };
    must(await world.admin.from('party_groups').upsert({ campaign_id: world.campaignId, number: 2 }, { onConflict: 'campaign_id,number' }).select('number'));
    const ended = async () => must(await world.admin.from('expeditions').update({ ended_at: 1_000_000 }).eq('campaign_id', world.campaignId).eq('undone', false).is('ended_at', null).select('id'));
    await over();
    await started('expedition.start');
    expect((await arrivalNow())?.groups, 'the first start').toEqual([1, 2]);
    await ended();
    await started('expedition.start');
    expect(await arrivalNow(), 'a later start').toBeNull();
    await ended();
    await started('expedition.fastTravel');
    expect((await arrivalNow())?.groups).toEqual([1, 2]);
  });

  // Purpose: past the access rules nobody reads the table, and no helper answers a visitor or a signed-in person. The GM's
  // part may be asked by any signed-in person, as public.scene_for_gm runs with the asker's rights: it answers the GM alone.
  it('keeps the table and the helpers to the server', async () => {
    const { arrivalId } = await arrived();
    const partFor = (userId: string) =>
      ask(`with me as materialized (select set_config('request.jwt.claims', '${JSON.stringify({ sub: userId, role: 'authenticated' })}', true) as c) select a.part ->> 'id' as id from me cross join lateral (select private.gm_scene_town_arrival('${world.campaignId}') as part where me.c is not null) a`);
    expect([partFor(world.gm.id), partFor(world.playerA.id)]).toEqual([[{ id: arrivalId }], [{ id: null }]]);
    const helpers = ['arrivals_waiting(uuid)', 'came_with_group(uuid, integer, uuid)', 'town_name_told(public.places)', 'arrival_picture(uuid, public.places)','town_part_arrival(uuid, uuid)'];
    const rights = helpers.map((f, i) => `has_function_privilege('authenticated', 'private.${f}', 'execute') as f${i}`).join(', ');
    expect(ask(`select ${rights}, has_table_privilege('authenticated', 'private.town_arrivals', 'select') as reads, has_function_privilege('anon', 'public.arrival_not_now(uuid, uuid)', 'execute') as answers, has_function_privilege('anon', 'public.add_arrival_picture(uuid, uuid, uuid)', 'execute') as adds`)).toEqual([
      { ...Object.fromEntries(helpers.map((_, i) => [`f${i}`, false])), reads: false, answers: false, adds: false },
    ]);
  });
});
