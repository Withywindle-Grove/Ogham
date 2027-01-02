// The pop-up from the button (page 92 part 2, ⚑ 10, 2026-12-17; frames 92-8 and 92-P3; replaces hr10-1's centred
// pop-up for a blocked button): a small card that points at the tapped button, above it or below it, whichever side has
// room, with the reason in bold and, where there is one, a second line. No timer and no bar. The next tap anywhere
// closes it. On a button that tap also does what the button says (Francis, 2026-12-31, #2755); on the button it points
// at, the same words do not open again in that tap (`closedInThisTap`). On empty space or on the pop-up itself the tap
// does nothing else. Escape closes it; it goes when its button leaves the page. A screen reader hears it as a status at
// once. Opened by `useBlockedSheet`'s `explain` when the caller gives the tapped button.
import { useContext, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { BookFacesScope, BookTypeScope } from './Dialog.tsx';
import { closedByItsButton, controlAt } from './onScreen.ts';
import { useAnchored } from './useAnchored.ts';
import './bookFaces.css';
import './ButtonTip.css';

/** The reason in bold and the second line: the pop-up's words, shared by the live part and its still specimen. */
function TipWords({ title, why }: { title: string; why: string }) {
  return (
    <p className="button-tip__words" role="status">
      <strong className="button-tip__title">{title}</strong>
      {why ? <span className="button-tip__why">{why}</span> : null}
    </p>
  );
}

/**
 * The gallery's still pop-up (as `Dialog`'s `preview`): drawn in the page's flow above the button it names, pointing
 * down, with no tap of its own and nothing that closes it.
 */
export function ButtonTipPreview({ title, why }: { title: string; why: string }) {
  return (
    <div className="button-tip button-tip--preview" data-side="above">
      <TipWords title={title} why={why} />
    </div>
  );
}

/** How long after a press ends a late click (a touch screen's) is still taken by the tap that closed the pop-up. */
const CLICK_WAIT_MS = 600;

/** Whether a tap on `control` is a tap on `anchor`, the button that opened the pop-up: its label counts too. */
const opens = (control: Element, anchor: Element): boolean =>
  control.contains(anchor) || (control instanceof HTMLLabelElement && control.control === anchor) || (anchor instanceof HTMLLabelElement && anchor.control === control);

export function ButtonTip({ title, why, anchor, onClose, takeFocus = false }: {
  title: string;
  why: string;
  anchor: Element;
  onClose: () => void;
  /** The pop-up takes the focus, so a list in it is read (page 107); it goes back to the button when it closes. */
  takeFocus?: boolean;
}) {
  const card = useRef<HTMLDivElement>(null);
  // Drawn at the page's end, so it takes its screen's face from the scope, as the question from the button does (ButtonAsk).
  const bookType = useContext(BookTypeScope);
  const faces = useContext(BookFacesScope) || bookType ? ' book-faces' : '';
  // On a creation step its sides stay inside the tiles' edges (#2401); on other pages, inside the screen's margins.
  // In a form it does not cover a field or its label, which its words may ask for, while it has room below (#2544).
  const { side, style } = useAnchored(card, anchor, onClose, `${title} ${why}`, anchor.closest('[data-creation]'), anchor.closest('form'));
  const placed = style.visibility !== 'hidden';

  useEffect(() => {
    // Hidden until it has its place (`useAnchored`), and a hidden card can't take the focus.
    if (!takeFocus || !placed) return;
    const own = card.current;
    own?.focus({ preventScroll: true });
    return () => {
      // The key press that closed it may have been on another button (#2755), which then keeps the focus.
      const at = document.activeElement;
      if (at && at !== document.body && !own?.contains(at)) return;
      if (anchor.isConnected && anchor instanceof HTMLElement) anchor.focus({ preventScroll: true });
    };
  }, [takeFocus, placed, anchor]);

  useEffect(() => {
    // A tap that only closes it: its press and its click are taken before the page hears them.
    const swallow = (e: Event) => {
      e.stopPropagation();
      e.preventDefault();
    };
    let swallowing = false;
    // Whether the button that opened it is held down now.
    let held = false;
    // Whether a press has begun since the pop-up opened.
    let pressed = false;
    // When the closing press was let go (`performance.now()`), or null while it is still held.
    let pressEnded: number | null = null;
    const stopSwallowing = () => {
      document.removeEventListener('click', swallowClick, true);
      document.removeEventListener('mousedown', swallowLate, true);
      document.removeEventListener('mouseup', swallowLate, true);
      document.removeEventListener('pointerup', ended, true);
      document.removeEventListener('pointercancel', ended, true);
    };
    // The click comes after the press is let go: with a mouse in the same turn, on a touch screen often later (review
    // nit 2). Take it down once that click has been taken, or, with no click (a scroll), at the first event that comes
    // more than CLICK_WAIT_MS after the press ends, which goes through. No timer: one would outlive the pop-up (#1537).
    const ended = () => {
      pressEnded ??= performance.now();
    };
    const waitOver = () => pressEnded !== null && performance.now() - pressEnded > CLICK_WAIT_MS;
    const swallowLate = (e: Event) => {
      if (waitOver()) stopSwallowing();
      else swallow(e);
    };
    const swallowClick = (e: Event) => {
      if (!waitOver()) swallow(e);
      stopSwallowing();
    };
    const press = (e: PointerEvent) => {
      pressed = true;
      const control = controlAt(e.target);
      // A button's press is its own: nothing of it is taken, so a scroll or a drag from there goes on too. On the button
      // that opened it, the pop-up stays until the click or, with no tap, until the press ends elsewhere (`letGo`).
      held = control !== null && opens(control, anchor);
      if (control) return held ? undefined : onClose();
      swallow(e);
      swallowing = true;
      document.addEventListener('click', swallowClick, true);
      document.addEventListener('mousedown', swallowLate, true);
      document.addEventListener('mouseup', swallowLate, true);
      document.addEventListener('pointerup', ended, true);
      // A press the browser takes over (a scroll) brings no click: stop taking clicks all the same.
      document.addEventListener('pointercancel', ended, true);
      onClose();
    };
    // A press on its own button that was no tap closes it too: a scroll the browser took over, or a drag let go elsewhere.
    const letGo = (e: PointerEvent) => {
      const control = controlAt(e.target);
      if (held && (e.type === 'pointercancel' || !control || !opens(control, anchor))) onClose();
      held = false;
    };
    // The click of a tap on its own button; or one with no press before it: Enter or Space on a button, Enter in a
    // form's field, a screen reader's tap. It acts as always.
    const click = (e: MouseEvent) => {
      // Of a tap that began before the pop-up opened (an error came back meanwhile): it has not been read yet.
      if (swallowing || (!pressed && e.detail !== 0)) return;
      const control = controlAt(e.target);
      if (control && opens(control, anchor)) closedByItsButton(anchor, title, why);
      onClose();
    };
    const key = (e: KeyboardEvent) => {
      // Enter held down on a button or in a form's field clicks again and again: it must not close and open in turn.
      if (e.key === 'Enter' && e.repeat && !(e.target instanceof HTMLTextAreaElement)) return swallow(e);
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      onClose();
    };
    document.addEventListener('pointerdown', press, true);
    document.addEventListener('pointerup', letGo, true);
    document.addEventListener('pointercancel', letGo, true);
    document.addEventListener('click', click, true);
    document.addEventListener('keydown', key, true);
    return () => {
      document.removeEventListener('pointerdown', press, true);
      document.removeEventListener('pointerup', letGo, true);
      document.removeEventListener('pointercancel', letGo, true);
      document.removeEventListener('click', click, true);
      document.removeEventListener('keydown', key, true);
      // A swallow already armed lives on until its click has gone by (the pop-up closes at the press, before it).
      if (!swallowing) stopSwallowing();
    };
  }, [anchor, onClose, title, why]);

  // cs-45: portalled out of any kept tab. While its button's tab is hidden it is not drawn at all: callers open it only
  // for a button `onScreen`, and it closes as soon as the tab hides (`useAnchored`), so it never stands over another tab.
  return createPortal(
    <div
      ref={card}
      className={`button-tip${faces}`}
      data-side={side}
      style={style}
      tabIndex={takeFocus ? -1 : undefined}
    >
      <TipWords title={title} why={why} />
    </div>,
    document.body,
  );
}
