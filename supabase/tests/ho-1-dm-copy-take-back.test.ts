// HO-1 (dungeon-maps fix round; review of PR 972, finding 1 c to f; hard rule 5): a take-back hides the players' copy
// of a level's picture at once, in the database (supabase/migrations/20261218100000_ho1_dm_copy_take_back.sql). TEST
// project or CI's local database; invented places, squares and people. What it checks, in plain words:
//   * an Undo of a move, a reveal hidden, a reveal undone, a grid replaced and a copy untied from its grid each take
//     the copy away from players at once: they can no longer sign a link to its file, and their read of the level
//     gives no copy and says it is held back;
//   * the GM's device sending the copy again (map.sendView) shows it again, but never a replaced grid's copy;
//   * a move that only adds squares leaves the copy shown;
//   * the hiding and the sending write no log line of their own, and an Undo after them still works.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { runCommand, type CurrentUser } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import { assetPath, FILES_BUCKET } from '../../src/core/files.ts';
import type { Db } from '../../src/core/supabase.ts';
import { undoChange } from '../../src/core/undo.ts';
import { addLevelGrid, hideGridReveal, loadLevelForPlayers, placeParty, revealGrid, sendLevelView, setLevelView, stepParty } from '../../src/modules/expedition/dungeonMaps.ts';
import { asOfGrid, loadTakeBacks } from '../../src/modules/expedition/takeBacks.ts';
import { loadGroupPlaces } from '../../src/modules/expedition/placePlay.ts';
import { startExpedition } from '../../src/modules/expedition/play.ts';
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

/** A fresh campaign: the GM and Player A with Wenna Rook, an expedition at the Reed Stair, and its map's GM copy. */
async function freshTable() {
  const campaign = must(await world.admin.from('campaigns').insert({ name: 'The Saltmere Road', created_by: world.gm.id }).select().single());
  const campaignId = campaign.id as string;
  must(
    await world.admin
      .from('members')
      .insert([
        { campaign_id: campaignId, user_id: world.gm.id, base_role: 'gm' },
        { campaign_id: campaignId, user_id: world.playerA.id, base_role: 'player' },
      ])
      .select(),
  );
  must(await world.admin.from('actors').insert({ campaign_id: campaignId, kind: 'pc', name: 'Wenna Rook', owner_type: 'user', owner_user_id: world.playerA.id, approval: 'approved', status: 'active', level: 1 }).select());
  const trip = (await ok(as(world.gm, startExpedition, { campaignId, mode: 'dungeon', place: 'The Reed Stair' }))).id;
  const placeId = (await loadGroupPlaces(asDb(world.gm), campaignId, trip))!.get(1)!.placeId!;
  const map = await gmMap(campaignId, 'The Reed Stair plan');
  must(await world.admin.from('places').update({ map_asset_id: map }).eq('id', placeId).select());
  return { campaignId, placeId, map };
}
type Table = Awaited<ReturnType<typeof freshTable>>;

const gmMap = async (campaignId: string, name: string) =>
  must(await world.admin.from('assets').insert({ campaign_id: campaignId, kind: 'map', name, visibility: 'gm' }).select('id').single()).id as string;
const keepGrid = (t: Table, assetId = t.map) =>
  ok(as(world.gm, addLevelGrid, { campaignId: t.campaignId, placeId: t.placeId, assetId, width: 10, height: 8, feet: 5, pixels: 70, walls: [], doors: [] }));
const picture = () => new Blob(['the fogged plan'], { type: 'image/png' });

/** The take-backs counted on a grid, read by the GM's device before it paints (#1925). */
const asOf = async (t: Table, gridId: string) => asOfGrid(await loadTakeBacks(asDb(world.gm), t.campaignId), gridId);
/**
 * The GM's device sends a level's first copy and ties it to the party, as the big map does; gives back its asset. Since
 * HO-2 a copy is a group's (here the party's, group 1), and shown is visibility `users`.
 */
async function firstCopy(t: Table, gridId: string): Promise<string> {
  const now = await asOf(t, gridId);
  const view = await ok(as(world.gm, sendLevelView, { campaignId: t.campaignId, gridId, viewAssetId: null, asOf: now, name: 'The players’ map', image: picture() }));
  await ok(as(world.gm, setLevelView, { campaignId: t.campaignId, gridId, group: 1, assetId: view, asOf: now }));
  return view;
}
/** Shown to players: `users` since HO-2 (the group it is tied to reads it). */
const SHOWN = 'users';
/** The GM's device sends the copy again, from a fresh read: a new asset in the tied one's place (#1925). */
const sendAgain = async (t: Table, gridId: string, view: string) =>
  as(world.gm, sendLevelView, { campaignId: t.campaignId, gridId, viewAssetId: view, asOf: await asOf(t, gridId), name: 'The players’ map', image: picture() });

