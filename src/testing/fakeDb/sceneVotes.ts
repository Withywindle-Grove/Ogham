// The stand-in's copy of votes and secret ballots (M8 of the Scene build, #1660; …_m8v_1660_votes.sql). Held to the
// database by src/testing/scenarios/sceneVotes.scenario.ts. The copies, checked by the function-lineage check:
// mirrors: private.scene_voters from 20270102001740_town_2245_who_is_where.sql
// mirrors: private.finish_scene_vote from 20270102002220_scene_2685_watchers.sql
// mirrors: public.call_scene_vote from 20270102001870_town_2254_start_with_who_goes.sql
// mirrors: public.cast_scene_ballot from 20270102002220_scene_2685_watchers.sql
// mirrors: private.all_voted from 20270102002220_scene_2685_watchers.sql
// mirrors: private.log_audience_scene_votes from 20270102002220_scene_2685_watchers.sql
// mirrors: public.end_scene_vote from 20261226021600_m9_1666_timers.sql
// mirrors: public.scene_votes_now from 20261226021600_m9_1666_timers.sql
import { sceneVoteSeconds, secondsLeft, timeOver } from './timers.ts';

import { staysBehind, type WhereTables } from './townWhere.ts';
import { watchersOf, watchesVote, watchOf } from './watchers.ts';

type Row = Record<string, unknown>;

export interface SceneVoteTables extends WhereTables {
  scene_votes: Row[];
  scene_ballots: Row[];
  campaign_timers: Row[];
  actors: Row[];
  members: Row[];
  campaigns: Row[];
  party_group_members: Row[];
}

/** The two tables, which only the database's own functions (and, on a vote, Undo) write. */
export const SCENE_VOTE_TABLES: readonly string[] = ['scene_votes', 'scene_ballots'];

const ballotsOf = (tables: SceneVoteTables, vote: unknown) => tables.scene_ballots.filter((b) => b.vote_id === vote);
const memberOf = (tables: SceneVoteTables, campaign: unknown, person: unknown) => tables.members.find((m) => m.campaign_id === campaign && m.user_id === person);

/** The access rules: a ballot is its own player's alone, never the GM's; a vote, the GM's, those who vote in it and those who watch its group (#2685). */
export const sceneVoteReadable = (tables: SceneVoteTables, table: string, row: Row, me: unknown, gm: boolean): boolean =>
  !!memberOf(tables, row.campaign_id, me) && (table === 'scene_ballots' ? row.player_user_id === me : gm || ballotsOf(tables, row.id).some((b) => b.player_user_id === me) || watchesVote(tables, row, me));

const groupOf = (tables: SceneVoteTables, actor: unknown) => Number(tables.party_group_members.find((m) => m.actor_id === actor)?.group_number ?? 1);
const plays = (a: Row) => (a.kind ?? 'pc') === 'pc' && (a.owner_type ?? 'user') === 'user' && (a.approval ?? 'approved') === 'approved' && (a.status ?? 'active') === 'active';

/** private.scene_voters: each player (never the GM) with an approved, active character of their own in the group. */
const votersOf = (tables: SceneVoteTables, campaign: unknown, group: number): string[] => [
  ...new Set(
    tables.actors
      .filter((a) => a.campaign_id === campaign && plays(a) && groupOf(tables, a.id) === group && !staysBehind(tables, a.id) && memberOf(tables, campaign, a.owner_user_id)?.base_role === 'player')
      .map((a) => String(a.owner_user_id)),
  ),
];

/** private.log_audience_scene_votes: who reads a vote's line beside the GM. */
export const sceneVoteReaders = (tables: SceneVoteTables, vote: Row): string[] => {
  const kept = ballotsOf(tables, vote.id).flatMap((b) => (typeof b.player_user_id === 'string' ? [b.player_user_id] : []));
  const voters = kept.length > 0 ? kept : votersOf(tables, vote.campaign_id, Number(vote.group_number));
  return [...new Set([...voters, ...watchersOf(tables, vote.campaign_id, Number(vote.group_number))])];
};

type Result = { data: unknown; error: { message: string; code?: string } | null };

/** What the stand-in gives the functions below: who asks, a repeat of a request, and how a line is written. */
export interface SceneVoteParts<Tag> {
  me(): string | null;
  newId(): string;
  /** The vote this request made already (private.made_by_request). */
  madeBefore(tag: Tag): unknown;
  /** The call's line (private.log_change). */
  logCall(vote: Row, tag: Tag): void;
  /** The end's line: no author, and the request only of a device that asked for the end, never a ballot's. */
  logEnd(vote: Row, tag?: Tag): void;
}

/** Undo of a call (private.scene_vote_rules): of the one who called alone, while the vote is open. Null when it may go on. */
export function sceneVoteUndoRefusal(vote: Row | undefined, me: unknown): { message: string; code?: string } | null {
  if (!vote || vote.called_by !== me) return { message: "You don't have permission to do that.", code: '42501' };
  if (vote.state === 'ended' || timeOver(vote)) return { message: 'That vote has ended.' };
  return vote.undone === true ? { message: "That can't be changed." } : null;
}

