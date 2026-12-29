// The one read of the places an Update reaches, and the refreshes it writes (spec update-at-scale D2, #382; review of
// #476: Important 2, nit 4, nit 7, and the driver's note a). Invented packs, places and people only. What it checks, in
// plain words:
//   * the places are read only in the campaigns using the pack where the reader is the GM and that are not retired, as
//     the database's refresh reaches them; a place undone or made from another pack is left out; pieces come in order,
//     a piece once shown counts as seen, and a GM's picture is kept apart with where it stands;
//   * the pack's places as the library holds them include an entry an earlier version removed and the library kept;
//   * a refresh numbers the pieces around the GM's pictures, so no piece ties with a picture;
//   * by the log, a piece the GM took off is read apart and stays off, one an Undo took off is stored again, and one the
//     GM wrote keeps the place, shown or not (#2423);
//   * a read that fails gives null.
import { beforeEach, describe, expect, it } from 'vitest';
import { createFakeDb, type FakeWorld } from '../../testing/fakeDb.ts';
import type { PackEntry } from '../library/packFile.ts';
import { composePackPlace } from './placeFromPack.ts';
import { loadMadePlaces, positionsAround, refreshesOf } from './refreshPlaces.ts';

const millData = (text: string, exits: string[] = []) => ({ id: 'sunken-mill', name: 'The Sunken Mill', playerView: { text, exits }, gm: { notes: 'Old Tam keeps it.' } });
const mill = (text: string, exits: string[] = []): PackEntry => ({ kind: 'location', packEntryId: 'sunken-mill', name: 'The Sunken Mill', data: millData(text, exits) });

/** A place stored as made from the entry, untouched since: its pieces at 0, 1, 2… */
function storePlace(world: FakeWorld, campaignId: string, id: string, entry: PackEntry, extra: Record<string, unknown> = {}) {
  const composed = composePackPlace({ packId: 'pack-fen', packEntryId: entry.packEntryId, name: entry.name, data: entry.data });
  if (!composed.ok) throw new Error(composed.message);
  world.tables.places.push({ id, campaign_id: campaignId, name: entry.name, players_name: composed.parts.details.players_name, description: '', pack_id: 'pack-fen', pack_entry_id: entry.packEntryId, undone: false, version: 1, ...extra });
  world.tables.place_notes.push({ id, campaign_id: campaignId, ...composed.parts.notes, undone: false, version: 1 });
  composed.parts.pieces.forEach((p, at) =>
    world.tables.place_pieces.push({ id: `${id}-piece-${at}`, campaign_id: campaignId, place_id: id, kind: p.kind, body: p.body, lead: p.lead ?? '', position: at, gm_value: p.gm_value, gm_trigger: p.gm_trigger, gm_stat_line: p.gm_stat_line, undone: false, version: 1, created_at: '2026-12-01T10:00:00Z' }),
  );
}

