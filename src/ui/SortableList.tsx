// A reorderable list with no drag handles (ruled 2026-10-25, replacing the handle on the right): hold a row about
// half a second to lift it, then drag; the row follows the finger and the others make room. A quick tap still
// reaches what's in the row, and moving before the hold lets the page scroll. A mouse never scrolls by dragging, so a
// mouse drag lifts the row at once, with no hold (Francis, 29 Nov 2026: click and drag did nothing in Chrome on a PC);
// touch and pen keep the hold. Each row also has an invisible
// adjustable control (role "slider") that screen readers move with their own up and down gestures (VoiceOver:
// swipe up or down) and keyboards with the arrow keys. Used by Arrange this screen, the Setting rules order and
// the character fields. The across variant (`across`; the marching order's one file, SB12): the rows sit side by side
// and may wrap, so the drag reads the finger's x as well as its y, the row lands at the place whose middle is nearest
// the lifted row's, and the others hold still until it lands; an upright bar shows the place (#1122). It has no slider: its screen gives a list with buttons.
import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type MouseEvent, type PointerEvent, type ReactNode } from 'react';

// How long a hold lifts a row (ms), and how far a finger may wander before the hold becomes a scroll (px).
const HOLD = 500;
const WANDER = 8;
/** Controls a long press belongs to (never a move of the row). */
const CONTROLS = 'input, textarea, select, button, [contenteditable]:not([contenteditable="false"])';
import './SortableList.css';

/** The list with the item at `from` moved to `to`. */
export function moved<T>(list: readonly T[], from: number, to: number): T[] {
  const next = [...list];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item as T);
  return next;
}

