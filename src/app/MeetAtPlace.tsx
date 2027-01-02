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
import { placeFromPack } from '../modules/expedition/placeFromPack.ts';
import { readableEntryAtHand } from '../modules/expedition/placePlay.ts';
import { useBlockedSheet } from '../ui/BlockedSheet.tsx';
import { useToast } from '../ui/ToastHost.tsx';
import { useLogChanged } from './campaignLog.tsx';
import type { Meetable } from './placeMeet.ts';
import type { AskWho } from './TownWho.tsx';
import { useAskRun } from './runAsk.tsx';
import { registry } from './services.ts';
import { sayFailed } from '../ui/onScreen.ts';

/**
 * Meets who was picked; `sheet` is a refusal's pop-up. `group` is the group that meets them in a split party (null with one
 * group). In a town (#2278) `askWho` asks who is in it first, and a place that is not in the campaign yet is made from the pack (`unmade`).
 */
export function useMeetAtPlace({
  db,
  user,
  campaignId,
  placeId,
  group,
  askWho = (goOn) => goOn(null),
  unmade = null,
}: {
  db: Db;
  user: CurrentUser;
  campaignId: string;
  placeId: string | null;
  group: number | null;
  askWho?: AskWho;
  unmade?: { packId: string; entryId: string; regionalTables: Record<string, unknown> | undefined } | null;
}): { sheet: ReactNode; meet: (picked: readonly Meetable[], button: Element | null, run: boolean) => void } {
  const show = useToast();
  const blocked = useBlockedSheet();
  const ask = useAskRun();
  const changed = useLogChanged();
  const busy = useRef(false);

  /** The place the encounter is at, made from its pack first where it is not in the campaign. */
  const placeOf = async () => {
    if (placeId) return { ok: true as const, value: { id: placeId } };
    const entry = unmade ? await readableEntryAtHand(db, { userId: user.id, campaignId }, unmade.packId, unmade.entryId).catch(() => null) : null;
    if (!entry) return { ok: false as const, message: "Couldn't read this place from its pack. Check your connection and try again." };
    return runCommand(registry, db, user, placeFromPack, { campaignId, entry, regionalTables: unmade?.regionalTables });
  };

  const meet = async (picked: readonly Meetable[], button: Element | null, run: boolean, who: readonly string[] | null) => {
    if ((!placeId && !(who && unmade)) || busy.current) return;
    busy.current = true;
    const at = await placeOf();
    const result = at.ok ? await runCommand(registry, db, user, meetEncounter, { campaignId, placeId: at.value.id, pieces: picked.map((m) => m.meet), group, who }) : at;
    busy.current = false;
    if (!result.ok) return sayFailed(blocked.explain, show, result.message, button);
    // The card is drawn by the Scene's waiting cards, read again now; a run asked for opens over it once it is there.
    if (run) ask(result.value.id);
    changed();
  };

  return { sheet: blocked.sheet, meet: (picked, tapped, run) => askWho((who) => void meet(picked, tapped, run, who)) };
}
