// The treasure at a place on the GM's card (page 30, HM1 and HM3; page 44, TR1; page 97, 97-G27 and 97-G28; #1672): a
// hoard's box (#1671), or an old Treasure row (`OldPieces`), opens Treasure here, the one list of everything at the place, where each
// thing and coin is given with the one Give sheet; the line under a piece says where its things went; and a magic item's
// eye. What is left is counted from the GM's log and the units destroyed or given outside the party (`leftOf`).
// Everything here is the GM's: nothing of a hoard's rows or a thing's worth reaches a player.
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import { withoutThe, withTheStart } from '../core/nameWords.ts';
import { loadCommandLog, type LogEvent } from '../core/events.ts';
import type { Db } from '../core/supabase.ts';
import { undoLatest } from '../core/undo.ts';
import { whyNotUndone } from './undoWords.ts';
import { giveFind, goneUnits, liveSends, loadClockChanges, NOT_NAMED_WORDS, rowKey, sendOf, secondsAtSend, undoFind, type ClockChanges } from '../modules/expedition/findSend.ts';
import { hoardRows, magicPieceOf, namedThings, rowTreasure, thingPieceHoard, thingWords, type Hoard, type HoardRow } from '../modules/expedition/hoard.ts';
import { destroyTreasure, giveOutside, leftOf, loadDestroyed, taken, type DestroyedUnits, type Take } from '../modules/expedition/hoardUnits.ts';
import { heldLinesOf, loadHolders, loadRevealed, showItemTruth } from '../modules/expedition/itemTruth.ts';
import { magicItemOf } from '../modules/expedition/placeFromPack.ts';
import { sharedStep, type TurnClock } from '../modules/expedition/placeKnowledge.ts';
import type { GroupPlace, Piece } from '../modules/expedition/placePlay.ts';
import { canGive, giveTitle, stacksLeft, stackWords, stackWorth, takeOf, theStack, treasureGone, type GivableStack, type ThingStack, type TreasureStack } from '../modules/expedition/treasureHere.ts';
import { CANNOT_SEND_COIN_WORDS } from '../modules/expedition/personGive.ts';
import { denominationsOf, type Denomination } from '../modules/inventory/coinWords.ts';
import { loadCarriers, type NamedCarrier } from '../modules/inventory/inventory.ts';
import { loadCampaignEntries, loadCampaignPacks, type CampaignEntry } from '../modules/library/campaignPacks.ts';
import { plainLinks } from '../modules/library/linkMarks.ts';
import { magicRowsOf } from '../modules/library/magicRows.ts';
import { entryByRef } from '../modules/library/stack.ts';
import { itemFields } from '../modules/library/itemFields.ts';
import { settingKeysOf, type SettingPack } from '../modules/expedition/settingEntries.ts';
import { Dialog, SheetScope } from '../ui/Dialog.tsx';
import { Icon } from '../ui/icons.tsx';
import { useBlockedSheet } from '../ui/BlockedSheet.tsx';
import { ListRow, RowList } from '../ui/parts.tsx';
import { useToast } from '../ui/ToastHost.tsx';
import type { OpenCampaign } from './Campaigns.tsx';
import type { PieceFind } from './PlaceCard.tsx';
import { useGiveToasts } from './giveToasts.tsx';
import { GiveSheet, treasureTakers } from './GiveSheet.tsx';
import { useMagicEyes } from './magicEyes.tsx';
import { registry } from './services.ts';
import { TreasureHere, TreasureItemSheet, type TreasureInfo } from './TreasureHere.tsx';
import './HoardSheet.css';

/** Where a sent row went, in words (PK5b): "Sent to Wren", or "In the party stash". */
export const sentWords = (to: string | null, nameOf: (id: string) => string): string => (to === null ? 'In the party stash' : `Sent to ${nameOf(to)}`);

