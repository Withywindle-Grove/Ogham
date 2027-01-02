// DM-C (ticket #955): the dungeon maps' database (supabase/migrations/20261211180000_dm_c_955_dungeon_maps.sql;
// docs/specs/dungeon-maps.md, DM3 to DM6 and DM8, Testing Decisions "Seam 2"; sitting B, sb-1 and sb-2). TEST project
// or CI's local database; invented places, squares and people. What it checks, in plain words:
//   * a level's grid is the GM's alone: players read none of its rows, nor the moves' or the reveals'; a map copy with
//     a grid can't be shown to players, and a grid is refused for a copy shown to them (sb-1);
//   * players read a level only once it is known (their group was shown its place, or anything of it is revealed),
//     and then only the explored squares of their own group, the revealed squares, the walls and doors touching one of
//     them (a secret door only as plain wall), their own group's marker, and the players' copy of the picture, never the original;
//   * a move keeps its feet and the clock; Undo of a move removes only what that move explored and puts the marker back;
//   * a reveal and its hiding, with Undo; a new grid replaces the old one, and its Undo puts the old one back;
//   * the caller's path rides the `moveOn` ask: checked against the grid, its feet worked out here; only the caller's
//     player sends it;
//   * the GM's lines alone.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { runCommand, type CurrentUser } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import { assetPath, FILES_BUCKET, forgetFileLinks } from '../../src/core/files.ts';
import type { Db } from '../../src/core/supabase.ts';
import { undoChange } from '../../src/core/undo.ts';
import { toCharacterRef } from '../../src/modules/characters/commands.ts';
import {
  addLevelGrid,
  hideGridReveal,
  loadLevelForPlayers,
  loadLevelsForPlayers,
  placeParty,
  revealGrid,
  setLevelView,
  stepParty,
  type GridDoor,
  type GridWall,
} from '../../src/modules/expedition/dungeonMaps.ts';
import { chooseGroup } from '../../src/modules/expedition/groupPlay.ts';
import { sendDoors } from '../../src/modules/expedition/levelDoors.ts';
import { shareMap } from '../../src/modules/expedition/placeMap.ts';
import { addPiece, loadGroupPlaces, showPiece } from '../../src/modules/expedition/placePlay.ts';
import { startExpedition } from '../../src/modules/expedition/play.ts';
import { setGridFeet } from '../../src/modules/expedition/setGridFeet.ts';
import { readPathAsk } from '../../src/modules/requests/moveOnAsk.ts';
import { loadRequests, sendRequest } from '../../src/modules/requests/requests.ts';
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

// The Reed Stair's level: 10 by 8 squares of 5 ft. Each wall and door names the squares it touches. A wall lies along the
// foot of the first of them, for players are sent a wall by the squares that its line parts (#1590).
const wall = (squares: [number, number][]): GridWall => ({ line: [[squares[0]![0], squares[0]![1]], [squares[0]![0] + 1, squares[0]![1]]], squares });
const foot = (squares: [number, number][]): GridWall => ({ line: [[squares[0]![0], squares[0]![1] + 1], [squares[0]![0] + 1, squares[0]![1] + 1]], squares });
const WALLS: GridWall[] = [
  foot([[2, 0], [2, 1]]), // touches the corridor the party walks
  foot([[6, 6]]), // far off, never seen
  foot([[9, 7]]), // inside the room revealed below
];
const DOORS: GridDoor[] = [
  { ...wall([[3, 1], [4, 1]]), closed: true }, // on the corridor
  { ...wall([[1, 1], [1, 2]]), closed: true, secret: true }, // a secret door beside the start: sent as wall, by its line
  { ...wall([[5, 5]]), closed: false }, // far off
];

/**
 * A fresh campaign: the GM, Player A with Wenna Rook (the caller) and Player B with Tam of the Reeds, an expedition
 * under way at the Reed Stair (its place), and the GM's copy of its map, not shown to players.
 */
