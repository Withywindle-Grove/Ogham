// Which vote a player sees, and its clock on this device (scene-build SB15; #1686). What it checks, in plain words:
//   1. the end by this device's clock never jumps back and forth between two reads of the same end, follows a new end,
//      and stands while the GM holds the vote;
//   2. a player sees the open vote they have a ballot in, else their own group's last one; the GM's view, that group's;
//   3. the caller's name is told only where it is certain.
import { describe, expect, it } from 'vitest';
import type { Marcher } from '../modules/expedition/marchingPlay.ts';
import type { SceneVoteNow } from '../modules/expedition/sceneVotes.ts';
import { callerName, heldVote, voteFor } from './playersVote.ts';

const vote = (over: Partial<SceneVoteNow> = {}): SceneVoteNow => ({ id: 'vote-1', campaignId: 'fen', group: 1, result: null, endsAt: '2026-12-23T18:03:00Z', calledBy: 'tess', secondsLeft: 180, lengthSeconds: 180, myChoice: null, ...over });
const held = (over: Partial<SceneVoteNow> = {}) => heldVote(vote(over), 0, undefined);
const marcher = (id: string, ownerUserId: string, over: Partial<Marcher> = {}) => ({ id, name: id, ownerUserId, kind: 'pc', archived: false, ...over }) as Marcher;

describe('the end by this device’s clock (1)', () => {
  // Purpose: a read 10 seconds on, late by the network's half second and rounded up, says 171: the first end stands.
  it('keeps the truer end of two reads', () => {
    const first = heldVote(vote(), 1_000, undefined);
    expect(first.clock.overAt).toBe(181_000);
    const later = heldVote(vote({ secondsLeft: 171 }), 11_500, first);
    expect(later.clock).toEqual({ overAt: 181_000, secondsLeft: 171, readAt: 11_500 });
    // An earlier one is truer still.
    expect(heldVote(vote({ secondsLeft: 169 }), 11_500, first).clock.overAt).toBe(180_500);
  });

  // Purpose (#1666): held by the GM, there is no end; let go on, the end is a new one, however near the old.
  it('has no end while it is held, and takes the new one', () => {
    const first = heldVote(vote(), 0, undefined);
    const paused = heldVote({ ...vote({ secondsLeft: 100 }), endsAt: null as unknown as string }, 80_000, first);
    expect(paused.clock).toEqual({ overAt: null, secondsLeft: 100, readAt: 80_000 });
    expect(heldVote(vote({ secondsLeft: 100, endsAt: '2026-12-23T18:03:02Z' }), 82_000, paused).clock.overAt).toBe(182_000);
  });

  // Purpose: a device whose own clock was set an hour on would hold the vote for over; the new read puts it right.
  it('takes a read far from the last: this device’s clock was changed', () => {
    const first = heldVote(vote(), 0, undefined);
    expect(heldVote(vote({ secondsLeft: 120 }), 3_660_000, first).clock.overAt).toBe(3_780_000);
  });

  // Purpose: a clock set 4 seconds on passes the end early, and the database says that 3 seconds are left: the tile must
  // not stand at 0:00 and refuse ballots until they are over.
  it('takes the read when this device passed an end that the database has not', () => {
    const first = heldVote(vote(), 0, undefined);
    expect(heldVote(vote({ secondsLeft: 3 }), 181_000, first).clock.overAt).toBe(184_000);
  });

  // Purpose: in the last second a read is only the rounding late: a vote over on this screen stays over, and the tile does
  // not burn its last rune twice. One second more is a clock that ran ahead (above), and the read counts.
  it('keeps an end just passed when the read says that its last second runs', () => {
    const first = heldVote(vote(), 0, undefined);
    expect(heldVote(vote({ secondsLeft: 1 }), 180_300, first).clock.overAt).toBe(180_000);
    expect(heldVote(vote({ secondsLeft: 2 }), 180_300, first).clock.overAt).toBe(182_300);
  });

  // Purpose: the result came with this device's own ballot; a read that began before it must not open the vote again.
  it('never takes a result back', () => {
    const ended = held({ result: 'yays' });
    expect(heldVote(vote(), 5_000, ended)).toBe(ended);
  });
});

describe('the vote a player sees (2)', () => {
  const members = new Map([['brannoch', 2]]);
  it('is the open one, wherever their group is now', () => {
    const [ended, open] = [held({ id: 'a', group: 2, result: 'nays' }), held({ id: 'b', group: 1 })];
    expect(voteFor([ended, open], members, 'brannoch', false)).toBe(open);
  });
  it('else their own group’s last, never another group’s', () => {
    const [other, own] = [held({ id: 'a', group: 1, result: 'yays' }), held({ id: 'b', group: 2, result: 'nays' })];
    expect(voteFor([other, own], members, 'brannoch', false)).toBe(own);
    expect(voteFor([other], members, 'brannoch', false)).toBeNull();
    // Nobody split: a character with no row is with the party.
    expect(voteFor([other], new Map(), 'brannoch', false)).toBe(other);
    // The groups are not read yet: an ended vote waits.
    expect(voteFor([own], null, 'brannoch', false)).toBeNull();
  });
  // Purpose ("everyone reads the result"): moved to group 2 while group 1's vote ran, the voter still has its result, not
  // an older one of group 2; a new vote takes its place, and one that was undone is no longer followed.
  it('keeps the vote this device had open once it has a result, wherever their group went', () => {
    const [voted, older] = [held({ id: 'a', group: 1, result: 'yays' }), held({ id: 'b', group: 2, result: 'nays' })];
    expect(voteFor([older, voted], members, 'brannoch', false, 'a')).toBe(voted);
    expect(voteFor([older], members, 'brannoch', false, 'a')).toBe(older);
    const next = held({ id: 'c', group: 2 });
    expect(voteFor([voted, next], members, 'brannoch', false, 'a')).toBe(next);
  });
  // Purpose (#2495): a player with characters in two groups can have a ballot in two open votes: the tile is the vote of the
  // group of the character they play, whichever comes first in the read.
  it('with two open, the one of the group of the character they play', () => {
    const [other, own] = [held({ id: 'a', group: 1 }), held({ id: 'b', group: 2 })];
    expect(voteFor([other, own], members, 'brannoch', false, 'a')).toBe(own);
    expect(voteFor([other, own], new Map([['brannoch', 1]]), 'brannoch', false, 'b')).toBe(other);
  });
  it('in the GM’s view, that player’s group’s, though the GM reads every group’s', () => {
    const [other, own] = [held({ id: 'a', group: 1 }), held({ id: 'b', group: 2, result: 'nays' })];
    expect(voteFor([other, own], members, 'brannoch', true, 'a')).toBe(own);
    expect(voteFor([other], members, 'brannoch', true)).toBeNull();
  });
});

describe('the caller’s name (3)', () => {
  it('is their character’s in the group, and none where two would fit or the player has left', () => {
    const party = [marcher('Moss', 'tess'), marcher('Fenna', 'tess'), marcher('Old Moss', 'tess', { archived: true }), marcher('Rook', 'tess', { kind: 'hireling' }), marcher('Ash', 'sam')];
    expect(callerName(vote(), party, new Map([['Fenna', 2]]))).toBe('Moss');
    expect(callerName(vote(), party, new Map())).toBeNull();
    expect(callerName(vote({ calledBy: null }), party, new Map())).toBeNull();
    expect(callerName(vote({ calledBy: 'sam', group: 3 }), party, new Map())).toBe('Ash');
  });
});
