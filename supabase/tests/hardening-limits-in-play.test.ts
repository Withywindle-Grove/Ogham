// The hardening limits together (#1604 to #1610): they stop a script, never a table at play. Each person writes through
// the app's own commands as a plain client, so a refusal at the write limit (#1606) fails the test. TEST project or a
// local database only; invented content.
//
// Purposes, one sentence each:
//   - Importing a pack, attaching it, keeping its pictures and updating it stay far below 120 writes, however many entries it has.
//   - A GM's busy round of a fight (two changes of hit points, a status and a roll for each of 12 fighters, and undos) is never refused.
//   - Players and the GM on one internet address each have their own 120 writes a minute.
//   - The longest texts a pack may hold are stored, reach a character's things whole, and leave the character saveable.
//   - A pack over each limit (#1609) is refused in the app's words for that limit (#2059), so the two sides can't drift apart.
import { createClient } from '@supabase/supabase-js';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { runCommand, TOO_LONG } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import { packPicturePath } from '../../src/core/files.ts';
import { recordRoll } from '../../src/core/rolls.ts';
import type { Db } from '../../src/core/supabase.ts';
import { undoChange } from '../../src/core/undo.ts';
import { editCharacter, toCharacterRef, type CharacterRef } from '../../src/modules/characters/commands.ts';
import { setHp } from '../../src/modules/characters/hp.ts';
import { addStatus } from '../../src/modules/expedition/statusPlay.ts';
import { addItem } from '../../src/modules/inventory/inventory.ts';
import { attachPack } from '../../src/modules/library/campaignPacks.ts';
import { importPack, updatePack } from '../../src/modules/library/library.ts';
import { readPackJson, type ReadPack } from '../../src/modules/library/packFile.ts';
import { runSql } from './sqlQuery.mjs';
import { sqlTarget } from './sqlTarget.ts';
import { readTestProject } from './testProject.ts';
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
  expect(await refused(pack(110, words(245 * 1024)))).toContain('This pack is too large to save. A pack can be at most 25 MB. Nothing was saved.');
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
