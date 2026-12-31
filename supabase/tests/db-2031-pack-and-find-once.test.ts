// Issue #2031: a new pack is made once, and a find is given once, when their request arrives twice under one request id
// (public.import_pack, public.give_find). A local database, CI's or the TEST project; invented names.
//   Purpose:
//   1. Two overlapping copies of one import make one pack, and both answer with it; so does a copy sent again later.
//   2. Two requests still make two packs, also of the same file; so do two parts of one request, and an import with no
//      request id. Another person's request under the same id makes their own pack.
//   3. A pack deleted since is made anew: the copy never answers with a pack that is gone.
//   4. Two overlapping copies of one find make one line and pay the coin once, and both answer with the same event; a
//      copy sent again later changes nothing. Two requests give it twice.
//   5. The app's import command sends its request id: run again under the same id, it answers with the first pack. It
//      still writes no log line.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { runCommand } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import type { Db } from '../../src/core/supabase.ts';
import { importPack } from '../../src/modules/library/library.ts';
import { readPackJson } from '../../src/modules/library/packFile.ts';
import { sendTwiceAtOnce, tagged } from './sendTwice.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

let world: World;

beforeAll(async () => {
  world = await buildWorld();
}, 300_000);
afterAll(async () => {
  if (world) await world.admin.from('packs').delete().like('name', 'Reed Once%').in('owner_user_id', [world.gm.id, world.playerA.id]);
  await tearDownWorld(world);
}, 60_000);

const file = (name: string) => ({
  meta: { name, version: '1', kind: 'setting', format_version: 4 },
  entries: [{ kind: 'item', pack_entry_id: 'reed-hook', name: 'Reed hook', data: { id: 'reed-hook', name: 'Reed hook' } }],
});
const packsNamed = async (name: string) => must(await world.admin.from('packs').select('id, owner_user_id').eq('name', name)) as { id: string; owner_user_id: string }[];
/** One send on a fresh connection, so each is the first part of its request. */
const importOnce = (person: Person, requestId: string, name: string) => tagged(person, 'library.import', requestId).rpc('import_pack', file(name));

describe('1. one import', () => {
  it('sent twice at once, then again, makes one pack with one answer', async () => {
    const requestId = crypto.randomUUID();
    const answers = await sendTwiceAtOnce(`public.profiles where id = '${world.gm.id}'`, () => importOnce(world.gm, requestId, 'Reed Once A'));
    const made = await packsNamed('Reed Once A');
    expect(made).toHaveLength(1);
    expect(answers).toEqual([made[0]!.id, made[0]!.id]);
    expect(must(await importOnce(world.gm, requestId, 'Reed Once A'))).toBe(made[0]!.id);
    expect(await packsNamed('Reed Once A')).toHaveLength(1);
    expect(must(await world.admin.from('library_entries').select('pack_entry_id').eq('pack_id', made[0]!.id))).toHaveLength(1);
  }, 90_000);
});

describe("5. the app's own import", () => {
  it('sends its request id, so the same command sent again answers with the first pack, and writes no log line', async () => {
    const db = world.gm.db as unknown as Db;
    const user = await loadCurrentUser(db);
    const read = readPackJson(JSON.stringify({ format: 'tabletop-pack', formatVersion: 2, meta: { name: 'Reed Once G', version: '1' }, conditions: [{ id: 'soaked', name: 'Soaked' }] }));
    if (!read.ok) throw new Error(read.message);
    const requestId = crypto.randomUUID();
    const send = () => runCommand(createAppRegistry(), db, user, importPack, { pack: read.pack }, { requestId });
    const first = await send();
    const again = await send();
    expect(first).toEqual({ ok: true, value: expect.any(String) });
    expect(again).toEqual(first);
    expect(await packsNamed('Reed Once G')).toHaveLength(1);
    expect(must(await world.admin.from('events').select('id').eq('request_id', requestId))).toEqual([]);
  });
});

