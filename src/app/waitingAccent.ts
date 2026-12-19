// Who holds the Scene's one accent (sceneWaiting.tsx's provider asks it; moved out of it for cs-10).
/**
 * Who holds the screen's one accent on Scene (one accent a screen; page 11, page 12 W1; the #785 review; st-2 on
 * page 16): Start or Resume session while no session runs; else the first action of "Waiting for you"; else Move on
 * on the place page; else Start expedition in town (`between`; downtime has no accent, T5); else none. Next turn is
 * never the accent (page 16, T1, T2).
 */
export type AccentOwner = 'session' | 'waiting' | 'move' | 'expedition' | 'none';

export function accentOwner({ running, waiting, page, between = false }: { running: boolean; waiting: boolean; page: boolean; between?: boolean }): AccentOwner {
  if (!running) return 'session';
  if (waiting) return 'waiting';
  if (page) return 'move';
  return between ? 'expedition' : 'none';
}
