// Ticket #533: after an Update renames a place in a town through `replaces`, the GM's list of the town's places reads it as
// the players do, so the GM can hide it (hard rule 5). Tested on what the database sends a player. TEST project or CI's
// local database; invented pack, places and words. What it checks, in plain words:
//   * a place shown before a rename reads as shown on the GM's list, on its own row; hidden there, a player reads nothing
//     of it any more: not its line, not its piece; Undo brings both back;
//   * where the town's list holds it under its old id and its new one, the GM's one row says shown while a player reads
//     either line, and hiding it removes both; neither line tells the GM's own name for the place;
//   * hidden and shown again, a player reads it as one line with its piece, whichever ids the town's list held;
//   * the same where the Update renamed the town too;
//   * an old id that is still one of the pack's places, or that two of its places claim, is no rename: the GM's rows for
//     the places claiming it read as hidden, and what players still see keeps a row of its own that hides it.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { runCommand, type CurrentUser } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import type { Db } from '../../src/core/supabase.ts';
import { undoLatest } from '../../src/core/undo.ts';
import { placeFromPack } from '../../src/modules/expedition/placeFromPack.ts';
import { forgetPackPlaces, loadGroupPlaces, loadReadablePlaceEntry, loadPackPlaces, setPlace, showPiece } from '../../src/modules/expedition/placePlay.ts';
import { placesInTown } from '../../src/modules/expedition/placeTree.ts';
import { startExpedition } from '../../src/modules/expedition/play.ts';
import { entryOf, leftoversOf, packTownPlaces } from '../../src/modules/expedition/town.ts';
import { showTownPiece } from '../../src/modules/expedition/townParts.ts';
import { showTownPlace } from '../../src/modules/expedition/townPlaces.ts';
import { attachPack } from '../../src/modules/library/campaignPacks.ts';
import { importPack, updatePack } from '../../src/modules/library/library.ts';
import { readPackJson } from '../../src/modules/library/packFile.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

let world: World;
const registry = createAppRegistry();
const asDb = (person: Person) => person.db as unknown as Db;
const gmUser = async () => (await loadCurrentUser(asDb(world.gm))) as CurrentUser;
async function ok<I, T, O>(command: Parameters<typeof runCommand<I, T, O>>[3], input: I): Promise<O> {
  const done = await runCommand(registry, asDb(world.gm), await gmUser(), command, input);
  if (!done.ok) throw new Error(done.message);
  return done.value;
}

type Json = Record<string, unknown>;
const GM_NAME = 'The Lantern Chapel of Saint Gloam';

/** Reedmouth with its chapel; after the Update the chapel's id is `chapel-now`, its old one in `replaces`; `town`: the town's too. */
const reedPack = (renamed: boolean, town = false) => {
  const townId = town ? 'reedmouth-now' : 'reedmouth';
  const read = readPackJson(
    JSON.stringify({
      format: 'tabletop-pack',
      formatVersion: 3,
      meta: { name: 'The Reed Marches', version: renamed ? '0.2' : '0.1', kind: 'adventure' },
      locations: [
        { id: townId, ...(town ? { replaces: ['reedmouth'] } : {}), name: 'Reedmouth', type: 'site', settlement: { size: 'small town' }, playerView: { text: 'Smoke over reed roofs.' } },
        { id: renamed ? 'chapel-now' : 'chapel', ...(renamed ? { replaces: ['chapel'] } : {}), name: GM_NAME, type: 'area', key: '1', parentId: townId, playerView: { name: 'A small chapel', text: 'Squat grey stone.' } },
      ],
    }),
  );
  if (!read.ok) throw new Error(read.message);
  return read.pack;
};

let packId = '';
let campaignId = '';
let tripId = '';

