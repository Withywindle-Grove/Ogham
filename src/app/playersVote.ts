// The vote on the players' Scene (scene-build SB15; #1686; page 97, 97-P5, 97-P8, 97-P24, 97-P28, 97-P29, 97-Q6,
// 97-Q11, approved 2026-12-21): which vote a player sees, and its words. usePlayersVote.tsx reads it, sends the taps and
// asks for its end; PlayersVoteTile.tsx draws it. Secret (hard rule 5): nothing here holds a count or another player's
// ballot, and the database sends neither.
import { createContext } from 'react';
import type { SceneVoteChoice, SceneVoteNow } from '../modules/expedition/sceneVotes.ts';
import type { Marcher } from '../modules/expedition/marchingPlay.ts';
import type { TimerClock } from '../ui/timerClock.ts';
import { groupOf, type GroupOf } from '../core/partyGroups.ts';

/** How long a vote runs (scn-6): 3 minutes, until the GM's own length comes with the read (#1666). */
export const VOTE_SECONDS = 180;

/** A vote as read, with its end by this device's clock. */
export type HeldVote = SceneVoteNow & { clock: TimerClock };

export const PLAYERS_VOTE_WORDS = {
  /** The caller's own tile (97-P28). */
  explain: 'Explain your proposition to the party',
  /** Every other player's (97-P24); the name is the caller's character's. */
  calls: (name: string | null) => `${name ?? 'The caller'} calls for a decision!`,
  /** The caller's tap on Nay or Abstain: no frame draws the words. */
  callerSaidYay: 'Your vote is Yay',
  callerSaidYayWhy: 'You called this vote, so you vote for it.',
  /** A tap at 0:00, before the result is in: the database's own words. */
  ended: 'That vote has ended.',
  openAlready: 'A vote is open already.',
  called: 'You called a vote',
  source: 'Vote',
  answer: 'Vote',
} as const;

/** The vote on this player's Scene. */
export interface PlayersVote {
  held: HeldVote;
  /** The caller's character's name; null where it can't be told. */
  caller: string | null;
  /** Whether this Scene's player called it. */
  mine: boolean;
  /** Their own ballot as this device shows it; null before it is given, and in the GM's view, who may not know it. */
  choice: SceneVoteChoice | null;
}

export interface PlayersVoteView {
  /** The open vote; null while none is. */
  vote: PlayersVote | null;
  /** Gives or changes the ballot. Answers why it was refused, or null. */
  cast: (choice: SceneVoteChoice) => Promise<string | null>;
  /** After a call: reads the vote at once, without the wait for its log line. */
  refresh: () => void;
}

/** The player's vote round the Scene; null where the Scene has none (the GM's own, the GM's own character's). */
export const PlayersVoteContext = createContext<PlayersVoteView | null>(null);

/** A vote that stands while the GM holds its clock (#1666): open, with no end time. */
const isPaused = (vote: { result: string | null; endsAt: string | null }): boolean => vote.result === null && vote.endsAt === null;

// Two reads of one end differ by the network's time and the rounding to whole seconds. More than this and the device's
// own clock was changed between them.
const CLOCK_MOVED_MS = 5000;

/**
 * A vote read at `at`, with its end by this device's clock. The database rounds up and the answer takes time, so each
 * read gives an end a little late: of two reads of the same end the earlier is the truer, and the clock never jumps back.
 */
export function heldVote(vote: SceneVoteNow, at: number, last: HeldVote | undefined): HeldVote {
  // A result never goes back: a read that began before it came is late.
  if (last && last.result !== null && vote.result === null) return last;
  const { secondsLeft } = vote;
  if (vote.result !== null || isPaused(vote)) return { ...vote, clock: { overAt: null, secondsLeft, readAt: at } };
  const read = at + secondsLeft * 1000;
  // An end that this device has passed while the database has not is wrong, however near: its clock ran ahead.
  const before = last?.endsAt === vote.endsAt && last.clock.overAt !== null && last.clock.overAt > at ? last.clock.overAt : null;
  const overAt = before !== null && Math.abs(read - before) < CLOCK_MOVED_MS ? Math.min(read, before) : read;
  return { ...vote, clock: { overAt, secondsLeft, readAt: at } };
}

/**
 * The vote this player sees, open or ended. They read only the votes they have a ballot in, so an open one is theirs
 * wherever their group is now, and so is its result: `followed` is the open one this device last had. A Scene opened
 * after the end shows their group's newest. The GM reads every group's (`all`), so in the GM's view it is the player's
 * group's.
 */
export function voteFor(votes: readonly HeldVote[], members: GroupOf | null, characterId: string, all: boolean, followed: string | null = null): HeldVote | null {
  const theirs = all ? undefined : (votes.find((v) => v.result === null) ?? votes.find((v) => v.id === followed));
  if (theirs) return theirs;
  return (members && votes.find((v) => v.group === groupOf(members, characterId))) ?? null;
}

/** The name of the character who called: the caller's player's own, in the vote's group; null where two would fit. */
export function callerName(vote: SceneVoteNow, marchers: readonly Marcher[], members: GroupOf | null): string | null {
  const theirs = marchers.filter((m) => m.kind === 'pc' && !m.archived && vote.calledBy !== null && m.ownerUserId === vote.calledBy);
  const here = members ? theirs.filter((m) => groupOf(members, m.id) === vote.group) : theirs;
  const fits = here.length > 0 ? here : theirs;
  return fits.length === 1 ? fits[0]!.name : null;
}
