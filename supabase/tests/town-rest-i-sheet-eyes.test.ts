// Loop 5b piece I (TC5), the eyes on a place's sheet: what the database sends and refuses when the GM's sheet shows a
// part of a place in town (docs/specs/town-rest.md "Piece I", seam 2; tr-1, ge-1; tri-2, tri-4,
// docs/design/rulings/town-rest-i-2026-11-30.md). No migration: the sheet uses the built commands, through
// `showTownPart` (src/modules/expedition/townPartShow.ts), exactly as the screen does. Tests on what the database sends,
// never on a screen. TEST project only; invented names. Written by a cloud builder with no database: CI's database job
// and the PC run it.
//
// The built cases of tr-1 are not repeated (dec-3-w4b-w4c-place-in-town.test.ts): only shown pieces reach a player;
// nothing once the group leaves the town; nothing of a place two levels down; only the visit's group. New here: a
// place made by `make_place_from_pack` (the sheet's first tap on a place nobody touched) and then shown through
// `show_town_place_piece`, its row and the town shown in the same tap, and that tap's Undo.
//
// The world: a region pack with the town of Gullwick (a settlement), two places one level under it (the Tide Chapel and
// the Net Loft) and the chapel's crypt (two levels down). The GM picks the town and starts there; Moss splits off into
// group 2. Nothing is shown before the tests.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { runCommand, type CurrentUser } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import type { Db } from '../../src/core/supabase.ts';
import { chooseGroup } from '../../src/modules/expedition/groupPlay.ts';
import { placeFromPack } from '../../src/modules/expedition/placeFromPack.ts';
import { loadGroupPlaces, loadReadablePlaceEntry, type GroupPlace } from '../../src/modules/expedition/placePlay.ts';
import { startExpedition } from '../../src/modules/expedition/play.ts';
import type { TownPlace } from '../../src/modules/expedition/town.ts';
import { showTownPart, undoTownPart } from '../../src/modules/expedition/townPartShow.ts';
import { showTownPiece } from '../../src/modules/expedition/townParts.ts';
import { loadTownPartsShown, loadTownPlaceWords } from '../../src/modules/expedition/townPlaceSheet.ts';
import { attachPack, loadCampaignEntries } from '../../src/modules/library/campaignPacks.ts';
import { importPack } from '../../src/modules/library/library.ts';
import { readPackJson } from '../../src/modules/library/packFile.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

let world: World;
const registry = createAppRegistry();
const asDb = (person: Person) => person.db as unknown as Db;
const userOf = async (person: Person) => (await loadCurrentUser(asDb(person))) as CurrentUser;
async function as<I, T, O>(person: Person, command: Parameters<typeof runCommand<I, T, O>>[3], input: I) {
  return runCommand(registry, asDb(person), await userOf(person), command, input);
}
async function ok<T>(result: Promise<{ ok: true; value: T } | { ok: false; message: string }>): Promise<T> {
  const done = await result;
  if (!done.ok) throw new Error(done.message);
  return done.value;
}

const TOWN_DESCRIPTION = 'Gulls over tarred nets and a crooked jetty.';
const CHAPEL_DESCRIPTION = 'A chapel of driftwood, its bell hung from a mast.';
const CHAPEL_PART = 'Tallow drips into a saucer of sand.';
const LOFT_DESCRIPTION = 'Nets hung to dry from every rafter.';
const CRYPT_DESCRIPTION = 'Salt crusts the old reeves’ niches.';

/** An invented region pack: a harbour town, two places in it, and a crypt under the chapel. */
const harbourPack = () => {
  const read = readPackJson(
    JSON.stringify({
      format: 'tabletop-pack',
      formatVersion: 2,
      meta: { name: 'Gull Coast eyes', version: '0.1', kind: 'homebrew' },
      locations: [
        { id: 'gullwick', name: 'Gullwick', type: 'site', settlement: { size: 'town', population: 300 }, playerView: { name: 'A fishing harbour', text: TOWN_DESCRIPTION } },
        { id: 'tide-chapel', name: 'The Tide Chapel', type: 'area', parentId: 'gullwick', key: '1', playerView: { text: CHAPEL_DESCRIPTION, aspects: [{ lead: 'The saucer', text: CHAPEL_PART }] } },
        { id: 'net-loft', name: 'The Net Loft', type: 'area', parentId: 'gullwick', key: '2', playerView: { text: LOFT_DESCRIPTION } },
        { id: 'chapel-crypt', name: 'The crypt', type: 'area', parentId: 'tide-chapel', key: '1a', playerView: { text: CRYPT_DESCRIPTION } },
      ],
    }),
  );
  if (!read.ok) throw new Error(read.message);
  return read.pack;
};

