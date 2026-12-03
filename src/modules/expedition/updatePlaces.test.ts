// The places part of an Update's preview (spec update-at-scale D4, ticket #384; frames 58-4 and 58-5 of december/58,
// approved 2026-12-02). Invented packs, places and people only. What it checks, in plain words:
//   * the places that take the book's new words are listed by name with their campaigns, each campaign once; a place
//     the GM edited, and one players saw part of, are listed as kept with Compare's parts; a campaign whose GM is
//     someone else is named and left;
//   * as stored: the GM's places made from the pack are read with their notes and pieces in order, a piece shown to a
//     group once (shown or hidden since) counts as seen, a place undone or made from another pack is left out, and a
//     campaign the reader only plays in is named with its GM's name;
//   * a read that fails gives null, so the preview says it couldn't load rather than leave the places out.
import { beforeEach, describe, expect, it } from 'vitest';
import { createFakeDb, type FakeWorld } from '../../testing/fakeDb.ts';
import type { PackEntry } from '../library/packFile.ts';
import { composePackPlace, type PackPlaceEntry } from './placeFromPack.ts';
import { loadUpdatePlaces, updatePlaces, type CampaignPackPlace } from './updatePlaces.ts';

const mill = (description: string, id = 'sunken-mill', name = 'The Sunken Mill'): PackPlaceEntry => ({
  packId: 'pack-fen',
  packEntryId: id,
  name,
  data: { id, name, playerView: { text: description }, gm: { notes: 'Old Tam keeps it.' } },
});
const asEntry = (e: PackPlaceEntry): PackEntry => ({ kind: 'location', packEntryId: e.packEntryId, name: e.name, data: e.data }) as PackEntry;

function madeFrom(entry: PackPlaceEntry, id: string, campaignName: string): CampaignPackPlace {
  const composed = composePackPlace(entry);
  if (!composed.ok) throw new Error(composed.message);
  return {
    id,
    campaignName,
    name: entry.name,
    playersName: composed.parts.details.players_name,
    notes: { ...composed.parts.notes },
    pack: { packId: entry.packId, entryId: entry.packEntryId },
    pieces: composed.parts.pieces.map((p, at) => ({ id: `${id}-${at}`, kind: p.kind, text: p.body, gm: { value: p.gm_value, trigger: p.gm_trigger, statLine: p.gm_stat_line }, shown: false })),
  };
}

describe('updatePlaces: the preview’s places', () => {
  const OLD = [mill('A tall mill.'), mill('A stone lock.', 'fen-lock', 'The Fen Lock')];
  const NEW = [mill('A tall mill on stilts.'), mill('A stone lock, its gates rusted.', 'fen-lock', 'The Fen Lock')];

  it('lists the refreshed by name with their campaigns once, the kept with Compare, and the other GMs’ campaigns', () => {
    const edited = { ...madeFrom(OLD[0]!, 'place-2', 'Winter at Reedholm'), name: 'Tam’s mill' };
    const seen = madeFrom(OLD[1]!, 'place-3', 'Winter at Reedholm');
    seen.pieces[0] = { ...seen.pieces[0]!, shown: true };
    const places = [madeFrom(OLD[0]!, 'place-1', 'The Marsh Road'), edited, seen, madeFrom(OLD[1]!, 'place-4', 'The Marsh Road')];
    const result = updatePlaces(places, OLD.map(asEntry), NEW.map(asEntry), [{ campaignName: 'Reed Hollow', gmName: 'Ada' }]);
    expect(result.refreshed).toEqual([
      { placeId: 'place-4', name: 'The Fen Lock', campaignName: 'The Marsh Road' },
      { placeId: 'place-1', name: 'The Sunken Mill', campaignName: 'The Marsh Road' },
    ]);
    expect(result.refreshedIn).toEqual(['The Marsh Road']);
    expect(result.kept.map((k) => [k.name, k.campaignName, k.shownKept])).toEqual([
      ['Tam’s mill', 'Winter at Reedholm', 0],
      ['The Fen Lock', 'Winter at Reedholm', 1],
    ]);
    expect(result.kept[0]!.compare.map((p) => p.label)).toEqual(['Name', 'What the players see']);
    expect(result.others).toEqual([{ campaignName: 'Reed Hollow', gmName: 'Ada' }]);
  });

  it('gives empty lists when the campaigns made no place from the pack', () => {
    expect(updatePlaces([], OLD.map(asEntry), NEW.map(asEntry), [])).toEqual({ refreshed: [], refreshedIn: [], kept: [], others: [] });
  });
});

