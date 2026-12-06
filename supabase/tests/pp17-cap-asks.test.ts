// pp-17 (#631; spec docs/specs/player-pack-loop.md, seam 1, ⚑ B-5b's bullet): "Which ward ends?" on the database, with
// pp-26's migration (supabase/migrations/20261206010000_pp26_status_caster_length.sql, written whole by #629, whose
// tests in pp26-status-caster-length.test.ts cover the add with a caster, a player refused, one request and its Undo on
// one wearer, and the clock). TEST project only; invented characters and statuses. Purposes, what #629's left open:
//   - The ask's own case: the ward ended is on one character and the new one goes on another (its caster), in one
//     request; Undo of the request, picked from either change, takes both back.
//   - The wearer's player reads the end the toast comes from: the ended row's end_reason 'removed' and its ended_for,
//     naming the new status (the toast's road to their device).
//   - The status put on in place of another still ends by the clock, and the one it ended stays ended.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { runCommand, type CurrentUser } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import type { Db } from '../../src/core/supabase.ts';
import { undoChange } from '../../src/core/undo.ts';
import { toCharacterRef } from '../../src/modules/characters/commands.ts';
import { advanceTime, startExpedition, toClock, type Clock } from '../../src/modules/expedition/play.ts';
import { addStatus, loadClockEnds, type NewStatus } from '../../src/modules/expedition/statusPlay.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

let world: World;
const registry = createAppRegistry();
const asDb = (person: Person) => person.db as unknown as Db;
const userOf = async (person: Person) => (await loadCurrentUser(asDb(person))) as CurrentUser;
async function as<I, T, O>(person: Person, command: Parameters<typeof runCommand<I, T, O>>[3], input: I, requestId?: string) {
  return runCommand(registry, asDb(person), await userOf(person), command, input, { requestId });
}
async function ok<T>(result: Promise<{ ok: true; value: T } | { ok: false; message: string }>): Promise<T> {
  const done = await result;
  if (!done.ok) throw new Error(done.message);
  return done.value;
}

const TURN = 600;

/** A table: the GM, player A playing Bram; Ada Fenwright the GM's caster. A dungeon expedition so the clock runs. */
async function freshTable() {
  const campaign = must(await world.admin.from('campaigns').insert({ name: 'The Mire Road', created_by: world.gm.id }).select().single());
  must(
    await world.admin
      .from('members')
      .insert([
        { campaign_id: campaign.id, user_id: world.gm.id, base_role: 'gm' },
        { campaign_id: campaign.id, user_id: world.playerA.id, base_role: 'player' },
      ])
      .select(),
  );
  const pc = (name: string, owner: Person | null) =>
    owner
      ? { campaign_id: campaign.id, kind: 'pc', name, owner_type: 'user', owner_user_id: owner.id, approval: 'approved', status: 'active', level: 1 }
      : { campaign_id: campaign.id, kind: 'pc', name, owner_type: 'gm', approval: 'approved', status: 'active', level: 1 };
  const rows = must(await world.admin.from('actors').insert([pc('Ada Fenwright', null), pc('Bram Underhollow', world.playerA)]).select());
  const ref = (row: unknown) => toCharacterRef(row as Parameters<typeof toCharacterRef>[0]);
  await ok(as(world.gm, startExpedition, { campaignId: campaign.id as string, mode: 'dungeon' }));
  return { campaignId: campaign.id as string, ada: ref(rows.find((r) => r.name === 'Ada Fenwright')), bram: ref(rows.find((r) => r.name === 'Bram Underhollow')) };
}

type Who = { id: string; campaignId: string; ownerUserId: string | null };
const put = (person: Person, campaignId: string, who: Who[], status: NewStatus, requestId?: string) =>
  as(person, addStatus, { target: { campaignId, characters: who, secret: status.secret }, status }, requestId);
const ward = (name: string, turns: number, caster: string, extra: Partial<NewStatus> = {}): NewStatus => ({ name, condition: null, timer: { seconds: turns * TURN, unit: 'turn' }, secret: false, caster, ...extra });
const rowsOf = async (actorId: string) =>
  must(await world.admin.from('character_statuses').select('*').eq('actor_id', actorId).order('created_at')) as Record<string, unknown>[];
