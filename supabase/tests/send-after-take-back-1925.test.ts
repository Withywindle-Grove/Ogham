// #1925 (hard rule 5): a picture painted before a take-back is never shown after it
// (supabase/migrations/20261224010000_fix_1925_send_after_take_back.sql). TEST project or CI's local database; invented
// places, squares and people. Each picture holds its own words, so a test reads which one a player gets. In plain words:
//   * a picture painted, then an Undo of a move, a Hide again, an Undo of a reveal, a hidden way hidden again (its door
//     marked in the map file or only tied to it, #1791), an Undo of its reveal or a door that proves to be hidden, then the
//     send: players get no picture, by the level's read, the asset's row or the file; painted again
//     from a fresh read, they get the right one;
//   * the same for a group's first copy; and a take-back after the send holds the new copy back;
//   * a way hidden again counts on its own adventure's levels with a secret door, and on no other;
//   * a take-back still open while the device reads (it ends later) refuses the picture too;
//   * more explored since the read does not stop a send; a take-back on one level does not stop another level's;
//   * a send that says nothing of what it was painted from (an app of before) is refused;
//   * a late upload never lands on the file players read, and an older picture never takes a newer one's place;
//   * a copy whose file is not there is never shown; sent again with the copy it started, the file goes up and it is;
//   * a started copy that is shown already, or replaced since, is refused as stale, so the device reads again;
//   * a replaced copy is deleted, row and file, and so is one never shown, once an hour old; the newest copy, a tied one,
//     one shown once and then taken off, and the GM's map never are;
//   * the count of take-backs is the GM's alone.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { runCommand, type CurrentUser } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import { assetPath, FILES_BUCKET } from '../../src/core/files.ts';
import type { Db } from '../../src/core/supabase.ts';
import { undoChange } from '../../src/core/undo.ts';
import { loadDoorShape } from '../../src/modules/expedition/bigMap.ts';
import { addLevelGrid, hideGridReveal, loadLevelForPlayers, placeParty, revealGrid, sendLevelView, setLevelView, stepParty } from '../../src/modules/expedition/dungeonMaps.ts';
import { revealWay } from '../../src/modules/expedition/dungeonTurn.ts';
import { sendDoors } from '../../src/modules/expedition/levelDoors.ts';
import { startExpedition } from '../../src/modules/expedition/play.ts';
import { asOfGrid, loadTakeBacks } from '../../src/modules/expedition/takeBacks.ts';
import { runSqlLater } from './sqlHold.mjs';
import { runSql } from './sqlQuery.mjs';
import { sqlTarget } from './sqlTarget.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

let world: World;
const registry = createAppRegistry();
const asDb = (person: Person) => person.db as unknown as Db;
async function as<I, T, O>(person: Person, command: Parameters<typeof runCommand<I, T, O>>[3], input: I) {
  return runCommand(registry, asDb(person), (await loadCurrentUser(asDb(person))) as CurrentUser, command, input);
}
async function ok<T>(result: Promise<{ ok: true; value: T } | { ok: false; message: string }>): Promise<T> {
  const done = await result;
  if (!done.ok) throw new Error(done.message);
  return done.value;
}

/** A door of the map file that is a secret one (its way hidden in the pack), and one that is not. */
const SECRET_DOOR = { line: [[5, 3], [5, 4]], squares: [[4, 3], [5, 3]], closed: true, secret: true } as const;
const PLAIN_DOOR = { line: [[7, 3], [7, 4]], squares: [[6, 3], [7, 3]], closed: true } as const;
/** The hidden way the secret door is, in each adventure made here. */
const WAY = 'eel-door';

/** An invented adventure of the GM's in the campaign, with one hidden way. */
async function adventure(campaignId: string, priority: number): Promise<string> {
  const pack = must(await world.admin.from('packs').insert({ owner_user_id: world.gm.id, name: 'The Reed Stair', version: '1', kind: 'adventure' }).select('id').single()).id as string;
  must(await world.admin.from('campaign_packs').insert({ campaign_id: campaignId, pack_id: pack, option_choices: {}, priority }).select());
  const data = { id: WAY, type: 'secret', hidden: true, from: 'reed-stair', to: 'eel-cellar', door: { x: 5, y: 3.5 } };
  must(await world.admin.from('library_entries').insert({ pack_id: pack, kind: 'route', pack_entry_id: WAY, name: 'The eel door', data }).select());
  return pack;
}

