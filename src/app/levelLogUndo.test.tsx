// @vitest-environment jsdom
// A level's line in the log and its Undo (the level-up loop, LU12b, #834; Seam 3; lu-31, lu-32; frame 75-F2), and the
// log line's actions as one button group (#1121, la-4). Invented names only (hard rule 2). In plain words:
//   1. Under a level's line: its hit points and what it brought, as the record kept them (75-F2).
//   2. The GM's log offers Undo on a level's line; the player who took it is offered none there (their one undo was
//      the toast, lu-32), while their other lines keep theirs.
//   3. A level undone: the line says the character is back at the level before, and under it that the level waits
//      again and the training stays done (lu-31).
//   4. A line's actions are one group: Add a note, and Undo where offered, each with its icon.
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import { describeEntry, type LogEntry, type LogEvent, type LogNames } from '../core/events.ts';
import type { Db } from '../core/supabase.ts';
import { createFakeDb } from '../testing/fakeDb.ts';
import { levelLineSub, LogView } from './LogView.tsx';
import { registry } from './services.ts';

afterEach(cleanup);

const event = (over: Partial<LogEvent>): LogEvent => ({
  id: 'e1', seq: 1, type: 'level.confirm', level: 'simple', actorUserId: 'player', targetTable: 'actors', targetId: 'wren',
  before: null, after: null, fiat: false, reason: null, revertsEventId: null, requestId: 'r1', createdAt: '2026-12-17T10:00:00Z', ...over,
});

const record = { id: 'lu-1', actor_id: 'wren', level: 4, training_id: 'tr-1', undone: false, picks: { words: ['Beacon call', 'Fen knack: Reed-step'] } };
const taken: LogEntry = {
  main: event({ id: 'e2', seq: 2, targetTable: 'level_ups', targetId: 'lu-1', after: record }),
  events: [event({ id: 'e1', seq: 1, before: { hp_max: 22, level: 3 }, after: { hp_max: 25, level: 4 } }), event({ id: 'e2', seq: 2, targetTable: 'level_ups', targetId: 'lu-1', after: record })],
};
const undoneLine: LogEntry = {
  main: event({ id: 'e3', seq: 3, type: 'event.undo', actorUserId: 'gm', targetTable: 'level_ups', targetId: 'lu-1', before: record, after: { ...record, undone: true }, revertsEventId: 'e2' }),
  events: [event({ id: 'e3', seq: 3, type: 'event.undo', actorUserId: 'gm', targetTable: 'level_ups', targetId: 'lu-1', before: record, after: { ...record, undone: true }, revertsEventId: 'e2' })],
};

describe("a level's line (75-F2)", () => {
  // Purpose (story 70): the GM reads what the level brought under its line.
  it('says the hit points and the gains under the line', () => {
    expect(levelLineSub(taken)).toBe('Hit points 22 → 25; Beacon call; Fen knack: Reed-step');
  });

  // Purpose (#1378; review of PR 1440, nit 3): a level that brought a garb tier says it under the line as the record
  // kept it, "The Heron Mother’s tier 2 garb", one gain between the semicolons.
  it('says a garb gain under the line as “The Heron Mother’s tier 2 garb”', () => {
    const garbed = { ...record, picks: { words: ['Beacon call', 'The Heron Mother’s tier 2 garb', 'Fen knack: Reed-step'] } };
    const withGarb: LogEntry = { main: { ...taken.main, after: garbed }, events: [taken.events[0]!, { ...taken.events[1]!, after: garbed }] };
    expect(levelLineSub(withGarb)).toBe('Hit points 22 → 25; Beacon call; The Heron Mother’s tier 2 garb; Fen knack: Reed-step');
  });

  // Purpose (story 70; lu-26): the line names the character, the level and the mentor; with no mentor, none.
  it('names the level and any mentor', () => {
    const names = { me: 'gm', people: new Map([['player', 'Sam']]), characters: new Map([['wren', 'Wren']]), companies: new Map(), fields: new Map(), packs: new Map(), items: new Map(), places: new Map() } as LogNames;
    const withMentor = { ...record, mentor_name: 'Dame Orrin' };
    const line = (after: Record<string, unknown>): LogEntry => ({ main: { ...taken.main, after }, events: [taken.events[0]!, { ...taken.events[1]!, after }] });
    expect(describeEntry(line(withMentor), names, registry)).toBe('Wren reached level 4, trained with Dame Orrin.');
    expect(describeEntry(taken, names, registry)).toBe('Wren reached level 4.');
  });

  // Purpose (lu-31): the Undo's line says where the character is back, and that the level waits again.
  it('says a level undone is back at the level before, waiting again with the training done', () => {
    const names = { me: 'gm', people: new Map([['gm', 'Mara']]), characters: new Map([['wren', 'Wren']]), companies: new Map(), fields: new Map(), packs: new Map(), items: new Map(), places: new Map() } as LogNames;
    expect(describeEntry(undoneLine, names, registry)).toBe('You undid a level: Wren is back at level 3.');
    expect(levelLineSub(undoneLine)).toBe('Level 4 waits again; the training stays done');
    expect(levelLineSub({ main: event({ type: 'hp.set' }), events: [event({ type: 'hp.set' })] })).toBeNull();
  });
});

