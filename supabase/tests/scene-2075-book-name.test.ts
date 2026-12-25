// The book's name of a magic item (#2075; migration 20261226021619_scene_2075_book_name.sql; hard rule 5). The rules as a
// player and a GM meet them are the shared scenarios of bookName.scenario.ts (src/testing/scenarios, run on this database
// by scenarios.test.ts). Here: what only the real database can answer. A local stack or the TEST project; invented names.
//   Purpose:
//   1. An item deleted while its send waits for another send goes to nobody: the send is refused, and no line has the
//      name the send gave it.
//   2. A line dropped before a pack update and put back after it has the name and the counting words it had.
//   3. An item that started unidentified and whose name the GM told, dropped and put back, keeps the name told: an Undo
//      takes back no fact the players know (#1510, Francis's ruling of 2026-12-22).
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { runCommand, type Command, type CurrentUser } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import type { Db } from '../../src/core/supabase.ts';
import { undoChange } from '../../src/core/undo.ts';
import { giveFind } from '../../src/modules/expedition/findSend.ts';
import { removeItem, tellItem, type LineRef } from '../../src/modules/inventory/inventory.ts';
import { runSqlLater } from './sqlHold.mjs';
import { runSql } from './sqlQuery.mjs';
import { sqlTarget } from './sqlTarget.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

type Row = Record<string, unknown>;
let world: World;
let pack = '';
let place = '';
const registry = createAppRegistry();
const asDb = (person: Person) => person.db as unknown as Db;

async function run<I, T, O>(person: Person, command: Command<I, T, O>, input: I) {
  return runCommand(registry, asDb(person), (await loadCurrentUser(asDb(person))) as CurrentUser, command, input);
}
async function ok<I, T, O>(person: Person, command: Command<I, T, O>, input: I): Promise<O> {
  const done = await run(person, command, input);
  if (!done.ok) throw new Error(done.message);
  return done.value;
}

const item = async (id: string, data: Row) =>
  must(await world.admin.from('library_entries').insert({ pack_id: pack, kind: 'item', pack_entry_id: id, name: String(data.name), data: { id, category: 'gear', ...data } as never }).select('id').single()).id as string;
const send = (libraryEntryId: string, more: Row = {}) => ({ campaignId: world.campaignId, to: world.wrenId, placeId: place, things: [{ libraryEntryId, qty: 1, ...more } as never], coins: {}, rows: [] });
const wrens = async () => must(await world.admin.from('inventory_lines').select('*').eq('actor_id', world.wrenId)) as unknown as Row[];
const lineFrom = async (entry: string) => (await wrens()).find((l) => l.library_entry_id === entry)!;
const refOf = (line: Row): LineRef => ({ id: String(line.id), version: Number(line.version), carrier: { campaignId: world.campaignId, actorId: world.wrenId, locationId: null, ownerUserId: world.playerA.id, archived: false } });

/** Wren's player drops the line, `meanwhile` happens, and the GM's Undo puts it back. */
async function dropAndPutBack(entry: string, meanwhile: () => Promise<unknown> = async () => undefined): Promise<Row> {
  const line = await lineFrom(entry);
  await ok(world.playerA, removeItem, { line: refOf(line), qty: Number(line.qty), of: Number(line.qty) });
  await meanwhile();
  const [dropped] = must(await world.admin.from('events').select('id, actor_user_id').eq('target_id', String(line.id)).eq('type', 'inventory.remove'));
  await ok(world.gm, undoChange, { campaignId: world.campaignId, eventId: dropped!.id, authorUserId: dropped!.actor_user_id! });
  return lineFrom(entry);
}

