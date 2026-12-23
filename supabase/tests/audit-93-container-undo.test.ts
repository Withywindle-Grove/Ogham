// Undo of giving a container with things in it (ticket #2005; migration …_audit_93_container_undo.sql). A
// local database; invented words. What it checks, in plain words:
//   * a sack given with two things in it comes back on Undo, with both things still inside it;
//   * the same out of the Party stash;
//   * a thing the receiver took out of the sack comes back loose, as any given thing moved within the receiver's pack;
//   * a thing from the sack that was given on since stops the Undo, and nothing moves;
//   * a sack moved within one pack comes out again, whatever was put in it since.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { runCommand, type CurrentUser } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import type { Db } from '../../src/core/supabase.ts';
import { undoChange } from '../../src/core/undo.ts';
import { moveItem, type CarrierRef } from '../../src/modules/inventory/inventory.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

let world: World;
let stash = '';
const registry = createAppRegistry();
const asDb = (person: Person) => person.db as unknown as Db;
async function as<I, T, O>(person: Person, command: Parameters<typeof runCommand<I, T, O>>[3], input: I) {
  return runCommand(registry, asDb(person), (await loadCurrentUser(asDb(person))) as CurrentUser, command, input);
}
const wren = (): CarrierRef => ({ campaignId: world.campaignId, actorId: world.wrenId, locationId: null, ownerUserId: world.playerA.id, archived: false });
const ash = (): CarrierRef => ({ campaignId: world.campaignId, actorId: world.ashId, locationId: null, ownerUserId: world.playerB.id, archived: false });
const party = (): CarrierRef => ({ campaignId: world.campaignId, actorId: null, locationId: stash, ownerUserId: null, archived: false });

let made = 0;
/** Wren's sack with a lamp and a rope in it, under names of its own. */
async function packedSack() {
  made += 1;
  const line = (name: string, inside: string | null) => ({ campaign_id: world.campaignId, actor_id: world.wrenId, name, category: 'gear', qty: 1, slots: 1, stack: 1, how_got: 'found', container_line_id: inside });
  const names = { sack: `Reed sack ${made}`, lamp: `Bog lamp ${made}`, rope: `Marsh rope ${made}` };
  const sack = must(await world.admin.from('inventory_lines').insert(line(names.sack, null)).select('id').single()).id as string;
  const things = must(await world.admin.from('inventory_lines').insert([line(names.lamp, sack), line(names.rope, sack)]).select('id, name'));
  const id = (name: string) => things.find((t) => t.name === name)!.id as string;
  return { sack, lamp: id(names.lamp), rope: id(names.rope), names };
}
type Sack = Awaited<ReturnType<typeof packedSack>>;

/** Each line's holder and container: [actor, place, container]. */
async function where(s: Sack) {
  const rows = must(await world.admin.from('inventory_lines').select('id, actor_id, location_id, container_line_id').in('id', [s.sack, s.lamp, s.rope]));
  const of = (id: string) => {
    const row = rows.find((r) => r.id === id)!;
    return [row.actor_id, row.location_id, row.container_line_id];
  };
  return { sack: of(s.sack), lamp: of(s.lamp), rope: of(s.rope) };
}
const move = async (person: Person, id: string, from: CarrierRef, to: CarrierRef) => {
  const done = await as(person, moveItem, { line: { id, carrier: from }, to, qty: 1, of: 1 });
  if (!done.ok) throw new Error(done.message);
};
/** Wren's player undoes the move of the sack. */
async function undoGive(s: Sack) {
  const event = must(
    await world.admin.from('events').select('id').eq('type', 'inventory.move').eq('target_id', s.sack).eq('actor_user_id', world.playerA.id).order('seq', { ascending: false }).limit(1),
  )[0]!.id as string;
  return as(world.playerA, undoChange, { campaignId: world.campaignId, eventId: event, authorUserId: world.playerA.id });
}

beforeAll(async () => {
  world = await buildWorld();
  stash = must(await world.admin.from('locations').select('id').eq('campaign_id', world.campaignId).eq('kind', 'stash'))[0]!.id as string;
}, 300_000);
afterAll(async () => {
  await tearDownWorld(world);
}, 60_000);

