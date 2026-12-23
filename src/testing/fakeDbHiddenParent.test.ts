// The fake database walks up from a place as the real one does where the pack keeps the place's parent for the GM (#1957;
// supabase/migrations/20261225120000_fix_1957_suggestions_and_hidden_parent.sql). Invented places.
import { describe, expect, it } from 'vitest';
import { createAppRegistry } from '../app/commandRegistry.ts';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import { loadCurrentUser } from '../core/currentUser.ts';
import type { Db } from '../core/supabase.ts';
import { loadGroupWays } from '../modules/expedition/exploration.ts';
import { loadPlayersRules } from '../modules/expedition/placeRules.ts';
import { hitByRule } from '../modules/expedition/ruleHits.ts';
import { createFakeDb } from './fakeDb.ts';

/** A group at a sluice inside a mill played as a dungeon; the pack keeps for the GM that the sluice is in the mill. */
function atTheSluice() {
  const world = createFakeDb();
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const player = world.addPerson('wren@lantern.example', 'Sam');
  const campaign = world.addCampaign('The Eel Weirs', gm);
  world.addMember(campaign, player, 'player');
  const t = world.tables;
  t.packs.push({ id: 'pack-weirs', owner_user_id: gm, name: 'Weirs', kind: 'adventure', format_version: 4 });
  t.campaign_packs.push({ id: 'link', campaign_id: campaign, pack_id: 'pack-weirs', pack_name: 'Weirs', option_choices: {}, overrides: {}, priority: 1 });
  const entry = (id: string, data: Record<string, unknown>) => t.library_entries.push({ id: `entry-${id}`, pack_id: 'pack-weirs', kind: 'location', pack_entry_id: id, name: id, data: { id, ...data } });
  entry('drowned-mill', { type: 'area', mode: 'dungeon', rules: [{ id: 'slick-ledge', name: 'The slick ledge', text: 'Save or slip.' }] });
  entry('sluice', { type: 'location' });
  t.library_entry_secrets.push({ id: 'entry-sluice', pack_id: 'pack-weirs', data: { parentId: ' drowned-mill ' } });
  t.actors.push({ id: 'odo', campaign_id: campaign, kind: 'pc', name: 'Odo', owner_type: 'user', owner_user_id: player, approval: 'approved', status: 'active', hp_current: 5, hp_max: 5 });
  t.expeditions.push({ id: 'trip', campaign_id: campaign, mode: 'dungeon', ended_at: null, undone: false });
  t.places.push({ id: 'place', campaign_id: campaign, name: 'The Old Sluice', players_name: '', pack_id: 'pack-weirs', pack_entry_id: 'sluice', undone: false });
  t.group_places.push({ id: 'visit', campaign_id: campaign, expedition_id: 'trip', group_number: 1, place_id: 'place', moved_on: false, undone: false, created_at: '2026-12-23T10:00:00Z' });
  t.place_pieces.push({ id: 'piece', campaign_id: campaign, place_id: 'place', kind: 'description', body: 'Black water.', position: 0, undone: false });
  t.piece_shows.push({ id: 'show', campaign_id: campaign, group_place_id: 'visit', piece_id: 'piece', shown: true, undone: false });
  return { world, gm, player, campaign, db: world.db as unknown as Db };
}

describe("the fake's walk up from a place whose parent the pack keeps for the GM (#1957)", () => {
  // Purpose: the group's way is the one of the Area above, as the GM's device works it out.
  it.fails('finds the way of exploring of the place above', async () => {
    const { world, player, campaign, db } = atTheSluice();
    world.signInAs(player);
    expect([...((await loadGroupWays(db, campaign)) ?? [])]).toEqual([[1, 'dungeon']]);
  });

  // Purpose: a rule of the place above can catch people at the place inside it.
  it.fails('lets a rule of the place above catch people', async () => {
    const { world, gm, campaign, db } = atTheSluice();
    world.signInAs(gm);
    const user = (await loadCurrentUser(db)) as CurrentUser;
    const hit = await runCommand(createAppRegistry(), db, user, hitByRule, { campaignId: campaign, group: 1, placeId: 'place', entryId: 'drowned-mill', ruleId: 'slick-ledge', people: [{ characterId: 'odo', damage: 0 }], condition: null });
    expect(hit.ok || hit.message).toBe(true);
  });

  // Purpose: the players' own reads keep the readable walk: they are sent no rule of a place the pack doesn't tell them of.
  it.fails('sends players no rule of the place above, once the way is right', async () => {
    const { world, player, campaign, db } = atTheSluice();
    world.signInAs(player);
    expect([(await loadPlayersRules(db, campaign))?.map((r) => r.name), [...((await loadGroupWays(db, campaign)) ?? [])]]).toEqual([[], [[1, 'dungeon']]]);
  });
});
