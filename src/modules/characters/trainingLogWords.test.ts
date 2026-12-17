// The log's words for training and mentor lines (the level-up loop, #1353, from #834), and for a level's Undo (review
// of #1049, nit 7). A database line of a change keeps only the values that changed, so each case below is built that
// way: an insert holds the whole row, an update only what moved. Invented names only (hard rule 2).
import { describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../app/commandRegistry.ts';
import { describeEntry, type LogEntry, type LogEvent, type LogNames } from '../../core/events.ts';

const registry = createAppRegistry();
const none = new Map<string, string>();
const names: LogNames = { me: 'gm-1', people: new Map([['player-1', 'Priya']]), characters: new Map([['wren', 'Wren']]), companies: none, fields: none, packs: none, items: none, places: none };

let seq = 0;
function line(type: string, by: string, events: { table: string; before?: Record<string, unknown> | null; after?: Record<string, unknown> | null }[]): LogEntry {
  const made = events.map(
    (e): LogEvent => ({
      id: `e-${++seq}`, seq, type, level: 'simple', actorUserId: by, targetTable: e.table, targetId: 'row-1', before: e.before ?? null, after: e.after ?? null,
      fiat: false, reason: null, revertsEventId: null, requestId: 'r-1', createdAt: '2026-12-17T10:00:00Z',
    }),
  );
  return { main: made[0]!, events: made };
}
const words = (entry: LogEntry) => describeEntry(entry, names, registry);

describe('training and mentor lines (#1353)', () => {
  // Purpose: the player's ask names the character, the level and the mentor (an insert holds the whole row).
  it('says who asked to train whom, for which level, with whom', () => {
    const ask = line('training.ask', 'player-1', [{ table: 'trainings', after: { actor_id: 'wren', level: 4, mentor_name: 'Dame Orrin', state: 'asked' } }]);
    expect(words(ask)).toBe('Priya asked for Wren’s training for level 4, with Dame Orrin.');
    const alone = line('training.ask', 'player-1', [{ table: 'trainings', after: { actor_id: 'wren', level: 4, mentor_name: null } }]);
    expect(words(alone)).toBe('Priya asked for Wren’s training for level 4, alone.');
  });

  // Purpose: Allow and Not yet read as plain sentences, also when the line holds only the values that changed.
  it('says the GM allowed it, or said Not yet, from a change’s values alone', () => {
    expect(words(line('training.allow', 'gm-1', [{ table: 'trainings', before: { state: 'asked' }, after: { state: 'allowed' } }]))).toBe('You allowed a training.');
    expect(words(line('training.allow', 'gm-1', [{ table: 'trainings', before: { state: 'asked', actor_id: 'wren', level: 4 }, after: { state: 'allowed', actor_id: 'wren', level: 4 } }]))).toBe('You allowed Wren’s training for level 4.');
    expect(words(line('training.notYet', 'gm-1', [{ table: 'requests', before: { status: 'waiting' }, after: { status: 'answered' } }]))).toBe('You said Not yet to a training.');
  });

  // Purpose: each mentor command says what the GM did, naming the mentor where the line holds the name.
  it('says what the GM did to a mentor', () => {
    expect(words(line('mentor.mark', 'gm-1', [{ table: 'mentors', after: { name: 'Dame Orrin', marked: true } }]))).toBe('You marked Dame Orrin as a mentor.');
    expect(words(line('mentor.unmark', 'gm-1', [{ table: 'mentors', before: { marked: true }, after: { marked: false } }]))).toBe('You took the mentor mark off someone.');
    expect(words(line('mentor.show', 'gm-1', [{ table: 'mentors', after: { name: 'Dame Orrin', shown: true } }]))).toBe('You showed Dame Orrin to players.');
    expect(words(line('mentor.hide', 'gm-1', [{ table: 'mentors', before: { shown: true, name: 'Dame Orrin' }, after: { shown: false, name: 'Dame Orrin' } }]))).toBe('You hid Dame Orrin from players.');
  });
});

describe('a level’s Undo line (review of #1049, nit 7)', () => {
  // Purpose: the level's own module words its Undo line, saying where the character is back.
  it('says the character is back at the level before', () => {
    const undo = line('event.undo', 'player-1', [
      { table: 'actors', before: { level: 4 }, after: { level: 3 } },
      { table: 'level_ups', before: { undone: false }, after: { undone: true, actor_id: 'wren', level: 4 } },
    ]);
    expect(words(undo)).toBe('Priya undid a level: Wren is back at level 3.');
  });
});
