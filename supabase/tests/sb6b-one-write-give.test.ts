// A give is one write (SB-6b, #888; spec speed-batch, SB-6; supabase/migrations/20261209200000_sb6b_888_one_write_give.sql).
// TEST project only; invented content. public.move_line moves a whole line, or part of a stack, in one call, and makes
// the same rows and the same log lines as the requests the app sent before (public.split_inventory_line, then an update
// of the line); a join into a stack goes through public.move_into_stack as before (supabase/tests/q2-stacks.test.ts,
// now through move_line). A stale version is refused; a player who may not move the line is refused; a retry with the
// same request changes nothing more; Undo puts a part give back.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { runCommand, type CurrentUser } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import { taggedDb } from '../../src/core/eventTags.ts';
import type { Db } from '../../src/core/supabase.ts';
import { undoChange } from '../../src/core/undo.ts';
import { moveItem, type CarrierRef } from '../../src/modules/inventory/inventory.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

let world: World;
const registry = createAppRegistry();
const asDb = (person: Person) => person.db as unknown as Db;
async function as<I, T, O>(person: Person, command: Parameters<typeof runCommand<I, T, O>>[3], input: I, requestId?: string) {
  return runCommand(registry, asDb(person), (await loadCurrentUser(asDb(person))) as CurrentUser, command, input, requestId ? { requestId } : {});
}
const wren = (): CarrierRef => ({ campaignId: world.campaignId, actorId: world.wrenId, locationId: null, ownerUserId: world.playerA.id, archived: false });
const ash = (): CarrierRef => ({ campaignId: world.campaignId, actorId: world.ashId, locationId: null, ownerUserId: world.playerB.id, archived: false });

let made = 0;
/** A one-off line on Wren, approved, of its own name (so no case finds another's line). */
async function wrenLine(qty: number, name = `Reed${(made += 1)} basket`): Promise<{ id: string; version: number; name: string }> {
  const row = must(
    await world.admin
      .from('inventory_lines')
      .insert({ campaign_id: world.campaignId, actor_id: world.wrenId, name, category: 'gear', qty, stack: 1, approval: 'approved', how_got: 'found' })
      .select('id, version'),
  )[0]!;
  return { id: row.id as string, version: row.version as number, name };
}
const lineNow = async (id: string) => must(await world.admin.from('inventory_lines').select('actor_id, qty, version').eq('id', id))[0];
/** The log lines one request wrote, as a reader compares them: no ids, stamps or versions (they differ between twins). */
async function eventsOf(requestId: string) {
  const rows = must(await world.admin.from('events').select('type, target_table, before, after').eq('request_id', requestId).order('seq'));
  const plain = (v: unknown) => {
    if (v === null || typeof v !== 'object') return v;
    return Object.fromEntries(Object.entries(v).filter(([key]) => !['id', 'version', 'updated_at', 'created_at'].includes(key)));
  };
  return rows.map((r) => ({ ...r, before: plain(r.before), after: plain(r.after) }));
}
const newest = async (person: Person, type: string) =>
  must(await person.db.from('events').select('id').eq('type', type).eq('actor_user_id', person.id).is('reverts_event_id', null).order('seq', { ascending: false }).limit(1))[0]!.id as string;

beforeAll(async () => {
  world = await buildWorld();
}, 300_000);
afterAll(async () => {
  await tearDownWorld(world);
}, 60_000);

