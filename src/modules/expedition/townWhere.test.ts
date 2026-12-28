// The log's words for a move in a town (#2245). What each person reads and who may move: townWhere.scenario.ts.
// Invented names only.
import { describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../app/commandRegistry.ts';
import { describeEntry, groupEntries, type LogEvent } from '../../core/events.ts';
import { bySam, event, gmReads } from '../../testing/logRecordParts.ts';

const registry = createAppRegistry();
const words = (...events: LogEvent[]) => groupEntries(events).map((entry) => describeEntry(entry, gmReads, registry));
const moved = (id: string, actor: string, spot: string | null) => event('town.moveTo', 'character_settlements', id, null, { actor_id: actor, place_id: 'place-not-shown', spot }, bySam);

describe('the line of a move in a town', () => {
  // Purpose: a move to the town's own page has no place to speak of, and one move of two people is one line with both names.
  it('says that two characters went back to the town, in one line', () => {
    expect(words(moved('move-2', 'actor-wren', null), moved('move-3', 'actor-moss', null))).toEqual(['Sam moved Moss and Wren back to the town.']);
  });
});