let campaignId = '';
let packId = '';
let tripId = '';

const visitNow = async (): Promise<GroupPlace> => (await loadGroupPlaces(asDb(world.gm), campaignId, tripId))!.get(1)!;
const entryOf = (id: string, name: string, key: string): TownPlace => ({ key: `place:${id}`, name, group: 'other', words: '', note: '', mapNumber: key });
type Row = Record<string, unknown>;
const bodies = async (person: Person) => (must(await person.db.rpc('scene_town_pieces', { campaign: campaignId })) as Row[]).map((r) => r.body);

/** The sheet's tap on the first part of a place in town, as GmTownParts makes it. */
async function tap(id: string, name: string, key: string, index = 0) {
  const visit = await visitNow();
  const description = visit.pieces.find((p) => p.kind === 'description') ?? null;
  const words = await loadTownPlaceWords(asDb(world.gm), campaignId, packId, id, visit.id);
  return showTownPart(registry, asDb(world.gm), await userOf(world.gm), {
    campaignId,
    town: visit.place!,
    visitId: visit.id,
    entry: entryOf(id, name, key),
    packId,
    pieceId: words!.pieces[index]!.id,
    index,
    townShown: visit.pieces.some((p) => p.shown),
    townDescriptionId: description?.id ?? null,
  });
}

beforeAll(async () => {
  world = await buildWorld();
  must(await world.admin.from('members').insert({ campaign_id: world.otherCampaignId, user_id: world.newcomer.id, base_role: 'player' }).select());
  campaignId = must(await world.admin.from('campaigns').insert({ name: 'The Gull Coast eyes', created_by: world.gm.id }).select().single()).id as string;
  must(
    await world.admin
      .from('members')
      .insert([
        { campaign_id: campaignId, user_id: world.gm.id, base_role: 'gm' },
        { campaign_id: campaignId, user_id: world.playerA.id, base_role: 'player' },
        { campaign_id: campaignId, user_id: world.playerB.id, base_role: 'player' },
      ])
      .select(),
  );
  const pc = (name: string, owner: Person) => ({ campaign_id: campaignId, kind: 'pc', name, owner_type: 'user', owner_user_id: owner.id, approval: 'approved', status: 'active', level: 1 });
  const [, moss] = must(await world.admin.from('actors').insert([pc('Reed the Ferrywarden', world.playerA), pc('Moss of the Bog Lights', world.playerB)]).select('id')) as { id: string }[];
  packId = await ok(as(world.gm, importPack, { pack: harbourPack() }));
  await ok(as(world.gm, attachPack, { campaignId, packId }));
  const entry = ((await loadCampaignEntries(asDb(world.gm), campaignId)) ?? []).find((e) => e.kind === 'location' && e.packEntryId === 'gullwick');
  if (!entry) throw new Error('no entry gullwick');
  const town = await ok(as(world.gm, placeFromPack, { campaignId, entry }));
  tripId = (await ok(as(world.gm, startExpedition, { campaignId, mode: 'dungeon', placeId: town.id }))).id;
  await ok(as(world.playerB, chooseGroup, { character: { id: moss!.id, campaignId, ownerUserId: world.playerB.id }, group: null }));
}, 300_000);

afterAll(async () => {
  await world.admin.from('packs').delete().eq('owner_user_id', world.gm.id).is('campaign_id', null);
  await tearDownWorld(world);
}, 60_000);

