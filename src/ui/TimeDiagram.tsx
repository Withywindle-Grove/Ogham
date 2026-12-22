// The time diagram (spec scene-build, SB2; #1654; page 97, 97-G1, 97-H1, approved 2026-12-21): the sun by day, the moon by
// night, on an arc of twelve dots. It rises at the right and sets at the left. One picture with a spoken name. It takes
// the width it is given, up to its drawn one: the dots move closer and nothing in it shrinks (97-H1).
import { morningStarts, partOfDay, readClock, type PartOfDay, type TimeUnits } from '../modules/expedition/clock.ts';
import './TimeDiagram.css';

const DOTS = 12;
/** The horizon's height in the 54 px picture, and the arc's rise over it. */
const HORIZON = 50;
const RISE = 32;

const WORDS: Record<PartOfDay, string> = { morning: 'Morning', afternoon: 'Afternoon', night: 'Night' };
/** Where a clock without hours stands: the sun halfway up, then halfway down; the moon at its height. */
const PART_AT: Record<PartOfDay, number> = { morning: 0.25, afternoon: 0.75, night: 0.5 };

/**
 * What the diagram shows: day or night, which of the twelve dots the sun or moon stands on (0 has just risen), and the
 * time in words. The sun is up for half the day from the morning's start (06:00 to 18:00 on a 24-hour day), and the
 * words say night while the moon is up.
 */
function timeOnArc(seconds: number, units: TimeUnits, hours: boolean): { night: boolean; dot: number; words: string } {
  if (!hours) {
    const part = partOfDay(seconds, units);
    return { night: part === 'night', dot: Math.floor(PART_AT[part] * DOTS), words: WORDS[part] };
  }
  const day = units.day!;
  const sinceMorning = (((seconds - morningStarts(units)) % day) + day) % day;
  const half = day / 2;
  const night = sinceMorning >= half;
  const { hour, minute } = readClock(seconds, units);
  const time = [hour, minute].map((n) => String(n).padStart(2, '0')).join(':');
  return { night, dot: Math.floor(((sinceMorning % half) / half) * DOTS), words: `${WORDS[night ? 'night' : partOfDay(seconds, units)]}, ${time}` };
}

/** A dot's place: across in % of the width, so the arc fits any width; down in pixels. */
function placeOf(dot: number): { x: string; y: number } {
  const along = (dot + 0.5) / DOTS;
  return { x: `${7 + (1 - along) * 86}%`, y: HORIZON - 4 - Math.sin(Math.PI * along) * RISE };
}

const RAYS = Array.from({ length: 8 }, (_, i) => (i * Math.PI) / 4);

/**
 * The campaign clock as a picture. `seconds` and `units` are the clock's; `hours` false is a clock that tells only the
 * part of the day. With `onAdvance` (the GM's) the whole picture is one button that opens Advance time.
 */
export function TimeDiagram({ seconds, units, hours = true, onAdvance }: { seconds: number; units: TimeUnits; hours?: boolean; onAdvance?: () => void }) {
  const { night, dot, words } = timeOnArc(seconds, units, hours);
  const at = placeOf(dot);
  const picture = (
    <svg className="time-diagram__picture" {...(onAdvance ? { 'aria-hidden': true } : { role: 'img', 'aria-label': words })} focusable="false">
      <line className="time-diagram__horizon" x1="1.5%" x2="98.5%" y1={HORIZON} y2={HORIZON} />
      {Array.from({ length: DOTS }, (_, i) => i)
        .filter((i) => i !== dot)
        .map((i) => {
          const { x, y } = placeOf(i);
          return <circle key={i} className="time-diagram__dot" cx={x} cy={y} r="2.2" />;
        })}
      <svg className={night ? 'time-diagram__moon' : 'time-diagram__sun'} x={at.x} y={at.y} overflow="visible">
        {night ? (
          <path d="M2 -8a8 8 0 1 0 5 13.5a6.4 6.4 0 1 1 -5 -13.5z" />
        ) : (
          <>
            <circle r="6" />
            {RAYS.map((r) => (
              <line key={r} x1={Math.cos(r) * 9} y1={Math.sin(r) * 9} x2={Math.cos(r) * 12} y2={Math.sin(r) * 12} />
            ))}
          </>
        )}
      </svg>
    </svg>
  );
  if (!onAdvance) return <span className="time-diagram">{picture}</span>;
  return (
    <button type="button" className="time-diagram time-diagram--button" aria-label={`${words}. Advance time`} onClick={onAdvance}>
      {picture}
    </button>
  );
}
