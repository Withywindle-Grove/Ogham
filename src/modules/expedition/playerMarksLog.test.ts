// The log's words for a player's own marks and Notes (M7 of the Scene build, #1658; playerMarks.ts, playerNotes.ts).
// The GM's words for each are in the log's record (src/testing/logRecordTableB.ts). Every name is invented.
import { describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../app/commandRegistry.ts';
import { describeEntry, groupEntries } from '../../core/events.ts';
import { bySam, event, gmReads, playerReads } from '../../testing/logRecordParts.ts';

const registry = createAppRegistry();
const said = (names: typeof gmReads, actor: Partial<typeof bySam> & { actorUserId?: string | null }) =>
  describeEntry(groupEntries([event('playerNotes.write', 'player_notes', 'page-1', null, { body: 'The bell.' }, { ...bySam, ...actor } as typeof bySam)])[0]!, names, registry);

describe("the log's words for a player's Notes", () => {
  // Purpose: the line says whose Notes they are to the one reading it, and still reads once the player's account is gone.
  it("says your Notes to their writer, their Notes to the GM, and a former player's once the account is deleted", () => {
    expect(said(playerReads, {})).toBe('You wrote in your Notes.');
    expect(said(gmReads, {})).toBe('Sam wrote in their Notes.');
    expect(said(gmReads, { actorUserId: null })).toBe('A former player wrote in their Notes.');
  });
});
