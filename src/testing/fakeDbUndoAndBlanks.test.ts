// The fake database keeps the three rules of #2053 as the real one does (supabase/migrations/…_fix_2053_one_undo_and_blanks.sql):
// who reads the log's line of a suggestion that stays ended, and ids with blanks around them. Invented people and places.
import { describe, expect, it } from 'vitest';
import type { Db } from '../core/supabase.ts';
import { loadPlayersKnowledge } from '../modules/expedition/placeKnowledge.ts';
import { loadPlayersRules } from '../modules/expedition/placeRules.ts';
import { createFakeDb } from './fakeDb.ts';

/** Wren and Ash, in one group, at a sluice in the same Area as a culvert; a rule and a link with blanks around their ids. */
function atTheSluice() {
  const world = createFakeDb();
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const wren = world.addPerson('wren@lantern.example', 'Sam');
  const ash = world.addPerson('ash@lantern.example', 'Noor');
  const campaign = world.addCampaign('The Eel Weirs', gm);
  const t = world.tables;
  for (const [person, id] of [[wren, 'wren'], [ash, 'ash']] as const) {
    world.addMember(campaign, person, 'player');
    t.actors.push({ id, campaign_id: campaign, kind: 'pc', name: id, owner_type: 'user', owner_user_id: person, approval: 'approved', status: 'active', hp_current: 5, hp_max: 5 });
    t.party_group_members.push({ id, actor_id: id, campaign_id: campaign, group_number: 1 });
  }
  t.packs.push({ id: 'pack-weirs', owner_user_id: gm, name: 'Weirs', kind: 'adventure', format_version: 4 });
  t.campaign_packs.push({ id: 'link', campaign_id: campaign, pack_id: 'pack-weirs', pack_name: 'Weirs', option_choices: {}, overrides: {}, priority: 1 });
  const entry = (id: string, data: Record<string, unknown>) => t.library_entries.push({ id: `entry-${id}`, pack_id: 'pack-weirs', kind: 'location', pack_entry_id: id, name: id, data: { id, type: 'location', ...data } });
  entry('drowned-mill', { type: 'area' });
  entry('sluice', { parentId: 'drowned-mill', rules: [{ id: ' slick-ledge ', name: 'The slick ledge', text: 'Save or slip.' }, { id: '  ', name: 'The nameless rule', text: 'Nobody can close it.' }] });
  entry('culvert', { parentId: ' drowned-mill ', gm: { sections: [{ heading: 'What sleeps here', text: 'An eel as long as a boat.' }] } });
  t.expeditions.push({ id: 'trip', campaign_id: campaign, mode: 'dungeon', ended_at: null, undone: false });
  t.places.push({ id: 'place', campaign_id: campaign, name: 'The Old Sluice', players_name: '', pack_id: 'pack-weirs', pack_entry_id: 'sluice', pack_parent_id: 'drowned-mill', undone: false });
  t.group_places.push({ id: 'visit', campaign_id: campaign, expedition_id: 'trip', group_number: 1, place_id: 'place', moved_on: false, undone: false, created_at: '2026-12-23T10:00:00Z' });
  t.place_pieces.push({ id: 'piece', campaign_id: campaign, place_id: 'place', kind: 'description', body: 'Black water.', position: 0, undone: false });
  t.piece_shows.push({ id: 'show', campaign_id: campaign, group_place_id: 'visit', piece_id: 'piece', shown: true, undone: false });
  return { world, gm, wren, ash, campaign, db: world.db as unknown as Db };
}

describe("the fake's rules of #2053", () => {
  // Purpose: one taken back, then replaced, stays ended when the taking back is undone, so a caller chosen since is told nothing of it.
  it.fails('tells a new caller nothing of an Undo that leaves a suggestion ended', async () => {
    const { world, wren, ash, campaign, db } = atTheSluice();
    world.signInAs(ash);
    const send = async (wait: string) => ((await db.rpc('send_scene_suggestion', { actor: 'ash', what: { kind: 'wait', wait } })).data as unknown as { id: string }).id;
    const linesOf = async (id: string) => ((await db.from('events').select('id, seq').eq('target_table', 'scene_suggestions').eq('target_id', id)).data ?? []) as { id: string; seq: number }[];
    const first = await send('dusk');
    expect((await db.rpc('put_away_scene_suggestion', { suggestion: first })).error).toBeNull();
    await send('dawn');
    const [taking] = (await linesOf(first)).sort((a, b) => b.seq - a.seq);
    world.tables.campaigns.find((c) => c.id === campaign)!.settings = { caller: 'wren' };
    expect((await db.rpc('undo_request', { event_id: String(taking!.id) })).error).toBeNull();
    const writer = (await linesOf(first)).length;
    world.signInAs(wren);
    expect([writer, (await linesOf(first)).length]).toEqual([3, 0]);
  });

  // Purpose: a section shared of a place in the same Area reaches the party through the link the GM's device follows.
  it.fails('sends the shared section of a neighbour whose link has blanks around it', async () => {
    const { world, gm, wren, campaign, db } = atTheSluice();
    world.signInAs(gm);
    expect((await db.rpc('set_knowledge_share', { campaign, group_no: 1, pack: 'pack-weirs', entry_id: 'culvert', section_at: 0, share: true })).error).toBeNull();
    world.signInAs(wren);
    expect((await loadPlayersKnowledge(db, campaign))?.map((k) => k.section.heading)).toEqual(['What sleeps here']);
  });

  /** The GM closes a rule of the sluice; and how many rules of a name the player reads. */
  const rulesAtTheSluice = () => {
    const { world, gm, wren, campaign, db } = atTheSluice();
    const close = async (rule: string) => {
      world.signInAs(gm);
      return (await db.rpc('set_place_rule_switch', { campaign, pack: 'pack-weirs', entry_id: 'sluice', rule_id: rule, which: 'eye', value: false })).error?.message ?? 'closed';
    };
    const named = async (name: string) => {
      world.signInAs(wren);
      return ((await loadPlayersRules(db, campaign)) ?? []).filter((r) => r.name === name).length;
    };
    return { close, named };
  };

  // Purpose: the GM's eye closes a rule whose id has blanks around it, and players do not read it from then on.
  it.fails('lets the GM close a rule whose id has blanks around it', async () => {
    const { close, named } = rulesAtTheSluice();
    expect([await named('The slick ledge'), await close('slick-ledge'), await named('The slick ledge')]).toEqual([1, 'closed', 0]);
  });

  // Purpose: a rule whose id is blanks alone, which the GM's device does not list, is sent to nobody; and blanks name no rule to switch.
  it.fails('sends no rule whose id is blanks alone, and lets nobody switch one', async () => {
    const { close, named } = rulesAtTheSluice();
    expect([await named('The nameless rule'), await close('  ')]).toEqual([0, "That isn't a switch on a rule."]);
  });
});
