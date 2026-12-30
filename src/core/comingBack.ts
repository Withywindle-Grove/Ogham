// The device coming back to the app (#1602). A phone or tablet pauses the live connection while the screen is locked or
// another app is in front (A12). Coming back fires up to three events (visible, focused, online): together they count
// as one return.

/** Events this soon after a return's first event (ms) belong to that return. */
export const RETURN_WINDOW = 250;
/** The channels are opened afresh after a random wait up to this long (ms), so devices unlocked together do not all join at once. */
export const REJOIN_SPREAD = 300;
/** How long the old channels stay open once the new ones have joined (ms): a channel can say so a moment before the server sends it changes. */
export const HAND_OVER = 5000;

// When the device last went offline (ms since the epoch; 0: not since the app opened). Heard from the app's start, so a part
// drawn later knows it too. Node runs this file as well (the pack checker), with no window.
let offlineAt = typeof navigator !== 'undefined' && navigator.onLine === false ? Date.now() : 0;
if (typeof window !== 'undefined') window.addEventListener('offline', () => (offlineAt = Date.now()));

/** Whether what was read by a read sent at `sentAt` may be old: the device is offline, or was since then (#2687). */
export const mayBeOld = (sentAt: number): boolean => navigator.onLine === false || sentAt < offlineAt;

/**
 * Listens now, and afresh once per return. `listen` opens the channels, calls `joined` once they are in (later, never
 * inside `listen` itself), and gives back what closes them. On a return, `back` runs at once, in the event itself, so
 * nothing (a tap) comes before the reload (pa-2); `listen` runs again after the random wait. The channels before stay
 * open until HAND_OVER after the new ones are in, so a connection that never slept goes on hearing; a change may be
 * heard on both. Gives back the function that stops it all.
 */
export function listenAcrossReturns(listen: (joined: () => void) => () => void, back: () => void): () => void {
  let close = listen(() => undefined);
  // Closes the new channels while they are still joining; null when none are.
  let joining: (() => void) | null = null;
  // What closes the old channels, while they stay open beside the new ones: each has its own time.
  const leaving = new Map<() => void, ReturnType<typeof setTimeout>>();
  const leave = (old: () => void) => {
    clearTimeout(leaving.get(old));
    leaving.delete(old);
    old();
  };
  const rejoin = () => {
    joining?.();
    const closeNew = listen(() => {
      if (joining !== closeNew) return;
      leaving.set(close, setTimeout(leave, HAND_OVER, close));
      close = closeNew;
      joining = null;
    });
    joining = closeNew;
  };

  // The wall clock and not a timer: timers stand still while a device sleeps.
  let last = { at: -Infinity, offline: false };
  let waiting: ReturnType<typeof setTimeout> | undefined;
  const woke = (event: Event) => {
    if (document.visibilityState === 'hidden') return;
    const now = Date.now();
    const since = now - last.at;
    // What was sent while offline failed: the network coming back is a return of its own.
    const network = event.type === 'online' && last.offline;
    if (since >= 0 && since < RETURN_WINDOW && !network) return;
    last = { at: now, offline: !navigator.onLine };
    clearTimeout(waiting);
    waiting = setTimeout(rejoin, Math.random() * REJOIN_SPREAD);
    back();
  };
  const wentOffline = () => {
    last.offline = true;
  };
  document.addEventListener('visibilitychange', woke);
  window.addEventListener('focus', woke);
  window.addEventListener('online', woke);
  window.addEventListener('offline', wentOffline);
  return () => {
    clearTimeout(waiting);
    joining?.();
    joining = null;
    for (const old of [...leaving.keys()]) leave(old);
    close();
    document.removeEventListener('visibilitychange', woke);
    window.removeEventListener('focus', woke);
    window.removeEventListener('online', woke);
    window.removeEventListener('offline', wentOffline);
  };
}
