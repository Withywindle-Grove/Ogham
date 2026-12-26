// A status changes only through its commands, in every column (ticket #2002; migration
// …_audit_10_status_rules_every_column.sql). A local database; invented statuses and characters. What it
// checks, in plain words:
//   * a player's direct write to any column of their own character's status is refused, and the row stays as the GM made
//     it; the columns are read from the row, so a column added later must be named here;
//   * the player's own commands still work: step, remove, and the Undo of each;
//   * a rest and a timer, which the clock ends, still end their statuses, and the GM still corrects a row.
// (Rests in full: m5b-g6-until-rest.test.ts and m5b-g6-rest-flow.test.ts. A status's time: m5b-status-time.test.ts.)
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { runCommand, type CurrentUser } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import type { Db } from '../../src/core/supabase.ts';
import { undoChange } from '../../src/core/undo.ts';
import { startExpedition } from '../../src/modules/expedition/play.ts';
import { answerRest } from '../../src/modules/expedition/restFlow.ts';
import { addStatus, removeStatus, stepStatus, type NewStatus } from '../../src/modules/expedition/statusPlay.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

type Row = Record<string, unknown>;

let world: World;
let packId = '';
let campaignId = '';
let reed = { id: '', campaignId: '', ownerUserId: '' };
const registry = createAppRegistry();
const asDb = (person: Person) => person.db as unknown as Db;
async function as<I, T, O>(person: Person, command: Parameters<typeof runCommand<I, T, O>>[3], input: I): Promise<O> {
  const done = await runCommand(registry, asDb(person), (await loadCurrentUser(asDb(person))) as CurrentUser, command, input);
  if (!done.ok) throw new Error(done.message);
  return done.value;
}

const LEVELS = [{ id: 'damp', name: 'Damp' }, { id: 'soaked', name: 'Soaked' }];
const TURN = 600;

beforeAll(async () => {
  world = await buildWorld();
  packId = must(await world.admin.from('packs').insert({ owner_user_id: world.gm.id, name: 'Marsh ills' }).select('id').single()).id as string;
  must(await world.admin.from('library_entries').insert({ pack_id: packId, kind: 'condition', pack_entry_id: 'wet', name: 'Wet', data: { id: 'wet', name: 'Wet', levels: LEVELS } }).select('id'));
  campaignId = must(await world.admin.from('campaigns').insert({ name: 'The Sodden Causeway', created_by: world.gm.id }).select('id').single()).id as string;
  must(
    await world.admin
      .from('members')
      .insert([
        { campaign_id: campaignId, user_id: world.gm.id, base_role: 'gm' },
        { campaign_id: campaignId, user_id: world.playerA.id, base_role: 'player' },
      ])
      .select(),
  );
  must(await world.admin.from('campaign_packs').insert({ campaign_id: campaignId, pack_id: packId, option_choices: {}, priority: 1 }).select());
  const actor = must(
    await world.admin
      .from('actors')
      .insert({ campaign_id: campaignId, kind: 'pc', name: 'Reed the Ferrywarden', owner_type: 'user', owner_user_id: world.playerA.id, approval: 'approved', status: 'active', level: 1 })
      .select('id')
      .single(),
  );
  reed = { id: actor.id as string, campaignId, ownerUserId: world.playerA.id };
  await as(world.gm, startExpedition, { campaignId, mode: 'dungeon' });
}, 300_000);

afterAll(async () => {
  if (packId) await world.admin.from('packs').delete().eq('id', packId);
  await tearDownWorld(world);
}, 60_000);

const give = async (status: Partial<NewStatus> & { name: string }) =>
  (await as(world.gm, addStatus, { target: { campaignId, characters: [reed], secret: false }, status: { condition: null, timer: null, secret: false, ...status } }))[0]!;
// Wet at its first level: one still on from an earlier test ends first (given again, it would step up).
const wet = async () => {
  must(await world.gm.db.from('character_statuses').update({ ended_at: 0, end_reason: 'removed' }).eq('actor_id', reed.id).is('ended_at', null).select('id'));
  return give({ name: 'Wet', condition: { id: 'wet', name: 'Wet', icon: null, stacks: false, levels: LEVELS, defaultRounds: null, note: 'Cold to the bone.' } });
};
const rowOf = async (id: string) => must(await world.admin.from('character_statuses').select('*').eq('id', id).single()) as Row;
const undoLast = async (type: string) => {
  const line = must(await world.admin.from('events').select('id').eq('campaign_id', campaignId).eq('type', type).order('seq', { ascending: false }).limit(1))[0]!;
  await as(world.playerA, undoChange, { campaignId, eventId: line.id as string, authorUserId: world.playerA.id });
};
const clock = async (seconds: number, rest: unknown = null) => {
  const { error } = await world.gm.db.rpc('advance_clock', { campaign: campaignId, by_seconds: seconds, ...(rest ? { rest } : {}) });
  expect(error).toBeNull();
};