/** The GM's device says which doors of the level are the hidden way (#1791): players get no copy of it before that. */
async function tieDoors(campaignId: string, gridId: string, doors: readonly number[]) {
  const place = must(await world.admin.from('level_grids').select('place_id').eq('id', gridId).single()).place_id as string;
  const pack = must(await world.admin.from('places').select('pack_id').eq('id', place).single()).pack_id as string;
  const shape = await loadDoorShape(asDb(world.gm), campaignId, pack);
  return ok(as(world.gm, sendDoors, { campaignId, gridId, ties: doors.map((door) => ({ door, route: WAY, hidden: true })), ways: { [WAY]: { x: 5, y: 3.5 } }, shape }));
}

type Door = typeof SECRET_DOOR | typeof PLAIN_DOOR;
/** A fresh campaign: the GM and Player A with Wenna Rook, at the Reed Stair, a level of an adventure with a secret door
 * (the first of `doors`), its grid kept, its doors sent and the party on it. */
async function freshTable(doors: readonly Door[] = [SECRET_DOOR, PLAIN_DOOR]) {
  const campaignId = must(await world.admin.from('campaigns').insert({ name: 'The Saltmere Road', created_by: world.gm.id }).select('id').single()).id as string;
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
  const pack = await adventure(campaignId, 1);
  const placeId = must(await world.admin.from('places').insert({ campaign_id: campaignId, name: 'The Reed Stair', pack_id: pack, pack_entry_id: 'reed-stair' }).select('id').single()).id as string;
  await ok(as(world.gm, startExpedition, { campaignId, mode: 'dungeon', placeId }));
  const { grid, map } = await level(campaignId, placeId, doors);
  await tieDoors(campaignId, grid, [0]);
  await ok(as(world.gm, placeParty, { campaignId, group: 1, gridId: grid, at: [1, 1] as const }));
  return { campaignId, grid, map, pack };
}
type Table = Awaited<ReturnType<typeof freshTable>>;

async function level(campaignId: string, placeId: string, doors: readonly Door[] = []): Promise<{ grid: string; map: string }> {
  const map = must(await world.admin.from('assets').insert({ campaign_id: campaignId, kind: 'map', name: 'A plan', visibility: 'gm' }).select('id').single()).id as string;
  must(await world.admin.from('places').update({ map_asset_id: map }).eq('id', placeId).select());
  return { grid: (await ok(as(world.gm, addLevelGrid, { campaignId, placeId, assetId: map, width: 10, height: 8, feet: 5, pixels: 70, walls: [], doors }))).id, map };
}

const picture = (words: string) => new Blob([words], { type: 'image/png' });
/** What the GM's device counts before it reads what it paints from. */
const asOf = async (t: Table) => asOfGrid(await loadTakeBacks(asDb(world.gm), t.campaignId), t.grid);
const send = (t: Table, viewAssetId: string | null, as_of: number | null, words: string) =>
  as(world.gm, sendLevelView, { campaignId: t.campaignId, gridId: t.grid, viewAssetId, asOf: as_of, name: 'The players’ map', image: picture(words) });
const tie = (t: Table, assetId: string, as_of: number | null) => as(world.gm, setLevelView, { campaignId: t.campaignId, gridId: t.grid, group: 1, assetId, asOf: as_of });
async function firstCopy(t: Table, words: string): Promise<string> {
  const now = await asOf(t);
  const view = await ok(send(t, null, now, words));
  await ok(tie(t, view, now));
  return view;
}

const tiedNow = async (grid: string) => must(await world.admin.from('level_grid_views').select('asset_id').eq('grid_id', grid).eq('undone', false)).map((row) => row.asset_id as string)[0] ?? null;
const rowsOf = async (ids: string[]) => must(await world.admin.from('assets').select('id').in('id', ids)).map((a) => a.id as string).sort();
/** The words in a copy's file, as the GM reads it; null when it has none. */
async function fileOf(t: Table, id: string): Promise<string | null> {
  const file = await world.gm.db.storage.from(FILES_BUCKET).download(assetPath(t.campaignId, id));
  return file.data ? file.data.text() : null;
}
/** Every players' copy of the campaign that Player A may read, by the words in its file: rows and files. */
async function playerGets(t: Table): Promise<{ rows: string[]; files: string[] }> {
  const copies = must(await world.admin.from('assets').select('id').eq('campaign_id', t.campaignId).eq('kind', 'mapView')).map((a) => a.id as string);
  const rows = must(await world.playerA.db.from('assets').select('id').eq('campaign_id', t.campaignId).eq('kind', 'mapView')).map((a) => a.id as string);
  const files: string[] = [];
  for (const id of copies) {
    const file = await world.playerA.db.storage.from(FILES_BUCKET).download(assetPath(t.campaignId, id));
    if (file.data) files.push(await file.data.text());
  }
  return { rows, files };
}
const nothing = { rows: [], files: [] };
const undoOf = async (t: Table, table: string, id: string) => {
  const eventId = must(await world.admin.from('events').select('id').eq('target_table', table).eq('target_id', id).is('before', null).is('reverts_event_id', null).single()).id as string;
  await ok(as(world.gm, undoChange, { campaignId: t.campaignId, eventId, authorUserId: world.gm.id }));
};

