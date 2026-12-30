// M10 of the Scene build (#1790; migration 20261226021552_m10_1790_group_plans.sql): a group's plan on a dungeon map, and
// the one call that carries every group's plan out with the clock. The rules a GM and a player meet through the app are
// the shared scenarios' (src/testing/scenarios/groupPlans.scenario.ts, run on this database by scenarios.test.ts).
// Here: what only the real database can answer. A local stack or the TEST project; invented names.
//   Purpose:
//   1. Nobody writes a plan directly, not even the GM; a player and the GM of another campaign read none, and can't draw,
//      clear or carry one out; the inner functions answer nobody.
//   2. Drawing or clearing a plan has no Undo, from the log's door either, for the GM or for another campaign's GM; and
//      that GM can't undo a turn that carried a plan out.
//   3. Two turns at once, and one turn sent twice at once, move the group and the clock once.
//   4. A turn holds what the database reads and nothing else: a key it doesn't know (#1791's rooms and doors, until it
//      builds them), an old or missing clock, a part turn or a list that is no list changes nothing.
//   5. Drawing, clearing and a turn each tick the campaign.
//   6. A retired campaign takes no plan and no turn.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { runCommand, type Command, type CurrentUser } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import type { Db } from '../../src/core/supabase.ts';
import { undoChange } from '../../src/core/undo.ts';
import type { Square } from '../../src/modules/expedition/dungeonMaps.ts';
import { clearGroupPlan, loadGroupPlans, setGroupPlan } from '../../src/modules/expedition/groupPlans.ts';
import { advanceTime, loadScene } from '../../src/modules/expedition/play.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

type Row = Record<string, unknown>;

let world: World;
let elsewhere = '';
let place = '';
let grid = '';
const registry = createAppRegistry();
const asDb = (person: Person) => person.db as unknown as Db;
const userOf = async (person: Person) => (await loadCurrentUser(asDb(person))) as CurrentUser;
const run = async <I, T, O>(person: Person, command: Command<I, T, O>, input: I, requestId?: string) =>
  runCommand(registry, asDb(person), await userOf(person), command, input, requestId ? { requestId } : {});

const PATH: Square[] = [[2, 1], [3, 1], [4, 1]];
const stored = async (table: string, match: Row) => must(await world.admin.from(table).select('*').match(match)) as Row[];
const draw = (person: Person = world.gm) => run(person, setGroupPlan, { campaignId: world.campaignId, group: 1, gridId: grid, path: PATH, way: null });
const drawn = async () => (await loadGroupPlans(asDb(world.gm), world.campaignId))?.get(1)?.path ?? null;
const clockNow = async () => (await loadScene(asDb(world.gm), world.campaignId))!.clock!;
/** The clock, the group's live moves and its plan: what a turn that did nothing leaves as it was. */
const standing = async () => ({
  seconds: (await clockNow()).seconds,
  moves: (await stored('grid_moves', { campaign_id: world.campaignId, undone: false })).length,
  plan: await drawn(),
});
const take = (person: Person, args: Row) => person.db.rpc('take_turn', { campaign: world.campaignId, by_seconds: 600, plans: [{ group: 1, walked: [[2, 1]] }], ...args });
const newestEvent = async (type: string, table: string) =>
  String((must(await world.admin.from('events').select('id').eq('campaign_id', world.campaignId).eq('type', type).eq('target_table', table).order('seq', { ascending: false }).limit(1)) as { id: string }[])[0]!.id);

beforeAll(async () => {
  world = await buildWorld();
  const c = world.campaignId;
  must(await world.admin.from('expeditions').insert({ campaign_id: c, mode: 'dungeon' }).select('id'));
  const map = must(await world.admin.from('assets').insert({ campaign_id: c, kind: 'map', name: 'The Bell Cellar, a plan', visibility: 'gm' }).select('id').single()).id as string;
  place = must(await world.admin.from('places').insert({ campaign_id: c, name: 'The Bell Cellar', map_asset_id: map }).select('id').single()).id as string;
  must(await world.gm.db.rpc('set_group_place_at', { campaign: c, group_no: 1, place }));
  grid = (must(await world.gm.db.rpc('add_level_grid', { place, asset: map, width: 9, height: 7, feet: 5, pixels: 70 })) as { id: string }).id;
  // The outsider runs a campaign of their own: a GM, but not of this one.
  elsewhere = must(await world.admin.from('campaigns').insert({ name: 'The Salt Road', created_by: world.outsider.id }).select('id').single()).id as string;
  must(await world.admin.from('members').insert({ campaign_id: elsewhere, user_id: world.outsider.id, base_role: 'gm' }).select('id'));
}, 120_000);

