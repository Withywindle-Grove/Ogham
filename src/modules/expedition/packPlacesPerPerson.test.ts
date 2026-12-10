// The pack places list is kept for each person, not for the device (review of #848, I3; hard rule 5). The GM's list
// holds every place of his packs, with what they hide from players (a place's number, its parent) laid over for him;
// when he signs out and a player signs in on the same tab, the player's list is read afresh, as row-level security
// lets them read it (a location is the GM's alone, so a player's list is empty). Invented places only.
// It replaces packPlacesCache.test.ts, whose player was wrongly expected to read the place (see that file's note in
// the pull request text).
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
  // Purpose: after the GM's list is read and kept, a player who signs in next on the same tab gets only what they may read, never the GM's kept list.
  it("never gives a player the GM's kept list", async () => {
    world.signInAs(gm);
    const gms = await loadPackPlaces(db, campaign);
    expect(gms?.map((p) => [p.entryId, p.key, p.parentId])).toEqual([['ferry-house', '7', 'fen-hidden-hall']]);
    world.signInAs(player);
    expect(await loadPackPlaces(db, campaign)).toEqual([]);
  });

  // Purpose: the GM's own list is still kept for him: read again after the player's, it is his whole list.
  it('keeps each person their own list', async () => {
    world.signInAs(gm);
    await loadPackPlaces(db, campaign);
    world.signInAs(player);
    await loadPackPlaces(db, campaign);
    world.signInAs(gm);
    world.tables.library_entries.length = 0;
    // Nothing is read again: the list kept for him comes back.
    expect((await loadPackPlaces(db, campaign))?.map((p) => p.key)).toEqual(['7']);
  });

  // Purpose: forgetting a campaign's lists forgets them for everyone on the device, so the next read asks again.
  it('forgets a campaign for everyone', async () => {
    world.signInAs(gm);
    await loadPackPlaces(db, campaign);
    world.tables.library_entries.length = 0;
    forgetPackPlaces(campaign);
    expect(await loadPackPlaces(db, campaign)).toEqual([]);
  });
});
