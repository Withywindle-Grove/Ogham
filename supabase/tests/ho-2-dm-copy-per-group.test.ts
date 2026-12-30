// HO-2 (dungeon-maps fix round; review of PR 972, finding 2; hard rule 5): one players' copy a group, read only by
// that group's players (supabase/migrations/20261218110000_ho2_dm_copy_per_group.sql). TEST project or CI's local
// database; invented places, squares and people. What it checks, in plain words:
//   * a group 2 player can't read group 1's copy, row or file, and group 1's player can't read group 2's; each reads
//     their own group's copy through their read of the level; the GM reads both;
//   * the read follows the group at read time: a character moved to the other group reads that group's copy at once;
//   * a take-back holds back the right copies: a move undone, its own group's; a reveal hidden, every group's; a grid
//     undone with a group's copy tied, that copy;
//   * the tie (map.setView): the GM's alone, logged for the GM alone; its first tie's Undo unties it and holds it back;
//     refused for another group's copy, an asset that isn't a copy, a group not in the campaign;
//   * the one copy a level of before (tied to the grid, to no group) is read by no player.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { runCommand, type CurrentUser } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import { assetPath, FILES_BUCKET } from '../../src/core/files.ts';
import type { Db } from '../../src/core/supabase.ts';
import { undoChange } from '../../src/core/undo.ts';
import { toCharacterRef } from '../../src/modules/characters/commands.ts';
import { addLevelGrid, hideGridReveal, loadLevelForPlayers, placeParty, revealGrid, sendLevelView, setLevelView, stepParty } from '../../src/modules/expedition/dungeonMaps.ts';
import { chooseGroup } from '../../src/modules/expedition/groupPlay.ts';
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

/**
 * A fresh campaign split in two: the GM, Player A with Wenna Rook in the party (group 1), Player B with Tam of the
 * Reeds in group 2, an expedition at the Reed Stair, and a 10 by 8 grid on its map. Each group stands on the level.
 */
async function splitTable() {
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
  const tam = toCharacterRef(made.find((row) => row.name === 'Tam of the Reeds') as Parameters<typeof toCharacterRef>[0]);
  const trip = (await ok(as(world.gm, startExpedition, { campaignId, mode: 'dungeon', place: 'The Reed Stair' }))).id;
  const placeId = (await loadGroupPlaces(asDb(world.gm), campaignId, trip))!.get(1)!.placeId!;
  const map = must(await world.admin.from('assets').insert({ campaign_id: campaignId, kind: 'map', name: 'The Reed Stair plan', visibility: 'gm' }).select('id').single()).id as string;
  must(await world.admin.from('places').update({ map_asset_id: map }).eq('id', placeId).select());
  // Tam goes his own way: a group of his own (group 2).
  await ok(as(world.gm, chooseGroup, { character: tam, group: null }));
  const grid = (await ok(as(world.gm, addLevelGrid, { campaignId, placeId, assetId: map, width: 10, height: 8, feet: 5, pixels: 70, walls: [], doors: [] }))).id;
  await ok(as(world.gm, placeParty, { campaignId, group: 1, gridId: grid, at: [1, 1] as const }));
  await ok(as(world.gm, placeParty, { campaignId, group: 2, gridId: grid, at: [8, 6] as const }));
  return { campaignId, grid, tam };
}
type Table = Awaited<ReturnType<typeof splitTable>>;

/** The GM's device sends a group's first copy of the level and ties it to that group; gives back its asset. */
async function groupCopy(t: Table, group: number): Promise<string> {
  const view = await ok(as(world.gm, sendLevelView, { campaignId: t.campaignId, gridId: t.grid, viewAssetId: null, asOf: 0, name: 'The players’ map', image: new Blob([`group ${group}'s squares`], { type: 'image/png' }) }));
  await ok(as(world.gm, setLevelView, { campaignId: t.campaignId, gridId: t.grid, group, assetId: view, asOf: 0 }));
  return view;
}

/** Whether a person can sign a link to a copy's file. */
async function signs(person: Person, t: Table, view: string): Promise<boolean> {
  const link = await person.db.storage.from(FILES_BUCKET).createSignedUrls([assetPath(t.campaignId, view)], 60);
  return (link.data ?? []).length === 1 && (link.data ?? []).every((l) => !!l.signedUrl && !l.error);
}
/** Whether a person reads a copy's asset row. */
const readsRow = async (person: Person, view: string) => must(await person.db.from('assets').select('id').eq('id', view)).length === 1;
const visibilityOf = async (view: string) => must(await world.admin.from('assets').select('visibility').eq('id', view).single()).visibility as string;
const madeEvent = async (table: string, id: string) =>
  must(await world.admin.from('events').select('id').eq('target_table', table).eq('target_id', id).is('before', null).is('reverts_event_id', null).single()).id as string;