beforeAll(async () => {
  world = await buildWorld();
  pack = must(await world.admin.from('packs').insert({ owner_user_id: world.gm.id, name: 'The Sedge Hall', kind: 'adventure' }).select('id').single()).id as string;
  must(await world.admin.from('campaign_packs').insert({ campaign_id: world.campaignId, pack_id: pack, option_choices: {}, priority: 50 }).select('id'));
  place = must(await world.admin.from('places').insert({ campaign_id: world.campaignId, name: 'The Sedge Hall' }).select('id').single()).id as string;
}, 120_000);

afterAll(async () => {
  await tearDownWorld(world);
}, 60_000);

describe('the name of a line made from an item', () => {
  // Purpose 1. The lock that a send waits for is held here, and the item deleted under it, so the order is always the same.
  it('is on no line when the item is deleted while its send waits', async () => {
    const stick = await item('sl-stick', { name: 'Weeping stick', cursed: true, appearsAs: 'A wet stick' });
    const mark = `scene-2075 hold ${crypto.randomUUID()}`;
    const other = runSqlLater(
      sqlTarget(),
      // It deletes the item once a session waits for its lock: the send has found the item by then. No clock decides it,
      // so a slow machine gives the same order; with nobody waiting for 40 s it fails.
      `do $$ begin /* ${mark} */
        perform private.lock_treasure('${world.campaignId}');
        for tries in 1..800 loop
          if exists (select 1 from pg_locks w where not w.granted and pg_backend_pid() = any (pg_blocking_pids(w.pid))) then
            delete from public.library_entries where id = '${stick}';
            return;
          end if;
          perform pg_sleep(0.05);
        end loop;
        raise exception 'No send waited for the lock.';
      end $$`,
    );
    // A failure of its own is told by the await below, not as an unhandled one while the send is still asked.
    other.catch(() => undefined);
    const held = () => runSql(sqlTarget(), `select 1 as yes from pg_stat_activity h join pg_locks l on l.pid = h.pid and l.locktype = 'advisory' and l.granted where h.query like '%${mark}%' and h.pid <> pg_backend_pid()`);
    for (let tries = 0; (JSON.parse(held()) as unknown[]).length === 0; tries += 1) {
      if (tries > 20) throw new Error('The other session never held the lock.');
    }
    const sent = await run(world.gm, giveFind, send(stick, { name: 'Stick of the drowned' }));
    await other;
    expect(sent).toMatchObject({ ok: false, message: "That item isn't in this campaign's setting rules." });
    expect(await wrens()).toEqual([]);
    expect(must(await world.admin.from('events').select('id').eq('campaign_id', world.campaignId).eq('type', 'find.give'))).toEqual([]);
  }, 60_000);

  // Purpose 2.
  it('comes back from an Undo with the counting words it had', async () => {
    const torch = await item('sl-torch', { name: 'Torches', bundle: 6, unitName: 'torch', pluralName: 'torches' });
    await ok(world.gm, giveFind, send(torch));
    const pitch = { name: 'Pitch torches', data: { id: 'sl-torch', category: 'gear', name: 'Pitch torches', bundle: 6, unitName: 'pitch torch', pluralName: 'pitch torches' } };
    const back = await dropAndPutBack(torch, async () => must(await world.admin.from('library_entries').update(pitch as never).eq('id', torch).select('id')));
    expect(back).toMatchObject({ name: 'torch', item_data: { unitName: 'torch', pluralName: 'torches' } });
  });

  // Purpose 3. The name told is the item's own, not the one the send gave it.
  it('is still the name told when a told item comes back from an Undo', async () => {
    const comb = await item('sl-comb', { name: 'Weeping comb', cursed: true, appearsAs: 'A bone comb' });
    await ok(world.gm, giveFind, send(comb, { name: 'Comb of the drowned' }));
    await ok(world.gm, tellItem, { line: refOf(await lineFrom(comb)), fact: 'name' });
    expect(await lineFrom(comb)).toMatchObject({ name: 'Weeping comb', identified: true });
    expect(await dropAndPutBack(comb)).toMatchObject({ name: 'Weeping comb', identified: true });
  });
});