describe('2. other imports', () => {
  it('two requests, two parts of one request, and two with no request id each make their own pack', async () => {
    must(await importOnce(world.gm, crypto.randomUUID(), 'Reed Once B'));
    must(await importOnce(world.gm, crypto.randomUUID(), 'Reed Once B'));
    expect(await packsNamed('Reed Once B')).toHaveLength(2);

    const oneRequest = tagged(world.gm, 'library.import', crypto.randomUUID());
    must(await oneRequest.rpc('import_pack', file('Reed Once C')));
    must(await oneRequest.rpc('import_pack', file('Reed Once C')));
    expect(await packsNamed('Reed Once C')).toHaveLength(2);

    must(await world.gm.db.rpc('import_pack', file('Reed Once D')));
    must(await world.gm.db.rpc('import_pack', file('Reed Once D')));
    expect(await packsNamed('Reed Once D')).toHaveLength(2);
  });

  it("another person's request under the same id makes their own pack", async () => {
    const requestId = crypto.randomUUID();
    must(await importOnce(world.gm, requestId, 'Reed Once E'));
    must(await importOnce(world.playerA, requestId, 'Reed Once E'));
    expect((await packsNamed('Reed Once E')).map((p) => p.owner_user_id).sort()).toEqual([world.gm.id, world.playerA.id].sort());
  });
});

describe('3. a pack deleted since', () => {
  it('is made anew by a copy of its import', async () => {
    const requestId = crypto.randomUUID();
    const first = must(await importOnce(world.gm, requestId, 'Reed Once F')) as string;
    must(await world.gm.db.from('packs').delete().eq('id', first).select('id'));
    const second = must(await importOnce(world.gm, requestId, 'Reed Once F'));
    expect((await packsNamed('Reed Once F')).map((p) => p.id)).toEqual([second]);
  });
});

describe('4. one find', () => {
  it('sent twice at once, then again, makes one line and pays once; another request gives it again', async () => {
    const pack = must(await world.admin.from('packs').insert({ owner_user_id: world.gm.id, name: 'Reed Once rules', version: '1', kind: 'setting' }).select('id').single()).id as string;
    must(
      await world.admin.from('library_entries').insert({
        pack_id: pack, kind: 'rulesSet', pack_entry_id: 'reed-once', name: 'Reed once',
        data: { id: 'reed-once', name: 'Reed once', currency: [{ key: 'heron', label: 'herons', valueInBase: 1 }] },
      }).select('id'),
    );
    must(await world.admin.from('campaign_packs').insert({ campaign_id: world.campaignId, pack_id: pack, pack_name: 'Reed Once rules' }).select('id'));
    const place = must(await world.admin.from('places').insert({ campaign_id: world.campaignId, name: 'The reed hall' }).select('id').single()).id as string;
    must(await world.admin.from('purses').update({ coins: { heron: 1 } }).eq('actor_id', world.wrenId).select('id'));
    const things = [{ name: 'A bent reed hook', qty: 1 }];
    const give = (requestId: string) =>
      tagged(world.gm, 'find.give', requestId).rpc('give_find', { campaign: world.campaignId, to_actor: world.wrenId, place, things, coins: { heron: 5 }, rows: ['0:thing', '1:coin'] });
    const held = async () => ({
      lines: must(await world.admin.from('inventory_lines').select('id').eq('actor_id', world.wrenId).eq('name', 'A bent reed hook')).length,
      coins: must(await world.admin.from('purses').select('coins').eq('actor_id', world.wrenId).single()).coins,
    });
    const requestId = crypto.randomUUID();
    const answers = await sendTwiceAtOnce(`public.actors where id = '${world.wrenId}'`, () => give(requestId));
    expect(answers[0]).toEqual(expect.any(String));
    expect(answers[1]).toBe(answers[0]);
    expect(await held()).toEqual({ lines: 1, coins: { heron: 6 } });
    expect(must(await give(requestId))).toBe(answers[0]);
    expect(await held()).toEqual({ lines: 1, coins: { heron: 6 } });
    must(await give(crypto.randomUUID()));
    expect(await held()).toEqual({ lines: 2, coins: { heron: 11 } });
  }, 90_000);
});