/** The GM shows the hidden way of the table's adventure (its secret door is found), or hides it again. */
const showWay = async (t: Table, shown: boolean, packId = t.pack) => (await ok(as(world.gm, revealWay, { campaignId: t.campaignId, packId, route: WAY, label: '4. The Eel Cellar', shown }))).id;

/** Each take-back the database knows: what is shown first, then taken back. `doors`: the level's, when not the usual. */
const TAKE_BACKS: { name: string; doors?: readonly Door[]; show: (t: Table) => Promise<string>; back: (t: Table, id: string) => Promise<unknown> }[] = [
  {
    name: 'an Undo of a move',
    show: async (t) => (await ok(as(world.gm, stepParty, { campaignId: t.campaignId, group: 1, gridId: t.grid, path: [[2, 1], [3, 1]] as const }))).id,
    back: (t, id) => undoOf(t, 'grid_moves', id),
  },
  {
    name: 'Hide again',
    show: async (t) => (await ok(as(world.gm, revealGrid, { campaignId: t.campaignId, gridId: t.grid, label: '9. The Bone Larder', squares: [[9, 7]] as const }))).id,
    back: (t, id) => ok(as(world.gm, hideGridReveal, { campaignId: t.campaignId, revealId: id })),
  },
  {
    name: 'an Undo of a reveal',
    show: async (t) => (await ok(as(world.gm, revealGrid, { campaignId: t.campaignId, gridId: t.grid, label: '9. The Bone Larder', squares: [[9, 7]] as const }))).id,
    back: (t, id) => undoOf(t, 'grid_reveals', id),
  },
  {
    name: 'a found way hidden again',
    show: (t) => showWay(t, true),
    back: (t) => showWay(t, false),
  },
  {
    name: 'an Undo of a way shown',
    show: (t) => showWay(t, true),
    back: (t, id) => undoOf(t, 'way_reveals', id),
  },
  {
    // Only the ties say it (#1791): the trigger that looks for a door the map file marks finds none here.
    name: 'a found way hidden again whose door the map file does not mark',
    doors: [PLAIN_DOOR],
    show: (t) => showWay(t, true),
    back: (t) => showWay(t, false),
  },
  {
    name: 'a door that proves to be hidden',
    show: async () => '',
    back: (t) => tieDoors(t.campaignId, t.grid, [0, 1]),
  },
];

beforeAll(async () => {
  world = await buildWorld();
}, 300_000);

afterAll(async () => {
  await tearDownWorld(world);
}, 60_000);

