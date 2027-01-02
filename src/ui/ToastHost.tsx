// The app's toasts (docs/06 "Toasts with Undo"; ruled 2026-10-25, la-6): a stack of up to three above the tab bar, the
// newest in front (std-49, frame 125-8). Each has its own 3 seconds with a draining bar, and Undo (page 92 part 2, ⚑ 8);
// all of them wait while the stack is spread, or while a pointer, a finger or focus is on one (tr-15). A tap on a stack
// spreads it; a tap elsewhere folds it and closes none; a swipe on a toast closes that one (⚑ 9). Any screen shows one
// through useToast(); a fourth sends the oldest away, and the log keeps its Undo.
import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type MouseEvent, type PointerEvent, type ReactNode } from 'react';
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
  /** A plain second line under the words: the split after damage (pp-33, page 66, "4 from temporary HP, 2 from HP"). */
  detail?: string;
  /** Drawn in the book's faces (`.book-faces`): set for every toast shown from inside `BookToasts` (the Pack tab, K29). */
  book?: boolean;
}

export type Show = (toast: ToastRequest) => void;

/**
 * For a toast that changes while it stands, by its id. `show` shows one and gives back its id; with `instead`, in that
 * toast's place where it still stands (a burst of taps: one toast, its words anew). `take` takes one down if it still
 * stands. `replace`, for a waiting word ("Checking for a new version…", AppUpdate.tsx) and its answer: the answer in its
 * place; gone by then, as a new toast, but never by sending another's Undo away. `turn` is a tap's refusal (pst-1, perf
 * P7b): in its toast's place while that stands, else a fresh toast. What `show` or `turn` puts there is the newest, in front;
 * what `replace` puts there stays where it stood, so an answer never comes before a newer toast's Undo.
 */