const visit = async () => (await loadGroupPlaces(asDb(world.gm), campaignId, tripId))!.get(1)!;
/** The GM's list as the town's card builds it: its own rows, then those "Still shown from before". */
async function gmList() {
  forgetPackPlaces();
  const town = (await visit()).place!;
  const own = packTownPlaces(placesInTown((await loadPackPlaces(asDb(world.gm), campaignId))!, packId, town.pack!.entryId), new Set(), new Map());
  const before = leftoversOf(town.town, own, null);
  return { town, own, before, says: [...own, ...before].map((p) => [p.key, entryOf(town.town, p).shown]) };
}
async function flip(key: string, shown: boolean) {
  const { town, own, before } = await gmList();
  await ok(showTownPlace, { campaignId, place: town, entry: [...own, ...before].find((p) => p.key === key)!, shown });
}
const hide = (key: string) => flip(key, false);
const playerReads = async (read: 'scene_town' | 'scene_town_pieces') => must(await world.playerA.db.rpc(read, { campaign: campaignId })) as Json[];
const playerLines = async () => (await playerReads('scene_town')).map((r) => [r.entry_key, r.name]);
const setList = async (town: Json) => must(await world.admin.from('places').update({ town: town as never }).eq('campaign_id', campaignId).eq('pack_entry_id', 'reedmouth').select('id'));
const shownEntry = { name: GM_NAME, kind: 'other', shown: true, open: true };

beforeAll(async () => {
  world = await buildWorld();
  packId = await ok(importPack, { pack: reedPack(false) });
  campaignId = must(await world.admin.from('campaigns').insert({ name: 'The Reed Marches', created_by: world.gm.id }).select('id').single()).id as string;
  must(
    await world.admin
      .from('members')
      .insert([
        { campaign_id: campaignId, user_id: world.gm.id, base_role: 'gm' },
        { campaign_id: campaignId, user_id: world.playerA.id, base_role: 'player' },
      ])
      .select(),
  );
  must(
    await world.admin
      .from('actors')
      .insert({ campaign_id: campaignId, kind: 'pc', name: 'Odo the Reedcutter', owner_type: 'user', owner_user_id: world.playerA.id, approval: 'approved', status: 'active', level: 1 })
      .select(),
  );
  await ok(attachPack, { campaignId, packId });
  tripId = (await ok(startExpedition, { campaignId, mode: 'dungeon' })).id;
  // The party in Reedmouth, the town shown; the chapel shown, with its description.
  const town = (await loadReadablePlaceEntry(asDb(world.gm), packId, 'reedmouth'))!;
  await ok(setPlace, { campaignId, group: 1, name: '', packEntry: { packId, packEntryId: 'reedmouth', name: town.name, data: town.data } });
  const here = await visit();
  await ok(showPiece, { campaignId, row: here, piece: here.pieces[0]! });
  await ok(placeFromPack, { campaignId, entry: (await loadReadablePlaceEntry(asDb(world.gm), packId, 'chapel'))! });
  const { town: place, own } = await gmList();
  await ok(showTownPlace, { campaignId, place, entry: own[0]!, shown: true });
  const chapel = must(await world.admin.from('places').select('id').eq('campaign_id', campaignId).eq('pack_entry_id', 'chapel').single()).id as string;
  const piece = must(await world.admin.from('place_pieces').select('id').eq('place_id', chapel).eq('kind', 'description').single()).id as string;
  await ok(showTownPiece, { campaignId, visitId: here.id, pieceId: piece });
  expect(await playerLines()).toEqual([['place:chapel', 'A small chapel']]);
  expect(await playerReads('scene_town_pieces')).toHaveLength(1);
  await ok(updatePack, { packId, ownerUserId: world.gm.id, pack: reedPack(true) });
}, 300_000);

beforeEach(async () => {
  await setList({ 'place:chapel': shownEntry });
});

afterAll(async () => {
  await world.admin.from('packs').delete().eq('owner_user_id', world.gm.id).is('campaign_id', null);
  await tearDownWorld(world);
}, 60_000);

