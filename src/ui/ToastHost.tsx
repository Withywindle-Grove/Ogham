// The app's one toast (docs/06 "Toasts with Undo"; ruled 2026-10-25): one at a time, above the tab bar, 6 seconds
// with a draining bar and Undo. Any screen shows one through useToast(); a new toast replaces the one showing.
import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { SHEET_PHONE } from './Dialog.tsx';
import { Toast } from './parts.tsx';
import './bookFaces.css';

export interface ToastRequest {
  text: string;
  /** Present when the change can be undone from here (the same Undo as the log). */
  onUndo?: () => void;
  /** The action variant: the obvious next thing in one tap ("Light another"), for a toast with no Undo. */
  action?: { label: string; run: () => void };
  /** Something went wrong or can't be done (A11: messages are pop-ups, not boxes in the page). */
  error?: boolean;
  /** A warning of its own under the words, with the warning sign: the taker put over the limit (K12, PK4b). */
  warning?: string;
  /** A plain second line under the words: the split after damage (pp-33, page 66, "4 from bonus HP, 2 from HP"). */
  detail?: string;
  /** The **icon Undo** variant: Undo as a small stacked button, the turned-back arrow above the word (the stash's Take, ⚑ 6). */
  undoIcon?: boolean;
  /** Drawn in the book's faces (`.book-faces`): set for every toast shown from inside `BookToasts` (the Pack tab, K29). */
  book?: boolean;
}

type Show = (toast: ToastRequest) => void;

/**
 * For a waiting word ("Checking for a new version…", AppUpdate.tsx) and its answer, acting only on that toast by its
 * id: `show` shows it and gives back its id; `take` takes it down if it is still showing; `replace` puts the answer in
 * its place, or shows the answer if no toast is showing, and drops it if another toast has taken over (never knocking
 * out another toast's Undo). `turn` is a tap's refusal (pst-1, perf P7b): in its toast's place while that toast shows,
 * else a fresh toast, whatever shows (the toast that said the tap has gone; the refusal is not dropped).
 */
interface Swap {
  show: (toast: ToastRequest) => number;
  take: (id: number) => void;
  replace: (id: number, toast: ToastRequest) => void;
  turn: (id: number, toast: ToastRequest) => void;
}

const ToastContext = createContext<Show>(() => undefined);
const ToastShowing = createContext(false);
const ToastSwap = createContext<Swap>({ show: () => 0, take: () => undefined, replace: () => undefined, turn: () => undefined });

/** Shows a toast: past tense, what moved ("Dropped 3 torches"), and Undo where it can be undone. */
export function useToast(): Show {
  return useContext(ToastContext);
}

/**
 * Every toast shown from inside it is drawn in the book's faces (the Pack tab's dress, K29; frame PK4b draws its toasts
 * in the book's text face). It changes faces only: the toast's words, Undo and timing stay the app's.
 */
export function BookToasts({ children }: { children: ReactNode }) {
  const show = useContext(ToastContext);
  const swap = useContext(ToastSwap);
  const inBook = useCallback<Show>((toast) => show({ ...toast, book: true }), [show]);
  // A tap's toast and its turn (useToastSwap) in the book's faces too.
  const swapInBook = useMemo<Swap>(
    () => ({
      show: (toast) => swap.show({ ...toast, book: true }),
      take: swap.take,
      replace: (id, toast) => swap.replace(id, { ...toast, book: true }),
      turn: (id, toast) => swap.turn(id, { ...toast, book: true }),
    }),
    [swap],
  );
  return (
    <ToastContext.Provider value={inBook}>
      <ToastSwap.Provider value={swapInBook}>{children}</ToastSwap.Provider>
    </ToastContext.Provider>
  );
}

/** Whether a toast is on screen now: a notice that waits its turn (the new version's, AppUpdate.tsx) never covers one. */
export function useToastShowing(): boolean {
  return useContext(ToastShowing);
}

/** Take down or replace one toast by its id (see `Swap`). */
export function useToastSwap(): Swap {
  return useContext(ToastSwap);
}

/**
 * For a screen's error messages (A11, ruled 2026-10-25): a drop-in for an error state's setter. A message shows as
 * an error toast; null (clearing it) does nothing, since the toast goes by itself.
 */
