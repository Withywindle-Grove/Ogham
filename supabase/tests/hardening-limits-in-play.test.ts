// The hardening limits together (#1604 to #1610): they stop a script, never a table at play. Each person writes through
// the app's own commands as a plain client, so a refusal at the write limit (#1606) fails the test. TEST project or a
// local database only; invented content.
//
// Purposes, one sentence each:
//   - Importing a pack, attaching it, keeping its pictures and updating it stay far below 120 writes, however many entries it has.
//   - A GM's busy round of a fight (two changes of hit points, a status and a roll for each of 12 fighters, and undos) is never refused.
//   - A map picture sent again to a group is one counted write, so a busy map with several groups leaves the GM's others free.
//   - The two requests of a send that are not counted do nothing but for a copy that a counted request started, and only for the GM.
//   - Players and the GM on one internet address each have their own 120 writes a minute.
//   - The longest texts a pack may hold are stored, reach a character's things whole, and leave the character saveable.
//   - A pack over each limit (#1609) is refused in the app's words for that limit (#2059), so the two sides can't drift apart.
import { createClient } from '@supabase/supabase-js';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { runCommand, TOO_LONG } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import { assetPath, FILES_BUCKET, packPicturePath } from '../../src/core/files.ts';
import { recordRoll } from '../../src/core/rolls.ts';
import type { Db } from '../../src/core/supabase.ts';
import { undoChange } from '../../src/core/undo.ts';
import { editCharacter, toCharacterRef, type CharacterRef } from '../../src/modules/characters/commands.ts';
import { setHp } from '../../src/modules/characters/hp.ts';
import { addLevelGrid, sendLevelView, setLevelView } from '../../src/modules/expedition/dungeonMaps.ts';
import { startExpedition } from '../../src/modules/expedition/play.ts';
import { addStatus } from '../../src/modules/expedition/statusPlay.ts';
import { asOfGrid, loadTakeBacks } from '../../src/modules/expedition/takeBacks.ts';
import { addItem } from '../../src/modules/inventory/inventory.ts';
import { attachPack } from '../../src/modules/library/campaignPacks.ts';
import { importPack, updatePack } from '../../src/modules/library/library.ts';
import { readPackJson, type ReadPack } from '../../src/modules/library/packFile.ts';
import { runSql } from './sqlQuery.mjs';
import { sqlTarget } from './sqlTarget.ts';
import { isHosted, readTestProject } from './testProject.ts';
import { buildWorld, must, PACK_BUCKET, tearDownWorld, type Person, type World } from './world.ts';

const MOST = 120;
const FIGHTERS = 12;
const registry = createAppRegistry();
let world: World;

beforeAll(async () => {
  world = await buildWorld();
  // Plain clients, as the app's: the test world's own starts a new minute at the limit, which would hide a refusal.
  const { url, publishableKey } = readTestProject();
  for (const person of [world.gm, world.playerA, world.playerB]) {
    const { session } = (await person.db.auth.getSession()).data;
    person.db = createClient(url, publishableKey, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { headers: { Authorization: `Bearer ${session!.access_token}` } },
    });
    // A plain client holds no session of its own, and the app asks who is signed in.
    person.db.auth.getUser = (async () => ({ data: { user: session!.user }, error: null })) as typeof person.db.auth.getUser;
    person.db.auth.getSession = (async () => ({ data: { session }, error: null })) as typeof person.db.auth.getSession;
  }
}, 300_000);
afterAll(async () => {
  await world.admin.from('packs').delete().eq('owner_user_id', world.gm.id);
  await tearDownWorld(world);
}, 60_000);

const asDb = (person: Person) => person.db as unknown as Db;
async function as<I, T, O>(person: Person, command: Parameters<typeof runCommand<I, T, O>>[3], input: I): Promise<O> {
  const done = await runCommand(registry, asDb(person), await loadCurrentUser(asDb(person)), command, input);
  if (!done.ok) throw new Error(`${command.name}: ${done.message}`);
  return done.value;
}
const newMinute = (person: Person) => runSql(sqlTarget(), `delete from private.recent_writes where user_id = '${person.id}'`);
const countOf = (person: Person) =>
  (JSON.parse(runSql(sqlTarget(), `select count(*)::integer as n from private.recent_writes where user_id = '${person.id}'`)) as { n: number }[])[0]!.n;