describe('a place in town shown before an Update renamed it (#533)', () => {
  // Purpose: the GM's own row for the place says shown, as players see it, with no second row beside it; hidden there, the
  // player is sent neither its line nor its piece; Undo sends both again.
  it('reads as shown on the GM’s list and can be hidden, and players then no longer see it', async () => {
    expect((await gmList()).says).toEqual([['place:chapel-now', true]]);
    await hide('place:chapel-now');
    expect((await gmList()).says).toEqual([['place:chapel-now', false]]);
    expect(await playerLines()).toEqual([]);
    expect(await playerReads('scene_town_pieces')).toEqual([]);
    expect((await undoLatest(registry, asDb(world.gm), await gmUser(), campaignId, showTownPlace.name, null)).kind).toBe('undone');
    expect(await playerLines()).toEqual([['place:chapel', 'A small chapel']]);
    expect(await playerReads('scene_town_pieces')).toHaveLength(1);
  });

  // Purpose: the list holds the place under both ids (the GM tapped its row after the rename, before this fix). Whichever
  // a player reads, the GM's one row says shown, and hiding it leaves the player no line and no piece; never the GM's name.
  it('is hidden under its old id and its new one at once', async () => {
    for (const newShown of [true, false]) {
      await setList({ 'place:chapel': shownEntry, 'place:chapel-now': { ...shownEntry, shown: newShown } });
      const lines = await playerLines();
      expect(lines).toHaveLength(newShown ? 2 : 1);
      expect(JSON.stringify(lines)).not.toContain('Saint Gloam');
      expect((await gmList()).says).toEqual([['place:chapel-now', true]]);
      await hide('place:chapel-now');
      expect(await playerLines()).toEqual([]);
      expect(await playerReads('scene_town_pieces')).toEqual([]);
    }
  });

  // Purpose: the place was made, and its piece shown, before the rename. Hidden and shown again, players read one line and the
  // piece again, whether the town's list held it under both ids, its new one alone, or (never touched) neither.
  it.each<[string, Json]>([
    ['both ids', { 'place:chapel': shownEntry, 'place:chapel-now': shownEntry }],
    ['its new id alone', { 'place:chapel-now': shownEntry }],
    ['neither id', {}],
  ])('comes back with its piece when shown again, the list holding %s', async (_, list) => {
    await setList(list);
    if (Object.keys(list).length > 0) await hide('place:chapel-now');
    expect(await playerLines()).toEqual([]);
    await flip('place:chapel-now', true);
    expect(await playerLines()).toEqual([['place:chapel', 'A small chapel']]);
    expect(await playerReads('scene_town_pieces')).toHaveLength(1);
  });

  // Purpose: an old id that is still one of the pack's places, or that two places claim, is no rename: the place claiming it
  // is not said to be shown, and the GM still has a row that hides what players see.
  it.each<[string, Json]>([
    ['is still one of the pack’s places', { pack_entry_id: 'chapel', data: { parentId: 'reedmouth', key: '2' } }],
    ['is claimed by two places', { pack_entry_id: 'chapel-copy', data: { parentId: 'reedmouth', key: '2', replaces: ['chapel'] } }],
  ])('reads no rename where the old id %s', async (_, clash) => {
    const added = must(await world.admin.from('library_entries').insert({ pack_id: packId, kind: 'location', name: 'Another chapel', ...clash } as never).select('id').single());
    try {
      const { says } = await gmList();
      expect(says).toContainEqual(['place:chapel-now', false]);
      expect(says.filter(([, shown]) => shown)).toEqual([['place:chapel', true]]);
      await hide('place:chapel');
      expect(await playerLines()).toEqual([]);
    } finally {
      must(await world.admin.from('library_entries').delete().eq('id', added.id as string).select('id'));
    }
  });

  // Purpose: the same where the Update renamed the town as well: the place is still on the town's own list, shown, and hiding
  // it leaves the player nothing of it. Last, as it updates the pack again.
  it('reads as shown and can be hidden where the town was renamed too', async () => {
    await ok(updatePack, { packId, ownerUserId: world.gm.id, pack: reedPack(true, true) });
    expect(await playerLines()).toEqual([['place:chapel', 'A small chapel']]);
    expect((await gmList()).says).toEqual([['place:chapel-now', true]]);
    await hide('place:chapel-now');
    expect(await playerLines()).toEqual([]);
    expect(await playerReads('scene_town_pieces')).toEqual([]);
  });
});
