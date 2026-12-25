// Votes and secret ballots (M8 of the Scene build, #1660; docs/specs/scene-build.md, SB15). Data and logic only: the
// Vote tile comes with its own ticket. The question is spoken at the table, so the app keeps no words. Charter votes
// (planned) are not these. A ballot is its own player's to read, never the GM's: nothing here asks for another's, no
// answer says who has voted, and `sceneVote.cast` writes no event. The database decides who may, when a vote is over
// (by its own clock) and the one result.
import { defineCommand, fromError, isGm, isMember, ok, type CommandResult } from '../../core/commands.ts';
import type { LogSentence } from '../../core/events.ts';
import type { Db } from '../../core/supabase.ts';
import type { CharacterRef } from '../characters/commands.ts';
import { isPlayerOf } from './playerMarks.ts';

export type SceneVoteChoice = 'yay' | 'nay' | 'abstain';
export type SceneVoteResult = 'yays' | 'nays' | 'tie';

/** One vote, as anyone who may read it has it: never a count, nor who has voted. */
export interface SceneVoteRef {
  id: string;
  campaignId: string;
}

export interface SceneVote extends SceneVoteRef {
  group: number;
  /** Null while it is open. */
  result: SceneVoteResult | null;
  /** When it ends, by the database's clock; null while the GM has it paused, and for one its last ballot ended then. */
  endsAt: string | null;
}

/** The result in words, on the tile and in the log. */
export const SCENE_VOTE_RESULT: Record<SceneVoteResult, string> = {
  yays: 'The Yays have it!',
  nays: 'Proposition fails! Do better.',
  tie: 'Tie. All smoke, no fire.',
};

/** What another player's tap on Vote says. */
export const ONLY_THE_CALLER = 'Only the caller can call a vote.';

interface VoteRow {
  id: string;
  campaign_id: string;
  group_number: number;
  result: string | null;
  ends_at: string | null;
}
const toVote = (row: VoteRow): SceneVote => ({ id: row.id, campaignId: row.campaign_id, group: row.group_number, result: row.result as SceneVoteResult | null, endsAt: row.ends_at });

/** The end's line. It names nobody: the last voter's own tap may have ended it. */
const endedLine: LogSentence = ({ main }) => {
  const words = SCENE_VOTE_RESULT[main.after?.result as SceneVoteResult];
  return words ? `The vote ended. ${words}` : null;
};

/** Call a vote of the caller's group: the caller's player alone, whose own ballot is Yay from the start. */
export const callSceneVote = defineCommand({
  name: 'sceneVote.call',
  describe: (_entry, { by }) => by('called a vote'),
  describeUndo: ({ main }, { by }) => (main.targetTable === 'scene_votes' && main.after?.undone === true ? by('undid calling a vote') : null),
  undo: ['making'],
  target: (input: { campaignId: string; caller: CharacterRef | null }) => input,
  allowed: (user, { campaignId, caller }) =>
    isPlayerOf(user, { campaignId }) && caller !== null && caller.campaignId === campaignId && caller.ownerType === 'user' && caller.ownerUserId === user.id && caller.approval === 'approved' && !caller.archived,
  wrote: (_input, vote: SceneVote) => ({ table: 'scene_votes', id: vote.id }),
  run: async (db, _user, input): Promise<CommandResult<SceneVote>> => {
    const { data, error } = await db.rpc('call_scene_vote', { campaign: input.campaignId });
    return error ? fromError(error) : ok(toVote(data));
  },
});

/**
 * Give or change the signed-in player's own ballot. Not logged, and no other device hears of it. Answers the vote as it
 * now stands: with its result when this was the last ballot.
 */
export const castSceneBallot = defineCommand({
  name: 'sceneVote.cast',
  log: 'none',
  target: (input: { vote: SceneVoteRef; choice: SceneVoteChoice }) => input.vote,
  allowed: isPlayerOf,
  run: async (db, _user, input): Promise<CommandResult<SceneVote>> => {
    const { data, error } = await db.rpc('cast_scene_ballot', { vote: input.vote.id, choice: input.choice });
    return error ? fromError(error) : ok(toVote(data));
  },
});

/** Ask the database to end a vote whose time is over: any device that reads it, however often; one result. */
export const endSceneVote = defineCommand({
  name: 'sceneVote.end',
  describe: endedLine,
  target: (input: { vote: SceneVoteRef }) => input.vote,
  allowed: (user, vote) => isMember(user, vote.campaignId) || isGm(user, vote.campaignId),
  run: async (db, _user, input): Promise<CommandResult<SceneVote>> => {
    const { data, error } = await db.rpc('end_scene_vote', { vote: input.vote.id });
    return error ? fromError(error) : ok(toVote(data));
  },
});

export const SCENE_VOTE_COMMANDS = [callSceneVote, castSceneBallot, endSceneVote] as const;

/** A group's newest vote, as the reader has it. */
export interface SceneVoteNow extends SceneVote {
  calledBy: string | null;
  /** By the database's clock when it was read; it stands still while the vote is paused, and is 0 once it is over. */
  secondsLeft: number;
  /** The whole length it was called with; a pause does not change it. */
  lengthSeconds: number;
  /** The reader's own ballot; null before it is given, and always for the GM. */
  myChoice: SceneVoteChoice | null;
}

/** The newest vote of each group the reader may read. Null if it couldn't be read. */
export async function loadSceneVotes(db: Db, campaignId: string): Promise<SceneVoteNow[] | null> {
  const { data, error } = await db.rpc('scene_votes_now', { campaign: campaignId });
  if (error) return null;
  return data.map((row) => ({
    // `ends_at` is empty while the vote is paused, whatever the generated type says.
    ...toVote({ ...row, id: row.vote_id, campaign_id: campaignId, ends_at: row.ends_at as string | null }),
    calledBy: row.called_by,
    secondsLeft: row.seconds_left,
    lengthSeconds: row.length_seconds,
    myChoice: row.my_choice as SceneVoteChoice | null,
  }));
}
