// FX2-14 (#755; fx2-2, fx2-25, B6, B10, B28, B29): the session number set by hand
// (supabase/migrations/20261208100000_fx2_755_session_number.sql). TEST project only; invented names.
// What it checks, in plain words:
//   * only the GM sets the number; a player's call is refused and changes nothing;
//   * the GM sets the running session's number, else the latest's; a number used before is allowed, so two sessions
//     hold one number (the unique index is gone);
//   * a number below 1 is refused;
//   * a session's number still can't be changed by a plain update, only by the command (or its Undo);
//   * a new session takes the latest session's number plus 1, not the highest;
//   * the change is logged under session.setNumber, and its Undo from the log puts the number back.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { runCommand, type CurrentUser } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import type { Db } from '../../src/core/supabase.ts';
import { undoChange } from '../../src/core/undo.ts';
import { endSession, setSessionNumber, startSession } from '../../src/modules/expedition/play.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

let world: World;
const registry = createAppRegistry();
const asDb = (person: Person) => person.db as unknown as Db;
const userOf = async (person: Person) => (await loadCurrentUser(asDb(person))) as CurrentUser;
async function as<I, T, O>(person: Person, command: Parameters<typeof runCommand<I, T, O>>[3], input: I) {
  return runCommand(registry, asDb(person), await userOf(person), command, input);
}
async function ok<T>(result: Promise<{ ok: true; value: T } | { ok: false; message: string }>): Promise<T> {
  const done = await result;
  if (!done.ok) throw new Error(done.message);
  return done.value;
}

/** A fresh campaign with the world's GM and player A. */
async function freshCampaign(): Promise<string> {
  const campaign = must(await world.admin.from('campaigns').insert({ name: 'The Reed Marches', created_by: world.gm.id }).select().single());
  must(
    await world.admin
      .from('members')
      .insert([
        { campaign_id: campaign.id, user_id: world.gm.id, base_role: 'gm' },
        { campaign_id: campaign.id, user_id: world.playerA.id, base_role: 'player' },
      ])
      .select(),
  );
  return campaign.id as string;
}

/** Starts and ends `count` sessions (the last left running when `running`). */
async function sessions(campaignId: string, count: number, running = false) {
  for (let i = 0; i < count; i++) {
    const started = await ok(as(world.gm, startSession, { campaignId }));
    if (i < count - 1 || !running) await ok(as(world.gm, endSession, { campaignId, session: started }));
  }
}

const numbers = async (campaignId: string) =>
  must(await world.admin.from('sessions').select('number').eq('campaign_id', campaignId).eq('undone', false).order('started_at')).map((r) => r.number as number);

beforeAll(async () => {
  world = await buildWorld();
}, 300_000);

afterAll(async () => {
  await tearDownWorld(world);
}, 60_000);

describe('the session number set by hand (FX2-14)', () => {
  // Purpose: only the GM may set it; a player's call is refused and the numbers stay as they were.
  it("is the GM's alone", async () => {
    const campaignId = await freshCampaign();
    await sessions(campaignId, 2);
    const refused = await world.playerA.db.rpc('set_session_number', { campaign: campaignId, new_number: 1 });
    expect(refused.error?.code).toBe('42501');
    expect(await numbers(campaignId)).toEqual([1, 2]);
  });

  // Purpose (fx2-25, B6): the running session takes a number used before; both sessions keep it.
  it('sets the running session to a number used before, and both keep it', async () => {
    const campaignId = await freshCampaign();
    await sessions(campaignId, 4, true);
    const set = await ok(as(world.gm, setSessionNumber, { campaignId, number: 2 }));
    expect(set.number).toBe(2);
    expect(await numbers(campaignId)).toEqual([1, 2, 3, 2]);
  });

  // Purpose (B28): with no session running the latest session's number is set.
  it("sets the latest session's number when none runs", async () => {
    const campaignId = await freshCampaign();
    await sessions(campaignId, 3);
    await ok(as(world.gm, setSessionNumber, { campaignId, number: 9 }));
    expect(await numbers(campaignId)).toEqual([1, 2, 9]);
  });

  // Purpose: 0 is not a session number; the database refuses it in words.
  it('refuses a number below 1', async () => {
    const campaignId = await freshCampaign();
    await sessions(campaignId, 1);
    const zero = await world.gm.db.rpc('set_session_number', { campaign: campaignId, new_number: 0 });
    expect(zero.error?.message).toBe('A session number is a whole number, 1 or more.');
    expect(await numbers(campaignId)).toEqual([1]);
  });

  // Purpose (B10): outside the command a session's number still can't be changed, even by the GM's plain update.
  it("can't be changed by a plain update", async () => {
    const campaignId = await freshCampaign();
    await sessions(campaignId, 1);
    const plain = await world.gm.db.from('sessions').update({ number: 5 }).eq('campaign_id', campaignId).select();
    expect(plain.error?.message).toBe("That can't be changed.");
    expect(await numbers(campaignId)).toEqual([1]);
  });

  // Purpose (B10): a new session takes the latest session's number plus 1, not the highest: after 1, 2, 3, 4 with the
  // fourth set to 2, the next is 3.
  it("numbers a new session from the latest, not the highest", async () => {
    const campaignId = await freshCampaign();
    await sessions(campaignId, 4);
    await ok(as(world.gm, setSessionNumber, { campaignId, number: 2 }));
    const next = await ok(as(world.gm, startSession, { campaignId }));
    expect(next.number).toBe(3);
    expect(await numbers(campaignId)).toEqual([1, 2, 3, 2, 3]);
  });

  // Purpose (B29): the change is logged under session.setNumber with the number before and after, and its Undo from
  // the log puts the number back; the next session then follows the number put back.
  it('is logged, and its Undo puts the number back', async () => {
    const campaignId = await freshCampaign();
    await sessions(campaignId, 4);
    await ok(as(world.gm, setSessionNumber, { campaignId, number: 2 }));
    const [event] = must(await world.admin.from('events').select('id, before, after').eq('campaign_id', campaignId).eq('type', 'session.setNumber'));
    expect([event!.before.number, event!.after.number]).toEqual([4, 2]);
    expect((await as(world.gm, undoChange, { campaignId, eventId: event!.id as string, authorUserId: world.gm.id })).ok).toBe(true);
    expect(await numbers(campaignId)).toEqual([1, 2, 3, 4]);
    expect((await ok(as(world.gm, startSession, { campaignId }))).number).toBe(5);
  });
});
