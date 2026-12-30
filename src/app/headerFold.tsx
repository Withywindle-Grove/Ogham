// The GM's header folds and comes back (FB-6, #1372; ff-4 to ff-6; F-082; page 94, frames 94-3, 94-4 and 94-P2, approved
// 2026-12-18; on the new Scene's header, #1670). On the GM's Scene only:
//   - at the top of the page: the Scene's header (TopRow's `scene`);
//   - scrolling down past the page's first tiles, it turns into a slim strip: ≡, the turn ("Dungeon, turn 1"; "Turn 1" on
//     a phone) in the diagram's place, Next turn before the "!" (94-4, 94-P2), as the Move on tile that holds it scrolls
//     away. The campaign's name stays in the title's accessible name (ff-5);
//   - scrolling up about 150 px brings the header back, Next turn still before the "!" (ff-4); scrolling down folds it again. A phone shows the strip only,
//     until the top (ff-5);
//   - a new alert or notice brings the header back with the lit "!", and never opens a pop-up (94-6; page 92 ⚑5).
// The band that came back over the page (94-5) went with the band: the header itself comes back.
// The rules are `foldOnScroll` and `foldOnAlert` (headerFoldRules.ts); the host (`useHeaderFold`) reads the scroll, and
// SceneTime draws the turn and its Next turn into the slots the top row leaves for them (portals), so one Scene owns them.
//   - folding when idle (ff-6; FB-14, #1412): with the GM's switch on (This device, idleFold.ts), a minute with no tap,
//     scroll or key folds the header that came back to the strip (`foldOnIdle`); any of them starts the minute again.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useWaitingPopUps } from './sceneWaiting.tsx';
import { FOLD_START, foldOnAlert, foldOnIdle, foldOnScroll, IDLE_AFTER_MS, newArrived, type FoldMode, type FoldState } from './headerFoldRules.ts';

export interface HeaderFold {
  mode: FoldMode;
  phone: boolean;
  /** The page's first tiles, whose bottom says when the page has scrolled past them (GmScenePage, or SceneTime's own row). */
  setFirst: (el: HTMLElement | null) => void;
  /** The slots the top row leaves while folded: the turn's words, Next turn. */
  turnSlot: HTMLElement | null;
  nextSlot: HTMLElement | null;
  setTurnSlot: (el: HTMLElement | null) => void;
  setNextSlot: (el: HTMLElement | null) => void;
  alert: () => void;
}

/** The header's parts that go as it folds. */
const HEADER_PARTS = '.top-row__words, .top-row__diagram, .top-row__scene-menu';

const HeaderFoldContext = createContext<HeaderFold | null>(null);

export function HeaderFoldProvider({ fold, children }: { fold: HeaderFold; children: ReactNode }) {
  return <HeaderFoldContext.Provider value={fold}>{children}</HeaderFoldContext.Provider>;
}

/** The fold, inside the GM's campaign screen; null elsewhere (a player's screens, the gallery). */
export function useHeaderFoldSlots(): HeaderFold | null {
  return useContext(HeaderFoldContext);
}

/**
 * The host, on the GM's campaign screen: `on` while Scene shows; `phone` where the phone's row stands (no Menu bar);
 * `idle` the GM's "Fold the header when idle" switch (FB-14).
 */
