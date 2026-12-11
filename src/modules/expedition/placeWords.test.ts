// The place words (spec place-words, E-D2 and E-D3; lb-18): every loader reads a place's `type` by its pack's format
// version, so the rest of the app sees only the new words. One invented pack, Mirefen, written twice: in version 3's
// words (`site` an Area, `area` a Location) and in version 4's (`area` an Area, `location` a Location). What it checks,
// in plain words:
//   * both read as the same places, each the same Area or Location, with the same words and the same holders of
//     Locations;
//   * `area` in a version 3 pack is a Location, in a version 4 pack an Area; `site` in a version 4 pack is no type;
//   * one place's entry and a place's chain carry the type in the new words, and a place made from it stores them;
//   * a word with blanks around it (`site ` in version 3) is trimmed first, as the database trims it, so the app and
//     the database read the same place as the same Area;
//   * the stand-in database stores the type read from the entry, never the `pack_type` the app sends (E-D9).
import { beforeEach, describe, expect, it } from 'vitest';
import { runCommand } from '../../core/commands.ts';
import { createAppRegistry } from '../../app/commandRegistry.ts';
import { createFakeDb, type FakeWorld } from '../../testing/fakeDb.ts';
import { composePackPlace, placeFromPack } from './placeFromPack.ts';
import { knowledgeParts } from './placeKnowledge.ts';
import { forgetPackPlaces, loadPackPlaces, loadReadablePlaceEntry } from './placePlay.ts';
import { loadPlaceChain } from './placeRules.ts';
import { holdersOfLocations, isArea, isLocation, typeWord, wordsFor } from './placeTree.ts';
import { readPlaceFacts } from './placeFacts.ts';

let world: FakeWorld;
let gmId: string;
let campaign: string;

/** Mirefen's places, each with its type in version 3's words and in version 4's. */
const MIREFEN: { id: string; name: string; v3: string; v4: string; parentId?: string; hex?: string }[] = [
  { id: 'mirefen', name: 'Mirefen', v3: 'region', v4: 'region' },
  { id: 'eel-weirs', name: 'The Eel Weirs', v3: 'site', v4: 'area', parentId: 'mirefen' },
  { id: 'weir-1', name: 'The First Weir', v3: 'area', v4: 'location', parentId: 'eel-weirs' },
  { id: 'weir-2', name: 'The Second Weir', v3: 'area', v4: 'location', parentId: 'eel-weirs' },
  { id: 'heron-hex', name: 'Heron Isle', v3: 'area', v4: 'location', parentId: 'mirefen', hex: '0412' },
  { id: 'toll-house', name: 'The Toll House', v3: 'building', v4: 'building', parentId: 'eel-weirs' },
  { id: 'toll-cellar', name: 'The Cellar', v3: 'room', v4: 'room', parentId: 'toll-house' },
];

/** Mirefen in one version, attached to the campaign: `pack-mirefen-3` or `pack-mirefen-4`. */
function seedMirefen(version: 3 | 4, priority = 1): string {
  const packId = `pack-mirefen-${version}`;
  world.tables.packs.push({ id: packId, owner_user_id: gmId, campaign_id: null, name: `Mirefen v${version}`, kind: 'adventure', version: '1', format_version: version, source: '', notes: '', extra_meta: {} });
  world.tables.campaign_packs.push({ id: `cp-${packId}`, campaign_id: campaign, pack_id: packId, pack_name: `Mirefen v${version}`, option_choices: {}, priority });
  for (const p of MIREFEN) {
    const data: Record<string, unknown> = { id: p.id, name: p.name, type: version === 3 ? p.v3 : p.v4, parentId: p.parentId, hex: p.hex, playerView: { text: `Mist over ${p.name}.` }, knowledge: { text: `Known of ${p.name}.` } };
    world.tables.library_entries.push({ id: `entry-${packId}-${p.id}`, pack_id: packId, kind: 'location', pack_entry_id: p.id, name: p.name, data });
  }
  return packId;
}

beforeEach(() => {
  forgetPackPlaces();
  world = createFakeDb();
  gmId = world.addPerson('priya@lantern.example', 'Priya');
  campaign = world.addCampaign('The Ash Barrows', gmId);
  world.signInAs(gmId);
});