describe('undoing the give of a container with things in it (#2005)', () => {
  // Purpose: the sack and both things come back to the giver, and both things are still in the sack.
  it("comes back from another player's character, its things still inside", async () => {
    const s = await packedSack();
    await move(world.playerA, s.sack, wren(), ash());
    expect(await where(s)).toEqual({ sack: [world.ashId, null, null], lamp: [world.ashId, null, s.sack], rope: [world.ashId, null, s.sack] });
    expect(await undoGive(s)).toMatchObject({ ok: true });
    expect(await where(s)).toEqual({ sack: [world.wrenId, null, null], lamp: [world.wrenId, null, s.sack], rope: [world.wrenId, null, s.sack] });
  });

  // Purpose: the same when the sack went into the Party stash.
  it('comes back from the Party stash, its things still inside', async () => {
    const s = await packedSack();
    await move(world.playerA, s.sack, wren(), party());
    expect(await where(s)).toEqual({ sack: [null, stash, null], lamp: [null, stash, s.sack], rope: [null, stash, s.sack] });
    expect(await undoGive(s)).toMatchObject({ ok: true });
    expect(await where(s)).toEqual({ sack: [world.wrenId, null, null], lamp: [world.wrenId, null, s.sack], rope: [world.wrenId, null, s.sack] });
  });

  // Purpose: a thing the receiver took out of the sack, still in their pack, comes back too, loose (05, Toasts: moving
  // it within the receiver's own pack does not stop the Undo).
  it('brings back a thing the receiver took out, loose', async () => {
    const s = await packedSack();
    await move(world.playerA, s.sack, wren(), ash());
    must(await world.playerB.db.from('inventory_lines').update({ container_line_id: null }).eq('id', s.lamp).select('id'));
    expect(await undoGive(s)).toMatchObject({ ok: true });
    expect(await where(s)).toEqual({ sack: [world.wrenId, null, null], lamp: [world.wrenId, null, null], rope: [world.wrenId, null, s.sack] });
  });

  // Purpose: the receiver's own thing, put in the sack since, never goes to the giver: the Undo is refused, whether the
  // sack held things when it was given or was empty.
  it.each(['with things in it', 'empty'])("is refused when the receiver put a thing of their own in a sack given %s", async (how) => {
    const s = await packedSack();
    if (how === 'empty') must(await world.admin.from('inventory_lines').update({ container_line_id: null }).in('id', [s.lamp, s.rope]).select('id'));
    await move(world.playerA, s.sack, wren(), ash());
    const own = must(
      await world.admin
        .from('inventory_lines')
        .insert({ campaign_id: world.campaignId, actor_id: world.ashId, name: `Ash's own cup ${made}`, category: 'gear', qty: 1, slots: 1, stack: 1, how_got: 'found', container_line_id: s.sack })
        .select('id')
        .single(),
    ).id as string;
    const before = await where(s);
    expect(await undoGive(s)).toMatchObject({ ok: false, message: expect.stringContaining('Undo the later change first') });
    expect(await where(s)).toEqual(before);
    expect(must(await world.admin.from('inventory_lines').select('actor_id').eq('id', own).single()).actor_id).toBe(world.ashId);
  });

  // Purpose: a sack put into another container of the same pack gives nothing to anyone, so its Undo works although a
  // new thing went into it since; that thing stays in it.
  it('a sack moved within one pack comes out again with a new thing in it', async () => {
    const outer = await packedSack();
    const inner = await packedSack();
    expect(await as(world.playerA, moveItem, { line: { id: inner.sack, carrier: wren() }, to: wren(), containerLineId: outer.sack, qty: 1, of: 1 })).toMatchObject({ ok: true });
    expect((await where(inner)).sack).toEqual([world.wrenId, null, outer.sack]);
    const cup = must(
      await world.admin
        .from('inventory_lines')
        .insert({ campaign_id: world.campaignId, actor_id: world.wrenId, name: `Wren's cup ${made}`, category: 'gear', qty: 1, slots: 1, stack: 1, how_got: 'found', container_line_id: inner.sack })
        .select('id')
        .single(),
    ).id as string;
    expect(await undoGive(inner)).toMatchObject({ ok: true });
    expect((await where(inner)).sack).toEqual([world.wrenId, null, null]);
    expect(must(await world.admin.from('inventory_lines').select('container_line_id').eq('id', cup).single()).container_line_id).toBe(inner.sack);
  });

  // Purpose: a sack inside a sack comes back whole: each thing still in the container it was in.
  it('comes back with a full sack inside it', async () => {
    const outer = await packedSack();
    const inner = await packedSack();
    must(await world.admin.from('inventory_lines').update({ container_line_id: outer.sack }).eq('id', inner.sack).select('id'));
    await move(world.playerA, outer.sack, wren(), ash());
    expect((await where(inner)).lamp).toEqual([world.ashId, null, inner.sack]);
    expect(await undoGive(outer)).toMatchObject({ ok: true });
    expect(await where(outer)).toEqual({ sack: [world.wrenId, null, null], lamp: [world.wrenId, null, outer.sack], rope: [world.wrenId, null, outer.sack] });
    expect(await where(inner)).toEqual({ sack: [world.wrenId, null, outer.sack], lamp: [world.wrenId, null, inner.sack], rope: [world.wrenId, null, inner.sack] });
  });

  // Purpose: a real later change still stops it: a thing from the sack was given on, so nothing comes back.
  it('is refused when a thing from it was given on since', async () => {
    const s = await packedSack();
    await move(world.playerA, s.sack, wren(), ash());
    await move(world.playerB, s.lamp, ash(), party());
    const before = await where(s);
    expect(before.lamp).toEqual([null, stash, null]);
    expect(await undoGive(s)).toMatchObject({ ok: false, message: expect.stringContaining('gave them to Party stash') });
    expect(await where(s)).toEqual(before);
  });
});
