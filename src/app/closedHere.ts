// What a person closed on this device (scene-build SB19; #1687): "Time is up!", and the GM's line with a vote's result.
// Each closes for that person only, so nothing is sent. The mark is kept in the browser's storage under their own id and
// holds after a reload. Without storage (private browsing) it holds until the page is left.
import { useMemo, useState } from 'react';

const STORAGE_KEY = 'grimoire.closedHere';
/** How many marks the device keeps, the newest. */
const KEEP = 100;

function readClosed(): string[] {
  try {
    const kept: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]');
    return Array.isArray(kept) ? kept.filter((id): id is string => typeof id === 'string') : [];
  } catch {
    return [];
  }
}

/** Whether `what` is closed for this person in this campaign, and the way to close it. */
export function useClosedHere(userId: string, campaignId: string): { closed: (what: string) => boolean; close: (what: string) => void } {
  const [marks, setMarks] = useState(readClosed);
  return useMemo(() => {
    const markOf = (what: string) => `${userId}:${campaignId}:${what}`;
    return {
      closed: (what) => marks.includes(markOf(what)),
      close: (what) => {
        const next = [...new Set([...readClosed(), ...marks, markOf(what)])].slice(-KEEP);
        try {
          localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
        } catch {
          // Not kept: it holds until the page is left.
        }
        setMarks(next);
      },
    };
  }, [marks, userId, campaignId]);
}
