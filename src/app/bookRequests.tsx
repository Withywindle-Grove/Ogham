// A request in the GM's place text (#2417; docs/design/rulings/requests-as-quests-2026-12-28.md): a call to adventure of the
// pack that the place's words link. Whether the link leads to one, whether it was told, and the pop-up that asks who hears
// it, straight over the page. It reads nothing as the page opens: the hooks and the sends are the ones that the page's
// "Calls to adventure" line reads (`useSharedCalls`). A hook no pack has, or one switched off and never sent, is none.
import { useCallback, useState, type ReactNode } from 'react';
import type { CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import type { TimeUnits } from '../modules/expedition/clock.ts';
import type { Giving } from '../modules/expedition/treasureHere.ts';
import { sendsOf } from '../modules/library/callsToAdventure.ts';
import type { RequestLinks } from './bookLinkTaps.ts';
import { refusedAt, type Standing } from './bookStanding.ts';
import type { SharedCalls } from './CallsToAdventure.tsx';
import { HooksAndRumours } from './HooksAndRumours.tsx';
import type { AtHandRead } from './placeLinesAtHand.ts';

/** The pop-up's words where the campaign's lengths of time are not read, so no day can be said. */
export const RULES_UNREAD = "The campaign's rules can't be read just now. Try again in a moment.";

/** A pack's hook, by its pack's row and its id. */
interface HookAt {
  packId: string;
  id: string;
}

export interface BookRequests extends RequestLinks {
  sheet: ReactNode;
}

export function useBookRequests({
  db,
  user,
  campaignId,
  units,
  standing,
  read,
  calls,
  explain,
}: {
  db: Db;
  user: CurrentUser;
  campaignId: string;
  units: TimeUnits | null;
  standing: Standing;
  /** The campaign's entries: they say that a hook is there until `calls` is read. */
  read: AtHandRead | null;
  calls: SharedCalls;
  explain: (title: string, why: string, button?: Element | null) => void;
}): BookRequests {
  const [opened, setOpened] = useState<HookAt | null>(null);
  const known = calls.read === 'error' ? null : calls.read;
  const has = useCallback(
    (packId: string, id: string) =>
      known ? known.adventures.some((a) => a.packId === packId && a.hooks.some((h) => h.id === id)) : (read?.entries.some((e) => e.kind === 'adventureHook' && e.packId === packId && e.packEntryId === id) ?? false),
    [known, read],
  );
  const telling = (packId: string, id: string): Giving => {
    if (standing.ahead) return 'none';
    if (!known || standing.coming) return 'unread';
    return sendsOf(known.sends, packId, id).length > 0 ? 'given' : 'toGive';
  };
  const open = (packId: string, id: string, at: Element) => {
    // A send keeps the party's place, so a place read ahead tells nothing.
    const no = refusedAt(standing, 'tell');
    if (no) return explain(no.title, no.why, standing.ahead ? null : at);
    if (!units) return explain(RULES_UNREAD, '', at);
    setOpened({ packId, id });
  };
  const sheet = opened && units && <HooksAndRumours db={db} user={user} campaignId={campaignId} units={units} only={{ packId: opened.packId, hookId: opened.id, onTold: calls.again }} onClose={() => setOpened(null)} />;
  return { has, telling, open, sheet };
}
