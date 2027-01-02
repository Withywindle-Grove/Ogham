// The dungeon turn's log lines (DT-A, #944; docs/specs/dungeon-turn.md, DT1 to DT4), moved from
// src/core/events.dungeonTurn.test.ts with their cases (LW6, #1521) and read through the expedition module's
// registration. Invented names ("Wenna", "1. Gate hall").
//   Purpose: each command's line says what changed in plain words from the event alone: the action chosen and for
//   whom (with Something else…'s words), a cleared choice, the familiar mark on and off; and Next turn's line names the
//   turn's closed lines.
import { describe, expect, it } from 'vitest';
import { createRegistry } from '../../core/commands.ts';
import { describeEntry, groupEntries, type LogEvent, type LogNames } from '../../core/events.ts';
import { registerExpedition } from './index.ts';

const registry = createRegistry();
registerExpedition(registry);

const names: LogNames = {
  me: 'user-gm',
  people: new Map([['user-gm', 'Fen'], ['user-ana', 'Ana']]),
  characters: new Map([['actor-wenna', 'Wenna']]),
  companies: new Map(),
  fields: new Map(),
  packs: new Map(),
  items: new Map(),
  places: new Map(),
};

let seq = 0;
function event(type: string, table: string, before: Record<string, unknown> | null, after: Record<string, unknown> | null, extra: Partial<LogEvent> = {}): LogEvent {
  seq += 1;
  return {
    id: `event-${seq}`,
    seq,
    type,
    level: 'simple',
    actorUserId: 'user-ana',
    targetTable: table,
    targetId: `row-${seq}`,
    before,
    after,
    fiat: false,
    reason: null,
    revertsEventId: null,
    requestId: `request-${seq}`,
    createdAt: '2026-12-11T18:30:00Z',
    ...extra,
  };
}
const say = (events: LogEvent[]) => describeEntry(groupEntries(events)[0]!, names, registry);
const line = (rest: Record<string, unknown>) => ({ actor_id: 'actor-wenna', group_number: 1, clock_seconds: 8400, action_id: 'search', action_name: 'Search', words: null, closed: null, ...rest });

describe('Player Actions in the log (DT2)', () => {
  it('a choice names the action and the character', () => {
    expect(say([event('turnAction.set', 'turn_actions', null, line({}))])).toBe('Ana chose Search for Wenna this turn.');
  });

  it("Something else… carries the player's words", () => {
    expect(say([event('turnAction.set', 'turn_actions', null, line({ action_id: 'other', action_name: 'Something else', words: 'Tap the walls with a pole' }))]))
      .toBe('Ana chose Something else for Wenna this turn: “Tap the walls with a pole”.');
  });

  it('a new choice that replaced the old one reads as the new choice', () => {
    const request = { requestId: 'request-swap' };
    expect(say([
      event('turnAction.set', 'turn_actions', { closed: null }, { closed: 'replaced' }, request),
      event('turnAction.set', 'turn_actions', null, line({ action_id: 'listen', action_name: 'Listen' }), request),
    ])).toBe('Ana chose Listen for Wenna this turn.');
  });

  // Purpose (#2364): who searched where stands on the log's Search line, now that Hidden here is gone: the place by its
  // name where the reader's device has it (`placeNames`), and today's line where it doesn't (a player whose group was not
  // shown the place), where the line has no place, and for every other action.
  it('a Search names its place where the reader has it, and no other action does', () => {
    const read: LogNames = { ...names, placeNames: new Map([['place-cellar', 'Flooded cellar']]) };
    const chose = (row: Record<string, unknown>, reader: LogNames) => describeEntry(groupEntries([event('turnAction.set', 'turn_actions', null, line(row))])[0]!, reader, registry);
    const here = { place_id: 'place-cellar' };
    expect(chose(here, read)).toBe('Ana chose Search for Wenna this turn, Flooded cellar.');
    expect(chose({ ...here, words: 'The north wall' }, read)).toBe('Ana chose Search for Wenna this turn, Flooded cellar: “The north wall”.');
    expect(chose(here, names)).toBe('Ana chose Search for Wenna this turn.');
    expect(chose(here, { ...names, placeNames: new Map([['place-attic', 'Attic']]) })).toBe('Ana chose Search for Wenna this turn.');
    expect(chose({ place_id: null }, read)).toBe('Ana chose Search for Wenna this turn.');
    expect(chose({ ...here, action_id: 'listen', action_name: 'Listen' }, read)).toBe('Ana chose Listen for Wenna this turn.');
    // The id is the action's, not its name in the setting rules.
    expect(chose({ ...here, action_name: 'Feel about' }, read)).toBe('Ana chose Feel about for Wenna this turn, Flooded cellar.');
  });

  it('a cleared choice says so', () => {
    expect(say([event('turnAction.clear', 'turn_actions', { closed: null }, { closed: 'cleared' })])).toBe('Ana cleared a choice for the turn.');
  });
});

