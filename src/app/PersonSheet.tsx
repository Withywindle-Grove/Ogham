// dec5-gaps piece F (#192; G-228, dg-10 to dg-16, dg-19): what a person carries, on the GM's place page. Page 50,
// approved by Francis 2026-11-28 with findings 1, 5 and 6. Her sheet is the find sheet (TR1, `HoardSheet.tsx`) in the
// person's dress: the pack's box, "Carries" and a row a thing (the book's note under it), "Sent before" for things sent
// at another place, "Edit the piece's words" last. A row's open hand gives the thing on the one Give sheet (97-G27; #1672),
// through piece E's held key (`find.give`), or `find.giveOutside` for someone outside the party; so do its words, but a
// magic item's open its own sheet first (`HeldItemSheet`, 97-G31). Once sent, a line for each send opens a sheet that says
// where it went, with Take it back (`find.undo`). What she still holds is counted from the GM's log (dg-12), never
// stored. Everything here is the GM's: her entry is GM-only, so nothing reaches a player.
// Piece Q (#228; dgc-5, dgc-6, dgc-14, sb4-11 to sb4-13): each "Sent before" line is a row that opens that thing's sheet,
// "Sent to Wren at 4. The Customs Shed, turn 3.", with Take it back wherever she is now; the
// names keep the pack's capitals; a failed read names her, not "she".
// FX3-11 (#869; fx3-12, fx3-14; page 77, 77-I2): her sheet's Send all, the one accent, opens the Give sheet for every row
// she can still give, coin included (elb-8); one send, one Undo.
// EB4 (#801; sdq-1, sitting B): her coin is a row sent as coin by the built send, and leaves her list once sent; a
// priced lump is a thing by its words and stays as sent. The drawn sheet is in `PersonSheetView.tsx`.
// #1673 (scene-build SB4; page 97, 97-G29): her box in the place's words opens the sheet, whether she carries anything or
// not and with or without a piece, at a place read ahead too (there Give, Send all and Fight say that the party isn't
// here, and a magic item's sheet has no eyes). It shows the pack's box, then Carries, then Fight and Send all. Hire
// waits for its own approved picture.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { capitalised } from '../core/chargeUnit.ts';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import { loadCommandLog, type LogEvent } from '../core/events.ts';
import type { Db } from '../core/supabase.ts';
import { giveFind, goneUnits, liveSends, loadClockChanges, sentHeld, secondsAtSend, undoFind, type ClockChanges } from '../modules/expedition/findSend.ts';
import { giveOutside, leftOf, loadDestroyed, taken, type DestroyedUnits, type Take } from '../modules/expedition/hoardUnits.ts';
import { CANNOT_SEND_COIN_WORDS, heldAllSentWords, heldCoinSentWords, heldCount, heldGivable, heldGiveTitle, heldSendAllWords, heldSendOf, heldSomeWords } from '../modules/expedition/personGive.ts';
import {
  heldCoinUnits,
  heldPieces,
  heldSentWords,
  heldStates,
  heldThingWords,
  missingWords,
  sentBeforeWords,
  sentThereWords,
  withPartSends,
  type HeldSend,
  type HeldState,
} from '../modules/expedition/personHolds.ts';
import { idsInFacts } from '../modules/expedition/pieceNames.ts';
import { sharedStep, type TurnClock } from '../modules/expedition/placeKnowledge.ts';
import type { GroupPlace, Piece } from '../modules/expedition/placePlay.ts';
import { SheetScope } from '../ui/Dialog.tsx';
import { tappedButton } from '../ui/onScreen.ts';
import { useToast } from '../ui/ToastHost.tsx';
import { BookDetailPopUp, type BookDetail } from './BookDetail.tsx';
import type { EntrySheetAt } from './EntrySheet.tsx';
import type { EntryWords } from './entryWords.ts';
import { useLogUserId, useLogVersion } from './campaignLog.tsx';
import type { OpenCampaign } from './Campaigns.tsx';
import { GiveSheet, treasureTakers } from './GiveSheet.tsx';
import { useGiveToasts } from './giveToasts.tsx';
import { SentSheet, sentPieceWords } from './HoardSheet.tsx';
import { HeldItemSheet, hasItemSheet } from './HeldItemSheet.tsx';
import { registry } from './services.ts';
import { PersonSheetView } from './PersonSheetView.tsx';
import { usePersonSetting } from './usePersonSetting.tsx';
import { useSentPlaceNames } from './useSentPlaceNames.ts';
import './PersonSheet.css';

