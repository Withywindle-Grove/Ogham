// The town, the rest: piece K1's signal (ticket #278; docs/specs/town-rest.md, "Piece K", Seam 2; trk-1; migration
// 20261130120000_town_rest_k1_scene_town_here.sql). Tests on what the database sends, never on a screen. TEST project or
// CI's local database; invented names.
//
// The world: the party (group 1: Wren, Player A's) in the town of Reedmouth, marked Safe, its description shown or not,
// with one hidden place in its list. public.scene_town_here says only that the group is in a town shown to that player.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Db } from '../../src/core/supabase.ts';
import { loadSceneTowns } from '../../src/modules/expedition/townPlaces.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

let world: World;
const asDb = (person: Person) => person.db as unknown as Db;
type Row = Record<string, unknown>;
const here = async (person: Person, args: Row = { campaign: world.campaignId }) => {
  const { data, error } = await person.db.rpc('scene_town_here', args as { campaign: string });
  if (error) throw error;
  return (data ?? []) as Row[];
};
const town = async (person: Person) => {
  const { data, error } = await person.db.rpc('scene_town', { campaign: world.campaignId });
  if (error) throw error;
  return (data ?? []) as Row[];
};

/** One fresh scenario: an expedition under way, group 1 at a place; a town (Safe) unless `settlement` is false. */
async function scene(options: { shown?: boolean; settlement?: boolean } = {}) {
  const tag = crypto.randomUUID().slice(0, 8);
  const campaign = world.campaignId;
  must(await world.admin.from('expeditions').update({ ended_at: 0, summary: { seconds: 0 } }).eq('campaign_id', campaign).is('ended_at', null).eq('undone', false).select());
  const expedition = must(await world.admin.from('expeditions').insert({ campaign_id: campaign, mode: 'dungeon' }).select('id').single()).id as string;
  const place = must(
    await world.admin
      .from('places')
      .insert({
        campaign_id: campaign,
        name: `Reedmouth ${tag}`,
        ...(options.settlement === false ? {} : { safety: 'safe' }),
        town: { [`place:hidden-cellar-${tag}`]: { name: `The Hidden Cellar ${tag}`, kind: 'other', shown: false, open: true } },
      })
      .select('id')
      .single(),
  ).id as string;
  const piece = must(await world.admin.from('place_pieces').insert({ campaign_id: campaign, place_id: place, kind: 'description', body: 'Smoke over reed roofs.' }).select('id').single()).id as string;
  const visit = must(await world.admin.from('group_places').insert({ campaign_id: campaign, expedition_id: expedition, group_number: 1, place_id: place }).select('id').single()).id as string;
  if (options.shown !== false) must(await world.admin.from('piece_shows').insert({ campaign_id: campaign, group_place_id: visit, piece_id: piece, group_number: 1 }).select());
  return { tag, visit };
}

beforeAll(async () => {
  world = await buildWorld();
  // The latecomer plays in the other campaign only.
  must(await world.admin.from('members').insert({ campaign_id: world.otherCampaignId, user_id: world.latecomer.id, base_role: 'player' }).select());
}, 300_000);

afterAll(async () => {
  await tearDownWorld(world);
}, 120_000);

describe('the players are told their group is in a town shown to them (trk-1)', () => {
  // Purpose: a player in a town with nothing shown in its list gets the signal, the group's number alone, and the town
  // list itself still sends no entry (so nothing of the hidden cellar).
  it('a player in a town with nothing shown gets the signal and no entries', async () => {
    const t = await scene();
    const rows = await here(world.playerA);
    expect(rows).toEqual([{ group_number: 1 }]);
    expect(await town(world.playerA)).toEqual([]);
    expect(JSON.stringify(rows)).not.toContain(t.tag);
    // The device's town list ignores the signal: no town with no places.
    expect((await loadSceneTowns(asDb(world.playerA), world.campaignId))?.size).toBe(0);
  });

  // Purpose: the town not shown to the group yet sends no signal, as the town list sends nothing.
  it('a town not shown yet sends nothing', async () => {
    await scene({ shown: false });
    expect(await here(world.playerA)).toEqual([]);
  });

  // Purpose: a place that is not a town sends no signal, even shown.
  it('a place that is not a town sends nothing', async () => {
    await scene({ settlement: false });
    expect(await here(world.playerA)).toEqual([]);
  });

  // Purpose: an outsider and another campaign's member get nothing, in either form.
  it('an outsider and another campaign’s member get nothing', async () => {
    await scene();
    expect(await here(world.outsider)).toEqual([]);
    expect(await here(world.latecomer)).toEqual([]);
    expect(await here(world.outsider, { campaign: world.campaignId, as_player: world.playerA.id })).toEqual([]);
  });

  // Purpose: the GM's view as the player (C15f) reads the player's signal.
  it("the GM's view as the player reads it", async () => {
    await scene();
    expect(await here(world.gm, { campaign: world.campaignId, as_player: world.playerA.id })).toEqual([{ group_number: 1 }]);
  });

  // Purpose: nothing once the group leaves the town (moves on).
  it('nothing once the group leaves', async () => {
    const t = await scene();
    must(await world.admin.from('group_places').update({ moved_on: true }).eq('id', t.visit).select());
    expect(await here(world.playerA)).toEqual([]);
  });
});
