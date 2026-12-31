// The full-screen panel the log opens in (ruled 2026-10-24); Messages (M5b g4) and the GM reference (M5b g5) open in it
// too. Its first row, on one line with the ✕, is the page's to fill (#2506).
import { createContext, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode, type PointerEvent } from 'react';
import { createPortal } from 'react-dom';
import { onTop } from '../ui/Dialog.tsx';
import { CloseButton } from '../ui/parts.tsx';
import './LogPanel.css';

// How far a drag down must go before the log closes (px); a shorter one springs back.
const DRAG = 80;

const FOCUSABLE = 'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])';

// The open panel's first row, for its page: the place to fill (null while the panel is not yet drawn), and how the page
// says that the row is its own, empty or not. Undefined outside a panel.
const FirstRow = createContext<{ place: HTMLElement | null; take: (taken: boolean) => void } | undefined>(undefined);

/**
 * What a page puts in the panel's first row, on one line with the ✕ (#2506): its buttons. The row stays while the page
 * scrolls, and the page takes the standard look (LogPanel.css), also with nothing in the row (Messages while it loads,
 * #2507). A page without it keeps the older row, the handle and
 * the ✕ alone (GM Reference from 700 px; on a phone it puts its title or Back in the row, #2516). Outside a panel it stands where it is written.
 */
export function PanelFirstRow({ children }: { children?: ReactNode }) {
  const row = useContext(FirstRow);
  const take = row?.take;
  useLayoutEffect(() => {
    take?.(true);
    return () => take?.(false);
  }, [take]);
  if (row === undefined) return <div className="log-panel__first">{children}</div>;
  return row.place && createPortal(children, row.place);
}

/**
 * Full screen on every device; it follows a finger dragged down from its top, and a long enough drag, Escape or Close
 * closes it. `label` names it for screen readers (the log; Messages, M5b g4, opens in the same panel; the GM reference
 * screen, M5b g5, is its Reference variant).
 */
export function LogPanel({ onClose, children, label = 'Log' }: { onClose: () => void; children: ReactNode; label?: string }) {
  const [dragged, setDragged] = useState(0);
  const [dragging, setDragging] = useState(false);
  const start = useRef<number | null>(null);
  const panel = useRef<HTMLDivElement>(null);
  const top = useRef<HTMLDivElement>(null);
  const [place, setPlace] = useState<HTMLDivElement | null>(null);
  const [taken, setTaken] = useState(false);
  const firstRow = useMemo(() => ({ place, take: setTaken }), [place]);
  // The latest onClose, so a re-render (an undo) doesn't run the opening effect again and move focus.
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  });

  // Once, on opening: focus moves into the panel, Tab stays inside it, Escape closes it, and the page behind
  // doesn't scroll under a finger. A pop-up open over it takes both keys (#2566).
  useEffect(() => {
    panel.current?.focus({ preventScroll: true });
    // Asked as the key comes in, before any pop-up hears it: one that closes on this Escape is gone by the time the
    // panel hears the key, and the panel would close with it.
    let mine = true;
    const onKeyIn = () => {
      mine = onTop(panel.current);
    };
    const onKey = (event: KeyboardEvent) => {
      if (!mine) return;
      if (event.key === 'Escape') close.current();
      else if (event.key === 'Tab' && panel.current) {
        const stops = [...panel.current.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) => !el.hasAttribute('disabled'));
        if (stops.length === 0) return;
        const first = stops[0]!;
        const last = stops[stops.length - 1]!;
        const at = document.activeElement;
        if (event.shiftKey && (at === first || at === panel.current)) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && at === last) {
          event.preventDefault();
          first.focus();
        } else if (!panel.current.contains(at)) {
          event.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener('keydown', onKeyIn, true);
    window.addEventListener('keydown', onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKeyIn, true);
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = overflow;
    };
  }, []);

  // The top strip (the handle, the page's first row and Close) takes the drag, but not from a button in it; the page
  // below scrolls as usual. Heard on the whole panel: what a page puts in the row is still the page's to React.
  const down = (event: PointerEvent) => {
    const from = event.target as HTMLElement;
    if (!top.current?.contains(from) || from.closest('button')) return;
    start.current = event.clientY;
    setDragging(true);
    top.current.setPointerCapture?.(event.pointerId);
  };
  const move = (event: PointerEvent) => {
    if (start.current !== null) setDragged(Math.max(0, event.clientY - start.current));
  };
  const end = () => {
    start.current = null;
    setDragging(false);
    setDragged(0);
  };
  const up = (event: PointerEvent) => {
    if (start.current === null) return;
    const by = event.clientY - start.current;
    end();
    if (by > DRAG) onClose();
  };

  return (
    <div className="log-panel__backdrop" onClick={onClose}>
      <div
        ref={panel}
        className={`log-panel${taken ? ' log-panel--row' : ''}${dragging ? ' log-panel--dragging' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-label={label}
        tabIndex={-1}
        style={dragged > 0 ? { transform: `translateY(${dragged}px)` } : undefined}
        onClick={(event) => event.stopPropagation()}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={end}
      >
        <div ref={top} className="log-panel__top" data-testid="log-sheet-handle">
          <span className="log-panel__handle" aria-hidden="true" />
          <div ref={setPlace} className="log-panel__first" />
          <CloseButton className="log-panel__close" onClose={onClose} />
        </div>
        <div className="log-panel__body">
          <FirstRow.Provider value={firstRow}>{children}</FirstRow.Provider>
        </div>
      </div>
    </div>
  );
}
