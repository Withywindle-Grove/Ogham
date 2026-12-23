// The fake database keeps what a group was shown when it splits from another, as the real one does (#1956;
// supabase/migrations/…_fix_1956_split_shows.sql). Only the party's own visits are put in here; no test makes one for the
// new group. The moves by command: src/testing/scenarios/splitShows.scenario.ts. Invented places.
import { describe, expect, it } from 'vitest';
import type { Db } from '../core/supabase.ts';
import { createFakeDb } from './fakeDb.ts';

const WHEEL = 'The wheel turns against the stream.';
const BELL = 'A drowned bell rings below.';

/** The party has been at the mill, was shown its wheel, and is now at the weir, where Ash (the second player's) splits off. */
async function splitAtTheWeir() {
  const world = createFakeDb();
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const first = world.addPerson('wren@lantern.example', 'Sam');
  const second = world.addPerson('ash@lantern.example', 'Noor');
  const campaign = world.addCampaign('The Eel Weirs', gm);
  const t = world.tables;
  for (const [person, id] of [[first, 'wren'], [second, 'ash']] as const) {
    world.addMember(campaign, person, 'player');
    t.actors.push({ id, campaign_id: campaign, kind: 'pc', name: id, owner_type: 'user', owner_user_id: person, approval: 'approved', status: 'active', hp_current: 5, hp_max: 5 });
  }
  t.packs.push({ id: 'pack-weirs', owner_user_id: gm, name: 'Weirs', kind: 'adventure', format_version: 4 });
  t.campaign_packs.push({ id: 'link', campaign_id: campaign, pack_id: 'pack-weirs', pack_name: 'Weirs', option_choices: {}, overrides: {}, priority: 1 });
  t.expeditions.push({ id: 'trip', campaign_id: campaign, mode: 'dungeon', ended_at: null, undone: false });
  const place = (id: string, blocks: Record<string, string>[], hour: number) => {
    t.library_entries.push({ id: `entry-${id}`, pack_id: 'pack-weirs', kind: 'location', pack_entry_id: id, name: id, data: { id, type: 'location', gm: { text: { blocks } } } });
    t.places.push({ id: `place-${id}`, campaign_id: campaign, name: `The ${id}`, players_name: '', pack_id: 'pack-weirs', pack_entry_id: id, undone: false });
    t.group_places.push({ id: `visit-${id}`, campaign_id: campaign, expedition_id: 'trip', group_number: 1, place_id: `place-${id}`, moved_on: false, undone: false, created_at: `2026-12-23T${hour}:00:00Z` });
  };
  place('mill', [{ id: 'wheel', p: WHEEL }, { id: 'bell', p: BELL }], 10);
  place('weir', [{ id: 'eels', p: 'Eels in the reeds.' }], 11);
  const db = world.db as unknown as Db;
  const show = async (row: string, group: number) => {
    world.signInAs(gm);
    return (await db.rpc('show_place_row', { the_place: 'place-mill', party_group: group, book_row: row, show_it: true })).error?.message ?? 'shown';
  };
  const reads = async (person: string) => {
    world.signInAs(person);
    return JSON.stringify((await db.rpc('scene_place_rows', { campaign })).data ?? []);
  };
  expect(await show('wheel', 1)).toBe('shown');
  world.signInAs(second);
  const split = await db.rpc('choose_party_group', { actor: 'ash' });
  expect(split.error).toBeNull();
  const two = Number((split.data as unknown as { group_number: number }).group_number);
  return { show, reads, first, second, two };
}

describe('the fake: a group split from another (#1956)', () => {
  // Purpose: the new group's player reads what the party was shown at the place they left.
  it.fails('still reads the rows its old group was shown at the place before', async () => {
    const { reads, second } = await splitAtTheWeir();
    expect(await reads(second)).toContain(WHEEL);
  });

  // Purpose: the GM's eye works for the new group at the old place, and for that group alone.
  it.fails('can be shown another row there, which the party does not read', async () => {
    const { show, reads, first, second, two } = await splitAtTheWeir();
    expect(await show('bell', two)).toBe('shown');
    expect(await reads(second)).toContain(BELL);
    expect(await reads(first)).not.toContain(BELL);
  });
});