// A changed value for each column of the table but the two a direct write may touch (`updated_at`, `version`).
const CHANGES: Row = {
  id: '00000000-0000-4000-8000-000000000001',
  campaign_id: '00000000-0000-4000-8000-000000000002',
  actor_id: '00000000-0000-4000-8000-000000000003',
  name: 'Dry as a bone',
  condition_id: 'lantern-blessed',
  icon: 'star',
  stacks: 3,
  stacking: true,
  levels: [{ id: 'fine', name: 'Fine' }],
  level: 1,
  source: 'typed',
  note: 'Nothing at all.',
  started_at: 999,
  ends_at: 1200,
  total_seconds: 1200,
  unit: 'turn',
  secret: true,
  ended_at: 5,
  end_reason: 'removed',
  undone: true,
  until_rest: true,
  caster_id: '00000000-0000-4000-8000-000000000004',
  length_figures: { level: 9 },
  ended_for: '00000000-0000-4000-8000-000000000005',
  concentration_id: '00000000-0000-4000-8000-000000000006',
  tone: 'boon',
  created_at: '2020-01-01T00:00:00Z',
};

describe('a status changes only through its commands (#2002)', () => {
  // Purpose: a player's direct write is refused in every column of their own character's status, one at a time, and the
  // row stays as the GM made it. The columns come from the row: one with no value above fails here, so it gets one.
  it('a direct write is refused in every column', async () => {
    const made = await wet();
    const before = await rowOf(made.id);
    const columns = Object.keys(before).filter((c) => !['updated_at', 'version'].includes(c));
    expect(columns.filter((c) => !(c in CHANGES))).toEqual([]);
    const passed: string[] = [];
    // The id last: a row with a new id is not found again.
    for (const column of [...columns.filter((c) => c !== 'id'), 'id']) {
      expect([column, JSON.stringify(before[column])]).not.toEqual([column, JSON.stringify(CHANGES[column])]);
      const { error } = await world.playerA.db.from('character_statuses').update({ [column]: CHANGES[column] }).eq('id', made.id).select('id');
      if (!error) passed.push(column);
    }
    expect(passed).toEqual([]);
    expect(await rowOf(made.id)).toEqual(before);
  });

  // Purpose: the player's own commands still change their status: a step up, its Undo, the removal and its Undo.
  it('step, remove and the Undo of each still work', async () => {
    const made = await wet();
    expect((await as(world.playerA, stepStatus, { character: reed, status: made, step: 1 })).level).toBe(1);
    await undoLast('status.step');
    expect((await rowOf(made.id)).level).toBe(made.level);
    const now = { ...made, version: (await rowOf(made.id)).version as number };
    expect((await as(world.playerA, removeStatus, { character: reed, status: now })).endedAt).not.toBeNull();
    await undoLast('status.remove');
    expect(await rowOf(made.id)).toMatchObject({ ended_at: null, end_reason: null });
  });

  // Purpose: what the clock ends still ends: a status until rest when the character rests, and a timer that runs out;
  // and the GM still corrects a row straight.
  it('a rest and a timer still end a status, and the GM still corrects one', async () => {
    const soaked = await give({ name: 'Soaked', untilRest: true });
    const lit = await give({ name: 'Marsh-lit', timer: { seconds: TURN, unit: 'turn' } });
    must(await world.gm.db.from('character_statuses').update({ note: 'Boots and all.' }).eq('id', soaked.id).select('id').single());
    expect((await rowOf(soaked.id)).note).toBe('Boots and all.');
    await as(world.playerA, answerRest, { target: { campaignId, characters: [reed] }, answer: 'rest' });
    await clock(TURN, { actors: [reed.id], condition: null });
    expect(await rowOf(soaked.id)).toMatchObject({ end_reason: 'rested' });
    expect(await rowOf(lit.id)).toMatchObject({ end_reason: 'timer' });
  });
});
