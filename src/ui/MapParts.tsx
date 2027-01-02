// The map tile and the map pop-up (December dec-7 piece 5a; plan docs/plans/dec-7-linked-spots-screens.md, row 5;
// rulings mc-31, mc-32, mc-43, mc-43a, mc-44, mc-44a; mockup december/01, frames 2 to 6, M1 to M6, 14 and 14c).
// Pure parts: they take a picture's address and show it, and know nothing of packs, places or who may see what.
//
// The picture is the pack's own, exactly as printed (mc-32): never drawn over, tinted, restyled or cropped. It is
// moved and scaled as a whole by the view arithmetic in mapView.ts (fit, zoom about a point, drag, Fit to return).
//
// The map tile (scene-build SB2, #1669) is the picture alone; a tap opens the pop-up. It took the map card's place
// (mc-44, mc-44a), which left with the old Scene (#1693).
//
// The pop-up (mc-43, mc-43a; redrawn by scene-build SB5, #1676: page 97, 97-G38, 97-H8, no title since #1745): opens
// fitted; zoom and drag; Fit to return, marked when fitted, its tools over the picture's foot; the figure at the left of
// the two magnifiers; the mouse wheel zooms about the pointer, + and − zoom, the arrows move, 0 is Fit. While the
// picture is on its way, a still block; when it fails, one plain sentence and Try again. No tools under either.
// The GM's key (FX3-6, fx3-6): given one, the numbered places at the right of the picture (under it on a
// phone), the party's row marked, each a tap that reads its place ahead (#2387; mbm-1); the players' opener gives none.
// The GM's pins (#2389): a tap on a number of the picture means its place, as the key's row does. Nothing is drawn for
// them (mc-32); the key is the way there by the keyboard and for a screen reader.
// A town's map (#2250; TownMap.tsx) gives its own key with circles, marks over the picture, an eye on it, and a foot.
// The caller's rings (#2390; mbm-6; frames C1 and C2, approved 2026-12-28): over a player's map, a ring on each place
// the caller may suggest, each a button; a tap opens a small pop-up beside it. The one thing drawn over a picture.
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode, type RefObject, type PointerEvent as ReactPointerEvent, type TouchEvent as ReactTouchEvent } from 'react';
import {
  clampView,
  fitView,
  isFitted,
  mapKeyAction,
  pan,
  pinAt,
  pinPoint,
  PIN_TAP,
  wheelFactor,
  zoomAbout,
  zoomIn,
  zoomOut,
  zoomPercent,
  TAP_MAX_DISTANCE,
  type FitOptions,
  type Point,
  type Size,
  type View,
} from '../modules/expedition/mapView.ts';
import type { MapKeyRow } from '../modules/expedition/mapKey.ts';
import type { MapPin } from '../modules/library/packMaps.ts';
import { noFeetWords, stepFeet, typedFeet } from '../modules/expedition/squareFeet.ts';
import { useBlockedSheet } from './BlockedSheet.tsx';
import type { DrawnMap } from '../modules/expedition/drawnViews.ts';
import { Dialog, SHEET_PHONE, SheetScope } from './Dialog.tsx';
import { Icon } from './icons.tsx';
import { InfoButton, TypedStepper, WarningLine } from './parts.tsx';
import { InfoWords } from './InfoWords.tsx';
import { tappedButton } from './onScreen.ts';
import { tokenPx } from './useAnchored.ts';
import { whenMoved } from './useBeside.ts';
import { PlaceRow, PlaceRows } from './PlaceRows.tsx';
import './MapParts.css';

/** Behind the ⓘ on a picked file with no grid (frame 82-7's line; #1133 C-58, Francis 2026-12-19). */
export const PICTURE_ONLY_WORDS = 'It is a picture only. It shows as today’s map, with no squares, walls or marker.';

const NO_SIZE: Size = { width: 0, height: 0 };

/** Where the picture is: its address, or null while the caller is still fetching it; `failed` when that fetch failed. */
export interface MapSource {
  src: string | null;
  /** The picture's words for a screen reader ("The Drowned Harbour, the pack's map"). */
  alt: string;
  failed?: boolean;
  /** The app draws the level: there is no picture to wait for (#1864). The same object while nothing of it changes. */
  drawn?: DrawnMap | null;
}

type Load = 'loading' | 'ready' | 'failed';

/**
 * One map's view: the picture's and the frame's sizes as they're measured, and the view (Fit's until zoomed; Fit
 * again when zoomed back out to it). Fit follows the frame when it changes size; a zoomed view is kept and clamped.
 */
