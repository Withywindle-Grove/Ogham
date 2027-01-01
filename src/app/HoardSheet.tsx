// The treasure at a place on the GM's page (page 30, HM1; page 44, TR1; page 97, 97-G27 and 97-G28; #1672): a hoard's
// box (#1671) opens Treasure here, the one list of everything at the place, where each thing and coin is given with the
// one Give sheet; an item's box opens that thing's own sheet while it is still here (#1674). What is left is counted from
// the GM's log and the units destroyed or given outside the party (`leftOf`).
// Everything here is the GM's: nothing of a hoard's rows or a thing's worth reaches a player.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import { loadCommandLog, type LogEvent } from '../core/events.ts';
import type { Db } from '../core/supabase.ts';
import { giveFind, goneUnits, liveSends, loadClockChanges, NOT_NAMED_WORDS, rowKey, sendOf, secondsAtSend, undoFind, type ClockChanges, type ReadFrom } from '../modules/expedition/findSend.ts';
import { hoardRows, magicPieceOf, namedThings, namesTreasure, rowTreasure, thingPieceHoard, type Hoard, type HoardRow, type ThingRow } from '../modules/expedition/hoard.ts';
import { destroyTreasure, giveOutside, leftOf, loadDestroyed, taken, type DestroyedUnits, type Take } from '../modules/expedition/hoardUnits.ts';
import { loadRevealed } from '../modules/expedition/itemTruth.ts';
import { magicOnSheet, sameRows } from '../modules/expedition/magicOnSheet.ts';
import { sharedStep, type TurnClock } from '../modules/expedition/placeKnowledge.ts';
import type { GroupPlace, Piece } from '../modules/expedition/placePlay.ts';
import { canGive, giveTitle, givingOf, stacksLeft, someWorth, stackWords, stackWorth, takeOf, theStack, treasureGone, type GivableStack, type Giving, type ThingStack, type TreasureStack } from '../modules/expedition/treasureHere.ts';
import { CANNOT_SEND_COIN_WORDS } from '../modules/expedition/personGive.ts';
import { denominationsOf, type Denomination } from '../modules/inventory/coinWords.ts';
import { loadCarriers, type NamedCarrier } from '../modules/inventory/inventory.ts';
import { loadCampaignEntries, loadCampaignPacks, type CampaignEntry } from '../modules/library/campaignPacks.ts';
import { rulesSetsLowestFirst } from '../modules/library/categoryWord.ts';
import { plainLinks } from '../modules/library/linkMarks.ts';
import { entryByRef } from '../modules/library/stack.ts';
import { itemFields } from '../modules/library/itemFields.ts';
import { withRulesSetsInForce } from '../modules/library/settingInPlay.ts';
import { isWeaponByKind } from '../modules/inventory/packView.ts';
import { settingKeysOf, type SettingPack } from '../modules/expedition/settingEntries.ts';
import { Dialog, SheetScope } from '../ui/Dialog.tsx';
import { Icon } from '../ui/icons.tsx';
import { isFlask } from './itemKindIcon.ts';
import { useBlockedSheet } from '../ui/BlockedSheet.tsx';
import { ListRow, RowList } from '../ui/parts.tsx';
import { useToast } from '../ui/ToastHost.tsx';
import type { OpenCampaign } from './Campaigns.tsx';
import { loadAcStyle } from './campaignSetting.ts';
import { useGiveToasts } from './giveToasts.tsx';
import { GiveSheet, treasureTakers } from './GiveSheet.tsx';
import { useMagicEyes } from './magicEyes.tsx';
import { registry } from './services.ts';
import { TreasureHere, TreasureItemSheet, type TreasureInfo } from './TreasureHere.tsx';
import './HoardSheet.css';

/** Where a sent row went, in words (PK5b): "Sent to Wren", or "In the party stash". */
export const sentWords = (to: string | null, nameOf: (id: string) => string): string => (to === null ? 'In the party stash' : `Sent to ${nameOf(to)}`);

const capital = (text: string): string => (text ? `${text[0]!.toUpperCase()}${text.slice(1)}` : text);
/**
 * A sent piece's line in its sheet (sf-8, TR1): "Sent to Wren, turn 3." or "In the party stash, turn 3.", the turn in
 * the strip's own step words when the send was in the expedition under way; else "Sent to Wren.".
 */
