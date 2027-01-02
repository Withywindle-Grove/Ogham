// Ticket #2438: the weather at a place that its pack marks outdoors or indoors, asked of the app and of the database
// (supabase/migrations/20270102000950_scene_2438_outdoors.sql). TEST project or a local stack only; invented content.
//   Purpose: for each case of the one list (src/testing/outdoorsCases.ts) the app says, from what Player A's device reads,
//   whether the day's weather is due there, and the database takes Player A's roll there and nowhere else. The function
//   that reads the marks can't be called from outside.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { runCommand, type CurrentUser } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import type { Db } from '../../src/core/supabase.ts';
import { firstWay, loadGroupSkies, markOutdoors } from '../../src/modules/expedition/exploration.ts';
import { enterWeather } from '../../src/modules/expedition/weatherPlay.ts';
import { attachPack } from '../../src/modules/library/campaignPacks.ts';
import { importPack } from '../../src/modules/library/library.ts';
import { readPackJson } from '../../src/modules/library/packFile.ts';
import { joinedWeatherDue, joiningRules } from '../../src/testing/joinedWeatherCases.ts';
import { OUTDOORS_CASES, outdoorsPlaces } from '../../src/testing/outdoorsCases.ts';
import { buildWorld, must, tearDownWorld, type World } from './world.ts';

let world: World;
const registry = createAppRegistry();
const made: string[] = [];
const placeId = (c: number) => (i: number) => `o${c}-p${i}`;
const modes = [
  { id: 'delve', name: 'Delving', step: { value: 1, unit: 'turn' }, procedure: [], checks: [] },
  { id: 'trudge', name: 'Trudging', step: { value: 1, unit: 'day' }, procedure: [], checks: [] },
];
/** One rules set with ways of exploring and weather, so that every campaign here has weather rules. */
const rules = { ...joiningRules, id: 'heath-rules', extends: undefined, exploration: { modes } };

const as = async (person: { db: unknown }) => {
  const db = person.db as Db;
  return { db, user: (await loadCurrentUser(db)) as CurrentUser };
};

beforeAll(async () => {
  world = await buildWorld();
}, 300_000);

afterAll(async () => {
  for (const id of made) await world.admin.from('packs').delete().eq('id', id);
  await tearDownWorld(world);
}, 60_000);

describe('the app and the database agree on the weather outdoors and indoors', () => {
  it('for each case: the app has the weather due exactly where the database takes the roll', async () => {
    const read = readPackJson(
      JSON.stringify({
        format: 'tabletop-pack',
        formatVersion: 4,
        meta: { id: 'heath-walls', name: 'Heath walls', version: '1.0.0', kind: 'setting' },
        rulesSets: [rules],
        tables: [{ id: 'thaw-sky', name: 'Thaw sky', die: 'd6', rows: [{ min: 1, max: 6, result: 'Drizzle' }] }],
        locations: OUTDOORS_CASES.flatMap(({ chain }, c) => outdoorsPlaces(chain, placeId(c))),
      }),
    );
    if (!read.ok) throw new Error(read.message);
    const gm = await as(world.gm);
    const imported = await runCommand(registry, gm.db, gm.user, importPack, { pack: read.pack });
    if (!imported.ok) throw new Error(imported.message);
    made.push(imported.value);

    const campaignId = must(await world.admin.from('campaigns').insert({ name: 'The Heath Road', created_by: world.gm.id, settings: { weatherRolledBy: 'players' } }).select('id').single()).id as string;
    must(await world.admin.from('members').insert([{ campaign_id: campaignId, user_id: world.gm.id, base_role: 'gm' }, { campaign_id: campaignId, user_id: world.playerA.id, base_role: 'player' }]).select());
    const master = await as(world.gm);
    expect((await runCommand(registry, master.db, master.user, attachPack, { campaignId, packId: imported.value })).ok).toBe(true);
    must(await world.admin.from('actors').insert({ campaign_id: campaignId, kind: 'pc', name: 'Wren', owner_type: 'user', owner_user_id: world.playerA.id, approval: 'approved', hp_current: 6, hp_max: 6 }).select('id'));
    const player = await as(world.playerA);

    for (const [c, { what, chain, sky }] of OUTDOORS_CASES.entries()) {
      // Each case in an expedition of its own: a day's weather is rolled once. Begun in a dungeon, so only the place says.
      const expeditionId = must(await world.admin.from('expeditions').insert({ campaign_id: campaignId, mode: 'delve' }).select('id').single()).id as string;
      const place = must(await world.admin.from('places').insert({ campaign_id: campaignId, name: `Case ${c}`, pack_id: imported.value, pack_entry_id: placeId(c)(0) }).select('id').single()).id as string;
      must(await world.admin.from('group_places').insert({ campaign_id: campaignId, expedition_id: expeditionId, group_number: 1, place_id: place }).select('id'));
      // The GM's own marks (#2432), on the ones it sits in and then on the place itself: the answer a place has already is
      // no mark, so the nearer one comes last.
      for (const [i, { gm: outdoors }] of [...chain.entries()].reverse()) {
        if (outdoors === undefined) continue;
        const on = i === 0 ? place : (must(await world.admin.from('places').insert({ campaign_id: campaignId, name: `Case ${c} ${i}`, pack_id: imported.value, pack_entry_id: placeId(c)(i) }).select('id').single()).id as string);
        const marked = await runCommand(registry, master.db, master.user, markOutdoors, { place: { id: on, campaignId }, outdoors });
        expect(marked.ok, what).toBe(true);
      }

      const way = firstWay(await loadGroupSkies(player.db, campaignId));
      expect(way, what).toBe(sky);
      const due = joinedWeatherDue({ name: what, packs: [], mode: 'delve', way: way!, due: null }, [rules], {});
      expect(due !== null, `${what}: the app`).toBe(sky !== 'dungeon');
      // The clock stands at the expedition's start, so the database's step is the first.
      const entry = { campaignId, expeditionId, period: 0, startsAt: 0, tableId: 'thaw-sky', roll: '2', rolledBy: 'players' as const };
      const done = await runCommand(registry, player.db, player.user, enterWeather, entry);
      // A day has one weather, whichever expedition made it (#2421): the next case starts with none.
      await world.admin.from('weather_rolls').delete().eq('campaign_id', campaignId);
      expect(done.ok ? 'taken' : done.message, `${what}: the database`).toBe(due ? 'taken' : "The weather isn't rolled on this expedition.");
      must(await world.admin.from('expeditions').update({ ended_at: 0 }).eq('id', expeditionId).select('id'));
    }
  }, 120_000);

  it('nobody can ask for a place’s mark', async () => {
    for (const person of [world.playerA, world.gm]) {
      const asked = await person.db.rpc('outdoors_of_place', { campaign: world.campaignId, place: world.campaignId });
      expect(asked.error).not.toBeNull();
    }
  });
});