function world() {
  const fake = createFakeDb();
  const gmId = fake.addPerson('gm@example.test');
  const playerId = fake.addPerson('player@example.test');
  const camp = fake.addCampaign('The Reed Marches', gmId);
  const wren = fake.addCharacter(camp, 'Wren', { ownerId: playerId });
  fake.addMember(camp, playerId, 'player', wren);
  const row = (over: Record<string, unknown>) => ({
    campaign_id: camp, level: 'simple', actor_user_id: playerId, before: null, after: null, fiat: false, reason: null, reverts_event_id: null,
    request_id: 'r-level', created_at: '2026-12-17T10:00:00Z', group_number: null, audience: 'all', ...over,
  });
  const rec = { id: 'lu-1', campaign_id: camp, actor_id: wren, level: 4, training_id: null, undone: false, picks: { words: ['Beacon call'] } };
  fake.tables.events.push(
    row({ id: 'ev-a', seq: 801, type: 'level.confirm', target_table: 'actors', target_id: wren, before: { id: wren, hp_max: 22 }, after: { id: wren, hp_max: 25 } }),
    row({ id: 'ev-b', seq: 802, type: 'level.confirm', target_table: 'level_ups', target_id: 'lu-1', after: rec }),
  );
  return { fake, db: fake.db as unknown as Db, camp, gmId, playerId };
}

describe("the level's Undo in the log (lu-32)", () => {
  // Purpose (story 80; 75-F2): the GM undoes a level from its line, in the line's one group of actions.
  it('offers the GM Undo beside Add a note, as one group', async () => {
    const w = world();
    w.fake.signInAs(w.gmId);
    const user = userEvent.setup();
    render(<LogView db={w.db} user={{ id: w.gmId, roles: { [w.camp]: 'gm' } }} campaignId={w.camp} />);
    await user.click(await screen.findByRole('button', { name: /Hit points 22 → 25; Beacon call/ }));
    const undo = await screen.findByRole('button', { name: /^Undo: / });
    const group = undo.closest('.button-group') as HTMLElement;
    expect(group).toBeTruthy();
    expect(within(group).getAllByRole('button').map((b) => b.textContent)).toEqual(['Add a note', 'Undo']);
  });

  // Purpose (lu-32): after the toast, the player who took the level is offered no Undo on its line.
  it('offers the player no Undo on their level’s line', async () => {
    const w = world();
    w.fake.signInAs(w.playerId);
    const user = userEvent.setup();
    render(<LogView db={w.db} user={{ id: w.playerId, roles: { [w.camp]: 'player' } }} campaignId={w.camp} />);
    await user.click(await screen.findByRole('button', { name: /Hit points 22 → 25; Beacon call/ }));
    expect(await screen.findByRole('button', { name: /^Add a note to: / })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^Undo: / })).toBeNull();
  });
});

describe("a player's own marks and Notes in the log (#1658, #1689, #1692)", () => {
  /** The log after the player put a notice away, archived a hook and wrote in their Notes, as `who` reads it, every line in it. */
  async function marksLog(who: 'gm' | 'player') {
    const w = world();
    const mark = (id: string, kind: string) => ({ id, campaign_id: w.camp, player_user_id: w.playerId, mark: kind, kind: 'hook', about: 'send-1', undone: false });
    const line = (id: string, seq: number, type: string, markId: string, kind: string) => ({
      id, seq, type, target_table: 'player_marks', target_id: markId, before: null, after: mark(markId, kind), campaign_id: w.camp, level: 'verbose', actor_user_id: w.playerId, fiat: false,
      reason: null, reverts_event_id: null, request_id: `r-${id}`, created_at: '2026-12-22T10:00:00Z', group_number: null, audience: 'all',
    });
    w.fake.tables.player_marks.push(mark('mark-1', 'putAway'), mark('mark-2', 'archived'));
    const page = { id: 'page-1', campaign_id: w.camp, player_user_id: w.playerId, body: 'The ferryman lied.', version: 1, undone: false };
    w.fake.tables.player_notes.push(page);
    w.fake.tables.events.push(
      line('ev-c', 803, 'notice.putAway', 'mark-1', 'putAway'),
      line('ev-d', 804, 'hook.archive', 'mark-2', 'archived'),
      { ...line('ev-e', 805, 'playerNotes.write', 'page-1', ''), target_table: 'player_notes', after: page },
    );
    const id = who === 'gm' ? w.gmId : w.playerId;
    w.fake.signInAs(id);
    const user = userEvent.setup();
    render(<LogView db={w.db} user={{ id, roles: { [w.camp]: who } }} campaignId={w.camp} />);
    // All three are verbose lines, shown once the log is asked for them.
    await user.click(await screen.findByRole('checkbox'));
    return user;
  }
  const LINES = [/put away a notice/, /archived a call to adventure/, /wrote in (your|their) Notes/];

  // Purpose (scn-17; the log offers no Undo the database refuses): the GM reads the three lines and is offered no Undo.
  it('offers the GM no Undo on a notice put away, a hook archived or a page of Notes', async () => {
    const user = await marksLog('gm');
    for (const words of LINES) {
      await user.click(await screen.findByRole('button', { name: words }));
      expect(await screen.findByRole('button', { name: /^Add a note to: / })).toBeTruthy();
      expect(screen.queryByRole('button', { name: /^Undo: / })).toBeNull();
      await user.click(screen.getByRole('button', { name: words, expanded: true }));
    }
  });

  // Purpose: the player whose lines they are keeps the Undo on all three, so a notice, a hook or a page as it was comes
  // back from the log too.
  it('offers the player Undo on their own', async () => {
    const user = await marksLog('player');
    for (const words of LINES) {
      await user.click(await screen.findByRole('button', { name: words }));
      expect(await screen.findByRole('button', { name: /^Undo: / })).toBeTruthy();
      await user.click(screen.getByRole('button', { name: words, expanded: true }));
    }
  });
});
