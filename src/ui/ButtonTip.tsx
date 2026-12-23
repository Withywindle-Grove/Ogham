// The pop-up from the button (page 92 part 2, ⚑ 10, 2026-12-17; frames 92-8 and 92-P3; replaces hr10-1's centred
// pop-up for a blocked button): a small card that points at the tapped button, above it or below it, whichever side has
// room, with the reason in bold and, where there is one, a second line. No timer and no bar. The next tap anywhere
// closes it, and that tap does nothing else; Escape closes it; it goes when its button leaves the page. A screen reader
// hears it as a status at once. Opened by `useBlockedSheet`'s `explain` when the caller gives the tapped button.
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { onScreen } from './onScreen.ts';
import './ButtonTip.css';

interface Box {
  top: number;
  left: number;
  width: number;
  height: number;
  bottom: number;
  right: number;
}

/** What the point needs before the tip's edge, in px: half a turned 16 px square (12) and the round corner (8). */
const POINT_ROOM = 20;

/**
 * Where the pop-up stands: above the button when the tip fits between the screen's top margin and the button, else
 * below it; its left edge at the button's, kept inside the margins; `point` is where its pointer stands from its left
 * edge, aimed at the button's middle, or at the tip's own where that middle is past the tip (or on its round corner).
 */
export function tipPlace({
  button,
  tip,
  view,
  margin,
  gap,
}: {
  button: Box;
  tip: { width: number; height: number };
  view: { width: number; height: number };
  margin: number;
  gap: number;
}): { side: 'above' | 'below'; top: number; left: number; point: number } {
  const above = button.top - gap - tip.height >= margin;
  const top = above ? button.top - gap - tip.height : button.bottom + gap;
  const left = Math.max(margin, Math.min(button.left, view.width - margin - tip.width));
  const middle = button.left + button.width / 2 - left;
  // A wide button's middle (a place's box of words, #1671) can be past the tip: then the point stands at the tip's own.
  const point = button.width > tip.width && middle > tip.width - POINT_ROOM ? tip.width / 2 : middle;
  return { side: above ? 'above' : 'below', top, left, point };
}

/** Read a length token (a `px` custom property) from the page, or the fallback where nothing is laid out. */
function tokenPx(name: string, fallback: number): number {
  const read = parseFloat(getComputedStyle(document.documentElement).getPropertyValue(name));
  return Number.isFinite(read) ? read : fallback;
}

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

export function ButtonTip({ title, why, anchor, onClose }: { title: string; why: string; anchor: Element; onClose: () => void }) {
  const card = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState<ReturnType<typeof tipPlace> | null>(null);

  useLayoutEffect(() => {
    const place = () => {
      const tip = card.current;
      if (!tip) return;
      const box = tip.getBoundingClientRect();
      const next = tipPlace({
        button: anchor.getBoundingClientRect(),
        tip: { width: box.width, height: box.height },
        view: { width: document.documentElement.clientWidth || window.innerWidth, height: window.innerHeight },
        margin: tokenPx('--gutter', 16),
        gap: tokenPx('--space-3', 12),
      });
      setAt((was) => (was && was.side === next.side && was.top === next.top && was.left === next.left && was.point === next.point ? was : next));
    };
    place();
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => {
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
    };
  }, [anchor, title, why]);

  useEffect(() => {
    // The next tap anywhere closes it and does nothing else: its press and its click are taken before the page hears them.
    const swallow = (e: Event) => {
      e.stopPropagation();
      e.preventDefault();
    };
    let swallowing = false;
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
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      onClose();
    };
    // It never points at nothing: when its button leaves the page, or its kept tab hides, it goes too.
    const watch = typeof MutationObserver !== 'undefined' ? new MutationObserver(() => !onScreen(anchor) && onClose()) : null;
    watch?.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden', 'inert'] });
    document.addEventListener('pointerdown', press, true);
    document.addEventListener('keydown', key, true);
    return () => {
      watch?.disconnect();
      document.removeEventListener('pointerdown', press, true);
      document.removeEventListener('keydown', key, true);
      // A swallow already armed lives on until its click has gone by (the pop-up closes at the press, before it).
      if (!swallowing) stopSwallowing();
    };
  }, [anchor, onClose]);

  // cs-45: portalled out of any kept tab. While its button's tab is hidden it is not drawn at all: callers open it only
  // for a button `onScreen`, and it closes as soon as the tab hides (the watch above), so it never stands over another tab.
  return createPortal(
    <div
      ref={card}
      className="button-tip"
      data-side={at?.side ?? 'above'}
      style={at ? { top: `${at.top}px`, left: `${at.left}px`, ['--button-tip-point' as string]: `${at.point}px` } : { visibility: 'hidden' }}
    >
      <TipWords title={title} why={why} />
    </div>,
    document.body,
  );
}