export function sceneVoteRpcs<Tag>(tables: SceneVoteTables, parts: SceneVoteParts<Tag>): Record<string, (args: Row, tag: Tag) => Result> {
  const denied = (message = "You don't have permission to do that."): Result => ({ data: null, error: { message, code: '42501' } });
  const raised = (message: string): Result => ({ data: null, error: { message, code: 'P0001' } });
  const answer = (vote: Row): Result => ({ data: { ...vote }, error: null });
  const allVoted = (vote: Row) => ballotsOf(tables, vote.id).every((b) => b.choice !== null || !memberOf(tables, b.campaign_id, b.player_user_id) || watchOf(tables, b.campaign_id, b.player_user_id) !== null);
  const finish = (vote: Row, tag?: Tag) => {
    const given = (choice: string) => ballotsOf(tables, vote.id).filter((b) => b.choice === choice).length;
    const lead = given('yay') - given('nay');
    Object.assign(vote, { state: 'ended', result: lead > 0 ? 'yays' : lead < 0 ? 'nays' : 'tie', updated_at: new Date().toISOString() });
    parts.logEnd(vote, tag);
  };
  const isGm = (campaign: unknown) => memberOf(tables, campaign, parts.me())?.base_role === 'gm';
  const mayRead = (vote: Row) => sceneVoteReadable(tables, 'scene_votes', vote, parts.me(), isGm(vote.campaign_id));
  const mayEnd = (vote: Row) => !!memberOf(tables, vote.campaign_id, parts.me()) && (isGm(vote.campaign_id) || ballotsOf(tables, vote.id).some((b) => b.player_user_id === parts.me()));
  return {
    call_scene_vote: ({ campaign, actor }, tag) => {
      const settings = tables.campaigns.find((c) => c.id === campaign)?.settings as { caller?: unknown } | undefined;
      const refusal = actor == null ? 'Only the caller can call a vote.' : undefined;
      const caller = tables.actors.find((a) => a.campaign_id === campaign && a.id === (actor ?? settings?.caller) && plays(a) && a.owner_user_id === parts.me() && !staysBehind(tables, a.id));
      if (!caller || memberOf(tables, campaign, parts.me())?.base_role !== 'player') return denied(refusal);
      const made = tables.scene_votes.find((v) => v.id === parts.madeBefore(tag));
      if (made) return made.campaign_id === campaign ? answer(made) : denied(refusal);
      const group = groupOf(tables, caller.id);
      const voters = votersOf(tables, campaign, group);
      const open = tables.scene_votes.filter((v) => v.campaign_id === campaign && v.state === 'open' && !v.undone && (v.group_number === group || ballotsOf(tables, v.id).some((b) => b.player_user_id === parts.me())));
      if (open.some((v) => !timeOver(v))) return raised('A vote is open already.');
      for (const v of open) finish(v);
      const at = new Date().toISOString();
      const seconds = sceneVoteSeconds(tables, campaign);
      const vote: Row = { id: parts.newId(), campaign_id: campaign, group_number: group, called_by: parts.me(), ends_at: new Date(Date.now() + seconds * 1000).toISOString(), length_seconds: seconds, paused_seconds: null, state: 'open', result: null, undone: false, created_at: at, updated_at: at };
      tables.scene_votes.push(vote);
      parts.logCall(vote, tag);
      for (const voter of voters) {
        tables.scene_ballots.push({ id: parts.newId(), vote_id: vote.id, campaign_id: campaign, player_user_id: voter, choice: voter === parts.me() ? 'yay' : null, created_at: at, updated_at: at });
      }
      if (allVoted(vote)) finish(vote);
      return answer(vote);
    },
    cast_scene_ballot: ({ vote: id, choice }) => {
      const mine = ballotsOf(tables, id).find((b) => b.player_user_id === parts.me());
      const vote = tables.scene_votes.find((v) => v.id === id);
      if (!mine || !vote || !memberOf(tables, mine.campaign_id, parts.me()) || watchOf(tables, mine.campaign_id, parts.me())) return denied();
      if (!['yay', 'nay', 'abstain'].includes(String(choice))) return raised('A vote is Yay, Nay or Abstain.');
      if (vote.undone || vote.state === 'ended' || timeOver(vote)) return raised('That vote has ended.');
      Object.assign(mine, { choice, updated_at: new Date().toISOString() });
      if (allVoted(vote)) finish(vote);
      return answer(vote);
    },
    end_scene_vote: ({ vote: id }, tag) => {
      const vote = tables.scene_votes.find((v) => v.id === id);
      if (!vote || !mayEnd(vote)) return denied();
      if (vote.undone || vote.state === 'ended') return answer(vote);
      if (!timeOver(vote)) return raised("The vote isn't over yet.");
      if (watchOf(tables, vote.campaign_id, parts.me())) return denied();
      finish(vote, tag);
      return answer(vote);
    },
    scene_votes_now: ({ campaign }) => {
      // The newest of each group: the last made in it, in the order the rows were made.
      const newest = new Map(tables.scene_votes.filter((v) => v.campaign_id === campaign && !v.undone && mayRead(v)).map((v) => [Number(v.group_number), v]));
      const data = [...newest].sort(([a], [b]) => a - b).map(([group, v]) => ({
        vote_id: v.id,
        group_number: group,
        called_by: v.called_by,
        state: v.state,
        result: v.result,
        ends_at: v.ends_at,
        seconds_left: v.state === 'open' ? secondsLeft(v) : 0,
        my_choice: ballotsOf(tables, v.id).find((b) => b.player_user_id === parts.me())?.choice ?? null,
        length_seconds: v.length_seconds,
      }));
      return { data, error: null };
    },
  };
}
