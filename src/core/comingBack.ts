// The device coming back to the app (#1602). A phone or tablet pauses the live connection while the screen is locked or
// another app is in front (A12). Coming back fires up to three events (visible, focused, online): together they count
// as one return.

/** Events this soon after a return's first event (ms) belong to that return. */
export const RETURN_WINDOW = 250;
/** The connection is opened afresh after a random wait up to this long (ms), so devices unlocked together do not all join at once. */
export const REJOIN_SPREAD = 300;

/**
 * Once per return: `back` at once, in the event itself, so nothing (a tap) comes before the reload (pa-2); then `rejoin`
 * after the random wait. Until then the old channels stay open, so a connection that never slept misses nothing. Gives
 * back the function that stops both.
 */
export function onReturn(back: () => void, rejoin: () => void): () => void {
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
  document.addEventListener('visibilitychange', woke);
  window.addEventListener('focus', woke);
  window.addEventListener('online', woke);
  return () => {
    clearTimeout(waiting);
    document.removeEventListener('visibilitychange', woke);
    window.removeEventListener('focus', woke);
    window.removeEventListener('online', woke);
  };
}
