// The GM's timers (scene-build SB19; #1687; page 97, 97-G48 to 97-G52, approved 2026-12-22; the phone's 97-H11 to 97-H14
// by Claude): the Timers sheet from ⋯, and on the Scene the timer and each running vote as a notice, with its time and
// its pause. ✕ stops the timer; a vote has none, for the GM can't end one. Over, the timer is the line "Time is up!",
// and a vote its result, each closed for the GM alone (closedHere.ts). `GmTimers` goes round the GM's campaign screen,
// inside `GmNoticesProvider`.
import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { ok, runCommand, type CurrentUser } from '../core/commands.ts';
import { groupName } from '../core/partyGroups.ts';
import type { Db } from '../core/supabase.ts';
import { endSceneVote, loadSceneVotes, SCENE_VOTE_RESULT, type SceneVoteNow } from '../modules/expedition/sceneVotes.ts';
import { goOnTimer, pauseTimer, setVoteLength, startTimer, stopTimer } from '../modules/expedition/timers.ts';
import { Icon } from '../ui/icons.tsx';
import { TimerFigure, useSecondsLeft } from '../ui/RuneTimer.tsx';
import { turnedClock, type TimerClock } from '../ui/timerClock.ts';
import { useToast } from '../ui/ToastHost.tsx';
import { useVotesVersion } from './campaignLog.tsx';
import { useClosedHere } from './closedHere.ts';
import { GmNoticeSource, type GmNotice } from './gmNotices.tsx';
import { useLiveRead } from './liveRead.ts';
import { heldVote, type HeldVote } from './playersVote.ts';
import { usePartRefusal } from './refusal.tsx';
import { registry } from './services.ts';
import { TIMER_WORDS, type HeldTimer } from './tableTimer.ts';
import { TimersSheet } from './TimersSheet.tsx';
import { useTableTimer } from './useTableTimer.tsx';
import { usePhone } from './useWide.ts';
import './gmTimers.css';

// The way in alone, which never changes, so ⋯ is not drawn again with each read.
const DoorContext = createContext<(() => void) | null>(null);

/** Opens the Timers sheet; null where there are no timers. */
export const useTimersDoor = (): (() => void) | null => useContext(DoorContext);

const holdVotes = (answer: SceneVoteNow[], at: number, last: HeldVote[] | null): HeldVote[] => answer.map((vote) => heldVote(vote, at, last?.find((was) => was.id === vote.id)));

/** `active`: the Scene shows. */
export function GmTimers({ db, user, campaignId, active, children }: { db: Db; user: CurrentUser; campaignId: string; active: boolean; children: ReactNode }) {
  const table = useTableTimer(db, campaignId, active);
  const loadVotes = useCallback(() => loadSceneVotes(db, campaignId), [db, campaignId]);
  const votes = useLiveRead({ load: loadVotes, hold: holdVotes, active, version: useVotesVersion() });
  const { closed, close } = useClosedHere(user.id, campaignId);
  const phone = usePhone();
  const show = useToast();
  const [open, setOpen] = useState(false);
  const door = useCallback(() => setOpen(true), []);
  // The newest length asked for: the ones a quick hand steps over are not sent.
  const wanted = useRef(0);

  const all = votes.value ?? [];
  const shown = all.filter((v) => v.result === null || !closed(`vote ${v.id}`));
  // One party has one vote at a time and needs no group's name.
  const split = shown.some((v) => v.group > 1);

  /** The pause and the go on of the timer (`vote` null) or of a vote. */
  const turn = (vote: HeldVote | null, clock: TimerClock) => () => {
    const command = clock.overAt === null ? goOnTimer : pauseTimer;
    const send = () => runCommand(registry, db, user, command, { campaignId, vote: vote && { id: vote.id, campaignId } });
    const turned = <H extends HeldTimer | HeldVote>(held: H): H => ({ ...held, endsAt: clock.overAt === null ? '' : null, clock: turnedClock(clock, Date.now()) });
    return vote ? votes.tap((now) => now.map((v) => (v.id === vote.id ? turned(v) : v)), send) : table.tap((now) => ({ ...now, timer: now.timer && turned(now.timer) }), send);
  };
  /** A phone's held tile says "Paused" in the place of its name (97-H13). */
  const running = (id: string, icon: 'stopwatch' | 'vote', name: string, what: string, clock: TimerClock, onTurn: () => Promise<string | null>): GmNotice => ({
    id,
    icon,
    words: phone && clock.overAt === null ? 'Paused' : name,
    onTap: null,
    side: <ClockSide what={what} clock={clock} onTurn={onTurn} />,
  });

  const voteNotices = shown.map((v): GmNotice => {
    if (v.result === null) return running(v.id, 'vote', split ? `Vote, ${groupName(v.group)}` : 'Vote', 'the vote', v.clock, turn(v, v.clock));
    const result = SCENE_VOTE_RESULT[v.result];
    return { id: `result ${v.id}`, icon: 'vote', words: split ? `${groupName(v.group)}: ${result}` : result, onClose: () => close(`vote ${v.id}`) };
  });
  const timer = table.value?.timer;
  const stop = async () => {
    const refused = await table.tap(
      (now) => ({ ...now, timer: null }),
      () => runCommand(registry, db, user, stopTimer, { campaignId }),
    );
    if (refused !== null) show({ text: refused, error: true });
  };

  return (
    <DoorContext.Provider value={door}>
      <GmNoticeSource source="vote" notices={voteNotices} />
      {all.map((v) => v.result === null && <EndAtZero key={v.id} db={db} user={user} vote={v} onAsked={votes.read} />)}
      {timer && (
        <TimerSource
          clock={timer.clock}
          running={{ ...running('timer', 'stopwatch', TIMER_WORDS.name, 'the timer', timer.clock, turn(null, timer.clock)), closeWords: 'Stop the timer', onClose: () => void stop() }}
          over={closed(`timer ${timer.endsAt}`) ? null : { id: 'up', icon: 'stopwatch', words: TIMER_WORDS.up, onClose: () => close(`timer ${timer.endsAt}`) }}
        />
      )}
      {children}
      {open && (
        <TimersSheet
          table={table.value}
          failed={table.failed}
          onRetry={table.read}
          onStart={(minutes) => {
            const secondsLeft = minutes * 60;
            return table.tap(
              (now) => ({ ...now, minutes, timer: { endsAt: '', secondsLeft, clock: turnedClock({ overAt: null, secondsLeft, readAt: 0 }, Date.now()) } }),
              () => runCommand(registry, db, user, startTimer, { campaignId, minutes }),
            );
          }}
          onVoteMinutes={(voteMinutes) => {
            wanted.current = voteMinutes;
            return table.tap(
              (now) => ({ ...now, voteMinutes }),
              async () => (wanted.current === voteMinutes ? runCommand(registry, db, user, setVoteLength, { campaignId, minutes: voteMinutes }) : ok(undefined)),
            );
          }}
          onClose={() => setOpen(false)}
        />
      )}
    </DoorContext.Provider>
  );
}