async function freshTable() {
  const campaign = must(await world.admin.from('campaigns').insert({ name: 'The Saltmere Road', created_by: world.gm.id }).select().single());
  const campaignId = campaign.id as string;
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
  const made = must(await world.admin.from('actors').insert([pc('Wenna Rook', world.playerA), pc('Tam of the Reeds', world.playerB)]).select());
  const refOf = (name: string) => toCharacterRef(made.find((row) => row.name === name) as Parameters<typeof toCharacterRef>[0]);
  const wenna = refOf('Wenna Rook');
  const tam = refOf('Tam of the Reeds');
  must(await world.admin.from('campaigns').update({ settings: { caller: wenna.id } }).eq('id', campaignId).select());
  const trip = (await ok(as(world.gm, startExpedition, { campaignId, mode: 'dungeon', place: 'The Reed Stair' }))).id;
  const visit = (await loadGroupPlaces(asDb(world.gm), campaignId, trip))!.get(1)!;
  const placeId = visit.placeId!;
  const map = must(await world.admin.from('assets').insert({ campaign_id: campaignId, kind: 'map', name: 'The Reed Stair plan', visibility: 'gm' }).select('id').single()).id as string;
  must(await world.admin.from('places').update({ map_asset_id: map }).eq('id', placeId).select());
  return { campaignId, wenna, tam, trip, placeId, map };
}
type Table = Awaited<ReturnType<typeof freshTable>>;

const keepGrid = (t: Table) => ok(as(world.gm, addLevelGrid, { campaignId: t.campaignId, placeId: t.placeId, assetId: t.map, width: 10, height: 8, feet: 5, pixels: 70, walls: WALLS, doors: DOORS }));
/** The GM's device has looked at the doors of a level of no pack: no way to tie. Players are sent its doors from then on. */
const sendNoWays = (t: Table, gridId: string) => ok(as(world.gm, sendDoors, { campaignId: t.campaignId, gridId, ties: [], ways: {} }));
const madeEvent = async (table: string, id: string) =>
  must(await world.admin.from('events').select('id').eq('target_table', table).eq('target_id', id).is('before', null).is('reverts_event_id', null).single()).id as string;
const changeEvent = async (table: string, id: string) =>
  must(await world.admin.from('events').select('id').eq('target_table', table).eq('target_id', id).not('before', 'is', null).is('reverts_event_id', null).order('seq', { ascending: false }).limit(1))[0]!.id as string;
const undo = (person: Person, campaignId: string, eventId: string) => ok(as(person, undoChange, { campaignId, eventId, authorUserId: person.id }));

beforeAll(async () => {
  world = await buildWorld();
}, 300_000);

afterAll(async () => {
  await tearDownWorld(world);
}, 60_000);