export function SortableList<T extends { key: string; label: string }>({
  items,
  label,
  onMove,
  render,
  blocked = false,
  onBlocked,
  tallRows = false,
  landingBox = false,
  across = false,
  atOnce = false,
}: {
  /**
   * The across variant (the marching order, SB12): rows side by side in either direction, wrapping. A drag reads x and
   * y; the lifted row lands at the place whose middle is nearest its own; the others hold still, and a bar stands where it lands, none without a change of place (#1122;
   * 137-2). The first place is at the end of the line (the front at the right). A row is all control
   * (a circle to tap), so a hold on it while blocked explains too. No hidden slider: the screen that uses it gives a
   * list with up and down buttons instead (97-P4).
   */
  across?: boolean;
  /** A finger's drag lifts the row at once, with no hold, as a mouse's does (the GM's marching order): the rows then never scroll the page. */
  atOnce?: boolean;
  /**
   * The **landing box** variant (the Player tab's pinned abilities and traits; page 28, frame M4e, approved 2026-11-20):
   * while a row is lifted a dashed box shows where it will land, and the rows making room move by the row and the gap
   * between rows (the boxes sit 8 px apart there). Without it, nothing marks the place and they move by the row alone.
   */
  landingBox?: boolean;
  items: T[];
  /** What the list is, for screen readers ("Player screen sections"). */
  label: string;
  onMove: (from: number, to: number) => void;
  render: (item: T, index: number) => ReactNode;
  /** Moves can't happen now (never a disabled control, 06): a hold or an arrow key calls `onBlocked`, which says why. */
  blocked?: boolean;
  onBlocked?: () => void;
  /**
   * The tall-rows variant (the setting rules' packs; fix-pack-order-drag, the lead's ruling (b)): a row taller than the
   * one it passes lands beyond it once its leading edge is past that row's middle, so a tall row needn't travel its
   * own height. Without it, the dragged row's middle must pass the other row's middle.
   */
  tallRows?: boolean;
}) {
  const list = useRef<HTMLUListElement>(null);
  // The row being dragged, where it would land, how far the finger has moved, and the rows' places when it began.
  const [dragging, setDragging] = useState<{ from: number; over: number; by: number; height: number; tops: number[]; heights: number[]; gap: number } | null>(null);
  const start = useRef<{ y: number; middles: number[]; heights: number[]; xs: number[] } | null>(null);
  // The across variant: how far the finger has moved sideways since the lift.
  const [byX, setByX] = useState(0);
  // A hold in progress: where it began and its timer; and whether the last pointer-up ended a drag (its click is eaten).
  // A mouse's hold also keeps its row and pointer, to lift the row as soon as the mouse moves.
  const holding = useRef<{ x: number; y: number; timer: ReturnType<typeof setTimeout>; index: number; mouse: boolean; target: Element; pointerId: number } | null>(null);
  const dragged = useRef(false);
  // The across variant: the finger's x when the row was lifted.
  const startX = useRef(0);
  // Once a row is lifted, a finger's movement drags it instead of scrolling the page (touch screens).
  const lifted = dragging !== null;
  useEffect(() => {
    if (!lifted) return;
    const stay = (event: TouchEvent) => event.preventDefault();
    document.addEventListener('touchmove', stay, { passive: false });
    return () => document.removeEventListener('touchmove', stay);
  }, [lifted]);

  const rowsNow = () => [...(list.current?.querySelectorAll(':scope > li.sortable__row') ?? [])].map((row) => row.getBoundingClientRect());

  // Where the dragged row would land: the first row whose middle is below the dragged row's middle.
  const landing = (from: number, by: number, bx = 0): number => {
    const middles = start.current?.middles ?? [];
    if (across) {
      // The place whose middle is nearest the lifted row's middle, in x and y.
      const xs = start.current?.xs ?? [];
      const x = (xs[from] ?? 0) + bx;
      const y = (middles[from] ?? 0) + by;
      let best = from;
      let near = Infinity;
      middles.forEach((m, i) => {
        const d = Math.hypot((xs[i] ?? 0) - x, m - y);
        if (d < near) {
          near = d;
          best = i;
        }
      });
      return best;
    }
    const middle = (middles[from] ?? 0) + by;
    const below = middles.findIndex((m, i) => i !== from && m > middle);
    const index = below === -1 ? middles.length - 1 : below > from ? below - 1 : below;
    const plain = Math.max(0, Math.min(middles.length - 1, index));
    if (!tallRows) return plain;
    // The tall-rows variant: beyond that, a row taller than the next one passes it once its leading edge is past the
    // next row's middle (going down, its foot; going up, its top).
    const heights = start.current?.heights ?? [];
    const own = heights[from] ?? 0;
    let to = plain;
    if (to >= from) {
      while (to + 1 < middles.length && own > heights[to + 1]! && middle + own / 2 > middles[to + 1]!) to += 1;
    }
    if (to <= from) {
      while (to - 1 >= 0 && own > heights[to - 1]! && middle - own / 2 < middles[to - 1]!) to -= 1;
    }
    return to;
  };

  function key(event: KeyboardEvent, index: number) {
    const to = event.key === 'ArrowUp' || event.key === 'ArrowLeft' ? index - 1 : event.key === 'ArrowDown' || event.key === 'ArrowRight' ? index + 1 : null;
    if (to === null) return;
    event.preventDefault();
    if (blocked) return onBlocked?.();
    if (to >= 0 && to < items.length) onMove(index, to);
  }

  /** Lifts the row pressed at `y`; `by` is how far the pointer has already moved (a mouse lifts it while moving). */
  function lift(target: Element, pointerId: number, index: number, y: number, by = 0, x = 0, bx = 0) {
    (target as HTMLElement).setPointerCapture?.(pointerId);
    const rects = rowsNow();
    start.current = { y, middles: rects.map((r) => r.top + r.height / 2), heights: rects.map((r) => r.height), xs: rects.map((r) => r.left + r.width / 2) };
    startX.current = x;
    setByX(bx);
    // The landing box's places, from the list's own top, and the gap between rows (the landing variant).
    const top = list.current?.getBoundingClientRect().top ?? 0;
    const gap = rects.length > 1 ? Math.max(0, rects[1]!.top - rects[0]!.bottom) : 0;
    setDragging({ from: index, over: landing(index, by, bx), by, height: rects[index]?.height ?? 0, tops: rects.map((r) => r.top - top), heights: rects.map((r) => r.height), gap });
  }

  function down(event: PointerEvent, index: number) {
    if (event.button > 0) return;
    // While blocked, a long press on a control inside the row (an open editor's field, Save, Cancel) is that
    // control's, not an attempt to move the row: no "can't move" (review, #561).
    if (blocked && !across && event.target instanceof Element && event.target.closest(CONTROLS)) return;
    const target = event.currentTarget;
    const { pointerId, clientX, clientY } = event;
    dragged.current = false;
    if (holding.current) clearTimeout(holding.current.timer);
    holding.current = {
      x: clientX,
      y: clientY,
      index,
      mouse: event.pointerType === 'mouse',
      target,
      pointerId,
      timer: setTimeout(() => {
        // The hold is over: a mouse moving after it must not explain (or lift) a second time.
        holding.current = null;
        if (blocked) explain();
        else lift(target, pointerId, index, clientY, 0, clientX);
      }, HOLD),
    };
  }

  /** Says why a hold or a drag can't move the row; across, the tap that ends it isn't a tap on the row's own control. */
  function explain() {
    if (across) dragged.current = true;
    onBlocked?.();
  }

  function cancelHold() {
    if (holding.current) clearTimeout(holding.current.timer);
    holding.current = null;
  }

  function move(event: PointerEvent) {
    if (!dragging || !start.current) {
      // A finger moving before the hold is up is a scroll, not a drag; a mouse moving is a drag at once (it never
      // scrolls the page), or, while moves can't happen, says why as a hold does.
      const hold = holding.current;
      if (!hold) return;
      // A mouse with no button down is only hovering (its press ended off the list): no drag.
      if (hold.mouse && event.buttons === 0) {
        cancelHold();
        return;
      }
      if (Math.hypot(event.clientX - hold.x, event.clientY - hold.y) <= WANDER) return;
      cancelHold();
      if (hold.mouse || atOnce) {
        if (blocked) explain();
        else lift(hold.target, hold.pointerId, hold.index, hold.y, event.clientY - hold.y, hold.x, across ? event.clientX - hold.x : 0);
      }
      return;
    }
    const by = event.clientY - start.current.y;
    const bx = across ? event.clientX - startX.current : 0;
    setByX(bx);
    setDragging({ ...dragging, by, over: landing(dragging.from, by, bx) });
  }

  function up(event: PointerEvent) {
    cancelHold();
    if (!dragging || !start.current) return;
    const to = landing(dragging.from, event.clientY - start.current.y, across ? event.clientX - startX.current : 0);
    start.current = null;
    setDragging(null);
    dragged.current = true;
    if (to !== dragging.from) onMove(dragging.from, to);
  }

  // The click that follows a drag isn't a tap on what's in the row.
  function eatClick(event: MouseEvent) {
    if (!dragged.current) return;
    dragged.current = false;
    event.preventDefault();
    event.stopPropagation();
  }

  // The dragged row follows the finger; the rows it passes slide by one row's height to make room.
  const placeOf = (index: number): CSSProperties | undefined => {
    if (!dragging) return undefined;
    const { from, over, by, height, gap } = dragging;
    const step = height + (landingBox ? gap : 0);
    // The lifted row keeps the finger's movement for itself (touch screens: no pan or scroll takes it over).
    if (index === from) return { transform: across ? `translate(${byX}px, ${by}px)` : `translateY(${by}px)`, touchAction: 'none' };
    // Across, the others hold still until the lifted row lands.
    if (across) return undefined;
    if (from < over && index > from && index <= over) return { transform: `translateY(${-step}px)` };
    if (from > over && index >= over && index < from) return { transform: `translateY(${step}px)` };
    return undefined;
  };

  // Where the lifted row will land (the landing variant): the room the others leave, the lifted row's own height.
  const landingPlace = (): CSSProperties | null => {
    if (!dragging) return null;
    const { from, over, height, tops, heights } = dragging;
    const top = over <= from ? (tops[over] ?? 0) : (tops[over] ?? 0) + (heights[over] ?? 0) - height;
    return { top, height };
  };
  const box = landingBox ? landingPlace() : null;

  return (
    <ul ref={list} className={`sortable${landingBox ? ' sortable--landing' : ''}${across ? ' sortable--across' : ''}${atOnce ? ' sortable--at-once' : ''}`} aria-label={label}>
      {items.map((item, index) => (
        <li
          key={item.key}
          className={dragging?.from === index ? 'sortable__row sortable__row--lifted' : dragging ? 'sortable__row sortable__row--moving' : 'sortable__row'}
          style={placeOf(index)}
          onPointerDown={(event) => down(event, index)}
          onPointerMove={move}
          onPointerUp={up}
          onPointerCancel={() => {
            cancelHold();
            start.current = null;
            setDragging(null);
          }}
          onClickCapture={eatClick}
          onContextMenu={(event) => holding.current && event.preventDefault()}
        >
          {across && dragging && dragging.over === index && dragging.from !== index && (
            <span aria-hidden="true" className={`sortable__bar sortable__bar--${dragging.over < dragging.from ? 'ahead' : 'behind'}`} />
          )}
          <div className="sortable__content">{render(item, index)}</div>
          {!across && (
            <span
              role="slider"
              tabIndex={0}
              aria-label={`Move ${item.label}`}
              aria-orientation="vertical"
              aria-valuemin={1}
              aria-valuemax={items.length}
              aria-valuenow={index + 1}
              aria-valuetext={`Position ${index + 1} of ${items.length}`}
              className="sortable__handle visually-hidden"
              onKeyDown={(event) => key(event, index)}
            >
              Move
            </span>
          )}
        </li>
      ))}
      {box && <li className="sortable__landing" aria-hidden="true" style={box} />}
    </ul>
  );
}