describe('loadUpdatePlaces: the places as stored', () => {
  let world: FakeWorld;
  let priya: string;
  let marsh: string;
  let hollow: string;

  beforeEach(() => {
    world = createFakeDb();
    priya = world.addPerson('priya@lantern.example', 'Priya');
    const ada = world.addPerson('ada@lantern.example', 'Ada');
    marsh = world.addCampaign('The Marsh Road', priya);
    hollow = world.addCampaign('Reed Hollow', ada);
    world.addMember(hollow, priya, 'player');
    const place = (id: string, extra: Record<string, unknown> = {}) =>
      world.tables.places.push({ id, campaign_id: marsh, name: 'The Sunken Mill', players_name: 'A drowned mill', description: '', pack_id: 'pack-fen', pack_entry_id: 'sunken-mill', undone: false, version: 1, ...extra });
    place('place-mill');
    place('place-undone', { undone: true });
    place('place-other-pack', { pack_id: 'pack-moss' });
    world.tables.place_notes.push({ id: 'place-mill', campaign_id: marsh, traps: 'Old Tam keeps it.', puzzles: '', encounters: '', treasure: '', doors: '', undone: false, version: 1 });
    const piece = (id: string, position: number, body: string) =>
      world.tables.place_pieces.push({ id, campaign_id: marsh, place_id: 'place-mill', kind: 'description', body, lead: '', position, gm_value: '', gm_trigger: '', gm_stat_line: '', undone: false, created_at: '2026-12-01T10:00:00Z' });
    piece('piece-b', 1, 'Its wheel still.');
    piece('piece-a', 0, 'A tall mill.');
    world.tables.piece_shows.push({ id: 'show-a', campaign_id: marsh, group_place_id: 'visit-1', piece_id: 'piece-a', group_number: 1, shown: false, shown_at: '2026-12-01T10:01:00Z', undone: false });
    world.signInAs(priya);
  });

  it('reads the GM’s places made from the pack, pieces in order, a piece once shown as seen; names the other GM', async () => {
    const loaded = await loadUpdatePlaces(world.db, 'pack-fen', priya, [
      { id: marsh, name: 'The Marsh Road' },
      { id: hollow, name: 'Reed Hollow' },
    ]);
    expect(loaded?.others).toEqual([{ campaignName: 'Reed Hollow', gmName: 'Ada' }]);
    expect(loaded?.places.map((p) => p.id)).toEqual(['place-mill']);
    const mill = loaded!.places[0]!;
    expect(mill).toMatchObject({ campaignName: 'The Marsh Road', name: 'The Sunken Mill', playersName: 'A drowned mill', pack: { packId: 'pack-fen', entryId: 'sunken-mill' } });
    expect(mill.notes.traps).toBe('Old Tam keeps it.');
    expect(mill.pieces.map((p) => [p.text, p.shown])).toEqual([
      ['A tall mill.', true],
      ['Its wheel still.', false],
    ]);
  });

  it('gives null when a read fails', async () => {
    const dropped = { data: null, error: { message: 'offline' } };
    const failing = { ...world.db, from: () => ({ select: () => ({ in: () => ({ eq: async () => dropped }) }) }) };
    expect(await loadUpdatePlaces(failing as unknown as typeof world.db, 'pack-fen', priya, [{ id: marsh, name: 'The Marsh Road' }])).toBeNull();
  });
});
