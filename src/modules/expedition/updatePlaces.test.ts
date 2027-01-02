// The places part of an Update's preview (spec update-at-scale D4, ticket #384; frames 58-4 and 58-5 of december/58,
// approved 2026-12-02). Invented packs, places and people only. What it checks, in plain words:
//   * the places that take the book's new words are listed by name with their campaigns, each campaign once; a place
//     the GM edited, and one players saw part of, are listed as kept with Compare's parts; a campaign whose GM is
//     someone else is named and left;
//   * a campaign the reader only plays in is named with its GM's name (the places are read by `loadMadePlaces`,
//     tested in refreshPlaces.test.ts);
//   * the places whose notes an old import wrote are named on their own, apart from those that take new words (#2472);
//   * a read that fails gives null, so the preview says it couldn't load rather than leave the places out;
//   * Compare's parts are worked out when Compare opens, not for every kept place while the preview loads (#568).
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createFakeDb, type FakeWorld } from '../../testing/fakeDb.ts';
import type { PackEntry } from '../library/packFile.ts';
import { comparePlace } from './placeCompare.ts';
import { composePackPlace, type PackPlaceEntry } from './placeFromPack.ts';
import { loadOtherGmCampaigns, updatePlaces, type CampaignPackPlace } from './updatePlaces.ts';

// The real compare, watched: a test counts when it runs.
vi.mock('./placeCompare.ts', async (importOriginal) => {
  const real = await importOriginal<typeof import('./placeCompare.ts')>();
  return { ...real, comparePlace: vi.fn(real.comparePlace) };
});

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
    const result = updatePlaces(places, OLD.map(asEntry), NEW.map(asEntry), [{ campaignId: 'c-hollow', campaignName: 'Reed Hollow', gmName: 'Ada' }]);
    expect(result.refreshed).toEqual([
      { placeId: 'place-4', name: 'The Fen Lock', campaignName: 'The Marsh Road' },
      { placeId: 'place-1', name: 'The Sunken Mill', campaignName: 'The Marsh Road' },
    ]);
    expect(result.refreshedIn).toEqual(['The Marsh Road']);
    expect(result.kept.map((k) => [k.name, k.campaignName, k.shownKept])).toEqual([
      ['Tam’s mill', 'Winter at Reedholm', 0],
      ['The Fen Lock', 'Winter at Reedholm', 1],
    ]);
    expect(result.kept[0]!.compare().map((p) => p.label)).toEqual(['Name', 'What the players see']);
    expect(result.others).toEqual([{ campaignId: 'c-hollow', campaignName: 'Reed Hollow', gmName: 'Ada' }]);
  });

  // Purpose (#568): the preview lists the kept places without comparing any of them; Compare works out one place's
  // parts when it opens.
  it('compares a kept place only when its Compare opens', () => {
    const edited = { ...madeFrom(OLD[0]!, 'place-2', 'Winter at Reedholm'), name: 'Tam’s mill' };
    const seen = madeFrom(OLD[1]!, 'place-3', 'Winter at Reedholm');
    seen.pieces[0] = { ...seen.pieces[0]!, shown: true };
    vi.mocked(comparePlace).mockClear();
    const result = updatePlaces([edited, seen], OLD.map(asEntry), NEW.map(asEntry), []);
    expect(result.kept).toHaveLength(2);
    expect(comparePlace).not.toHaveBeenCalled();
    expect(result.kept[1]!.compare().map((p) => p.label)).toEqual(['What the players see']);
    expect(comparePlace).toHaveBeenCalledTimes(1);
  });

  it('gives empty lists when the campaigns made no place from the pack', () => {
    expect(updatePlaces([], OLD.map(asEntry), NEW.map(asEntry), [])).toEqual({ refreshed: [], refreshedIn: [], emptied: [], emptiedIn: [], kept: [], others: [] });
  });

  // Purpose (#2472): a place whose only change is an old import's notes, emptied, is named there and not as one that takes
  // the book's new words; one with both is named in both; a kept one says so on its line; a GM's own note is no such note.
  it('names the places whose old notes are emptied, apart from those that take new words', () => {
    const withOldNotes = (entry: PackPlaceEntry, id: string, campaignName: string): CampaignPackPlace => {
      const composed = composePackPlace(entry, undefined, { packNotes: true });
      if (!composed.ok) throw new Error(composed.message);
      return { ...madeFrom(entry, id, campaignName), notes: { ...composed.parts.notes } };
    };
    const same = mill('A reed hut.', 'reed-hut', 'The Reed Hut');
    const own = madeFrom(same, 'place-own', 'The Marsh Road');
    const places = [
      withOldNotes(same, 'place-hut', 'Winter at Reedholm'),
      { ...own, notes: { ...own.notes, traps: 'A word of mine.' } },
      withOldNotes(OLD[0]!, 'place-mill', 'The Marsh Road'),
      { ...withOldNotes(OLD[1]!, 'place-lock', 'The Marsh Road'), name: 'Tam’s lock' },
    ];
    const result = updatePlaces(places, [...OLD, same].map(asEntry), [...NEW, same].map(asEntry), []);
    expect(result.refreshed.map((p) => p.placeId)).toEqual(['place-mill']);
    expect(result.emptied.map((p) => p.placeId)).toEqual(['place-lock', 'place-hut', 'place-mill']);
    expect(result.emptiedIn).toEqual(['The Marsh Road', 'Winter at Reedholm']);
    expect(result.kept.map((k) => [k.placeId, k.notesEmptied])).toEqual([['place-lock', true]]);
  });
});

describe('loadOtherGmCampaigns: the campaigns another GM runs', () => {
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
    world.signInAs(priya);
  });

  // Purpose: a campaign the reader only plays in is named with its id and its GM's name; the reader's own is not.
  it('names a campaign the reader only plays in, with its GM', async () => {
    const others = await loadOtherGmCampaigns(world.db, priya, [
      { id: marsh, name: 'The Marsh Road' },
      { id: hollow, name: 'Reed Hollow' },
    ]);
    expect(others).toEqual([{ campaignId: hollow, campaignName: 'Reed Hollow', gmName: 'Ada' }]);
  });

  // Purpose: a read that fails gives null, so the preview says it couldn't load rather than leave the campaigns out.
  it('gives null when a read fails', async () => {
    const dropped = { data: null, error: { message: 'offline' } };
    const failing = { ...world.db, from: () => ({ select: () => ({ in: () => ({ eq: async () => dropped }) }) }) };
    expect(await loadOtherGmCampaigns(failing as unknown as typeof world.db, priya, [{ id: marsh, name: 'The Marsh Road' }])).toBeNull();
  });
});