describe('loadMadePlaces: the places an Update reaches', () => {
  let world: FakeWorld;
  let priya: string;
  let marsh: string;
  let retired: string;
  let hollow: string;

  beforeEach(() => {
    world = createFakeDb();
    priya = world.addPerson('priya@lantern.example', 'Priya');
    const ada = world.addPerson('ada@lantern.example', 'Ada');
    marsh = world.addCampaign('The Marsh Road', priya);
    retired = world.addCampaign('Winter at Reedholm', priya);
    hollow = world.addCampaign('Reed Hollow', ada);
    world.addMember(hollow, priya, 'player');
    const campaign = world.tables.campaigns.find((c) => c.id === retired);
    if (campaign) campaign.retired_at = '2026-11-30T12:00:00Z';
    for (const c of [marsh, retired, hollow]) world.tables.campaign_packs.push({ id: `link-${c}`, campaign_id: c, pack_id: 'pack-fen', pack_name: 'Fen Places', option_choices: {}, overrides: {}, priority: 1 });
    world.tables.library_entries.push(
      { id: 'e-mill', pack_id: 'pack-fen', kind: 'location', pack_entry_id: 'sunken-mill', name: 'The Sunken Mill', data: millData('A tall mill.'), removed: false },
      { id: 'e-lock', pack_id: 'pack-fen', kind: 'location', pack_entry_id: 'fen-lock', name: 'The Fen Lock', data: { id: 'fen-lock', name: 'The Fen Lock' }, removed: true },
    );
    storePlace(world, marsh, 'place-mill', mill('A tall mill.'));
    storePlace(world, marsh, 'place-undone', mill('A tall mill.'), { undone: true });
    storePlace(world, marsh, 'place-other-pack', mill('A tall mill.'), { pack_id: 'pack-moss' });
    storePlace(world, retired, 'place-retired', mill('A tall mill.'));
    storePlace(world, hollow, 'place-hollow', mill('A tall mill.'));
    world.signInAs(priya);
  });

  // Purpose: only the GM's own campaigns that are not retired are read, as the database's refresh reaches them.
  it('reads the GM’s places in campaigns not retired, and leaves out a retired one and another GM’s', async () => {
    const loaded = await loadMadePlaces(world.db, 'pack-fen', priya);
    expect(loaded?.places.map((p) => [p.id, p.campaignId, p.campaignName])).toEqual([['place-mill', marsh, 'The Marsh Road']]);
  });

  // Purpose: the pack's places as the library holds them include an entry an earlier version removed and kept.
  it('gives the pack’s places as stored, an entry kept, marked removed, included', async () => {
    const loaded = await loadMadePlaces(world.db, 'pack-fen', priya);
    expect(loaded?.before.map((e) => e.packEntryId).sort()).toEqual(['fen-lock', 'sunken-mill']);
  });

  // Purpose: pieces come in order, a piece once shown (hidden since) counts as seen, and a picture is kept apart with
  // its position and how many pieces stand before it.
  it('reads pieces in order, a piece once shown as seen, and a picture apart with where it stands', async () => {
    world.tables.place_pieces.push({ id: 'pic-1', campaign_id: marsh, place_id: 'place-mill', kind: 'picture', body: '', lead: '', position: 1, gm_value: '', gm_trigger: '', gm_stat_line: '', undone: false, version: 1, created_at: '2026-12-02T10:00:00Z' });
    world.tables.piece_shows.push({ id: 'show-a', campaign_id: marsh, group_place_id: 'visit-1', piece_id: 'place-mill-piece-0', group_number: 1, shown: false, shown_at: '2026-12-01T10:01:00Z', undone: false });
    const place = (await loadMadePlaces(world.db, 'pack-fen', priya))?.places[0];
    expect(place?.pieces.map((p) => [p.text, p.shown])).toEqual([['A tall mill.', true]]);
    expect(place?.pictures).toEqual([{ position: 1, after: 1 }]);
  });

  // Purpose (#568): a stored piece of a kind this app doesn't know reads as 'other', as the place's own card reads it.
  // The real table's check refuses such a row today; an older app could meet one after a later migration adds a kind.
  it('reads a piece of an unknown kind as other', async () => {
    world.tables.place_pieces.push({ id: 'odd-1', campaign_id: marsh, place_id: 'place-mill', kind: 'riddle', body: 'A reed whistles.', lead: '', position: 1, gm_value: '', gm_trigger: '', gm_stat_line: '', undone: false, version: 1, created_at: '2026-12-02T10:00:00Z' });
    const place = (await loadMadePlaces(world.db, 'pack-fen', priya))?.places[0];
    expect(place?.pieces.map((p) => [p.kind, p.text])).toEqual([
      ['description', 'A tall mill.'],
      ['other', 'A reed whistles.'],
    ]);
  });

  /** The log's line of a GM's command on one piece. */
  const logged = (type: string, piece: string) => world.tables.events.push({ id: `event-${type}`, seq: 1, campaign_id: marsh, type, target_table: 'place_pieces', target_id: piece });

  // Purpose (#2423, review): a piece an Undo took off is not the GM's removal, so the next Update stores it again.
  it('a piece taken off by something else than the GM’s hand is stored again', async () => {
    world.tables.place_pieces.find((p) => p.id === 'place-mill-piece-0')!.undone = true;
    logged('library.refreshPlace', 'place-mill-piece-0');
    expect((await loadMadePlaces(world.db, 'pack-fen', priya))?.places[0]?.removed).toEqual([]);
    const refreshes = (await refreshesOf(world.db, priya, 'pack-fen', [mill('A tall mill.', ['A plank bridge east.'])])) as { pieces: { id: string | null; body: string }[] }[];
    expect(refreshes[0]?.pieces.map((p) => [p.id, p.body])).toEqual([[null, 'A tall mill.'], [null, 'A plank bridge east.']]);
  });

  // Purpose (#2423, second review): a line the GM added and then removed was never the book's, so it holds no book line back.
  it('a piece the GM added and removed is not read as a book line the GM removed', async () => {
    world.tables.place_pieces.push({ ...world.tables.place_pieces[0], id: 'own', kind: 'clue', body: 'Wren owes the ferryman money.', undone: true });
    logged('place.addPiece', 'own');
    logged('place.removePiece', 'own');
    const place = (await loadMadePlaces(world.db, 'pack-fen', priya))?.places[0];
    expect(place?.removed).toEqual([]);
    expect(place?.pieces.map((p) => p.id)).toEqual(['place-mill-piece-0']);
  });

  // Purpose (#2423, review): a piece the GM wrote and then showed is known as the GM's by the log, so the place is kept.
  it('a piece the GM added, shown since, keeps the place as edited', async () => {
    const [first] = world.tables.place_pieces;
    world.tables.place_pieces.push({ ...first, id: 'own', kind: 'clue', body: 'Wren owes the ferryman money.', position: 1 });
    world.tables.piece_shows.push({ id: 'show-own', campaign_id: marsh, group_place_id: 'visit-1', piece_id: 'own', group_number: 1, shown: true, shown_at: '2026-12-01T10:01:00Z', undone: false });
    logged('place.addPiece', 'own');
    expect(await refreshesOf(world.db, priya, 'pack-fen', [mill('A tall mill on stilts.')])).toEqual([]);
  });

  // Purpose (#2423): a piece the GM took off is read apart from the live ones, a picture taken off not at all, and the
  // refresh neither stores that piece again nor names it to the database; notes never written since the place was made
  // are marked so.
  it('reads a piece the GM took off apart, and the refresh leaves it off', async () => {
    const gone = world.tables.place_pieces.find((p) => p.id === 'place-mill-piece-0')!;
    gone.undone = true;
    logged('place.removePiece', 'place-mill-piece-0');
    world.tables.place_pieces.push({ ...gone, id: 'pic-gone', kind: 'picture', body: '' });
    const place = (await loadMadePlaces(world.db, 'pack-fen', priya))?.places[0];
    expect(place?.pieces).toEqual([]);
    expect(place?.pictures).toEqual([]);
    expect(place?.removed?.map((p) => p.id)).toEqual(['place-mill-piece-0']);
    expect(place?.notesAsMade).toBe(true);
    const refreshes = (await refreshesOf(world.db, priya, 'pack-fen', [mill('A tall mill.', ['A plank bridge east.'])])) as { pieces: { id: string | null; body: string }[] }[];
    expect(refreshes[0]?.pieces.map((p) => [p.id, p.body])).toEqual([[null, 'A plank bridge east.']]);
    world.tables.place_notes.find((n) => n.id === 'place-mill')!.version = 2;
    expect((await loadMadePlaces(world.db, 'pack-fen', priya))?.places[0]?.notesAsMade).toBe(false);
  });

  // Purpose: a read that fails gives null, so the preview says it couldn't load and the Update writes nothing.
  it('gives null when a read fails', async () => {
    const dropped = { data: null, error: { message: 'offline' } };
    // Every read fails, whether ranged or read whole.
    const chain: Record<string, unknown> = { range: async () => dropped, then: (done: (v: typeof dropped) => unknown) => Promise.resolve(dropped).then(done) };
    for (const step of ['select', 'eq', 'in', 'order']) chain[step] = () => chain;
    const failing = { ...world.db, from: () => chain };
    expect(await loadMadePlaces(failing as unknown as typeof world.db, 'pack-fen', priya)).toBeNull();
  });

  // Purpose (nit 4): a refresh that adds a piece numbers it past the GM's picture, never on the picture's own number.
  it('numbers refreshed pieces around a picture, so none ties with it', async () => {
    world.tables.place_pieces.push({ id: 'pic-1', campaign_id: marsh, place_id: 'place-mill', kind: 'picture', body: '', lead: '', position: 1, gm_value: '', gm_trigger: '', gm_stat_line: '', undone: false, version: 1, created_at: '2026-12-02T10:00:00Z' });
    const refreshes = (await refreshesOf(world.db, priya, 'pack-fen', [mill('A tall mill on stilts.', ['A plank bridge east.'])])) as { id: string; pieces: { id: string | null; position?: number }[] }[];
    expect(refreshes.map((r) => r.id)).toEqual(['place-mill']);
    expect(refreshes[0]?.pieces.map((p) => [p.id, p.position])).toEqual([
      ['place-mill-piece-0', 0],
      [null, 2],
    ]);
  });
});

describe('positionsAround: the pieces’ numbers around the GM’s pictures', () => {
  // Purpose: with no picture the pieces are numbered 0, 1, 2…
  it('numbers from 0 with no picture', () => {
    expect(positionsAround(3, [])).toEqual([0, 1, 2]);
  });

  // Purpose: a picture set before every piece (its number below theirs) leaves them 0, 1, 2…
  it('leaves a picture first when it stood first', () => {
    expect(positionsAround(3, [{ position: -1, after: 0 }])).toEqual([0, 1, 2]);
  });

  // Purpose: pieces before a picture take the numbers below it, those after it the numbers above it.
  it('numbers the pieces on either side of a picture', () => {
    expect(positionsAround(4, [{ position: 2, after: 2 }])).toEqual([0, 1, 3, 4]);
    expect(positionsAround(3, [{ position: 5, after: 1 }, { position: 8, after: 2 }])).toEqual([4, 6, 9]);
  });

  // Purpose: a picture that stood after more pieces than there are now stays after them all.
  it('keeps a picture after all the pieces when there are fewer now', () => {
    expect(positionsAround(2, [{ position: 4, after: 4 }])).toEqual([2, 3]);
  });
});