describe('a give is one write (SB-6b)', () => {
  // Purpose: a whole line given through move_line makes the same row change and the same log lines as the update the
  // app sent before, on a twin line.
  it('a whole line: the same row and the same log lines as before', async () => {
    const one = await wrenLine(1);
    const twin = await wrenLine(1);
    const before = crypto.randomUUID();
    const old = taggedDb(asDb(world.playerA), { type: 'inventory.move', level: 'simple', requestId: before });
    // No stack to join: no answer, and no error (a failed call also gives no answer).
    expect(await old.rpc('move_into_stack', { line: twin.id, how_many: 1, to_actor: world.ashId, to_location: null as never, to_container: null as never, seen_version: twin.version })).toMatchObject({ data: null, error: null });
    must(await old.from('inventory_lines').update({ actor_id: world.ashId, location_id: null, container_line_id: null, equipped: false, version: twin.version }).eq('id', twin.id).select('id'));
    const now = crypto.randomUUID();
    const gave = await as(world.playerA, moveItem, { line: { id: one.id, carrier: wren(), version: one.version }, to: ash(), qty: 1, of: 1 }, now);
    expect(gave).toMatchObject({ ok: true, value: { id: one.id, actorId: world.ashId } });
    expect(await lineNow(one.id)).toMatchObject({ actor_id: world.ashId, qty: 1 });
    expect(await eventsOf(now)).toEqual(await eventsOf(before));
    expect((await eventsOf(now)).map((e) => e.type)).toEqual(['inventory.move']);
  });

  // Purpose: part of a stack given through move_line leaves the rest with the giver and a copy on the receiver, with the
  // same log lines as the split and the update the app sent before, on a twin line.
  it('part of a stack: the rest stays, and the same log lines as before', async () => {
    const one = await wrenLine(5);
    const twin = await wrenLine(5, one.name);
    const before = crypto.randomUUID();
    const old = taggedDb(asDb(world.playerA), { type: 'inventory.move', level: 'simple', requestId: before });
    // No stack to join: no answer, and no error (a failed call also gives no answer).
    expect(await old.rpc('move_into_stack', { line: twin.id, how_many: 2, to_actor: world.ashId, to_location: null as never, to_container: null as never, seen_version: twin.version })).toMatchObject({ data: null, error: null });
    const copy = must(await old.rpc('split_inventory_line', { line: twin.id, how_many: 2, seen_version: twin.version })) as string;
    must(await old.from('inventory_lines').update({ actor_id: world.ashId, location_id: null, container_line_id: null, equipped: false }).eq('id', copy).select('id'));
    const now = crypto.randomUUID();
    const gave = await as(world.playerA, moveItem, { line: { id: one.id, carrier: wren(), version: one.version }, to: ash(), qty: 2, of: 5 }, now);
    expect(gave).toMatchObject({ ok: true, value: { actorId: world.ashId, qty: 2 } });
    expect(await lineNow(one.id)).toMatchObject({ actor_id: world.wrenId, qty: 3 });
    expect(await eventsOf(now)).toEqual(await eventsOf(before));
    // And its Undo (the log's door) puts the count back on Wren's line and takes the copy away.
    expect(await as(world.playerA, undoChange, { campaignId: world.campaignId, eventId: await newest(world.playerA, 'inventory.move'), authorUserId: world.playerA.id })).toMatchObject({ ok: true });
    expect(await lineNow(one.id)).toMatchObject({ actor_id: world.wrenId, qty: 5 });
    expect(gave.ok && (await lineNow(gave.value.id))).toBeUndefined();
  });

  // Purpose: a give from an old copy of the line is refused as changed since, whole or part, and nothing moves.
  it('a stale version is refused', async () => {
    const one = await wrenLine(4);
    must(await world.admin.from('inventory_lines').update({ notes: 'Mended' }).eq('id', one.id).select('id'));
    expect(await as(world.playerA, moveItem, { line: { id: one.id, carrier: wren(), version: one.version }, to: ash(), qty: 4, of: 4 })).toMatchObject({ ok: false, reason: 'stale' });
    expect(await as(world.playerA, moveItem, { line: { id: one.id, carrier: wren(), version: one.version }, to: ash(), qty: 1, of: 4 })).toMatchObject({ ok: false, reason: 'stale' });
    expect(await lineNow(one.id)).toMatchObject({ actor_id: world.wrenId, qty: 4 });
  });

  // Purpose: a player who may not move the line (it is on another player's character) gets nothing moved by calling
  // move_line directly, whole or part.
  it('a player who may not move the line is refused', async () => {
    const one = await wrenLine(4);
    const whole = await world.playerB.db.rpc('move_line', { line: one.id, how_many: 4, whole: true, to_actor: world.ashId, to_location: null as never, to_container: null as never });
    expect(whole.data ?? []).toEqual([]);
    const part = await world.playerB.db.rpc('move_line', { line: one.id, how_many: 1, whole: false, to_actor: world.ashId, to_location: null as never, to_container: null as never });
    expect(part.error).not.toBeNull();
    expect(await lineNow(one.id)).toMatchObject({ actor_id: world.wrenId, qty: 4 });
    expect(must(await world.admin.from('inventory_lines').select('id').eq('name', one.name))).toHaveLength(1);
  });

  // Purpose: the same give tried again with its request id (an answer lost) moves nothing more, whole or part. As
  // before, the giver may no longer change what is now on the receiver, so the retry answers "not allowed" (changeLine).
  it('a retried give changes nothing more', async () => {
    const whole = await wrenLine(1);
    const requestId = crypto.randomUUID();
    const input = { line: { id: whole.id, carrier: wren(), version: whole.version }, to: ash(), qty: 1, of: 1 };
    expect(await as(world.playerA, moveItem, input, requestId)).toMatchObject({ ok: true });
    expect(await as(world.playerA, moveItem, input, requestId)).toMatchObject({ ok: false, reason: 'not-allowed' });
    expect(await lineNow(whole.id)).toMatchObject({ actor_id: world.ashId });
    expect(await eventsOf(requestId)).toHaveLength(1);
    const part = await wrenLine(5);
    const again = crypto.randomUUID();
    const some = { line: { id: part.id, carrier: wren(), version: part.version }, to: ash(), qty: 2, of: 5 };
    expect(await as(world.playerA, moveItem, some, again)).toMatchObject({ ok: true });
    expect(await as(world.playerA, moveItem, some, again)).toMatchObject({ ok: false, reason: 'not-allowed' });
    expect(await eventsOf(again)).toHaveLength(3);
    expect(await lineNow(part.id)).toMatchObject({ qty: 3 });
    expect(must(await world.admin.from('inventory_lines').select('qty').eq('name', part.name).eq('actor_id', world.ashId))).toEqual([{ qty: 2 }]);
  });
});
