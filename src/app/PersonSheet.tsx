// dec5-gaps piece F (#192; G-228, dg-10 to dg-16, dg-19): what a person carries, on the GM's place page. Page 50,
// approved by Francis 2026-11-28 with findings 1, 5 and 6. Her piece gains a Carries line, under no label since fxl-2
// (on a phone above her stat line, finding 5); her words and arrow open her sheet, the find sheet (TR1, `HoardSheet.tsx`)
// in the person's dress: over the title the place, her name, the piece's words, "Carries" and a row a thing (the book's
// note under it), "Sent before" for things sent at another place, "Edit the piece's words" last; no "Send all" and no
// accent (finding 1). A thing's row opens TR1's one-thing sheet: To a character, To the party stash, through piece E's
// held key (`find.give`); once sent, where it went and Take it back (`find.undo`). What she still holds is read from the
// GM's log (dg-12), never stored. Everything here is the GM's: her entry is GM-only, so nothing reaches a player.
// Piece Q (#228; dgc-5, dgc-6, dgc-14, sb4-11 to sb4-13): each "Sent before" line is a row that opens that thing's sheet,
// "Sent to Wren at 4. The Customs Shed, turn 3.", with Take it back wherever she is now; Take it back's toast has Undo
// (the built send again); the names keep the pack's capitals; her words name her, not "she".
// FX3-11 (#869; fx3-12, fx3-14; page 77, 77-I2): her sheet's Send all, the one accent, opens the built Send step (To a
// character, To the party stash) with every row she can still give, coin included (elb-8); one send, one Undo. This
// replaces page 50's finding 1 ("no Send all"). Her piece keeps its arrow throughout.
// EB4 (#801; sdq-1, sitting B): her coin is a row sent as coin by the built send, and leaves her list once sent; a
// priced lump is a thing by its words and stays as sent. The drawn sheet and line are in `PersonSheetView.tsx`.
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { capitalised } from '../core/chargeUnit.ts';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import { loadCommandLog, type LogEvent } from '../core/events.ts';
import type { Db } from '../core/supabase.ts';
import { giveFind, loadClockChanges, loadSentPlaces, sentHeld, undoFind } from '../modules/expedition/findSend.ts';
import {
  CANNOT_SEND_COIN_WORDS,
  cannotSendCoin,
  carriesAnything,
  carriesUnreadWords,
  carriesWords,
  heldAllSentWords,
  heldCoinSentWords,
  heldGivable,
  heldSendAllWords,
  heldSendOf,
  heldSentWords,
  heldStates,
  heldThingWords,
  missingWords,
  personHolds,
  personOf,
  sentBeforeWords,
  sentThereWords,
  type HeldSend,
  type HeldState,
  type PersonHolds,
} from '../modules/expedition/personHolds.ts';
import { idsInFacts } from '../modules/expedition/pieceNames.ts';
import { sharedStep, type TurnClock } from '../modules/expedition/placeKnowledge.ts';
import type { GroupPlace, Piece } from '../modules/expedition/placePlay.ts';
import { keyedName } from '../modules/expedition/placeTree.ts';
import { denominationsOf, type Denomination } from '../modules/inventory/coinWords.ts';
import { loadCarriers, type NamedCarrier } from '../modules/inventory/inventory.ts';
import { secondsAt } from '../modules/inventory/stashHistory.ts';
import { SheetScope } from '../ui/Dialog.tsx';
import { useToast } from '../ui/ToastHost.tsx';
import { loadCampaignPacksAndEntries } from './campaignSetting.ts';
import { useLogUserId, useLogVersion } from './campaignLog.tsx';
import type { OpenCampaign } from './Campaigns.tsx';
import { FoundThingSheet, SendSheet, sentPieceWords, WhichCharacter } from './HoardSheet.tsx';
import { registry } from './services.ts';
import { CarriesLine, PersonSheetView } from './PersonSheetView.tsx';
import './PersonSheet.css';

export { CarriesLine, PersonSheetView };

/** The person a piece names ("NPC: <id>"), or null for any other piece. */
const personIdOf = (piece: Piece): string | null => (piece.kind === 'person' ? (idsInFacts(piece.gm).find((w) => w.kind === 'npc')?.id ?? null) : null);

/** A note as the one-thing sheet's line (page 50: "A lantern on a pole."). */
const sentence = (note: string | null): string | null => (note ? `${capitalised(note)}${/[.!?]$/.test(note) ? '' : '.'}` : null);

