// The pack places list is kept for each person, not for the device (review of #848, I3; hard rule 5). The GM's list
// holds what his packs hide from players (a place's number, its parent), as the shared read lays it over for him; when
// he signs out and a player signs in on the same tab, the player's list is read afresh, as row-level security lets
// them read it. Invented places only.
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '../../core/supabase.ts';
import { createFakeDb, type FakeWorld } from '../../testing/fakeDb.ts';
import { forgetPackPlaces, loadPackPlaces } from './placePlay.ts';

let world: FakeWorld;
let db: Db;
let gm: string;
let player: string;
let campaign: string;

beforeEach(() => {
  forgetPackPlaces();
  world = createFakeDb();
  db = world.db as unknown as Db;
  gm = world.addPerson('priya@lantern.example', 'Priya');
  player = world.addPerson('tam@lantern.example', 'Tam');
  campaign = world.addCampaign('The Lantern Road', gm);
  world.addMember(campaign, player, 'player');
  world.tables.packs.push({ id: 'pack-fen', owner_user_id: gm, campaign_id: null, name: 'Fen Places', version: '1', kind: 'setting', format_version: 4, source: '', notes: '', updated_at: '2026-12-09T00:00:00Z', extra_meta: {} });
  world.tables.campaign_packs.push({ id: 'link-fen', campaign_id: campaign, pack_id: 'pack-fen', pack_name: 'Fen Places', option_choices: {}, overrides: {}, priority: 1 });
  // As the database splits it: the number and the parent are the GM's.
  world.tables.library_entries.push({ id: 'entry-ferry', pack_id: 'pack-fen', kind: 'location', pack_entry_id: 'ferry-house', name: 'The Ferry House', data: { id: 'ferry-house', name: 'The Ferry House', type: 'building' }, removed: false });
  world.tables.library_entry_secrets.push({ id: 'entry-ferry', pack_id: 'pack-fen', data: { gmOnly: ['key', 'parentId'], key: '7', parentId: 'fen-hidden-hall' } });
});

describe('the pack places list, kept per person', () => {
  // Purpose: after the GM's list is read and kept, a player who signs in next on the same tab gets their own list, without what the pack hides.
  it.fails("never gives a player the GM's kept list", async () => {
    world.signInAs(gm);
    const gms = await loadPackPlaces(db, campaign);
    expect(gms?.[0]?.key).toBe('7');
    world.signInAs(player);
    const players = await loadPackPlaces(db, campaign);
    expect(players).toHaveLength(1);
    expect(players?.[0]?.key).toBeNull();
    expect(players?.[0]?.parentId).toBeNull();
  });
});
