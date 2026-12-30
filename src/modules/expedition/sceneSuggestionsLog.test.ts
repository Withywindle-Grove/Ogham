// The log's words for a suggestion (M8 part 2 of the Scene build, #1661; sceneSuggestions.ts). The GM's words for one of
// each are in the log's record too (src/testing/logRecordTableB.ts). Every name is invented.
import { describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../app/commandRegistry.ts';
import { describeEntry, groupEntries } from '../../core/events.ts';
import { bySam, event, gmReads, playerReads } from '../../testing/logRecordParts.ts';

const registry = createAppRegistry();
const read = (...events: ReturnType<typeof event>[]) => groupEntries(events)[0]!;
const TABLE = 'scene_suggestions';
const sent = (what: object) => event('sceneSuggestion.send', TABLE, 'suggestion-2', null, { rest_length: null, wait_for: null, undone: false, ...what }, bySam);
const says = (entry: ReturnType<typeof read>) => [describeEntry(entry, gmReads, registry), describeEntry(entry, playerReads, registry)];

describe("the log's words for a suggestion", () => {
  // Purpose: the line says what was suggested, and for a way on no more than that: no place, no way and no square.
  it('says each thing that can be suggested', () => {
    const cases: [object, string][] = [
      [{ kind: 'rest', rest_length: 'due' }, 'a rest'],
      [{ kind: 'rest', rest_length: 'morning' }, 'resting until morning'],
      [{ kind: 'wait', wait_for: 'turn' }, 'waiting a turn'],
      [{ kind: 'wait', wait_for: 'hour' }, 'waiting an hour'],
      [{ kind: 'wait', wait_for: 'dusk' }, 'waiting until dusk'],
      [{ kind: 'wait', wait_for: 'dawn' }, 'waiting until dawn'],
      [{ kind: 'travel', route_id: 'route-mill', way_by: 'foot', path: [[1, 1]], feet: 5 }, 'a way on'],
      [{ kind: 'travel', place_id: 'place-mill' }, 'where to go next'],
    ];
    for (const [what, words] of cases) expect(says(read(sent(what)))).toEqual([`Sam suggested ${words}.`, `You suggested ${words}.`]);
  });

  // Purpose: a new suggestion ends the player's last in the same request, whose line comes first: the words are the new one's.
  it('says the new suggestion, not the last one it took the place of', () => {
    const last = event('sceneSuggestion.send', TABLE, 'suggestion-1', { kind: 'rest', rest_length: 'due', ended_by: null }, { kind: 'rest', rest_length: 'due', ended_by: 'replaced' }, bySam);
    expect(says(read(last, sent({ kind: 'wait', wait_for: 'dusk' })))).toEqual(['Sam suggested waiting until dusk.', 'You suggested waiting until dusk.']);
  });

  // Purpose: a player's taking back is told from a putting away, which is somebody else's of their own view.
  it('tells taking back from putting away', () => {
    const back = event('sceneSuggestion.putAway', TABLE, 'suggestion-1', { ended_by: null }, { ended_by: 'takenBack' }, bySam);
    expect(says(read(back))).toEqual(['Sam took back their suggestion.', 'You took back your suggestion.']);
    const away = event('sceneSuggestion.putAway', 'scene_suggestions_put_away', 'mark-1', null, { by_gm: false, undone: false }, bySam);
    expect(says(read(away))).toEqual(['Sam put away a suggestion.', 'You put away a suggestion.']);
  });

  // Purpose: each Undo reads as what it took back, not as a change with no name.
  it('says each Undo', () => {
    const undid = (table: string, before: Record<string, unknown>, after: Record<string, unknown>) => describeEntry(read(event('event.undo', table, 'row-1', before, after, bySam)), gmReads, registry);
    expect(undid(TABLE, { undone: false }, { undone: true })).toBe('Sam undid a suggestion.');
    expect(undid(TABLE, { to_gm: true }, { to_gm: false })).toBe('Sam undid passing a suggestion on to the GM.');
    expect(undid(TABLE, { ended_by: 'takenBack' }, { ended_by: null })).toBe('Sam undid taking back a suggestion.');
    expect(undid('scene_suggestions_put_away', { undone: false }, { undone: true })).toBe('Sam undid putting away a suggestion.');
  });

  // Purpose: the registry asks every command's Undo words about every Undo, so these keep silent about any other; and an
  // Undo that gives a suggestion back with a move is the move's line, whichever of its changes was put back first.
  it("leaves every other Undo's line alone, a move's that gives a suggestion back among them", () => {
    const vote = event('event.undo', 'scene_votes', 'vote-1', { undone: false }, { undone: true }, bySam);
    expect(describeEntry(read(vote), gmReads, registry)).toBe('Sam undid calling a vote.');
    const given = event('event.undo', TABLE, 'suggestion-1', { ended_by: 'moved' }, { ended_by: null });
    const moved = event('event.undo', 'travel_groups', 'travel-1', { spent: 3 }, { spent: 0 });
    expect(read(given, moved).main.targetTable).toBe('travel_groups');
    expect(describeEntry(read(given, moved), gmReads, registry)).toBe(describeEntry(read(moved), gmReads, registry));
  });
});