export function useMapView(options: FitOptions) {
  const [picture, setPicture] = useState<Size>(NO_SIZE);
  const [frame, setFrame] = useState<Size>(NO_SIZE);
  // null: fitted. Otherwise the view as last zoomed or moved.
  const [zoomed, setZoomed] = useState<View | null>(null);
  const enlarge = options.enlarge ?? false;
  const fit = fitView(picture, frame, { enlarge });
  const view = zoomed ? clampView(zoomed, picture, frame) : fit;
  const fitted = zoomed === null || isFitted(view, picture, frame, { enlarge });
  const keep = useCallback(
    (next: View) => setZoomed(isFitted(next, picture, frame, { enlarge }) ? null : next),
    [picture, frame, enlarge],
  );
  return {
    picture,
    setPicture,
    frame,
    setFrame,
    view,
    fitted,
    toFit: () => setZoomed(null),
    zoomIn: (about?: Point) => keep(zoomIn(view, picture, frame, about, { enlarge })),
    zoomOut: (about?: Point) => keep(zoomOut(view, picture, frame, about, { enlarge })),
    zoomBy: (factor: number, about: Point, from: View = view) => keep(zoomAbout(from, factor, about, picture, frame, { enlarge })),
    /** A view zoomed from another, without keeping it (a pinch then moves it with its middle). */
    zoomed: (from: View, factor: number, about: Point) => zoomAbout(from, factor, about, picture, frame, { enlarge }),
    moveBy: (dx: number, dy: number, from: View = view) => keep(pan(from, dx, dy, picture, frame)),
  };
}
export type MapViewState = ReturnType<typeof useMapView>;

/** The two magnifiers (mc-43): zoom out, then zoom in, square 44 px buttons with their icons. */
export function Magnifiers({ map }: { map: MapViewState }) {
  return (
    <>
      <button type="button" className="button-secondary map-tool" aria-label="Zoom out" onClick={() => map.zoomOut()}>
        <MagnifierIcon plus={false} />
      </button>
      <button type="button" className="button-secondary map-tool" aria-label="Zoom in" onClick={() => map.zoomIn()}>
        <MagnifierIcon plus />
      </button>
    </>
  );
}

/** A magnifying glass with a minus or a plus in its lens (the mockup's MAG): decorative, the button says what it does. */
function MagnifierIcon({ plus }: { plus: boolean }) {
  return (
    <svg className="icon" viewBox="0 0 24 24" width={24} height={24} fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      <circle cx="10.5" cy="10.5" r="6.5" />
      <path d="M15.5 15.5l4.5 4.5" />
      <path d={plus ? 'M8 10.5h5M10.5 8v5' : 'M8 10.5h5'} />
    </svg>
  );
}

/**
 * The picture in its frame: measured, placed by the view, moved by a drag or a pinch. The
 * wheel zooms about the pointer. `onTap`: a touch that was no drag and no pinch, where it was let go in the frame.
 */
