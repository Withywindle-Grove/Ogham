// Starting an encounter with who is at the GM's place (the encounter loop, EN5: docs/specs/encounter-loop.md, "EN5. The
// place"; scene-build SB7, #1678): a Danger box's tap (#1671), a table's row (#1675), and Start encounter in the Encounter
// tile's sheet (EncounterSheet.tsx). It runs `encounter.meet` for who was picked, and the new encounter's panel comes over
// the place's card (EncounterStage.tsx), with Start encounter and Done. Start encounter in the sheet has said the first
// already, so there the run of sheets opens over it too (`run`; runAsk.tsx asks the cards' run host). A refusal while the button tapped is still on screen is the pop-up from
// that button; else the error toast (page 92 part 2, 92-8; nfg-7h).
import { useRef, type ReactNode } from 'react';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { meetEncounter } from '../modules/expedition/encounterPlay.ts';
import { useBlockedSheet } from '../ui/BlockedSheet.tsx';
import { useToast } from '../ui/ToastHost.tsx';
import { useLogChanged } from './campaignLog.tsx';
import type { Meetable } from './placeMeet.ts';
import { useAskRun } from './runAsk.tsx';
import { registry } from './services.ts';
import { sayFailed } from '../ui/onScreen.ts';

/** Meets who was picked; `sheet` is a refusal's pop-up. `group` is the group that meets them in a split party (null with one group). */
export function useMeetAtPlace({
  db,
  user,
  campaignId,
  placeId,
  group,
}: {
  db: Db;
  user: CurrentUser;
  campaignId: string;
  placeId: string | null;
  group: number | null;
}): { sheet: ReactNode; meet: (picked: readonly Meetable[], button: Element | null, run: boolean) => void } {
  const show = useToast();
  const blocked = useBlockedSheet();
  const ask = useAskRun();
  const changed = useLogChanged();
  const busy = useRef(false);

  const meet = async (picked: readonly Meetable[], button: Element | null, run: boolean) => {
    if (!placeId || busy.current) return;
    busy.current = true;
    const result = await runCommand(registry, db, user, meetEncounter, { campaignId, placeId, pieces: picked.map((m) => m.meet), group });
    busy.current = false;
    if (!result.ok) return sayFailed(blocked.explain, show, result.message, button);
    // The card is drawn by the Scene's waiting cards, read again now; a run asked for opens over it once it is there.
    if (run) ask(result.value.id);
    changed();
  };

  return { sheet: blocked.sheet, meet: (picked, tapped, run) => void meet(picked, tapped, run) };
}
