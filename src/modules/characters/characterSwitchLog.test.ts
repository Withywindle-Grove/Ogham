// The log's words for a request to switch characters (PM4 of the Player tab, #1827; characterSwitch.ts, and core's
// member.setActiveCharacter in events.ts). The GM's words for one of each are in the log's record too
// (src/testing/logRecordTableB.ts). Every name is invented.
import { describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../app/commandRegistry.ts';
import { describeEntry, groupEntries } from '../../core/events.ts';
import { bySam, event, gmReads, playerReads } from '../../testing/logRecordParts.ts';

const registry = createAppRegistry();
const read = (...events: ReturnType<typeof event>[]) => groupEntries(events)[0]!;
const TABLE = 'character_switches';
const gmSays = (...events: ReturnType<typeof event>[]) => describeEntry(read(...events), gmReads, registry);
const answered = (type: string, status: string) => event(type, TABLE, 'switch-1', { status: 'waiting' }, { status });
const plays = (type: string, before: string, after: string) => event(type, 'members', 'member-sam', { active_actor_id: before }, { active_actor_id: after });

describe("the log's words for a request to switch characters", () => {
  // Purpose: the line of a second request is about the new one, though the change of the one it replaced comes first; and its player reads it as their own.
  it('names the character asked for, not the one of the request it replaced', () => {
    const last = event('member.setActiveCharacter', TABLE, 'switch-1', { status: 'waiting' }, { status: 'replaced' }, bySam);
    const asked = event('member.setActiveCharacter', TABLE, 'switch-2', null, { actor_id: 'actor-moss', status: 'waiting' }, bySam);
    expect(gmSays(last, asked)).toBe('Sam asked the GM to switch to playing Moss.');
    expect(describeEntry(read(last, asked), playerReads, registry)).toBe('You asked the GM to switch to playing Moss.');
  });

  // Purpose: the Yes names who is played now, whichever of its two changes is written first; the No names nobody.
  it("says the GM's answers", () => {
    const both = [plays('characterSwitch.approve', 'actor-wren', 'actor-moss'), answered('characterSwitch.approve', 'approved')];
    expect([gmSays(...both), gmSays(...both.reverse())]).toEqual(['You approved a switch to Moss.', 'You approved a switch to Moss.']);
    expect(gmSays(answered('characterSwitch.refuse', 'refused'))).toBe('You refused a request to switch characters.');
  });

  // Purpose: each Undo of a request reads as what it took back, not as a change with no name.
  it('says each Undo', () => {
    const undid = (before: Record<string, unknown>, after: Record<string, unknown>) => gmSays(event('event.undo', TABLE, 'switch-1', before, after, bySam));
    expect(undid({ undone: false }, { undone: true })).toBe('Sam undid a request to switch characters.');
    expect(undid({ status: 'takenBack' }, { status: 'waiting' })).toBe('Sam put back a request to switch characters.');
  });

  // Purpose: an expedition's end that makes the waiting switch, and its Undo, keep their own line: the switch's changes never lead it.
  it("leaves the line of an expedition's end, and of its Undo, to the expedition", () => {
    const trip = (type: string, before: unknown, after: unknown) => event(type, 'expeditions', 'expedition-1', { ended_at: before }, { ended_at: after });
    for (const [type, before, after] of [['expedition.end', null, 600], ['event.undo', 600, null]] as const) {
      const alone = gmSays(trip(type, before, after));
      expect(gmSays(answered(type, 'switched'), plays(type, 'actor-wren', 'actor-moss'), trip(type, before, after))).toBe(alone);
    }
  });
});