/** Words of exactly `size` characters, all different enough that the database can't store them much smaller. */
const words = (size: number) => {
  let out = '';
  for (let n = 1; out.length < size; n += 1) out += `${((n * 2654435761) % 4294967296).toString(36)} `;
  return out.slice(0, size - 1).trimEnd().padEnd(size, '.');
};

const LONGEST = words(200_000);
function reedPack(version: string): ReadPack {
  const read = readPackJson(
    JSON.stringify({
      format: 'tabletop-pack',
      formatVersion: 2,
      meta: { name: 'Reed Almanac (limits)', version, kind: 'setting' },
      items: [
        { id: 'long-scroll', name: 'Long scroll', category: 'gear', description: LONGEST },
        ...Array.from({ length: 1_500 }, (_, n) => ({ id: `reed-${n}`, name: `Reed bundle ${n}`, category: 'gear', description: `Cut in ${version}, bundle ${n}.` })),
      ],
    }),
  );
  if (!read.ok) throw new Error(read.message);
  return read.pack;
}

async function fighters(): Promise<CharacterRef[]> {
  const rows = must(
    await world.admin
      .from('actors')
      .insert(
        Array.from({ length: FIGHTERS }, (_, n) => ({
          campaign_id: world.campaignId,
          kind: 'pc',
          name: `Reed Cutter ${n + 1}`,
          owner_type: 'user',
          owner_user_id: world.playerA.id,
          approval: 'approved',
          hp_current: 20,
          hp_max: 20,
        })),
      )
      .select(),
  );
  return rows.map(toCharacterRef);
}

it('a pack imports, attaches, keeps its pictures and updates in a handful of counted writes; its longest text reaches a character whole', { timeout: 120_000 }, async () => {
  const { gm } = world;
  newMinute(gm);
  const packId = await as(gm, importPack, { pack: reedPack('0.1') });
  await as(gm, attachPack, { campaignId: world.campaignId, packId });
  const picture = new Blob([new Uint8Array([0xff, 0xd8, 0xff, 0xd9])], { type: 'image/jpeg' });
  for (const id of ['mill', 'weir', 'ford']) {
    expect((await gm.db.storage.from(PACK_BUCKET).upload(packPicturePath(packId, id), picture, { upsert: true, contentType: 'image/jpeg' })).error).toBeNull();
  }
  await as(gm, updatePack, { packId, ownerUserId: gm.id, pack: reedPack('0.2') });
  // One write for each act, none for a picture: files do not pass the counted door.
  expect(countOf(gm)).toBeLessThanOrEqual(6);
  await gm.db.storage.from(PACK_BUCKET).remove(['mill', 'weir', 'ford'].map((id) => packPicturePath(packId, id)));

  const entry = must(await world.admin.from('library_entries').select('id, name').eq('pack_id', packId).eq('pack_entry_id', 'long-scroll').single());
  const line = await as(gm, addItem, {
    carrier: { campaignId: world.campaignId, actorId: world.wrenId, locationId: null, ownerUserId: world.playerA.id, archived: false },
    item: { libraryEntryId: entry.id as string, name: entry.name as string, category: 'gear', weightCoin: null, slots: null, stack: 1 },
    qty: 1,
    howGot: 'given',
  });
  expect(line.details.description).toBe(LONGEST);
  const wren = toCharacterRef(must(await world.admin.from('actors').select().eq('id', world.wrenId).single()));
  await as(world.playerA, setHp, { character: wren, hpCurrent: 6 });
  // Notes over the limit are refused in the approved words, whatever the database wrote.
  await expect(as(world.gm, editCharacter, { character: wren, changes: { notes: words(20_001) } })).rejects.toThrow(TOO_LONG);
});

