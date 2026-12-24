// The Scene's words and picture in its header (scene-build SB2; #1670; page 97, 97-G1, 97-G2, 97-G40, 97-H1, 97-H9, 97-P3,
// approved 2026-12-21), the GM's and the players' alike. SceneTime decides the words and puts the parts into the slots
// the top row leaves for them (sceneHeader.tsx, TopRow's `scene`):
//   SceneBarSession: "Session 12, turn 148"; between expeditions the session alone; nothing before the first session.
//     The GM's "Session 12" opens its number (FX2-14).
//   SceneBarDate: "Day 14, 14 Thawmonth"; while the date is unset, the GM's whole date is the tap that sets it (st-2).
//   SceneHeaderParts: those two, the time diagram and the ⋯.
// The light left, the season's picture, the region and "Resumed" are not in the header; the season is still said.
import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { ValueReturn } from '../ui/parts.tsx';
import { useSceneHeader } from './sceneHeader.tsx';
import './SceneBarWords.css';

export interface BarSession {
  /** "Session 12"; null before the first session, or with no number. */
  session: string | null;
  /** "turn 148", while a session runs on an expedition. */
  turn?: string | null;
  /** Opens the session's number (the GM's); none where there is no number to change. */
  onNumber?: (() => void) | null;
  /** When the time shown at the GM's tap went back (DC4): the turn fades once (0: never). */
  returnedAt?: number;
}

export interface BarDate {
  /** "Day 14". */
  day: string;
  /** "14 Thawmonth", or none (no calendar, or the date unset). */
  date: string | null;
  /** The season's word, said to a screen reader only. */
  season: string | null;
  /** While the date is unset (st-2): the whole date is the tap, "Day 1. Set the date". */
  onSet?: (() => void) | null;
  /** When the time shown at the GM's tap went back (DC4): the date fades once (0: never). */
  returnedAt?: number;
}

/** A first word in the middle of a line begins with a capital where it stands alone. */
const alone = (words: string) => words.charAt(0).toUpperCase() + words.slice(1);

/** The session and its turn, the session's number the GM's tap. */
export function SceneBarSession({ session, turn = null, onNumber = null, returnedAt = 0 }: BarSession) {
  if (!session && !turn) return null;
  const played = turn && <ValueReturn at={returnedAt}>{session ? `, ${turn}` : alone(turn)}</ValueReturn>;
  if (!session) return <span className="scene-bar__session">{played}</span>;
  return (
    <span className="scene-bar__session">
      {onNumber ? (
        <button type="button" className="scene-bar__link" aria-label={`${session}. Change the number`} aria-haspopup="dialog" onClick={onNumber}>
          {session}
        </button>
      ) : (
        session
      )}
      {played}
    </span>
  );
}

/** The day and its date; while unset, one button that opens Set the date. */
export function SceneBarDate({ day, date, season, onSet = null, returnedAt = 0 }: BarDate) {
  const words = (
    <>
      <ValueReturn at={returnedAt}>
        <span className="scene-bar__day">{day}</span>
        {date && `, ${date}`}
      </ValueReturn>
      {season && <span className="visually-hidden">{`, ${season}`}</span>}
      {onSet && '. Set the date'}
    </>
  );
  return onSet ? (
    <button type="button" className="scene-bar__date scene-bar__date--tap" aria-haspopup="dialog" onClick={onSet}>
      {words}
    </button>
  ) : (
    <span className="scene-bar__date">{words}</span>
  );
}

/**
 * The header's four parts, each in its slot. With no header round the Scene (a test's Scene alone) they stand in a line
 * of their own, so nothing the header holds is out of reach. `menu`: the GM's ⋯; a player's comes from the marching
 * order (PartyGroups' `menuPlace`).
 */
export function SceneHeaderParts({ session, date, diagram, menu = null }: { session: BarSession; date: BarDate; diagram: ReactNode; menu?: ReactNode }) {
  const header = useSceneHeader();
  const words = <SceneBarSession {...session} />;
  const day = <SceneBarDate {...date} />;
  if (!header) {
    return (
      <div className="scene-bar">
        {words}
        {diagram}
        {day}
        {menu}
      </div>
    );
  }
  const { slots } = header;
  return (
    <>
      {slots.session && createPortal(words, slots.session)}
      {slots.diagram && createPortal(diagram, slots.diagram)}
      {slots.date && createPortal(day, slots.date)}
      {slots.menu && menu && createPortal(menu, slots.menu)}
    </>
  );
}