describe("a level's grid (DM3) and its picture (sb-1)", () => {
  it("is the GM's alone: players read no row of the grid, its moves or its reveals", async () => {
    // Purpose: rule 5 by the database: the tables hold every wall, door and square; a player's select finds none.
    const t = await freshTable();
    const grid = (await keepGrid(t)).id;
    await ok(as(world.gm, placeParty, { campaignId: t.campaignId, group: 1, gridId: grid, at: [1, 1] as const }));
    await ok(as(world.gm, revealGrid, { campaignId: t.campaignId, gridId: grid, label: '9. The Bone Larder', squares: [[9, 7]] as const }));
    expect(must(await world.gm.db.from('level_grids').select('id').eq('campaign_id', t.campaignId))).toHaveLength(1);
    for (const person of [world.playerA, world.playerB, world.outsider]) {
      for (const table of ['level_grids', 'grid_moves', 'grid_reveals']) {
        expect(must(await person.db.from(table).select('id').eq('campaign_id', t.campaignId))).toEqual([]);
      }
    }
  });

  it("the original map can't be shown to players while it has a grid, and a shown map can't take a grid", async () => {
    // Purpose: sb-1: players see a level's picture only as its masked copy, never the original.
    const t = await freshTable();
    await keepGrid(t);
    expect((await as(world.gm, shareMap, { campaignId: t.campaignId, assetId: t.map, shown: true })).ok).toBe(false);
    expect(must(await world.admin.from('assets').select('visibility').eq('id', t.map).single()).visibility).toBe('gm');
    const shown = must(await world.admin.from('assets').insert({ campaign_id: t.campaignId, kind: 'map', name: 'A shown chart', visibility: 'all' }).select('id').single()).id as string;
    const refused = await as(world.gm, addLevelGrid, { campaignId: t.campaignId, placeId: t.placeId, assetId: shown, width: 4, height: 4, feet: 5, pixels: 70, walls: [], doors: [] });
    expect(refused.ok).toBe(false);
  });

  it("members read the players' copy, row and file's row, never the original; only a `mapView` copy is tied", async () => {
    // Purpose: sb-1's storage: the GM ties a copy of kind `mapView`, which shows it (#1925); players read it, and the
    // level's read names it; the original map's row stays unread by them.
    const t = await freshTable();
    const grid = (await keepGrid(t)).id;
    await ok(as(world.gm, revealGrid, { campaignId: t.campaignId, gridId: grid, label: '', squares: [[0, 0]] as const }));
    const view = must(await world.gm.db.from('assets').insert({ campaign_id: t.campaignId, kind: 'mapView', name: 'The Reed Stair, as players see it', visibility: 'gm' }).select('id').single()).id as string;
    // The files: the GM uploads both, the copy's before it is tied; once tied, not even the GM writes over it (#1925: a
    // change of the fog sends a copy of its own); a player gets a link to the copy, never to the original, and can't
    // write the copy.
    const file = (assetId: string) => assetPath(t.campaignId, assetId);
    const picture = (words: string) => new Blob([words], { type: 'image/png' });
    expect((await world.gm.db.storage.from(FILES_BUCKET).upload(file(t.map), picture('the whole plan'), { upsert: true })).error).toBeNull();
    expect((await world.gm.db.storage.from(FILES_BUCKET).upload(file(view), picture('the fogged plan'), { upsert: true })).error).toBeNull();
    expect((await as(world.gm, setLevelView, { campaignId: t.campaignId, gridId: grid, group: 1, assetId: t.map, asOf: 0 })).ok).toBe(false);
    const tie = await ok(as(world.gm, setLevelView, { campaignId: t.campaignId, gridId: grid, group: 1, assetId: view, asOf: 0 }));
    expect((await loadLevelForPlayers(asDb(world.playerA), grid))?.viewAssetId).toBe(view);
    expect(must(await world.playerA.db.from('assets').select('id').in('id', [view, t.map]))).toEqual([{ id: view }]);
    expect((await world.gm.db.storage.from(FILES_BUCKET).upload(file(view), picture('the fogged plan, wider'), { upsert: true })).error).not.toBeNull();
    forgetFileLinks();
    const links = await world.playerA.db.storage.from(FILES_BUCKET).createSignedUrls([file(view), file(t.map)], 60);
    expect((links.data ?? []).map((l) => !!l.signedUrl && !l.error)).toEqual([true, false]);
    expect((await world.playerA.db.storage.from(FILES_BUCKET).upload(file(view), picture('scribble'), { upsert: true })).error).not.toBeNull();
    // A player can't make a copy row either.
    expect((await world.playerA.db.from('assets').insert({ campaign_id: t.campaignId, kind: 'mapView', name: 'Forged', visibility: 'all' }).select('id')).error).not.toBeNull();
    // Undo of the tie, from the log: the level has no players' copy again (HO-2: the tie is the group's row).
    await undo(world.gm, t.campaignId, await madeEvent('level_grid_views', tie.id));
    expect((await loadLevelForPlayers(asDb(world.playerA), grid))?.viewAssetId).toBeNull();
  });

  it("Undo can't put a grid back on a map copy players now see", async () => {
    // Purpose: sb-1 holds through Undo: the old grid's copy, shown to players after it was replaced, can't take its
    // grid back.
    const t = await freshTable();
    await keepGrid(t);
    const second = must(await world.admin.from('assets').insert({ campaign_id: t.campaignId, kind: 'map', name: 'A redrawn plan', visibility: 'gm' }).select('id').single()).id as string;
    const replacing = await ok(as(world.gm, addLevelGrid, { campaignId: t.campaignId, placeId: t.placeId, assetId: second, width: 10, height: 8, feet: 5, pixels: 70, walls: [], doors: [] }));
    await ok(as(world.gm, shareMap, { campaignId: t.campaignId, assetId: t.map, shown: true }));
    expect((await as(world.gm, undoChange, { campaignId: t.campaignId, eventId: await madeEvent('level_grids', replacing.id), authorUserId: world.gm.id })).ok).toBe(false);
    expect(must(await world.admin.from('level_grids').select('id').eq('place_id', t.placeId).eq('replaced', false).eq('undone', false)).map((r) => r.id)).toEqual([replacing.id]);
  });

  it('a new grid replaces the old one; its Undo puts the old one back', async () => {
    // Purpose: one live grid a place; nothing erased (hard rule 4): the old grid is marked replaced, then put back.
    const t = await freshTable();
    const first = (await keepGrid(t)).id;
    const second = (await keepGrid(t)).id;
    const live = async () => must(await world.admin.from('level_grids').select('id').eq('place_id', t.placeId).eq('replaced', false).eq('undone', false)).map((r) => r.id);
    expect(await live()).toEqual([second]);
    await undo(world.gm, t.campaignId, await madeEvent('level_grids', second));
    expect(await live()).toEqual([first]);
    expect(must(await world.admin.from('level_grids').select('id').eq('place_id', t.placeId))).toHaveLength(2);
  });

  it('a changed square size is put back from the log, on the same grid', async () => {
    // Purpose: Undo from the log puts back the feet in one square (tsr-34, #2429), and makes no second grid.
    const t = await freshTable();
    const grid = (await keepGrid(t)).id;
    const feet = async () => must(await world.admin.from('level_grids').select('id, feet').eq('place_id', t.placeId));
    await ok(as(world.gm, setGridFeet, { campaignId: t.campaignId, gridId: grid, feet: 10 }));
    expect(await feet()).toEqual([{ id: grid, feet: 10 }]);
    await undo(world.gm, t.campaignId, await changeEvent('level_grids', grid));
    expect(await feet()).toEqual([{ id: grid, feet: 5 }]);
  });
});

