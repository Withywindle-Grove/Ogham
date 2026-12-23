// #1925 (hard rule 5): a picture painted before a take-back is never shown after it. TEST project or CI's local
// database; invented places, squares and people. Each picture holds its own words, so a test reads which one a player
// gets. In plain words:
//   * a picture painted, then an Undo of a move, a Hide again or an Undo of a reveal, then the send: players get no
//     picture, neither the asset's row nor the file.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { runCommand, type CurrentUser } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import { assetPath, FILES_BUCKET } from '../../src/core/files.ts';
import type { Db } from '../../src/core/supabase.ts';
import { undoChange } from '../../src/core/undo.ts';
import { addLevelGrid, hideGridReveal, placeParty, revealGrid, sendLevelView, setLevelView, stepParty } from '../../src/modules/expedition/dungeonMaps.ts';
import { loadGroupPlaces } from '../../src/modules/expedition/placePlay.ts';
import { startExpedition } from '../../src/modules/expedition/play.ts';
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

/** A fresh campaign: the GM and Player A with Wenna Rook, at the Reed Stair, its grid kept and the party on it. */
async function freshTable() {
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
  const trip = (await ok(as(world.gm, startExpedition, { campaignId, mode: 'dungeon', place: 'The Reed Stair' }))).id;
  const placeId = (await loadGroupPlaces(asDb(world.gm), campaignId, trip))!.get(1)!.placeId!;
  const grid = await level(campaignId, placeId);
  await ok(as(world.gm, placeParty, { campaignId, group: 1, gridId: grid, at: [1, 1] as const }));
  return { campaignId, grid };
}
type Table = Awaited<ReturnType<typeof freshTable>>;

async function level(campaignId: string, placeId: string): Promise<string> {
  const map = must(await world.admin.from('assets').insert({ campaign_id: campaignId, kind: 'map', name: 'A plan', visibility: 'gm' }).select('id').single()).id as string;
  must(await world.admin.from('places').update({ map_asset_id: map }).eq('id', placeId).select());
  return (await ok(as(world.gm, addLevelGrid, { campaignId, placeId, assetId: map, width: 10, height: 8, feet: 5, pixels: 70, walls: [], doors: [] }))).id;
}

const picture = (words: string) => new Blob([words], { type: 'image/png' });
const send = (t: Table, viewAssetId: string | null, words: string) =>
  as(world.gm, sendLevelView, { campaignId: t.campaignId, gridId: t.grid, viewAssetId, name: 'The players’ map', image: picture(words) });
async function firstCopy(t: Table, words: string): Promise<string> {
  const view = await ok(send(t, null, words));
  await ok(as(world.gm, setLevelView, { campaignId: t.campaignId, gridId: t.grid, group: 1, assetId: view }));
  return view;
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

/** Each take-back the database of `main` knows: what is shown first, then taken back. */
const TAKE_BACKS: { name: string; show: (t: Table) => Promise<string>; back: (t: Table, id: string) => Promise<unknown> }[] = [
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
];

beforeAll(async () => {
  world = await buildWorld();
}, 300_000);

afterAll(async () => {
  await tearDownWorld(world);
}, 60_000);

describe('a picture painted before a take-back (#1925, hard rule 5)', () => {
  for (const { name, show, back } of TAKE_BACKS) {
    it(`${name}: a picture painted before it and sent after it never reaches players`, async () => {
      // Purpose: the leak itself. The GM's device paints with the squares clear, the take-back lands, the send comes
      // after it: the copy stays held back, row and file.
      const t = await freshTable();
      const view = await firstCopy(t, 'one square');
      expect((await playerGets(t)).files).toEqual(['one square']);
      const shown = await show(t);
      await back(t, shown);
      expect(await playerGets(t)).toEqual(nothing);
      await send(t, view, 'the squares taken back');
      expect(await playerGets(t)).toEqual(nothing);
    });
  }
});