interface Swap {
  show: (toast: ToastRequest, instead?: number) => number;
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
      show: (toast, instead) => swap.show({ ...toast, book: true }, instead),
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

/**
 * A toast takes the typeface of the page it opens over (#2455): the standard look's top row (TopRow.tsx, `newLook`) says
 * which that is. A tab kept behind another is hidden, its row with it.
 */
const overNewLook = () => [...document.querySelectorAll('.top-row.book-faces')].some((row) => row.closest('[hidden]') === null);

/** How many toasts stand at once (std-49). */
const STACK = 3;

/** How long after an Undo a tap on a toast that stood behind it is the same double tap, not a second Undo. */
const DOUBLE_TAP_MS = 300;

interface Standing extends ToastRequest {
  id: number;
  rises: boolean;
}

interface Stack {
  /** The newest first. */
  toasts: readonly Standing[];
  spread: boolean;
}

/** The stack with these toasts: one alone is never spread. */
const stackOf = (toasts: readonly Standing[], spread: boolean): Stack => ({ toasts, spread: spread && toasts.length > 1 });

const withNewest = (was: Stack, toast: ToastRequest, id: number, instead?: number): Stack => {
  const inFront = instead !== undefined && was.toasts[0]?.id === instead;
  return stackOf([{ ...toast, id, rises: !inFront }, ...was.toasts.filter((t) => t.id !== instead)].slice(0, STACK), was.spread);
};

/** How far down a toast is drawn from its own place now: it rises into it, and that is no place to measure. */
function offPlace(toast: Element): number {
  const moved = window.getComputedStyle(toast).transform;
  return moved && moved !== 'none' && typeof DOMMatrixReadOnly === 'function' ? new DOMMatrixReadOnly(moved).m42 : 0;
}

const pixels = (length: string) => parseFloat(length) || 0;

export function ToastHost({ children }: { children: ReactNode }) {
  const [{ toasts, spread }, setStack] = useState<Stack>({ toasts: [], spread: false });
  const [held, setHeld] = useState<readonly number[]>([]);
  const waits = spread || toasts.some((t) => held.includes(t.id));
  const lastId = useRef(0);
  const show = useCallback((toast: ToastRequest, instead?: number) => {
    lastId.current += 1;
    const id = lastId.current;
    setStack((was) => withNewest(was, toast, id, instead));
    return id;
  }, []);
  // useToast's show returns nothing, so `useEffect(() => show(...))` stays a valid effect.
  const showToast = useCallback<Show>((toast) => {
    show(toast);
  }, [show]);
  const take = useCallback((id: number) => setStack((was) => (was.toasts.some((t) => t.id === id) ? stackOf(was.toasts.filter((t) => t.id !== id), was.spread) : was)), []);
  const setSpread = useCallback((to: boolean) => setStack((was) => (was.spread === to ? was : stackOf(was.toasts, to))), []);
  const holds = useCallback((id: number, on: boolean) => setHeld((was) => (was.includes(id) === on ? was : on ? [...was, id] : was.filter((one) => one !== id))), []);
  const current = toasts[0] ?? null;
  // Over an open pop-up that asks for it (the Reveal pop-up, K22d; pick 10; "What players see"): on a phone, where that
  // pop-up is the sheet from the foot, the toast sits just above the sheet's top edge, so it never covers a row or the
  // foot. The sheet gives up the toast's height at its top (`--toast-above-height`, parts.css), so a sheet at full height
  // never pushes the toast over its title or ✕ (Home Two's audit of #50, finding 1); it keeps that room until it closes,
  // so it doesn't jump back when the toast goes. Elsewhere, and on a tablet, the screen's foot (over the dimmed page,
  // under the centred card).
  const host = useRef<HTMLDivElement>(null);
  // A tap elsewhere folds a spread stack (std-49); the tap is not taken from the page.
  useEffect(() => {
    if (!spread) return;
    const press = (e: Event) => {
      if (!(e.target instanceof Node && host.current?.contains(e.target))) setSpread(false);
    };
    document.addEventListener('pointerdown', press, true);
    return () => document.removeEventListener('pointerdown', press, true);
  }, [spread, setSpread]);
  /** Where in the stack this part of a toast is: 0 the front one, -1 none. */
  const placeOf = (target: EventTarget) => (target instanceof Element ? [...(host.current?.children ?? [])].indexOf(target.closest('.toast')!) : -1);
  // The press began on a button of a toast that lay behind: the focus it takes spreads the stack before the click comes.
  const pressedBehind = useRef(false);
  const acted = useRef<{ at: number; stood: readonly number[] }>({ at: 0, stood: [] });
  const onPress = (e: PointerEvent) => {
    pressedBehind.current = !spread && placeOf(e.target) > 0;
  };
  const onTap = (e: MouseEvent) => {
    const at = placeOf(e.target);
    if (at < 0) return;
    if (!(e.target as Element).closest('button')) return toasts.length > 1 ? setSpread(!spread) : undefined;
    // In a folded stack only the front one's button acts; on one behind, the tap spreads the stack.
    const behind = pressedBehind.current || (!spread && at > 0);
    pressedBehind.current = false;
    // The second half of a double tap on an Undo lands on the next toast, which moved up under the finger.
    const again = Date.now() - acted.current.at < DOUBLE_TAP_MS && acted.current.stood.includes(toasts[at]?.id ?? 0);
    if (!behind && !again) {
      acted.current = { at: Date.now(), stood: toasts.map((t) => t.id) };
      // By the keyboard the focus goes with the button, so nothing would fold the rest again.
      if (e.detail === 0) setSpread(false);
      return;
    }
    e.stopPropagation();
    if (behind) setSpread(true);
  };
  const behind = toasts.length - 1;
  const [lift, setLift] = useState<{ top: number; height: number } | null>(null);
  useLayoutEffect(() => {
    if (!current) return;
    const place = () => {
      const open = document.querySelectorAll<HTMLElement>('[role="dialog"][aria-modal="true"]');
      const card = open[open.length - 1];
      const asks = card?.classList.contains('dialog--sheet') ? '[data-toast-above]' : null;
      const above = card && asks && window.innerWidth < SHEET_PHONE && card.querySelector(asks);
      const height = above ? (host.current?.firstElementChild?.getBoundingClientRect().height ?? 0) : 0;
      // The whole folded stack keeps clear of the sheet: the front toast, and the edges of those behind it (std-49).
      if (above) card.style.setProperty('--toast-above-height', behind > 0 ? `calc(${Math.ceil(height)}px + ${behind} * var(--toast-peek))` : `${Math.ceil(height)}px`);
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
  }, [current, behind]);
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
      const box = toast.getBoundingClientRect();
      const off = offPlace(toast);
      const at = { left: box.left, right: box.right, bottom: box.bottom - off, top: box.top - off - behind * pixels(window.getComputedStyle(document.documentElement).getPropertyValue('--space-2')) };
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
    // A kept tab shown or hidden flips `hidden` and adds no node (SB-5; the review of PR 906, finding 4).
    watch?.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden'] });
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => {
      watch?.disconnect();
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
    };
  }, [current, behind, lift]);
  // Each toast's place: one behind is as tall as the front one while the stack is folded, and a spread stack stands each
  // above the one before it, 8 px apart, moved down where it would leave the window's top (over a sheet on a phone).
  useLayoutEffect(() => {
    const el = host.current;
    if (!el || toasts.length < 2) return;
    const place = () => {
      const all = [...el.children] as HTMLElement[];
      el.classList.add('toast-host--measured');
      const heights = all.map((one) => one.offsetHeight);
      el.classList.remove('toast-host--measured');
      const gap = pixels(window.getComputedStyle(document.documentElement).getPropertyValue('--space-2'));
      let up = 0;
      all.forEach((one, i) => {
        one.style.setProperty('--toast-up', `${up}px`);
        up += heights[i]! + gap;
      });
      el.style.setProperty('--toast-front', `${heights[0]}px`);
      el.style.setProperty('--toast-down', `${Math.max(0, Math.ceil(up - el.getBoundingClientRect().bottom))}px`);
    };
    place();
    window.addEventListener('resize', place);
    return () => window.removeEventListener('resize', place);
  }, [toasts, spread, lift, clearTop]);
  const swap = useMemo<Swap>(
    () => ({
      show,
      take,
      replace: (id, toast) => {
        lastId.current += 1;
        const next = lastId.current;
        setStack((was) => {
          if (was.toasts.some((t) => t.id === id)) return { ...was, toasts: was.toasts.map((t) => (t.id === id ? { ...toast, id: next, rises: false } : t)) };
          return was.toasts.length < STACK ? withNewest(was, toast, next) : was;
        });
      },
      turn: (id, toast) => void show(toast, id),
    }),
    [show, take],
  );
  return (
    <ToastContext.Provider value={showToast}>
      <ToastSwap.Provider value={swap}>
        <ToastShowing.Provider value={current !== null}>{children}</ToastShowing.Provider>
      </ToastSwap.Provider>
      {current && (
        <div
          ref={host}
          onPointerDownCapture={onPress}
          onClickCapture={onTap}
          // By the keyboard: the focus on a toast that lies behind spreads the stack, and leaving the stack folds it.
          onFocus={(e) => !spread && placeOf(e.target) > 0 && setSpread(true)}
          onBlur={(e) => !(e.relatedTarget instanceof Node && e.currentTarget.contains(e.relatedTarget)) && setSpread(false)}
          className={`toast-host${spread ? ' toast-host--spread' : ''}${lift ? ' toast-host--lifted' : ''}${!lift && clearTop !== null ? ' toast-host--clear' : ''}${current.book || overNewLook() ? ' book-faces' : ''}`}
          style={
            lift
              ? ({ '--toast-lift-top': `${lift.top}px`, '--toast-height': `${lift.height}px`, '--toast-behind': behind } as CSSProperties)
              : clearTop !== null
                ? ({ '--toast-clear-top': `${clearTop}px` } as CSSProperties)
                : undefined
          }
        >
          {toasts.map((toast, i) => {
            const { id, onUndo, action } = toast;
            return (
              <Toast
                key={id}
                text={toast.text}
                detail={toast.detail}
                warning={toast.warning}
                error={toast.error}
                behind={i}
                rises={toast.rises}
                waits={waits}
                onHeld={(on) => holds(id, on)}
                onDone={() => take(id)}
                onUndo={
                  onUndo
                    ? () => {
                        onUndo();
                        take(id);
                      }
                    : undefined
                }
                action={
                  action
                    ? {
                        label: action.label,
                        run: () => {
                          action.run();
                          take(id);
                        },
                      }
                    : undefined
                }
              />
            );
          })}
        </div>
      )}
    </ToastContext.Provider>
  );
}