describe("the players' map (DM6): nothing outside explored and revealed", () => {
  it('a level is unknown, and reads as nothing, until it is shown, walked or revealed', async () => {
    // Purpose: the players' level list and read send nothing of a level their group hasn't been shown, stood on, or
    // had revealed; a shown visit to its place makes it known, and so does a move of their group on it.
    const t = await freshTable();
    const grid = (await keepGrid(t)).id;
    expect(await loadLevelsForPlayers(asDb(world.playerA), t.campaignId)).toEqual([]);
    expect(await loadLevelForPlayers(asDb(world.playerA), grid)).toBeNull();
    // The GM shows the party a piece of the Reed Stair: the level is known, by visit, with nothing explored yet.
    const piece = await ok(as(world.gm, addPiece, { campaignId: t.campaignId, placeId: t.placeId, kind: 'exit', text: 'A stair down into the reeds' }));
    const visit = (await loadGroupPlaces(asDb(world.gm), t.campaignId, t.trip))!.get(1)!;
    await ok(as(world.gm, showPiece, { campaignId: t.campaignId, row: visit, piece: visit.pieces.find((p) => p.id === piece)! }));
    expect(await loadLevelsForPlayers(asDb(world.playerA), t.campaignId)).toEqual([{ gridId: grid, placeId: t.placeId, visited: true, revealed: false }]);
    expect((await loadLevelForPlayers(asDb(world.playerA), grid))?.squares).toEqual([]);
    // A second level, never shown: the party set down on it makes it known (the marker's room may be another place).
    const other = await freshTable();
    const deeper = (await keepGrid(other)).id;
    expect(await loadLevelForPlayers(asDb(world.playerA), deeper)).toBeNull();
    await ok(as(world.gm, placeParty, { campaignId: other.campaignId, group: 1, gridId: deeper, at: [1, 1] as const }));
    expect(await loadLevelsForPlayers(asDb(world.playerA), other.campaignId)).toEqual([{ gridId: deeper, placeId: other.placeId, visited: true, revealed: false }]);
    expect((await loadLevelForPlayers(asDb(world.playerA), deeper))?.squares).toEqual([[1, 1]]);
    // An outsider reads nothing.
    expect(await loadLevelForPlayers(asDb(world.outsider), deeper)).toBeNull();
  });

  it('players read the explored and revealed squares, the walls and doors touching them (a secret door as plain wall), and their marker', async () => {
    // Purpose: DM6's read, set by set: only what touches explored ∪ revealed reaches a player; the secret door is one
    // more piece of wall, with a wall's own fields, not a gap (#1791, hard rule 5).
    const t = await freshTable();
    const grid = (await keepGrid(t)).id;
    await sendNoWays(t, grid);
    await ok(as(world.gm, placeParty, { campaignId: t.campaignId, group: 1, gridId: grid, at: [1, 1] as const }));
    await ok(as(world.gm, stepParty, { campaignId: t.campaignId, group: 1, gridId: grid, path: [[2, 1], [3, 1]] as const, explored: [[2, 0]] as const }));
    await ok(as(world.gm, revealGrid, { campaignId: t.campaignId, gridId: grid, label: '9. The Bone Larder', squares: [[9, 7], [8, 7]] as const }));
    for (const person of [world.playerA, world.playerB]) {
      const read = (await loadLevelForPlayers(asDb(person), grid))!;
      expect(read.squares).toEqual([[2, 0], [1, 1], [2, 1], [3, 1], [8, 7], [9, 7]]);
      expect(read.walls.map((w) => w.squares)).toEqual([[[1, 0], [1, 1]], [[2, 0], [2, 1]], [[9, 7]]]);
      for (const w of read.walls) expect(Object.keys(w).sort()).toEqual(['line', 'squares']);
      expect(read.looks.map((d) => d.squares)).toEqual([[[3, 1], [4, 1]]]);
      expect(JSON.stringify(read)).not.toMatch(/secret|\[6,6\]|\[5,5\]/);
      expect(read.markers).toEqual([{ group: 1, at: [3, 1] }]);
      expect(read.viewAssetId).toBeNull();
    }
  });

  it("a player in another group reads only the revealed squares, not group 1's explored squares or marker", async () => {
    // Purpose: explored squares are per group (DM5); the marker is the reader's own group's.
    const t = await freshTable();
    const grid = (await keepGrid(t)).id;
    await ok(as(world.gm, chooseGroup, { character: t.tam, group: null }));
    await ok(as(world.gm, placeParty, { campaignId: t.campaignId, group: 1, gridId: grid, at: [1, 1] as const }));
    await ok(as(world.gm, revealGrid, { campaignId: t.campaignId, gridId: grid, label: '', squares: [[9, 7]] as const }));
    const tam = (await loadLevelForPlayers(asDb(world.playerB), grid))!;
    expect(tam.squares).toEqual([[9, 7]]);
    expect(tam.markers).toEqual([]);
    // The GM's Players' view of group 2 is Tam's.
    expect((await loadLevelForPlayers(asDb(world.gm), grid, 2))?.squares).toEqual([[9, 7]]);
    expect((await loadLevelForPlayers(asDb(world.playerA), grid))?.markers).toEqual([{ group: 1, at: [1, 1] }]);
  });

  it('every square of a level revealed sends every wall and door, the secret one as wall; hidden again, and Undo shows it again', async () => {
    // Purpose: map.reveal of a level, map.hide, and the hide's Undo from the log. What is sent never says that it is
    // all of the level (#1791, hard rule 5): the three walls, and a fourth where the secret door is.
    const t = await freshTable();
    const grid = (await keepGrid(t)).id;
    await sendNoWays(t, grid);
    const all = Array.from({ length: 80 }, (_, i) => [i % 10, Math.floor(i / 10)] as const);
    const shown = await ok(as(world.gm, revealGrid, { campaignId: t.campaignId, gridId: grid, label: 'The Reed Stair', squares: all }));
    expect((await as(world.gm, revealGrid, { campaignId: t.campaignId, gridId: grid, label: 'Again', squares: all })).ok).toBe(false);
    const whole = (await loadLevelForPlayers(asDb(world.playerA), grid))!;
    expect(whole.squares).toHaveLength(80);
    expect(whole.walls).toHaveLength(4);
    expect(whole.looks.map((d) => d.squares)).toEqual([[[3, 1], [4, 1]], [[5, 5]]]);
    await ok(as(world.gm, hideGridReveal, { campaignId: t.campaignId, revealId: shown.id }));
    expect(await loadLevelForPlayers(asDb(world.playerA), grid)).toBeNull();
    await undo(world.gm, t.campaignId, await changeEvent('grid_reveals', shown.id));
    expect((await loadLevelForPlayers(asDb(world.playerA), grid))?.squares).toHaveLength(80);
  });
});

