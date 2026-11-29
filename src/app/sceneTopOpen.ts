// The Scene top's fold, remembered on the device (B12b; Francis 2026-11-19, "Yes, remember it"; d5-10, 2026-11-20).
// The first time on a device the top starts open, on a phone as on a tablet; after that it opens as the GM left it, when
// the GM leaves the Scene and comes back, starts another expedition or opens the app again. One memory for the device,
// not one for each campaign (as the rail's fold, `src/ui/navCollapsed.ts`, and the Pack's groups, `packOpen.ts`), and
// nothing is sent to the server. The device keeps 'open' or 'folded'; nothing kept reads open. Browser storage may be
// missing or blocked (private browsing): then the top starts open each time and still folds while the Scene is open.
// The players' top folds too (sf-11; page 44, PS2 A, approved 2026-11-26), "each device's own", with its own memory
// (the spec's Further Notes; 09, 2026-11-28): a device used both as GM and as a player keeps each top as it was left.
import { useState } from 'react';

/** Which top: the GM's band, or the players' (theirs, and the GM's view as a player). */
export type SceneTop = 'gm' | 'players';

const STORAGE_KEYS: Record<SceneTop, string> = { gm: 'grimoire.sceneTopOpen', players: 'grimoire.playersTopOpen' };

/** Whether the top opens: as it was left on this device, else open. */
export function getSceneTopOpen(top: SceneTop = 'gm'): boolean {
  try {
    return localStorage.getItem(STORAGE_KEYS[top]) !== 'folded';
  } catch {
    return true;
  }
}

export function setSceneTopOpen(open: boolean, top: SceneTop = 'gm'): void {
  try {
    localStorage.setItem(STORAGE_KEYS[top], open ? 'open' : 'folded');
  } catch {
    // Not remembered on this device; the fold still applies until the Scene is left.
  }
}

/** The top's fold and its setter (which also remembers it on this device), for the GM's top or the players'. */
export function useSceneTopOpen(top: SceneTop = 'gm'): [boolean, (open: boolean) => void] {
  const [kept, setKept] = useState(() => ({ top, open: getSceneTopOpen(top) }));
  // The other top read afresh if the screen turns from one to the other.
  const open = kept.top === top ? kept.open : getSceneTopOpen(top);
  return [
    open,
    (next: boolean) => {
      setSceneTopOpen(next, top);
      setKept({ top, open: next });
    },
  ];
}
