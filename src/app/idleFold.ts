// "Fold the header when idle" (FB-14, #1412; ff-6; page 94 ⚑6): the GM's switch in This device, off unless the GM turns
// it on. Kept on the device, as the theme and the text size are (nothing is sent to the server, no migration). Browser
// storage may be missing or blocked (private browsing): then the switch still works until the app is closed.
import { useSyncExternalStore } from 'react';

const STORAGE_KEY = 'grimoire.idleFold';

let fallback = false;
const listeners = new Set<() => void>();

/** Whether the GM's header folds when idle on this device: off unless turned on. */
export function getIdleFold(): boolean {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved !== null) return saved === 'on';
  } catch {
    // Storage can be blocked; fall back to this visit's choice.
  }
  return fallback;
}

export function setIdleFold(on: boolean): void {
  fallback = on;
  try {
    localStorage.setItem(STORAGE_KEY, on ? 'on' : 'off');
  } catch {
    // Not remembered on this device; still in force until the app is closed.
  }
  listeners.forEach((listen) => listen());
}

function subscribe(listen: () => void): () => void {
  listeners.add(listen);
  return () => listeners.delete(listen);
}

/** The switch's state and its setter: the switch in the menu and the Scene's fold read the same value. */
export function useIdleFold(): [boolean, (on: boolean) => void] {
  return [useSyncExternalStore(subscribe, getIdleFold, () => false), setIdleFold];
}