function MapPicture({
  source,
  map,
  load,
  setLoad,
  attempt,
  onTap,
  lift = 0,
  over,
}: {
  source: MapSource;
  map: MapViewState;
  load: Load;
  setLoad: (load: Load) => void;
  attempt: number;
  onTap?: ((at: Point) => void) | undefined;
  /** How far up the picture is drawn, to stand clear of a sheet at the foot; the view itself stays. */
  lift?: number;
  /** Drawn over the picture, in the frame. */
  over?: ReactNode;
}) {
  const frameRef = useRef<HTMLDivElement | null>(null);
  const { setFrame, setPicture } = map;
  // The frame's size, now and whenever it changes.
  useLayoutEffect(() => {
    const el = frameRef.current;
    if (!el) return;
    const measure = () => setFrame({ width: el.clientWidth, height: el.clientHeight });
    measure();
    const watch = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null;
    watch?.observe(el);
    window.addEventListener('resize', measure);
    return () => {
      watch?.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [setFrame, load]);

  // The touches on the frame: where each started and is now; whether this one has become a drag.
  const touches = useRef(new Map<number, Point>());
  const gesture = useRef<{ start: Point; dragged: boolean; from: View; pinch: { distance: number; mid: Point } | null } | null>(null);
  /** The touch that ends now was a tap, and `onTap` has it. */
  const tapped = useRef(false);
  // The latest view and sizes, for the handlers that outlive a render (a drag's moves, the wheel, the keys).
  const latest = useRef(map);
  useLayoutEffect(() => {
    latest.current = map;
  });

  const local = (event: { clientX: number; clientY: number }): Point => {
    const box = frameRef.current?.getBoundingClientRect();
    return { x: event.clientX - (box?.left ?? 0), y: event.clientY - (box?.top ?? 0) };
  };

  const onPointerDown = (event: ReactPointerEvent<HTMLElement>) => {
    if (load !== 'ready' || (event.pointerType === 'mouse' && event.button !== 0)) return;
    tapped.current = false;
    const at = local(event);
    touches.current.set(event.pointerId, at);
    event.currentTarget.setPointerCapture?.(event.pointerId);
    if (touches.current.size === 1) {
      gesture.current = { start: at, dragged: false, from: latest.current.view, pinch: null };
    } else if (touches.current.size === 2 && gesture.current) {
      // Two fingers are always a pinch (14c): never a tap.
      const [a, b] = [...touches.current.values()] as [Point, Point];
      gesture.current = { ...gesture.current, dragged: true, from: latest.current.view, pinch: { distance: Math.hypot(b.x - a.x, b.y - a.y), mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } } };
    }
  };

  const onPointerMove = (event: ReactPointerEvent<HTMLElement>) => {
    const g = gesture.current;
    if (!g || !touches.current.has(event.pointerId)) return;
    const at = local(event);
    touches.current.set(event.pointerId, at);
    if (g.pinch && touches.current.size >= 2) {
      const [a, b] = [...touches.current.values()] as [Point, Point];
      const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      const distance = Math.hypot(b.x - a.x, b.y - a.y);
      const factor = g.pinch.distance > 0 ? distance / g.pinch.distance : 1;
      // Zoomed about where the pinch began, then moved with its middle.
      const m = latest.current;
      const scaled = m.zoomed(g.from, factor, g.pinch.mid);
      m.moveBy(mid.x - g.pinch.mid.x, mid.y - g.pinch.mid.y, scaled);
      return;
    }
    const dx = at.x - g.start.x;
    const dy = at.y - g.start.y;
    if (!g.dragged && Math.hypot(dx, dy) <= TAP_MAX_DISTANCE) return;
    g.dragged = true;
    latest.current.moveBy(dx, dy, g.from);
  };

  const onPointerEnd = (event: ReactPointerEvent<HTMLElement>) => {
    const g = gesture.current;
    touches.current.delete(event.pointerId);
    if (!g) return;
    if (touches.current.size > 0) {
      // A pinch lost a finger: the other carries on as a drag from here.
      const [rest] = [...touches.current.values()] as [Point];
      gesture.current = { start: rest, dragged: true, from: latest.current.view, pinch: null };
      return;
    }
    gesture.current = null;
    // A touch the system took over (pointercancel) is no tap.
    if (event.type !== 'pointerup' || g.dragged || !onTap) return;
    tapped.current = true;
    onTap(local(event));
  };
  // The browser's click comes after the finger is lifted, to what is under it by then: a sheet that the tap has opened
  // must not take it for a press of its button (#2390). The tap is taken already, so that click is not wanted.
  const onTouchEnd = (event: ReactTouchEvent<HTMLElement>) => {
    if (tapped.current && event.cancelable) event.preventDefault();
    tapped.current = false;
  };

  // The wheel zooms about the pointer. Not passive, so the
  // page itself doesn't scroll under it.
  useEffect(() => {
    const el = frameRef.current;
    if (!el || load !== 'ready') return;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      latest.current.zoomBy(wheelFactor(event.deltaY), local(event));
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [load]);

  const { view, picture } = map;
  const placed: CSSProperties = picture.width > 0 ? { width: picture.width, height: picture.height, transform: `translate(${view.x}px, ${view.y - lift}px) scale(${view.scale})` } : {};
  // The frame carries the picture's shape (4 by 3 until it's known), for the phone's keyed pop-up, where the frame takes the map's
  // fitted size and the key follows under it (77-C1); elsewhere the stylesheet lets it fill what the pop-up leaves.
  const shapeWords = picture.width > 0 ? `${picture.width} / ${picture.height}` : '4 / 3';
  const shape = { '--map-shape': shapeWords } as CSSProperties;

  const body =
    source.failed || load === 'failed' ? null : source.src === null ? null : (
      <img
        key={attempt}
        className="map-picture__img"
        src={source.src}
        alt={source.alt}
        draggable={false}
        style={placed}
        data-ready={load === 'ready' ? '' : undefined}
        onLoad={(event) => {
          const img = event.currentTarget;
          setPicture({ width: img.naturalWidth, height: img.naturalHeight });
          setLoad('ready');
        }}
        onError={() => setLoad('failed')}
      />
    );

  return (
    <div className="map-picture" style={shape} onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerEnd} onPointerCancel={onPointerEnd} onTouchEnd={onTouchEnd} ref={frameRef}>
      {body}
      {over}
    </div>
  );
}

/** The loading and failed frames (mockup december/01, frames 5 and 6), in place of the picture. */
export function MapWait({ load, onRetry, failedNote }: { load: 'loading' | 'failed'; onRetry: () => void; /** What still works without the picture; null where the page has no list of locations. */ failedNote: string | null }) {
  if (load === 'loading')
    return (
      <div className="map-wait" role="status" aria-busy="true">
        <span className="map-wait__block" aria-hidden="true" />
        <span className="map-wait__words">The picture is on its way.</span>
      </div>
    );
  return (
    <div className="map-wait" role="alert">
      <p className="map-wait__line">
        <WarningLine>The map’s picture couldn’t load.</WarningLine>
      </p>
      <button type="button" className="button-secondary" onClick={onRetry}>
        Try again
      </button>
      {failedNote !== null && <p className="map-wait__words">{failedNote}</p>}
    </div>
  );
}

/** The picture's load: loading until the picture has come (or the caller has none yet), ready, or failed. */
export function useLoad(source: MapSource, onRetry?: () => void) {
  const [load, setLoad] = useState<Load>('loading');
  const [attempt, setAttempt] = useState(0);
  // A new address starts loading again (set while drawing, so the old address's state never shows for the new one).
  const [loadedFor, setLoadedFor] = useState(source.src);
  if (loadedFor !== source.src) {
    setLoadedFor(source.src);
    setLoad('loading');
  }
  const shown: Load = source.failed ? 'failed' : source.drawn ? 'ready' : source.src === null ? 'loading' : load;
  const retry = () => {
    setLoad('loading');
    setAttempt((n) => n + 1);
    onRetry?.();
  };
  return { load, shown, setLoad, attempt, retry };
}

export const FAILED_NOTE = 'Everything else about the place still works: the locations are in the list.';

/**
 * The map tile (scene-build SB2; #1669; page 97, 97-G1, 97-U1, 97-H2): the picture alone, filling a raised tile and cut at
 * its edges, with no words and no tools. A tap opens the map whole, where its eye and its zoom are.
 * While the picture loads the part is busy, never the button: a busy button takes no tap (busyGuard.ts).
 */
export function MapTile({ source, onOpen, opens = 'show the map whole', onRetry, label = 'The map', failedNote = FAILED_NOTE, opensFailed = false }: { source: MapSource; onOpen: () => void; /** What a tap does, for a screen reader. */ opens?: string; onRetry?: () => void; label?: string; /** The failed picture's last line; null for none (the Player tab). */ failedNote?: string | null; /** The pop-up has more than the picture (a town's key, M119), so the tile opens it also when the picture failed. */ opensFailed?: boolean }) {
  const { shown, setLoad, attempt, retry } = useLoad(source, onRetry);
  return (
    <section className="map-tile" aria-label={label} aria-busy={shown === 'loading' || undefined}>
      {shown === 'failed' && opensFailed ? (
        <button type="button" className="tile-surface map-tile__open map-tile__open--failed" onClick={onOpen}>
          <WarningLine>The map’s picture couldn’t load.</WarningLine>
        </button>
      ) : shown === 'failed' ? (
        <MapWait load="failed" onRetry={retry} failedNote={failedNote} />
      ) : (
        <button type="button" className="tile-surface map-tile__open" aria-label={`${source.alt}: ${opens}`} onClick={onOpen}>
          {source.src !== null && <img key={attempt} className="map-tile__picture" src={source.src} alt="" draggable={false} data-ready={shown === 'ready' ? '' : undefined} onLoad={() => setLoad('ready')} onError={() => setLoad('failed')} />}
        </button>
      )}
    </section>
  );
}

/** What a town's map adds to the pop-up (#2250). It has no zoom tools: they would lie over a circle (M54); a pinch, the wheel and the keys zoom. */
export interface TownMapParts {
  /** The key, in the place of `mapKey`'s rows; nothing: the picture alone. */
  side: ReactNode;
  /** On the picture's top right corner: the eye of the map itself. */
  corner?: ReactNode;
  /** Under the picture and the key. */
  foot?: ReactNode;
  /** Over the picture, placed by its view. */
  marks: (map: MapViewState) => ReactNode;
  onTap: (at: Point, map: MapViewState) => void;
}

/**
 * The map pop-up (page 97, 97-G38, 97-H8): the picture whole in the Picture variant of the pop-up, fitted first, with no
 * title (#1745): `place` is in its spoken name; `headTools` beside the ✕ (the GM's eye); over the picture's foot the
 * figure, zoom out, zoom in and Fit. The wheel and the keys work while it's open. On a phone it is a sheet.
 * `mapKey` (the GM's, FX3-6): the key's rows beside the picture, each a tap with `onKey`; none, or an empty one, draws no key.
 * `preview` shows it in place (the gallery).
 */
export function MapPopup({
  source,
  place,
  headTools,
  mapKey,
  onKey,
  pins,
  town,
  rings = [],
  here = null,
  ringPopUp,
  onClose,
  onRetry,
  failedNote = FAILED_NOTE,
  preview = false,
}: {
  source: MapSource;
  /** Whose map: the place's name, for a screen reader. */
  place: string;
  headTools?: ReactNode;
  /** The GM's key (FX3-6): the numbered places, in the order to show them. The players' map passes none. */
  mapKey?: readonly MapKeyRow[];
  /** A row of the key, or a number on the picture, was tapped (#2387, #2389): its place's id in the pack. The caller closes the map. */
  onKey?: (entryId: string) => void;
  /** Where the numbers stand on the picture (#2389), the GM's. The players' map passes none. */
  pins?: readonly MapPin[] | undefined;
  town?: TownMapParts;
  /** The caller's rings (#2390), and what the pop-up of a tapped one holds; `shut` closes that pop-up alone. */
  rings?: readonly MapRing[];
  /** Where the party is, on the caller's map: an amber ring, no tap. */
  here?: Point | null;
  ringPopUp?: (ring: MapRing, shut: () => void) => ReactNode;
  onClose: () => void;
  onRetry?: () => void;
  failedNote?: string | null;
  preview?: boolean;
}) {
  const map = useMapView({});
  const rows = !!mapKey && mapKey.length > 0 && (
    <PlaceRows>
      {mapKey.map(({ entryId, ...row }, at) => (
        <PlaceRow key={`${row.number}:${at}`} {...row} {...(onKey && entryId !== undefined ? { onOpen: () => onKey(entryId) } : {})} />
      ))}
    </PlaceRows>
  );
  const side = town ? town.side : rows;
  const { shown, setLoad, attempt, retry } = useLoad(source, onRetry);
  // The latest view and sizes, for the handlers that outlive a render (a drag's moves, the wheel, the keys).
  const latest = useRef(map);
  useLayoutEffect(() => {
    latest.current = map;
  });

  const body = useRef<HTMLDivElement>(null);
  useMapKeys(latest, body, !preview && shown === 'ready');
  // The ring whose pop-up is open. It closes with its ring, when the place leaves the list.
  const [ringId, setRingId] = useState<string | null>(null);
  const [lift, setLift] = useState(0);
  const ringSize = ringSizeAt(map);
  const openRing = rings.find((ring) => ring.id === ringId);
  if (ringId !== null && !openRing) setRingId(null);
  const onTap = (at: Point) => {
    if (town) return town.onTap(at, map);
    const ring = pinAt(rings, at, map.view, map.picture, Math.max(PIN_TAP, ringSize));
    if (ring) return setRingId(ring.id);
    const pin = onKey && pins && pinAt(pins, at, map.view, map.picture);
    if (pin) onKey(pin.locationId);
  };

  return (
    <Dialog label="The map" over={place} firstRow={null} picture preview={preview} onClose={onClose} headAction={headTools}>
      <div ref={body} className={`map-popup__body map-popup__body--whole${side ? ' map-popup__body--keyed' : town ? ' map-popup__body--alone' : ''}`}>
        <div className="map-popup__stage">
          {shown === 'failed' ? (
            <MapWait load="failed" onRetry={retry} failedNote={failedNote} />
          ) : (
            <>
              <MapPicture source={source} map={map} load={shown} setLoad={setLoad} attempt={attempt} onTap={onTap} lift={openRing ? lift : 0} over={shown === 'ready' && (town ? town.marks(map) : <MapRings rings={rings} here={here} map={map} size={ringSize} lift={openRing ? lift : 0} openId={ringId} onOpen={setRingId} />)} />
              {shown === 'loading' && <MapWait load="loading" onRetry={retry} failedNote={failedNote} />}
              {shown === 'ready' && !town && (
                <div className="map-popup__over">
                  <MapZoom map={map} />
                </div>
              )}
            </>
          )}
          {town?.corner && <div className="map-popup__corner">{town.corner}</div>}
        </div>
        {side && (
          // Focusable, so the keyboard can scroll a long key (axe's scrollable-region-focusable).
          <section className="map-key" aria-label="Key" tabIndex={0}>
            {side}
          </section>
        )}
      </div>
      {town?.foot}
      {openRing && (
        <RingPopUp key={openRing.id} ring={openRing} stage={body} onLift={setLift} onClose={() => setRingId(null)}>
          {ringPopUp?.(openRing, () => setRingId(null))}
        </RingPopUp>
      )}
    </Dialog>
  );
}

/** A place the caller may tap on their map (#2390): its spot, as a percentage of the picture, and its words. */
export interface MapRing extends Point {
  id: string;
  /** The pop-up's title: the place's name, or "Unexplored". */
  name: string;
  /** What a screen reader says of the ring. */
  said: string;
}

/** A ring's size: its token on the fitted picture; it grows with the picture, as the number inside it does. */
const ringSizeAt = (map: MapViewState) => {
  const fitted = fitView(map.picture, map.frame, {}).scale;
  return tokenPx('--map-ring-size', 28) * (fitted > 0 ? Math.max(1, map.view.scale / fitted) : 1);
};

/**
 * The rings over the picture. Each is a button for the keyboard and a screen reader; a finger's or a mouse's tap is the
 * frame's to read (`onTap`), as it may be the start of a drag, so a click with a pointer's count is not taken twice.
 */
function MapRings({ rings, here, map, size, lift, openId, onOpen }: { rings: readonly MapRing[]; here: Point | null; map: MapViewState; size: number; lift: number; openId: string | null; onOpen: (id: string) => void }) {
  const placed = (spot: Point) => {
    const at = pinPoint(spot, map.view, map.picture);
    return { '--map-ring': `${size}px`, insetInlineStart: at.x, insetBlockStart: at.y - lift } as CSSProperties; // a custom property
  };
  const taps = rings.map((ring) => (
      <button
        key={ring.id}
        type="button"
        className="map-ring"
        data-ring={ring.id}
        data-open={ring.id === openId ? '' : undefined}
        aria-label={ring.said}
        style={placed(ring)}
        onClick={(event) => {
          if (event.detail === 0) onOpen(ring.id);
        }}
      />
  ));
  return (
    <>
      {here && <span className="map-ring map-ring--here" role="img" aria-label="The party is here" style={placed(here)} />}
      {taps}
    </>
  );
}

/**
 * The pop-up of a tapped ring: beside it, never over it (Dialog's "Beside"); on a phone a sheet at the foot, and
 * `onLift` says how far up the picture goes for the ring to stand over the sheet.
 */
function RingPopUp({ ring, stage, onLift, onClose, children }: { ring: MapRing; stage: RefObject<HTMLElement | null>; onLift: (px: number) => void; onClose: () => void; children: ReactNode }) {
  // The ring is on the page before its pop-up opens.
  const [spot] = useState(() => [...(stage.current?.querySelectorAll('.map-ring') ?? [])].find((el) => (el as HTMLElement).dataset.ring === ring.id)); // `.map-ring` is a button of MapRings
  const inside = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const card = inside.current?.closest('[role="dialog"]');
    if (!(card instanceof HTMLElement) || !spot) return;
    let lifted = 0;
    const measure = () => {
      const under = spot.getBoundingClientRect().bottom + lifted + tokenPx('--space-2', 8) - (window.innerHeight - card.offsetHeight);
      const next = window.innerWidth < SHEET_PHONE ? Math.max(0, Math.ceil(under)) : 0;
      if (next === lifted) return;
      lifted = next;
      onLift(next);
    };
    measure();
    const size = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null;
    size?.observe(card);
    const moved = whenMoved(spot, measure);
    return () => {
      size?.disconnect();
      moved();
      onLift(0);
    };
  }, [spot, onLift]);
  return (
    <SheetScope.Provider value>
      <Dialog label={ring.name} {...(spot ? { beside: spot } : {})} onClose={onClose}>
        <div ref={inside} className="map-ring__pop-up">
          {children}
        </div>
      </Dialog>
    </SheetScope.Provider>
  );
}

