// The big map of a town, its key, the list Places and the row "Move all here" (#2250; docs/specs/town.md, TWN5; mockups M54,
// M55, M106 to M108, M111, M119 and M139, approved 2026-12-27 and 2026-12-28).
//   A player: a tap picks a place, on the map or in the key; then Move on. It takes their own characters: those whose
//   circles are picked, or all of them. The map open and the key shut: the picture alone, and only a place they can name is
//   a tap (M111).
//   The GM: a tap on a place opens its page and moves nobody (twn-57); no Move on. On that page, Move all here (twn-65).
//   Circles picked anywhere in the town stay picked (townPicks.ts).
// Hidden means hidden: a player's lines, circles and spots are what the database sent them. A tap beside every spot they
// were sent says the same words, on a number and on a tree alike, so the device never learns where an unnamed place is.
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { circleAt, circleSpots, ringSize, type TownLine, type TownPin } from '../modules/expedition/townMap.ts';
import { pinAt, pinPoint, type Point } from '../modules/expedition/mapView.ts';
import { loadTownSpots } from '../modules/expedition/townSpots.ts';
import { moveInTown } from '../modules/expedition/townWhere.ts';
import type { useBlockedSheet } from '../ui/BlockedSheet.tsx';
import { Dialog, SheetScope } from '../ui/Dialog.tsx';
import { useOnline } from '../ui/creation.tsx';
import { StepIcon } from '../ui/icons.tsx';
import { MapPopup, type MapSource, type MapViewState } from '../ui/MapParts.tsx';
import { PlaceRow, PlaceRows } from '../ui/PlaceRows.tsx';
import { useLogVersion } from './campaignLog.tsx';
import { Portrait } from './Portrait.tsx';
import { registry } from './services.ts';
import { goersOf, type TownPicks } from './townPicks.ts';
import { SUGGEST_A_PLACE } from './TownWayOut.tsx';
import './TownMap.css';

type Explain = ReturnType<typeof useBlockedSheet>['explain'];

export const PICK_FIRST = 'Pick a place first.';
export const OFFLINE = 'You’re offline. Move on when you’re back.';
export const NOT_KNOWN = 'You don’t know this place yet.';
export const TOGETHER = { title: 'The party moves together on an expedition.', why: 'Tell your GM where you want to go.' };

/** What a Move on says when all who would go are there. */
export const alreadyThere = (goers: readonly { name: string }[]) => (goers.length === 1 ? `${goers[0]!.name} is there already.` : 'They are there already.');

/** A character in the town, as its circles show them. */
export interface TownPerson {
  id: string;
  name: string;
  initials: string;
  portraitAssetId: string | null;
  ownerUserId: string | null;
  /** The key of the place where they stand; null: on the town's own page, or where the reader can't tell. */
  at: string | null;
}

/** What draws the circles of a town: where portraits come from, whose circles are a tap, and which are picked. */
export interface TownCircles {
  db: Db;
  campaignId: string;
  people: readonly TownPerson[];
  picks: TownPicks;
  /** The characters whose circles are a tap: the reader's own; all of them for the GM between expeditions. */
  mayPick: (person: TownPerson) => boolean;
  /** The reader's own characters: the ring. */
  isOwn: (person: TownPerson) => boolean;
}

/** One circle: a button that picks the character, or a picture alone. `onMap`: the frame reads a finger's tap, so only the keyboard's click counts. */
function TownCircle({ circles, person, onMap = false, style }: { circles: TownCircles; person: TownPerson; onMap?: boolean; style?: CSSProperties }) {
  const picked = circles.picks.picked.has(person.id);
  const face = <Portrait db={circles.db} campaignId={circles.campaignId} assetId={person.portraitAssetId} name={person.name} initials={person.initials} size="small" />;
  const className = `town-circle${circles.isOwn(person) ? ' town-circle--own' : ''}${onMap ? ' town-circle--on-map' : ''}`;
  if (!circles.mayPick(person))
    return (
      <span className={className} role="img" aria-label={person.name} style={style}>
        {face}
      </span>
    );
  return (
    <button
      type="button"
      className={className}
      aria-pressed={picked}
      aria-label={person.name}
      style={style}
      onClick={(event) => {
        if (!onMap || event.detail === 0) circles.picks.toggle(person.id);
      }}
    >
      {face}
    </button>
  );
}

/** The circles of those who are at the place of a row; nothing for nobody. */
export function CirclesAt({ line, circles }: { line: Pick<TownLine, 'key' | 'name'>; circles: TownCircles }) {
  const here = circles.people.filter((person) => person.at === line.key);
  if (here.length === 0) return null;
  return (
    <span className={`town-circles${here.length > 2 ? ' town-circles--many' : ''}`} role="group" aria-label={`At ${line.name}`}>
      {here.map((person) => (
        <TownCircle key={person.id} circles={circles} person={person} />
      ))}
    </span>
  );
}

