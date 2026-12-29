// The GM's timer on a player's Scene (scene-build SB19; #1687; page 97, 97-P26, 97-P27, 97-P30, approved 2026-12-22; the
// phone's 97-Q12, 97-Q13 by Claude): the clock and the runes, "Paused" while the GM holds it. A player can't pause, stop
// or close it. Over, it is the line "Time is up!", which each closes for themselves (closedHere.ts).
import { createContext, useContext } from 'react';
import { Icon } from '../ui/icons.tsx';
import { Runes, TimerFigure, useSecondsLeft } from '../ui/RuneTimer.tsx';
import { TIMER_WORDS, type HeldTimer } from './tableTimer.ts';
import { usePhone } from './useWide.ts';
import '../ui/RaisedTile.css';
import './PlayersNotices.css';
import './PlayersVoteTile.css';

export interface PlayersTimer {
  timer: HeldTimer;
  /** Its whole length, for the runes. */
  minutes: number;
  /** "Time is up!" is closed here. */
  closed: boolean;
  close: () => void;
}

/** The timer round the players' Scene; null while there is none. */
export const PlayersTimerContext = createContext<PlayersTimer | null>(null);

/** `onClose`: "Time is up!" goes by a tap, so the focus needs a new place. */
export function PlayersTimerTile({ onClose }: { onClose: () => void }) {
  const now = useContext(PlayersTimerContext);
  return now && <TimerTile now={now} onClose={onClose} />;
}

export function TimerTile({ now, onClose }: { now: PlayersTimer; onClose: () => void }) {
  const { timer, minutes, closed, close } = now;
  const seconds = useSecondsLeft(timer.clock);
  const phone = usePhone();
  const mark = (size: number) => (
    <span className="notice-mark notice-mark--time" aria-hidden="true">
      <Icon name="stopwatch" size={size} />
    </span>
  );
  if (seconds === 0) {
    if (closed) return null;
    return (
      <div className="notice-tile raised-tile--glowing notice-tile--line" role="group" aria-label={TIMER_WORDS.up}>
        <span className="notice-tile__open notice-tile__open--still">
          {mark(32)}
          <span className="notice-tile__title">{TIMER_WORDS.up}</span>
        </span>
        <button
          type="button"
          className="close-button notice-tile__away"
          aria-label={`Close: ${TIMER_WORDS.up}`}
          onClick={() => {
            onClose();
            close();
          }}
        >
          <span aria-hidden="true">✕</span>
        </button>
      </div>
    );
  }
  return (
    <section className="notice-tile raised-tile--glowing vote-tile" aria-label={TIMER_WORDS.name}>
      <div className="notice-tile__head">
        {mark(36)}
        <h3 className="notice-tile__title vote-tile__title">{TIMER_WORDS.name}</h3>
        <TimerFigure seconds={seconds} paused={timer.clock.overAt === null} />
      </div>
      <Runes share={seconds / (minutes * 60)} count={phone ? 12 : 24} />
    </section>
  );
}