describe('a picture painted before a take-back (#1925, hard rule 5)', () => {
  for (const { name, doors, show, back } of TAKE_BACKS) {
    it(`${name}: a picture painted before it and sent after it never reaches players`, async () => {
      // Purpose: the leak itself. The GM's device paints with the squares clear, the take-back lands, the send comes
      // after it: the copy stays held back, row and file, and only a picture painted from a fresh read is shown.
      const t = await freshTable(doors);
      const view = await firstCopy(t, 'one square');
      expect((await playerGets(t)).files).toEqual(['one square']);
      const shown = await show(t);
      const painted = await asOf(t);
      await back(t, shown);
      expect(await playerGets(t)).toEqual(nothing);
      expect(await send(t, view, painted, 'the squares taken back')).toMatchObject({ ok: false, reason: 'stale' });
      expect(await playerGets(t)).toEqual(nothing);
      expect(await tiedNow(t.grid)).toBe(view);
      expect(await loadLevelForPlayers(asDb(world.playerA), t.grid)).toMatchObject({ viewAssetId: null, held: true });
      const fresh = await ok(send(t, view, await asOf(t), 'one square, again'));
      expect(await playerGets(t)).toEqual({ rows: [fresh], files: ['one square, again'] });
      expect(await loadLevelForPlayers(asDb(world.playerA), t.grid)).toMatchObject({ viewAssetId: fresh, held: false });
    });

    it(`${name}: a group's first copy painted before it is refused, and never shown`, async () => {
      // Purpose: the same gap at a group's first copy: uploaded, then the take-back, then the tie.
      const t = await freshTable(doors);
      const shown = await show(t);
      const painted = await asOf(t);
      const view = await ok(send(t, null, painted, 'the squares taken back'));
      expect(await playerGets(t)).toEqual(nothing);
      await back(t, shown);
      expect(await tie(t, view, painted)).toMatchObject({ ok: false, reason: 'stale' });
      expect(await tiedNow(t.grid)).toBeNull();
      expect(await playerGets(t)).toEqual(nothing);
      await firstCopy(t, 'one square');
      expect((await playerGets(t)).files).toEqual(['one square']);
    });

    it(`${name}: one that comes after the send holds the new copy back`, async () => {
      // Purpose: the other order of the two: the send counts nothing, so a take-back after it must reach the new copy.
      const t = await freshTable(doors);
      const view = await firstCopy(t, 'one square');
      const shown = await show(t);
      const next = await ok(send(t, view, await asOf(t), 'the squares taken back'));
      expect((await playerGets(t)).files).toEqual(['the squares taken back']);
      await back(t, shown);
      expect(await playerGets(t)).toEqual(nothing);
      expect(await tiedNow(t.grid)).toBe(next);
    });
  }

  it("a way hidden again counts on its own adventure's levels with a secret door, and on no other", async () => {
    // Purpose: the database does not know which level a way's door is on, so it holds back every copy that may show one,
    // and leaves the rest: a level without a secret door, another adventure's level, and a grid replaced since.
    const t = await freshTable();
    const other = await adventure(t.campaignId, 2);
    const place = async (name: string, pack: string) =>
      must(await world.admin.from('places').insert({ campaign_id: t.campaignId, name, pack_id: pack, pack_entry_id: name.toLowerCase().replace(/ /g, '-') }).select('id').single()).id as string;
    const secret = (await level(t.campaignId, await place('The Eel Cellar', t.pack), [SECRET_DOOR])).grid;
    const plain = (await level(t.campaignId, await place('The Net Loft', t.pack), [PLAIN_DOOR])).grid;
    const elsewhere = (await level(t.campaignId, await place('The Salt Vault', other), [SECRET_DOOR])).grid;
    const counts = async () => {
      const read = await loadTakeBacks(asDb(world.gm), t.campaignId);
      return [t.grid, secret, plain, elsewhere].map((grid) => asOfGrid(read, grid));
    };
    await showWay(t, true);
    expect(await counts()).toEqual([0, 0, 0, 0]);
    await showWay(t, false);
    // Twice on the level whose doors were sent: by its ties (#1791) and by the file's mark. Any rise refuses the same.
    expect(await counts()).toEqual([2, 1, 0, 0]);
    // Shown once more takes nothing back.
    await showWay(t, true);
    expect(await counts()).toEqual([2, 1, 0, 0]);
  });

  it('a take-back still open while the device reads refuses the picture once it has ended', async () => {
    // Purpose: why the database counts and keeps no time: the take-back begins first, the device then reads the count
    // and the squares as they were, and the take-back ends before the send does. By the clock the read came after it.
    const t = await freshTable();
    const view = await firstCopy(t, 'one square');
    const reveal = await TAKE_BACKS[1]!.show(t);
    const mark = `1925 ${crypto.randomUUID()}`;
    const hiding = runSqlLater(sqlTarget(), `do $$ begin /* ${mark} */ update public.grid_reveals set hidden = true where id = '${reveal}'; perform pg_sleep(8); end $$`);
    let failed: unknown = null;
    hiding.catch((error: unknown) => (failed = error));
    const waiting = () => (JSON.parse(runSql(sqlTarget(), `select count(*)::int as n from pg_stat_activity where wait_event = 'PgSleep' and query like '%${mark}%'`)) as { n: number }[])[0]!.n;
    for (let tries = 0; waiting() === 0; tries += 1) {
      if (failed) throw failed;
      if (tries > 4) throw new Error('The take-back never began its wait.');
    }
    const painted = await asOf(t);
    expect(must(await world.gm.db.from('grid_reveals').select('hidden').eq('id', reveal).single()).hidden).toBe(false);
    // Sent while the take-back is still open, it waits for it, and is refused.
    expect(await send(t, view, painted, 'the room taken back')).toMatchObject({ ok: false, reason: 'stale' });
    await hiding;
    expect(await playerGets(t)).toEqual(nothing);
  }, 60_000);

  it('a send with nothing taken back is shown, more explored since or not, and another level’s take-back does not stop it', async () => {
    // Purpose: only a take-back refuses: a growth since the read, or a Hide again on another level, lets the send through.
    const t = await freshTable();
    const place = must(await world.admin.from('places').insert({ campaign_id: t.campaignId, name: 'The Eel Cellar' }).select('id').single()).id as string;
    const other = (await level(t.campaignId, place)).grid;
    const view = await firstCopy(t, 'one square');
    const painted = await asOf(t);
    await ok(as(world.gm, stepParty, { campaignId: t.campaignId, group: 1, gridId: t.grid, path: [[2, 1]] as const }));
    const elsewhere = await ok(as(world.gm, revealGrid, { campaignId: t.campaignId, gridId: other, label: '', squares: [[0, 0]] as const }));
    await ok(as(world.gm, hideGridReveal, { campaignId: t.campaignId, revealId: elsewhere.id }));
    const next = await ok(send(t, view, painted, 'two squares'));
    expect(await playerGets(t)).toEqual({ rows: [next], files: ['two squares'] });
  });

  it('a send that does not say what it was painted from is refused, and a copy cannot be made shown', async () => {
    // Purpose: an app of before sends no value: the safe answer is no, and its copies, shown from their making, are refused.
    const t = await freshTable();
    const view = await firstCopy(t, 'one square');
    const copies = async () => must(await world.admin.from('assets').select('id').eq('campaign_id', t.campaignId).eq('kind', 'mapView')).length;
    // This app starts no copy for a picture it can't say that of.
    expect(await send(t, view, null, 'who knows')).toMatchObject({ ok: false, reason: 'stale' });
    expect(await copies()).toBe(1);
    const loose = await ok(send(t, null, await asOf(t), 'who knows'));
    expect((await world.gm.db.rpc('send_level_view', { grid: t.grid, asset: view })).error).not.toBeNull();
    expect((await world.gm.db.rpc('send_level_view', { grid: t.grid, replaces: view, asset: loose, as_of: null as unknown as number })).error?.code).toBe('GR409');
    expect((await world.gm.db.rpc('set_level_group_view', { grid: t.grid, party_group: 1, asset: loose })).error?.code).toBe('GR409');
    expect((await world.gm.db.from('assets').insert({ campaign_id: t.campaignId, kind: 'mapView', name: 'Shown at once', visibility: 'users' }).select('id')).error).not.toBeNull();
    // Nor shown by hand after it, nor made something else; and nothing else is made a copy.
    expect(must(await world.gm.db.from('assets').update({ visibility: 'users' }).eq('id', loose).select('id'))).toEqual([]);
    expect(must(await world.gm.db.from('assets').update({ kind: 'map', visibility: 'all' }).eq('id', loose).select('id'))).toEqual([]);
    expect((await world.gm.db.from('assets').update({ kind: 'mapView' }).eq('id', t.map).select('id')).error?.code).toBe('42501');
    expect(must(await world.admin.from('assets').select('kind, visibility').in('id', [loose, t.map]).order('kind'))).toEqual([{ kind: 'map', visibility: 'gm' }, { kind: 'mapView', visibility: 'gm' }]);
    expect((await playerGets(t)).files).toEqual(['one square']);
  });

  it('a copy whose file is not there is never shown, and is sent again as the same copy', async () => {
    // Purpose: a try whose upload failed leaves the copy it started. No send or tie shows it without its file; the next
    // try of the same picture uses it again, so failed tries do not pile up.
    const t = await freshTable();
    const start = async () => must(await world.gm.db.rpc('start_level_copy', { grid: t.grid, copy_name: 'The players’ map' })) as string;
    const again = (viewAssetId: string | null, started: string, as_of: number | null, words: string) =>
      as(world.gm, sendLevelView, { campaignId: t.campaignId, gridId: t.grid, viewAssetId, asOf: as_of, name: 'The players’ map', image: picture(words), started });
    const first = await start();
    expect(await tie(t, first, await asOf(t))).toMatchObject({ ok: false, reason: 'failed' });
    expect(await tiedNow(t.grid)).toBeNull();
    expect(await ok(again(null, first, await asOf(t), 'one square'))).toBe(first);
    await ok(tie(t, first, await asOf(t)));
    expect(await playerGets(t)).toEqual({ rows: [first], files: ['one square'] });
    // The tie went but its answer was lost: the same try again is the same copy, shown, its file as it was.
    expect(await ok(again(null, first, await asOf(t), 'one square'))).toBe(first);
    await ok(tie(t, first, await asOf(t)));
    expect(await playerGets(t)).toEqual({ rows: [first], files: ['one square'] });
    // The same for a send in a copy's place.
    const next = await start();
    expect((await world.gm.db.rpc('send_level_view', { grid: t.grid, replaces: first, asset: next, as_of: await asOf(t) })).error).not.toBeNull();
    expect(await tiedNow(t.grid)).toBe(first);
    expect(await ok(again(first, next, await asOf(t), 'two squares'))).toBe(next);
    expect(await playerGets(t)).toEqual({ rows: [next], files: ['two squares'] });
    expect(must(await world.admin.from('assets').select('id').eq('campaign_id', t.campaignId).eq('kind', 'mapView'))).toHaveLength(1);
  });

  it('a started copy that players have already, or that was replaced since, is answered as stale, never as a fault to try again', async () => {
    // Purpose (second review of #1925, finding 2): the answer of a send or tie was lost, and the map was read again
    // before the next try. Tried as a fault, it went on every 2 seconds without end.
    const t = await freshTable();
    const first = await firstCopy(t, 'one square');
    const now = await asOf(t);
    const again = (viewAssetId: string, started: string) =>
      as(world.gm, sendLevelView, { campaignId: t.campaignId, gridId: t.grid, viewAssetId, asOf: now, name: 'The players’ map', image: picture('again'), started });
    // In its own place: storage refuses its file, and the database the copy.
    expect(await again(first, first)).toMatchObject({ ok: false, reason: 'stale' });
    expect(await playerGets(t)).toEqual({ rows: [first], files: ['one square'] });
    // Replaced by another device's, and gone, row and file.
    const next = await ok(send(t, first, now, 'two squares'));
    expect(await rowsOf([first])).toEqual([]);
    expect(await again(next, first)).toMatchObject({ ok: false, reason: 'stale' });
    expect(await as(world.gm, setLevelView, { campaignId: t.campaignId, gridId: t.grid, group: 1, assetId: first, asOf: now, again: true })).toMatchObject({ ok: false, reason: 'stale' });
    expect(await playerGets(t)).toEqual({ rows: [next], files: ['two squares'] });
  });

  it('a late upload never replaces the file of a copy players see, nor of one held back', async () => {
    // Purpose: the file is written before the database is asked, so storage itself refuses to write over a tied copy.
    const t = await freshTable();
    const view = await firstCopy(t, 'one square');
    const over = () => world.gm.db.storage.from(FILES_BUCKET).upload(assetPath(t.campaignId, view), picture('late'), { upsert: true, contentType: 'image/png' });
    expect((await over()).error).not.toBeNull();
    expect((await playerGets(t)).files).toEqual(['one square']);
    await undoOf(t, 'grid_moves', await TAKE_BACKS[0]!.show(t));
    expect((await over()).error).not.toBeNull();
    expect(await fileOf(t, view)).toBe('one square');
  });

  it('of two devices of the GM, the older picture never takes the newer one’s place', async () => {
    // Purpose: both knew the same copy; the first to send wins, and the other is told to read again.
    const t = await freshTable();
    const view = await firstCopy(t, 'one square');
    const older = await asOf(t);
    await TAKE_BACKS[0]!.show(t);
    const newer = await ok(send(t, view, await asOf(t), 'three squares'));
    expect(await send(t, view, older, 'one square, late')).toMatchObject({ ok: false, reason: 'stale' });
    expect(await playerGets(t)).toEqual({ rows: [newer], files: ['three squares'] });
    // The same at a first copy: the group has one by now.
    const loose = await ok(send(t, null, older, 'one square, late'));
    expect(await tie(t, loose, older)).toMatchObject({ ok: false, reason: 'stale' });
    expect(await playerGets(t)).toEqual({ rows: [newer], files: ['three squares'] });
  });

  it('a send writes no log line, and the Undo of the first tie still works after it', async () => {
    // Purpose: hard rule 4: a send changes the group's copy quietly, so it must not make the tie "changed since".
    const t = await freshTable();
    const view = await firstCopy(t, 'one square');
    const lines = async () => must(await world.admin.from('events').select('id').eq('campaign_id', t.campaignId)).length;
    const before = await lines();
    await ok(send(t, view, await asOf(t), 'one square, again'));
    expect(await lines()).toBe(before);
    await undoOf(t, 'level_grid_views', must(await world.admin.from('level_grid_views').select('id').eq('grid_id', t.grid).single()).id as string);
    expect(await playerGets(t)).toEqual(nothing);
  });

  it('the count of take-backs is the GM’s alone, and a player starts no copy', async () => {
    // Purpose: nothing a player reads says that something was taken back.
    const t = await freshTable();
    await TAKE_BACKS[1]!.back(t, await TAKE_BACKS[1]!.show(t));
    expect(await asOf(t)).toBe(1);
    expect((await world.playerA.db.rpc('level_take_backs', { campaign: t.campaignId })).data).toEqual([]);
    expect((await world.playerA.db.rpc('start_level_copy', { grid: t.grid, copy_name: 'x' })).error?.code).toBe('42501');
  });
});

