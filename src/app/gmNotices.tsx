// The GM's notices on the Scene (scene-build SB2, "GM notices"; #1670; page 97, 97-G39, approved 2026-12-21): one short
// glowing tile each above the place's card, first of all on a phone. The page draws them (`GmNoticeTiles`); what each says
// and does is its own ticket's, which puts a `GmNoticeSource` inside its group's page (a split party's notices are that
// group's). While one shows, the Encounter tile and the weather's do not glow (`useGmNoticeShows`: one glow at a time).
import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import type { SetIconName } from '../ui/iconSet.ts';
import { Icon, type IconName } from '../ui/icons.tsx';
import '../ui/RaisedTile.css';
import './PlayersNotices.css';

export interface GmNotice {
  /** Its own name within its source, the same for as long as it says the same thing. */
  id: string;
  icon: IconName | SetIconName;
  /** The whole line, a short sentence: "Party will travel to the fish market." */
  words: string;
  /** ✕. Left out, the tile has none (a running vote: 97-G52). */
  onClose?: () => void;
  /** What ✕ is called where it does more than close the line ("Stop the timer"). */
  closeWords?: string;
  /** The line's tap where it is not ✕'s (a suggestion the tap starts). `null`: the line is no tap (a running timer). */
  onTap?: (() => void) | null;
  /** Beside the words, before ✕: a timer's time and its pause (97-G50). */
  side?: ReactNode;
  /** Under the line: a night's rule and its buttons (97-G95). */
  below?: ReactNode;
}

/** Which tile stands first, by its source; one not named here comes after these. SB2's own order. */
const ORDER = ['rest', 'vote', 'suggestion', 'timer', 'night', 'switch'];

/** What each notice's icon is about (std-24, std-33), as on the tiles; a coin whose metal is not told is muted. */
const MEANING: Partial<Record<GmNotice['icon'], 'people' | 'time' | 'land' | 'goods' | 'muted'>> = {
  'night-sleep': 'time',
  hourglass: 'time',
  stopwatch: 'time',
  vote: 'people',
  players: 'people',
  'scroll-quill': 'people',
  'leather-boot': 'land',
  knapsack: 'goods',
  'two-coins': 'muted',
};

/** What a tile draws. Its acts are read at the tap, and its parts are the source's own, drawn into the tile's places. */
interface Shown extends Pick<GmNotice, 'id' | 'icon' | 'words' | 'closeWords'> {
  key: string;
  close: boolean;
  /** The line's tap: ✕'s, its own, or none. */
  tap: 'close' | 'own' | null;
  side: boolean;
  below: boolean;
  act: (which: 'onClose' | 'onTap') => void;
}

interface Way {
  put: (source: string, notices: readonly Shown[] | null) => void;
  place: (key: string, el: HTMLElement | null) => void;
}

// Three contexts: a source needs the way in, which never changes, and the places of its parts; the page the notices.
const WayContext = createContext<Way | null>(null);
const PlacesContext = createContext<ReadonlyMap<string, HTMLElement>>(new Map());
const NoticesContext = createContext<readonly Shown[]>([]);

/** The map with `key` set, or gone; the same map where nothing changes. */
function withKey<T>(was: ReadonlyMap<string, T>, key: string, value: T | null): ReadonlyMap<string, T> {
  if (value === null ? !was.has(key) : was.get(key) === value) return was;
  const next = new Map(was);
  if (value === null) next.delete(key);
  else next.set(key, value);
  return next;
}

export function GmNoticesProvider({ children }: { children: ReactNode }) {
  const [sources, setSources] = useState<ReadonlyMap<string, readonly Shown[]>>(new Map());
  const [places, setPlaces] = useState<ReadonlyMap<string, HTMLElement>>(new Map());
  const way = useMemo<Way>(
    () => ({ put: (source, notices) => setSources((was) => withKey(was, source, notices)), place: (key, el) => setPlaces((was) => withKey(was, key, el)) }),
    [],
  );
  const notices = useMemo(() => {
    const at = (source: string) => (ORDER.includes(source) ? ORDER.indexOf(source) : ORDER.length);
    return [...sources].sort(([a], [b]) => at(a) - at(b)).flatMap(([, own]) => own);
  }, [sources]);
  return (
    <WayContext.Provider value={way}>
      <PlacesContext.Provider value={places}>
        <NoticesContext.Provider value={notices}>{children}</NoticesContext.Provider>
      </PlacesContext.Provider>
    </WayContext.Provider>
  );
}

