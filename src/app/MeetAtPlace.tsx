// Start encounter on the GM's place card (the encounter loop, EN5: docs/specs/encounter-loop.md, "EN5. The place";
// page 65, 65-2, approved 2026-12-05). On a full row of its own above the card's foot, the horn and its word on one line
// in the shape of Knowledge and Rules, plain (fx3-4; page 77, 77-A1, approved 2026-12-09), where at least one piece
// can meet the party (the piece-kind rule, placeMeet.ts). One such piece: the tap runs `encounter.meet` for it, and the
// run of sheets opens over the new "An encounter" card in "Waiting for you" (runAsk.tsx asks the cards' run host).
// Two or more: "Who do they meet?" first, the find sheet's rows, one a piece by its name and count, then "All of them";
// a row's tap meets that piece, "All of them" every one. The pick writes nothing by itself. A refusal while Start
// encounter is still on screen (one piece: no sheet between) is the pop-up from that button; from the picker's rows,
// which give no button, the error toast (page 92 part 2, 92-8; nfg-7h).
import { useRef, useState, type ReactNode } from 'react';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { meetEncounter } from '../modules/expedition/encounterPlay.ts';
import { useBlockedSheet } from '../ui/BlockedSheet.tsx';
import { Dialog } from '../ui/Dialog.tsx';
import { Icon } from '../ui/icons.tsx';
import { ListRow, RowList } from '../ui/parts.tsx';
import { useToast } from '../ui/ToastHost.tsx';
import { countedName } from './BookDetail.tsx';
import { useLogChanged } from './campaignLog.tsx';
import type { Meetable } from './placeMeet.ts';
import { useAskRun } from './runAsk.tsx';
import { registry } from './services.ts';
import './HoardSheet.css';
import { sayFailed } from '../ui/onScreen.ts';

/** The words of "Who do they meet?"'s last row. */
export const ALL_OF_THEM = 'All of them';

/**
 * Start encounter for a place's card (null where no piece can meet the party), and "Who do they meet?" while it is
 * open. `meet` is a Danger box's tap (#1671): it meets who the box names. `group` is the group that meets them in a split party (null with one group).
 */
export function useMeetAtPlace({
  db,
  user,
  campaignId,
  placeId,
  group,
  placeName,
  meetables,
  label = 'Start encounter',
}: {
  db: Db;
  user: CurrentUser;
  campaignId: string;
  placeId: string | null;
  group: number | null;
  placeName: string;
  meetables: readonly Meetable[];
  /** The button's words: in a dungeon a room's one creature by name, "Start encounter: Bog lurker" (DT6, #952). */
  label?: string;
}): { button: ReactNode; sheet: ReactNode; meet: (picked: readonly Meetable[], button: Element | null) => void } {
  const show = useToast();
  const blocked = useBlockedSheet();
  const ask = useAskRun();
  const changed = useLogChanged();
  const [picking, setPicking] = useState(false);
  const busy = useRef(false);

  const meet = async (picked: readonly Meetable[], button: Element | null = null) => {
    setPicking(false);
    if (!placeId || busy.current) return;
    busy.current = true;
    const result = await runCommand(registry, db, user, meetEncounter, { campaignId, placeId, pieces: picked.map((m) => m.meet), group });
    busy.current = false;
    if (!result.ok) return sayFailed(blocked.explain, show, result.message, button);
    // The card is drawn by the Scene's waiting cards, read again now; the run opens over it once it is there.
    ask(result.value.id);
    changed();
  };

  const button =
    meetables.length > 0 && placeId ? (
      <button type="button" className="button-secondary" aria-haspopup="dialog" onClick={(event) => (meetables.length === 1 ? void meet(meetables, event.currentTarget) : setPicking(true))}>
        <Icon name="hunting-horn" size={20} />
        {label}
      </button>
    ) : null;
  const picker = picking ? (
    <Dialog label="Who do they meet?" over={placeName || undefined} onClose={() => setPicking(false)}>
      <RowList label="Who do they meet?" dotted>
        {meetables.map((m) => (
          <ListRow key={m.key} title={<span className="hoard-sheet__name">{countedName(m.name, m.count)}</span>} openLabel={countedName(m.name, m.count)} onOpen={() => void meet([m])} />
        ))}
        <ListRow title={ALL_OF_THEM} onOpen={() => void meet(meetables)} />
      </RowList>
    </Dialog>
  ) : null;
  const sheet =
    picker || blocked.sheet ? (
      <>
        {picker}
        {blocked.sheet}
      </>
    ) : null;
  return { button, sheet, meet: (picked, tapped) => void meet(picked, tapped) };
}
