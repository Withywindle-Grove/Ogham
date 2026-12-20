// The party's light, from the time strip to the GM's place page (GP5 #1389; pp93-1, gpp-12; frames 93-21 to 93-22b):
// the strip (SceneTime) works out each group's light as its Light fact did (the lit lights with their steps left, the
// Scene's dark-group rule, the waiting tag while the move's read is out, the light types' rule lines) and offers it
// here; the place page's Light tile reads it. As sceneMove.tsx: without the provider (a players' screen, a test with
// the page alone) nothing is shared and the page draws no Light tile.
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { LightGroup, LightRuleLine } from '../modules/expedition/sceneTop.ts';
import type { LinkDetails } from './LinkedNote.tsx';

/** What the strip offers the place page: null where no Light fact stands (no expedition, no session, a town's mode). */
export interface SceneLight {
  groups: readonly LightGroup[];
  /** The mode's step word ("turn"). */
  stepWord: string;
  /** After Next turn, until the Scene's read of what the move brought lands (DC4, MOVE_BRINGS): the dashed tag. */
  waiting: boolean;
  /** The lit light types' rules (pp-15), with their link marks. */
  rules: readonly LightRuleLine[];
  links: LinkDetails | null;
}

const LightContext = createContext<{ light: SceneLight | null; setLight: (light: SceneLight | null) => void } | null>(null);

// The strip builds its light afresh each render: its words decide whether it changed (the links reader by its own
// identity), so a new object with the same words never starts another render.
const sameLight = (a: SceneLight | null, b: SceneLight | null) =>
  a === b || (a !== null && b !== null && a.links === b.links && JSON.stringify({ ...a, links: null }) === JSON.stringify({ ...b, links: null }));

export function SceneLightProvider({ children }: { children: ReactNode }) {
  const [light, setLightNow] = useState<SceneLight | null>(null);
  const setLight = useCallback((next: SceneLight | null) => setLightNow((was) => (sameLight(was, next) ? was : next)), []);
  const shared = useMemo(() => ({ light, setLight }), [light, setLight]);
  return <LightContext.Provider value={shared}>{children}</LightContext.Provider>;
}

/** The time strip offers its light (null: none to state); it is taken back when the strip goes. */
export function useSceneLightOffer(light: SceneLight | null): void {
  const setLight = useContext(LightContext)?.setLight;
  useEffect(() => {
    if (setLight) setLight(light);
  });
  useEffect(() => (setLight ? () => setLight(null) : undefined), [setLight]);
}

/** The hook as a part, for a strip that draws it only once its reads are in (no hook after its early returns). */
export function SceneLightOffer({ light }: { light: SceneLight | null }): null {
  useSceneLightOffer(light);
  return null;
}

/** The light the strip offers, or null (none to state, or no strip). */
export function useSceneLight(): SceneLight | null {
  return useContext(LightContext)?.light ?? null;
}