export function useHeaderFold(on: boolean, phone: boolean, idle = false): HeaderFold {
  const [mode, setMode] = useState<FoldMode>('top');
  const state = useRef<FoldState>(FOLD_START);
  const [first, setFirst] = useState<HTMLElement | null>(null);
  const [turnSlot, setTurnSlot] = useState<HTMLElement | null>(null);
  const [nextSlot, setNextSlot] = useState<HTMLElement | null>(null);
  // The whole header's height, kept while the strip shows: a phone's strip is a line shorter (97-H1), and measured
  // against itself it would turn back at once.
  const whole = useRef(0);
  // The focus stood in the header's own parts as it folded.
  const lost = useRef(false);
  const apply = useCallback((next: FoldState) => {
    if (next.mode === 'strip' && state.current.mode !== 'strip') lost.current = document.activeElement?.closest(HEADER_PARTS) != null;
    state.current = next;
    setMode(next.mode);
  }, []);
  useEffect(() => {
    if (!on || !first) return;
    let frame = 0;
    const read = () => {
      frame = 0;
      // An open ⋯ holds the header: it would go from under the finger.
      if (document.querySelector('.top-row__scene-menu [aria-expanded="true"]')) return;
      if (state.current.mode !== 'strip') whole.current = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--top-row-h')) || 0;
      // Never past them at the very top, nor where nothing is laid out (tiles with no height: a test's page).
      const box = first.getBoundingClientRect();
      apply(foldOnScroll(state.current, window.scrollY, window.scrollY > 0 && box.height > 0 && box.bottom <= whole.current, phone));
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(read);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    return () => {
      window.removeEventListener('scroll', onScroll);
      if (frame) cancelAnimationFrame(frame);
      // Leaving Scene, or its tiles going, starts again at the top.
      state.current = FOLD_START;
      setMode('top');
    };
  }, [on, first, phone, apply]);
  // Folding when idle (FB-14, ff-6): while the header is back, a minute with no tap, scroll or key folds it
  // to the strip; each of them starts the minute again. Its own listeners: the scroll's reading above is unchanged.
  useEffect(() => {
    if (!on || !idle || phone || mode !== 'band') return;
    let timer = window.setTimeout(() => apply(foldOnIdle(state.current)), IDLE_AFTER_MS);
    // A scroll counts only when the page moved: WebKit can send a scroll event with the page still (seen on Linux, after
    // the test clock jumps), and that is not the GM scrolling.
    let y = window.scrollY;
    const again = (event: Event) => {
      if (event.type === 'scroll') {
        if (window.scrollY === y) return;
        y = window.scrollY;
      }
      window.clearTimeout(timer);
      timer = window.setTimeout(() => apply(foldOnIdle(state.current)), IDLE_AFTER_MS);
    };
    const events = ['pointerdown', 'keydown', 'scroll', 'wheel'] as const;
    events.forEach((name) => window.addEventListener(name, again, { passive: true, capture: true }));
    return () => {
      window.clearTimeout(timer);
      events.forEach((name) => window.removeEventListener(name, again, { capture: true }));
    };
  }, [on, idle, phone, mode, apply]);
  // Keep the focus sane: a header folding away with the focus in it hands the focus to the strip's Next turn, else ≡.
  useEffect(() => {
    if (mode !== 'strip') lost.current = false;
    // The strip's slot is known a moment after the strip: wait for it, so Next turn takes the focus and not ≡.
    if (!lost.current || !nextSlot) return;
    lost.current = false;
    const to = nextSlot.querySelector('button') ?? document.querySelector<HTMLElement>('.top-row .top-row__menu');
    to?.focus({ preventScroll: true });
  }, [mode, nextSlot]);
  const alert = useCallback(() => apply(foldOnAlert(state.current, phone)), [apply, phone]);
  const shown: FoldMode = on ? mode : 'top';
  return useMemo(
    () => ({ mode: shown, phone, setFirst, turnSlot, nextSlot, setTurnSlot, setNextSlot, alert }),
    [shown, phone, turnSlot, nextSlot, alert],
  );
}

/** Watches what waits (under its provider): a new item, urgent or slow, brings the folded header back (94-6); it opens nothing. */
export function HeaderFoldAlerts({ fold }: { fold: Pick<HeaderFold, 'alert'> }) {
  const waiting = useWaitingPopUps();
  const seen = useRef<ReadonlySet<string> | null>(null);
  const key = (waiting?.all ?? []).map((i) => i.id).join('\n');
  const { alert } = fold;
  useEffect(() => {
    const now = key ? key.split('\n') : [];
    if (newArrived(seen.current, now)) alert();
    seen.current = new Set(now);
  }, [key, alert]);
  return null;
}

/** What the header puts in the top row past the first tiles (TopRow's `fold`): Next turn, and the strip's title while it is folded. */
export interface FoldParts {
  title?: ReactNode;
  next: ReactNode;
}

/** The fold's parts for the top row, or none at the top, where the Move on tile holds the step. `name`: the campaign's, the strip's spoken name. */
export function foldParts(fold: HeaderFold, name: string): FoldParts | undefined {
  if (fold.mode === 'top') return undefined;
  const next = <span ref={fold.setNextSlot} className="top-row__fold-next" />;
  // The header is back over a page whose tiles have scrolled away: the step stays in reach (ff-4).
  if (fold.mode === 'band') return { next };
  return {
    title: (
      <>
        <span className="visually-hidden">{`${name}, `}</span>
        <span ref={fold.setTurnSlot} className="top-row__fold-turn" />
      </>
    ),
    next,
  };
}