/**
 * Her sheet open at a step; `focus`, as her sheet opens again after coin's row left her list (page 74, finding 11): the
 * row that followed it, or 'edit' for "Edit the piece's words". `all`: the Send step of Send all (fx3-12), and "Send to"
 * reached from it.
 */
type Open = { piece: Piece; step: 'person' | 'thing' | 'who' | 'send'; key: string | null; focus?: string | null; all?: boolean } | null;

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
  placeName,
  turns = null,
  keyOf,
  onEdit,
  onChanged,
}: {
  db: Db;
  user: CurrentUser;
  campaign: OpenCampaign;
  row: GroupPlace | null;
  pieces: readonly Piece[];
  placePack: string | null;
  placeName: string;
  turns?: TurnClock | null;
  keyOf: (packId: string, entryId: string) => string | null;
  onEdit: (piece: Piece) => void;
  onChanged: () => void;
}) {
  const show = useToast();
  const userId = useLogUserId();
  const version = useLogVersion();
  const [setting, setSetting] = useState<{ holds: Map<string, { name: string; holds: PersonHolds }>; carriers: NamedCarrier[]; coins: Denomination[] } | null>(null);
  // The GM's sends; 'unread' when the log couldn't be read and nothing was read before. A failed read keeps the last good
  // one, as HoardSheet does, so a blip never reads as "nothing was sent" and offers a thing twice (#197's review S1).
  const [events, setEvents] = useState<LogEvent[] | 'unread' | null>(null);
  const [clock, setClock] = useState<Awaited<ReturnType<typeof loadClockChanges>>>(null);
  // Other places' names and pack entries, as read; their map key is applied while drawing (`keyOf` may read late).
  const [sentPlaces, setSentPlaces] = useState<Awaited<ReturnType<typeof loadSentPlaces>>>(null);
  const [tick, setTick] = useState(0);
  const [open, setOpen] = useState<Open>(null);
  const [busy, setBusy] = useState(false);
  const placeId = row?.place?.id ?? null;
  const people = [...new Set(pieces.flatMap((p) => personIdOf(p) ?? []))].sort().join(' ');

  // Her entry and the items, read on this device as the pieces' names are (the kept copy, so offline too), and who can
  // take a thing. Only where a piece names a person.
  useEffect(() => {
    if (!people) return;
    let live = true;
    // A failed read of her entry keeps what was last read (no Carries line before a first good one); a failed read of
    // who can take a thing keeps the last list.
    const settle = (rows: Awaited<ReturnType<typeof loadCampaignPacksAndEntries>>, carriers: NamedCarrier[] | null) => {
      if (!live || !rows) return;
      const entries = rows.entries;
      const order = rows.packs.map((p) => p.packId);
      const holds = new Map<string, { name: string; holds: PersonHolds }>();
      for (const id of people.split(' ')) {
        const person = personOf(entries, id, order, placePack);
        const found = person ? personHolds(person, entries, order) : null;
        // Her coin and priced lumps count as carried (EB4): a person who carries only coin opens her sheet too.
        if (person && found && carriesAnything(found)) holds.set(id, { name: person.name.trim() || 'Someone', holds: found });
      }
      // The setting's coins, for coin's words and what a send may hand out (the hoard's own reading, `hoardSettingOf`).
      const coins = denominationsOf(entries.filter((e) => e.kind === 'rulesSet' && !e.removed).map((e) => e.data as Record<string, unknown>));
      setSetting((was) => ({ holds, carriers: carriers ?? was?.carriers ?? [], coins }));
    };
    void Promise.all([loadCampaignPacksAndEntries(db, userId, campaign.id), loadCarriers(db, campaign.id)]).then(
      ([rows, carriers]) => settle(rows, carriers),
      () => settle(null, null),
    );
    return () => {
      live = false;
    };
  }, [db, userId, campaign.id, people, placePack, version]);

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
      const went = sentHeld(found);
      return heldKeys.split(' ').flatMap((key) => went.get(key) ?? []);
    }, failed);
    void loadClockChanges(db, campaign.id, sends).then((found) => live && setClock(found), () => live && setClock(null));
    return () => {
      live = false;
    };
  }, [db, campaign.id, carrying, heldKeys, tick, row, version]);

  const read = Array.isArray(events) ? events : null;
  const sent = useMemo(() => sentHeld(read ?? []), [read]);
  // Other places' names, for "Sent before" (the numbered name, as the card says it).
  const elsewhere = [...new Set([...sent.values()].map((s) => s.placeId).filter((id) => id !== placeId))].sort().join(' ');
  useEffect(() => {
    if (!elsewhere) return;
    let live = true;
    // A failed read keeps the names last read; with none, "Sent before" names no place.
    void loadSentPlaces(db, elsewhere.split(' ')).then(
      (found) => live && found && setSentPlaces(found),
      () => undefined,
    );
    return () => {
      live = false;
    };
  }, [db, elsewhere]);
  /** "4. The Customs Shed": a place's numbered name, as the card says it; null when it couldn't be read. */
  const placeNameOf = (id: string): string | null => {
    const p = sentPlaces?.get(id);
    return p ? keyedName(p.packId && p.entryId ? keyOf(p.packId, p.entryId) : null, p.name) : null;
  };

  const nameOf = useCallback((id: string) => setting?.carriers.find((c) => c.actorId === id)?.name ?? 'someone', [setting]);
  const refresh = () => {
    setTick((t) => t + 1);
    onChanged();
  };
  const close = () => setOpen(null);
  /** Her things and where each went; null while her entry or the log is still being read (no line flashes "held"). */
  const statesOf = (piece: Piece): HeldState[] | null => {
    const id = personIdOf(piece);
    const held = id && setting ? setting.holds.get(id) : undefined;
    return held && read ? heldStates(held.holds, sent, setting?.coins ?? []) : null;
  };
  /** Her log couldn't be read and nothing was read before: her piece says so in plain words, and offers no send. */
  const unreadOf = (piece: Piece): boolean => {
    const id = personIdOf(piece);
    return events === 'unread' && !!id && !!setting?.holds.has(id);
  };
  const sentStep = (seq: number): string | null => {
    if (!clock) return null;
    const seconds = secondsAt({ seq }, clock.changes, clock.seconds);
    return seconds === null ? null : sharedStep(seconds, turns);
  };

  async function send(to: string | null, thing: HeldState) {
    if (!placeId || busy || !open) return;
    setBusy(true);
    const result = await sendOne(to, placeId, thing);
    setBusy(false);
    if (!result.ok) return show({ text: result.message, error: true });
    // Back to her sheet, which says where it went (page 50); coin's row leaves her list, so focus goes to the row that
    // followed it, else to "Edit the piece's words" (sdq-1; page 74, finding 11). Coin the send couldn't carry ("7 zz")
    // stays as its row, so focus stays on it (#805 review finding 4's ⚑, ruled (a)).
    const coin = thing.treasure === 'coin';
    const rows = statesOf(open.piece)?.filter((s) => s.sent === null || s.sent.placeId === placeId) ?? [];
    const next = thing.left ? thing.key : (rows[rows.findIndex((s) => s.key === thing.key) + 1]?.key ?? 'edit');
    setOpen({ piece: open.piece, step: 'person', key: null, focus: coin ? next : null });
    refresh();
    toastUndo(result.value.eventId, coin ? heldCoinSentWords(thing, to, nameOf) : heldSentWords(thing, to, nameOf));
  }

  /**
   * Send all (fx3-12; 77-I2): every row she can still give in one send, coin included (elb-8), so one Undo takes it all
   * back. Her sheet then closes, as a find sheet does once nothing is left, and focus goes back to her piece.
   */
  async function sendAll(to: string | null, things: readonly HeldState[]) {
    if (!placeId || busy || things.length === 0) return;
    setBusy(true);
    const result = await runCommand(registry, db, user, giveFind, { campaignId: campaign.id, to, placeId, ...heldSendOf(things) });
    setBusy(false);
    if (!result.ok) return show({ text: result.message, error: true });
    close();
    refresh();
    toastUndo(result.value.eventId, heldAllSentWords(things, to, nameOf));
  }

  /** A send's toast, with Undo: the send's own Undo, at once; refused, the error toast with the reason. */
  const toastUndo = (eventId: string, text: string) =>
    show({
      text,
      onUndo: () =>
        void runCommand(registry, db, user, undoFind, { campaignId: campaign.id, eventId }).then((undone) => {
          refresh();
          if (!undone.ok) show({ text: undone.message, error: true });
        }),
    });

  /**
   * One thing a send, no coin; its row is her held key alone (piece E), never a hoard row. Her coin (EB4) is the same send
   * with its coins and no thing; a priced lump is a thing by its words, its worth never sent (sitting B).
   */
  const sendOne = (to: string | null, at: string, thing: HeldState) => runCommand(registry, db, user, giveFind, { campaignId: campaign.id, to, placeId: at, ...heldSendOf([thing]) });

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
    // No toast (page 92 part 2, nfg-7g, 92-7): her sheet shows the thing back with her, offering where to send it again.
    refresh();
  }

  const states = open ? statesOf(open.piece) : null;
  const held = open && setting ? setting.holds.get(personIdOf(open.piece) ?? '') : undefined;
  const personName = held?.name ?? '';
  const thing = open && states && open.key ? (states.find((s) => s.key === open.key) ?? null) : null;
  const here = states ? states.filter((s) => s.sent === null || s.sent.placeId === placeId) : [];
  const before = states ? states.flatMap((s) => (s.sent !== null && s.sent.placeId !== placeId ? [{ thing: s, went: s.sent }] : [])) : [];
  /** Where a sent thing went, on its own sheet: "Sent to Wren, turn 3." from here; from another place, that place too (sb4-13). */
  const wentWords = (went: HeldSend): string =>
    went.placeId === placeId ? sentPieceWords(went.to, nameOf, sentStep(went.seq)) : sentThereWords(went.to, nameOf, placeNameOf(went.placeId), sentStep(went.seq));
  // What Send all sends: every row here she can still give (fx3-12).
  const givable = here.filter(heldGivable);
  const characters = (setting?.carriers ?? []).filter((c) => c.actorId !== null);
  const sheets =
    open && states ? (
      open.all && open.step === 'send' ? (
        <SendSheet back={personName} words={heldSendAllWords(givable)} onBack={() => setOpen({ piece: open.piece, step: 'person', key: null })} onCharacter={() => setOpen({ ...open, step: 'who' })} onStash={() => void sendAll(null, givable)} onClose={close} />
      ) : open.all && open.step === 'who' ? (
        <WhichCharacter characters={characters} onBack={() => setOpen({ ...open, step: 'send' })} onPick={(id) => void sendAll(id, givable)} onClose={close} />
      ) : open.step === 'person' || !thing ? (
        <PersonSheetView
          name={personName}
          over={placeName || undefined}
          words={open.piece.text}
          rows={here}
          before={before.map(({ thing: s, went }) => ({ thing: s, line: sentBeforeWords(s, went.to, nameOf, placeNameOf(went.placeId)) }))}
          missing={missingWords(held?.holds.missing ?? 0, personName)}
          nameOf={nameOf}
          coins={setting?.coins ?? []}
          focus={open.focus ?? null}
          onThing={(s) => setOpen({ ...open, step: 'thing', key: s.key })}
          onSendAll={givable.length > 0 ? () => setOpen({ piece: open.piece, step: 'send', key: null, all: true }) : null}
          onEdit={() => {
            setOpen(null);
            onEdit(open.piece);
          }}
          onClose={close}
        />
      ) : open.step === 'thing' ? (
        <FoundThingSheet
          hoard={{ name: heldThingWords(thing), words: sentence(thing.note), rows: [] }}
          over={personName}
          went={thing.sent ? wentWords(thing.sent) : null}
          cannotSend={cannotSendCoin(thing) ? CANNOT_SEND_COIN_WORDS : undefined}
          onCharacter={() => setOpen({ ...open, step: 'who' })}
          onStash={() => void send(null, thing)}
          onTakeBack={() => void takeBack(thing)}
          onClose={close}
        />
      ) : (
        <WhichCharacter characters={characters} onBack={() => setOpen({ ...open, step: 'thing' })} onPick={(id) => void send(id, thing)} onClose={close} />
      )
    ) : null;

  return {
    /** Whether her piece's words and arrow open her sheet: she holds something an attached pack has (page 50). */
    opens: (piece: Piece): boolean => statesOf(piece) !== null,
    open: (piece: Piece) => setOpen({ piece, step: 'person', key: null }),
    /** Her Carries line, or null: a piece that names no one who carries anything, or still loading, is as today. */
    carriesOf: (piece: Piece): ReactNode => {
      if (unreadOf(piece)) return <span className="person-carries">{carriesUnreadWords(setting?.holds.get(personIdOf(piece) ?? '')?.name ?? 'Someone')}</span>;
      const found = statesOf(piece);
      return found ? <CarriesLine {...carriesWords(found, nameOf)} /> : null;
    },
    /** Whether her sheet is open (Move on plain behind it, as TR1). */
    isOpen: sheets !== null,
    sheets: sheets && <SheetScope.Provider value>{sheets}</SheetScope.Provider>,
  };
}