/** The pop-up's zoom (mc-43a): the figure, zoom out, zoom in, then Fit (pressed when fitted). The big map's foot too. */
export function MapZoom({ map }: { map: MapViewState }) {
  return (
    <div className="map-popup__zoom" role="group" aria-label="Zoom">
      <span className="map-popup__percent" aria-live="polite">
        {zoomPercent(map.view)}
      </span>
      <Magnifiers map={map} />
      <button type="button" className="button-secondary button-secondary--small" aria-pressed={map.fitted} onClick={map.toFit}>
        Fit
      </button>
    </div>
  );
}

/**
 * The keys (M5): + and − zoom about the middle, the arrows move, 0 is Fit, while `on`. Not while a field or the key has
 * them, nor while a pop-up over the map is open (#1793). Shared by the map pop-up and the big map (fix line 1 of the PR 972 review).
 */
export function useMapKeys(latest: { readonly current: ReturnType<typeof useMapView> }, frameRef: RefObject<HTMLElement | null>, on: boolean) {
  useEffect(() => {
    if (!on) return;
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) return;
      // In the key (FX3-6) the arrows scroll its rows, as in any list: the map keeps still.
      if (target?.closest?.('.map-key')) return;
      const top = [...document.querySelectorAll('[role="dialog"][aria-modal="true"]')].at(-1);
      if (top && !top.contains(frameRef.current)) return;
      const m = latest.current;
      const action = mapKeyAction(event.key, m.frame, { ctrl: event.ctrlKey, meta: event.metaKey, alt: event.altKey });
      if (!action) return;
      event.preventDefault();
      if (action.kind === 'in') m.zoomIn();
      else if (action.kind === 'out') m.zoomOut();
      else if (action.kind === 'fit') m.toFit();
      else m.moveBy(action.dx, action.dy);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [latest, frameRef, on]);
}