export const sentPieceWords = (to: string | null, nameOf: (id: string) => string, step: string | null = null): string => `${sentWords(to, nameOf)}${step ? `, ${step}` : ''}.`;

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
  /** The campaign's choice of armour class style (#2036). */
  acStyle?: string | null;
  carriers: NamedCarrier[];
}

/**
 * The setting's coins and items a hoard reads. An entry kept only because something still uses it (marked removed,
 * #316) is no longer the pack's, so a find is never matched to it (review of spec supplement-import, finding 4). An
 * item is found by its bare id, and by "<meta.id>:<id>" for a find's `itemRef` naming the setting's item (EB5), so
 * that find is given as the setting's own library entry, with its weight. A pack not attached: no such key, so its
 * find goes as a one-off by its words, as built. An item's `bundle` (a whole number over 1) is kept by the same keys, so
 * a find counts whole bundles (KG-6, P-7). The rules sets give the coins' and the categories' words, lowest pack first, as
 * the stack lays them; one an option switches off gives none (#2048): marked `optionOff` in a setting in play, or left
 * out before by `withRulesSetsInForce` where the entries come as read.
 */
export function hoardSettingOf(entries: readonly (CampaignEntry & { optionOff?: string })[], carriers: NamedCarrier[], packs: readonly SettingPack[] = []): Setting {
  const all = entries.filter((e) => !e.removed);
  const items = all.filter((e) => e.kind === 'item');
  const keyed: [string, CampaignEntry][] = [...items.map((e) => [e.packEntryId, e] as [string, CampaignEntry]), ...settingKeysOf(packs, items, 'item')];
  const inForce = all.filter((e) => e.kind === 'rulesSet' && !e.optionOff);
  const rulesSets = packs.length > 0 ? rulesSetsLowestFirst(packs, inForce) : inForce.map((e) => e.data);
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
type Open = { piece: Piece | null; item?: string; give?: string; /** How many the Give sheet begins with, picked on the item's own sheet (#2384). */ qty?: number | undefined; send?: string; /** An item opened from its box alone: the place it is at. */ at?: string | null } | null;

const NOTHING: never[] = [];

/** The icon before a treasure (97-G28): coin, a weapon, a light, a one-off, else a thing of the pack. */
export function treasureIcon(stack: Pick<TreasureStack, 'kind'>, entry: CampaignEntry | undefined): TreasureInfo['icon'] {
  if (stack.kind !== 'thing') return 'two-coins';
  if (!entry) return 'gem';
  const category = String(entry.data.category ?? '');
  if (isWeaponByKind({ category, details: entry.data })) return 'broadsword';
  if (typeof entry.data.lightTypeId === 'string') return 'torch';
  // Gear that can be thrown is no weapon; a flask of oil may be filed under light, and is no light.
  if (entry.data.weapon && isFlask(entry.name)) return 'round-bottom-flask';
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

/** The treasure that an item's id names, by an old id too (arch2-7); each looked up once and kept. */
function thingsNamedIn(all: readonly HoardRow[], entries: ReadonlyMap<string, CampaignEntry>): (itemId: string) => ThingRow[] {
  const kept = new Map<string, ThingRow[]>();
  return (itemId) => {
    const known = kept.get(itemId);
    if (known) return known;
    const named = entryByRef([...entries.values()], 'item', itemId);
    const rows = all.filter((r): r is ThingRow => r.kind === 'thing' && r.itemId !== null && (r.itemId === itemId || (named !== undefined && entries.get(r.itemId)?.packEntryId === named.packEntryId)));
    kept.set(itemId, rows);
    return rows;
  };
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
  from = null,
  turns = null,
  onEdit,
  onChanged,
}: {
  db: Db;
  user: CurrentUser;
  campaign: OpenCampaign;
  row: GroupPlace | null;
  place: Record<string, unknown> | null;
  /** The pack `place` was read from, and its version then. */
  from?: ReadFrom | null;
  /** The expedition's step on the clock, for "Sent to Wren, turn 3." (TR1); null: the line names no turn. */
  turns?: TurnClock | null;
  /** Opens Edit piece, on the line of the hoard that players see (#2673); false when it says why not, and the sheet stays. */
  onEdit: (piece: Piece) => boolean;
  onChanged: () => void;
}) {
  const show = useToast();
  const blocked = useBlockedSheet();
  const [setting, setSetting] = useState<Setting | null>(null);
  // Null until each was read once.
  const [sentLines, setEvents] = useState<LogEvent[] | null>(null);
  const [unitsGone, setDestroyed] = useState<DestroyedUnits[] | null>(null);
  const events = sentLines ?? NOTHING;
  const destroyed = unitsGone ?? NOTHING;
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
    void Promise.all([loadCampaignEntries(db, campaign.id), loadCarriers(db, campaign.id), loadCampaignPacks(db, campaign.id).catch(() => null), loadAcStyle(db, user.id, campaign.id)]).then(([entries, carriers, packs, acStyle]) => {
      if (!live) return;
      // With no packs read, nothing says which rules sets are switched off: all of them as read, until the next read.
      setSetting({ ...hoardSettingOf(packs ? withRulesSetsInForce(packs, entries ?? []) : (entries ?? []), carriers ?? [], packs ?? []), acStyle });
    });
    return () => {
      live = false;
    };
  }, [db, user.id, campaign.id, hasTreasure]);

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
  const log = useMemo(() => (hasTreasure && sentLines && unitsGone ? { events: sentLines, destroyed: unitsGone } : null), [hasTreasure, sentLines, unitsGone]);
  const thingsNamed = useMemo(() => thingsNamedIn(all, setting?.entries ?? new Map()), [all, setting]);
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
    const what = sendOf(rows, setting.libraryIds, take, rowKey, () => from);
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

  /**
   * Some of a thing found here destroyed (#1674, #2384), at once, with Undo in the toast and no question; its sheet stays
   * open on what is left. Answers whether they went.
   */
  async function destroy(stack: ThingStack, qty: number): Promise<boolean> {
    const units = !placeId || busy ? null : taken(stack.units, () => qty);
    if (!placeId || !units) return false;
    setBusy(true);
    const result = await runCommand(registry, db, user, destroyTreasure, { campaignId: campaign.id, placeId, units, name: stack.row.text.replace(/\.$/, '') });
    setBusy(false);
    if (!result.ok) {
      show({ text: result.message, error: true });
      return false;
    }
    if (qty < stack.left) refresh();
    else given([{ stack, qty }]);
    toasts.destroyed(result.target ?? null, theStack(stack, qty));
    return true;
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

  /** The setting's item a stack is, and what the GM reads of it: the magic item's words, else the item's own. */
  const entryOf = (stack: TreasureStack) => (stack.kind === 'thing' && stack.row.itemId ? setting?.entries.get(stack.row.itemId) : undefined);
  const magicLine = (stack: TreasureStack): Record<string, unknown> | null =>
    stack.kind === 'thing' && stack.row.magic !== null && Array.isArray(place?.treasure) ? ((place.treasure as unknown[])[stack.row.entry] as Record<string, unknown>) : null;
  const magicOf = (stack: TreasureStack): string | null => {
    const entry = magicLine(stack);
    return entry ? (magicOnSheet(entry)?.does ?? null) : null;
  };
  const infoOf = (stack: TreasureStack): TreasureInfo => {
    return treasureInfoOf(stack, entryOf(stack), magicOf(stack), setting?.coins ?? []);
  };
  /** Give, from a row's hand or the item's sheet; coin the setting has no word for says why it can't go. */
  const openGive = (stack: TreasureStack, button: Element, qty?: number) => (canGive(stack) ? setOpen((was) => was && { ...was, give: stack.id, qty }) : blocked.explain(CANNOT_SEND_COIN_WORDS, '', button));

  const back = () => setOpen((was) => (was?.piece ? { piece: was.piece } : null));
  const item = open?.item && (open.piece || open.at === placeId) ? stacks.find((s) => s.id === open.item) : undefined;
  const itemEntry = item && entryOf(item);
  const itemRead = itemEntry && itemFields(itemEntry, { rulesSets: setting?.rulesSets ?? [], acStyle: setting?.acStyle ?? null });
  const line = item ? magicLine(item) : null;
  const { rows: magicRows, words: itemWords } = (line && magicOnSheet(line)) ?? { rows: null, words: '' };
  const itemEyes = useMagicEyes({ db, user, campaignId: campaign.id, at: magicRows && item && placeId ? { placeId, itemKey: rowKey(item.row) } : null, explain: blocked.explain });
  // An eye is drawn only where the database reads these very rows (#2090).
  const sameItem = !!magicRows && !!itemEyes.eyes && sameRows(magicRows, itemEyes.eyes.rows);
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
            onGive={(stack, button) => openGive(stack, button)}
            onSendAll={givable.length > 0 ? () => void send(null, givable.map((stack) => ({ stack, qty: stack.left }))) : null}
            onSend={(s) => setOpen({ piece, send: s.eventId })}
            onEdit={() => {
              if (onEdit(piece)) setOpen(null);
            }}
            onClose={close}
          />
        )}
        {item && (
          <TreasureItemSheet
            db={db}
            campaignId={campaign.id}
            words={stackWords(item)}
            left={item.left}
            paragraphs={[...(itemWords ? [itemWords] : []), ...(itemRead?.paragraphs ?? []), ...(printedOf(item) ? [printedOf(item)] : [])]}
            home={itemEntry?.packId ?? null}
            fields={itemRead ?? null}
            worth={stackWorth(item, setting?.coins ?? [])}
            worthOf={(n) => someWorth(item, n, setting?.coins ?? [])}
            magic={magicRows && { name: magicRows.rows[0]!.text, face: magicRows.face, rows: magicRows.rows, eyes: sameItem ? itemEyes.eyes : null, retry: itemEyes.failed || (itemEyes.eyes && !sameItem) ? itemEyes.retry : null }}
            onGive={(button, qty) => openGive(item, button, qty)}
            onDestroy={item.kind === 'thing' ? (qty) => destroy(item, qty) : null}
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
            startAt={open.qty}
            remember={giving.kind === 'coin' ? 'coin' : 'treasure'}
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

  /** The hoard of this name, as the piece that hands it out has it (07 §2; #1671); null where no piece does. */
  const hoardPiece = (name: string): { piece: Piece; rows: HoardRow[] } | null => {
    for (const piece of row?.pieces ?? []) {
      const hoard = hoardOf(piece);
      if (hoard?.name === name) return { piece, rows: hoard.rows };
    }
    return null;
  };

  return {
    /** What a box's `hoard` tap opens (07 §2; #1671): Treasure here, by the hoard's name; null where no piece has it. */
    hoardNamed: (name: string): (() => void) | null => {
      const found = hoardPiece(name);
      return found && (() => setOpen({ piece: found.piece }));
    },
    /** What an item's box opens when it is treasure still here (#1674): its own sheet; null when it isn't. */
    itemNamed: (itemId: string): (() => void) | null => {
      const rows = thingsNamed(itemId);
      const stack = stacks.find((s) => s.kind === 'thing' && rows.includes(s.row));
      return stack ? () => setOpen({ piece: null, item: stack.id, at: placeId }) : null;
    },
    /** What a tap on this hoard can give (#2383): its own rows, not the other treasure its sheet lists; null where it opens none. */
    hoardGiving: (name: string): Giving | null => {
      if (!setting || !log || !placeId) return namesTreasure(place, 'hoard', name) ? 'unread' : null;
      const found = hoardPiece(name);
      return found && givingOf(found.rows, stacks, went);
    },
    /** What a tap on this item can give of the place's treasure; null where none of it is that item. */
    itemGiving: (itemId: string): Giving | null => {
      if (!setting || !log || !placeId) return namesTreasure(place, 'item', itemId) ? 'unread' : null;
      const rows = thingsNamed(itemId);
      return rows.length > 0 ? givingOf(rows, stacks, went) : null;
    },
    /** What went from every place, once read: what a person here still holds is told by it too. */
    log,
    /** Reads again what went, after a give that is not this sheet's (#2385). */
    reread: () => setTick((t) => t + 1),
    /** Whether Treasure here or a sheet from it is open, its own button the accent (Move on plain behind it; page 44, TR1). */
    isOpen: sheets !== null,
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
