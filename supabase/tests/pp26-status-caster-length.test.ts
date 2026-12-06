// pp-26 (#629; spec docs/specs/player-pack-loop.md, ⚑ B-5b ruled A): what a status keeps
// (supabase/migrations/20261206010000_pp26_status_caster_length.sql). TEST project only; invented characters and
// statuses. Purposes (seam 1):
//   - The GM adds a status with its caster and the figures its length came from; both are stored; a repeat of the
//     request changes nothing.
//   - A player can't put a status on with a caster, and can't change the caster, the figures or ended_for on their own
//     status directly.
//   - A secret length keeps its figures in the GM's table: the status row has none, and a player reads neither.
//   - The add that ends one status and adds another is one request: the ended one is 'removed' and names the new one
//     (ended_for); a repeat returns only the new one; Undo of the request takes both back.
//   - The add refuses a caster from another campaign, figures without a timer, and a status already ended.
//   - A timed end still ends by the clock.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { runCommand, type CurrentUser } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import type { Db } from '../../src/core/supabase.ts';
import { undoChange } from '../../src/core/undo.ts';
import { toCharacterRef } from '../../src/modules/characters/commands.ts';
import { advanceTime, startExpedition, toClock, type Clock } from '../../src/modules/expedition/play.ts';
import { addStatus, type NewStatus } from '../../src/modules/expedition/statusPlay.ts';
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
const DAY = 24 * 3600;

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
  const pc = (name: string, owner: Person) => ({ campaign_id: campaign.id, kind: 'pc', name, owner_type: 'user', owner_user_id: owner.id, approval: 'approved', status: 'active', level: 1 });
  const rows = must(await world.admin.from('actors').insert([pc('Hettie Mirewise', world.playerA), pc('Bram Underhollow', world.playerA)]).select());
  const ref = (row: unknown) => toCharacterRef(row as Parameters<typeof toCharacterRef>[0]);
  await ok(as(world.gm, startExpedition, { campaignId: campaign.id as string, mode: 'dungeon' }));
  return { campaignId: campaign.id as string, hettie: ref(rows.find((r) => r.name === 'Hettie Mirewise')), bram: ref(rows.find((r) => r.name === 'Bram Underhollow')) };
}

type Who = { id: string; campaignId: string; ownerUserId: string | null };
const put = (person: Person, campaignId: string, who: Who[], status: NewStatus, requestId?: string) =>
  as(person, addStatus, { target: { campaignId, characters: who, secret: status.secret }, status }, requestId);
const mireSleep = (extra: Partial<NewStatus> = {}): NewStatus => ({ name: 'Mire-sleep', condition: null, timer: { seconds: 4 * DAY, unit: 'day' }, secret: false, ...extra });
const rowsOf = async (actorId: string) =>
  must(await world.admin.from('character_statuses').select('*').eq('actor_id', actorId).order('created_at')) as Record<string, unknown>[];
const clockOf = async (campaignId: string): Promise<Clock> => toClock(must(await world.admin.from('campaign_clocks').select('*').eq('campaign_id', campaignId).single()));

beforeAll(async () => {
  world = await buildWorld();
}, 300_000);

afterAll(async () => {
  await tearDownWorld(world);
}, 60_000);

