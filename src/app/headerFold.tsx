// The GM's header folds and comes back (FB-6, #1372; ff-4 to ff-6; F-082; page 94, frames 94-3 to 94-6 and 94-P2,
// approved 2026-12-18). On the GM's Scene only, where the session band is:
//   - at the top of the page, as built: the Menu bar, then the band in the page (94-3);
//   - scrolling down past the band, the Menu bar turns into a slim strip: ≡, the turn ("Dungeon, turn 1"; "Turn 1" on a
//     phone) in the title's place, Next turn before the "!", then ✉ (94-4, 94-P2). The campaign's name stays in the
//     title's accessible name (ff-5);
//   - scrolling up about 150 px brings the band back over the page, folded, with a soft shadow, and the Menu bar as at
//     the top (94-5); scrolling down folds it again. A phone shows the strip only (ff-5);
//   - a new alert or notice brings the band back with the lit "!", and never opens a pop-up (94-6; page 92 ⚑5).
// The rules are `foldOnScroll` and `foldOnAlert` (headerFoldRules.ts); the host (`useHeaderFold`) reads the scroll, and
// SceneTime draws the turn, its Next turn and the band into the slots the Menu bar leaves for them (portals), so one
// Scene owns them all.
//   - folding when idle (ff-6; FB-14, #1412): with the GM's switch on (This device, idleFold.ts), a minute with no tap,
//     scroll or key folds the band back over the page to the strip (`foldOnIdle`); any of them starts the minute again.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useWaitingPopUps } from './sceneWaiting.tsx';
import { FOLD_START, foldOnAlert, foldOnIdle, foldOnScroll, IDLE_AFTER_MS, newArrived, type FoldMode, type FoldState } from './headerFoldRules.ts';

export interface HeaderFold {
  mode: FoldMode;
  phone: boolean;
  /** The page's band, whose bottom says when the page has scrolled past it (SceneTime registers it). */
  setBand: (el: HTMLElement | null) => void;
  /** The slots the Menu bar leaves while folded: the turn's words, Next turn, the band over the page. */
  turnSlot: HTMLElement | null;
  nextSlot: HTMLElement | null;
  bandSlot: HTMLElement | null;
  setTurnSlot: (el: HTMLElement | null) => void;
  setNextSlot: (el: HTMLElement | null) => void;
  setBandSlot: (el: HTMLElement | null) => void;
  alert: () => void;
  /** The band's "Show the top": back to the top of the page, where the band is whole. */
  toTop: () => void;
}

const HeaderFoldContext = createContext<HeaderFold | null>(null);

export function HeaderFoldProvider({ fold, children }: { fold: HeaderFold; children: ReactNode }) {
  return <HeaderFoldContext.Provider value={fold}>{children}</HeaderFoldContext.Provider>;
}

/** The fold, inside the GM's campaign screen; null elsewhere (a player's screens, the gallery). */
export function useHeaderFoldSlots(): HeaderFold | null {
  return useContext(HeaderFoldContext);
}

function reducedMotion(): boolean {
  return typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * The host, on the GM's campaign screen: `on` while Scene shows; `phone` where the phone's row stands (no Menu bar);
 * `idle` the GM's "Fold the header when idle" switch (FB-14).
 */
export function useHeaderFold(on: boolean, phone: boolean, idle = false): HeaderFold {
  const [mode, setMode] = useState<FoldMode>('top');
  const state = useRef<FoldState>(FOLD_START);
  const [band, setBand] = useState<HTMLElement | null>(null);
  const [turnSlot, setTurnSlot] = useState<HTMLElement | null>(null);
  const [nextSlot, setNextSlot] = useState<HTMLElement | null>(null);
  const [bandSlot, setBandSlot] = useState<HTMLElement | null>(null);
  const apply = useCallback((next: FoldState) => {
    state.current = next;
    setMode(next.mode);
  }, []);
  useEffect(() => {
    if (!on || !band) return;
    let frame = 0;
    const read = () => {
      frame = 0;
      const top = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--top-row-h')) || 0;
      // Never past it at the very top, nor where nothing is laid out (a band with no height: a test's page).
      const box = band.getBoundingClientRect();
      apply(foldOnScroll(state.current, window.scrollY, window.scrollY > 0 && box.height > 0 && box.bottom <= top, phone));
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(read);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    return () => {
      window.removeEventListener('scroll', onScroll);
      if (frame) cancelAnimationFrame(frame);
      // Leaving Scene, or its band going, starts again at the top.
      state.current = FOLD_START;
      setMode('top');
    };
  }, [on, band, phone, apply]);
  // Folding when idle (FB-14, ff-6): while the band is back over the page, a minute with no tap, scroll or key folds it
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
  // Keep the focus sane: a band folding away with the focus in it hands the focus to the strip's Next turn, else ≡.
  useEffect(() => {
    if (mode === 'band' || !bandSlot?.contains(document.activeElement)) return;
    const to = nextSlot?.querySelector('button') ?? document.querySelector<HTMLElement>('.top-row .top-row__menu');
    to?.focus({ preventScroll: true });
  }, [mode, bandSlot, nextSlot]);
  const alert = useCallback(() => apply(foldOnAlert(state.current, phone)), [apply, phone]);
  const toTop = useCallback(() => window.scrollTo({ top: 0, behavior: reducedMotion() ? 'auto' : 'smooth' }), []);
  const shown: FoldMode = on ? mode : 'top';
  return useMemo(
    () => ({ mode: shown, phone, setBand, turnSlot, nextSlot, bandSlot, setTurnSlot, setNextSlot, setBandSlot, alert, toTop }),
    [shown, phone, turnSlot, nextSlot, bandSlot, alert, toTop],
  );
}

/** Watches what waits (under its provider): a new item, urgent or slow, brings the folded band back (94-6); it opens nothing. */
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

/** What the folded header puts in the top row (TopRow's `fold`): the strip's title and Next turn, the band's holder. */
export interface FoldParts {
  title?: ReactNode;
  next?: ReactNode;
  band?: ReactNode;
}

/** The parts for the top row now, or none at the top of the page. `name`: the campaign's, the strip's spoken name. */
export function foldParts(fold: HeaderFold, name: string): FoldParts | undefined {
  if (fold.mode === 'top') return undefined;
  const strip = fold.mode === 'strip';
  return {
    ...(strip
      ? {
          title: (
            <>
              <span className="visually-hidden">{`${name}, `}</span>
              <span ref={fold.setTurnSlot} className="top-row__fold-turn" />
            </>
          ),
          next: <span ref={fold.setNextSlot} className="top-row__fold-next" />,
        }
      : {}),
    // The band's holder, over the page under the bar; hidden from screen readers and the Tab key while it is away.
    ...(fold.phone
      ? {}
      : { band: <div ref={fold.setBandSlot} className={`top-row__fold-band${strip ? '' : ' top-row__fold-band--shown'}`} inert={strip} aria-hidden={strip || undefined} /> }),
  };
}