const undo = (campaignId: string, eventId: string) => ok(as(world.gm, undoChange, { campaignId, eventId, authorUserId: world.gm.id }));

beforeAll(async () => {
  world = await buildWorld();
}, 300_000);

afterAll(async () => {
  await tearDownWorld(world);
}, 60_000);

describe('one copy a group (HO-2, hard rule 5)', () => {
  it("group 2's player can't read group 1's copy, nor group 1's player group 2's; the GM reads both", async () => {
    // Purpose: finding 2: a group's explored squares reach only that group's players, in the picture as in the read.
    const t = await splitTable();
    const one = await groupCopy(t, 1);
    const two = await groupCopy(t, 2);
    expect([await signs(world.playerA, t, one), await signs(world.playerA, t, two)]).toEqual([true, false]);
    expect([await signs(world.playerB, t, one), await signs(world.playerB, t, two)]).toEqual([false, true]);
    expect([await readsRow(world.playerB, one), await readsRow(world.playerB, two)]).toEqual([false, true]);
    expect([await signs(world.gm, t, one), await signs(world.gm, t, two)]).toEqual([true, true]);
    expect(await signs(world.outsider, t, two)).toBe(false);
    // Each reads their own group's copy as the level's view; the GM's Players' view of group 2 is group 2's.
    expect(await loadLevelForPlayers(asDb(world.playerA), t.grid)).toMatchObject({ viewAssetId: one, views: [{ group: 1, viewAssetId: one, held: false }] });
    expect(await loadLevelForPlayers(asDb(world.playerB), t.grid)).toMatchObject({ viewAssetId: two, views: [{ group: 2, viewAssetId: two, held: false }] });
    expect((await loadLevelForPlayers(asDb(world.gm), t.grid, 2))?.viewAssetId).toBe(two);
    // A group's rows: the GM reads both, a player their own group's only.
    expect(must(await world.playerB.db.from('level_grid_views').select('group_number').eq('grid_id', t.grid))).toEqual([{ group_number: 2 }]);
    expect(must(await world.gm.db.from('level_grid_views').select('group_number').eq('grid_id', t.grid))).toHaveLength(2);
  });

  it("follows the group at read time: a character moved to the party reads the party's copy at once", async () => {
    // Purpose: the step 2 choice: no list of names to keep right; the read checks the group the reader is in now.
    const t = await splitTable();
    const one = await groupCopy(t, 1);
    const two = await groupCopy(t, 2);
    await ok(as(world.gm, chooseGroup, { character: t.tam, group: 1 }));
    expect([await signs(world.playerB, t, one), await signs(world.playerB, t, two)]).toEqual([true, false]);
  });

  it("a move undone holds back its own group's copy; a reveal hidden holds back every group's", async () => {
    // Purpose: HO-1's take-back, per group: group 2's step undone leaves the party's copy shown.
    const t = await splitTable();
    const one = await groupCopy(t, 1);
    const two = await groupCopy(t, 2);
    const step = await ok(as(world.gm, stepParty, { campaignId: t.campaignId, group: 2, gridId: t.grid, path: [[7, 6]] as const }));
    await undo(t.campaignId, await madeEvent('grid_moves', step.id));
    expect([await visibilityOf(one), await visibilityOf(two)]).toEqual(['users', 'gm']);
    expect(await loadLevelForPlayers(asDb(world.playerB), t.grid)).toMatchObject({ viewAssetId: null, held: true });
    // The count is the level's (#1925): the party's picture painted before it is refused too, to be painted again, and
    // the party keeps the one it has.
    expect(await as(world.gm, sendLevelView, { campaignId: t.campaignId, gridId: t.grid, viewAssetId: one, asOf: 0, name: 'x', image: new Blob(['late'], { type: 'image/png' }) })).toMatchObject({ ok: false, reason: 'stale' });
    expect([await visibilityOf(one), await signs(world.playerA, t, one)]).toEqual(['users', true]);
    // Sent again, a new copy in its place (#1925; one take-back counted): shown again, to group 2 only.
    const next = await ok(as(world.gm, sendLevelView, { campaignId: t.campaignId, gridId: t.grid, viewAssetId: two, asOf: 1, name: 'x', image: new Blob(['again'], { type: 'image/png' }) }));
    expect([await signs(world.playerB, t, next), await signs(world.playerA, t, next)]).toEqual([true, false]);
    const shown = await ok(as(world.gm, revealGrid, { campaignId: t.campaignId, gridId: t.grid, label: '9. The Bone Larder', squares: [[9, 7]] as const }));
    await ok(as(world.gm, hideGridReveal, { campaignId: t.campaignId, revealId: shown.id }));
    expect([await visibilityOf(one), await visibilityOf(next)]).toEqual(['gm', 'gm']);
  });

  it("the tie is the GM's, logged for the GM alone; its Undo unties the copy and holds it back", async () => {
    // Purpose: map.setView per group: a making with Undo (hard rule 4), its line the GM's (it names a copy), and its
    // refusals.
    const t = await splitTable();
    const one = await groupCopy(t, 1);
    const tie = must(await world.admin.from('level_grid_views').select('id').eq('grid_id', t.grid).eq('group_number', 1).single()).id as string;
    expect(must(await world.gm.db.from('events').select('type').eq('target_table', 'level_grid_views').eq('target_id', tie))).toEqual([{ type: 'map.setView' }]);
    expect(must(await world.playerA.db.from('events').select('type').eq('target_table', 'level_grid_views'))).toEqual([]);
    // Refused: a player; group 1's copy for group 2; the original map; a group not in the campaign.
    expect((await as(world.playerA, setLevelView, { campaignId: t.campaignId, gridId: t.grid, group: 1, assetId: one, asOf: 0 })).ok).toBe(false);
    expect((await as(world.gm, setLevelView, { campaignId: t.campaignId, gridId: t.grid, group: 2, assetId: one, asOf: 0 })).ok).toBe(false);
    const original = must(await world.admin.from('level_grids').select('asset_id').eq('id', t.grid).single()).asset_id as string;
    expect((await as(world.gm, setLevelView, { campaignId: t.campaignId, gridId: t.grid, group: 2, assetId: original, asOf: 0 })).ok).toBe(false);
    expect((await as(world.gm, setLevelView, { campaignId: t.campaignId, gridId: t.grid, group: 9, assetId: null, asOf: 0 })).ok).toBe(false);
    // Undo of the first tie: the row is marked undone (never removed), the copy held back, the level has no copy.
    await undo(t.campaignId, await madeEvent('level_grid_views', tie));
    expect(must(await world.admin.from('level_grid_views').select('undone').eq('id', tie).single()).undone).toBe(true);
    expect(await visibilityOf(one)).toBe('gm');
    expect(await signs(world.playerA, t, one)).toBe(false);
    expect(await loadLevelForPlayers(asDb(world.playerA), t.grid)).toMatchObject({ viewAssetId: null, held: false, views: [] });
  });

  it("a grid undone with a group's copy tied holds the copy back, and no player signs it", async () => {
    // Purpose: since the tie is the group's row, the Undo of a replacing grid no longer waits for the tie's Undo; the
    // grid's take-back still holds its groups' copies back (the trigger's grid arm, HO-1 per group).
    const t = await splitTable();
    const placeId = must(await world.admin.from('level_grids').select('place_id').eq('id', t.grid).single()).place_id as string;
    const redrawn = must(await world.admin.from('assets').insert({ campaign_id: t.campaignId, kind: 'map', name: 'A redrawn plan', visibility: 'gm' }).select('id').single()).id as string;
    const second = (await ok(as(world.gm, addLevelGrid, { campaignId: t.campaignId, placeId, assetId: redrawn, width: 10, height: 8, feet: 5, pixels: 70, walls: [], doors: [] }))).id;
    await ok(as(world.gm, placeParty, { campaignId: t.campaignId, group: 1, gridId: second, at: [2, 2] as const }));
    const view = await ok(as(world.gm, sendLevelView, { campaignId: t.campaignId, gridId: second, viewAssetId: null, asOf: 0, name: 'The players’ map', image: new Blob(['the redrawn squares'], { type: 'image/png' }) }));
    await ok(as(world.gm, setLevelView, { campaignId: t.campaignId, gridId: second, group: 1, assetId: view, asOf: 0 }));
    expect(await signs(world.playerA, t, view)).toBe(true);
    await undo(t.campaignId, await madeEvent('level_grids', second));
    expect(await visibilityOf(view)).toBe('gm');
    expect(await signs(world.playerA, t, view)).toBe(false);
  });

  it('the one copy a level of before (tied to the grid, to no group) is read by no player', async () => {
    // Purpose: finding 2's leak closed for copies made before HO-2: a copy shown to every member by the old tie (set up
    // past the rules: since #1925 no app can make a copy shown, or write a shown one's file).
    const t = await splitTable();
    const old = must(await world.admin.from('assets').insert({ campaign_id: t.campaignId, kind: 'mapView', name: 'The players’ map', visibility: 'all' }).select('id').single()).id as string;
    expect((await world.admin.storage.from(FILES_BUCKET).upload(assetPath(t.campaignId, old), new Blob(['every group'], { type: 'image/png' }), { upsert: true })).error).toBeNull();
    must(await world.admin.from('level_grids').update({ view_asset_id: old }).eq('id', t.grid).select('id').single());
    expect([await signs(world.playerA, t, old), await signs(world.playerB, t, old), await readsRow(world.playerA, old)]).toEqual([false, false, false]);
    expect(await loadLevelForPlayers(asDb(world.playerA), t.grid)).toMatchObject({ viewAssetId: null, held: false });
  });
});
