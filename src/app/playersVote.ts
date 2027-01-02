// The vote on the players' Scene (scene-build SB15; #1686; page 97, 97-P5, 97-P8, 97-P24, 97-P28, 97-P29, 97-Q6,
// 97-Q11, approved 2026-12-21): which vote a player sees, and its words. usePlayersVote.tsx reads it, sends the taps and
// asks for its end; PlayersVoteTile.tsx draws it. Secret (hard rule 5): nothing here holds a count or another player's
// ballot, and the database sends neither.
import { createContext } from 'react';
import type { SceneVoteChoice, SceneVoteNow } from '../modules/expedition/sceneVotes.ts';
import type { Marcher } from '../modules/expedition/marchingPlay.ts';
import { heldClock, type TimerClock } from '../ui/timerClock.ts';
import { groupOf, type GroupOf } from '../core/partyGroups.ts';

/** A vote as read, with its end by this device's clock. */
export type HeldVote = SceneVoteNow & { clock: TimerClock };

export const PLAYERS_VOTE_WORDS = {
  /** The tile of the one who called it, the party's caller or not (97-P28; #2495). */
  explain: 'Explain your proposition to the party',
  /** Every other player's (97-P24); the name is the character's of the one who called. */
  calls: (name: string | null) => `${name ?? 'A player'} calls for a decision!`,
  /** A tap on Nay or Abstain by the one who called: no frame draws the words. */
  callerSaidYay: 'Your vote is Yay',
  callerSaidYayWhy: 'You called this vote, so you vote for it.',
  /** A tap at 0:00, before the result is in: the database's own words. */
  ended: 'That vote has ended.',
  openAlready: 'A vote is open already.',
  /** A tap on Vote by a player with no character of their own in the group, one that waits for approval for example. */
  noCharacter: 'You can call a vote once you have a character in play.',
  called: 'You called a vote',
  source: 'Vote',
  answer: 'Vote',
} as const;

/** The vote on this player's Scene. */
export interface PlayersVote {
  held: HeldVote;
  /** The name of the character whose player called; null where it can't be told. */
  caller: string | null;
  /** Whether this Scene's player called it. */
  mine: boolean;
  /** Their own ballot as this device shows it; null before it is given, and in the GM's view, who may not know it. */
  choice: SceneVoteChoice | null;
  /** This Scene's player only watches (ssc-2; #2685): they have no ballot, so nothing of it waits for them. */
  watching: boolean;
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

/** A vote read at `at`, with its end by this device's clock. One that has ended stands still. */
export function heldVote(vote: SceneVoteNow, at: number, last: HeldVote | undefined): HeldVote {
  // A result never goes back: a read that began before it came is late.
  if (last && last.result !== null && vote.result === null) return last;
  return { ...vote, clock: heldClock(vote.result === null ? vote : { ...vote, endsAt: null }, at, last) };
}

/**
 * The vote this player sees, open or ended. They read only the votes they have a ballot in, so an open one is theirs
 * wherever their group is now, and so is its result: `followed` is the open one this device last had. With two open (a
 * player with characters in two groups), the one of the group of the character they play. A Scene opened
 * after the end shows their group's newest. One with no character in play reads the votes of the group they watch
 * (`watches`; #2685). The GM reads every group's (`all`), so in the GM's view it is the player's
 * group's.
 */
export function voteFor(votes: readonly HeldVote[], members: GroupOf | null, characterId: string, all: boolean, followed: string | null = null, watches: number | null = null): HeldVote | null {
  const here = (v: HeldVote) => (watches !== null ? v.group === watches : members !== null && v.group === groupOf(members, characterId));
  const open = votes.filter((v) => v.result === null);
  const theirs = all ? undefined : (open.find(here) ?? open[0] ?? votes.find((v) => v.id === followed));
  if (theirs) return theirs;
  return votes.find(here) ?? null;
}

/** The name of the character who called: that player's own, in the vote's group; null where two would fit. */
export function callerName(vote: SceneVoteNow, marchers: readonly Marcher[], members: GroupOf | null): string | null {
  const theirs = marchers.filter((m) => m.kind === 'pc' && !m.archived && vote.calledBy !== null && m.ownerUserId === vote.calledBy);
  const here = members ? theirs.filter((m) => groupOf(members, m.id) === vote.group) : theirs;
  const fits = here.length > 0 ? here : theirs;
  return fits.length === 1 ? fits[0]!.name : null;
}
