// The GM's notices on the Scene (scene-build SB2, "GM notices"; #1670; page 97, 97-G39, approved 2026-12-21): one short
// glowing tile each above the place's card, first of all on a phone. A tap on the line or ✕ closes it. The page draws
// them (`GmNoticeTiles`); what each says and what closing it does is its own ticket's, which puts a `GmNoticeSource`
// anywhere on the GM's campaign screen. While one shows, the Encounter tile and the weather's do not glow
// (`useGmNoticeShows`: one glow at a time).
import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { SetIconName } from '../ui/iconSet.ts';
import { Icon } from '../ui/icons.tsx';
import '../ui/RaisedTile.css';
import './PlayersNotices.css';

export interface GmNotice {
  /** Its own name, the same for as long as it says the same thing. */
  id: string;
  icon: SetIconName;
  /** The whole line, a short sentence: "Party will travel to the fish market." */
  words: string;
  onClose: () => void;
}

type Put = (source: string, notices: readonly GmNotice[] | null) => void;

// Two contexts: a source needs the way in alone, which never changes, so putting a notice draws no source again.
const PutContext = createContext<Put | null>(null);
const NoticesContext = createContext<readonly GmNotice[]>([]);

export function GmNoticesProvider({ children }: { children: ReactNode }) {
  const [sources, setSources] = useState<ReadonlyMap<string, readonly GmNotice[]>>(new Map());
  const put = useCallback<Put>(
    (source, notices) =>
      setSources((was) => {
        if (!notices && !was.has(source)) return was;
        const next = new Map(was);
        if (notices) next.set(source, notices);
        else next.delete(source);
        return next;
      }),
    [],
  );
  const notices = useMemo(() => [...sources.values()].flat(), [sources]);
  return (
    <PutContext.Provider value={put}>
      <NoticesContext.Provider value={notices}>{children}</NoticesContext.Provider>
    </PutContext.Provider>
  );
}

/** What one part of the app says now; none when it goes. Its words decide whether they changed: a close is read at the tap. */
export function GmNoticeSource({ source, notices }: { source: string; notices: readonly GmNotice[] }): null {
  const put = useContext(PutContext);
  const latest = useRef(notices);
  useLayoutEffect(() => {
    latest.current = notices;
  });
  const key = JSON.stringify(notices.map(({ id, icon, words }) => ({ id, icon, words })));
  useEffect(() => {
    const said = JSON.parse(key) as Omit<GmNotice, 'onClose'>[];
    put?.(source, said.length === 0 ? null : said.map((n) => ({ ...n, onClose: () => latest.current.find((now) => now.id === n.id)?.onClose() })));
  }, [put, source, key]);
  useEffect(() => () => put?.(source, null), [put, source]);
  return null;
}

/** A notice shows now, so no tile glows beside it. */
export const useGmNoticeShows = (): boolean => useContext(NoticesContext).length > 0;

/** One notice (97-G39). */
export function GmNoticeTile({ notice, onClose }: { notice: GmNotice; onClose: () => void }) {
  return (
    <div className="notice-tile notice-tile--line raised-tile--glowing" role="group" aria-label={notice.words}>
      {/* The whole line closes too, for a thumb; ✕ is its one stop for the Tab key and a screen reader. */}
      <div className="notice-tile__open" onClick={onClose}>
        <span className="notice-mark" aria-hidden="true">
          <Icon name={notice.icon} size={32} />
        </span>
        <span className="notice-tile__title">{notice.words}</span>
      </div>
      <button type="button" className="close-button notice-tile__away" aria-label={`Close: ${notice.words}`} onClick={onClose}>
        <span aria-hidden="true">✕</span>
      </button>
    </div>
  );
}

/**
 * The tiles, in the GM's page. The box stays with no tile in it, without room, so a notice that arrives is announced.
 * When one goes, focus moves to the next one's ✕, else to the page's first tile.
 */
export function GmNoticeTiles() {
  const notices = useContext(NoticesContext);
  const box = useRef<HTMLDivElement>(null);
  const left = useRef(false);
  const { length } = notices;
  useLayoutEffect(() => {
    if (!left.current) return;
    left.current = false;
    const at = document.activeElement;
    if (at && at !== document.body) return;
    const next = box.current?.querySelector<HTMLElement>('.notice-tile__away') ?? box.current?.closest('.scene-page')?.querySelector<HTMLElement>('.raised-tile');
    next?.focus({ preventScroll: true });
  }, [length]);
  return (
    <div ref={box} className="players-notices" aria-live="polite" aria-relevant="additions">
      {notices.map((notice) => (
        <GmNoticeTile
          key={notice.id}
          notice={notice}
          onClose={() => {
            left.current = true;
            notice.onClose();
          }}
        />
      ))}
    </div>
  );
}
