// A place made from a pack's location is made from the part players may read (review of #848, I1 and I2; spec
// setting-in-play, "Nothing stored changes"). The GM's read of a location lays its hidden part over (the shared read,
// arch2-8), but the made place's details are sent to players (its number, its parent), so what the entry's gmOnly list
// hides never reaches them. Invented places only. What it checks, in plain words:
//   * a place made from an entry whose hidden part holds its number, its parent, its settlement and its encounter check
//     stores none of them, as the GM picks it through the same read his place page uses;
//   * such a place, made and then put through an Update that changes the entry, takes the new words: it is not kept as
//     edited, since nobody edited it.
import { beforeEach, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../app/commandRegistry.ts';
import { runCommand, type CurrentUser } from '../../core/commands.ts';
import type { Db } from '../../core/supabase.ts';
import type { PackEntry } from '../library/packFile.ts';
import { createFakeDb, type FakeWorld } from '../../testing/fakeDb.ts';
import { placeFromPack } from './placeFromPack.ts';
import { loadPackPlaceEntry, loadReadablePlaceEntry } from './placePlay.ts';
import { placesRefreshed } from './placeRefresh.ts';
import { loadMadePlaces } from './refreshPlaces.ts';

const HIDDEN = {
  gmOnly: ['key', 'parentId', 'settlement', 'encounterCheck'],
  key: '7',
  parentId: 'fen-hidden-hall',
  settlement: { size: 'hamlet', population: 40 },
  encounterCheck: { every: { value: 1, unit: 'day' }, chance: { die: 'd6', on: [1] }, note: 'The bog lurker wakes' },
};

/** The readable part of the invented ferry house, as the database keeps it apart from its hidden part. */
const readable = (text: string) => ({
  id: 'ferry-house',
  name: 'The Ferry House',
  type: 'building',
  terrain: 'fen-bank',
  playerView: { name: 'A house on stilts', text },
  gm: { notes: 'The ferryman keeps a lantern for the Lantern Warden.' },
});

let world: FakeWorld;
let db: Db;
let gm: string;
let campaign: string;
const registry = createAppRegistry();

beforeEach(() => {
  world = createFakeDb();
  db = world.db as unknown as Db;
  gm = world.addPerson('priya@lantern.example', 'Priya');
  campaign = world.addCampaign('The Lantern Road', gm);
  world.tables.packs.push({ id: 'pack-fen', owner_user_id: gm, campaign_id: null, name: 'Fen Places', version: '1', kind: 'setting', format_version: 4, source: '', notes: '', updated_at: '2026-12-09T00:00:00Z', extra_meta: {} });
  world.tables.campaign_packs.push({ id: 'link-fen', campaign_id: campaign, pack_id: 'pack-fen', pack_name: 'Fen Places', option_choices: {}, overrides: {}, priority: 1 });
  // As the database splits it (…_m3_cleanup.sql): the readable part without the hidden fields or the list.
  world.tables.library_entries.push({ id: 'entry-ferry', pack_id: 'pack-fen', kind: 'location', pack_entry_id: 'ferry-house', name: 'The Ferry House', data: readable('Grey water under a tarred house.'), removed: false });
  world.tables.library_entry_secrets.push({ id: 'entry-ferry', pack_id: 'pack-fen', data: HIDDEN });
  world.signInAs(gm);
});

const user = (): CurrentUser => ({ id: gm, roles: { [campaign]: 'gm' } });

/** The GM picks the ferry house, as the Scene, Travel and the place picker do: read through the shared read, then made. */
async function make() {
  // The GM's whole read holds the hidden part: his place page shows it.
  expect((await loadPackPlaceEntry(db, 'pack-fen', 'ferry-house'))?.data.key).toBe('7');
  // A place is made from the readable read (#965: the type check refuses the whole one here).
  const entry = await loadReadablePlaceEntry(db, 'pack-fen', 'ferry-house');
  if (!entry) throw new Error('The ferry house could not be read.');
  expect(entry.data.key).toBeUndefined();
  const made = await runCommand(registry, db, user(), placeFromPack, { campaignId: campaign, entry });
  if (!made.ok) throw new Error(made.message);
  return made.value;
}

describe('a place made from a pack entry with a hidden part', () => {
  // Purpose: a place made from an entry whose number, parent, settlement and encounter check are hidden stores none of them.
  it('stores details and notes without what the entry hides', async () => {
    const place = await make();
    const row = world.tables.places.find((p) => p.id === place.id)!;
    expect(row.pack_key).toBeNull();
    expect(row.pack_parent_id).toBeNull();
    expect(row.settlement).toBeNull();
    expect(row.players_name).toBe('A house on stilts');
    const notes = world.tables.place_notes.find((n) => n.id === place.id)!;
    const words = ['traps', 'puzzles', 'encounters', 'treasure', 'doors'].map((h) => String(notes[h] ?? '')).join('\n');
    expect(words).toContain('The ferryman keeps a lantern');
    expect(words).not.toContain('Encounter check');
    expect(words).not.toContain('bog lurker');
  });

  // Purpose: a place made from such an entry, then put through an Update that changes the entry, takes the new words and is not kept as edited.
  it('is refreshed by an Update, not kept as edited', async () => {
    await make();
    const read = await loadMadePlaces(db, 'pack-fen', gm);
    if (!read) throw new Error('The made places could not be read.');
    const changed: PackEntry = { kind: 'location', packEntryId: 'ferry-house', name: 'The Ferry House', data: { ...readable('Grey water under a tarred house; the stilts lean.'), ...HIDDEN } };
    const summary = placesRefreshed(read.places, read.before, [changed]);
    expect(summary.kept).toEqual([]);
    expect(summary.refreshed).toBe(1);
  });
});