/** The places of a town as rows (the map's key, and Places): the number, the name, who is there, and the GM's eye (`eyeOf`). */
export function TownRows({ lines, picked, circles, eyeOf, onPlace }: { lines: readonly TownLine[]; picked: string | null; circles: TownCircles; eyeOf?: ((line: TownLine) => ReactNode) | undefined; onPlace: (line: TownLine, row: Element | null) => void }) {
  const list = useRef<HTMLDivElement>(null);
  return (
    <div ref={list} className="town-rows">
      <PlaceRows>
        {lines.map((line) => {
          const anybody = circles.people.some((person) => person.at === line.key);
          const eye = eyeOf?.(line);
          return (
            <PlaceRow
              key={line.key}
              number={line.number}
              name={line.name}
              picked={line.key === picked}
              tick={false}
              onOpen={() => onPlace(line, list.current)}
              end={
                (anybody || !!eye) && (
                  <>
                    <CirclesAt line={line} circles={circles} />
                    {eye}
                  </>
                )
              }
            />
          );
        })}
      </PlaceRows>
    </div>
  );
}

/** The ring round the picked place's number, and the circles beside theirs, over the picture. */
function TownMarks({ map, pins, picked, circles }: { map: MapViewState; pins: readonly TownPin[]; picked: string | null; circles: TownCircles }) {
  const ringed = pins.find((pin) => pin.key === picked);
  const ring = ringed && pinPoint(ringed, map.view, map.picture);
  const spots = circleSpots(circles.people, pins, map.view, map.picture, map.frame);
  const across = ringSize(map.view, map.picture);
  return (
    <>
      {ring && <span className="town-ring" aria-hidden="true" style={{ insetInlineStart: ring.x, insetBlockStart: ring.y, inlineSize: across, blockSize: across }} />}
      {circles.people.map((person) => {
        const at = spots.get(person.id);
        return at && <TownCircle key={person.id} circles={circles} person={person} onMap style={{ insetInlineStart: at.x, insetBlockStart: at.y }} />;
      })}
    </>
  );
}

/**
 * The big map: the picture with its circles, the key at the right (under it on a phone) while it has a line, and `foot`. The
 * key and the foot work while the picture loads and when it failed (M119). `keyEye` stands beside the ✕, `mapEye` on the
 * picture: the GM's. `onElsewhere`: a tap on the picture that is on no place in `pins` and no circle.
 */
export function TownMapPopup({ source, place, lines, pins, picked, circles, keyEye, mapEye, foot, onPlace, onElsewhere, onClose, onRetry }: {
  source: MapSource;
  /** The town's name, for a screen reader. */
  place: string;
  lines: readonly TownLine[];
  pins: readonly TownPin[];
  picked: string | null;
  circles: TownCircles;
  keyEye?: ReactNode;
  mapEye?: ReactNode;
  foot?: ReactNode;
  onPlace: (key: string) => void;
  onElsewhere?: () => void;
  onClose: () => void;
  onRetry: () => void;
}) {
  const onTap = (at: Point, map: MapViewState) => {
    const number = pinAt(pins, at, map.view, map.picture);
    const spots = circleSpots(circles.people, pins, map.view, map.picture, map.frame);
    const circle = circles.people.find((person) => person.id === circleAt(spots, at, number && pinPoint(number, map.view, map.picture)));
    if (circle && circles.mayPick(circle)) return circles.picks.toggle(circle.id);
    // Another's circle covers its own place's row on the map: the tap means that place.
    const pin = circle?.at ?? number?.key;
    if (pin) onPlace(pin);
    else onElsewhere?.();
  };
  return (
    <MapPopup
      source={source}
      place={place}
      headTools={keyEye}
     
      failedNote={null}
      onClose={onClose}
      onRetry={onRetry}
      town={{
        side: lines.length > 0 && <TownRows lines={lines} picked={picked} circles={circles} onPlace={(line) => onPlace(line.key)} />,
        corner: mapEye,
        foot,
        marks: (map) => <TownMarks map={map} pins={pins} picked={picked} circles={circles} />,
        onTap,
      }}
    />
  );
}

