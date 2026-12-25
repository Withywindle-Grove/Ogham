// A timer for the table, drawn (scene-build SB15 and SB19, scn-6; page 97, 97-P24, 97-P29, 97-Q11, approved
// 2026-12-21): the clock ("2:41"), and a row of small runes that go dark from the right, each after its share of the
// time. The clock is the one thing a screen reader hears, and it speaks at the start, at 1 minute, at 30 seconds and at
// the end, never each second. The runes are for show and hidden from it. The vote's tile (#1686) uses both.
import { useEffect, useState } from 'react';
import { clockFigure, leftWords, spokenClock, type TimerClock } from './timerClock.ts';
import './RuneTimer.css';

/** The whole seconds left, counted down each second; it stands still while paused, and at 0. */
export function useSecondsLeft({ overAt, secondsLeft, readAt }: TimerClock): number {
  // An object, so that two ticks inside one millisecond still draw and set the next one.
  const [tick, setTick] = useState(() => ({ at: Date.now() }));
  useEffect(() => {
    if (overAt === null) return;
    const wait = overAt - Date.now();
    if (wait <= 0 && tick.at >= overAt) return;
    // Just after the second turns, so the figure never lags by one.
    const timer = setTimeout(() => setTick({ at: Date.now() }), wait <= 0 ? 0 : (wait % 1000 || 1000) + 1);
    return () => clearTimeout(timer);
  }, [overAt, tick]);
  // The last tick may be from before a pause: never earlier than the read.
  return overAt === null ? secondsLeft : Math.max(0, Math.ceil((overAt - Math.max(tick.at, readAt)) / 1000));
}

/** The clock: the figure, "Paused" before it while it stands (97-P30), and what a screen reader hears of it. */
export function TimerFigure({ seconds, paused }: { seconds: number; paused: boolean }) {
  // It starts again to speak from where it stands when it is shown, paused or let go on.
  const [from, setFrom] = useState({ seconds, paused });
  if (from.paused !== paused) setFrom({ seconds, paused });
  return (
    <span className={`timer-figure${paused ? ' timer-figure--paused' : ''}`}>
      <span className="visually-hidden" role="status">
        {paused ? `Paused, ${leftWords(seconds)}` : spokenClock(seconds, from.seconds)}
      </span>
      {paused && <span aria-hidden="true">Paused</span>}
      <span role="timer" className="timer-figure__clock">
        {clockFigure(seconds)}
      </span>
    </span>
  );
}

// The 18 runes, each drawn in an 18 by 28 box, in the frames' order; a row starts over after the last.
const RUNES = [
  'M4 2V26M4 4L14 9M4 11L14 16', 'M4 26V6L14 12V26', 'M4 2V26M4 8L13 13L4 18', 'M4 2V26M4 3L14 7L5 13L14 26', 'M13 4L4 14L13 24',
  'M3 3L15 25M15 3L3 25', 'M4 2V26M4 3L13 8L4 14', 'M3 2V26M15 2V26M3 9L15 17', 'M4 2V26M4 2L13 8L4 14L13 20L4 26', 'M9 2V26M3 9L15 17',
  'M9 2V26', 'M5 26V2L14 10', 'M9 5L16 14L9 23L2 14Z', 'M3 2V26M15 2V26M3 3L15 13M15 3L3 13', 'M3 26V2L9 10L15 2V26',
  'M14 2L9 7L4 2V26L9 21L14 26', 'M3 3V25L15 3V25Z', 'M9 2L15 9L9 16L3 9ZM9 16V26',
];

/** The two rows drawn (97-P24; a phone's 97-Q11): the row's height, a rune's place and size, and the dots between fours. */
const ROWS = {
  24: { height: 30, first: 8, step: 21.4, size: 0.72, dots: { after: 19.5, apart: 6, r: 2, room: 17.6 } },
  12: { height: 40, first: 14, step: 47.3, size: 1.25, dots: { after: 37, apart: 11, r: 3.6, room: 26.7 } },
} as const;

/**
 * The runes: `share` of them burns, from the left, and the last one that burns glows more, softly. One whose time is
 * over brightens and fades out. `count`: 24 in six groups of four, or a phone's 12 in three.
 */
export function Runes({ share, count }: { share: number; count: 24 | 12 }) {
  const row = ROWS[count];
  // Rounded first: a share such as 0.55 of 20 is a hair over 11 in the machine's arithmetic.
  const lit = Math.min(count, Math.max(0, Math.ceil(Number((share * count).toFixed(6)))));
  // The rune that went out while this row was drawn: it alone brightens and fades; one dark from the start is only dark.
  const [last, setLast] = useState({ lit, going: -1 });
  if (last.lit !== lit) setLast({ lit, going: lit < last.lit ? lit : -1 });
  return (
    <svg className="runes" viewBox={`0 0 600 ${row.height}`} aria-hidden="true" focusable="false">
      {Array.from({ length: count }, (_, i) => {
        const x = row.first + i * row.step + Math.floor(i / 4) * row.dots.room;
        const d = RUNES[i % RUNES.length];
        const state = i >= lit ? (i === last.going ? 'out rune--going' : 'out') : i === lit - 1 ? 'now' : 'lit';
        return (
          <g key={i}>
            <g className={`rune rune--${state}`} transform={`translate(${x - 9 * row.size} ${row.height / 2 - 14 * row.size}) scale(${row.size})`}>
              <path className="rune__glow" d={d} />
              <path className="rune__line" d={d} />
            </g>
            {i % 4 === 3 && i < count - 1 && (
              <g className={`rune-dots${i < lit - 1 ? ' rune-dots--lit' : ''}`}>
                {[-1, 0, 1].map((n) => (
                  <circle key={n} cx={x + row.dots.after} cy={row.height / 2 + n * row.dots.apart} r={row.dots.r} />
                ))}
              </g>
            )}
          </g>
        );
      })}
    </svg>
  );
}