/** The timer's notice: its tile, then "Time is up!" until the GM closes it. */
function TimerSource({ clock, running, over }: { clock: TimerClock; running: GmNotice; over: GmNotice | null }) {
  const now = useSecondsLeft(clock) > 0 ? running : over;
  return <GmNoticeSource source="timer" notices={now ? [now] : []} />;
}

/**
 * At a vote's 0:00, or with its time over already, this device asks the database to end it, as each player's does, then
 * reads the votes. Not over by the database's clock, or no answer: the next ask waits longer each time.
 */
function EndAtZero({ db, user, vote, onAsked }: { db: Db; user: CurrentUser; vote: HeldVote; onAsked: () => void }) {
  const { id, campaignId, clock } = vote;
  const tries = useRef(0);
  useEffect(() => {
    if (clock.overAt === null) return;
    const wait = clock.overAt - Date.now();
    if (wait > 0) tries.current = 0;
    const again = tries.current > 0 ? Math.min(30_000, 1000 * 2 ** tries.current) : 0;
    let current = true;
    const timer = setTimeout(() => {
      tries.current += 1;
      void runCommand(registry, db, user, endSceneVote, { vote: { id, campaignId } }).then(() => current && onAsked());
    }, Math.max(again, wait));
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [db, user, id, campaignId, clock, onAsked]);
  return null;
}

/** What stands beside the name (97-G50 to 97-G52): "Paused" while it is held, the time, and pause or go on. */
export function ClockSide({ what, clock, onTurn }: { what: string; clock: TimerClock; onTurn: () => Promise<string | null> }) {
  const seconds = useSecondsLeft(clock);
  const paused = clock.overAt === null;
  const refusal = usePartRefusal();
  const side = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const at = side.current;
    // The time is up while the focus is in the tile: it goes to the page's first tile, not to the top of the page.
    return () => {
      if (at?.closest('.notice-tile')?.contains(document.activeElement)) at.closest('.scene-page, .town-page')?.querySelector<HTMLElement>('.raised-tile')?.focus({ preventScroll: true });
    };
  }, []);
  return (
    <div ref={side} className="clock-side" onClickCapture={refusal.heard}>
      <TimerFigure seconds={seconds} paused={paused} />
      <button type="button" className="close-button" aria-label={`${paused ? 'Go on with' : 'Pause'} ${what}`} onClick={() => void onTurn().then((refused) => refused !== null && refusal.failed(refused))}>
        <Icon name={paused ? 'play-button' : 'pause-button'} size={24} />
      </button>
      {refusal.sheet}
    </div>
  );
}
