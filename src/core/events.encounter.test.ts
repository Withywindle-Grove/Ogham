// The encounter loop's log lines (EN2, #639; docs/specs/encounter-loop.md, the EN2 table; page 65's 65-8 and 65-9).
// Invented names ("Lurkers", "Encounters in the harbour").
//   Purpose: each step's line is built from the event alone (the answer, the other side's short name, the number and
//   the unit), in the spec's words, with no "who"; a place's card and a dismissed check read in the GM's voice; an
//   undone answer or dismissal reads as every undo does.
import { describe, expect, it } from 'vitest';
import { describeEntry, groupEntries, type LogEvent, type LogNames } from './events.ts';

const names: LogNames = {
  me: 'user-gm',
  people: new Map([['user-gm', 'Fen'], ['user-ana', 'Ana']]),
  characters: new Map(),
  companies: new Map(),
  fields: new Map(),
  packs: new Map(),
  items: new Map(),
  places: new Map(),
};

let seq = 0;
function event(type: string, after: Record<string, unknown> | null, extra: Partial<LogEvent> = {}): LogEvent {
  seq += 1;
  return {
    id: `event-${seq}`,
    seq,
    type,
    level: 'simple',
    actorUserId: 'user-gm',
    targetTable: 'encounter_answers',
    targetId: `answer-${seq}`,
    before: null,
    after,
    fiat: false,
    reason: null,
    revertsEventId: null,
    requestId: `request-${seq}`,
    createdAt: '2026-12-05T18:30:00Z',
    ...extra,
  };
}
const say = (e: LogEvent, reader: LogNames = names) => describeEntry(groupEntries([e])[0]!, reader);
const answer = (kind: string, rest: Record<string, unknown>) => ({ kind, run: 1, other_name: 'Lurkers', encounter_id: 'card-1', ...rest });

describe("an encounter's lines (65-8)", () => {
  it('surprise reads one line an answer, the other side named in brackets', () => {
    expect(say(event('encounter.surprise', answer('surprise', { answer: 'others' })))).toBe('The other side was surprised (Lurkers).');
    expect(say(event('encounter.surprise', answer('surprise', { answer: 'party' })))).toBe('The party was surprised.');
    expect(say(event('encounter.surprise', answer('surprise', { answer: 'both' })))).toBe('Both sides were surprised.');
    expect(say(event('encounter.surprise', answer('surprise', { answer: 'neither' })))).toBe('No one was surprised.');
  });

  it('distance reads the number and the unit as shown, 0 and 999 included', () => {
    expect(say(event('encounter.distance', answer('distance', { distance: 40, unit: 'feet' })))).toBe('They met at 40 feet.');
    expect(say(event('encounter.distance', answer('distance', { distance: 0, unit: 'paces' })))).toBe('They met at 0 paces.');
    expect(say(event('encounter.distance', answer('distance', { distance: 999, unit: 'yards' })))).toBe('They met at 999 yards.');
  });

  it('initiative names the winner without a verb on the side', () => {
    expect(say(event('encounter.initiative', answer('initiative', { answer: 'party' })))).toBe('The party won initiative.');
    expect(say(event('encounter.initiative', answer('initiative', { answer: 'others' })))).toBe('The other side won initiative (Lurkers).');
    expect(say(event('encounter.initiative', answer('initiative', { answer: 'tie' })))).toBe('Initiative was tied.');
  });

  it("the reaction is the row's result with the other side's name, and a long name is never cut", () => {
    expect(say(event('encounter.reaction', answer('reaction', { answer: 'Neutral' })))).toBe('The reaction was Neutral (Lurkers).');
    const long = 'The Lantern Wardens of the Drowned Causeway Gate';
    expect(say(event('encounter.surprise', answer('surprise', { answer: 'others', other_name: long })))).toBe(`The other side was surprised (${long}).`);
  });

  it("a player reads the same words (no one's name in them)", () => {
    expect(say(event('encounter.initiative', answer('initiative', { answer: 'others' })), { ...names, me: 'user-ana' })).toBe('The other side won initiative (Lurkers).');
  });
});

describe("a place's card and a dismissed check (SB-5, 65-9)", () => {
  it("a card made at a place reads in the queued hit's voice", () => {
    expect(say(event('encounter.meet', { place_id: 'place-1', pieces: [{ piece: 'piece-1' }] }, { targetTable: 'waiting_encounters', level: 'verbose' }))).toBe('You queued an encounter from a place.');
  });

  it("a dismissed check is the GM's line, with the check's shown name", () => {
    expect(say(event('check.dismiss', { name: 'Encounters in the harbour', check_key: 'check:mode:harbour' }, { targetTable: 'check_dismissals' }))).toBe('You dismissed an encounter check (Encounters in the harbour).');
  });
});

describe('Undo (hard rule 4)', () => {
  it('an undone answer or dismissal reads as every undo does', () => {
    expect(say(event('event.undo', { undone: true }, { before: { undone: false }, revertsEventId: 'event-1' }))).toBe('You undid a change to an encounter’s answer.');
    expect(say(event('event.undo', { undone: true }, { before: { undone: false }, targetTable: 'check_dismissals', revertsEventId: 'event-2' }))).toBe('You undid a change to a dismissed check.');
  });
});