describe('the party on the grid (DM4, DM5)', () => {
  it("a step keeps its feet and the turn's clock; a placing has none", async () => {
    // Purpose: "logged with the feet": squares × a square's feet, at the clock's seconds; party.place: no feet.
    const t = await freshTable();
    const grid = (await keepGrid(t)).id;
    const placed = await ok(as(world.gm, placeParty, { campaignId: t.campaignId, group: 1, gridId: grid, at: [1, 1] as const }));
    const stepped = await ok(as(world.gm, stepParty, { campaignId: t.campaignId, group: 1, gridId: grid, path: [[2, 1], [3, 1], [4, 2]] as const }));
    const clock = must(await world.admin.from('campaign_clocks').select('seconds').eq('campaign_id', t.campaignId).single()).seconds;
    const rows = must(await world.admin.from('grid_moves').select('id, kind, feet, clock_seconds').in('id', [placed.id, stepped.id]).order('created_at'));
    expect(rows.map((r) => [r.kind, r.feet, Number(r.clock_seconds)])).toEqual([['place', 0, Number(clock)], ['step', 15, Number(clock)]]);
    // A path that jumps a square, or leaves the grid, is refused.
    expect((await as(world.gm, stepParty, { campaignId: t.campaignId, group: 1, gridId: grid, path: [[4, 2], [6, 2]] as const })).ok).toBe(false);
    expect((await as(world.gm, stepParty, { campaignId: t.campaignId, group: 1, gridId: grid, path: [[10, 2]] as const })).ok).toBe(false);
  });

  it('Undo of a move removes only what it explored and puts the marker back', async () => {
    // Purpose: DM5, rule 4: two moves clear the same square; undoing the first leaves it explored (the second cleared
    // it too) and the marker where the second left it; undoing the second takes the rest and puts the marker back.
    const t = await freshTable();
    const grid = (await keepGrid(t)).id;
    await ok(as(world.gm, revealGrid, { campaignId: t.campaignId, gridId: grid, label: '', squares: [[9, 0]] as const }));
    await ok(as(world.gm, placeParty, { campaignId: t.campaignId, group: 1, gridId: grid, at: [1, 1] as const }));
    const first = await ok(as(world.gm, stepParty, { campaignId: t.campaignId, group: 1, gridId: grid, path: [[2, 1], [3, 1]] as const }));
    const second = await ok(as(world.gm, stepParty, { campaignId: t.campaignId, group: 1, gridId: grid, path: [[3, 2], [2, 1]] as const }));
    const read = async () => (await loadLevelForPlayers(asDb(world.playerA), grid))!;
    expect((await read()).squares).toEqual([[9, 0], [1, 1], [2, 1], [3, 1], [3, 2]]);
    await undo(world.gm, t.campaignId, await madeEvent('grid_moves', first.id));
    expect((await read()).squares).toEqual([[9, 0], [1, 1], [2, 1], [3, 2]]);
    expect((await read()).markers).toEqual([{ group: 1, at: [2, 1] }]);
    await undo(world.gm, t.campaignId, await madeEvent('grid_moves', second.id));
    expect((await read()).squares).toEqual([[9, 0], [1, 1]]);
    expect((await read()).markers).toEqual([{ group: 1, at: [1, 1] }]);
    // Nothing erased: three moves, two marked undone.
    expect(must(await world.admin.from('grid_moves').select('undone').eq('grid_id', grid)).map((r) => r.undone).sort()).toEqual([false, true, true]);
  });

  it("the moves' and reveals' lines are the GM's alone", async () => {
    // Purpose: the lines hold squares, so a player's log reads none of them (rule 5).
    const t = await freshTable();
    const grid = (await keepGrid(t)).id;
    await ok(as(world.gm, stepParty, { campaignId: t.campaignId, group: 1, gridId: grid, path: [[1, 1]] as const }));
    await ok(as(world.gm, revealGrid, { campaignId: t.campaignId, gridId: grid, label: '', squares: [[9, 7]] as const }));
    const types = ['place.addGrid', 'party.step', 'map.reveal'];
    expect(must(await world.gm.db.from('events').select('type').eq('campaign_id', t.campaignId).in('type', types))).toHaveLength(3);
    expect(must(await world.playerA.db.from('events').select('type').eq('campaign_id', t.campaignId).in('type', types))).toEqual([]);
  });
});