export { PersonSheetView };

/** The person a piece names ("NPC: <id>"), or null for any other piece. */
export const personIdOf = (piece: Piece): string | null => (piece.kind === 'person' ? (idsInFacts(piece.gm).find((w) => w.kind === 'npc')?.id ?? null) : null);

/** Who the sheet is of: the pack's words, the piece that names her here (none: nothing to edit), and Fight. */
export interface OpenedPerson {
  words: EntryWords;
  piece: Piece | null;
  at: EntrySheetAt;
  onFight: (button: Element) => void;
}

/** A thing of hers opened from its own row in the book's words, with no sheet of hers behind it (#2356), and its details. */
export interface HeldThingAt {
  itemId: string;
  detail: BookDetail;
  /** A magic item that the pack marks in rows: its own sheet opens (97-G31), so its details wait until it is known whether she has it. */
  rows: boolean;
}

/**
 * Her sheet open; over it a magic item's own sheet (`item`, its key), a row's sheet (`key`: Give while she holds it, `qty` of it if
 * picked, else where it went) or Send all's Give (`all`).
 * `focus`, as her sheet opens again after coin's row left her list (page 74, finding 11): the row that followed it, or
 * 'edit' for "Edit the piece's words".
 * `alone`: only that thing is open: a magic item's own sheet, else its details with Give, or with no Give once she no longer has it
 * or while what she has can't be read. Closed or given, nothing stays.
 */
type Open = { who: OpenedPerson; alone?: HeldThingAt | undefined; item?: string; key?: string; qty?: number; all?: boolean; focus?: string | null } | null;

/**
 * Her things on the GM's place page (page 50). `placePack`: the place's own pack, searched first for her; `keyOf` the
 * map key of a pack's place (for "Sent before: …, at 4. The Customs Shed."). On a phone the sheets rise from the foot;
 * on a tablet and the PC they are the centred card, as the find sheet is (fx3-7).
 */