/**
 * The map wanted (dec-7 5m-2; mockup december/11, frames 2c and 4d): where the map will stand, one row as small as
 * "+ Picture": the map's title as the pack gives it, the file's name the pack asks for under it (so the GM finds the
 * right file), and "+ Map". While the file is sent the button gives way to one line. Pure: the caller picks the file.
 */
export function MapWanted({
  title,
  file,
  sending,
  onAdd,
  addLabel = '+ Map',
  sendingWords = 'Uploading the map…',
  packed = false,
  onChoose,
}: {
  title: string;
  file: string;
  sending: boolean;
  onAdd: () => void;
  /** "+ Map from the pack" when the pack brought the picture (B14 audit 6, Francis 2026-11-24). */
  addLabel?: string;
  /** "Fetching the pack's map…" while the pack's picture is tied with no tap (B14 audit 2, Francis 2026-11-24). */
  sendingWords?: string;
  /** The pack brought the picture (B14 re-audit New 2, Francis 2026-11-25): no file-name line (there is no file for the
   *  GM to find), and on a phone the button (or the fetching line) goes under the title. */
  packed?: boolean;
  /** After a failed fetch of the pack's picture (ruled 2026-11-25): a quiet "or choose a file…" under the retry, the
   *  usual file picker, so a damaged pack picture never leaves the GM stuck. */
  onChoose?: () => void;
}) {
  return (
    <div className={packed ? 'map-wanted map-wanted--packed' : 'map-wanted'}>
      <span>
        <b className="map-wanted__title">{title}</b>
        {!packed && <small className="map-wanted__file">{file}</small>}
      </span>
      <span className="map-wanted__actions">
        {sending ? (
          <p className="map-wanted__sending" role="status">
            {sendingWords}
          </p>
        ) : (
          // #1133 C-22 (Francis, 2026-12-19): the easel at the left of the words; "or choose a file" stays the retry's quiet
          // second way (fl-1), with no icon. With the icon the drawn words drop the "+" (as #1133 B, I1); the name a screen
          // reader says keeps it ("+ Map").
          <button type="button" className="button-secondary button-secondary--small" aria-label={addLabel} onClick={onAdd}>
            <Icon name="easel" size={20} />
            {addLabel.replace(/^\+ /, '')}
          </button>
        )}
        {!sending && onChoose && (
          <button type="button" className="button-quiet map-wanted__choose" onClick={onChoose}>
            or choose a file
          </button>
        )}
      </span>
    </div>
  );
}

