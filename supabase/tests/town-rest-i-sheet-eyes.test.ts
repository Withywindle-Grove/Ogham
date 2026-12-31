// Loop 5b piece I (TC5): what the database sends and refuses when the GM shows a part of a place in town
// (docs/specs/town-rest.md "Piece I", seam 2; tr-1, ge-1; tri-2, tri-4, docs/design/rulings/town-rest-i-2026-11-30.md).
// The old sheet that showed a part in one tap left the app (#2279); its commands and what they stored stay, so the test
// sends them itself, in the order that tap did: the place's row in the town's list, the place made from its pack, the
// part. Tests on what the database sends, never on a screen. Invented names.
//
// The built cases of tr-1 are not repeated (dec-3-w4b-w4c-place-in-town.test.ts): only shown pieces reach a player;
// nothing once the group leaves the town; nothing of a place two levels down; only the visit's group. New here: a
// place made by `make_place_from_pack` (a place nobody touched) and then shown through `show_town_place_piece`, after
// its row and the town were shown, and the Undo of each.
//
// The world: a region pack with the town of Gullwick (a settlement), two places one level under it (the Tide Chapel and
// the Net Loft) and the chapel's crypt (two levels down). The GM picks the town and starts there; Moss splits off into
// group 2. Nothing is shown before the tests.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { runCommand, type CurrentUser } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import type { Db } from '../../src/core/supabase.ts';
import { undoLatest, type ChangeTarget } from '../../src/core/undo.ts';
import { chooseGroup } from '../../src/modules/expedition/groupPlay.ts';
import { placeFromPack } from '../../src/modules/expedition/placeFromPack.ts';
import { loadGroupPlaces, loadReadablePlaceEntry, type GroupPlace } from '../../src/modules/expedition/placePlay.ts';
import { startExpedition } from '../../src/modules/expedition/play.ts';
import { changedPlace, entryOf, type TownPlaceRef } from '../../src/modules/expedition/town.ts';
import { showTownPiece } from '../../src/modules/expedition/townParts.ts';
import { showTownPlace } from '../../src/modules/expedition/townPlaces.ts';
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
/** The first show of a part, for the test of its Undo. */
let first: Shown | null = null;

const visitNow = async (): Promise<GroupPlace> => (await loadGroupPlaces(asDb(world.gm), campaignId, tripId))!.get(1)!;
const CHAPEL: TownPlaceRef = { key: 'place:tide-chapel', name: 'The Tide Chapel', group: 'other' };
type Row = Record<string, unknown>;
const bodies = async (person: Person) => (must(await person.db.rpc('scene_town_pieces', { campaign: campaignId })) as Row[]).map((r) => r.body);
/** The pieces that a person reads as shown on this visit, by the GM's own read. */
const partsShown = async (person: Person) => (must(await person.db.rpc('town_parts_shown', { visit: (await visitNow()).id })) as Row[]).map((r) => String(r.piece_id));

/** What a show of a part did: the town's row when it showed the place in the list, and the part's own show row. */
interface Shown {
  row: ChangeTarget | null;
  withTown: boolean;
  part: ChangeTarget | null;
}