describe("Next turn's line with the turn's lines closed in it (DT2)", () => {
  // Purpose: the clock's trigger logs the lines' closes before the clock's own change; the Next turn line still reads as
  // the clock's (its table leads the line), for the GM and for a player, as it did with no lines.
  it('reads the same as a Next turn with no lines', () => {
    const request = { requestId: 'request-next', actorUserId: 'user-gm' };
    const clock = (seq: number) => event('time.advance', 'campaign_clocks', { seconds: 8400 }, { seconds: 9000 }, { ...request, seq, id: `event-clock-${seq}` });
    const close = (seq: number) => event('time.advance', 'turn_actions', { closed: null }, { closed: 'turn' }, { ...request, seq, id: `event-close-${seq}` });
    const alone = say([clock(3)]);
    expect(say([close(1), close(2), clock(3)])).toBe(alone);
    expect(groupEntries([close(1), close(2), clock(3)])[0]!.main.targetTable).toBe('campaign_clocks');
  });

  // Purpose (#948, DT2 "Next turn clears the lines and logs them"): with the closed lines read for the page, the one
  // Next turn line also says what each character did this turn and where, with Something else's own words; a line the
  // reader's device could not read is left out, and a line cleared or replaced (not closed by the turn) is not named.
  it("names each character's action for the turn, where the lines were read", () => {
    const request = { requestId: 'request-next', actorUserId: 'user-gm' };
    const clock = event('time.advance', 'campaign_clocks', { seconds: 8400 }, { seconds: 9000 }, { ...request, seq: 13, id: 'event-clock' });
    const close = (seq: number, id: string) => event('time.advance', 'turn_actions', { closed: null }, { closed: 'turn' }, { ...request, seq, id: `event-${id}`, targetId: id });
    const read: LogNames = {
      ...names,
      characters: new Map([['actor-wenna', 'Wenna'], ['actor-orrin', 'Orrin'], ['actor-tamsin', 'Tamsin']]),
      placeNames: new Map([['place-gate', '1. Gate hall']]),
      turnLines: new Map([
        ['line-wenna', { actorId: 'actor-wenna', actionName: 'Search', words: null, placeId: 'place-gate' }],
        ['line-orrin', { actorId: 'actor-orrin', actionName: 'Talk and plan', words: null, placeId: null }],
        ['line-tamsin', { actorId: 'actor-tamsin', actionName: 'Something else', words: 'Tap the walls with a pole', placeId: 'place-hidden' }],
      ]),
    };
    const entry = groupEntries([close(10, 'line-wenna'), close(11, 'line-orrin'), close(12, 'line-tamsin'), close(9, 'line-unread'), clock])[0]!;
    expect(describeEntry(entry, read, registry)).toBe(
      'You moved the clock on 10 minutes. This turn: Wenna (Search, 1. Gate hall); Orrin (Talk and plan); Tamsin (Something else: “Tap the walls with a pole”).',
    );
  });
});

describe("the GM's familiar mark (DT1)", () => {
  const gm = { actorUserId: 'user-gm' };

  it('the familiar mark on and off', () => {
    expect(say([event('turn.setFamiliar', 'turn_states', null, { group_number: 1, familiar: true, closed: false }, gm)])).toBe('You marked this turn as familiar ground.');
    expect(say([event('turn.setFamiliar', 'turn_states', { familiar: true }, { familiar: false }, gm)])).toBe('You took off the familiar ground mark for this turn.');
  });
});

// Moved from src/core/events.dungeonTurn.test.ts with their cases (LW7, #1522).
describe("the GM's dungeon lines (DT3, DT4)", () => {
  const gm = { actorUserId: 'user-gm' };

  it('a hidden way shown, by where it leads, and hidden again', () => {
    expect(say([event('way.reveal', 'way_reveals', null, { route_entry_id: 'bolt-way', label: '11. The Bolt Hole', shown: true }, gm)])).toBe('You showed players the way to 11. The Bolt Hole.');
    expect(say([event('way.reveal', 'way_reveals', { shown: true }, { shown: false }, gm)])).toBe('You hid a hidden way from players again.');
  });

  it("a door's new state, by the door's name on its first change", () => {
    expect(say([event('door.setState', 'door_states', null, { route_entry_id: 'strongroom-door', label: 'The strongroom door', state: 'open' }, gm)])).toBe('You set The strongroom door to open.');
    expect(say([event('door.setState', 'door_states', { state: 'open' }, { state: 'spiked' }, gm)])).toBe('You set a door to spiked.');
  });
});
