// Giving a thing that the GM's place text names and nobody there holds (#2385; Francis approved the details with Give at
// their foot, 28 Dec 2026). Its details, "Given to Wren" once one went, and the one Give sheet for one of it. The app does
// not know how many the text means, so Give stays. The send names no row: nothing at the place has less for it.
// What went is the page's own read; where the page reads none, the tap that opens the details reads it, never the page.
import { useEffect, useMemo, useState } from 'react';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import { loadCommandLog, type LogEvent } from '../core/events.ts';
import type { Db } from '../core/supabase.ts';
import { giveFind, settingThing, thingKey, thingsSent } from '../modules/expedition/findSend.ts';
import { heldGiveTitle } from '../modules/expedition/personGive.ts';
import { heldSentWords, type HeldThing } from '../modules/expedition/personHolds.ts';
import { loadCarriers, type NamedCarrier } from '../modules/inventory/inventory.ts';
import { SheetScope } from '../ui/Dialog.tsx';
import { useToast } from '../ui/ToastHost.tsx';
import { BookDetailPopUp, type BookDetail } from './BookDetail.tsx';
import type { GoneLog } from './bookGiving.tsx';
import { useLogVersion } from './campaignLog.tsx';
import { GiveSheet, treasureTakers } from './GiveSheet.tsx';
import { useGiveToasts } from './giveToasts.tsx';
import { bookReader, type AtHandRead } from './placeLinesAtHand.ts';
import { registry } from './services.ts';

/** The thing whose details are open: its id, the pack it is looked for in first, and its words. */
export interface FreeThing {
  id: string;
  home: string | null;
  detail: BookDetail;
}

/** The thing's own words where a row has one, for the sheet's title and the toast; one of it. */
const oneOf = ({ id, detail }: FreeThing): HeldThing => ({ key: '', itemId: id, name: detail.name, qty: 1, note: null, libraryEntryId: null });

export function useFreeGive({ db, user, campaignId, placeId, read, pageLog, refresh }: { db: Db; user: CurrentUser; campaignId: string; placeId: string | null; read: AtHandRead | null; /** What the page itself read of what went; null while it reads, and where it reads none. */ pageLog: GoneLog | null; refresh: () => void }) {
  const version = useLogVersion();
  const [opened, setOpened] = useState<(FreeThing & { placeId: string | null }) | null>(null);
  /** The place where a thing was opened: what went is read for it from then on, where the page reads none. */
  const [readFor, setReadFor] = useState<string | null>(null);
  const [own, setOwn] = useState<LogEvent[] | null>(null);
  const [tick, setTick] = useState(0);
  const reads = pageLog === null && placeId !== null && readFor === placeId;
  useEffect(() => {
    if (!reads) return;
    let live = true;
    // A failed read keeps what was last read.
    void loadCommandLog(db, campaignId, giveFind.name).then((found) => live && found && setOwn(found), () => undefined);
    return () => {
      live = false;
    };
  }, [db, campaignId, reads, version, tick]);
  const log = useMemo(() => pageLog ?? (reads && own ? { events: own, destroyed: [] } : null), [pageLog, reads, own]);
  // The party moved on: what was opened at the last place closes.
  const thing = opened && opened.placeId === placeId ? opened : null;
  return {
    log,
    opened: thing,
    open: (next: FreeThing) => {
      setReadFor(placeId);
      setOpened({ ...next, placeId });
    },
    /** What `FreeGiveSheets` is drawn with, while a thing is open. */
    sheet: {
      db,
      user,
      campaignId,
      placeId,
      read,
      log,
      thing: thing!,
      refresh: () => {
        setTick((n) => n + 1);
        refresh();
      },
      onClose: () => setOpened(null),
    },
  };
}

/** `canGive`: nobody at the party's place has it, so Give stands at the foot; `heldKeys` what the people there had of it. */
export function FreeGiveSheets({ canGive, ...props }: ReturnType<typeof useFreeGive>['sheet'] & { canGive: boolean; heldKeys: ReadonlySet<string> }) {
  // Read ahead, between expeditions and while it is not known who has it: its words alone, and nothing is read.
  if (!canGive) return <BookDetailPopUp detail={props.thing.detail} onClose={props.onClose} />;
  return <GiveOne key={`${props.thing.home}|${props.thing.id}`} {...props} />;
}

function GiveOne({ db, user, campaignId, placeId, read, log, thing, heldKeys, refresh, onClose }: Omit<Parameters<typeof FreeGiveSheets>[0], 'canGive'>) {
  const show = useToast();
  const toasts = useGiveToasts({ db, user, campaignId, refresh });
  const [carriers, setCarriers] = useState<NamedCarrier[] | null>(null);
  const [giving, setGiving] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let live = true;
    // Unread, the party stash can still take it.
    void loadCarriers(db, campaignId).then((found) => live && setCarriers(found ?? []), () => live && setCarriers([]));
    return () => {
      live = false;
    };
  }, [db, campaignId]);

  const entry = read ? bookReader(read, thing.home).byRef(`item/${thing.id}`) : null;
  const key = entry && thingKey(entry.packId, entry.packEntryId);
  const nameOf = (id: string) => carriers?.find((c) => c.actorId === id)?.name ?? 'someone';
  // The last one that went, of this place's own or from a person here, wherever she gave it.
  const last = log && key !== null ? thingsSent(log.events).findLast((send) => (send.placeId === placeId && send.things.has(key)) || send.rows.some((row) => heldKeys.has(row))) : undefined;
  const given = !last ? null : last.to === null ? 'In the party stash' : carriers && `Given to ${nameOf(last.to)}`;

  async function send(to: string | null) {
    if (busy || !placeId) return;
    setBusy(true);
    // One as the pack counts it: a bundle goes whole (KG-6).
    const bundle = entry?.data.bundle;
    const qty = Number.isInteger(bundle) && (bundle as number) > 1 ? (bundle as number) : 1;
    const one = entry?.entryId ? settingThing(entry.entryId, null, qty) : { name: thing.detail.name, qty };
    const result = await runCommand(registry, db, user, giveFind, { campaignId, to, placeId, things: [one], coins: {}, rows: [] });
    setBusy(false);
    if (!result.ok) return show({ text: result.message, error: true });
    onClose();
    refresh();
    void toasts.sent(result.value.eventId, to, heldSentWords(oneOf(thing), to, nameOf));
  }

  return (
    <SheetScope.Provider value>
      <BookDetailPopUp detail={thing.detail} given={given} onGive={() => setGiving(true)} onClose={onClose} />
      {giving && carriers && (
        <GiveSheet
          db={db}
          campaignId={campaignId}
          titleOf={() => heldGiveTitle(oneOf(thing), 1, [])}
          remember="treasure"
          people={treasureTakers(carriers, false)}
          busy={busy}
          onGive={(_qty, to) => void send(to.actorId)}
          onStash={() => void send(null)}
          onSomeoneElse={null}
          onClose={() => setGiving(false)}
        />
      )}
    </SheetScope.Provider>
  );
}