/** The GM shows the part of the chapel with these words, as the old sheet's one tap did: the row, the place, the part. */
async function showPart(body: string): Promise<Shown> {
  const visit = await visitNow();
  const gm = await userOf(world.gm);
  let row: ChangeTarget | null = null;
  let withTown = false;
  if (!entryOf(visit.place!.town, CHAPEL).shown) {
    const opened = await runCommand(registry, asDb(world.gm), gm, showTownPlace, { campaignId, place: visit.place!, entry: CHAPEL, shown: true, visitId: visit.id });
    if (!opened.ok) throw new Error(opened.message);
    row = opened.target ?? null;
    withTown = opened.value.townOpened;
  }
  const made = must(await world.admin.from('places').select('id').eq('campaign_id', campaignId).eq('pack_entry_id', 'tide-chapel').eq('undone', false)) as { id: string }[];
  const chapel = made[0]?.id ?? (await ok(as(world.gm, placeFromPack, { campaignId, entry: (await loadReadablePlaceEntry(asDb(world.gm), packId, 'tide-chapel'))! }))).id;
  const piece = must(await world.admin.from('place_pieces').select('id').eq('place_id', chapel).eq('body', body).eq('undone', false).single()).id as string;
  const shown = await runCommand(registry, asDb(world.gm), gm, showTownPiece, { campaignId, visitId: visit.id, pieceId: piece });
  if (!shown.ok) throw new Error(shown.message);
  return { row, withTown, part: shown.target ?? null };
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

describe('piece I: a place made from its pack, then a part of it shown (tr-1; tri-2, tri-4)', () => {
  // Purpose: why the row is shown first. A place made from the pack whose key the town's list does not hold yet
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

  // Purpose (tri-2, tri-4): on a place nobody touched, the row shows the town with it, then the part shows; the place is
  // made by make_place_from_pack under the town (its parent the town's entry); group 1's player reads that part alone;
  // group 2, an outsider and another campaign's player read nothing; the GM's eyes read it shown.
  it('shows a part of a place made from its pack: to the visit’s group alone', async () => {
    first = await showPart(CHAPEL_DESCRIPTION);
    expect(first).toEqual({ withTown: true, part: { table: 'town_piece_shows', id: expect.any(String) }, row: { table: 'places', id: (await visitNow()).place!.id } });
    const chapel = must(await world.admin.from('places').select('id, pack_parent_id').eq('campaign_id', campaignId).eq('pack_entry_id', 'tide-chapel').eq('undone', false));
    expect(chapel.map((p) => p.pack_parent_id)).toEqual(['gullwick']);
    expect(await bodies(world.playerA)).toEqual([CHAPEL_DESCRIPTION]);
    // The town opened, and none of its own pieces with it (#2098).
    expect((await visitNow()).pieces.map((p) => p.shown)).toEqual([false]);
    expect(await bodies(world.playerB)).toEqual([]);
    expect(await bodies(world.outsider)).toEqual([]);
    expect(await bodies(world.newcomer)).toEqual([]);
    expect(await partsShown(world.gm)).toHaveLength(1);
    // A player's own read of the GM's eyes gives nothing (row-level security).
    expect(await partsShown(world.playerA)).toEqual([]);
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

  // Purpose (tri-2): Undo of the part, then of the row, each on the row its command answered (#711, #938), hides both
  // again; the player reads nothing of the chapel; the place stays made (only the GM ever sees it).
  it('Undo of the part and of the row hides both; the place stays made', async () => {
    const gm = await userOf(world.gm);
    expect(await undoLatest(registry, asDb(world.gm), gm, campaignId, showTownPiece.name, first!.part!)).toMatchObject({ kind: 'undone', result: { ok: true } });
    expect(await undoLatest(registry, asDb(world.gm), gm, campaignId, showTownPlace.name, first!.row!, changedPlace(CHAPEL))).toMatchObject({ kind: 'undone', result: { ok: true } });
    expect(await bodies(world.playerA)).toEqual([]);
    const visit = await visitNow();
    expect((visit.place!.town as Record<string, { shown: boolean }>)['place:tide-chapel']?.shown ?? false).toBe(false);
    expect(must(await world.admin.from('places').select('id').eq('campaign_id', campaignId).eq('pack_entry_id', 'tide-chapel').eq('undone', false))).toHaveLength(1);
  });

  // Purpose: once the place is made and its row shown, a further part is shown by its own command alone.
  it('a later part shows alone', async () => {
    await showPart(CHAPEL_DESCRIPTION);
    expect(await showPart(CHAPEL_PART)).toEqual({ withTown: false, part: { table: 'town_piece_shows', id: expect.any(String) }, row: null });
    expect(await bodies(world.playerA)).toEqual(expect.arrayContaining([CHAPEL_DESCRIPTION, CHAPEL_PART]));
  });
});