/**
 * The line under a hoard's piece on the GM's card (HM1, HM3, HM5; PK5b), from its rows with nothing left (`gone`): nothing
 * while none is; "Sent to Wren" (or "In the party stash") once everything went to one; "All sent: Wren, Ash, the party
 * stash" once everything went to several, each named once; "2 of 5 sent" while some is left (plan B15). Once nothing is
 * left and some of it was destroyed or given outside the party: "Nothing left here."
 */
export function hoardLine(rows: readonly HoardRow[], gone: ReadonlyMap<string, readonly (string | null)[] | 'none'>, nameOf: (id: string) => string): { text: string; tick: boolean } | null {
  const went = rows.flatMap((r) => gone.get(rowKey(r)) ?? []);
  const count = rows.filter((r) => gone.has(rowKey(r))).length;
  if (count === 0) return null;
  if (count < rows.length) return { text: `${count} of ${rows.length} ${went.includes('none') ? 'gone' : 'sent'}`, tick: false };
  if (went.includes('none')) return { text: 'Nothing left here.', tick: false };
  const takers = [...new Set(went)];
  if (takers.length === 1) return { text: sentWords(takers[0]!, nameOf), tick: true };
  return { text: `All sent: ${takers.map((t) => (t === null ? 'the party stash' : nameOf(t))).join(', ')}`, tick: true };
}

const capital = (text: string): string => (text ? `${text[0]!.toUpperCase()}${text.slice(1)}` : text);
const lowerFirst = (text: string): string => (text ? text[0]!.toLowerCase() + text.slice(1) : text);

/**
 * What a Treasure piece's one button is named for (sf-8, fxl-1): the hoard's name, else the piece's own lead word, else
 * its one row's words ("Bronze ring"), else the piece's words. Pure.
 */
export function findName(hoard: Pick<Hoard, 'name' | 'rows'>, piece: Pick<Piece, 'text' | 'lead'>): string {
  const only = hoard.rows.length === 1 ? hoard.rows[0]! : null;
  return hoard.name ?? (piece.lead?.trim() || (only ? (only.kind === 'thing' ? thingWords(only) : only.text) : piece.text));
}

/**
 * A sent piece's line in its sheet (sf-8, TR1): "Sent to Wren, turn 3." or "In the party stash, turn 3.", the turn in
 * the strip's own step words when the send was in the expedition under way; else "Sent to Wren.".
 */
export const sentPieceWords = (to: string | null, nameOf: (id: string) => string, step: string | null = null): string => `${sentWords(to, nameOf)}${step ? `, ${step}` : ''}.`;

/**
 * The toast of a magic item's eye (HM3; Home Two's alternative, Francis picked B, 24 Nov): "Shown to the players: <name>."
 * and, for the item where it is held, "The <thing> <holder's full name> holds now carries its name.", a character and a
 * hireling alike, with no possessive; the stash: "The <thing> in the party stash now carries its name."; a holder whose
 * name isn't known (''): "The <thing> now carries its name.". Never a group's name: once revealed, the name is every
 * player's (Francis, 2026-11-21).
 */
export function truthToastWords(name: string, thing: string, holders: readonly (string | null)[]): string {
  const first = `Shown to the players: ${name}.`;
  const plain = lowerFirst(thing);
  if (holders.length === 0) return first;
  if (holders.length > 1) return `${first} Each ${withoutThe(plain)} sent now carries its name.`;
  const holder = holders[0];
  if (holder === null) return `${first} ${withTheStart(plain)} in the party stash now carries its name.`;
  return holder ? `${first} ${withTheStart(plain)} ${holder} holds now carries its name.` : `${first} ${withTheStart(plain)} now carries its name.`;
}

interface Setting {
  coins: Denomination[];
  items: Set<string>;
  /** Each item's `bundle` over 1, by the same keys as `items` (KG-6, P-7): a find's `qty` of it is whole bundles. */
  bundles: Map<string, number>;
  libraryIds: Map<string, string>;
  /** The setting's item behind a find, by the same keys: its words and category. */
  entries: Map<string, CampaignEntry>;
  /** The setting's rules sets, for the item's fields. */
  rulesSets: Record<string, unknown>[];
  carriers: NamedCarrier[];
}

