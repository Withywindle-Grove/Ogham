// The Scene's header, the GM's and a player's (scene-build SB2; #1670): the top row leaves four places, the session, the
// time diagram, the date and the ⋯, and the Scene fills them (SceneBarWords.tsx, `SceneHeaderParts`), so one Scene owns
// its words and its taps. As headerFold.tsx's slots: a place is there only while the row draws it (not while the GM's
// header is folded to its strip, nor on another tab).
import { createContext, useContext, useId, useMemo, useState, type ReactNode } from 'react';

export interface SceneSlots {
  session: HTMLElement | null;
  diagram: HTMLElement | null;
  date: HTMLElement | null;
  menu: HTMLElement | null;
}

export interface SceneHeader {
  /** The top row keys its places by it: two tabs kept drawn each have places of their own, so the hidden one never writes in the shown one's (#1833). */
  id: string;
  slots: SceneSlots;
  setSession: (el: HTMLElement | null) => void;
  setDiagram: (el: HTMLElement | null) => void;
  setDate: (el: HTMLElement | null) => void;
  setMenu: (el: HTMLElement | null) => void;
}

const HeaderContext = createContext<SceneHeader | null>(null);

/** The host's: the campaign's screen makes it, gives it to its top row (`scene`) and to what is inside. */
export function useSceneHeaderHost(): SceneHeader {
  const id = useId();
  const [session, setSession] = useState<HTMLElement | null>(null);
  const [diagram, setDiagram] = useState<HTMLElement | null>(null);
  const [date, setDate] = useState<HTMLElement | null>(null);
  const [menu, setMenu] = useState<HTMLElement | null>(null);
  return useMemo(() => ({ id, slots: { session, diagram, date, menu }, setSession, setDiagram, setDate, setMenu }), [id, session, diagram, date, menu]);
}

export function SceneHeaderProvider({ header, children }: { header: SceneHeader; children: ReactNode }) {
  return <HeaderContext.Provider value={header}>{children}</HeaderContext.Provider>;
}

/** The header round the Scene; null where there is none (the Scene alone in a test, the gallery). */
export function useSceneHeader(): SceneHeader | null {
  return useContext(HeaderContext);
}

/** One of the four places, drawn by the top row: empty until the Scene fills it. */
export function ScenePlace({ fill, className }: { fill: (el: HTMLElement | null) => void; className: string }) {
  return <span ref={fill} className={className} />;
}