/**
 * A level's map file (dungeon-maps DM1, P-10; frame 82-7, approved 2026-12-10, redrawn 17 Dec): where the level's map
 * stands while the pack names a VTT file the level hasn't kept a grid from. A tile: "This level's map file", ⓘ right after
 * the words (std-21) with the pack's file named behind it, and "Add the map file" across the tile, the easel at its left; while the
 * file is read and sent, one line in the button's place (finding 7 of the PR 972 review). `feet`: the row "Feet in one
 * square" (`SquareFeet`), on a level that keeps a map whose pack gives no size (#2429). `file` null: the app draws the
 * level and there is no file to add, so the tile holds `feet` alone (#1864).
 */
export function LevelFileTile({ file, sending, sendingWords = 'Adding the map…', feet, onAdd }: { file: string | null; sending: boolean; sendingWords?: string; feet?: ReactNode; onAdd: () => void }) {
  const [info, setInfo] = useState(false);
  if (file === null) return <div className="tile-surface level-file">{feet}</div>;
  return (
    <div className="tile-surface level-file">
      <span className="level-file__head">
        <b>This level’s map file</b>
        <InfoButton label="this level’s map file" onOpen={() => setInfo(true)} />
      </span>
      {feet}
      {sending ? (
        <p className="level-file__sending" role="status">
          {sendingWords}
        </p>
      ) : (
        <button type="button" className="button-secondary button-secondary--small level-file__add" onClick={onAdd}>
          <Icon name="easel" size={20} />
          Add the map file
        </button>
      )}
      {info && (
        <Dialog label="This level’s map file" onClose={() => setInfo(false)}>
          <p>The pack names {file}. Add it once from this device; it stays with the campaign.</p>
        </Dialog>
      )}
    </div>
  );
}

