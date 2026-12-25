// The find card's hosts off the Pack tab (K18c and K18d of docs/specs/scene-pack.md, pieces E and G; page 45, approved
// 2026-11-26; page 51, approved 2026-11-28): "Got it" as both write it, and the card on every other tab of the Player
// screen, which keeps the reader's scroll position as it arrives (p45-19).
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { markFindsSeen } from '../modules/characters/findsSeen.ts';
import { tappedButton, useRefusal } from '../ui/refusal.tsx';
import { useOnline } from '../ui/creation.tsx';
import { useLogChanged } from './campaignLog.tsx';
import { FindCard } from './FindCard.tsx';
import { FINDS_NOT_MARKED, type PackFinds, type PlayerFinds } from './packFinds.ts';
import { registry } from './services.ts';

/**
 * "Got it" off the Pack: the mark once, with no toast and no Undo, then `onMarked` (the host empties its card) and the
 * log's reload, so the count, the Pack's tags and the other cards follow. Offline it writes nothing and asks for FD9's
 * box, which goes once she is back online (FD9b C); a refusal keeps the card, and says why in the pop-up from Got it
 * while it is on screen, else the error toast (p45-24; 92-8, review Important 5). Render `tip` beside the card.
 */
export function useFindsGotIt(db: Db, user: CurrentUser, onMarked: () => void): { gotIt: (finds: PackFinds) => void; offlineBox: boolean; tip: ReactNode } {
  const logChanged = useLogChanged();
  const { tip, failed } = useRefusal();
  const online = useOnline();
  const [boxAsked, setBoxAsked] = useState(false);
  const [wasOnline, setWasOnline] = useState(online);
  if (online !== wasOnline) {
    setWasOnline(online);
    if (online) setBoxAsked(false);
  }
  // One mark a tap: a second tap while the first is on its way writes nothing more.
  const marking = useRef(false);
  async function mark(finds: PackFinds) {
    if (!online) return setBoxAsked(true);
    if (marking.current) return;
    marking.current = true;
    const button = tappedButton();
    const done = await runCommand(registry, db, user, markFindsSeen, { character: finds.character });
    marking.current = false;
    if (!done.ok) return failed(FINDS_NOT_MARKED, button);
    onMarked();
    logChanged();
  }
  return { gotIt: (finds) => void mark(finds), offlineBox: boxAsked && !online, tip };
}

/** Whether the page, or a box that scrolls around `el`, has been scrolled down from its very top. */
function scrolledDown(el: Element): boolean {
  for (let box = el.parentElement; box; box = box.parentElement) if (box.scrollTop > 0) return true;
  return (document.scrollingElement?.scrollTop ?? 0) > 0;
}

/**
 * The first element after the card's host that has a box of its own, the row the hold keeps in place. A wrapper drawn
 * as `display: contents` (the host itself, the tab's pop-up host) or hidden has none, so its own first child with a box
 * stands in for it.
 */
function boxAfter(host: Element | null): Element | null {
  const first = (from: Element | null): Element | null => {
    for (let el = from; el; el = el.nextElementSibling) {
      const display = getComputedStyle(el).display;
      if (display === 'none') continue;
      if (display !== 'contents') return el;
      const inner = first(el.firstElementChild);
      if (inner) return inner;
    }
    return null;
  };
  return first(host?.nextElementSibling ?? null);
}

/** The box that holds the card: the nearest around its host that is a box (a `display: contents` wrapper has no place). */
function boxAround(host: Element | null): Element | null {
  let box = host?.parentElement ?? null;
  while (box && getComputedStyle(box).display === 'contents') box = box.parentElement;
  return box;
}

/** The nearest box around `el` that has been scrolled (a column that scrolls by itself), or the page. */
function scrollerOf(el: Element): Element | null {
  for (let box = el.parentElement; box; box = box.parentElement) if (box.scrollTop > 0) return box;
  return document.scrollingElement;
}

/**
 * The find card on every tab but the Scene and the Pack (K18c; FD1b, FD1c B, 51-1 A, 51-2 A): the Player screen's one
 * read (`usePackFinds`) drawn as K18b's card, in its own status region kept on the page while nothing is new, so it
 * arrives behind any open pop-up or sheet, with no toast (p45-13). Its host places it: first in the right column on a
 * tablet, above the tab's own content in one column. When it arrives, grows or goes, the tab's content under it stays
 * where the reader had it (p45-19), unless she is at the very top, where it pushes the page down as on the Pack (FD10b). Null where the screen reads nothing (another player, the GM's view).
 */
export function useTabFindCard({
  db,
  user,
  finds,
  onSeen,
  onOpenPack,
}: {
  db: Db;
  user: CurrentUser;
  finds: PlayerFinds | null;
  /** Empties the card at once after "Got it" (`usePackFinds`' second value). */
  onSeen: () => void;
  /** "and N more" (p45-16): the Pack at its new rows. */
  onOpenPack: () => void;
}): ReactNode {
  const { gotIt, offlineBox, tip } = useFindsGotIt(db, user, onSeen);
  const box = useRef<HTMLDivElement | null>(null);
  // The first row after the card with a box (the tab's own content) and how far it stood below the top of the box that
  // holds the card, noted after each draw; when the card changes, the page scrolls by the change, so that row stays
  // where it was. Never its place on the screen: a draw between a scroll and its scroll event would then read the
  // reader's own scroll as a move, and undo it (#1849).
  const anchor = useRef<{ el: Element; below: number } | null>(null);
  useLayoutEffect(() => {
    const was = anchor.current;
    const el = boxAfter(box.current);
    const holder = boxAround(box.current);
    if (!el || !holder) {
      anchor.current = null;
      return;
    }
    const below = el.getBoundingClientRect().top - holder.getBoundingClientRect().top;
    if (was?.el === el && below !== was.below && scrolledDown(el)) {
      const scroller = scrollerOf(el);
      if (scroller) scroller.scrollTop += below - was.below;
    }
    anchor.current = { el, below };
  });
  if (!finds) return tip;
  return (
    <div className="find-card-host" ref={box}>
      {tip}
      <FindCard
        entries={finds.entries}
        words={{ names: finds.names, coinWords: finds.coinWords, when: finds.when, now: finds.readAt }}
        onGotIt={() => gotIt(finds)}
        onMore={onOpenPack}
        offlineBox={offlineBox}
      />
    </div>
  );
}