// Each test starts with the marker at 1,1 and a plan of three squares drawn from it.
beforeEach(async () => {
  must(await world.gm.db.rpc('place_party', { campaign: world.campaignId, party_group: 1, grid, x: 1, y: 1 }));
  expect(await draw()).toMatchObject({ ok: true });
}, 60_000);

afterAll(async () => {
  if (elsewhere) await world.admin.from('campaigns').delete().eq('id', elsewhere);
  await tearDownWorld(world);
}, 60_000);

describe("a group's plan, in the database", () => {
  it('takes no direct write from anyone, and is read, drawn, cleared and carried out by its own GM alone', async () => {
    const c = world.campaignId;
    const rows = await stored('group_plans', { campaign_id: c });
    const id = String(rows[0]!.id);
    const before = await standing();
    const copy = { campaign_id: c, group_number: 1, grid_id: grid, from_move_id: rows[0]!.from_move_id, visit_id: rows[0]!.visit_id, path: [[2, 2]] };
    for (const person of [world.gm, world.playerA, world.outsider]) {
      expect((await person.db.from('group_plans').insert(copy).select('id')).error?.code).toBe('42501');
      expect((await person.db.from('group_plans').delete().eq('id', id).select('id')).error?.code).toBe('42501');
      for (const inner of ['group_marker', 'standing_plan', 'add_group_plan']) expect((await person.db.rpc(inner, {})).error, inner).not.toBeNull();
    }
    // The GM's own update meets the row's rule first, which has no code of its own.
    for (const change of [{ path: [[2, 2]] }, { undone: true }]) {
      expect((await world.gm.db.from('group_plans').update(change).eq('id', id).select('id')).error?.message).toBe("That can't be changed.");
    }
    const clock = await clockNow();
    for (const person of [world.playerA, world.playerB, world.outsider]) {
      expect(must(await person.db.from('group_plans').select('id'))).toEqual([]);
      expect(must(await person.db.rpc('group_plans_now', { campaign: c }))).toEqual([]);
      expect((await person.db.from('group_plans').update({ undone: true }).eq('id', id).select('id')).data ?? []).toEqual([]);
      expect((await person.db.rpc('set_group_plan', { campaign: c, party_group: 1, grid, path: PATH })).error?.code).toBe('42501');
      expect((await person.db.rpc('clear_group_plan', { campaign: c, party_group: 1 })).error?.code).toBe('42501');
      expect((await take(person, { seen_version: clock.version })).error?.code).toBe('42501');
    }
    // The other campaign's GM, in their own campaign, can't draw on this one's map.
    expect((await world.outsider.db.rpc('set_group_plan', { campaign: elsewhere, party_group: 1, grid, path: PATH })).error).not.toBeNull();
    expect(await standing()).toEqual(before);
    expect(await stored('group_plans', { campaign_id: c })).toHaveLength(rows.length);
  });

  it("has no Undo of a plan drawn or cleared, and refuses another campaign's GM the Undo of a turn", async () => {
    const undo = async (person: Person, campaignId: string, eventId: string) => (await run(person, undoChange, { campaignId, eventId, authorUserId: world.gm.id })).ok;
    const set = await newestEvent('plan.set', 'group_plans');
    for (const [person, campaignId] of [[world.gm, world.campaignId], [world.outsider, world.campaignId], [world.outsider, elsewhere]] as const) expect(await undo(person, campaignId, set)).toBe(false);
    expect(await drawn()).toEqual(PATH);
    expect((await run(world.gm, clearGroupPlan, { campaignId: world.campaignId, group: 1 })).ok).toBe(true);
    expect(await undo(world.gm, world.campaignId, await newestEvent('plan.clear', 'group_plans'))).toBe(false);
    expect(await drawn()).toBeNull();

    await draw();
    const before = await standing();
    expect((await run(world.gm, advanceTime, { campaignId: world.campaignId, clock: await clockNow(), seconds: 600, plans: [{ group: 1, walked: PATH.slice(0, 2) }] })).ok).toBe(true);
    const taken = await newestEvent('time.advance', 'campaign_clocks');
    for (const campaignId of [world.campaignId, elsewhere]) expect(await undo(world.outsider, campaignId, taken)).toBe(false);
    expect(await drawn()).toEqual([[4, 1]]);
    expect(await undo(world.gm, world.campaignId, taken)).toBe(true);
    expect(await standing()).toEqual(before);
  });

  it('moves a group and the clock once for two turns at once, and for one turn sent twice at once', async () => {
    const start = await standing();
    const input = { campaignId: world.campaignId, clock: await clockNow(), seconds: 600, plans: [{ group: 1, walked: [PATH[0]!] }] };
    const two = await Promise.all([run(world.gm, advanceTime, input), run(world.gm, advanceTime, input)]);
    expect(two.map((r) => r.ok).sort()).toEqual([false, true]);
    expect(await standing()).toEqual({ seconds: start.seconds + 600, moves: start.moves + 1, plan: PATH.slice(1) });

    const again = { ...input, clock: await clockNow(), plans: [{ group: 1, walked: [PATH[1]!] }] };
    const request = crypto.randomUUID();
    const same = await Promise.all([run(world.gm, advanceTime, again, request), run(world.gm, advanceTime, again, request)]);
    expect(same.map((r) => r.ok)).toEqual([true, true]);
    expect(await standing()).toEqual({ seconds: start.seconds + 1200, moves: start.moves + 2, plan: PATH.slice(2) });
  });

  it('refuses a turn it does not know how to read, and changes nothing', async () => {
    const seen_version = (await clockNow()).version;
    const before = await standing();
    const part = { group: 1, walked: [[2, 1]] };
    const bad: [string, Row][] = [
      ['rooms', { plans: [{ ...part, rooms: ['3'] }] }],
      ['doors', { plans: [{ ...part, doors: [{ key: 'd1', look: 'open' }] }] }],
      ['a key inside arrives', { plans: [{ group: 1, walked: PATH, way: 'moth-stair', place: grid, arrives: { grid, at: [1, 1], rooms: [] } }] }],
      ['arrives without a way', { plans: [{ ...part, arrives: { grid, at: [1, 1] } }] }],
      ['one group twice', { plans: [part, part] }],
      ['a group that is no number', { plans: [{ ...part, group: '1; 2' }] }],
      ['a group that is not there', { plans: [{ ...part, group: 40 }] }],
      ['a part that is no object', { plans: [5] }],
      ['walked that is no list', { plans: [{ group: 1, walked: 'north' }] }],
      ['a part with nothing in it', { plans: [{ group: 1 }] }],
      ['squares that do not begin the plan', { plans: [{ group: 1, walked: [[3, 1]] }] }],
      ['more squares than the plan has', { plans: [{ group: 1, walked: [...PATH, [5, 1]] }] }],
      ['a way the plan does not end at', { plans: [{ group: 1, walked: PATH, way: 'moth-stair', place: grid }] }],
      ['an empty way, where the plan has none', { plans: [{ group: 1, walked: PATH, way: null, place }] }],
      ['a place with no way, before the plan is walked', { plans: [{ group: 1, place }] }],
      ['no list of parts',{ plans: { group: 1 } }],
      ['no parts at all', { plans: null }],
      ['part of a turn', { by_seconds: 90 }],
      ['no time', { by_seconds: 0 }],
      ['time backwards', { by_seconds: -600 }],
      ['an old clock', { seen_version: seen_version - 1 }],
      ['no clock', { seen_version: null }],
    ];
    for (const [what, args] of bad) expect((await take(world.gm, { seen_version, ...args })).error, what).not.toBeNull();
    expect(await standing()).toEqual(before);
    // The same call with nothing wrong in it is carried out.
    expect((await take(world.gm, { seen_version })).error).toBeNull();
    expect(await standing()).toEqual({ seconds: before.seconds + 600, moves: before.moves + 1, plan: PATH.slice(1) });
  });

  it('ticks the campaign when a plan is drawn, cleared or carried out', async () => {
    const tick = async () => Number((must(await world.gm.db.from('campaign_ticks').select('tick').eq('campaign_id', world.campaignId).is('user_id', null)) as { tick: number }[])[0]?.tick ?? 0);
    const steps: (() => Promise<{ ok: boolean }>)[] = [
      () => run(world.gm, clearGroupPlan, { campaignId: world.campaignId, group: 1 }),
      () => draw(),
      async () => run(world.gm, advanceTime, { campaignId: world.campaignId, clock: await clockNow(), seconds: 600, plans: [{ group: 1, walked: [PATH[0]!] }] }),
    ];
    for (const step of steps) {
      const before = await tick();
      expect((await step()).ok).toBe(true);
      expect(await tick()).toBeGreaterThan(before);
    }
  });

  it('takes no plan and no turn in a retired campaign', async () => {
    const before = await standing();
    const seen_version = (await clockNow()).version;
    must(await world.admin.from('campaigns').update({ retired_at: new Date().toISOString() }).eq('id', world.campaignId).select('id'));
    try {
      expect((await world.gm.db.rpc('set_group_plan', { campaign: world.campaignId, party_group: 1, grid, path: [[2, 2]] })).error).not.toBeNull();
      expect((await world.gm.db.rpc('clear_group_plan', { campaign: world.campaignId, party_group: 1 })).error).not.toBeNull();
      expect((await take(world.gm, { seen_version })).error).not.toBeNull();
    } finally {
      must(await world.admin.from('campaigns').update({ retired_at: null }).eq('id', world.campaignId).select('id'));
    }
    expect(await standing()).toEqual(before);
  });
});