/** Whether Player A can sign a link to the copy's file. */
async function playerSigns(t: Table, view: string): Promise<boolean> {
  const link = await world.playerA.db.storage.from(FILES_BUCKET).createSignedUrls([assetPath(t.campaignId, view)], 60);
  return (link.data ?? []).every((l) => !!l.signedUrl && !l.error) && (link.data ?? []).length === 1;
}
const visibilityOf = async (view: string) => must(await world.admin.from('assets').select('visibility').eq('id', view).single()).visibility as string;
const madeEvent = async (table: string, id: string) =>
  must(await world.admin.from('events').select('id').eq('target_table', table).eq('target_id', id).is('before', null).is('reverts_event_id', null).single()).id as string;
const changeEvent = async (table: string, id: string) =>
  must(await world.admin.from('events').select('id').eq('target_table', table).eq('target_id', id).not('before', 'is', null).is('reverts_event_id', null).order('seq', { ascending: false }).limit(1))[0]!.id as string;
const undo = (campaignId: string, eventId: string) => ok(as(world.gm, undoChange, { campaignId, eventId, authorUserId: world.gm.id }));
const assetLines = async (campaignId: string) => must(await world.admin.from('events').select('id').eq('campaign_id', campaignId).eq('target_table', 'assets')).length;

beforeAll(async () => {
  world = await buildWorld();
}, 300_000);

afterAll(async () => {
  await tearDownWorld(world);
}, 60_000);