describe("the caller's path (DM8, sb-2)", () => {
  const pathAsk = (t: Table, who: Person, character: Table['wenna'], prompt: Record<string, unknown>) =>
    as(who, sendRequest, { character, kind: 'moveOn' as const, text: 'Along the passage', prompt, callerId: t.wenna.id });

  it('rides the moveOn ask: the database checks the path and works out its feet; nothing else sent is kept', async () => {
    // Purpose: sb-2: one ask kind; the path, its doors and the level's grid are kept, the feet are the database's.
    const t = await freshTable();
    const grid = (await keepGrid(t)).id;
    const sent = await ok(pathAsk(t,world.playerA, t.wenna, { place: 'The Reed Stair', grid, path: [[2, 1], [3, 1]], doors: [[3, 1]], feet: 999, trap: 'a pit' }));
    const read = (await loadRequests(asDb(world.playerB), t.campaignId))!.find((r) => r.id === sent.id)!;
    expect(read.prompt).toEqual({ place: 'The Reed Stair', grid, path: [[2, 1], [3, 1]], doors: [[3, 1]], feet: 10 });
    expect(readPathAsk(read.prompt as Record<string, unknown>)).toEqual({ grid, path: [[2, 1], [3, 1]], doors: [[3, 1]], feet: 10 });
  });

  it('a malformed path, a door off the path or another campaign\'s grid is refused', async () => {
    // Purpose: the path is checked against the grid it names.
    const t = await freshTable();
    const grid = (await keepGrid(t)).id;
    expect((await pathAsk(t,world.playerA, t.wenna, { grid, path: [[2, 1], [4, 1]] })).ok).toBe(false);
    expect((await pathAsk(t,world.playerA, t.wenna, { grid, path: [[2, 1]], doors: [[5, 5]] })).ok).toBe(false);
    expect((await pathAsk(t,world.playerA, t.wenna, { path: [[2, 1]] })).ok).toBe(false);
    const other = await freshTable();
    const elsewhere = (await keepGrid(other)).id;
    expect((await pathAsk(t,world.playerA, t.wenna, { grid: elsewhere, path: [[2, 1]] })).ok).toBe(false);
  });

  it("only the caller's player sends it", async () => {
    // Purpose: "the path ask only from the caller's owner": Tam's player, and the GM, are refused.
    const t = await freshTable();
    const grid = (await keepGrid(t)).id;
    expect((await pathAsk(t,world.playerB, t.tam, { grid, path: [[2, 1]] })).ok).toBe(false);
    expect((await pathAsk(t,world.playerB, t.wenna, { grid, path: [[2, 1]] })).ok).toBe(false);
    expect((await pathAsk(t,world.gm, t.wenna, { grid, path: [[2, 1]] })).ok).toBe(false);
  });
});
