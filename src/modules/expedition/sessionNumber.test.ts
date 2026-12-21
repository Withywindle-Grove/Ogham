// FX2-14 (#755, item 12; fx2-2, fx2-25, B28, B29): the GM sets the session number by hand. Seam 1, the rules without
// a screen, against the stand-in database (its set_session_number and start_session copy the database's; the database
// itself is supabase/tests/fx2-755-session-number.test.ts). Invented names only.
// What it checks, in plain words:
//   * the session line splits into "Session 4." (the GM's link) and the rest, and still reads as one line;
//   * the field reads a whole number of 1 or more, and nothing else;
//   * the pop-up's line says the next session's number, and that both stay when another session holds the number;
//   * session.setNumber sets the running session's number, else the latest's (B28); a number used before is allowed;
//     the next session started takes the latest's number plus 1, not the highest;
//   * the log reads "set session 4 to session 2" (B29); Undo from the toast and from the log leave the same state.
import { beforeEach, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../app/commandRegistry.ts';
import { runCommand, type Command, type CurrentUser } from '../../core/commands.ts';
import { describeEntry, groupEntries, type LogEvent, type LogNames } from '../../core/events.ts';
import { undoChange, undoLatest } from '../../core/undo.ts';
import { createFakeDb, type FakeWorld } from '../../testing/fakeDb.ts';
import { endSession, setSessionNumber, startSession } from './play.ts';
import { sessionLine, sessionLineParts, sessionNumberLine, sessionNumberOf } from './sceneTop.ts';

describe('the session line in two parts (72-G2)', () => {
  // Purpose: the GM's Menu bar shows "Session 4." as its own part (the link) and the region after it; before the first
  // session both parts are empty, so the bar has no session line (gpp-13), while the players' joined line still reads
  // the campaign's name; once a session runs the line returns.
  it('splits "Session 4." from the rest, and gives no line before the first session', () => {
    const at = { campaignName: 'The Reed Marches' };
    expect(sessionLineParts({ ...at, state: 'running', sessionNumber: 4, region: 'Saltwick Island' })).toEqual({ session: 'Session 4.', rest: 'Saltwick Island.' });
    expect(sessionLineParts({ ...at, state: 'paused', sessionNumber: 4, region: null })).toEqual({ session: 'Session 4.', rest: '' });
    expect(sessionLineParts({ ...at, state: 'none', sessionNumber: null, region: 'Saltwick Island' })).toEqual({ session: null, rest: '' });
    expect(sessionLine({ ...at, state: 'none', sessionNumber: null, region: 'Saltwick Island' })).toBe('The Reed Marches');
    expect(sessionLineParts({ ...at, state: 'running', sessionNumber: 1, region: null })).toEqual({ session: 'Session 1.', rest: '' });
    expect(sessionLineParts({ ...at, state: 'running', sessionNumber: null, region: null })).toEqual({ session: null, rest: 'The Reed Marches' });
    expect(sessionLine({ ...at, state: 'running', sessionNumber: 999, region: 'Saltwick Island' })).toBe('Session 999. Saltwick Island.');
  });
});

describe("the number's field and line (72-G2)", () => {
  // Purpose: only a whole number of 1 or more is a session number; empty, 0, a fraction, a sign or words are not.
  it('reads a whole number of 1 or more', () => {
    expect(sessionNumberOf('2')).toBe(2);
    expect(sessionNumberOf(' 999 ')).toBe(999);
    for (const text of ['', '0', '00', '-3', '2.5', '1e3', 'two', '+4', '99999999999']) expect(sessionNumberOf(text)).toBeNull();
  });

  // Purpose: the line names the next session (the number plus 1), and adds that both stay when the number is used.
  it('says the next session, and that both stay when the number is used', () => {
    expect(sessionNumberLine({ number: 2, usedByAnother: false })).toBe('The next session will be 3.');
    expect(sessionNumberLine({ number: 2, usedByAnother: true })).toBe('The next session will be 3. Session 2 is in the log already: both stay, each with its date.');
    expect(sessionNumberLine({ number: null, usedByAnother: false })).toBeNull();
  });
});

describe('session.setNumber (seam 1)', () => {
  let world: FakeWorld;
  let gm: string;
  let sam: string;
  let campaignId: string;
  const registry = createAppRegistry();
  const asGm = (): CurrentUser => ({ id: gm, roles: { [campaignId]: 'gm' } });
  const run = <I, T, O>(command: Command<I, T, O>, input: I, user = asGm()) => runCommand(registry, world.db, user, command, input);
  const numbers = () => world.tables.sessions.filter((s) => s.campaign_id === campaignId && !s.undone).map((s) => Number(s.number));
  async function sessions(count: number, endLast = true) {
    for (let i = 0; i < count; i++) {
      const started = await run(startSession, { campaignId });
      if (!started.ok) throw new Error(started.message);
      if (i < count - 1 || endLast) await run(endSession, { campaignId, session: started.value });
    }
  }

  beforeEach(() => {
    world = createFakeDb();
    gm = world.addPerson('priya@lantern.example', 'Priya');
    sam = world.addPerson('sam@lantern.example', 'Sam');
    campaignId = world.addCampaign('The Reed Marches', gm);
    world.addMember(campaignId, sam, 'player');
    world.signInAs(gm);
  });

  // Purpose: the GM sets the running session's number to one used before; both sessions keep it, and the next session
  // started takes the latest's number plus 1 (3), not the highest plus 1 (5).
  it("sets the running session's number, repeats one, and numbers the next from it", async () => {
    await sessions(4, false);
    const set = await run(setSessionNumber, { campaignId, number: 2 });
    expect(set.ok && set.value.number).toBe(2);
    expect(numbers()).toEqual([1, 2, 3, 2]);
    const running = world.tables.sessions.find((s) => s.ended_at === null)!;
    await run(endSession, { campaignId, session: { id: String(running.id), version: Number(running.version) } as never });
    const next = await run(startSession, { campaignId });
    expect(next.ok && next.value.number).toBe(3);
  });

  // Purpose (B28): with no session running, the command sets the latest session's number.
  it("sets the latest session's number when none runs", async () => {
    await sessions(3);
    const set = await run(setSessionNumber, { campaignId, number: 7 });
    expect(set.ok && set.value.number).toBe(7);
    expect(numbers()).toEqual([1, 2, 7]);
  });

  // Purpose: a player cannot set the number (GM only, 03); 0 is refused and changes nothing.
  it("refuses a player, and a number that isn't one", async () => {
    await sessions(2);
    const player = await run(setSessionNumber, { campaignId, number: 1 }, { id: sam, roles: { [campaignId]: 'player' } });
    expect(player.ok).toBe(false);
    const zero = await run(setSessionNumber, { campaignId, number: 0 });
    expect(zero.ok ? 'set' : zero.message).toBe('A session number is a whole number, 1 or more.');
    expect(numbers()).toEqual([1, 2]);
  });

  // Purpose (B29): the log reads "set session 4 to session 2"; its Undo, from the toast or from the log, puts 4 back
  // the same way, and the next session follows the number put back.
  it('logs "set session 4 to session 2", and both Undo doors put 4 back', async () => {
    const names: LogNames = { me: gm, people: new Map([[gm, 'Priya']]), characters: new Map(), companies: new Map(), fields: new Map(), packs: new Map(), items: new Map(), places: new Map(), gms: new Set([gm]) };
    const toLog = (r: Record<string, unknown>): LogEvent => ({
      id: String(r.id),
      seq: Number(r.seq),
      type: String(r.type),
      level: 'simple',
      actorUserId: String(r.actor_user_id),
      targetTable: String(r.target_table),
      targetId: String(r.target_id),
      before: (r.before ?? null) as LogEvent['before'],
      after: (r.after ?? null) as LogEvent['after'],
      fiat: false,
      reason: null,
      revertsEventId: (r.reverts_event_id ?? null) as string | null,
      requestId: (r.request_id ?? null) as string | null,
      createdAt: String(r.created_at ?? ''),
    });
    const states: number[][] = [];
    for (const door of ['toast', 'log'] as const) {
      world = createFakeDb();
      gm = world.addPerson('priya@lantern.example', 'Priya');
      campaignId = world.addCampaign('The Reed Marches', gm);
      world.signInAs(gm);
      names.me = gm;
      names.people = new Map([[gm, 'Priya']]);
      names.gms = new Set([gm]);
      await sessions(4);
      expect((await run(setSessionNumber, { campaignId, number: 2 })).ok).toBe(true);
      const event = world.tables.events.find((e) => e.type === 'session.setNumber')!;
      expect(describeEntry(groupEntries([toLog(event)])[0]!, names, registry)).toBe('You set session 4 to session 2.');
      if (door === 'toast') expect(await undoLatest(registry, world.db, asGm(), campaignId, 'session.setNumber', null)).toMatchObject({ kind: 'undone' });
      else expect((await run(undoChange, { campaignId, eventId: String(event.id), authorUserId: gm })).ok).toBe(true);
      const back = world.tables.events.find((e) => e.reverts_event_id === event.id)!;
      expect(describeEntry(groupEntries([toLog(back)])[0]!, { ...names, eventTypes: new Map([[String(event.id), 'session.setNumber']]) })).toBe('You undid a change to the session.');
      states.push(numbers());
      const next = await run(startSession, { campaignId });
      expect(next.ok && next.value.number).toBe(5);
    }
    expect(states).toEqual([
      [1, 2, 3, 4],
      [1, 2, 3, 4],
    ]);
  });
});