export function useErrorToast(): (message: string | null) => void {
  const show = useToast();
  return useCallback((message: string | null) => {
    if (message) show({ text: message, error: true });
  }, [show]);
}

/** How long after the last change a settings screen says "Saved" (ruled 2026-10-26). */
export const SAVED_DELAY_MS = 1500;

/**
 * For settings screens that save on every tap (ruled 2026-10-26, amending B23): call it after each save; "Saved"
 * shows once, about 1.5 seconds after the last change, so a run of taps gets one toast. Leaving the screen before
 * then shows it at once.
 */
export function useSavedToast(): () => void {
  const show = useToast();
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (timer.current === null) return;
      clearTimeout(timer.current);
      show({ text: 'Saved' });
    },
    [show],
  );
  return useCallback(() => {
    if (timer.current !== null) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      timer.current = null;
      show({ text: 'Saved' });
    }, SAVED_DELAY_MS);
  }, [show]);
}

/** Shows a screen's error message as an error toast whenever it changes to a new one; renders nothing in the page. */
export function ErrorToast({ message }: { message: string | null | undefined }) {
  const show = useErrorToast();
  useEffect(() => {
    if (message) show(message);
  }, [message, show]);
  return null;
}

/** Shows a screen's confirmation ("Moved Oath.") as a toast whenever it changes to a new one; nothing in the page. */
export function NoticeToast({ message }: { message: string | null | undefined }) {
  const show = useToast();
  useEffect(() => {
    if (message) show({ text: message });
  }, [message, show]);
  return null;
}

