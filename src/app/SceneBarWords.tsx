// The GM Scene's session line and date, out of the band (pp93-1, gpp-3; page 93, 93-18C, 93-22, 93-P8, approved
// 2026-12-18). Parts only: SceneTime decides the words (sceneTop.ts) and hands them up through `onTopActions`.
//   SceneBarSession: the session line in small capitals, its "Session 4." the quiet link to the number (FX2-14), on
//     the Menu bar's left after Notices; none before the first session (gpp-13), not the campaign's name again.
//   SceneBarDate: the season's icon, "Day 1, 14 Thawmonth" and the light left (or the town's part of the day), on the
//     Menu bar's right before "!" and ✉; while the date is unset the whole of it is the tap that sets it (st-2).
//   SceneBandTopLine: on a phone, where the bar has no room, the two as one small line at the top of the band, in that
//     order a space apart (93-P8; words rule 11: no middle dot, a comma or a space for the frame's).
// No "No light" here: the place page's Light tile carries it (pp93-1).
import { useEffect, useLayoutEffect, useRef, type ReactNode } from 'react';
import type { SetIconName } from '../ui/iconSet.ts';
import { Icon } from '../ui/icons.tsx';
import { ValueReturn } from '../ui/parts.tsx';
import './SceneBarWords.css';

/** What the GM's Scene hands the Menu bar (through `onTopActions`): its session line and its date, drawn. */
export interface SceneTopWords {
  /** None before the first session (gpp-13): the bar then has no session line. */
  session: ReactNode | null;
  date: ReactNode;
}

export interface BarSession {
  /** "Session 4.", or none (no session yet, or no number). */
  session: string | null;
  /** The rest of the line: "The Drowned Harbour.", or the campaign's name when there is nothing else; '' with the
   * session's also none before the first session, when there is no line at all (gpp-13). */
  rest: string;
  /** Opens the session's number (FX2-14); none where there is no number to change. */
  onNumber?: (() => void) | null;
}

export interface BarDate {
  icon: SetIconName | null;
  /** "Day 1". */
  day: string;
  /** "14 Thawmonth", or none (no calendar, or the date unset). */
  date: string | null;
  /** The season's word, said to a screen reader only: the icon shows it. */
  season: string | null;
  /** "2 hours of light left.", the town's part of the day, or none. */
  light: string | null;
  /** While the date is unset (st-2): the whole date is the tap, "Day 1. Set the date". */
  onSet?: (() => void) | null;
  /** When the time shown at the GM's tap went back (DC4): the date fades once (0: never). */
  returnedAt?: number;
}

/** The session line, "Session 1." the link to the number. */
export function SceneBarSession({ session, rest, onNumber = null }: BarSession) {
  return (
    <span className="scene-bar__session">
      {session && onNumber ? (
        <button type="button" className="scene-bar__link" aria-label={`${session} Change the number`} aria-haspopup="dialog" onClick={onNumber}>
          {session}
        </button>
      ) : (
        session
      )}
      {session && rest ? ` ${rest}` : rest}
    </span>
  );
}

/**
 * The date: the season's icon, "Day 1, 14 Thawmonth", the light; while unset, one button that opens Set the date. A
 * comma for the frame's middle dot (words rule 11), as the Notices' source lines.
 */
export function SceneBarDate({ icon, day, date, season, light, onSet = null, returnedAt = 0 }: BarDate) {
  const words = (
    <>
      {icon && <Icon name={icon} size={18} />}
      <ValueReturn at={returnedAt}>
        <span className="scene-bar__day">{day}</span>
        {date && `, ${date}`}
      </ValueReturn>
      {season && <span className="visually-hidden">{`, ${season}`}</span>}
      {onSet ? '. Set the date' : light && <span className="scene-bar__light">{`, ${light}`}</span>}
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
 * The phone's one small line at the top of the band (93-P8): the session line, then the date, a space apart (words rule
 * 11 for the frame's middle dot; the session line ends with its full stop).
 */
export function SceneBandTopLine({ session, date }: { session: BarSession; date: BarDate }) {
  return (
    <p className="scene-bar scene-bar--band">
      {hasSessionLine(session) && (
        <>
          <SceneBarSession {...session} />{' '}
        </>
      )}
      <SceneBarDate {...date} />
    </p>
  );
}

/** Whether there is a session line to draw: none before the first session (gpp-13). */
export function hasSessionLine(session: Pick<BarSession, 'session' | 'rest'>): boolean {
  return Boolean(session.session || session.rest);
}

/**
 * Hands the session line and the date to the Menu bar (`onTopActions`, GmCampaign's TopRow), and takes them back when
 * the Scene goes. Sent again only when their words change: the taps are read at the tap, so a new render's handler
 * never needs a new send.
 */
export function SendSceneTop({ to, session, date }: { to: (words: SceneTopWords | null) => void; session: BarSession; date: BarDate }) {
  const taps = useRef({ onNumber: session.onNumber, onSet: date.onSet });
  useLayoutEffect(() => {
    taps.current = { onNumber: session.onNumber, onSet: date.onSet };
  });
  const hasNumber = Boolean(session.onNumber);
  const hasSet = Boolean(date.onSet);
  const { session: number, rest } = session;
  const { icon, day, date: calendar, season, light, returnedAt } = date;
  useEffect(() => {
    to({
      session: hasSessionLine({ session: number, rest }) ? <SceneBarSession session={number} rest={rest} onNumber={hasNumber ? () => taps.current.onNumber?.() : null} /> : null,
      date: <SceneBarDate icon={icon} day={day} date={calendar} season={season} light={light} onSet={hasSet ? () => taps.current.onSet?.() : null} returnedAt={returnedAt ?? 0} />,
    });
  }, [to, number, rest, hasNumber, icon, day, calendar, season, light, hasSet, returnedAt]);
  useEffect(() => () => to(null), [to]);
  return null;
}
