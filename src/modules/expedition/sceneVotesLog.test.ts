// The log's words for a vote (M8 of the Scene build, #1660; sceneVotes.ts). The GM's words for a call and a pass are in
// the log's record too (src/testing/logRecordTableB.ts). Every name is invented.
import { describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../app/commandRegistry.ts';
import { describeEntry, groupEntries } from '../../core/events.ts';
import { undoOffered } from '../../core/undo.ts';
import { bySam, event, gmReads, playerReads } from '../../testing/logRecordParts.ts';

const registry = createAppRegistry();
const read = (...events: ReturnType<typeof event>[]) => groupEntries(events)[0]!;
const ended = (result: string) => read(event('sceneVote.end', 'scene_votes', 'vote-1', null, { state: 'ended', result }, { actorUserId: null }));
const called = event('sceneVote.call', 'scene_votes', 'vote-1', null, { state: 'open', result: null, undone: false }, bySam);

describe("the log's words for a vote", () => {
  // Purpose: the log says the result in the tile's own words, and never who ended the vote: the last voter's tap may have.
  it('says each result and names nobody, to the GM and to a player', () => {
    for (const names of [gmReads, playerReads]) {
      expect(describeEntry(ended('yays'), names, registry)).toBe('The vote ended. The Yays have it!');
      expect(describeEntry(ended('nays'), names, registry)).toBe('The vote ended. Proposition fails! Do better.');
      expect(describeEntry(ended('tie'), names, registry)).toBe('The vote ended. Tie. All smoke, no fire.');
    }
  });

  // Purpose: who called the vote reads right to the caller, and after their account is gone.
  it('says who called it: you to the caller, someone once their account is deleted', () => {
    expect(describeEntry(read(called), playerReads, registry)).toBe('You called a vote.');
    expect(describeEntry(read({ ...called, actorUserId: null }), gmReads, registry)).toBe('Someone called a vote.');
  });

  // Purpose: the log offers no Undo on a result: nobody may take one back.
  it('offers no Undo on a result', () => {
    const main = ended('tie').main;
    for (const viewer of [{ gm: true, userId: 'user-priya' }, { gm: false, userId: 'user-sam' }]) expect(undoOffered(main.actorUserId, viewer)).toBe(false);
  });

  // Purpose: a call taken back reads as that, not as a change with no name.
  it('says a call taken back', () => {
    const back = event('event.undo', 'scene_votes', 'vote-1', { undone: false }, { state: 'open', result: null, undone: true }, bySam);
    expect(describeEntry(read(back), gmReads, registry)).toBe('Sam undid calling a vote.');
    expect(describeEntry(read(back), playerReads, registry)).toBe('You undid calling a vote.');
  });
});