/**
 * The setting's coins and items a hoard reads. An entry kept only because something still uses it (marked removed,
 * #316) is no longer the pack's, so a find is never matched to it (review of spec supplement-import, finding 4). An
 * item is found by its bare id, and by "<meta.id>:<id>" for a find's `itemRef` naming the setting's item (EB5), so
 * that find is given as the setting's own library entry, with its weight. A pack not attached: no such key, so its
 * find goes as a one-off by its words, as built. An item's `bundle` (a whole number over 1) is kept by the same keys, so
 * a find counts whole bundles (KG-6, P-7).
 */
export function hoardSettingOf(entries: readonly CampaignEntry[], carriers: NamedCarrier[], packs: readonly SettingPack[] = []): Setting {
  const all = entries.filter((e) => !e.removed);
  const items = all.filter((e) => e.kind === 'item');
  const keyed: [string, CampaignEntry][] = [...items.map((e) => [e.packEntryId, e] as [string, CampaignEntry]), ...settingKeysOf(packs, items, 'item')];
  const rulesSets = all.filter((e) => e.kind === 'rulesSet').map((e) => e.data);
  return {
    coins: denominationsOf(rulesSets),
    rulesSets,
    entries: new Map(keyed),
    items: new Set(keyed.map(([key]) => key)),
    bundles: new Map(keyed.flatMap(([key, e]) => (Number.isInteger(e.data.bundle) && (e.data.bundle as number) > 1 ? [[key, e.data.bundle as number] as const] : []))),
    libraryIds: new Map(keyed.flatMap(([key, e]) => (e.entryId ? [[key, e.entryId] as const] : []))),
    carriers,
  };
}

/**
 * Treasure here, opened from a piece; over it a treasure's own sheet, the Give sheet, or a send's (Take it back). With no
 * `piece` the treasure's sheet stands alone, opened from the item's box in the book's words (#1674).
 */
type Open = { piece: Piece | null; item?: string; give?: string; send?: string; /** An item opened from its box alone: the place it is at. */ at?: string | null } | null;

/** The icon before a treasure (97-G28): coin, a weapon, a light, a one-off, else a thing of the pack. */
export function treasureIcon(stack: Pick<TreasureStack, 'kind'>, entry: CampaignEntry | undefined): TreasureInfo['icon'] {
  if (stack.kind !== 'thing') return 'two-coins';
  if (!entry) return 'gem';
  const category = String(entry.data.category ?? '');
  if (entry.data.weapon || /weapon/i.test(category)) return 'broadsword';
  if (entry.data.light || /light/i.test(category)) return 'torch';
  return 'knapsack';
}

/** Coin the book writes its own way: those words, or the pack's note on how they are read (pk-11, pf-24a). */
export const printedOf = (stack: TreasureStack): string => (stack.kind === 'coin' ? (stack.row.readAs?.note ?? (stack.row.text.replace(/\.$/, '') === stackWords(stack) ? '' : stack.row.text)) : '');

/** A row's icon and what it says after the name: what the thing does (a magic item's own words first), else what it is worth. */
export function treasureInfoOf(stack: TreasureStack, entry: CampaignEntry | undefined, magic: string | null, coins: readonly Denomination[]): TreasureInfo {
  const blurb = [entry?.data.blurb, entry?.data.description].find((t): t is string => typeof t === 'string' && t.trim() !== '');
  return { icon: treasureIcon(stack, entry), about: plainLinks(magic ?? blurb?.trim() ?? '') || printedOf(stack) || (stackWorth(stack, coins) ?? '') };
}

/**
 * The hoard's piece and the magic item's eye on the GM's card (B15). `place` is the place's pack entry (its treasure
 * and hoards); `row` the group's visit.
 */
