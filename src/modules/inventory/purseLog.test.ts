// The inventory module's purse lines (December step 6b), moved from src/core/events.test.ts with their cases (LW8,
// #1523) and read through the module's registration, in the approved words (pu-7; the lead's ruling on the GM's moves,
// 2026-11-13). Invented names and coins only (hard rule 2).
import { describe, expect, it } from 'vitest';
import { createRegistry } from '../../core/commands.ts';
import { describeEntry, groupEntries, type LogEvent, type LogNames } from '../../core/events.ts';
import { registerInventory } from './index.ts';

const registry = createRegistry();
registerInventory(registry);

const names: LogNames = {
  me: 'user-sam',
  people: new Map([
    ['user-sam', 'Sam'],
    ['user-priya', 'Priya'],
    ['user-jo', 'Jo'],
  ]),
  characters: new Map([
    ['actor-wren', 'Wren'],
    ['actor-ash', 'Ash'],
  ]),
  companies: new Map(),
  fields: new Map(),
  packs: new Map(),
  items: new Map(),
  places: new Map([['place-stash', 'Party stash']]),
};

let seq = 0;
function event(type: string, extra: Partial<LogEvent> = {}): LogEvent {
  seq += 1;
  return {
    id: `event-${seq}`,
    seq,
    type,
    level: 'simple',
    actorUserId: 'user-priya',
    targetTable: 'actors',
    targetId: 'actor-wren',
    before: null,
    after: null,
    fiat: false,
    reason: null,
    revertsEventId: null,
    requestId: `request-${seq}`,
    createdAt: '2026-10-20T18:30:00Z',
    ...extra,
  };
}