describe("a players' copy deleted: replaced by a newer one, or never shown (#1925; hard rule 4's list, 15)", () => {
  it('goes, row and file, and one an earlier send left behind goes with the next', async () => {
    // Purpose: Francis's ruling of 2026-12-23: replaced copies do not pile up, and a device that stopped between the
    // send and the deletion leaves nothing for good.
    const t = await freshTable();
    const first = await firstCopy(t, 'one');
    const second = await ok(send(t, first, await asOf(t), 'two'));
    expect([await rowsOf([first, second]), await fileOf(t, first), await fileOf(t, second)]).toEqual([[second], null, 'two']);
    // A device that sends and stops there: the copy it replaced stays, the GM's alone, until the next send.
    const third = must(await world.gm.db.rpc('start_level_copy', { grid: t.grid, copy_name: 'The players’ map' })) as string;
    expect((await world.gm.db.storage.from(FILES_BUCKET).upload(assetPath(t.campaignId, third), picture('three'))).error).toBeNull();
    expect((await world.gm.db.rpc('send_level_view', { grid: t.grid, replaces: second, asset: third, as_of: await asOf(t) })).data).toEqual([second]);
    expect(await fileOf(t, second)).toBe('two');
    expect(await playerGets(t)).toEqual({ rows: [third], files: ['three'] });
    const fourth = await ok(send(t, third, await asOf(t), 'four'));
    expect(await rowsOf([first, second, third, fourth])).toEqual([fourth]);
    expect([await fileOf(t, second), await fileOf(t, third), await fileOf(t, fourth)]).toEqual([null, null, 'four']);
  });

  it('one never shown goes too, row and file, at a send once it is an hour old', async () => {
    // Purpose: Francis's second ruling of 2026-12-23: a refused or failed send leaves a copy no player ever had. One
    // younger than an hour may still be on its way from another device, so it is not named yet.
    const t = await freshTable();
    const first = await firstCopy(t, 'one');
    const start = async () => must(await world.gm.db.rpc('start_level_copy', { grid: t.grid, copy_name: 'The players’ map' })) as string;
    const [old, noFile, young] = [await start(), await start(), await start()];
    expect((await world.gm.db.storage.from(FILES_BUCKET).upload(assetPath(t.campaignId, old), picture('never seen'))).error).toBeNull();
    runSql(sqlTarget(), `update private.unshown_copies set made_at = now() - interval '2 hours' where asset_id in ('${old}', '${noFile}')`);
    const second = await ok(send(t, first, await asOf(t), 'two'));
    expect(await rowsOf([first, old, noFile, young, second])).toEqual([young, second].sort());
    expect([await fileOf(t, old), await fileOf(t, second)]).toEqual([null, 'two']);
    // The hour is the database's own rule: the young one, with no file, stays when asked for by name too.
    expect((await world.gm.db.rpc('delete_spare_copies', { campaign: t.campaignId, copies: [young] })).data).toBe(0);
    expect(await rowsOf([young])).toEqual([young]);
  });

  it('one never shown is refused as stale once another device may be deleting it, and still goes under the hour', async () => {
    // Purpose (review of 0a2b8ed30, finding 2): a device that failed for an hour could show its copy at the moment another
    // one deletes the file: players then had a copy with no picture. It stops ten minutes before that, and starts anew.
    const t = await freshTable();
    const first = await firstCopy(t, 'one');
    const started = async (minutes: number) => {
      const id = must(await world.gm.db.rpc('start_level_copy', { grid: t.grid, copy_name: 'The players’ map' })) as string;
      runSql(sqlTarget(), `update private.unshown_copies set made_at = now() - interval '${minutes} minutes' where asset_id = '${id}'`);
      return id;
    };
    const now = await asOf(t);
    const again = (id: string) => as(world.gm, sendLevelView, { campaignId: t.campaignId, gridId: t.grid, viewAssetId: first, asOf: now, name: 'The players’ map', image: picture('late'), started: id });
    expect(await again(await started(55))).toMatchObject({ ok: false, reason: 'stale' });
    expect(await playerGets(t)).toEqual({ rows: [first], files: ['one'] });
    const inTime = await started(45);
    expect(await ok(again(inTime))).toBe(inTime);
    expect(await playerGets(t)).toEqual({ rows: [inTime], files: ['late'] });
  });

  it('never one that was shown once and then taken off its level', async () => {
    // Purpose: the ruling covers a copy never shown, and no other. Shown by a send and then taken off its level, a copy is
    // on no list: neither named at a send nor deleted when asked for by name.
    const t = await freshTable();
    const tied = await firstCopy(t, 'one');
    const spare = await ok(send(t, tied, await asOf(t), 'two'));
    await ok(as(world.gm, setLevelView, { campaignId: t.campaignId, gridId: t.grid, group: 1, assetId: null, asOf: null }));
    expect(await tiedNow(t.grid)).toBeNull();
    expect(must(await world.admin.from('assets').select('visibility').eq('id', spare))).toEqual([{ visibility: 'gm' }]);
    // On neither list, so its age never matters.
    const lists = `select (select count(*) from private.unshown_copies where asset_id = '${spare}')::int + (select count(*) from private.replaced_copies where asset_id = '${spare}')::int as n`;
    expect((JSON.parse(runSql(sqlTarget(), lists)) as { n: number }[])[0]!.n).toBe(0);
    const next = await firstCopy(t, 'three');
    const last = await ok(send(t, next, await asOf(t), 'four'));
    // Its file gone as well, it stays when asked for by name.
    await world.gm.db.storage.from(FILES_BUCKET).remove([assetPath(t.campaignId, spare)]);
    expect((await world.gm.db.rpc('delete_spare_copies', { campaign: t.campaignId, copies: [spare, last, t.map] })).data).toBe(0);
    expect(await rowsOf([spare, last, t.map])).toEqual([spare, last, t.map].sort());
  });

  it('never the newest copy, a copy held back, one whose file remains, nor the GM’s map', async () => {
    // Purpose: the closed list allows a replaced copy and one never shown: asked by name for any other, or for one whose
    // file is still there, the database deletes nothing.
    const t = await freshTable();
    expect((await world.gm.db.storage.from(FILES_BUCKET).upload(assetPath(t.campaignId, t.map), picture('the whole plan'))).error).toBeNull();
    const old = await firstCopy(t, 'one');
    const newest = must(await world.gm.db.rpc('start_level_copy', { grid: t.grid, copy_name: 'x' })) as string;
    expect((await world.gm.db.storage.from(FILES_BUCKET).upload(assetPath(t.campaignId, newest), picture('two'))).error).toBeNull();
    must(await world.gm.db.rpc('send_level_view', { grid: t.grid, replaces: old, asset: newest, as_of: await asOf(t) }));
    const loose = must(await world.gm.db.rpc('start_level_copy', { grid: t.grid, copy_name: 'x' })) as string;
    expect((await world.gm.db.storage.from(FILES_BUCKET).upload(assetPath(t.campaignId, loose), picture('never seen'))).error).toBeNull();
    const all = [old, newest, loose, t.map];
    const ask = async (person: Person, copies: string[]) => person.db.rpc('delete_spare_copies', { campaign: t.campaignId, copies });
    // The replaced one's file is still there, so its row stays too: no file is ever left without its row.
    expect((await ask(world.gm, all)).data).toBe(0);
    expect(await rowsOf(all)).toEqual([...all].sort());
    // Storage refuses to remove the file of the copy players see.
    await world.gm.db.storage.from(FILES_BUCKET).remove([assetPath(t.campaignId, newest)]);
    expect(await fileOf(t, newest)).toBe('two');
    // Held back by a take-back, it is still the group's, and stays.
    await TAKE_BACKS[1]!.back(t, await TAKE_BACKS[1]!.show(t));
    await world.gm.db.storage.from(FILES_BUCKET).remove([assetPath(t.campaignId, newest), assetPath(t.campaignId, old)]);
    expect((await ask(world.playerA, [old])).error?.code).toBe('42501');
    expect((await ask(world.gm, all)).data).toBe(1);
    expect(await rowsOf(all)).toEqual([newest, loose, t.map].sort());
    expect([await fileOf(t, newest), await fileOf(t, t.map)]).toEqual(['two', 'the whole plan']);
  });
});