export function useHoards({
  db,
  user,
  campaign,
  row,
  place,
  turns = null,
  onEdit,
  onChanged,
}: {
  db: Db;
  user: CurrentUser;
  campaign: OpenCampaign;
  row: GroupPlace | null;
  place: Record<string, unknown> | null;
  /** The expedition's step on the clock, for "Sent to Wren, turn 3." (TR1); null: the line names no turn. */
  turns?: TurnClock | null;
  onEdit: (piece: Piece) => void;
  onChanged: () => void;
}) {
  const show = useToast();
  const blocked = useBlockedSheet();
  const [setting, setSetting] = useState<Setting | null>(null);
  const [events, setEvents] = useState<LogEvent[]>([]);
  const [destroyed, setDestroyed] = useState<DestroyedUnits[]>([]);
  const [clock, setClock] = useState<ClockChanges | null>(null);
  const [tick, setTick] = useState(0);
  const [open, setOpen] = useState<Open>(null);
  const [busy, setBusy] = useState(false);
  // Focus goes back to what opened the sheet, the hoard's box or a piece's Give, as it closes, from any step (impeccable audit 1):
  // the Dialog's own rule now, which goes back past a step's button.
  const close = () => setOpen(null);
  const placeId = row?.place?.id ?? null;
  const hasTreasure = !!place && Array.isArray(place.treasure) && place.treasure.length > 0;

  // The setting's coins and items, and who can take a find: read once the place has treasure.
  useEffect(() => {
    if (!hasTreasure) return;
    let live = true;
    void Promise.all([loadCampaignEntries(db, campaign.id), loadCarriers(db, campaign.id), loadCampaignPacks(db, campaign.id).catch(() => null)]).then(([entries, carriers, packs]) => {
      if (!live) return;
      setSetting(hoardSettingOf(entries ?? [], carriers ?? [], packs ?? []));
    });
    return () => {
      live = false;
    };
  }, [db, campaign.id, hasTreasure]);

  // The GM's send lines: what was sent from here, and where a found thing is now.
  useEffect(() => {
    if (!hasTreasure) return;
    let live = true;
    const sends = loadCommandLog(db, campaign.id, giveFind.name).then((found) => {
      if (live && found) setEvents(found);
      return found && liveSends(found).filter((s) => s.placeId === placeId);
    });
    // The units destroyed or given outside the party. Unread, what was last read stands: the database counts too.
    void loadDestroyed(db, campaign.id).then((found) => live && found && setDestroyed(found), () => undefined);
    // The clock's changes, for the turn each send was made in (TR1). Unread, the line names no turn.
    void loadClockChanges(db, campaign.id, sends).then((found) => live && setClock(found), () => live && setClock(null));
    return () => {
      live = false;
    };
  }, [db, campaign.id, hasTreasure, placeId, tick, row]);

  const gone = useMemo(() => goneUnits(events, destroyed, placeId ?? ''), [events, destroyed, placeId]);
  // Everything at the place, one list (srp-8).
  const all = useMemo(() => (setting && place ? rowTreasure(place, setting.coins, setting.items, setting.bundles) : []), [setting, place]);
  const stacks = useMemo(() => stacksLeft(all, gone, setting?.coins ?? []), [all, gone, setting]);
  const went = useMemo(() => treasureGone(all, gone, setting?.coins ?? [], events, placeId ?? ''), [all, gone, setting, events, placeId]);
  /** The turn a send was made in ("turn 3"), counted in the expedition under way; null when it can't be said. */
  const sentStep = (seq: number): string | null => {
    if (!clock) return null;
    const seconds = secondsAtSend(seq, clock);
    return seconds === null ? null : sharedStep(seconds, turns);
  };
  const nameOf = useCallback((id: string) => setting?.carriers.find((c) => c.actorId === id)?.name ?? 'someone', [setting]);
  const refresh = () => {
    setTick((t) => t + 1);
    onChanged();
  };

  /**
   * What a Treasure piece hands out (HM1; sf-8: every Treasure piece, a single thing too), or a piece that names a
   * thing (FX3-11, fx3-12; 77-I1: the Lantern of the Drowned): null with nothing to send.
   */
  const hoardOf = (piece: Piece): Hoard | null => {
    if (!place || !setting) return null;
    const hoard = hoardRows(piece, place, setting.coins, setting.items, setting.bundles);
    if (hoard.rows.length > 0) return hoard;
    const thing = thingPieceHoard(piece, place, setting.coins, setting.items, setting.bundles);
    return thing.rows.length > 0 ? thing : null;
  };

  /** The line under a hoard's piece (HM1, HM3, HM5). */
  const noteOf = (piece: Piece): ReactNode => {
    const hoard = hoardOf(piece);
    const line = hoard ? hoardLine(hoard.rows, went.gone, nameOf) : null;
    return line ? <SentLine text={line.text} tick={line.tick} /> : null;
  };

  const toasts = useGiveToasts({ db, user, campaignId: campaign.id, refresh });

  /** After a give: back to the list, or closed once nothing is left, focus back on what opened it (Francis picked A, 24 Nov). */
  function given(stacksGiven: readonly { stack: TreasureStack; qty: number }[]) {
    const some = stacks.some((s) => s.left > (stacksGiven.find((g) => g.stack.id === s.id)?.qty ?? 0));
    setOpen((was) => (was?.piece && some ? { piece: was.piece } : null));
    refresh();
  }

  /** Sends some of one stack, or all that is left of every stack, in one request: one Undo takes it all back. */
  async function send(to: string | null, giving: readonly { stack: GivableStack; qty: number }[]) {
    if (!placeId || !row || !setting || busy || giving.length === 0) return;
    const one = giving.length === 1 ? giving[0]! : null;
    const take: Take = one ? takeOf(one.stack, one.qty) : leftOf(gone);
    // Only rows some of which goes: a thing's place in the send is its place here (`namedThings`).
    const rows = all.filter((r) => giving.some((g) => rowKey(g.stack.row) === rowKey(r)));
    const what = sendOf(rows, setting.libraryIds, take);
    setBusy(true);
    // Each thing whose magic item's piece is revealed, to any group, arrives named (HM3's pick; the local review of #10),
    // every one in the send. If the shows can't be read, those shown on this card still count.
    const magic = place ? row.pieces.filter((p) => magicPieceOf(p, place) !== null) : [];
    const revealed = (await loadRevealed(db, magic.map((p) => p.id))) ?? new Set(magic.filter((p) => p.shown).map((p) => p.id));
    const named = place ? namedThings(rows, row.pieces, place, revealed) : [];
    const result = await runCommand(registry, db, user, giveFind, { campaignId: campaign.id, to, placeId, things: what.things, coins: what.coins, rows: what.rows, named });
    setBusy(false);
    if (!result.ok) return show({ text: result.message, error: true });
    given(giving);
    const said = `${to === null ? 'Put in the party stash' : `Sent to ${nameOf(to)}`}: ${giving.map((g) => stackWords(g.stack, g.qty)).join(', ')}.`;
    // A magic item that couldn't be named still went: the toast keeps its Undo and says what to do (the review of #1101).
    const { eventId, notNamed } = result.value;
    void toasts.sent(eventId, to, notNamed ? `${said} ${NOT_NAMED_WORDS}` : said);
  }

  /** Given to someone outside the party (#1732): it leaves the place, and the app tracks it no further. */
  async function sendOutside(to: string, stack: GivableStack, qty: number) {
    if (!placeId || busy) return;
    const units = taken(stack.units, () => qty);
    if (!units) return;
    const words = stackWords(stack, qty);
    setBusy(true);
    const result = await runCommand(registry, db, user, giveOutside, { campaignId: campaign.id, placeId, to, units: [units], name: words });
    setBusy(false);
    if (!result.ok) return show({ text: result.message, error: true });
    given([{ stack, qty }]);
    toasts.gaveAway(result.target ?? null, to, words);
  }

  /** A thing found here destroyed (#1674): all that is left of it, at once, with Undo in the toast and no question. */
  async function destroy(stack: ThingStack) {
    if (!placeId || busy) return;
    const units = taken(stack.units, () => stack.left);
    if (!units) return;
    setBusy(true);
    const result = await runCommand(registry, db, user, destroyTreasure, { campaignId: campaign.id, placeId, units, name: stack.row.text.replace(/\.$/, '') });
    setBusy(false);
    if (!result.ok) return show({ text: result.message, error: true });
    given([{ stack, qty: stack.left }]);
    toasts.destroyed(result.target ?? null, theStack(stack));
  }

  /**
   * "Take it back" on a send's sheet (sf-8, TR1): the send's own Undo, at once, with no toast (92-7): what went is on the
   * list again. Refused (the thing was used or passed on): the error toast with the reason, as every refused command on
   * this page says it.
   */
  async function takeBack(eventId: string) {
    if (busy) return;
    setBusy(true);
    const undone = await runCommand(registry, db, user, undoFind, { campaignId: campaign.id, eventId });
    setBusy(false);
    if (!undone.ok) return show({ text: undone.message, error: true });
    setOpen((was) => was && { piece: was.piece });
    refresh();
  }

  /** A magic item's piece, its eye tapped while hidden (HM3): shown, and the item named wherever it is held. */
  const isMagic = (piece: Piece): boolean => !!place && magicPieceOf(piece, place) !== null;
  async function showTruth(piece: Piece) {
    if (!row || !place || !placeId || busy) return;
    const magic = magicPieceOf(piece, place);
    if (!magic) return;
    setBusy(true);
    // Every line the thing went to, whoever holds it now (Francis, 2026-11-21: a revealed name is everyone's).
    const lines = heldLinesOf(events, placeId, magic.entry);
    const held = await loadHolders(db, lines);
    if (!held) {
      setBusy(false);
      return show({ text: "Couldn't show it. Try again.", error: true });
    }
    const result = await runCommand(registry, db, user, showItemTruth, { campaignId: campaign.id, row, piece, lines });
    // The show's own row, as the command answered it (#711; FX3-15, #938): Undo on this item's toast leaves another item's show.
    const on = result.ok ? (result.target ?? null) : null;
    setBusy(false);
    refresh();
    if (!result.ok) return show({ text: result.message, error: true });
    const thing = String(((place.treasure as unknown[])[magic.entry] as Record<string, unknown>).text ?? '').trim();
    // A holder's full name, or '' when it isn't known (the toast then names the thing alone).
    const holders = lines.flatMap((line) => (held.has(line) ? [held.get(line) ?? null] : [])).map((id) => (id === null ? null : (setting?.carriers.find((c) => c.actorId === id)?.name ?? '')));
    show({
      text: truthToastWords(magic.name, thing, holders),
      onUndo: () =>
        void (async () => {
          const notUndone = whyNotUndone(on ? await undoLatest(registry, db, user, campaign.id, showItemTruth.name, on) : { kind: 'nothing' });
          refresh();
          if (notUndone) show({ text: notUndone, error: true });
        })(),
    });
  }

  /** The setting's item a stack is, and what the GM reads of it: the magic item's words, else the item's own. */
  const entryOf = (stack: TreasureStack) => (stack.kind === 'thing' && stack.row.itemId ? setting?.entries.get(stack.row.itemId) : undefined);
  const magicLine = (stack: TreasureStack): Record<string, unknown> | null =>
    stack.kind === 'thing' && stack.row.magic !== null && Array.isArray(place?.treasure) ? ((place.treasure as unknown[])[stack.row.entry] as Record<string, unknown>) : null;
  const magicOf = (stack: TreasureStack): string | null => {
    const entry = magicLine(stack);
    return entry ? (magicItemOf(entry)?.text ?? null) : null;
  };
  const infoOf = (stack: TreasureStack): TreasureInfo => {
    return treasureInfoOf(stack, entryOf(stack), magicOf(stack), setting?.coins ?? []);
  };
  /** Give, from a row's hand or the item's sheet; coin the setting has no word for says why it can't go. */
  const openGive = (stack: TreasureStack, button: Element) => (canGive(stack) ? setOpen((was) => was && { ...was, give: stack.id }) : blocked.explain(CANNOT_SEND_COIN_WORDS, '', button));

  const back = () => setOpen((was) => (was?.piece ? { piece: was.piece } : null));
  const item = open?.item && (open.piece || open.at === placeId) ? stacks.find((s) => s.id === open.item) : undefined;
  const itemEntry = item && entryOf(item);
  const itemRead = itemEntry && itemFields(itemEntry, { rulesSets: setting?.rulesSets ?? [] });
  const itemMagic = item ? magicOf(item) : null;
  // A magic item's rows (97-G31): its own words stand in them, so the box's line says only what the pack says beside them.
  const line = item ? magicLine(item) : null;
  const magicRows = line ? magicRowsOf(line) : null;
  const itemEyes = useMagicEyes({ db, user, campaignId: campaign.id, at: magicRows && item && placeId ? { placeId, itemKey: rowKey(item.row) } : null, explain: blocked.explain });
  const magicItem = line?.magicItem as Record<string, unknown> | undefined;
  const itemWords = magicRows ? [magicItem?.text, magicItem?.noticed].find((t): t is string => typeof t === 'string' && t.trim() !== '') : itemMagic;
  const giving = open?.give ? stacks.filter(canGive).find((s) => s.id === open.give) : undefined;
  const sending = open?.send ? went.sends.find((s) => s.eventId === open.send) : undefined;
  const givable = stacks.filter(canGive);
  const piece = open?.piece ?? null;
  const sheets =
    open && all.length > 0 && (piece || item) ? (
      <>
        {piece && (
          <TreasureHere
            stacks={stacks}
            infoOf={infoOf}
            sends={went.sends}
            sentLine={(s) => <SentLine text={sentPieceWords(s.to, nameOf, sentStep(s.seq))} tick />}
            busy={busy}
            onOpen={(stack) => setOpen({ piece, item: stack.id })}
            onGive={openGive}
            onSendAll={givable.length > 0 ? () => void send(null, givable.map((stack) => ({ stack, qty: stack.left }))) : null}
            onSend={(s) => setOpen({ piece, send: s.eventId })}
            onEdit={() => {
              setOpen(null);
              onEdit(piece);
            }}
            onClose={close}
          />
        )}
        {item && (
          <TreasureItemSheet
            db={db}
            campaignId={campaign.id}
            stack={item}
            paragraphs={[...(itemWords ? [itemWords] : []), ...(itemRead?.paragraphs ?? []), ...(printedOf(item) ? [printedOf(item)] : [])]}
            home={itemEntry?.packId ?? null}
            fields={itemRead ?? null}
            worth={stackWorth(item, setting?.coins ?? [])}
            magic={magicRows && { name: magicRows.rows[0]!.text, face: magicRows.face, rows: magicRows.rows, eyes: itemEyes.eyes, retry: itemEyes.failed ? itemEyes.retry : null }}
            onGive={(button) => openGive(item, button)}
            onDestroy={item.kind === 'thing' ? () => void destroy(item) : null}
            onClose={back}
          />
        )}
        {sending && <SentSheet title={capital(sending.words)} went={sentPieceWords(sending.to, nameOf, sentStep(sending.seq))} onTakeBack={() => void takeBack(sending.eventId)} onClose={back} />}
        {giving && (
          <GiveSheet
            db={db}
            campaignId={campaign.id}
            titleOf={(qty) => giveTitle(giving, qty)}
            of={giving.left}
            remember={giving.kind === 'coin' ? 'coin' : String(entryOf(giving)?.data.category ?? 'treasure')}
            people={treasureTakers(setting?.carriers ?? [], giving.kind === 'coin')}
            busy={busy}
            onGive={(qty, to) => void send(to.actorId!, [{ stack: giving, qty }])}
            onStash={(qty) => void send(null, [{ stack: giving, qty }])}
            onSomeoneElse={(qty, to) => void sendOutside(to, giving, qty)}
            onClose={() => setOpen({ ...open, give: undefined })}
          />
        )}
        {blocked.sheet}
      </>
    ) : null;

  /**
   * A Treasure piece's find on its row (pg30-1; sf-8: every Treasure piece with something to send), or null with
   * nothing to send. fxl-1 (page 67, 67-2 A): the name its sheet heads with, for the spoken names, and whether a thing
   * is left unsent (Give…; a hoard partly sent too) or everything went (the arrow).
   */
  const findOf = (piece: Piece): PieceFind | null => {
    const found = hoardOf(piece);
    if (!found) return null;
    return {
      name: findName(found, piece),
      left: stacksLeft(found.rows, gone, setting?.coins ?? []).length > 0,
      open: open?.piece?.id === piece.id,
      onOpen: () => setOpen({ piece }),
    };
  };

  return {
    findOf,
    /** What a box's `hoard` tap opens (07 §2; #1671): Treasure here, by the hoard's name; null where no piece has it. */
    findNamed: (name: string): PieceFind | null => {
      const piece = (row?.pieces ?? []).find((p) => hoardOf(p)?.name === name);
      return piece ? findOf(piece) : null;
    },
    /** What an item's box opens when it is treasure still here (#1674): its own sheet; null when it isn't. */
    itemNamed: (itemId: string): (() => void) | null => {
      // Through the lookup, so a box that names the item by an old id still finds it (arch2-7).
      const named = entryByRef([...(setting?.entries.values() ?? [])], 'item', itemId);
      const stack = stacks.find((s) => s.kind === 'thing' && s.row.itemId !== null && (s.row.itemId === itemId || (named && entryOf(s)?.packEntryId === named.packEntryId)));
      return stack ? () => setOpen({ piece: null, item: stack.id, at: placeId }) : null;
    },
    noteOf,
    /** Whether Treasure here or a sheet from it is open, its own button the accent (Move on plain behind it; page 44, TR1). */
    isOpen: sheets !== null,
    isMagic,
    showTruth,
    // On a phone the Sheet variant, rising from the foot (HM5, pg30-5); on a tablet and the PC the centred card (fx3-7).
    sheets: sheets && <SheetScope.Provider value>{sheets}</SheetScope.Provider>,
  };
}

