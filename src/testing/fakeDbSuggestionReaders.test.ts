// The fake database keeps two of the rules of #2018 as the real one does
// (supabase/migrations/…_fix_2018_suggestion_readers_and_times.sql): who reads the log's line of a suggestion, and the
// players' walk up from a place through a link with blanks around it. Invented people and places.
import { describe, expect, it } from 'vitest';
import type { Db } from '../core/supabase.ts';
import { loadPlayersRules } from '../modules/expedition/placeRules.ts';
import { createFakeDb } from './fakeDb.ts';

/** A caller (Wren, group 1) at a sluice inside a mill with an open rule, and a player of another group (Ash, group 2). */
function atTheSluice() {
  const world = createFakeDb();
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const caller = world.addPerson('wren@lantern.example', 'Sam');
  const other = world.addPerson('ash@lantern.example', 'Noor');
  const campaign = world.addCampaign('The Eel Weirs', gm);
  const t = world.tables;
  for (const [person, id, group] of [[caller, 'wren', 1], [other, 'ash', 2]] as const) {
    world.addMember(campaign, person, 'player');
    t.actors.push({ id, campaign_id: campaign, kind: 'pc', name: id, owner_type: 'user', owner_user_id: person, approval: 'approved', status: 'active', hp_current: 5, hp_max: 5 });
    t.party_group_members.push({ id, actor_id: id, campaign_id: campaign, group_number: group });
  }
  t.campaigns.find((c) => c.id === campaign)!.settings = { caller: 'wren' };
  t.packs.push({ id: 'pack-weirs', owner_user_id: gm, name: 'Weirs', kind: 'adventure', format_version: 4 });
  t.campaign_packs.push({ id: 'link', campaign_id: campaign, pack_id: 'pack-weirs', pack_name: 'Weirs', option_choices: {}, overrides: {}, priority: 1 });
  const entry = (id: string, data: Record<string, unknown>) => t.library_entries.push({ id: `entry-${id}`, pack_id: 'pack-weirs', kind: 'location', pack_entry_id: id, name: id, data: { id, ...data } });
  entry('drowned-mill', { type: 'area', rules: [{ id: 'slick-ledge', name: 'The slick ledge', text: 'Save or slip.' }] });
  entry('sluice', { type: 'location', parentId: ' drowned-mill ' });
  t.expeditions.push({ id: 'trip', campaign_id: campaign, mode: 'dungeon', ended_at: null, undone: false });
  t.places.push({ id: 'place', campaign_id: campaign, name: 'The Old Sluice', players_name: '', pack_id: 'pack-weirs', pack_entry_id: 'sluice', undone: false });
  t.group_places.push({ id: 'visit', campaign_id: campaign, expedition_id: 'trip', group_number: 1, place_id: 'place', moved_on: false, undone: false, created_at: '2026-12-23T10:00:00Z' });
  t.place_pieces.push({ id: 'piece', campaign_id: campaign, place_id: 'place', kind: 'description', body: 'Black water.', position: 0, undone: false });
  t.piece_shows.push({ id: 'show', campaign_id: campaign, group_place_id: 'visit', piece_id: 'piece', shown: true, undone: false });
  return { world, caller, other, campaign, db: world.db as unknown as Db };
}

describe("the fake's rules of #2018", () => {
  // Purpose: a suggestion taken back once its writer's character is out of play is told to its writer, and not to the caller of a group it was not in.
  it.fails('keeps the line of a suggestion with no character in play from the caller of another group', async () => {
    const { world, caller, other, db } = atTheSluice();
    world.signInAs(other);
    const { data, error } = await db.rpc('send_scene_suggestion', { actor: 'ash', what: { kind: 'wait', wait: 'dusk' } });
    expect(error).toBeNull();
    const id = (data as unknown as { id: string }).id;
    world.tables.actors.find((a) => a.id === 'ash')!.status = 'archived';
    expect((await db.rpc('put_away_scene_suggestion', { suggestion: id })).error).toBeNull();
    const lines = async () => ((await db.from('events').select('id').eq('target_table', 'scene_suggestions').eq('target_id', id)).data ?? []).length;
    const writer = await lines();
    world.signInAs(caller);
    expect([writer, await lines()]).toEqual([2, 0]);
  });

  // Purpose: players read the open rules of the place above through a link with blanks around it.
  it.fails('sends players the rule of the place above through a link with blanks around it', async () => {
    const { world, caller, campaign, db } = atTheSluice();
    world.signInAs(caller);
    expect((await loadPlayersRules(db, campaign))?.map((r) => r.name)).toEqual(['The slick ledge']);
  });
});
