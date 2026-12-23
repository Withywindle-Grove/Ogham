// The dungeon maps' commands and reads (DM-C, #955; docs/specs/dungeon-maps.md, DM3 to DM6 and DM8), on the stand-in
// database and as pure reads. Every name is invented (hard rule 2). The real database's rules are in
// supabase/tests/dm-c-955-dungeon-maps.test.ts.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createAppRegistry } from '../../app/commandRegistry.ts';
import { runCommand, type CurrentUser } from '../../core/commands.ts';
import { createFakeDb, type FakeWorld } from '../../testing/fakeDb.ts';
import { pathAskOf, readPathAsk } from '../requests/moveOnAsk.ts';
import { undoChange } from '../../core/undo.ts';
import { addLevelGrid, loadLevelForPlayers, placeParty, readPlayersLevel, sendLevelView, setLevelView, stepParty } from './dungeonMaps.ts';
import { asOfGrid, loadTakeBacks } from './takeBacks.ts';

const registry = createAppRegistry();
const AT = '2026-12-11T18:00:00Z';

describe('the GM keeps a grid and moves the party on it (stand-in database)', () => {
  let world: FakeWorld;
  let campaign: string;
  let gm: CurrentUser;
  let sam: CurrentUser;
  const as = async <I, T, O>(user: CurrentUser, command: Parameters<typeof runCommand<I, T, O>>[3], input: I) => {
    world.signInAs(user.id);
    return runCommand(registry, world.db, user, command, input);
  };

  beforeEach(() => {
    world = createFakeDb();
    const gmId = world.addPerson('priya@weirs.example', 'Priya');
    const samId = world.addPerson('sam@weirs.example', 'Sam');
    campaign = world.addCampaign('The Eel Weirs', gmId);
    world.addMember(campaign, samId, 'player', world.addCharacter(campaign, 'Wren', { ownerId: samId }));
    gm = { id: gmId, roles: { [campaign]: 'gm' } };
    sam = { id: samId, roles: { [campaign]: 'player' } };
    world.tables.assets.push({ id: 'asset-cellar-map', campaign_id: campaign, kind: 'map', name: 'The cellar plan', visibility: 'gm', visible_to: [], created_at: AT });
    world.tables.places.push({ id: 'place-cellar', campaign_id: campaign, name: 'The Lamp Cellar', map_asset_id: 'asset-cellar-map', undone: false, version: 1, created_at: AT });
  });

  const grid = { placeId: 'place-cellar', assetId: 'asset-cellar-map', width: 10, height: 8, feet: 5, pixels: 70, walls: [], doors: [] };

  it('a move keeps its path as explored with its feet; a player is refused', async () => {
    // Purpose: party.step stores the squares walked (the start left out) among the squares it cleared, and its feet
    // as squares × a square's feet; a player can't move the party.
    const made = await as(gm, addLevelGrid, { campaignId: campaign, ...grid });
    if (!made.ok) throw new Error(made.message);
    const step = await as(gm, stepParty, { campaignId: campaign, group: 1, gridId: made.value.id, path: [[1, 1], [2, 2]] as const, explored: [[3, 3], [1, 1]] as const });
    expect(step.ok).toBe(true);
    const row = world.tables.grid_moves[0]!;
    expect(row.feet).toBe(10);
    expect([row.at_col, row.at_row]).toEqual([2, 2]);
    expect(row.explored).toEqual([[1, 1], [2, 2], [3, 3]]);
    expect((await as(sam, stepParty, { campaignId: campaign, group: 1, gridId: made.value.id, path: [[3, 3]] as const })).ok).toBe(false);
  });

  it('a path that jumps a square or leaves the grid is refused', async () => {
    // Purpose: each square of a path is next to the one before and inside the grid.
    const made = await as(gm, addLevelGrid, { campaignId: campaign, ...grid });
    if (!made.ok) throw new Error(made.message);
    expect((await as(gm, stepParty, { campaignId: campaign, group: 1, gridId: made.value.id, path: [[1, 1], [3, 1]] as const })).ok).toBe(false);
    expect((await as(gm, stepParty, { campaignId: campaign, group: 1, gridId: made.value.id, path: [[10, 1]] as const })).ok).toBe(false);
    expect(world.tables.grid_moves).toEqual([]);
  });

  it('a copy never shown goes at a send once it is an hour old, and is not shown from 50 minutes on', async () => {
    // Purpose (#1925, Francis's ruling of 2026-12-23) on the stand-in, as the database: a refused send's copy goes, a
    // younger one stays, asked for by name too; and none is shown while another device may be deleting it.
    const made = await as(gm, addLevelGrid, { campaignId: campaign, ...grid });
    if (!made.ok) throw new Error(made.message);
    const gridId = made.value.id;
    const image = new Blob(['a copy'], { type: 'image/png' });
    const send = (viewAssetId: string | null, started?: string) => as(gm, sendLevelView, { campaignId: campaign, gridId, viewAssetId, asOf: 0, name: 'x', image, started });
    const first = await send(null);
    if (!first.ok) throw new Error(first.message);
    expect((await as(gm, setLevelView, { campaignId: campaign, gridId, group: 1, assetId: first.value, asOf: 0 })).ok).toBe(true);
    const start = async () => String((await world.db.rpc('start_level_copy', { grid: gridId, copy_name: 'x' })).data);
    const [old, late] = [await start(), await start()];
    const real = Date.now;
    let minutes = 55;
    const clock = vi.spyOn(Date, 'now').mockImplementation(() => real() + minutes * 60_000);
    try {
      expect(await send(first.value, late)).toMatchObject({ ok: false, reason: 'stale' });
      minutes = 61;
      const young = await start();
      const second = await send(first.value);
      if (!second.ok) throw new Error(second.message);
      expect((await world.db.rpc('delete_spare_copies', { campaign, copies: [young, second.value] })).data).toBe(0);
      const left = world.tables.assets.filter((a) => a.kind === 'mapView').map((a) => a.id);
      expect(left.sort()).toEqual([young, second.value].sort());
      expect([old, late].filter((id) => world.files.has(`${campaign}/${id}`))).toEqual([]);
    } finally {
      clock.mockRestore();
    }
  });

  it("an Undo of a move holds the players' copy back; one painted before it is refused, a new one is shown", async () => {
    // Purpose: HO-1 and #1925 (hard rule 5) on the stand-in, as the database: a take-back sets the tied copy to `gm`
    // at once; map.sendView in its place is refused as stale when painted before the take-back, and shown when painted
    // from a fresh read. The replaced copy goes, row and file; the GM's own map stays.
    const made = await as(gm, addLevelGrid, { campaignId: campaign, ...grid });
    if (!made.ok) throw new Error(made.message);
    const gridId = made.value.id;
    const step = await as(gm, stepParty, { campaignId: campaign, group: 1, gridId, path: [[1, 1]] as const });
    if (!step.ok) throw new Error(step.message);
    const image = new Blob(['a copy'], { type: 'image/png' });
    const asOf = async () => asOfGrid(await loadTakeBacks(world.db, campaign), gridId);
    const before = await asOf();
    expect(before).toBe(0);
    const sent = await as(gm, sendLevelView, { campaignId: campaign, gridId, viewAssetId: null, asOf: before, name: 'x', image });
    if (!sent.ok) throw new Error(sent.message);
    await as(gm, setLevelView, { campaignId: campaign, gridId, group: 1, assetId: sent.value, asOf: before });
    const copyRow = () => world.tables.assets.find((a) => a.id === sent.value)!;
    expect(copyRow().visibility).toBe('users');
    // No app changes a copy's row itself, the GM's neither (#1925).
    expect(await world.db.from('assets').update({ visibility: 'all' }).eq('id', sent.value).select('id')).toMatchObject({ data: [], error: null });
    expect(copyRow().visibility).toBe('users');
    const event = world.tables.events.find((e) => e.target_table === 'grid_moves' && e.target_id === step.value.id)!;
    expect((await as(gm, undoChange, { campaignId: campaign, eventId: String(event.id), authorUserId: gm.id })).ok).toBe(true);
    expect(copyRow().visibility).toBe('gm');
    world.signInAs(sam.id);
    expect(await loadLevelForPlayers(world.db, gridId)).toBeNull();
    await as(gm, placeParty, { campaignId: campaign, group: 1, gridId, at: [2, 2] as const });
    world.signInAs(sam.id);
    expect(await loadLevelForPlayers(world.db, gridId)).toMatchObject({ viewAssetId: null, held: true });
    expect(await as(gm, sendLevelView, { campaignId: campaign, gridId, viewAssetId: sent.value, asOf: before, name: 'x', image })).toMatchObject({ ok: false, reason: 'stale' });
    expect(await as(gm, sendLevelView, { campaignId: campaign, gridId, viewAssetId: sent.value, asOf: null, name: 'x', image })).toMatchObject({ ok: false, reason: 'stale' });
    expect(copyRow().visibility).toBe('gm');
    // A player reads no count, so nothing tells them that something was taken back.
    world.signInAs(sam.id);
    expect(await loadTakeBacks(world.db, campaign)).toEqual(new Map());
    world.signInAs(gm.id);
    const now = await asOf();
    expect(now).toBe(1);
    const again = await as(gm, sendLevelView, { campaignId: campaign, gridId, viewAssetId: sent.value, asOf: now, name: 'x', image });
    if (!again.ok) throw new Error(again.message);
    expect(world.tables.assets.find((a) => a.id === again.value)!.visibility).toBe('users');
    expect(copyRow()).toBeUndefined();
    expect(world.files.has(`${campaign}/${sent.value}`)).toBe(false);
    expect(world.tables.assets.some((a) => a.id === 'asset-cellar-map')).toBe(true);
    world.signInAs(sam.id);
    expect(await loadLevelForPlayers(world.db, gridId)).toMatchObject({ viewAssetId: again.value, held: false });
  });

  it("a map shown to players can't take a grid", async () => {
    // Purpose: sb-1, the original stays the GM's: a grid is refused for a copy shown to players.
    world.tables.assets[0]!.visibility = 'all';
    expect((await as(gm, addLevelGrid, { campaignId: campaign, ...grid })).ok).toBe(false);
  });
});

