// One main-color button on a screen (std-26, #2457): a card's one clear end button asks for the main color here. The first
// one on the page has it; the others wait their turn in the plain look, and Move on (or the GM's main button) is quiet
// while any card asks. A pop-up over the page does not ask: it has its own main button.
//   AccentTurns: round the Scene. Inside another one it adds nothing, so the whole screen has one turn.
//   TurnButton: a card's button; `useAccentTurn` where the card draws its own. `useAccentTaken`: Move on.
import { createContext, useCallback, useContext, useLayoutEffect, useMemo, useRef, useState, type ComponentProps, type ReactNode } from 'react';

interface Turns {
  holder: Element | null;
  ask: (button: Element, keeps: boolean) => () => void;
  /** The cards may stand in another order now. */
  look: () => void;
}
const TurnsContext = createContext<Turns | null>(null);

/**
 * The first in the page's own order, one that keeps its color before the others; null for none. A card drawn but not on
 * the page (an encounter that is a bar now, `EncounterStage`) does not count.
 */
function firstOf(asking: ReadonlyMap<Element, boolean>): Element | null {
  const shown = [...asking.keys()].filter((el) => el.isConnected);
  const kept = shown.filter((el) => asking.get(el));
  const from = kept.length > 0 ? kept : shown;
  return from.reduce<Element | null>((first, el) => (!first || first.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_PRECEDING ? el : first), null);
}

export function AccentTurns({ children }: { children: ReactNode }) {
  const outer = useContext(TurnsContext);
  const asking = useRef(new Map<Element, boolean>());
  const [holder, setHolder] = useState<Element | null>(null);
  const look = useCallback(() => setHolder(firstOf(asking.current)), []);
  const ask = useCallback(
    (button: Element, keeps: boolean) => {
      asking.current.set(button, keeps);
      look();
      return () => {
        asking.current.delete(button);
        look();
      };
    },
    [look],
  );
  const own = useMemo(() => ({ holder, ask, look }), [holder, ask, look]);
  return outer ? <>{children}</> : <TurnsContext.Provider value={own}>{children}</TurnsContext.Provider>;
}

/**
 * A card's end button: put `turn` on an element round it (its card), and give the button the main color while `mine` is
 * true. `wants` false: it never asks (one of several rows, a list). `keeps`: a card that shows its color whatever else is
 * there (a vote's chosen answer), so it goes first. With no Scene round it, a button has the main color.
 */
export function useAccentTurn<T extends Element = HTMLElement>(wants = true, keeps = false): { turn: (el: T | null) => void; mine: boolean } {
  const turns = useContext(TurnsContext);
  const [el, turn] = useState<T | null>(null);
  const ask = turns?.ask;
  useLayoutEffect(() => (wants && el && ask ? ask(el, keeps) : undefined), [wants, keeps, el, ask]);
  return { turn, mine: wants && (!turns || (el !== null && turns.holder === el)) };
}

/** A card's one end button that may have the main color: it asks for it, and is plain while another has it. */
export function TurnButton({ wants = true, className = '', ...button }: ComponentProps<'button'> & { wants?: boolean }) {
  const { turn, mine } = useAccentTurn<HTMLButtonElement>(wants);
  return <button {...button} ref={turn} type={button.type ?? 'button'} className={`${mine ? 'button-primary' : 'button-secondary'} ${className}`.trim()} />;
}

/** A card on the page has the main color, so Move on is quiet. */
export const useAccentTaken = () => (useContext(TurnsContext)?.holder ?? null) !== null;

/** For a part that moves its cards, or takes them off the page, without drawing them again (the prompt slot, the encounter's stage). */
export const useAccentLook = () => useContext(TurnsContext)?.look;
