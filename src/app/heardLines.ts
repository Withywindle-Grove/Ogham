// The log's lines as this device hears them, told at once: the counts of campaignLog.tsx wait for a burst to settle. For
// what is read ahead of a tap and must not outlive a change (travelAhead.ts, #2314).
import type { LoggedChange } from '../core/events.ts';

type Listener = (event: LoggedChange | null) => void;
const listeners = new Map<string, Set<Listener>>();

/** A line of the campaign's log was heard; null: lines may have been missed (the app was away). */
export function lineHeard(campaignId: string, event: LoggedChange | null): void {
  for (const listener of [...(listeners.get(campaignId) ?? [])]) listener(event);
}

/** Calls `listener` for each line of the campaign heard from now on. Returns a function that stops it. */
export function onLineHeard(campaignId: string, listener: Listener): () => void {
  const of = listeners.get(campaignId) ?? new Set<Listener>();
  listeners.set(campaignId, of.add(listener));
  return () => {
    of.delete(listener);
    if (of.size === 0 && listeners.get(campaignId) === of) listeners.delete(campaignId);
  };
}