describe("the players' read of a level (DM6)", () => {
  it('reads the stored answer, and nothing from a missing one', () => {
    // Purpose: the app reads exactly what level_for_players sends: squares, walls, doors (closed unless it says
    // open), markers, the players' view, whether it is a found map and when new ground was last seen; null when the
    // reader doesn't know the level.
    const read = readPlayersLevel({
      grid: 'grid-cellar', place: 'place-cellar', width: 10, height: 8, feet: 5, pixels: 70, view: 'asset-view', found: true, fresh: '2026-12-23T10:00:00+00:00',
      squares: [[1, 1], [2, 1], 'nonsense'],
      walls: [{ line: [[0, 2], [3, 2]], squares: [[1, 1]] }],
      doors: [{ line: [[3, 2], [4, 2]], squares: [[2, 1]] }, { line: [[1, 0], [1, 1]], squares: [[1, 1]], closed: false }],
      markers: [{ group: 1, col: 2, row: 1 }],
    });
    expect(read).toEqual({
      gridId: 'grid-cellar', placeId: 'place-cellar', width: 10, height: 8, feet: 5, pixels: 70, viewAssetId: 'asset-view', held: false, views: [],
      found: true,
      fresh: '2026-12-23T10:00:00+00:00',
      squares: [[1, 1], [2, 1]],
      walls: [{ line: [[0, 2], [3, 2]], squares: [[1, 1]] }],
      doors: [{ line: [[3, 2], [4, 2]], squares: [[2, 1]], closed: true }, { line: [[1, 0], [1, 1]], squares: [[1, 1]], closed: false }],
      markers: [{ group: 1, at: [2, 1] }],
      looks: [],
      rooms: [],
    });
    expect(readPlayersLevel(null)).toBeNull();
  });

  it('reads a copy held back after a take-back as no copy, held', () => {
    // Purpose: HO-1: while the database holds the copy back, the read gives no copy and says it is held.
    const read = readPlayersLevel({ grid: 'grid-cellar', place: 'place-cellar', width: 10, height: 8, feet: 5, pixels: 70, view: null, held: true, squares: [], walls: [], doors: [], markers: [] });
    expect([read?.viewAssetId, read?.held]).toEqual([null, true]);
  });

  it('reads an answer that says nothing of a found map as not found, with no time', () => {
    // Purpose: #1816: an app newer than its database still darkens what the squares leave out.
    const read = readPlayersLevel({ grid: 'grid-cellar', place: 'place-cellar', width: 10, height: 8, feet: 5, pixels: 70, view: null, held: false, squares: [], walls: [], doors: [], markers: [] });
    expect([read?.found, read?.fresh]).toEqual([false, null]);
  });
});

describe("the caller's path on the moveOn ask (DM8, sb-2)", () => {
  it('sends only the grid, the path and its doors, and reads back the feet the database worked out', () => {
    // Purpose: the ask carries no feet of its own (the database works them out) and nothing beyond the three fields;
    // a prompt with no path reads as no path.
    const wider = { grid: 'grid-cellar', path: [[1, 1], [2, 1]] as [number, number][], doors: [[2, 1]] as [number, number][], feet: 999, note: 'a trap' };
    expect(pathAskOf(wider)).toEqual({ grid: 'grid-cellar', path: [[1, 1], [2, 1]], doors: [[2, 1]] });
    expect(readPathAsk({ ...wider, feet: 10 })).toEqual({ grid: 'grid-cellar', path: [[1, 1], [2, 1]], doors: [[2, 1]], feet: 10 });
    expect(readPathAsk({ to: 'route-mill', way: 'route-mill:boat' })).toBeNull();
    expect(readPathAsk({ grid: 'grid-cellar', path: [[1, -1]] })).toBeNull();
  });
});