export function ToastHost({ children }: { children: ReactNode }) {
  const [current, setCurrent] = useState<(ToastRequest & { id: number }) | null>(null);
  const lastId = useRef(0);
  const show = useCallback((toast: ToastRequest) => {
    lastId.current += 1;
    const id = lastId.current;
    setCurrent({ ...toast, id });
    return id;
  }, []);
  // useToast's show returns nothing, so `useEffect(() => show(...))` stays a valid effect.
  const showToast = useCallback<Show>((toast) => {
    show(toast);
  }, [show]);
  const done = useCallback(() => setCurrent(null), []);
  // Over an open pop-up that asks for it (the Reveal pop-up, K22d; pick 10; "What players see"): on a phone, where that
  // pop-up is the sheet from the foot, the toast sits just above the sheet's top edge, so it never covers a row or the
  // foot. The sheet gives up the toast's height at its top (`--toast-above-height`, parts.css), so a sheet at full height
  // never pushes the toast over its title or ✕ (Home Two's audit of #50, finding 1); it keeps that room until it closes,
  // so it doesn't jump back when the toast goes. A Side sheet that asks for it by name (`data-toast-above="side"`: the
  // Imported panel, fxl-11 and fxl-12; page 67, 67-19 A) is the whole screen on a phone: it gives up the same room at its
  // top, so the toast stands above it too. Elsewhere, and on a tablet, the screen's foot.
  const host = useRef<HTMLDivElement>(null);
  const [lift, setLift] = useState<{ top: number; height: number } | null>(null);
  useLayoutEffect(() => {
    if (!current) return;
    const place = () => {
      const open = document.querySelectorAll<HTMLElement>('[role="dialog"][aria-modal="true"]');
      const card = open[open.length - 1];
      const asks = card?.classList.contains('dialog--sheet') ? '[data-toast-above]' : card?.classList.contains('dialog--side') ? '[data-toast-above="side"]' : null;
      const above = card && asks && window.innerWidth < SHEET_PHONE && card.querySelector(asks);
      const height = above ? (host.current?.firstElementChild?.getBoundingClientRect().height ?? 0) : 0;
      if (above) card.style.setProperty('--toast-above-height', `${Math.ceil(height)}px`);
      // offsetTop, not the box: it leaves out the sheet's rising transform while it opens; read after the room is made.
      const next = above ? { top: card.offsetTop, height } : null;
      setLift((was) => (was?.top === next?.top && was?.height === next?.height ? was : next));
    };
    place();
    const watch = typeof MutationObserver !== 'undefined' ? new MutationObserver(place) : null;
    watch?.observe(document.body, { childList: true, subtree: true });
    window.addEventListener('resize', place);
    return () => {
      watch?.disconnect();
      window.removeEventListener('resize', place);
    };
  }, [current]);
  // A screen's one accent button that asks for it (`data-toast-clear`: the Pack's Add item, #807; frame 71-A4) is never
  // covered: where the toast in its own place would stand over that button, it stands just above it instead. Read at
  // the toast's own place each time (the rise taken off first), on a scroll, a resize or a change of the page. With a
  // pop-up open, only a button inside the top one counts: the page behind it keeps its boxes, and the toast over a
  // pop-up stays at the screen's foot (docs/06, Toast).
  const [clearTop, setClearTop] = useState<number | null>(null);
  useLayoutEffect(() => {
    if (!current) return;
    const place = () => {
      const toast = host.current?.firstElementChild;
      if (!host.current || !toast || host.current.classList.contains('toast-host--lifted')) return setClearTop(null);
      host.current.classList.remove('toast-host--clear');
      host.current.style.removeProperty('--toast-clear-top');
      const at = toast.getBoundingClientRect();
      const open = document.querySelectorAll<HTMLElement>('[role="dialog"][aria-modal="true"]');
      const top = open[open.length - 1];
      const under = [...document.querySelectorAll<HTMLElement>('[data-toast-clear]')]
        .filter((button) => !top || top.contains(button))
        .map((button) => button.getBoundingClientRect())
        .filter((b) => b.height > 0 && b.top < at.bottom && b.bottom > at.top && b.left < at.right && b.right > at.left);
      const next = under.length > 0 ? Math.floor(Math.min(...under.map((b) => b.top))) : null;
      if (next !== null) {
        host.current.style.setProperty('--toast-clear-top', `${next}px`);
        host.current.classList.add('toast-host--clear');
      }
      setClearTop(next);
    };
    place();
    const watch = typeof MutationObserver !== 'undefined' ? new MutationObserver(place) : null;
    watch?.observe(document.body, { childList: true, subtree: true });
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => {
      watch?.disconnect();
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
    };
  }, [current, lift]);
  const swap = useMemo<Swap>(
    () => ({
      show,
      take: (id) => setCurrent((showing) => (showing?.id === id ? null : showing)),
      replace: (id, toast) => {
        lastId.current += 1;
        const next = { ...toast, id: lastId.current };
        setCurrent((showing) => (showing === null || showing.id === id ? next : showing));
      },
      // One place for a toast: in place and fresh are the same here (a new id, so the error toast keeps its whole time).
      turn: (_id, toast) => {
        lastId.current += 1;
        setCurrent({ ...toast, id: lastId.current });
      },
    }),
    [show],
  );
  return (
    <ToastContext.Provider value={showToast}>
      <ToastSwap.Provider value={swap}>
        <ToastShowing.Provider value={current !== null}>{children}</ToastShowing.Provider>
      </ToastSwap.Provider>
      {current && (
        <div
          ref={host}
          className={`toast-host${lift ? ' toast-host--lifted' : ''}${!lift && clearTop !== null ? ' toast-host--clear' : ''}${current.book ? ' book-faces' : ''}`}
          style={
            lift
              ? ({ '--toast-lift-top': `${lift.top}px`, '--toast-height': `${lift.height}px` } as CSSProperties)
              : clearTop !== null
                ? ({ '--toast-clear-top': `${clearTop}px` } as CSSProperties)
                : undefined
          }
        >
          <Toast
            key={current.id}
            text={current.text}
            detail={current.detail}
            warning={current.warning}
            error={current.error}
            undoIcon={current.undoIcon}
            onDone={done}
            onUndo={
              current.onUndo
                ? () => {
                    current.onUndo!();
                    setCurrent(null);
                  }
                : undefined
            }
            action={
              current.action
                ? {
                    label: current.action.label,
                    run: () => {
                      current.action!.run();
                      setCurrent(null);
                    },
                  }
                : undefined
            }
          />
        </div>
      )}
    </ToastContext.Provider>
  );
}