describe("a status's caster and its length's figures (pp-26)", () => {
  it('the GM adds a status with its caster and figures; both are stored; a repeat changes nothing', async () => {
    const t = await freshTable();
    const requestId = crypto.randomUUID();
    const status = mireSleep({ caster: t.hettie.id, figures: { level: 4 } });
    await ok(put(world.gm, t.campaignId, [t.bram], status, requestId));
    await ok(put(world.gm, t.campaignId, [t.bram], status, requestId));
    const rows = await rowsOf(t.bram.id);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ caster_id: t.hettie.id, length_figures: { level: 4 }, total_seconds: 4 * DAY, unit: 'day', ended_for: null });
  });

  it("a player can't put a status on with a caster, nor change the caster, the figures or ended_for on their own", async () => {
    const t = await freshTable();
    // Straight to the database (the app's own check refuses it before any call).
    const refused = await world.playerA.db.rpc('add_status', { campaign: t.campaignId, actors: [t.bram.id], status_name: 'Mire-sleep', timer_seconds: 4 * DAY, timer_unit: 'day', caster: t.hettie.id });
    expect(refused.error).not.toBeNull();
    expect(await rowsOf(t.bram.id)).toEqual([]);
    await ok(put(world.gm, t.campaignId, [t.bram], mireSleep({ caster: t.hettie.id, figures: { level: 4 } })));
    for (const change of [{ caster_id: t.bram.id }, { length_figures: { level: 9 } }, { ended_for: (await rowsOf(t.bram.id))[0]!.id }]) {
      const tried = await world.playerA.db.from('character_statuses').update(change).eq('actor_id', t.bram.id).select();
      expect(tried.error).not.toBeNull();
    }
    expect((await rowsOf(t.bram.id))[0]).toMatchObject({ caster_id: t.hettie.id, length_figures: { level: 4 }, ended_for: null });
  });

  it("a secret length keeps its figures in the GM's table; a player reads neither", async () => {
    const t = await freshTable();
    await ok(put(world.gm, t.campaignId, [t.bram], mireSleep({ secret: true, figures: { level: 2 } })));
    const row = (await rowsOf(t.bram.id))[0]!;
    expect(row).toMatchObject({ secret: true, length_figures: null, total_seconds: null });
    expect(must(await world.admin.from('status_secrets').select('length_figures, total_seconds').eq('id', row.id as string))).toEqual([{ length_figures: { level: 2 }, total_seconds: 4 * DAY }]);
    const seen = must(await world.playerA.db.from('character_statuses').select('length_figures').eq('id', row.id as string));
    expect(seen).toEqual([{ length_figures: null }]);
    expect(must(await world.playerA.db.from('status_secrets').select('*').eq('campaign_id', t.campaignId))).toEqual([]);
  });

  it('ends one status and adds another in one request; a repeat returns only the new one; Undo takes both back', async () => {
    const t = await freshTable();
    await ok(put(world.gm, t.campaignId, [t.bram], { name: 'Lantern ward', condition: null, timer: { seconds: 3 * TURN, unit: 'turn' }, secret: false, caster: t.hettie.id }));
    const old = (await rowsOf(t.bram.id))[0]!;
    const requestId = crypto.randomUUID();
    const next: NewStatus = { name: 'Lantern ward', condition: null, timer: { seconds: 6 * TURN, unit: 'turn' }, secret: false, caster: t.hettie.id, endStatus: old.id as string };
    const added = await ok(put(world.gm, t.campaignId, [t.bram], next, requestId));
    expect(added).toHaveLength(1);
    const rows = await rowsOf(t.bram.id);
    const made = rows.find((r) => r.id !== old.id)!;
    expect(rows.find((r) => r.id === old.id)).toMatchObject({ end_reason: 'removed', ended_for: made.id });
    expect(made).toMatchObject({ ended_at: null, total_seconds: 6 * TURN, caster_id: t.hettie.id });
    // A repeat of the request: the new one only, nothing more changed.
    const again = await ok(put(world.gm, t.campaignId, [t.bram], next, requestId));
    expect(again.map((s) => s.id)).toEqual([made.id]);
    expect(await rowsOf(t.bram.id)).toHaveLength(2);
    // One request: Undo takes both back.
    const events = must(await world.admin.from('events').select('id, target_id').eq('request_id', requestId).eq('target_table', 'character_statuses'));
    expect(new Set(events.map((e) => e.target_id))).toEqual(new Set([old.id, made.id]));
    // Undo picked from the new status's own event (as the toast's Undo reaches the request): both come back.
    const madeEvent = events.find((e) => e.target_id === made.id)!;
    expect(await as(world.gm, undoChange, { campaignId: t.campaignId, eventId: madeEvent.id as string, authorUserId: world.gm.id })).toMatchObject({ ok: true });
    const after = await rowsOf(t.bram.id);
    expect(after.find((r) => r.id === old.id)).toMatchObject({ ended_at: null, end_reason: null, ended_for: null, undone: false });
    expect(after.find((r) => r.id === made.id)).toMatchObject({ undone: true });
  });

  it('refuses a caster from another campaign, figures without a timer, and a status already ended', async () => {
    const t = await freshTable();
    const other = await freshTable();
    expect((await put(world.gm, t.campaignId, [t.bram], mireSleep({ caster: other.hettie.id }))).ok).toBe(false);
    // Figures without a timer, and out of range: straight to the database (the app sends figures only with a timer).
    const rpc = (extra: Record<string, unknown>) => world.gm.db.rpc('add_status', { campaign: t.campaignId, actors: [t.bram.id], status_name: 'Mire-sleep', ...extra });
    expect((await rpc({ length_figures: { level: 4 } })).error).not.toBeNull();
    expect((await rpc({ timer_seconds: 4 * DAY, timer_unit: 'day', length_figures: { level: 0 } })).error).not.toBeNull();
    expect((await rpc({ timer_seconds: 4 * DAY, timer_unit: 'day', length_figures: { colour: 4 } })).error).not.toBeNull();
    expect(await rowsOf(t.bram.id)).toEqual([]);
    await ok(put(world.gm, t.campaignId, [t.bram], { name: 'Soaked', condition: null, timer: null, secret: false }));
    const soaked = (await rowsOf(t.bram.id))[0]!;
    must(await world.gm.db.rpc('remove_status', { status: soaked.id as string }));
    expect((await put(world.gm, t.campaignId, [t.bram], mireSleep({ endStatus: soaked.id as string }))).ok).toBe(false);
    expect((await put(world.gm, other.campaignId, [other.bram], mireSleep({ endStatus: (await rowsOf(t.bram.id))[0]!.id as string }))).ok).toBe(false);
  });

  it('a timed end still ends by the clock', async () => {
    const t = await freshTable();
    await ok(put(world.gm, t.campaignId, [t.bram], { name: 'Reed-pollen sneeze', condition: null, timer: { seconds: TURN, unit: 'turn' }, secret: false, figures: { roll: 1 } }));
    await ok(as(world.gm, advanceTime, { campaignId: t.campaignId, clock: await clockOf(t.campaignId), seconds: 2 * TURN, rest: null as never }));
    expect((await rowsOf(t.bram.id))[0]).toMatchObject({ end_reason: 'timer', length_figures: { roll: 1 } });
  });
});