/** The list Places (M106 to M108), in the place of a map that is shut or that the pack does not have. */
export function TownPlacesSheet({ lines, picked, circles, eyeOf, note, foot, onPlace, onClose }: { lines: readonly TownLine[]; picked: string | null; circles: TownCircles; eyeOf?: (line: TownLine) => ReactNode; /** Over the rows. */ note?: ReactNode; foot?: ReactNode; onPlace: (line: TownLine) => void; onClose: () => void }) {
  return (
    <SheetScope.Provider value>
      <Dialog label="Places" firstRow={<h2 className="dialog__title">Places</h2>} onClose={onClose}>
        {note}
        <TownRows lines={lines} picked={picked} circles={circles} eyeOf={eyeOf} onPlace={onPlace} />
        {foot}
      </Dialog>
    </SheetScope.Provider>
  );
}

/** Moves characters to a place of the town, once at a time; a refusal is a pop-up from the button. Answers whether they went. */
export function useTownMover({ db, user, campaignId, picks, explain, onMoved }: { db: Db; user: CurrentUser; campaignId: string; picks: TownPicks; explain: Explain; onMoved?: () => void }) {
  const [moving, setMoving] = useState(false);
  const online = useOnline();
  const busy = useRef(false);
  const move = async (who: readonly TownPerson[], to: string, button: Element | null): Promise<boolean> => {
    if (busy.current) return false;
    if (!online) {
      explain(OFFLINE, '', button);
      return false;
    }
    busy.current = true;
    setMoving(true);
    const moved = await runCommand(registry, db, user, moveInTown, { campaignId, who: who.map(({ id, ownerUserId }) => ({ id, campaignId, ownerUserId })), to });
    busy.current = false;
    setMoving(false);
    if (!moved.ok) explain(moved.message, '', button);
    else {
      picks.clear();
      onMoved?.();
    }
    return moved.ok;
  };
  return { moving, move };
}

/** Move on, a player's: the foot of the map and of Places; at its left Suggest a place, where one may be sent (#2255). */
export function TownMoveOn({ moving, onTap, onSuggest = null }: { moving: boolean; onTap: (button: Element) => void; onSuggest?: (() => void) | null }) {
  return (
    <div className="dialog__actions">
      {onSuggest && (
        <button type="button" className="button-secondary" onClick={onSuggest}>
          {SUGGEST_A_PLACE}
        </button>
      )}
      <button type="button" className="button-primary" aria-busy={moving || undefined} onClick={(event) => onTap(event.currentTarget)}>
        <StepIcon name="travel" size={24} />
        Move on
      </button>
    </div>
  );
}

/**
 * The GM's row at the top of the page of a place in the town (M139; twn-65): a circle for each character elsewhere, and "Move
 * all here", or "Move 2 here" for those picked. Nobody elsewhere: no row. `quiet`: the page has another filled button.
 */
export function MoveHere({ elsewhere, circles, moving, quiet, onMove }: { elsewhere: readonly TownPerson[]; circles: TownCircles; moving: boolean; quiet: boolean; onMove: (who: readonly TownPerson[], button: Element) => void }) {
  if (elsewhere.length === 0) return null;
  const goers = goersOf(elsewhere, circles.picks.picked);
  const some = goers.some((person) => circles.mayPick(person) && circles.picks.picked.has(person.id));
  return (
    <div className="town-here">
      <span className="town-circles" role="group" aria-label="Elsewhere in the town">
        {elsewhere.map((person) => (
          <TownCircle key={person.id} circles={circles} person={person} />
        ))}
      </span>
      <button type="button" className={`${quiet ? 'button-secondary' : 'button-primary'} town-here__move`} aria-busy={moving || undefined} onClick={(event) => onMove(goers, event.currentTarget)}>
        <StepIcon name="travel" size={24} />
        {some ? `Move ${goers.length} here` : 'Move all here'}
      </button>
    </div>
  );
}

/**
 * The spots on a player's map while it stands open (`open`), read again with every line of the log, so that a place named
 * since has its spot, and one shut has none. A failed read keeps the last; none until the first answer (null). `unread`: that
 * one failed; reads again.
 */
export function useTownSpots(db: Db, campaignId: string, group: number, open: boolean, asPlayer?: string, stays: string | null = null): { spots: readonly TownPin[] | null; unread: (() => void) | null } {
  const logVersion = useLogVersion();
  const [spots, setSpots] = useState<readonly TownPin[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [tries, setTries] = useState(0);
  useEffect(() => {
    if (!open) return;
    let live = true;
    const answer = (read: readonly TownPin[] | null) => {
      if (!live) return;
      setFailed(read === null);
      if (read) setSpots(read);
    };
    void loadTownSpots(db, campaignId, group, asPlayer, stays).then(answer, () => answer(null));
    return () => {
      live = false;
    };
  }, [db, campaignId, group, open, asPlayer, stays, logVersion, tries]);
  const again = () => {
    setFailed(false);
    setTries((n) => n + 1);
  };
  return { spots: open ? spots : null, unread: open && failed && !spots ? again : null };
}