describe("a take-back holds the players' copy back (HO-1, hard rule 5)", () => {
  it('an Undo of a move takes the copy away at once; sent again, players read it again', async () => {
    // Purpose: finding 1 c-e: a player who can sign a link to the copy can't once the GM undoes a move on that grid
    // (from anywhere, with no map open), until the GM's device sends a fresh copy.
    const t = await freshTable();
    const grid = (await keepGrid(t)).id;
    await ok(as(world.gm, placeParty, { campaignId: t.campaignId, group: 1, gridId: grid, at: [1, 1] as const }));
    const step = await ok(as(world.gm, stepParty, { campaignId: t.campaignId, group: 1, gridId: grid, path: [[2, 1], [3, 1]] as const }));
    const view = await firstCopy(t, grid);
    expect(await playerSigns(t, view)).toBe(true);
    await undo(t.campaignId, await madeEvent('grid_moves', step.id));
    expect(await visibilityOf(view)).toBe('gm');
    expect(await playerSigns(t, view)).toBe(false);
    expect(await loadLevelForPlayers(asDb(world.playerA), grid)).toMatchObject({ viewAssetId: null, held: true, squares: [[1, 1]] });
    // A player's own read of the asset row finds nothing either.
    expect(must(await world.playerA.db.from('assets').select('id').eq('id', view))).toEqual([]);
    const next = await ok(sendAgain(t, grid, view));
    expect(await visibilityOf(next)).toBe(SHOWN);
    expect([await playerSigns(t, next), await playerSigns(t, view)]).toEqual([true, false]);
    expect(await loadLevelForPlayers(asDb(world.playerA), grid)).toMatchObject({ viewAssetId: next, held: false });
  });

  it('a reveal hidden again, and a reveal undone, each take the copy away', async () => {
    // Purpose: the other shrinks of what players see on a grid: map.hide, and the Undo of map.reveal.
    const t = await freshTable();
    const grid = (await keepGrid(t)).id;
    await ok(as(world.gm, placeParty, { campaignId: t.campaignId, group: 1, gridId: grid, at: [1, 1] as const }));
    const shown = await ok(as(world.gm, revealGrid, { campaignId: t.campaignId, gridId: grid, label: '9. The Bone Larder', squares: [[9, 7]] as const }));
    const view = await firstCopy(t, grid);
    await ok(as(world.gm, hideGridReveal, { campaignId: t.campaignId, revealId: shown.id }));
    expect(await playerSigns(t, view)).toBe(false);
    const next = await ok(sendAgain(t, grid, view));
    expect(await playerSigns(t, next)).toBe(true);
    const again = await ok(as(world.gm, revealGrid, { campaignId: t.campaignId, gridId: grid, label: '9. The Bone Larder', squares: [[9, 7]] as const }));
    expect(await playerSigns(t, next)).toBe(true);
    await undo(t.campaignId, await madeEvent('grid_reveals', again.id));
    expect(await visibilityOf(next)).toBe('gm');
    expect(await playerSigns(t, next)).toBe(false);
  });

  it("a grid replaced keeps the old grid's copy the GM's while replaced; a copy untied from its grid goes too", async () => {
    // Purpose: finding 1 f: nothing hid a replaced grid's copy. Now it goes to `gm` and can't be sent again while the
    // grid is replaced; a copy untied from its grid (the tie's Undo) goes too. The old grid put back by an Undo keeps
    // its copy held until the GM's device sends it again.
    const t = await freshTable();
    const first = (await keepGrid(t)).id;
    await ok(as(world.gm, placeParty, { campaignId: t.campaignId, group: 1, gridId: first, at: [1, 1] as const }));
    const oldView = await firstCopy(t, first);
    const second = (await keepGrid(t, await gmMap(t.campaignId, 'A redrawn plan'))).id;
    expect(await visibilityOf(oldView)).toBe('gm');
    expect(await playerSigns(t, oldView)).toBe(false);
    expect((await sendAgain(t, first, oldView)).ok).toBe(false);
    expect(await visibilityOf(oldView)).toBe('gm');
    await ok(as(world.gm, placeParty, { campaignId: t.campaignId, group: 1, gridId: second, at: [2, 2] as const }));
    const newView = await firstCopy(t, second);
    expect(await playerSigns(t, newView)).toBe(true);
    // Undo of the new grid's tie: its copy, no group's now, goes (since HO-2 the tie is the group's row).
    const tie = must(await world.admin.from('level_grid_views').select('id').eq('grid_id', second).single()).id as string;
    await undo(t.campaignId, await madeEvent('level_grid_views', tie));
    expect(await visibilityOf(newView)).toBe('gm');
    expect(await playerSigns(t, newView)).toBe(false);
    // Undo of the new grid: the old grid is back, its copy still held until the GM's device sends it again.
    await undo(t.campaignId, await madeEvent('level_grids', second));
    expect(await visibilityOf(oldView)).toBe('gm');
    expect(await playerSigns(t, await ok(sendAgain(t, first, oldView)))).toBe(true);
  });

  it('a move that adds squares does not take the copy away', async () => {
    // Purpose: only a shrink holds the copy back; the party walking on leaves it shown (the device sends the growth).
    const t = await freshTable();
    const grid = (await keepGrid(t)).id;
    await ok(as(world.gm, placeParty, { campaignId: t.campaignId, group: 1, gridId: grid, at: [1, 1] as const }));
    const view = await firstCopy(t, grid);
    await ok(as(world.gm, stepParty, { campaignId: t.campaignId, group: 1, gridId: grid, path: [[2, 1]] as const }));
    await ok(as(world.gm, revealGrid, { campaignId: t.campaignId, gridId: grid, label: '', squares: [[9, 7]] as const }));
    expect(await visibilityOf(view)).toBe(SHOWN);
    expect(await playerSigns(t, view)).toBe(true);
  });

  it('the hiding and the sending write no log line of their own, and Undo of the hide still works after a send', async () => {
    // Purpose: the change that held the copy back is logged, not the copy's own change; so the Undo of a Hide again,
    // after the copy was sent again, is not refused as "changed since" and leaves the copy shown.
    const t = await freshTable();
    const grid = (await keepGrid(t)).id;
    await ok(as(world.gm, placeParty, { campaignId: t.campaignId, group: 1, gridId: grid, at: [1, 1] as const }));
    const shown = await ok(as(world.gm, revealGrid, { campaignId: t.campaignId, gridId: grid, label: '9. The Bone Larder', squares: [[9, 7]] as const }));
    const view = await firstCopy(t, grid);
    const lines = await assetLines(t.campaignId);
    await ok(as(world.gm, hideGridReveal, { campaignId: t.campaignId, revealId: shown.id }));
    const next = await ok(sendAgain(t, grid, view));
    expect(await assetLines(t.campaignId)).toBe(lines);
    await undo(t.campaignId, await changeEvent('grid_reveals', shown.id));
    expect(await visibilityOf(next)).toBe(SHOWN);
    expect((await loadLevelForPlayers(asDb(world.playerA), grid))?.squares).toEqual([[1, 1], [9, 7]]);
  });

  it("only the GM sends the copy again, and only in the place of the grid's own tied copy", async () => {
    // Purpose: public.send_level_view is the GM's alone and shows a new copy only in the place of the grid's tied one.
    const t = await freshTable();
    const grid = (await keepGrid(t)).id;
    await ok(as(world.gm, placeParty, { campaignId: t.campaignId, group: 1, gridId: grid, at: [1, 1] as const }));
    const view = await firstCopy(t, grid);
    const step = await ok(as(world.gm, stepParty, { campaignId: t.campaignId, group: 1, gridId: grid, path: [[2, 1]] as const }));
    await undo(t.campaignId, await madeEvent('grid_moves', step.id));
    const other = must(await world.gm.db.from('assets').insert({ campaign_id: t.campaignId, kind: 'mapView', name: 'Another copy', visibility: 'gm' }).select('id').single()).id as string;
    const loose = must(await world.gm.db.from('assets').insert({ campaign_id: t.campaignId, kind: 'mapView', name: 'A third copy', visibility: 'gm' }).select('id').single()).id as string;
    const now = await asOf(t, grid);
    expect((await world.playerA.db.rpc('send_level_view', { grid, replaces: view, asset: other, as_of: now })).error?.code).toBe('42501');
    // In the place of a copy the grid is not tied to; and the tied copy itself, or the original, as the new one.
    expect((await world.gm.db.rpc('send_level_view', { grid, replaces: loose, asset: other, as_of: now })).error?.code).toBe('GR409');
    expect((await world.gm.db.rpc('send_level_view', { grid, replaces: view, asset: view, as_of: now })).error).not.toBeNull();
    expect((await world.gm.db.rpc('send_level_view', { grid, replaces: view, asset: t.map, as_of: now })).error).not.toBeNull();
    expect(await visibilityOf(other)).toBe('gm');
    expect(await visibilityOf(view)).toBe('gm');
  });
});