describe('the place words, read by the pack’s version (lb-18, E-D2)', () => {
  // Purpose: Mirefen written in version 3 and in version 4 gives the same places, each the same Area or Location, the
  // same words on screen and the same holders of Locations, so no older pack changes when the words change.
  it('reads Mirefen in version 3 and in version 4 as the same places', async () => {
    seedMirefen(3, 1);
    seedMirefen(4, 2);
    const places = await loadPackPlaces(world.db, campaign);
    if (!places) throw new Error('not read');
    const of = (version: 3 | 4) => places.filter((p) => p.packId === `pack-mirefen-${version}`);
    const shape = (version: 3 | 4) =>
      MIREFEN.map(({ id }) => of(version).find((p) => p.entryId === id)!).map((p) => ({ id: p.entryId, type: p.type, word: typeWord(p), area: isArea(p), location: isLocation(p), words: wordsFor(of(version), p) }));
    expect(shape(3)).toEqual(shape(4));
    expect(shape(4).map((p) => [p.id, p.type])).toEqual(MIREFEN.map((p) => [p.id, p.v4]));
    expect(shape(4).map((p) => p.word)).toEqual(['Region', 'Area', 'Location', 'Location', 'Hex', 'Building', 'Room']);
    const holders = (version: 3 | 4) => [...holdersOfLocations(of(version))].map((p) => p.entryId).sort();
    expect(holders(3)).toEqual(['eel-weirs', 'mirefen']);
    expect(holders(4)).toEqual(holders(3));
  });

  // Purpose: `area` is a Location in a version 3 pack and an Area in a version 4 pack; `site` in a version 4 pack is no
  // type at all (the checker notes it), as an unknown word reads today.
  it('reads area by the version, and site in version 4 as no type', async () => {
    const packId = seedMirefen(4);
    world.tables.library_entries.push({ id: 'entry-stray', pack_id: packId, kind: 'location', pack_entry_id: 'stray', name: 'The Stray Weir', data: { id: 'stray', type: 'site', parentId: 'mirefen' } });
    seedMirefen(3, 2);
    const places = (await loadPackPlaces(world.db, campaign)) ?? [];
    const at = (pack: string, id: string) => places.find((p) => p.packId === pack && p.entryId === id);
    expect(at('pack-mirefen-3', 'weir-1')?.type).toBe('location');
    expect(at('pack-mirefen-4', 'eel-weirs')?.type).toBe('area');
    expect(at(packId, 'stray')?.type).toBe('');
    expect(typeWord(at(packId, 'stray')!)).toBe('Place');
  });

  // Purpose: one place's entry and its chain carry the type in the new words, so the composer stores a version 3
  // Location as `location` and a Location's Knowledge finds its Area in either version.
  it('gives one place’s entry and its chain in the new words', async () => {
    for (const version of [3, 4] as const) {
      const packId = seedMirefen(version, version);
      const entry = await loadReadablePlaceEntry(world.db, packId, 'weir-1');
      expect(entry?.data.type).toBe('location');
      const composed = entry ? composePackPlace(entry) : null;
      expect(composed?.ok && composed.parts.details.pack_type).toBe('location');
      const chain = (await loadPlaceChain(world.db, packId, 'weir-1')) ?? [];
      expect(chain.map((e) => e.data.type)).toEqual(['location', 'area', 'region']);
      const parts = knowledgeParts(readPlaceFacts(chain[0]!.data), chain);
      expect(parts.area?.entryId).toBe('eel-weirs');
      expect(parts.reach).toBe('The Eel Weirs');
    }
  });

  // Purpose (review of #387, finding 1): a pack's word with blanks around it reads as the database reads it (trimmed),
  // so a version 3 `site ` is the same Area in the GM's picker, in one place's entry and in its chain as the database
  // stores and names it.
  it('trims a padded word before reading it, as the database does', async () => {
    const packId = seedMirefen(3);
    for (const e of world.tables.library_entries.filter((x) => x.pack_id === packId)) {
      const data = e.data as Record<string, unknown>;
      if (data.type === 'site') data.type = ' site ';
      if (e.pack_entry_id === 'weir-1') data.type = 'area\t';
    }
    const places = (await loadPackPlaces(world.db, campaign)) ?? [];
    expect(places.find((p) => p.entryId === 'eel-weirs')?.type).toBe('area');
    expect(places.find((p) => p.entryId === 'weir-1')?.type).toBe('location');
    expect((await loadReadablePlaceEntry(world.db, packId, 'eel-weirs'))?.data.type).toBe('area');
    const chain = (await loadPlaceChain(world.db, packId, 'weir-1')) ?? [];
    expect(chain.map((e) => e.data.type)).toEqual(['location', 'area', 'region']);
  });

  // Purpose (review of #387, finding 4(a)): the stand-in database stores a place's type read from its entry by its
  // pack's version, as the real make_place_from_pack does (E-D9), so a device sending an older word (`area` for a
  // version 3 Location) still stores `location`, and the app's tests see what the database would store.
  it('stores the type read from the entry, not the one the app sends', async () => {
    const packId = seedMirefen(3);
    const entry = await loadReadablePlaceEntry(world.db, packId, 'weir-1');
    if (!entry) throw new Error('not read');
    const oldDevice = { ...entry, data: { ...entry.data, type: 'area' } };
    const gm = { id: gmId, roles: { [campaign]: 'gm' as const } };
    const made = await runCommand(createAppRegistry(), world.db, gm, placeFromPack, { campaignId: campaign, entry: oldDevice });
    if (!made.ok) throw new Error(made.message);
    expect(world.tables.places.find((p) => p.id === made.value.id)?.pack_type).toBe('location');
  });
});
