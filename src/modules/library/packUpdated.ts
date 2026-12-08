// Told each time an Update, or its Undo, has saved a pack (#574; `updatePack`, library.ts). The campaigns using the pack
// may be closed (an Update from the Rules library), so their log lines reach no screen: the app forgets the setting
// rules it keeps for every campaign (campaignSetting.ts), and a campaign opened again reads the pack's parts as they
// are now.

const listeners = new Set<() => void>();

/** Calls `listener` each time an Update or its Undo has saved a pack. Returns a function that stops it. */
export function onPackUpdated(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** An Update or its Undo has saved a pack: each listener is told. */
export function packWasUpdated(): void {
  for (const listener of [...listeners]) listener();
}