/** "Feet in one square" (tsr-34, #2429): the words in bold, then − [the box] +; on a phone the box stands under the words. */
export function SquareFeet({ value, onChange, onStep, onLeave }: { value: string; onChange: (text: string) => void; onStep: (by: 1 | -1) => void; onLeave?: () => void }) {
  return (
    <div className="square-feet" onBlur={onLeave && ((e) => e.currentTarget.contains(e.relatedTarget) || onLeave())}>
      <b className="square-feet__words">Feet in one square</b>
      <TypedStepper label="Feet in one square" value={value} onChange={onChange} onStep={onStep} />
    </div>
  );
}

/**
 * What a picked map file holds (frame 82-7, redrawn 17 Dec), before it is kept: over the title, the file's name. A file
 * with a grid: "What the file holds", ⓘ right after the title's words (std-21) with the note behind it, its lines, `SquareFeet` with an empty box
 * where the pack gives no size (`asksFeet`, #2429: "Use this map" without a number says why), then the foot:
 * "Pick another file" (refresh) and "Use this map" (the accent, a tick), with ✕. A picture with no grid: "This file has
 * no grid", its line behind an ⓘ (#1133 C-58), then "Pick another file" and "Use it as a picture" (the easel), no ✕ (as 82-7 draws it; Escape
 * and a tap outside still close it). A file that is left out because the app draws the level (#1866; 146-1, 146-2): why, in
 * bold, over its lines, then "Pick another file" alone.
 */
