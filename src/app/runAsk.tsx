// An encounter made at a place whose run of sheets opens over its card once the card is drawn (EN5: Start encounter on
// the place card's foot, beside the Scene's waiting cards). The place page asks; the cards' run host (EncounterLoop)
// opens it and clears the ask. Provided inside SceneWaitingProvider.
import { createContext, useContext, useMemo, useState, type ReactNode } from 'react';

interface RunAsk {
  asked: string | null;
  ask: (encounterId: string | null) => void;
}
const RunAskContext = createContext<RunAsk | null>(null);
const noAsk = () => undefined;

export function RunAskProvider({ children }: { children: ReactNode }) {
  const [asked, setAsked] = useState<string | null>(null);
  const value = useMemo(() => ({ asked, ask: setAsked }), [asked]);
  return <RunAskContext.Provider value={value}>{children}</RunAskContext.Provider>;
}

/** The place page's way to ask for a run over a new card; nothing happens without a provider. */
export function useAskRun(): (encounterId: string | null) => void {
  return useContext(RunAskContext)?.ask ?? noAsk;
}

/** The encounter whose run is asked for (null: none). */
export function useAskedRun(): string | null {
  return useContext(RunAskContext)?.asked ?? null;
}
