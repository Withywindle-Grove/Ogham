// The stand-in's copy of the GM's timer and the pause of a vote (M9 of the Scene build, #1666; …_m9_1666_timers.sql).
// Held to the database by src/testing/scenarios/timers.scenario.ts. The copies, checked by the function-lineage check:
// mirrors: private.scene_vote_seconds from 20261224030000_m9_1666_timers.sql
// mirrors: private.gm_timer from 20261224030000_m9_1666_timers.sql
// mirrors: public.start_timer from 20261224030000_m9_1666_timers.sql
// mirrors: public.pause_timer from 20261224030000_m9_1666_timers.sql
// mirrors: public.go_on_timer from 20261224030000_m9_1666_timers.sql
// mirrors: public.stop_timer from 20261224030000_m9_1666_timers.sql
// mirrors: public.set_vote_minutes from 20261224030000_m9_1666_timers.sql
// mirrors: private.set_vote_pause from 20261224030000_m9_1666_timers.sql
// mirrors: public.campaign_timer_now from 20261224030000_m9_1666_timers.sql
type Row = Record<string, unknown>;

export interface TimerTables {
  campaign_timers: Row[];
  scene_votes: Row[];
}

type Result = { data: unknown; error: { message: string; code?: string } | null };

/** What the stand-in gives the functions below. */
export interface TimerParts<Tag> {
  newId(): string;
  isGm(campaign: unknown): boolean;
  isMember(campaign: unknown): boolean;
  isRetired(campaign: unknown): boolean;
  /** What every write in a retired campaign answers. */
  retired: Result;
  repeated(tag: Tag, id: unknown): boolean;
  /** Changes the timer's row, with its line (private.log_change). */
  change(row: Row, patch: Row, tag: Tag): void;
  /** The event of a vote's pause (private.log_vote_pause). */
  logPause(vote: Row, timer: Row, paused: number | null, tag: Tag): void;
}

const inMs = (seconds: number) => new Date(Date.now() + seconds * 1000).toISOString();
const secondsTo = (at: unknown) => Math.ceil((Date.parse(String(at)) - Date.now()) / 1000);
/** The whole seconds left, or 0 once it is over; a paused one's stand still. Null: neither running nor paused. */
export const secondsLeft = (row: Row): number | null => (row.paused_seconds != null ? Number(row.paused_seconds) : row.ends_at ? Math.max(0, secondsTo(row.ends_at)) : null);
/** Its end time has passed. A paused one has none. */
export const timeOver = (row: Row): boolean => row.paused_seconds == null && Date.now() >= Date.parse(String(row.ends_at));

/** private.scene_vote_seconds: the GM's length, or 3 minutes. */
export const sceneVoteSeconds = (tables: Pick<TimerTables, 'campaign_timers'>, campaign: unknown): number => Number(tables.campaign_timers.find((t) => t.campaign_id === campaign)?.vote_minutes ?? 3) * 60;

export function timerRpcs<Tag>(tables: TimerTables, parts: TimerParts<Tag>): Record<string, (args: Row, tag: Tag) => Result> {
  const nothing: Result = { data: null, error: null };
  const denied: Result = { data: null, error: { message: "You don't have permission to do that.", code: '42501' } };
  const raised = (message: string): Result => ({ data: null, error: { message, code: 'P0001' } });
  const inRange = (minutes: unknown) => Number.isInteger(minutes) && Number(minutes) >= 1 && Number(minutes) <= 60;
  const none = (timer: Row) => timer.paused_seconds == null && (!timer.ends_at || timeOver(timer));
  /** private.gm_timer, then `run` on the row, unless this request has changed it already (private.repeated_request). */
  const asGm = (campaign: unknown, tag: Tag, run: (timer: Row) => Result): Result => {
    if (!parts.isGm(campaign)) return denied;
    if (parts.isRetired(campaign)) return parts.retired;
    let timer = tables.campaign_timers.find((t) => t.campaign_id === campaign);
    if (!timer) {
      const at = new Date().toISOString();
      timer = { id: parts.newId(), campaign_id: campaign, minutes: 5, ends_at: null, paused_seconds: null, vote_minutes: 3, created_at: at, updated_at: at };
      tables.campaign_timers.push(timer);
    }
    return parts.repeated(tag, timer.id) ? nothing : run(timer);
  };
  const changed = (timer: Row, patch: Row, tag: Tag): Result => {
    parts.change(timer, { ...patch, updated_at: new Date().toISOString() }, tag);
    return nothing;
  };
  const setVotePause = (id: unknown, pause: boolean, tag: Tag): Result => {
    const vote = tables.scene_votes.find((v) => v.id === id);
    return asGm(vote?.campaign_id, tag, (timer) => {
      if (!vote || vote.undone || vote.state === 'ended' || timeOver(vote)) return raised('That vote has ended.');
      if (pause === (vote.paused_seconds != null)) return nothing;
      const paused = pause ? secondsTo(vote.ends_at) : null;
      parts.logPause(vote, timer, paused, tag);
      Object.assign(vote, { ends_at: pause ? null : inMs(Number(vote.paused_seconds)), paused_seconds: paused, updated_at: new Date().toISOString() });
      return nothing;
    });
  };
  return {
    start_timer: ({ campaign, minutes }, tag) =>
      asGm(campaign, tag, (timer) => {
        if (!inRange(minutes)) return raised('A timer lasts from 1 to 60 minutes.');
        if (!none(timer)) return raised('A timer is running. Stop it first.');
        return changed(timer, { minutes, ends_at: inMs(Number(minutes) * 60) }, tag);
      }),
    pause_timer: ({ campaign }, tag) =>
      asGm(campaign, tag, (timer) => {
        if (timer.paused_seconds != null) return nothing;
        if (none(timer)) return raised('No timer is running.');
        return changed(timer, { ends_at: null, paused_seconds: secondsTo(timer.ends_at) }, tag);
      }),
    go_on_timer: ({ campaign }, tag) =>
      asGm(campaign, tag, (timer) => {
        if (none(timer)) return raised('No timer is running.');
        if (timer.paused_seconds == null) return nothing;
        return changed(timer, { ends_at: inMs(Number(timer.paused_seconds)), paused_seconds: null }, tag);
      }),
    stop_timer: ({ campaign }, tag) => asGm(campaign, tag, (timer) => (none(timer) ? nothing : changed(timer, { ends_at: null, paused_seconds: null }, tag))),
    set_vote_minutes: ({ campaign, minutes }, tag) =>
      asGm(campaign, tag, (timer) => {
        if (!inRange(minutes)) return raised('A vote lasts from 1 to 60 minutes.');
        return timer.vote_minutes === minutes ? nothing : changed(timer, { vote_minutes: minutes }, tag);
      }),
    pause_scene_vote: ({ vote }, tag) => setVotePause(vote, true, tag),
    go_on_scene_vote: ({ vote }, tag) => setVotePause(vote, false, tag),
    campaign_timer_now: ({ campaign }) => {
      if (!parts.isMember(campaign)) return { data: [], error: null };
      const timer = tables.campaign_timers.find((t) => t.campaign_id === campaign) ?? {};
      return {
        data: [{ minutes: timer.minutes ?? 5, vote_minutes: timer.vote_minutes ?? 3, ends_at: timer.ends_at ?? null, paused: timer.paused_seconds != null, seconds_left: secondsLeft(timer) }],
        error: null,
      };
    },
  };
}
