// The GM's timer for the table, the pause of a vote and how long a vote lasts (M9 of the Scene build, #1666;
// docs/specs/scene-build.md, SB19). Data and logic only: the Timers sheet and the tiles come with their own ticket. Each
// command writes an event the GM alone reads; the log shows no line of it (`shownInLog`, src/core/events.ts) and there is
// no Undo, for the opposite button is on the tile. They answer nothing: what a screen counts down from is the database's
// own clock, read by `loadCampaignTimer` and `loadSceneVotes`.
import { defineCommand, fromError, isGm, ok, type CommandResult, type CurrentUser } from '../../core/commands.ts';
import type { Db } from '../../core/supabase.ts';
import type { SceneVoteRef } from './sceneVotes.ts';

/** The shortest and the longest a timer or a vote lasts, in whole minutes. */
export const TIMER_MINUTES = { min: 1, max: 60 } as const;

/** What a pause is of: the campaign's timer, or a vote. */
export interface Pausable {
  campaignId: string;
  vote: SceneVoteRef | null;
}

type Answer = PromiseLike<{ error: Parameters<typeof fromError>[0] | null }>;
const done = async (asked: Answer): Promise<CommandResult<undefined>> => {
  const { error } = await asked;
  return error ? fromError(error) : ok(undefined);
};
const byTheGm = (user: CurrentUser, { campaignId }: { campaignId: string }) => isGm(user, campaignId);

/** Start the table's timer. Refused while one is running or paused; one whose time is up gives way. */
export const startTimer = defineCommand({
  name: 'timer.start',
  log: 'verbose',
  target: (input: { campaignId: string; minutes: number }) => input,
  allowed: byTheGm,
  run: (db, _user, input) => done(db.rpc('start_timer', { campaign: input.campaignId, minutes: input.minutes })),
});

/** Pause the timer or a vote: it keeps the seconds left. Players can still vote. */
export const pauseTimer = defineCommand({
  name: 'timer.pause',
  log: 'verbose',
  target: (input: Pausable) => input,
  allowed: byTheGm,
  run: (db, _user, { campaignId, vote }) => done(vote ? db.rpc('pause_scene_vote', { vote: vote.id }) : db.rpc('pause_timer', { campaign: campaignId })),
});

/** Go on with the paused timer or vote, from the seconds left. */
export const goOnTimer = defineCommand({
  name: 'timer.goOn',
  log: 'verbose',
  target: (input: Pausable) => input,
  allowed: byTheGm,
  run: (db, _user, { campaignId, vote }) => done(vote ? db.rpc('go_on_scene_vote', { vote: vote.id }) : db.rpc('go_on_timer', { campaign: campaignId })),
});

/** Stop the timer: it leaves every screen. One whose time is up stays, for each person to close. A vote can't be stopped. */
export const stopTimer = defineCommand({
  name: 'timer.stop',
  log: 'verbose',
  target: (input: { campaignId: string }) => input,
  allowed: byTheGm,
  run: (db, _user, input) => done(db.rpc('stop_timer', { campaign: input.campaignId })),
});

/** How long a vote lasts, from the next one on. */
export const setVoteLength = defineCommand({
  name: 'timer.setVoteLength',
  log: 'verbose',
  target: (input: { campaignId: string; minutes: number }) => input,
  allowed: byTheGm,
  run: (db, _user, input) => done(db.rpc('set_vote_minutes', { campaign: input.campaignId, minutes: input.minutes })),
});

export const TIMER_COMMANDS = [startTimer, pauseTimer, goOnTimer, stopTimer, setVoteLength] as const;

/** The table's timer, by the database's clock when it was read. */
export interface RunningTimer {
  /** When it ends; null while it is paused. Once its time is up it stays the same, so it names that timer. */
  endsAt: string | null;
  /** 0: its time is up. */
  secondsLeft: number;
}

export interface CampaignTimer {
  /** The length it was last started with. */
  minutes: number;
  /** How long the next vote lasts. */
  voteMinutes: number;
  /** Null: there is none. */
  timer: RunningTimer | null;
}

/** The campaign's timer, as each member reads it. Null if it couldn't be read. */
export async function loadCampaignTimer(db: Db, campaignId: string): Promise<CampaignTimer | null> {
  const { data, error } = await db.rpc('campaign_timer_now', { campaign: campaignId });
  const row = error ? undefined : data[0];
  if (!row) return null;
  // The generated types say these are never null; with no timer both are, and `ends_at` while it is paused.
  const endsAt = row.ends_at as string | null;
  const secondsLeft = row.seconds_left as number | null;
  return { minutes: row.minutes, voteMinutes: row.vote_minutes, timer: secondsLeft === null ? null : { endsAt, secondsLeft } };
}
