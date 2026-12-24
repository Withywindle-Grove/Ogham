// What stands of the Scene's suggestions, for whoever may be asked, the caller's player (PlayersSuggestions.tsx) and the
// GM (GmSuggestions.tsx), and for a player whose dungeon map is open (#1794). Scene-build SB16; #1690.
import { useEffect, useRef, useState } from 'react';
import type { Db } from '../core/supabase.ts';
import { loadSceneSuggestions, type SceneSuggestion } from '../modules/expedition/sceneSuggestions.ts';
import { useLogVersion, useSuggestionsVersion } from './campaignLog.tsx';

const NONE: readonly SceneSuggestion[] = [];

/**
 * The suggestions the reader may read, the newest first; none until read, and none while not `active`. Read again with a
 * line about a suggestion, and when who is in the group (`who`) changes. Once one has stood, with every line: the move,
 * the rest or the wait that ends it writes the players no line of its own, and neither does the GM's Undo that gives it
 * back. A read that failed keeps the last list, and the next line reads again. `drop` takes one out at once, before its
 * line comes, and gives what puts it back. `reload` reads again at once: what was just sent stands when it is done, also
 * where a line of the log has read again meanwhile (the newest read is waited for).
 */
export function useSuggestionsRead(db: Db, campaignId: string, active: boolean, who = ''): { standing: readonly SceneSuggestion[]; drop: (id: string) => () => void; reload: () => Promise<void> } {
  const about = useSuggestionsVersion();
  const line = useLogVersion();
  const [read, setRead] = useState<{ of: string; list: readonly SceneSuggestion[] } | null>(null);
  const newest = useRef(0);
  const again = useRef(false);
  const load = useRef<() => Promise<void>>(() => Promise.resolve());
  /** The newest read, which one that was overtaken waits for. */
  const reading = useRef<Promise<void>>(Promise.resolve());
  useEffect(() => {
    // One has stood since this reader came, or nobody knows yet: a line that comes with the read on its way reads again.
    let stood = false;
    load.current = () => {
      const mine = (newest.current += 1);
      again.current = true;
      reading.current = loadSceneSuggestions(db, campaignId).then((list) => {
        if (mine !== newest.current) return reading.current;
        stood ||= list === null || list.length > 0;
        again.current = stood;
        if (list) setRead({ of: campaignId, list });
      });
      return reading.current;
    };
    return () => {
      // Whatever is on its way is for another reader now.
      newest.current += 1;
      reading.current = Promise.resolve();
      again.current = false;
      load.current = () => Promise.resolve();
    };
  }, [db, campaignId, active]);
  useEffect(() => {
    if (active) void load.current();
  }, [db, campaignId, active, about, who]);
  useEffect(() => {
    if (again.current) void load.current();
  }, [line]);
  return {
    standing: active && read?.of === campaignId ? read.list : NONE,
    reload: () => load.current(),
    drop: (id) => {
      const one = read?.list.find((s) => s.id === id);
      setRead((was) => was && { ...was, list: was.list.filter((s) => s.id !== id) });
      return () => setRead((was) => (one && was && !was.list.some((s) => s.id === id) ? { ...was, list: [...was.list, one].sort((a, b) => b.saidAt.localeCompare(a.saidAt)) } : was));
    },
  };
}
