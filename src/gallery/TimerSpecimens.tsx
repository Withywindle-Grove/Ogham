// The GM's timers in the component gallery (scene-build SB19; #1687; page 97, 97-G49 to 97-G52, 97-P26, 97-P27, 97-P30,
// approved 2026-12-22): the Timers sheet, the GM's tiles and the players'. Every clock here stands: none counts down.
import type { ReactElement, ReactNode } from 'react';
import { GmNoticeTile } from '../app/gmNotices.tsx';
import { ClockSide } from '../app/gmTimers.tsx';
import { TimerTile } from '../app/PlayersTimerTile.tsx';
import { TIMER_WORDS, type HeldTimer } from '../app/tableTimer.ts';
import { TimersSheet } from '../app/TimersSheet.tsx';
import { BookFaces } from '../ui/BookFaces.tsx';
import type { TimerClock } from '../ui/timerClock.ts';

const nothing = () => {};
const never = () => Promise.resolve(null);
/** A clock that never moves: it was read, and it ends, far from now. */
const FAR = 8_000_000_000_000;
const clock = (secondsLeft: number, paused = false): TimerClock => ({ overAt: paused ? null : FAR + secondsLeft * 1000, secondsLeft, readAt: FAR });
const timer = (secondsLeft: number, paused = false): HeldTimer => ({ endsAt: paused ? null : '', secondsLeft, clock: clock(secondsLeft, paused) });

export function TimerSpecimens({ Specimen }: { Specimen: (props: { name: string; children: ReactNode }) => ReactElement }) {
  const box = (name: string, children: ReactNode) => (
    <Specimen name={name}>
      <BookFaces>
        <div className="players-notices">{children}</div>
      </BookFaces>
    </Specimen>
  );
  const gms = (icon: 'stopwatch' | 'vote', words: string, now: TimerClock) => (
    <GmNoticeTile icon={icon} words={words} tap={null} onTap={nothing} {...(icon === 'vote' ? {} : { onClose: nothing, closeWords: 'Stop the timer' })} side={<ClockSide what={icon === 'vote' ? 'the vote' : 'the timer'} clock={now} onTurn={never} />} />
  );
  const players = (secondsLeft: number, paused = false) => <TimerTile now={{ timer: timer(secondsLeft, paused), minutes: 5, closed: false, close: nothing }} onClose={nothing} />;
  return (
    <>
      <Specimen name="The Timers sheet">
        <BookFaces>
          <TimersSheet table={{ minutes: 5, voteMinutes: 3, timer: null }} failed={false} onRetry={nothing} onStart={never} onVoteMinutes={never} onClose={nothing} preview />
        </BookFaces>
      </Specimen>
      {box(
        'The GM’s: running, paused, a vote, its longest time',
        <>
          {gms('stopwatch', TIMER_WORDS.name, clock(252))}
          {gms('stopwatch', TIMER_WORDS.name, clock(252, true))}
          {gms('vote', 'Vote', clock(161))}
          {gms('vote', 'Vote, Group 12', clock(3600, true)) /* words: names */}
        </>,
      )}
      {box('A player’s', players(252))}
      {box('Paused by the GM', players(100, true))}
      {box('The time is up', players(0))}
    </>
  );
}