export function usePersonThings({
  db,
  user,
  campaign,
  row,
  pieces,
  placePack,
  turns = null,
  keyOf,
  hands,
  onEdit,
  onChanged,
}: {
  db: Db;
  user: CurrentUser;
  campaign: OpenCampaign;
  row: GroupPlace | null;
  pieces: readonly Piece[];
  placePack: string | null;
  turns?: TurnClock | null;
  keyOf: (packId: string, entryId: string) => string | null;
  /** What the sheet's buttons and its picture's eye say in place of acting now, whatever stood when it opened (#2302). */
  hands: Pick<EntrySheetAt, 'held' | 'eyeHeld'>;
  onEdit: (piece: Piece) => void;
  onChanged: () => void;
}) {
  const show = useToast();
  const userId = useLogUserId();
  const version = useLogVersion();
  // The GM's sends; 'unread' when the log couldn't be read and nothing was read before. A failed read keeps the last good
  // one, as HoardSheet does, so a blip never reads as "nothing was sent" and offers a thing twice (#197's review S1).
  const [events, setEvents] = useState<LogEvent[] | 'unread' | null>(null);
  const [unitsGone, setDestroyed] = useState<DestroyedUnits[] | null>(null);
  const [clock, setClock] = useState<ClockChanges | null>(null);
  const [tick, setTick] = useState(0);
  const [open, setOpen] = useState<Open>(null);
  const [busy, setBusy] = useState(false);
  const placeId = row?.place?.id ?? null;
  const opened = open?.who.words.entry ?? null;

  const { setting, openedKey, known, failed: settingFailed, retry } = usePersonSetting({ db, userId, campaignId: campaign.id, here: pieces.flatMap((p) => personIdOf(p) ?? []), opened, placePack, version });

  const carrying = !!setting && setting.holds.size > 0;
  /** The held keys (`heldKey`) of all these people carry: the sends whose turn is told here. */
  const heldKeys = [...(setting?.holds.values() ?? [])].flatMap(({ holds }) => [...holds.things, ...(holds.treasure ?? [])].map((t) => t.key)).join(' ');
  // The GM's sends at every place (dg-12), and the clock's changes for "Sent to Wren, turn 3." (TR1).
  useEffect(() => {
    if (!carrying) return;
    let live = true;
    const failed = () => {
      if (live) setEvents((was) => was ?? 'unread');
      return null;
    };
    const sends = loadCommandLog(db, campaign.id, giveFind.name).then((found) => {
      if (!found) return failed();
      if (live) setEvents(found);
      const keys = new Set(heldKeys.split(' '));
      return liveSends(found).filter((s) => s.rows.some((row) => keys.has(row)));
    }, failed);
    // What was destroyed or given outside the party; unread, what was last read stands: the database counts too.
    void loadDestroyed(db, campaign.id).then((found) => live && found && setDestroyed(found), () => undefined);
    void loadClockChanges(db, campaign.id, sends).then((found) => live && setClock(found), () => live && setClock(null));
    return () => {
      live = false;
    };
  }, [db, campaign.id, carrying, heldKeys, tick, row, version]);

  const read = Array.isArray(events) ? events : null;
  const sent = useMemo(() => sentHeld(read ?? []), [read]);
  const left = useMemo(() => leftOf(goneUnits(read ?? [], unitsGone ?? [], placeId ?? '')), [read, unitsGone, placeId]);
  const carriesHere = pieces.some((p) => setting?.holds.has(personIdOf(p) ?? ''));
  const log = useMemo(() => (carriesHere && read && unitsGone ? { events: read, destroyed: unitsGone } : null), [carriesHere, read, unitsGone]);
  // Other places' names, for "Sent before" (the numbered name, as the card says it).
  const sends = useMemo(() => liveSends(read ?? []), [read]);
  const elsewhere = [...new Set(sends.filter((s) => s.rows.some((row) => sent.has(row))).map((s) => s.placeId).filter((id) => id !== placeId))].sort().join(' ');
  const placeNameOf = useSentPlaceNames(db, elsewhere, keyOf);

  const nameOf = useCallback((id: string) => setting?.carriers.find((c) => c.actorId === id)?.name ?? 'someone', [setting]);
  const refresh = () => {
    setTick((t) => t + 1);
    onChanged();
  };
  const toasts = useGiveToasts({ db, user, campaignId: campaign.id, refresh });
  const close = () => setOpen(null);
  /** Her things and where each went; null while her entry or the log is still being read (no line flashes "held"). */
  const statesOf = (id: string | null): HeldState[] | null => {
    const held = id && setting ? setting.holds.get(id) : undefined;
    if (!held || !read) return null;
    return withPartSends(heldStates(held.holds, sent, setting?.coins ?? [], left), sends);
  };
  /** Her log couldn't be read and nothing was read before: her piece says so in plain words, and offers no send. */
  const unreadOf = (id: string | null): boolean => events === 'unread' && !!id && !!setting?.holds.has(id);
  const sentStep = (seq: number): string | null => {
    if (!clock) return null;
    const seconds = secondsAtSend(seq, clock);
    return seconds === null ? null : sharedStep(seconds, turns);
  };

  /** Back to her sheet after a give; focus goes to the row that followed one that left her list (page 74, finding 11). */
  function given(thing: HeldState, qty: number, outside: boolean) {
    if (!open) return;
    if (open.alone) {
      close();
      return refresh();
    }
    const rows = statesOf(openedKey)?.filter((s) => s.sent === null) ?? [];
    const gone = qty >= heldCount(thing) && (outside || (thing.treasure === 'coin' && !thing.left));
    setOpen({ who: open.who, focus: gone ? (rows[rows.findIndex((s) => s.key === thing.key) + 1]?.key ?? 'edit') : thing.key });
    refresh();
  }

  /** How many of a row go: `qty` of it, or for a purse of several coins all that is left of each. */
  const takeOf = (thing: HeldState, qty: number): Take => (qty >= heldCount(thing) ? left : () => qty);

  async function send(to: string | null, thing: HeldState, qty: number) {
    if (!placeId || busy || !open) return;
    const words = heldSomeWords(thing, qty, setting?.coins ?? []);
    setBusy(true);
    const result = await runCommand(registry, db, user, giveFind, { campaignId: campaign.id, to, placeId, ...heldSendOf([thing], takeOf(thing, qty), readFrom) });
    setBusy(false);
    if (!result.ok) return show({ text: result.message, error: true });
    given(thing, qty, false);
    const part = { ...thing, sends: words, ...(qty < heldCount(thing) ? { remaining: qty } : {}) };
    void toasts.sent(result.value.eventId, to, thing.treasure === 'coin' ? heldCoinSentWords(part, to, nameOf) : heldSentWords(part, to, nameOf));
  }

  /** One row to someone outside the party (#1732): it leaves her, and the app tracks it no further. */
  async function sendOutside(to: string, thing: HeldState, qty: number) {
    if (!placeId || busy) return;
    const words = heldSomeWords(thing, qty, setting?.coins ?? []);
    const of = heldPieces(thing);
    const units = (thing.treasure === 'coin' ? heldCoinUnits(thing) : [{ key: thing.key, qty: of, of }]).flatMap((u) => taken(u, takeOf(thing, qty)) ?? []);
    setBusy(true);
    const result = await runCommand(registry, db, user, giveOutside, { campaignId: campaign.id, placeId, to, units, name: words });
    setBusy(false);
    if (!result.ok) return show({ text: result.message, error: true });
    given(thing, qty, true);
    toasts.gaveAway(result.target ?? null, to, words);
  }

  /**
   * Send all (fx3-12; 77-I2): every row she can still give in one send, coin included (elb-8), so one Undo takes it all
   * back. Her sheet then closes, and focus goes back to her piece.
   */
  async function sendAll(to: string | null, things: readonly HeldState[]) {
    if (!placeId || busy || things.length === 0) return;
    setBusy(true);
    const result = await runCommand(registry, db, user, giveFind, { campaignId: campaign.id, to, placeId, ...heldSendOf(things, left, readFrom) });
    setBusy(false);
    if (!result.ok) return show({ text: result.message, error: true });
    close();
    refresh();
    void toasts.sent(result.value.eventId, to, heldAllSentWords(things, to, nameOf));
  }

  /**
   * Take it back (TR1), here or from a "Sent before" line wherever she is now (dgc-5): the send's Undo, at once, with no
   * toast (92-7): her sheet shows the thing back with her; refused, the error toast with the reason.
   */
  async function takeBack(thing: HeldState) {
    if (busy || !thing.sent) return;
    const went = thing.sent;
    setBusy(true);
    const undone = await runCommand(registry, db, user, undoFind, { campaignId: campaign.id, eventId: went.eventId });
    setBusy(false);
    if (!undone.ok) return show({ text: undone.message, error: true });
    // No toast (page 92 part 2, nfg-7g, 92-7): her sheet shows the thing back with her.
    // The line of a part sent has the send's id after its row's own key (`withPartSends`).
    const [row = thing.key] = thing.key.split(' ');
    setOpen((was) => was && { who: was.who, focus: row });
    refresh();
  }

  const states = open ? statesOf(openedKey) : null;
  const piece = open?.who.piece ?? null;
  const held = openedKey && setting ? setting.holds.get(openedKey) : undefined;
  /** Her entry's pack, and its version as it was read: what a send says of her things (#2113). */
  const readFrom = held?.from ?? null;
  const personName = open?.who.words.name ?? '';
  const thing = open && states && open.key ? (states.find((s) => s.key === open.key) ?? null) : null;
  // Read ahead, nothing was sent from here: each line says at which place.
  const away = open ? hands.held : null;
  const fromHere = (went: HeldSend) => away === null && went.placeId === placeId;
  const here = states ? states.filter((s) => s.sent === null || fromHere(s.sent)) : [];
  const before = states ? states.flatMap((s) => (s.sent !== null && !fromHere(s.sent) ? [{ thing: s, went: s.sent }] : [])) : [];
  /** Where a sent thing went, on its own sheet: "Sent to Wren, turn 3." from here; from another place, that place too (sb4-13). */
  const wentWords = (went: HeldSend): string =>
    went.placeId === placeId ? sentPieceWords(went.to, nameOf, sentStep(went.seq)) : sentThereWords(went.to, nameOf, placeNameOf(went.placeId), sentStep(went.seq));
  // What Send all sends: every row here she can still give (fx3-12).
  const givable = here.filter(heldGivable);
  const alone = open?.alone;
  const own = (alone && states?.find((s) => s.itemId === alone.itemId && heldGivable(s))) ?? null;
  /** A magic item she still has, its own sheet open (97-G31); Give over it goes back to it. */
  const item = [own, states?.find((s) => s.key === open?.item)].find((s) => s && hasItemSheet(s)) ?? null;
  const back = () => open && setOpen(alone && !open.key ? null : { who: open.who, alone, ...(open.key && open.item ? { item: open.item } : {}) });
  const reading = states === null && !unreadOf(openedKey) && (known ? !!held : !settingFailed);
  const giveProps = { db, campaignId: campaign.id, busy, onClose: () => void back() };
  const carriers = setting?.carriers ?? [];
  const sheets =
    open ? (
      <>
        {alone && !item && !(alone.rows && reading) && <BookDetailPopUp detail={alone.detail} onClose={close} onGive={own && (() => setOpen({ who: open.who, alone, key: own.key }))} />}
        {!alone && <PersonSheetView
          at={{ ...open.who.at, ...hands }}
          words={open.who.words}
          onFight={open.who.onFight}
          carries={
            states
              ? {
                  rows: here,
                  before: before.map(({ thing: s, went }) => ({ thing: s, line: sentBeforeWords(s, went.to, nameOf, placeNameOf(went.placeId)) })),
                  missing: missingWords(held?.holds.missing ?? 0, personName),
                }
              : reading
                ? 'reading'
                : known && !held && !unreadOf(openedKey)
                  ? null
                  : 'unread'
          }
          onRetry={() => {
            retry();
            setTick((n) => n + 1);
          }}
          infoOf={(s) => (s.libraryEntryId ? setting?.info.get(s.libraryEntryId) : undefined)}
          nameOf={nameOf}
          coins={setting?.coins ?? []}
          focus={open.focus ?? null}
          onThing={(s) => (hasItemSheet(s) ? setOpen({ who: open.who, item: s.key }) : away && s.sent === null ? away(tappedButton()) : setOpen({ who: open.who, key: s.key }))}
          onGive={(s) => (away ? away(tappedButton()) : setOpen({ who: open.who, key: s.key }))}
          onSendAll={givable.length > 0 ? () => (away ? away(tappedButton()) : setOpen({ who: open.who, all: true })) : null}
          onEdit={
            piece
              ? () => {
                  setOpen(null);
                  onEdit(piece);
                }
              : null
          }
          onClose={close}
        />}
        {item && (away || placeId) && (
          <HeldItemSheet
            db={db}
            user={user}
            campaignId={campaign.id}
            placeId={away ? null : placeId}
            thing={item}
            entry={item.libraryEntryId ? (setting?.items.get(item.libraryEntryId) ?? null) : null}
            coins={setting?.coins ?? []}
            onGive={(qty) => (away ? away(tappedButton()) : setOpen({ who: open.who, alone, item: item.key, key: item.key, qty }))}
            onClose={() => void back()}
          />
        )}
        {open.all && givable.length > 0 && (
          // No Someone else: a gift outside the party is one treasure at a time (#1732).
          <GiveSheet
            {...giveProps}
            titleOf={() => 'Give everything'}
            words={`${capitalised(heldSendAllWords(givable))}.`}
            remember="everything"
            people={treasureTakers(carriers, givable.some((s) => s.treasure === 'coin'))}
            onGive={(_qty, to) => void sendAll(to.actorId, givable)}
            onStash={() => void sendAll(null, givable)}
            onSomeoneElse={null}
          />
        )}
        {thing && heldGivable(thing) && (
          <GiveSheet
            {...giveProps}
            titleOf={(qty) => heldGiveTitle(thing, qty, setting?.coins ?? [])}
            words={thing.note ?? undefined}
            of={heldCount(thing)} startAt={open.qty}
            remember={thing.treasure === 'coin' ? 'coin' : 'treasure'}
            people={treasureTakers(carriers, thing.treasure === 'coin')}
            onGive={(qty, to) => void send(to.actorId, thing, qty)}
            onStash={(qty) => void send(null, thing, qty)}
            onSomeoneElse={(qty, to) => void sendOutside(to, thing, qty)}
          />
        )}
        {thing && !heldGivable(thing) && (
          <SentSheet
            title={heldThingWords(thing)}
            over={personName}
            words={thing.sent ? thing.note : CANNOT_SEND_COIN_WORDS}
            went={thing.sent ? wentWords(thing.sent) : null}
            onTakeBack={() => void takeBack(thing)}
            onClose={() => void back()}
          />
        )}
      </>
    ) : null;

  return {
    /** What went from every place, once read for the people the pieces name (#2383); null where they carry nothing. */
    log,
    /** Her sheet; with `alone`, that thing of hers in its place. */
    open: (who: OpenedPerson, alone?: HeldThingAt) => setOpen({ who, alone }),
    close,
    /** Whether her sheet is open (Move on plain behind it, as TR1). */
    isOpen: sheets !== null,
    sheets: sheets && <SheetScope.Provider value>{sheets}</SheetScope.Provider>,
  };
}
