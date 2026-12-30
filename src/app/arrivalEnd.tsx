// End expedition from the arrival in a town (#2252; docs/specs/town.md, TWN6). The arrival covers the whole screen, on
// any tab; the end itself, with its summary, its toast and its Undo, is the time strip's (SceneTime.tsx), which is there
// only while the Scene is open. So the strip offers its end here, the GM's campaign offers the way to the Scene, and an
// end asked for on another tab goes to the Scene first and is made as soon as the strip can.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, type ReactNode } from 'react';

/** Ends the expedition at the town `placeId`; false when it didn't (it says why, from `button`). */
export type EndInTown = (placeId: string, button: Element | null) => Promise<boolean>;

interface Doors {
  offer: (end: EndInTown) => () => void;
  toScene: (go: () => void) => () => void;
  ask: EndInTown;
  forget: () => void;
}
const ArrivalEndContext = createContext<Doors | null>(null);

export function ArrivalEndProvider({ children }: { children: ReactNode }) {
  const end = useRef<EndInTown | null>(null);
  const go = useRef<(() => void) | null>(null);
  const waiting = useRef<((made: EndInTown | null) => void) | null>(null);
  const doors = useMemo<Doors>(
    () => ({
      offer: (offered) => {
        end.current = offered;
        const asked = waiting.current;
        waiting.current = null;
        asked?.(offered);
        return () => {
          if (end.current === offered) end.current = null;
        };
      },
      toScene: (way) => {
        go.current = way;
        return () => {
          if (go.current === way) go.current = null;
        };
      },
      ask: async (placeId, button) => {
        const made = end.current ?? (await new Promise<EndInTown | null>((resolve) => {
          waiting.current = resolve;
          go.current?.();
        }));
        return made ? made(placeId, button) : false;
      },
      forget: () => {
        waiting.current?.(null);
        waiting.current = null;
      },
    }),
    [],
  );
  return <ArrivalEndContext.Provider value={doors}>{children}</ArrivalEndContext.Provider>;
}

/** The arrival's side: `ask` ends the expedition at the town, `forget` drops an end that still waits for the Scene. */
export function useArrivalEnd(): Pick<Doors, 'ask' | 'forget'> {
  return useContext(ArrivalEndContext)!;
}

/** The time strip's side: its end, anew each render; null while it has no expedition to end. Draws nothing. */
export function OfferArrivalEnd({ end }: { end: EndInTown | null }) {
  const doors = useContext(ArrivalEndContext);
  useEffect(() => (doors && end ? doors.offer(end) : undefined), [doors, end]);
  return null;
}

/** The GM's campaign's side: the way to the Scene from any of its tabs and screens. */
export function useWayToScene(go: () => void): void {
  const doors = useContext(ArrivalEndContext);
  const newest = useRef(go);
  useEffect(() => {
    newest.current = go;
  });
  const way = useCallback(() => newest.current(), []);
  useEffect(() => doors?.toScene(way), [doors, way]);
}