export function LevelFileFound({
  fileName,
  found,
  onPickAnother,
  onUse,
  onClose,
}: {
  fileName: string;
  found: { kind: 'map'; lines: readonly string[]; rooms: boolean; asksFeet: boolean } | { kind: 'leftOut'; lines: readonly string[]; why: string } | { kind: 'picture' };
  onPickAnother: () => void;
  /** `feet`: what the GM typed; null where the pack gives the size, and for a picture. */
  onUse: (feet: number | null) => void;
  onClose: () => void;
}) {
  const [info, setInfo] = useState(false);
  const [feet, setFeet] = useState('');
  const blocked = useBlockedSheet();
  const pickAnother = (
    <button type="button" className="button-secondary" onClick={onPickAnother}>
      <Icon name="refresh" size={20} />
      Pick another file
    </button>
  );
  if (found.kind === 'picture')
    return (
      <Dialog label="This file has no grid" over={fileName} onClose={onClose} noClose>
        {/* #1133 C-58 (Francis, 2026-12-19): the line behind an ⓘ, in the place the map's own ⓘ stands. */}
        <span className="level-file__info">
          <InfoWords title="Use it as a picture" words={PICTURE_ONLY_WORDS} />
        </span>
        <div className="dialog__actions">
          {pickAnother}
          <button type="button" className="button-secondary" onClick={() => onUse(null)}>
            <Icon name="easel" size={20} />
            Use it as a picture
          </button>
        </div>
      </Dialog>
    );
  const lines = (
    <ul className="level-file__found">
      {found.lines.map((line) => (
        <li key={line}>{line}</li>
      ))}
    </ul>
  );
  if (found.kind === 'leftOut')
    return (
      <Dialog label="What the file holds" over={fileName} onClose={onClose}>
        <p className="level-file__why">{found.why}</p>
        {lines}
        <div className="dialog__actions">{pickAnother}</div>
      </Dialog>
    );
  const step = (by: 1 | -1) => {
    const next = stepFeet(feet, by);
    if ('limit' in next) blocked.explain(next.limit, '', tappedButton());
    else setFeet(String(next.feet));
  };
  const use = (button: Element) => {
    const typed = found.asksFeet ? typedFeet(feet) : null;
    if (!found.asksFeet || typed !== null) return onUse(typed);
    const { title, why } = noFeetWords(feet);
    blocked.explain(title, why, button);
  };
  return (
    <Dialog label="What the file holds" over={fileName} onClose={onClose} titleMark={<InfoButton label="what happens next" onOpen={() => setInfo(true)} />}>
      {lines}
      {found.asksFeet && <SquareFeet value={feet} onChange={setFeet} onStep={step} />}
      <div className="dialog__actions">
        {pickAnother}
        <button type="button" className="button-primary" onClick={(e) => use(e.currentTarget)}>
          <Icon name="check-mark" size={20} />
          Use this map
        </button>
      </div>
      {blocked.sheet}
      {info && (
        <Dialog label="What happens next" onClose={() => setInfo(false)}>
          <p>
            {found.rooms ? 'The pack’s room numbers sit on the map’s squares. ' : ''}Nothing reaches players until the party explores or you reveal.
          </p>
        </Dialog>
      )}
    </Dialog>
  );
}