const clockOf = async (campaignId: string): Promise<Clock> => toClock(must(await world.admin.from('campaign_clocks').select('*').eq('campaign_id', campaignId).single()));

beforeAll(async () => {
  world = await buildWorld();
}, 300_000);

afterAll(async () => {
  await tearDownWorld(world);
}, 60_000);

describe('"Which ward ends?" on the database (pp-17)', () => {
  it("ends a ward on one character and puts the caster's new one on another in one request; Undo takes both back", async () => {
    const t = await freshTable();
    await ok(put(world.gm, t.campaignId, [t.bram], ward('Mist ward', 2, t.ada.id)));
    const mist = (await rowsOf(t.bram.id))[0]!;
    const requestId = crypto.randomUUID();
    await ok(put(world.gm, t.campaignId, [t.ada], ward('Lamp ward', 6, t.ada.id, { endStatus: mist.id as string }), requestId));
    const lamp = (await rowsOf(t.ada.id))[0]!;
    expect(lamp).toMatchObject({ name: 'Lamp ward', caster_id: t.ada.id, ended_at: null });
    expect((await rowsOf(t.bram.id))[0]).toMatchObject({ end_reason: 'removed', ended_for: lamp.id });
    // One request across the two characters.
    const events = must(await world.admin.from('events').select('id, target_id').eq('request_id', requestId).eq('target_table', 'character_statuses'));
    expect(new Set(events.map((e) => e.target_id))).toEqual(new Set([mist.id, lamp.id]));
    // Undo, picked from the ended ward's change: both come back as they were.
    const endEvent = events.find((e) => e.target_id === mist.id)!;
    expect(await as(world.gm, undoChange, { campaignId: t.campaignId, eventId: endEvent.id as string, authorUserId: world.gm.id })).toMatchObject({ ok: true });
    expect((await rowsOf(t.bram.id))[0]).toMatchObject({ ended_at: null, end_reason: null, ended_for: null, undone: false });
    expect((await rowsOf(t.ada.id))[0]).toMatchObject({ undone: true });
  });

  it("the wearer's player reads the end their toast comes from: 'removed', naming the new status", async () => {
    const t = await freshTable();
    await ok(put(world.gm, t.campaignId, [t.bram], ward('Mist ward', 2, t.ada.id)));
    const mist = (await rowsOf(t.bram.id))[0]!;
    await ok(put(world.gm, t.campaignId, [t.ada], ward('Lamp ward', 6, t.ada.id, { endStatus: mist.id as string })));
    const lamp = (await rowsOf(t.ada.id))[0]!;
    const seen = must(await world.playerA.db.from('character_statuses').select('id, end_reason, ended_for, caster_id').eq('id', mist.id as string));
    expect(seen).toEqual([{ id: mist.id, end_reason: 'removed', ended_for: lamp.id, caster_id: t.ada.id }]);
    // The read the Player screen's toast makes.
    const ends = await loadClockEnds(asDb(world.playerA), [mist.id as string]);
    expect(ends && [...ends.replaced]).toEqual([mist.id]);
    expect(ends && [...ends.ended]).toEqual([]);
  });

  it('the ward put on in place of another still ends by the clock; the one it ended stays ended', async () => {
    const t = await freshTable();
    await ok(put(world.gm, t.campaignId, [t.bram], ward('Mist ward', 5, t.ada.id)));
    const mist = (await rowsOf(t.bram.id))[0]!;
    await ok(put(world.gm, t.campaignId, [t.ada], ward('Lamp ward', 1, t.ada.id, { endStatus: mist.id as string })));
    await ok(as(world.gm, advanceTime, { campaignId: t.campaignId, clock: await clockOf(t.campaignId), seconds: 2 * TURN, rest: null as never }));
    expect((await rowsOf(t.ada.id))[0]).toMatchObject({ end_reason: 'timer' });
    expect((await rowsOf(t.bram.id))[0]).toMatchObject({ end_reason: 'removed' });
  });
});