describe('piece I: a place made from its pack, then shown by the sheet’s eye (tr-1; tri-2, tri-4)', () => {
  // Purpose: why the sheet shows the row first. A place made from the pack whose key the town's list does not hold yet
  // is refused by show_town_place_piece, and nothing reaches a player.
  it('refuses a part of a place the town’s list does not hold yet', async () => {
    const loft = await loadReadablePlaceEntry(asDb(world.gm), packId, 'net-loft');
    const made = await ok(as(world.gm, placeFromPack, { campaignId, entry: loft! }));
    const piece = must(await world.admin.from('place_pieces').select('id').eq('place_id', made.id).eq('kind', 'description').single()).id as string;
    const done = await as(world.gm, showTownPiece, { campaignId, visitId: (await visitNow()).id, pieceId: piece });
    expect(done.ok).toBe(false);
    if (!done.ok) expect(done.message).toBe("That piece isn't in a place in this town any more.");
    expect(await bodies(world.playerA)).toEqual([]);
  });

  // Purpose (tri-2, tri-4): the first tap on a place nobody touched shows the town, the row and the part in one tap;
  // the place is made by make_place_from_pack under the town (its parent the town's entry); group 1's player reads that
  // part alone; group 2, an outsider and another campaign's player read nothing; the GM's eyes read it shown.
  it('shows a part of a place made from its pack: to the visit’s group alone', async () => {
    const done = await tap('tide-chapel', 'The Tide Chapel', '1');
    expect(done).toEqual({ ok: true, rowOpened: true, withTown: true, pieceId: expect.any(String), part: { table: 'town_piece_shows', id: expect.any(String) }, row: { table: 'places', id: expect.any(String) }, place: entryOf('tide-chapel', 'The Tide Chapel', '1') });
    const chapel = must(await world.admin.from('places').select('id, pack_parent_id').eq('campaign_id', campaignId).eq('pack_entry_id', 'tide-chapel').eq('undone', false));
    expect(chapel.map((p) => p.pack_parent_id)).toEqual(['gullwick']);
    expect(await bodies(world.playerA)).toEqual([CHAPEL_DESCRIPTION]);
    expect(await bodies(world.playerB)).toEqual([]);
    expect(await bodies(world.outsider)).toEqual([]);
    expect(await bodies(world.newcomer)).toEqual([]);
    const shown = await loadTownPartsShown(asDb(world.gm), (await visitNow()).id);
    expect(shown?.size).toBe(1);
    // A player's own read of the GM's eyes gives nothing (row-level security).
    expect(await loadTownPartsShown(asDb(world.playerA), (await visitNow()).id)).toEqual(new Set());
  });

  // Purpose (tr-1): a place two levels down, made from its pack, is refused by the same eye, whatever the list holds.
  it('refuses a part of a place two levels down', async () => {
    const crypt = await loadReadablePlaceEntry(asDb(world.gm), packId, 'chapel-crypt');
    const made = await ok(as(world.gm, placeFromPack, { campaignId, entry: crypt! }));
    const piece = must(await world.admin.from('place_pieces').select('id').eq('place_id', made.id).eq('kind', 'description').single()).id as string;
    const done = await as(world.gm, showTownPiece, { campaignId, visitId: (await visitNow()).id, pieceId: piece });
    expect(done.ok).toBe(false);
    expect(await bodies(world.playerA)).not.toContain(CRYPT_DESCRIPTION);
  });

  // Purpose (tri-2): the tap's Undo hides the part and the row again; the player reads nothing of the chapel; the place
  // stays made (only the GM ever sees it).
  it('Undo of the tap hides the part and the row; the place stays made', async () => {
    // The part's own row (#711): the chapel's description, shown on this visit to the town.
    const before = await visitNow();
    const chapel = must(await world.admin.from('places').select('id').eq('campaign_id', campaignId).eq('pack_entry_id', 'tide-chapel').eq('undone', false).single()).id as string;
    const piece = must(await world.admin.from('place_pieces').select('id').eq('place_id', chapel).eq('kind', 'description').single()).id as string;
    const showRow = must(await world.admin.from('town_piece_shows').select('id').eq('group_place_id', before.id).eq('piece_id', piece).eq('undone', false).single()).id as string;
    // The rows the tap's commands answered (FX3-15, #938): the part's show, and the town's row (this tap showed it).
    const shown = { part: { table: 'town_piece_shows' as const, id: showRow }, row: { table: 'places' as const, id: before.place!.id } };
    expect(await undoTownPart(registry, asDb(world.gm), await userOf(world.gm), campaignId, shown)).toBeNull();
    expect(await bodies(world.playerA)).toEqual([]);
    const visit = await visitNow();
    expect((visit.place!.town as Record<string, { shown: boolean }>)['place:tide-chapel']?.shown ?? false).toBe(false);
    expect(must(await world.admin.from('places').select('id').eq('campaign_id', campaignId).eq('pack_entry_id', 'tide-chapel').eq('undone', false))).toHaveLength(1);
  });

  // Purpose: a later tap on a part of the made, shown place is one line: the part read from the campaign's own place.
  it('a later tap shows the next part alone', async () => {
    await tap('tide-chapel', 'The Tide Chapel', '1');
    const done = await tap('tide-chapel', 'The Tide Chapel', '1', 1);
    expect(done).toEqual({ ok: true, rowOpened: false, withTown: false, pieceId: expect.any(String), part: { table: 'town_piece_shows', id: expect.any(String) }, row: null, place: entryOf('tide-chapel', 'The Tide Chapel', '1') });
    expect(await bodies(world.playerA)).toEqual(expect.arrayContaining([CHAPEL_DESCRIPTION, CHAPEL_PART]));
  });
});