/** "✓ Sent to Wren" under a hoard's piece or row (PK5b): the tick and the words; a half-sent count has no tick. */
export function SentLine({ text, tick, plain = false }: { text: string; tick: boolean; plain?: boolean }) {
  return (
    <span className={plain ? 'hoard-sent hoard-sent--plain' : 'hoard-sent'}>
      {tick && <Icon name="tick" size={16} />}
      {text}
    </span>
  );
}

/** "Edit the piece's words", each find sheet's last row (page 44, TR1): the quill before the words. */
export function EditWordsRow({ onEdit }: { onEdit: () => void }) {
  return <ListRow lead={<Icon name="quill-ink" size={24} />} title="Edit the piece's words" onOpen={onEdit} />;
}

/**
 * The sheet of a thing already sent, or that can't be (page 44, TR1; page 50, 50-1): where it went, in plain type, and
 * "Take it back", which acts at once and so has no arrow; or why it can't be sent.
 */
export function SentSheet({ title, over, words, went, onTakeBack, onClose }: {
  title: string;
  over?: string;
  words?: string | null;
  /** "Sent to Wren, turn 3."; or, for coin the setting has no word for, null and `words` say why. */
  went: string | null;
  onTakeBack?: () => void;
  onClose: () => void;
}) {
  return (
    <Dialog label={title} over={over} onClose={onClose}>
      <div className="hoard-sheet" data-toast-above>
        {words && <p className="hoard-sheet__words">{words}</p>}
        {went !== null && <SentLine text={went} tick plain />}
        {went !== null && onTakeBack && (
          <RowList label="Where it went" dotted>
            <ListRow lead={<Icon name="anticlockwise-rotation" size={24} />} title="Take it back" chevron={false} onOpen={onTakeBack} />
          </RowList>
        )}
      </div>
    </Dialog>
  );
}