/** What one part of the app says now; none when it goes. */
export function GmNoticeSource({ source, notices }: { source: string; notices: readonly GmNotice[] }) {
  const way = useContext(WayContext);
  const places = useContext(PlacesContext);
  const latest = useRef(notices);
  useLayoutEffect(() => {
    latest.current = notices;
  });
  const drawn = JSON.stringify(
    notices.map(({ id, icon, words, onClose, closeWords, onTap, side, below }) => ({
      ...{ id, icon, words, closeWords, key: `${source}/${id}`, close: onClose !== undefined },
      ...{ tap: onTap ? 'own' : onTap === undefined && onClose ? 'close' : null, side: side != null, below: below != null },
    })),
  );
  useEffect(() => {
    const said = JSON.parse(drawn) as Omit<Shown, 'act'>[];
    way?.put(source, said.length === 0 ? null : said.map((n) => ({ ...n, act: (which) => latest.current.find((now) => now.id === n.id)?.[which]?.() })));
  }, [way, source, drawn]);
  useEffect(() => () => way?.put(source, null), [way, source]);
  return notices.flatMap(({ id, side, below }) =>
    Object.entries({ side, below }).map(([part, what]) => {
      const key = `${source}/${id}/${part}`;
      const el = places.get(key);
      return el && what != null ? createPortal(what, el, key) : null;
    }),
  );
}

/** A notice shows now, so no tile glows beside it. */
export const useGmNoticeShows = (): boolean => useContext(NoticesContext).length > 0;

/** One notice (97-G39). `side` and `below`: the places of its source's own parts. */
export function GmNoticeTile({ icon, words, tap, onTap, onClose, closeWords = `Close: ${words}`, side, below }: Pick<GmNotice, 'icon' | 'words' | 'closeWords' | 'side' | 'below'> & { tap: Shown['tap']; onTap: () => void; onClose?: () => void }) {
  const line = (
    <>
      <span className={`notice-mark${MEANING[icon] ? ` notice-mark--${MEANING[icon]}` : ''}`} aria-hidden="true">
        <Icon name={icon} size={32} />
      </span>
      <span className="notice-tile__title">{words}</span>
    </>
  );
  return (
    <div className="notice-tile notice-tile--line notice-tile--gm raised-tile--glowing" role="group" aria-label={words}>
      {tap === 'own' ? (
        <button type="button" className="notice-tile__open" onClick={onTap}>
          {line}
        </button>
      ) : (
        // ✕'s tap over the whole line, for a thumb; ✕ is its one stop for the Tab key and a screen reader.
        <div className={`notice-tile__open${tap ? '' : ' notice-tile__open--still'}`} onClick={tap ? onTap : undefined}>
          {line}
        </div>
      )}
      {side}
      {onClose && (
        <button type="button" className="close-button notice-tile__away" aria-label={closeWords} onClick={onClose}>
          <span aria-hidden="true">✕</span>
        </button>
      )}
      {below}
    </div>
  );
}

/** A place in a tile its source draws a part into. */
function PartPlace({ name, part }: { name: string; part: 'side' | 'below' }) {
  const place = useContext(WayContext)?.place;
  const key = `${name}/${part}`;
  const ref = useCallback((el: HTMLElement | null) => place?.(key, el), [place, key]);
  return <div ref={ref} className={`notice-tile__${part}`} />;
}

/**
 * The tiles, in the GM's page. The box stays with no tile in it, without room, so a notice that arrives is announced.
 * When one closes, focus moves to the next one's ✕, else to the page's first tile.
 */
export function GmNoticeTiles() {
  const notices = useContext(NoticesContext);
  const box = useRef<HTMLDivElement>(null);
  /** The notice last tapped away; its source may still keep it (a refusal), and then nothing moves. */
  const left = useRef<string | null>(null);
  useLayoutEffect(() => {
    if (left.current === null || notices.some((n) => n.key === left.current)) return;
    left.current = null;
    const at = document.activeElement;
    if (at && at !== document.body) return;
    const next = box.current?.querySelector<HTMLElement>('.notice-tile__away') ?? box.current?.closest('.scene-page, .town-page')?.querySelector<HTMLElement>('.raised-tile');
    next?.focus({ preventScroll: true });
  }, [notices]);
  function tapped(notice: Shown, which: 'onClose' | 'onTap') {
    left.current = notice.key;
    notice.act(which);
  }
  return (
    <div ref={box} className="players-notices" aria-live="polite" aria-relevant="additions">
      {notices.map((n) => (
        <GmNoticeTile
          key={n.key}
          icon={n.icon}
          words={n.words}
          closeWords={n.closeWords}
          tap={n.tap}
          onTap={() => tapped(n, n.tap === 'own' ? 'onTap' : 'onClose')}
          onClose={n.close ? () => tapped(n, 'onClose') : undefined}
          side={n.side && <PartPlace name={n.key} part="side" />}
          below={n.below && <PartPlace name={n.key} part="below" />}
        />
      ))}
    </div>
  );
}
