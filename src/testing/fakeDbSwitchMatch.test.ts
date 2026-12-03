// The fake database matches a GM's switch saved under an old id as the real one does (ticket #469;
// supabase/migrations/20261203180000_switch_match_469.sql). Invented places.
import { describe, expect, it } from 'vitest';
import type { Db } from '../core/supabase.ts';
import { loadPlayersCheck, loadPlayersRules } from '../modules/expedition/placeRules.ts';
import { createFakeDb } from './fakeDb.ts';

/** What a player at the Mill Yard reads, its rule closed and its check off under "old-yard", with these other places. */
async function playerReads(others: Record<string, unknown>[]) {
  const world = createFakeDb();
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const player = world.addPerson('wren@lantern.example', 'Sam');
  const campaign = world.addCampaign('The Mill Yard', gm);
  world.addMember(campaign, player, 'player');
  const t = world.tables;
  const yard = {
    id: 'mill-yard',
    replaces: ['old-yard'],
    rules: [{ id: 'race', name: 'The mill race', text: 'Anyone who slips is carried under.' }],
    encounterCheck: { when: 'eachMove', replacesScheduled: true, chance: { die: 'd6', on: [1] } },
  };
  for (const data of [yard, ...others]) t.library_entries.push({ id: `entry-${String(data.id)}`, pack_id: 'pack-mill', kind: 'location', pack_entry_id: data.id, name: String(data.id), data });
  t.campaign_packs.push({ id: 'link', campaign_id: campaign, pack_id: 'pack-mill', pack_name: 'Mill', option_choices: {}, overrides: {}, priority: 1 });
  t.actors.push({ id: 'odo', campaign_id: campaign, kind: 'pc', name: 'Odo', owner_user_id: player, approval: 'approved', status: 'active' });
  t.expeditions.push({ id: 'trip', campaign_id: campaign, mode: 'dungeon', ended_at: null, undone: false });
  t.places.push({ id: 'yard', campaign_id: campaign, name: 'The Mill Yard', players_name: '', pack_id: 'pack-mill', pack_entry_id: 'mill-yard', undone: false });
  t.group_places.push({ id: 'visit', campaign_id: campaign, expedition_id: 'trip', group_number: 1, place_id: 'yard', moved_on: false, undone: false, created_at: '2026-12-03T10:00:00Z' });
  t.place_pieces.push({ id: 'piece', campaign_id: campaign, place_id: 'yard', kind: 'description', body: 'Wet cobbles.', position: 0, undone: false });
  t.piece_shows.push({ id: 'show', campaign_id: campaign, group_place_id: 'visit', piece_id: 'piece', shown: true, undone: false });
  for (const [rule_id, which] of [['race', 'eye'], ['encounterCheck', 'inForce']]) {
    t.place_rule_switches.push({ id: `switch-${which}`, campaign_id: campaign, pack_id: 'pack-mill', entry_id: 'old-yard', rule_id, which, value: false, undone: false, updated_at: '2026-12-03T09:00:00Z' });
  }
  world.signInAs(player);
  const db = world.db as unknown as Db;
  return { rules: (await loadPlayersRules(db, campaign))?.map((r) => r.name), checks: (await loadPlayersCheck(db, campaign))?.length };
}

describe("the fake's match of a GM's switch saved under an old id (#469)", () => {
  // Purpose: an old id one place alone claims still closes its rule and turns its check off.
  it('matches the one place that claims the old id', async () => {
    expect(await playerReads([])).toEqual({ rules: [], checks: 0 });
  });

  // Purpose: an old id still one of the pack's places, or claimed by two of them, matches nothing.
  it('matches nothing when the old id is still a place, or two places claim it', async () => {
    const open = { rules: ['The mill race'], checks: 1 };
    expect(await playerReads([{ id: 'old-yard' }])).toEqual(open);
    expect(await playerReads([{ id: 'weir-house', replaces: ['old-yard'] }])).toEqual(open);
  });
});