describe('purse lines', () => {
  const purseNames: LogNames = {
    ...names,
    characters: new Map([
      ['actor-wren', 'Wren'],
      ['actor-moss', 'Moss'],
    ]),
    gms: new Set(['user-priya']),
    purses: new Map([
      ['purse-wren', { actorId: 'actor-wren' }],
      ['purse-moss', { actorId: 'actor-moss' }],
      ['purse-stash', { actorId: null }],
    ]),
    coinAmount: (key, n) => `${n} ${key === 'heron' ? 'herons' : key}`,
  };
  const line = (type: string, actorUserId: string, purse: string, was: number, now: number, requestId: string, reason: string | null = null) =>
    event(type, { actorUserId, targetTable: 'purses', targetId: purse, before: { coins: { heron: was } }, after: { coins: { heron: now } }, requestId, reason });
  const read = (lines: LogEvent[], who: Partial<LogNames> = {}) => describeEntry(groupEntries(lines)[0]!, { ...purseNames, ...who }, registry);

  // Purpose: the GM's move between two characters reads as the GM's, never a character's, and the same for both players.
  it('the GM moving coin between two characters: "Your GM moved 10 herons from Wren to Moss."', () => {
    const from = line('purse.take', 'user-priya', 'purse-wren', 30, 20, 'req-gm-move', 'with:actor-moss');
    const to = line('purse.take', 'user-priya', 'purse-moss', 0, 10, 'req-gm-move', 'with:actor-wren');
    expect(read([from, to])).toBe('Your GM moved 10 herons from Wren to Moss.');
    // Wren’s player reads only Wren’s side, Moss’s player only Moss’s: the same line.
    expect(read([from], { purses: new Map([['purse-wren', { actorId: 'actor-wren' }]]) })).toBe('Your GM moved 10 herons from Wren to Moss.');
    expect(read([to], { purses: new Map([['purse-moss', { actorId: 'actor-moss' }]]) })).toBe('Your GM moved 10 herons from Wren to Moss.');
  });

  // Purpose: the GM taking from the stash for a character reads as the GM's gift from the stash.
  it('the GM from the stash to a character: "Your GM gave Moss 10 herons from the stash."', () => {
    const from = line('purse.take', 'user-priya', 'purse-stash', 10, 0, 'req-gm-stash', 'with:actor-moss');
    const to = line('purse.take', 'user-priya', 'purse-moss', 0, 10, 'req-gm-stash', 'with:stash');
    expect(read([from, to])).toBe('Your GM gave Moss 10 herons from the stash.');
  });

  // Purpose (#1871): the GM's give from a character's purse reads as the GM's move, never as the character's own gift; a
  // player's give keeps its words.
  it('the GM giving from a character: "Your GM moved 5 herons from Wren to Moss.", or "to the stash."', () => {
    const toMoss = [
      line('purse.give', 'user-priya', 'purse-wren', 30, 25, 'req-gm-give', 'with:actor-moss'),
      line('purse.give', 'user-priya', 'purse-moss', 0, 5, 'req-gm-give', 'with:actor-wren'),
    ];
    const toStash = [
      line('purse.give', 'user-priya', 'purse-wren', 30, 25, 'req-gm-put', 'with:stash'),
      line('purse.give', 'user-priya', 'purse-stash', 0, 5, 'req-gm-put', 'with:actor-wren'),
    ];
    expect(read(toMoss)).toBe('Your GM moved 5 herons from Wren to Moss.');
    expect(read(toMoss, { me: 'user-priya' })).toBe('You moved 5 herons from Wren to Moss.');
    expect(read(toStash)).toBe('Your GM moved 5 herons from Wren to the stash.');
    expect(read(toMoss.map((e) => ({ ...e, actorUserId: 'user-sam' })))).toBe('Wren gave Moss 5 herons');
    expect(read(toStash.map((e) => ({ ...e, actorUserId: 'user-sam' })))).toBe('Wren put 5 herons in the stash');
  });

  // Purpose: "<Name> took … from <Other>" stays only for a player's own take from a Down or dead character, made before
  // #1871 ended them: an old line keeps its words.
  it('a player taking from a dead character: "Moss took 10 herons from Wren"', () => {
    const from = line('purse.take', 'user-jo', 'purse-wren', 10, 0, 'req-take', 'with:actor-moss');
    const to = line('purse.take', 'user-jo', 'purse-moss', 0, 10, 'req-take', 'with:actor-wren');
    expect(read([from, to])).toBe('Moss took 10 herons from Wren');
  });

  // Purpose: pu-7's other lines read as written.
  it("the GM's take and the GM at the stash, in pu-7's words", () => {
    expect(read([line('purse.remove', 'user-priya', 'purse-wren', 30, 20, 'req-r1')])).toBe('Your GM took 10 herons from Wren');
    expect(read([line('purse.add', 'user-priya', 'purse-stash', 0, 20, 'req-r2')])).toBe('Your GM put 20 herons in the stash');
    expect(read([line('purse.remove', 'user-priya', 'purse-stash', 20, 10, 'req-r3')])).toBe('Your GM took 10 herons from the stash');
  });

  // Purpose (sitting C of loop 4, ⚑ 11): on the GM's own log her take and her move say "You": "You took 10 herons from
  // Wren", "You moved 10 herons from Wren to Moss."; a player reads "Your GM …" for the same events.
  it('the GM reads "You" for her own take and move; a player reads "Your GM"', () => {
    const gmReads = { me: 'user-priya' };
    const take = line('purse.remove', 'user-priya', 'purse-wren', 30, 20, 'req-c11-take');
    expect(read([take], gmReads)).toBe('You took 10 herons from Wren');
    expect(read([take])).toBe('Your GM took 10 herons from Wren');
    const from = line('purse.take', 'user-priya', 'purse-wren', 30, 20, 'req-c11-move', 'with:actor-moss');
    const to = line('purse.take', 'user-priya', 'purse-moss', 0, 10, 'req-c11-move', 'with:actor-wren');
    expect(read([from, to], gmReads)).toBe('You moved 10 herons from Wren to Moss.');
    expect(read([from, to])).toBe('Your GM moved 10 herons from Wren to Moss.');
  });

  // Purpose (#229, sb4-14): on the GM's own log her coin lines that are not finds say "You": "You gave Wren 40 herons",
  // "You put 20 herons in the stash", "You gave Moss 10 herons from the stash."; a player reads "Your GM …" for the
  // same events. Only the subject changes.
  it('the GM reads "You" for her own coin lines; a player reads "Your GM"', () => {
    const gm = { me: 'user-priya' };
    const gave = [line('purse.add', 'user-priya', 'purse-wren', 0, 40, 'req-q1')];
    const put = [line('purse.add', 'user-priya', 'purse-stash', 0, 20, 'req-q2')];
    const fromStash = [
      line('purse.take', 'user-priya', 'purse-stash', 10, 0, 'req-q3', 'with:actor-moss'),
      line('purse.take', 'user-priya', 'purse-moss', 0, 10, 'req-q3', 'with:stash'),
    ];
    expect(read(gave, gm)).toBe('You gave Wren 40 herons');
    expect(read(put, gm)).toBe('You put 20 herons in the stash');
    expect(read(fromStash, gm)).toBe('You gave Moss 10 herons from the stash.');
    expect(read(gave)).toBe('Your GM gave Wren 40 herons');
    expect(read(put)).toBe('Your GM put 20 herons in the stash');
    expect(read(fromStash)).toBe('Your GM gave Moss 10 herons from the stash.');
  });
});
