// The GM's line for a suggestion (scene-build SB16; #1690; page 97, 97-G39, approved 2026-12-21): "Party will travel to
// the fish market." It stands with the GM's notices for a suggestion the caller passed on or made, or any player's while
// the group has no caller. A way's tap opens Travel, where its row glows (MoveOn.tsx); a rest's starts the night, or
// opens the Rest sheet (#1805); a wait has no sheet of the GM's, so its line is no tap. ✕ puts it away for the GM alone, and nobody is told. Nothing here moves the party.
import { useEffect, useState } from 'react';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { putAwaySceneSuggestion, type RestLength } from '../modules/expedition/sceneSuggestions.ts';
import { kindOf, SUGGEST_ICONS, suggestionLine } from '../modules/expedition/suggestionRows.ts';
import { loadWaysOn, type WayOn } from '../modules/library/waysOn.ts';
import { useToast } from '../ui/ToastHost.tsx';
import { GmNoticeSource, type GmNotice } from './gmNotices.tsx';
import { registry } from './services.ts';
import { useSuggestionsRead } from './useSuggestionsRead.tsx';

const NO_WAYS: readonly WayOn[] = [];

export function GmSuggestions({ db, user, campaignId, group, night, onTravel, onRest }: { db: Db; user: CurrentUser; campaignId: string; group: number; /** The group's night is open: what asked for it is answered (#1805). */ night: boolean; /** `place`: the place it asks for (#2255); left out for a way on. */ onTravel: (place?: { id: string; name: string }) => void; /** Left out where no rest can start: the line is then no tap. */ onRest?: (length: RestLength) => void }) {
  const show = useToast();
  const { standing, drop } = useSuggestionsRead(db, campaignId, true);
  const here = standing.filter((s) => s.to === 'gm' && s.group === group && !(night && s.rest === 'morning'));
  // The place's name is the players' own read of the ways, one request more while a way is asked for.
  // Read for each suggestion: the same way asked for again, from its other end, leads elsewhere.
  const asked = here.flatMap((s) => (s.way ? [s.id] : [])).join(' ');
  const [ways, setWays] = useState<{ of: string; list: readonly WayOn[] } | null>(null);
  useEffect(() => {
    if (!asked) return;
    let live = true;
    // Unread, the line says "move on": it names no place, and never waits.
    void loadWaysOn(db, campaignId).then((list) => live && setWays({ of: asked, list: list ?? NO_WAYS }));
    return () => {
      live = false;
    };
  }, [db, campaignId, asked]);
  const named = ways?.of === asked ? ways.list : null;
  const notices = here.flatMap((s): GmNotice[] => {
    if (s.way && !named) return [];
    const kind = kindOf(s);
    return [
      {
        id: s.id,
        icon: SUGGEST_ICONS[kind],
        words: suggestionLine(s, named ?? NO_WAYS),
        onTap: kind === 'travel' ? () => onTravel(s.place) : s.rest && onRest ? () => onRest(s.rest!) : null,
        onClose: () => {
          const putBack = drop(s.id);
          void runCommand(registry, db, user, putAwaySceneSuggestion, { suggestion: s, caller: null }).then((result) => {
            if (result.ok) return;
            putBack();
            show({ text: result.message, error: true });
          });
        },
      },
    ];
  });
  return <GmNoticeSource source="suggestion" notices={notices} />;
}