it('a pack over each limit is refused in the words the app shows for it, and nothing of it is saved (#2059)', { timeout: 120_000 }, async () => {
  const { gm } = world;
  const pack = (count: number, notes: string): ReadPack => ({
    ...reedPack('0.1'),
    meta: { ...reedPack('0.1').meta, name: 'Reed Almanac (too large)' },
    entries: Array.from({ length: count }, (_, n) => ({ kind: 'item' as const, packEntryId: `reed-${n}`, name: `Reed ${n}`, data: { id: `reed-${n}`, name: `Reed ${n}`, notes } })),
  });
  const refused = async (tooLarge: ReadPack) => as(gm, importPack, { pack: tooLarge }).then(
    () => 'saved',
    (error: Error) => error.message,
  );
  expect(await refused(pack(1, words(257 * 1024)))).toContain('"Reed 0" is too large to save. One entry can be at most 256 KB. Nothing was saved.');
  // Never on a hosted project: it sends more than 25 MB, which took the test project's database down (24 Dec 2026).
  if (!isHosted()) expect(await refused(pack(110, words(245 * 1024)))).toContain('This pack is too large to save. A pack can be at most 25 MB. Nothing was saved.');
  expect(await refused(pack(20_001, ''))).toContain('This pack has too many entries to save. A pack can have at most 20,000. Nothing was saved.');
  expect(must(await world.admin.from('packs').select('id').eq('owner_user_id', gm.id).eq('name', 'Reed Almanac (too large)'))).toEqual([]);
});

it("a GM's busy round for 12 fighters is never refused, and counts one write a tap", { timeout: 60_000 }, async () => {
  const { gm } = world;
  const side = await fighters();
  newMinute(gm);
  for (const character of side) {
    await as(gm, recordRoll, { campaignId: world.campaignId, expression: '1d6', result: 4, purpose: 'initiative', gmOnly: true });
    await as(gm, setHp, { character, hpCurrent: 13 });
    await as(gm, addStatus, {
      target: { campaignId: world.campaignId, characters: [character], secret: false },
      status: { name: 'Mud in the eyes', condition: null, timer: null, secret: false },
    });
    await as(gm, setHp, { character, hpCurrent: 9 });
  }
  const lines = must(await gm.db.from('events').select('id').eq('campaign_id', world.campaignId).eq('type', 'character.setHp').order('seq', { ascending: false }).limit(6));
  for (const line of lines) await as(gm, undoChange, { campaignId: world.campaignId, eventId: line.id as string, authorUserId: gm.id });
  // One counted write for each tap, so a person would need two taps a second for a whole minute to reach the limit.
  expect(countOf(gm)).toBe(FIGHTERS * 4 + lines.length);
});

it('a map picture sent again to a group counts one write, not one for each of its three requests (#1925)', { timeout: 60_000 }, async () => {
  const { gm, campaignId } = { gm: world.gm, campaignId: world.campaignId };
  const map = must(await world.admin.from('assets').insert({ campaign_id: campaignId, kind: 'map', name: 'A plan', visibility: 'gm' }).select('id').single()).id as string;
  const placeId = must(await world.admin.from('places').insert({ campaign_id: campaignId, name: 'The Reed Stair', map_asset_id: map }).select('id').single()).id as string;
  await as(gm, startExpedition, { campaignId, mode: 'dungeon', placeId });
  const grid = (await as(gm, addLevelGrid, { campaignId, placeId, assetId: map, width: 10, height: 8, feet: 5, pixels: 70, walls: [], doors: [] })).id;
  const send = async (viewAssetId: string | null, words: string) =>
    as(gm, sendLevelView, {
      campaignId, gridId: grid, viewAssetId, asOf: asOfGrid(await loadTakeBacks(asDb(gm), campaignId), grid), name: 'The players’ map', image: new Blob([words], { type: 'image/png' }),
    });
  let shown = await send(null, 'first');
  await as(gm, setLevelView, { campaignId, gridId: grid, group: 1, assetId: shown, asOf: asOfGrid(await loadTakeBacks(asDb(gm), campaignId), grid) });
  newMinute(gm);
  const sends = 5;
  for (let n = 0; n < sends; n += 1) shown = await send(shown, `again ${n}`);
  expect(countOf(gm)).toBe(sends);
  // Each send did all it does: the newest copy is tied, and the ones it replaced are gone.
  expect(must(await world.admin.from('level_grid_views').select('asset_id').eq('grid_id', grid).eq('undone', false))).toEqual([{ asset_id: shown }]);
  expect(must(await world.admin.from('assets').select('id').eq('campaign_id', campaignId).eq('kind', 'mapView'))).toEqual([{ id: shown }]);
});

it('the two requests that end a send are no free way round the limit: at the limit they do nothing but for a copy a counted request started, and only for the GM (#1925)', { timeout: 60_000 }, async () => {
  const { gm, playerA, campaignId } = world;
  const map = must(await world.admin.from('assets').insert({ campaign_id: campaignId, kind: 'map', name: 'A plan', visibility: 'gm' }).select('id').single()).id as string;
  const placeId = must(await world.admin.from('places').insert({ campaign_id: campaignId, name: 'The Eel Cellar', map_asset_id: map }).select('id').single()).id as string;
  const grid = (await as(gm, addLevelGrid, { campaignId, placeId, assetId: map, width: 10, height: 8, feet: 5, pixels: 70, walls: [], doors: [] })).id;
  const as_of = asOfGrid(await loadTakeBacks(asDb(gm), campaignId), grid);
  const start = () => gm.db.rpc('start_level_copy', { grid, copy_name: 'The map' });
  const show = (person: Person, replaces: string, asset: string) => person.db.rpc('send_level_view', { grid, replaces, asset, as_of });
  const remove = (person: Person, copies: string[]) => person.db.rpc('delete_spare_copies', { campaign: campaignId, copies });
  const upload = async (copy: string) => expect((await gm.db.storage.from(FILES_BUCKET).upload(assetPath(campaignId, copy), new Blob([copy], { type: 'image/png' }), { contentType: 'image/png' })).error).toBeNull();
  const copies = async () => must(await world.admin.from('assets').select('id').eq('campaign_id', campaignId).in('id', [first, second, map])).map((a) => a.id as string).sort();

  const first = must(await start()) as string;
  await upload(first);
  await as(gm, setLevelView, { campaignId, gridId: grid, group: 1, assetId: first, asOf: as_of });
  const second = must(await start()) as string;
  await upload(second);
  const fillMinute = (person: Person) =>
    runSql(sqlTarget(), `insert into private.recent_writes (user_id, written_at) select '${person.id}', clock_timestamp() from generate_series(1, ${MOST})`);
  fillMinute(gm);
  fillMinute(playerA);

  // No player, at the limit or not, and nothing of it is done.
  for (const refused of [await show(playerA, first, second), await remove(playerA, [first, second])]) expect(refused.error).toMatchObject({ code: '42501' });
  // No new copy at the limit, and none that was never started.
  expect((await start()).error).toMatchObject({ code: 'GR429' });
  expect((await show(gm, first, crypto.randomUUID())).error).not.toBeNull();
  expect((await show(gm, first, map)).error).not.toBeNull();
  // Nothing in use, just started or the GM's own is deleted.
  expect(await remove(gm, [first, second, map])).toMatchObject({ data: 0, error: null });
  expect(await copies()).toEqual([first, second, map].sort());
  // The copy that was started and counted before the limit is shown, once.
  expect(await show(gm, first, second)).toMatchObject({ data: [first], error: null });
  expect((await show(gm, second, second)).error).not.toBeNull();
  expect((await show(gm, first, second)).error).not.toBeNull();
  // The one it replaced goes, once its file is gone.
  expect((await gm.db.storage.from(FILES_BUCKET).remove([assetPath(campaignId, first)])).error).toBeNull();
  expect(await remove(gm, [first, second, map])).toMatchObject({ data: 1, error: null });
  expect(await remove(gm, [first, second, map])).toMatchObject({ data: 0, error: null });
  expect(await copies()).toEqual([second, map].sort());
});

it('three people on one address each write 110 times in a minute, and none is refused', { timeout: 60_000 }, async () => {
  const people = [world.gm, world.playerA, world.playerB];
  people.forEach(newMinute);
  const each = MOST - 10;
  const errors = await Promise.all(
    people.map(async (person) => {
      const refused: unknown[] = [];
      for (let n = 0; n < each; n += 1) {
        const { error } = await person.db.from('profiles').update({ display_name: `Reed ${n}` }).eq('id', person.id).select('id').single();
        if (error) refused.push(error);
      }
      return refused;
    }),
  );
  expect(errors).toEqual([[], [], []]);
  expect(people.map(countOf)).toEqual([each, each, each]);
});
