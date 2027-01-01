// Inventory (M4, docs/04-data-model.md "Inventory and encumbrance"; docs/05-features.md). Each line is on one
// carrier: a character, or the campaign's Party stash. A line keeps its own copy of the item: its name, category,
// weight, slots and stack, and its details (everything a player may see of the entry: slot, hands, armour type,
// weapon tags, container, notes, properties, source…), so updating or deleting setting rules never takes items
// off a sheet. For an item from the setting rules the database fills the copy in itself, never from the device,
// and never the hidden fields. `libraryEntryId` and the source pack and entry id only point back to where it
// came from (no link the database would cascade), for looking details up or refreshing them later.
// Who may change what (docs/03-roles-permissions.md): the GM anything; a player their own characters' lines;
// any member the Party stash's; and anyone who may take an item off a carrier may hand it to another carrier
// in the same campaign.
// Shared live (M5 step 4): each line has a version. A change made from the person's copy names the version it saw,
// and the database refuses it if the line has changed since (a "stale" result: show the latest). A command tried
// again with the same request id changes nothing twice (supabase/migrations/…_m5_intents.sql).
import {
  defineCommand,
  failed,
  fromError,
  fromWrite,
  isGm,
  isMember,
  notAllowed,
  ok,
  requestIdOf,
  stale,
  type ChangeTarget,
  type CommandResult,
  type CurrentUser,
  type RunMeta,
} from '../../core/commands.ts';
import { encumbranceModeOf, rechargeDefaultOf, type EncumbranceMode } from '../../core/campaignSettings.ts';
import type { Json } from '../../core/database.types.ts';
import { addItemSentence, approveSentence, atHandSentence, declineSentence, editLookSentence, emptySentence, equipAnywaySentence, equipSentence, giveAwaySentence, moveItemSentence, pinSentence, removeItemSentence, revealSentence, ruleSkippedSentence, setBaseArmourSentence, setModeSentence, setQtySentence, tellSentence, useItemSentence } from './itemLog.ts';
import type { Db } from '../../core/supabase.ts';
import { possessive, shownPlaceName, withThe } from '../../core/nameWords.ts';
import type { LogSentence } from '../../core/events.ts';
import type { FactId } from './hiddenFacts.ts';
import { arrivingMarks, readThingMarks, type ThingMark } from './thingConditions.ts';
import { equipPlan, HANDS_FULL } from './wieldHands.ts';

/** Where items are carried: a character, or the Party stash (a location). */
export interface CarrierRef {
  campaignId: string;
  actorId: string | null;
  locationId: string | null;
  /** The character's player; null for the stash or a character a player doesn't own. */
  ownerUserId: string | null;
  /** A character removed from play: only the GM changes what it carries. */
  archived: boolean;
}

/** A line on its carrier, as the permission rules see it. */
export interface LineRef {
  id: string;
  carrier: CarrierRef;
  /**
   * The version of the line the person's copy shows: a change made from that copy is refused if the line has
   * changed since. Left out for a change that doesn't depend on the copy (an Undo toast's quick reversal).
   */
  version?: number;
}

export type HowGot = 'bought' | 'found' | 'given';

/** What an item is, copied onto the line when it's added. */
export interface ItemCopy {
  libraryEntryId: string | null;
  name: string;
  category: string;
  weightCoin: number | null;
  slots: number | null;
  stack: number;
  /** The item's other details (a one-off's notes, say); from the setting rules, the database fills these in. */
  details?: Record<string, unknown>;
}

export interface InventoryLine extends ItemCopy {
  id: string;
  details: Record<string, unknown>;
  /** Where it came from: the pack and the entry's id in it (null for a one-off). */
  sourcePackId: string | null;
  sourceEntryId: string | null;
  /** Visible charges left (null: none, not set yet, or hidden). */
  chargesLeft: number | null;
  /** Hidden charges: the total is the GM's; the line counts the uses. */
  chargesHidden: boolean;
  chargesUsed: number;
  /** The GM has told the holder a hidden-charge item is spent. */
  spentShown: boolean;
  /** Pinned to At hand on the character's Player screen. */
  pinned: boolean;
  /** Hidden from At hand by its player, though it would show there by itself. */
  atHandHidden: boolean;
  /** A player's one-off waits for the GM ("pending") and counts for nothing until approved. */
  approval: 'approved' | 'pending';
  /** How many units the weight is for (a bundle's: "Torches (6)" weighs its weight per 6). */
  perUnits: number;
  /** Raised by the database on every change; sent back with a change so a save from an old copy is refused. */
  version: number;
  /**
   * Magic armour whose base is picked when it's found (07, `armour.baseArmour: { choose }`; ruled 2026-10-29): the
   * chosen base armour's item id, or null until it's chosen.
   */
  baseArmourId: string | null;
  /**
   * The hands this character needs for it (07 `handsAllowed`, #2651), put there by the screen that shows the line and never
   * stored; absent when the thing's own `hands` holds.
   */
  handsFor?: number;
  /** A holder (a lantern) that burnt out and needs fuel before it's lit again (M5 step 7 fix); false for most. */
  needsFuel?: boolean;
  /** A holder's fuel left in it (seconds) while it isn't the light burning; null when full (or not a holder). */
  fuelLeftSeconds?: number | null;
  /**
   * A weapon's chosen mode (ah-3; Design on #569, 2026-11-09: a shared game fact, logged): one of its `weapon.modes`
   * ids, or null for a fresh weapon (its default: the first mode it can use; round 3). A spent mode stays stored.
   */
  modeId?: string | null;
  /**
   * K22a: false while the item is unidentified (its true name not told): the database stores it as its face, its name
   * what it appears as and its details without any fact not told. True (or left out) for anything else.
   */
  identified?: boolean;
  /** What players see it as (empty: its category's singular name) and "What you notice" (empty: no line); the GM's to edit. */
  appearsAs?: string;
  noticed?: string;
  /** The facts told on this line ("magic", "name", "bonus", "cursed", "charges", "power:<n>", "fields.<label>"; K22b). */
  revealedFields?: string[];
  /** The conditions on it, in the order they were put on (KM1, #1869). Left out: none. */
  conditions?: readonly ThingMark[];
  /**
   * Laid over the line, never stored: something of this magic item is shown, and the properties that are (none: its name
   * alone; #1674; `asShown`, magicItemRows.ts).
   */
  magicShown?: readonly { lead: string; text: string }[];
  /** Beside it: the name it is stored under, which its players read until its name is shown. */
  plainName?: string;
  campaignId: string;
  actorId: string | null;
  locationId: string | null;
  qty: number;
  containerLineId: string | null;
  equipped: boolean;
  howGot: HowGot;
  cost: string;
  notes: string;
}

const COLUMNS =
  'id, campaign_id, actor_id, location_id, library_entry_id, name, category, weight_coin, slots, stack, qty, container_line_id, equipped, how_got, cost, notes, item_data, source_pack_id, source_entry_id, charges_left, charges_hidden, charges_used, spent_shown, pinned, at_hand_hidden, approval, per_units, version, base_armour_id, needs_fuel, fuel_left_seconds, mode_id, identified, appears_as, noticed, revealed_fields, conditions';

type LineRow = {
  id: string;
  campaign_id: string;
  actor_id: string | null;
  location_id: string | null;
  library_entry_id: string | null;
  name: string;
  category: string;
  weight_coin: number | null;
  slots: number | null;
  stack: number;
  qty: number;
  container_line_id: string | null;
  equipped: boolean;
  how_got: string;
  cost: string;
  notes: string;
  item_data: unknown;
  source_pack_id: string | null;
  source_entry_id: string | null;
  charges_left: number | null;
  charges_hidden: boolean;
  charges_used: number;
  spent_shown: boolean;
  pinned: boolean;
  at_hand_hidden: boolean;
  approval: string;
  per_units: number;
  version: number;
  base_armour_id?: string | null;
  needs_fuel?: boolean;
  fuel_left_seconds?: number | null;
  mode_id?: string | null;
  identified?: boolean;
  appears_as?: string;
  noticed?: string;
  revealed_fields?: string[] | null;
  conditions?: unknown;
};

function toLine(row: LineRow): InventoryLine {
  return {
    id: row.id,
    campaignId: row.campaign_id,
    actorId: row.actor_id,
    locationId: row.location_id,
    libraryEntryId: row.library_entry_id,
    name: row.name,
    category: row.category,
    weightCoin: row.weight_coin,
    slots: row.slots,
    stack: row.stack,
    qty: row.qty,
    containerLineId: row.container_line_id,
    equipped: row.equipped,
    howGot: row.how_got as HowGot,
    cost: row.cost,
    notes: row.notes,
    details: row.item_data && typeof row.item_data === 'object' && !Array.isArray(row.item_data) ? (row.item_data as Record<string, unknown>) : {},
    sourcePackId: row.source_pack_id,
    sourceEntryId: row.source_entry_id,
    chargesLeft: row.charges_left,
    chargesHidden: row.charges_hidden,
    chargesUsed: row.charges_used,
    spentShown: row.spent_shown,
    pinned: row.pinned,
    atHandHidden: row.at_hand_hidden,
    approval: row.approval === 'pending' ? 'pending' : 'approved',
    perUnits: row.per_units,
    version: row.version,
    baseArmourId: row.base_armour_id ?? null,
    needsFuel: row.needs_fuel === true,
    fuelLeftSeconds: typeof row.fuel_left_seconds === 'number' ? row.fuel_left_seconds : null,
    modeId: typeof row.mode_id === 'string' ? row.mode_id : null,
    identified: row.identified !== false,
    appearsAs: row.appears_as ?? '',
    noticed: row.noticed ?? '',
    revealedFields: Array.isArray(row.revealed_fields) ? row.revealed_fields : [],
    conditions: readThingMarks(row.conditions),
  };
}

/** May this person put items on, or take items off, this carrier? */
export function mayChangeCarrier(user: CurrentUser, carrier: CarrierRef): boolean {
  if (isGm(user, carrier.campaignId)) return true;
  if (!isMember(user, carrier.campaignId)) return false;
  if (carrier.locationId !== null) return true;
  return carrier.ownerUserId === user.id && !carrier.archived;
}

/** May this person hand an item to this carrier? Any carrier in their campaign (a gift needs no yes). */
function mayReceive(user: CurrentUser, from: CarrierRef, to: CarrierRef): boolean {
  return to.campaignId === from.campaignId && isMember(user, to.campaignId) && (isGm(user, to.campaignId) || !to.archived);
}

const carrierColumns = (carrier: CarrierRef) => ({ actor_id: carrier.actorId, location_id: carrier.locationId });
const isWholeCount = (n: number) => Number.isInteger(n) && n > 0;

/** The line a change is on, for its Undo (FX3-15, #866): its event is on that `inventory_lines` row. */
export const onLine = (id: string): ChangeTarget => ({ table: 'inventory_lines', id });

/** The version the person's copy showed, sent with a change (nothing when the change doesn't depend on the copy). */
const seen = (line: { version?: number }) => (line.version !== undefined ? { version: line.version } : {});

/**
 * Why a change or removal touched no line: this same request removed it already (a retry after a lost answer:
 * fine), the line changed or went since (stale), or the access rules refused it.
 */
async function noLineWhy(db: Db, lineId: string, requestId: string, version?: number): Promise<CommandResult<null>> {
  const done = await db.from('events').select('id').eq('request_id', requestId).eq('target_id', lineId).is('after', null).limit(1);
  if (!done.error && done.data.length > 0) return ok(null);
  const now = await db.from('inventory_lines').select('version').eq('id', lineId).maybeSingle();
  if (now.error) return fromError(now.error);
  if (now.data !== null) return version !== undefined && now.data.version !== version ? stale() : notAllowed();
  // Gone: removed since (a removal this person can see in the log), or never theirs to see.
  const removed = await db.from('events').select('id').eq('target_id', lineId).is('after', null).limit(1);
  return !removed.error && removed.data.length > 0 ? stale() : notAllowed();
}

/** A change to one line, made from the person's copy (its version); a line that went since is stale. */
export async function changeLine<T>(
  db: Db,
  line: { id: string; version?: number },
  patch: Record<string, unknown>,
  columns: string,
  requestId: string,
): Promise<CommandResult<T>> {
  const saved = fromWrite(await db.from('inventory_lines').update({ ...patch, ...seen(line) }).eq('id', line.id).select(columns));
  if (saved.ok || saved.reason !== 'not-allowed') return saved as CommandResult<T>;
  const why = await noLineWhy(db, line.id, requestId);
  return why.ok ? notAllowed() : why;
}

/** Removes a line, but only as the person's copy had it; the same request removing it already is fine. */
async function removeLine(db: Db, line: { id: string; version?: number }, requestId: string): Promise<CommandResult<null>> {
  let query = db.from('inventory_lines').delete().eq('id', line.id);
  if (line.version !== undefined) query = query.eq('version', line.version);
  const gone = await query.select('id');
  if (gone.error) return fromError(gone.error);
  return gone.data.length > 0 ? ok(null) : noLineWhy(db, line.id, requestId, line.version);
}

/**
 * A join's answer (Q2): the stack it joined, read back as the person sees it; null when nothing joined (the command
 * then goes on as before).
 */
async function joinedLine(call: PromiseLike<{ data: unknown; error: { code?: string; message: string } | null }>, db: Db): Promise<CommandResult<InventoryLine> | null> {
  const { data, error } = await call;
  if (error) return fromError(error);
  if (typeof data !== 'string') return null;
  const stack = fromWrite(await db.from('inventory_lines').select(COLUMNS).eq('id', data));
  return stack.ok ? ok(toLine(stack.value as unknown as LineRow)) : stack;
}

/**
 * Add an item to a carrier: from the setting rules (a copy of it) or a one-off. How it was got is kept. A stackable
 * thing from the setting rules joins a same-name stack in the same place instead (Q2): the stack keeps its own figures
 * (sw-3, sw-7), and the add is one log line whose Undo takes the added count back off (sw-4).
 */
export const addItem = defineCommand({
  name: 'inventory.add',
  describe: addItemSentence,
  target: (input: {
    carrier: CarrierRef;
    item: ItemCopy;
    qty: number;
    howGot: HowGot;
    cost?: string;
    containerLineId?: string | null;
    equipped?: boolean;
    /** The setting rules hide this item's charges (its total will be the GM's). */
    chargesHidden?: boolean;
    /** The GM's note on something given ("From the drowned shrine"). */
    note?: string;
    /** Magic armour's base, picked as it's added (one of its armour.baseArmour.choose); left out to choose later. */
    baseArmourId?: string | null;
    /**
     * False keeps it a line of its own even where a same-name stack is: a town purchase, whose buyer's Undo (bu-1)
     * removes the line the purchase made.
     */
    join?: boolean;
    /**
     * Pinned to At hand as it's added (pt-21; review finding 2 of PR 1053): the pin is part of the add, one write and
     * one log line, and the thing gets a line of its own (it never joins, and so never pins a stack it joined).
     */
    pinned?: boolean;
  }) =>
    input.carrier,
  allowed: mayChangeCarrier,
  // A thing that joined a same-name stack is logged on the stack: the answer is that line either way.
  wrote: (_input, line: InventoryLine) => onLine(line.id),
  run: async (db, _user, input, meta): Promise<CommandResult<InventoryLine>> => {
    if (!isWholeCount(input.qty)) return failed('How many must be a whole number, 1 or more.');
    const name = input.item.name.trim();
    if (!name) return failed('The item needs a name.');
    // The new line's id is the request's, so a retry of the same add finds the line it made instead of a second one.
    const lineId = requestIdOf(meta);
    // A stackable thing from the setting rules joins a same-name stack in the same place (Q2, sw-1 to sw-7): the
    // database finds it and raises its count in one step, or changes nothing (public.join_added_line). One that comes
    // with modifiers stands by itself (#2229), as a thing with a condition does.
    const plain = arrivingMarks(input.item.details ?? {}).length === 0;
    if (input.join !== false && plain && !input.pinned && input.item.libraryEntryId && !input.equipped && !input.chargesHidden && !input.baseArmourId) {
      const joined = await joinedLine(
        // A null goes through as SQL null (the stash has no character, a loose thing no container).
        db.rpc('join_added_line', {
          campaign: input.carrier.campaignId,
          actor: input.carrier.actorId as string,
          location: input.carrier.locationId as string,
          container: (input.containerLineId ?? null) as string,
          entry: input.item.libraryEntryId,
          how_many: input.qty,
          made_id: lineId,
          // Kept on the add's own log line, never on the stack (the log says what was paid, and the GM's note).
          how_got: input.howGot,
          cost: input.howGot === 'bought' ? (input.cost ?? '').trim() : '',
          note: (input.note ?? '').trim(),
        }),
        db,
      );
      if (joined !== null) return joined;
    }
    const inserted = await db
        .from('inventory_lines')
        .insert({
          id: lineId,
          campaign_id: input.carrier.campaignId,
          ...carrierColumns(input.carrier),
          library_entry_id: input.item.libraryEntryId,
          name,
          category: input.item.category,
          weight_coin: input.item.weightCoin,
          slots: input.item.slots,
          stack: input.item.stack,
          item_data: (input.item.details ?? {}) as Json,
          qty: input.qty,
          container_line_id: input.containerLineId ?? null,
          equipped: input.equipped ?? false,
          pinned: input.pinned ?? false,
          charges_hidden: input.chargesHidden ?? false,
          how_got: input.howGot,
          cost: input.howGot === 'bought' ? (input.cost ?? '').trim() : '',
          notes: (input.note ?? '').trim(),
          ...(input.baseArmourId ? { base_armour_id: input.baseArmourId } : {}),
        })
        .select(COLUMNS);
    if (inserted.error?.code === '23505') {
      const made = fromWrite(await db.from('inventory_lines').select(COLUMNS).eq('id', lineId));
      return made.ok ? ok(toLine(made.value as unknown as LineRow)) : made;
    }
    const saved = fromWrite(inserted);
    return saved.ok ? ok(toLine(saved.value as LineRow)) : saved;
  },
});

/** Take some or all of a line away (used up, lost, sold). Taking all of it removes the line. */
export const removeItem = defineCommand({
  name: 'inventory.remove',
  describe: removeItemSentence,
  // Undo puts back a drop (ruled 2026-10-25): the log keeps a copy. The database lists it in public.undoable_deletions.
  undo: ['deletion'],
  target: (input: { line: LineRef; qty: number; of: number }) => input.line.carrier,
  allowed: mayChangeCarrier,
  wrote: (input) => onLine(input.line.id),
  run: async (db, _user, input, meta): Promise<CommandResult<number>> => {
    if (!isWholeCount(input.qty)) return failed('How many must be a whole number, 1 or more.');
    if (input.qty < input.of) {
      const left = await changeLine<{ qty: number }>(db, input.line, { qty: input.of - input.qty }, 'qty', requestIdOf(meta));
      return left.ok ? ok(left.value.qty) : left;
    }
    const gone = await removeLine(db, input.line, requestIdOf(meta));
    return gone.ok ? ok(0) : gone;
  },
});

/**
 * Take back what the same person just added: the minus of Add item, and the toast's Undo of a new thing (#2690). It does
 * what removeItem does and reads the same in the log. Its own name lets the GM's note on added things
 * (private.player_adds) count it, where a drop leaves the note as it is.
 */
export const takeBackItem = defineCommand({ ...removeItem, name: 'inventory.takeBack' });

/**
 * The items' taps shown at once (DC6, #891; docs/specs/device-copy.md, The taps, group "Items"): what each tap sets on
 * its line, as src/app/predictions/items.ts shows it on the store. Only what the tap itself writes; nothing the database
 * works out.
 */
export interface EquipChange {
  lineId: string;
  equipped: boolean;
  /** The lines a Wield puts away in the same request (fx3-11): shown out of hand with it, and undone with it (#1064). */
  putAway?: string[];
}
export interface AtHandChange {
  lineId: string;
  hidden: boolean;
}
export interface QtyChange {
  lineId: string;
  qty: number;
}
/** Give away or use: `qty` of the line's `of` leave play (all of them: the line goes). */
export interface LeaveChange {
  lineId: string;
  qty: number;
  of: number;
}
/** A use (item.use): one leaves play; a weapon's fresh default mode kept on it (`keepModeOf`, ah-3), or null. */
export interface UseChange extends LeaveChange {
  keepModeOf: { id: string; modeId: string } | null;
}

/**
 * A tap on one line shown at once: its campaign, the line's key (and any other value it changes), and the line's
 * version sent at send time when the screen's copy named one (a tap queued behind another on the same line).
 */
function lineTap<P>(line: LineRef, kind: string, payload: P, also: string[] = []) {
  return { campaignId: line.carrier.campaignId, kind, values: [lineKey(line.id), ...also], ...(line.version !== undefined ? { versioned: line.id } : {}), payload };
}

/**
 * The input with the line's version taken at send time (`meta.seenVersion`), when that is newer than its copy's: a tap
 * queued behind another on the same line. A change that names no version (an Undo toast's quick reversal) keeps none.
 */
function atSend<I extends { line: LineRef }>(given: I, meta?: RunMeta): I {
  const seenVersion = meta?.seenVersion;
  if (seenVersion === undefined || given.line.version === undefined || seenVersion <= given.line.version) return given;
  return { ...given, line: { ...given.line, version: seenVersion } };
}

/**
 * Use one up (Design on #552, 2026-11-07): Fire, Drink, Eat or Use from At hand counts the item down by one, logged as
 * what happened ("Wren drank a Moss draught, 1 left"), with Undo. The last one leaves play and the log keeps a copy
 * (hard rule 4, "used up"); Undo puts it back (public.undoable_deletions lists item.use). `verb` is the row's word,
 * kept on the request for the log's words; the database only counts down or deletes, as Drop does.
 * `keepModeOf` (ah-3; Design on #569, round 3): a weapon whose fresh default mode this use spent the last of; that mode
 * is stored on the weapon in the same request, after the use, so it stays disengaged ("nothing chosen") instead of
 * sliding on to the next kind; one log line, and one Undo brings back both the stack and the fresh weapon.
 */
export const useItem = defineCommand({
  name: 'item.use',
  describe: useItemSentence,
  // Use one up from At hand (Design on #552): the last one leaves play; Undo puts it back. The database lists it in
  // public.undoable_deletions.
  undo: ['deletion'],
  log: 'simple',
  target: (input: { line: LineRef; of: number; verb: 'Fire' | 'Drink' | 'Eat' | 'Use'; keepModeOf?: { id: string; modeId: string } }) => input.line.carrier,
  allowed: mayChangeCarrier,
  change: (input) => {
    if (!isWholeCount(input.of)) return null;
    const payload: UseChange = { lineId: input.line.id, qty: 1, of: input.of, keepModeOf: input.keepModeOf ?? null };
    return lineTap(input.line, 'item.use', payload, [...(input.keepModeOf ? [lineKey(input.keepModeOf.id)] : []), ...carrierKeys(input.line.carrier)]);
  },
  // The line used from (a mode's stack); a weapon whose mode it keeps is changed in the same request.
  wrote: (input) => onLine(input.line.id),
  run: async (db, _user, given, meta): Promise<CommandResult<number>> => {
    const input = atSend(given, meta);
    if (!isWholeCount(input.of)) return failed('How many must be a whole number, 1 or more.');
    let left: number;
    if (input.of > 1) {
      const counted = await changeLine<{ qty: number }>(db, input.line, { qty: input.of - 1 }, 'qty', requestIdOf(meta));
      if (!counted.ok) return counted;
      left = counted.value.qty;
    } else {
      const gone = await removeLine(db, input.line, requestIdOf(meta));
      if (!gone.ok) return gone;
      left = 0;
    }
    if (input.keepModeOf) {
      const kept = await changeLine<{ mode_id: string | null }>(db, { id: input.keepModeOf.id }, { mode_id: input.keepModeOf.modeId }, 'mode_id', requestIdOf(meta));
      if (!kept.ok) return kept;
    }
    return ok(left);
  },
});

/**
 * Choose a weapon's mode (ah-3; Design on #569, 2026-11-09: a shared game fact, logged, Undo): one of its
 * `weapon.modes` ids, or null for none. Whoever may use or equip the item may set it (the line's own access rules).
 * The log reads "Sam chose Short bow: silver arrows".
 */
export const setWeaponMode = defineCommand({
  name: 'item.setMode',
  describe: setModeSentence,
  log: 'simple',
  target: (input: { line: LineRef; modeId: string | null }) => input.line.carrier,
  allowed: (user, carrier) => carrier.actorId !== null && mayChangeCarrier(user, carrier),
  wrote: (input) => onLine(input.line.id),
  run: async (db, _user, input, meta): Promise<CommandResult<string | null>> => {
    const modeId = input.modeId === null ? null : input.modeId.trim().slice(0, 100) || null;
    const saved = await changeLine<{ mode_id: string | null }>(db, input.line, { mode_id: modeId }, 'mode_id', requestIdOf(meta));
    return saved.ok ? ok(saved.value.mode_id) : saved;
  },
});

/** A stack's count, typed or with − and + (arrows, rations). */
export const setItemQty = defineCommand({
  name: 'inventory.setQty',
  describe: setQtySentence,
  log: 'verbose',
  target: (input: { line: LineRef; qty: number }) => input.line.carrier,
  allowed: mayChangeCarrier,
  change: (input) => (isWholeCount(input.qty) ? lineTap<QtyChange>(input.line, 'inventory.setQty', { lineId: input.line.id, qty: input.qty }, carrierKeys(input.line.carrier)) : null),
  run: async (db, _user, given, meta): Promise<CommandResult<number>> => {
    const input = atSend(given, meta);
    if (!isWholeCount(input.qty)) return failed('How many must be a whole number, 1 or more.');
    const saved = await changeLine<{ qty: number }>(db, input.line, { qty: input.qty }, 'qty', requestIdOf(meta));
    return saved.ok ? ok(saved.value.qty) : saved;
  },
});

/**
 * What a put-on is given beside its line (LR-12, #1083): the carrier's `lines` as the screen shows them, and `first`, the
 * ids the equip warning's offer took off before it. The command works out from them what goes out of hand. `replace`: the
 * id the player picked where both hands are full (#1876); without it such a put-on is refused.
 */
interface EquipBeside {
  lines?: readonly InventoryLine[];
  first?: readonly string[];
  replace?: string | null;
}

/**
 * The lines a put-on takes out of hand (the equip plan, `equipPlan`; fx3-11, sc-3), each with the version the screen's
 * copy shows: none for a take-off, or when the screen gave no lines or its lines miss the line itself.
 */
function putAwayOf(input: { line: LineRef; equipped?: boolean } & EquipBeside): { id: string; version: number }[] {
  return planOf(input)?.putAway.map((l) => ({ id: l.id, version: l.version })) ?? [];
}

function planOf(input: { line: LineRef; equipped?: boolean } & EquipBeside) {
  const own = input.equipped === false ? undefined : input.lines?.find((l) => l.id === input.line.id);
  return own && input.lines ? equipPlan(own, input.lines, input.first, input.replace) : null;
}

/** Whether a put-on still waits for the player to say what it replaces (#1876): it changes nothing. */
const unanswered = (input: Parameters<typeof planOf>[0]) => (planOf(input)?.ask.length ?? 0) > 0;

/**
 * Worn or in hand, or not. Put on with the carrier's `lines`, it works out its own plan (LR-12, `equipPlan`): the lines
 * taken out of hand in the same request (Wield's, fx3-11), after the line itself, so the log's line names the Wield and
 * one Undo brings back what was in hand (the database's Undo reverses every line of one request by one person). The
 * same plan names them in the change, so the prediction shows them out of hand at once and its Undo brings them back
 * (#1064).
 */
export const equipItem = defineCommand({
  name: 'inventory.equip',
  describe: equipSentence,
  target: (input: { line: LineRef; equipped: boolean } & EquipBeside) => input.line.carrier,
  allowed: mayChangeCarrier,
  change: (input) => equipTap('inventory.equip', input),
  wrote: (input) => onLine(input.line.id),
  run: (db, _user, input, meta) => writeEquip(db, input, meta),
});

/** A put-on or take-off shown at once, its put-aways with it (#1064, #1078). */
function equipTap(kind: string, input: { line: LineRef; equipped: boolean } & EquipBeside) {
  if (unanswered(input)) return null;
  const putAway = putAwayOf(input).map((other) => other.id);
  return lineTap<EquipChange>(input.line, kind, { lineId: input.line.id, equipped: input.equipped, ...(putAway.length > 0 ? { putAway } : {}) }, putAway.map(lineKey));
}

/** The write of `inventory.equip` and `inventory.equipAnyway`: the line, then what it puts away, in one request. */
async function writeEquip(db: Db, given: { line: LineRef; equipped: boolean } & EquipBeside, meta?: RunMeta): Promise<CommandResult<boolean>> {
  if (unanswered(given)) return failed(`${HANDS_FULL.title} ${HANDS_FULL.question}`);
  const input = atSend(given, meta);
  const requestId = requestIdOf(meta);
  const saved = await changeLine<{ equipped: boolean }>(db, input.line, { equipped: input.equipped, container_line_id: null }, 'equipped', requestId);
  if (!saved.ok) return saved;
  // The put-away's versions taken at send time too, where newer than its copy's (#1064; `meta.seenVersions`). One with
  // none taken at send time (a line the slice does not hold) keeps its copy's, as before.
  const seen = meta?.seenVersions;
  const putAway = putAwayOf(input).map((other) => (seen && (seen[other.id] ?? 0) > other.version ? { ...other, version: seen[other.id]! } : other));
  const away = await putAwayAll(db, input.line, putAway, requestId);
  return away.ok ? ok(saved.value.equipped) : away;
}

/** Takes `putAway` out of hand under the put-on's request, after it (fx3-11, sc-3): one Undo brings them back. */
async function putAwayAll(db: Db, line: LineRef, putAway: readonly { id: string; version?: number }[], requestId: string): Promise<CommandResult<null>> {
  for (const other of putAway) {
    if (other.id === line.id) continue;
    const off = await changeLine<{ equipped: boolean }>(db, other, { equipped: false }, 'equipped', requestId);
    if (!off.ok) return off;
  }
  return ok(null);
}

/**
 * Put an item on despite a setting's warning (ruled 2026-10-21): the same change, logged as an override. Its plan as
 * `inventory.equip`'s, from the same `lines`: the hands rule holds here too (sc-3), shown at once and sent with the
 * put-aways' fresh versions as there (#1078).
 */
export const equipAnyway = defineCommand({
  name: 'inventory.equipAnyway',
  describe: equipAnywaySentence,
  target: (input: { line: LineRef } & EquipBeside) => input.line.carrier,
  allowed: mayChangeCarrier,
  change: (input) => equipTap('inventory.equipAnyway', { ...input, equipped: true }),
  wrote: (input) => onLine(input.line.id),
  run: (db, _user, input, meta) => writeEquip(db, { ...input, equipped: true }, meta),
});

/** Tells the GM a setting's rule couldn't be checked (docs/07: skipped, never guessed); the database writes the line. */
export const noteRuleSkipped = defineCommand({
  name: 'rule.skipped',
  describe: ruleSkippedSentence,
  log: 'none',
  target: (input: { campaignId: string; hookId: string }) => ({ campaignId: input.campaignId }),
  allowed: (user, target) => isMember(user, target.campaignId),
  run: async (db, _user, input): Promise<CommandResult<null>> => {
    const { error } = await db.rpc('note_rule_skipped', { campaign: input.campaignId, hook: input.hookId });
    return error ? (error.code === '42501' ? notAllowed() : failed(error.message)) : ok(null);
  },
});

/**
 * Part of a stack as its own line, in one database step (split_inventory_line): the rest stays, and the copy keeps
 * everything the line says (bundle share, hidden charges, revealed fields). Returns the copy's id.
 */
async function splitLine(db: Db, line: { id: string; version?: number }, qty: number): Promise<CommandResult<string>> {
  const { data, error } = await db.rpc('split_inventory_line', {
    line: line.id,
    how_many: qty,
    ...(line.version !== undefined ? { seen_version: line.version } : {}),
  });
  if (error) return fromError(error);
  if (typeof data !== 'string') return failed("Couldn't split the stack. Try again.");
  return ok(data);
}

/** A move shown at once (perf P7a): the line, how many of how many, and where they go. */
export interface MoveChange {
  lineId: string;
  qty: number;
  of: number;
  to: { actorId: string | null; locationId: string | null };
  containerLineId: string | null;
}

/** The key a line (its count, its place) is known by while a tap on it waits or goes back (perf P7a). */
export const lineKey = (lineId: string): string => `line:${lineId}`;

/** The key a carrier's things (the Party stash's count) are known by while a move in or out of it waits (perf P7b). */
export const carrierKey = (carrierId: string): string => `carrier:${carrierId}`;

/** The key of the Party stash a line is in, when it is (its count's waiting tag, perf P7b); none for a character's. */
const carrierKeys = (carrier: CarrierRef): string[] => (carrier.actorId === null && carrier.locationId !== null ? [carrierKey(carrier.locationId)] : []);

/**
 * Move some or all of a line: into a container, onto another of your carriers, into the Party stash, or to
 * another character (giving). Moving part of a stack splits it: the moved part becomes a new line. Shown at once
 * (perf P7a): queued behind another tap, it sends the line's version taken at send time (`meta.seenVersion`), or its
 * copy's when that is newer.
 */
export const moveItem = defineCommand({
  name: 'inventory.move',
  describe: moveItemSentence,
  // Moving part of a stack (ruled 2026-10-26, a named exception to hard rule 4): Undo merges the split-off part back,
  // and makes again a whole line the move merged into a same-name stack (Q2, sw-9). The database names the same
  // command in private.undo_body.
  undo: ['split'],
  target: (input: { line: LineRef; to: CarrierRef; containerLineId?: string | null; qty: number; of: number }) => ({
    from: input.line.carrier,
    to: input.to,
  }),
  allowed: (user, target: { from: CarrierRef; to: CarrierRef }) => mayChangeCarrier(user, target.from) && mayReceive(user, target.from, target.to),
  // The target has no campaign at its top: the change names the line's.
  change: (input) => {
    if (!isWholeCount(input.qty) || input.qty > input.of) return null;
    const payload: MoveChange = {
      lineId: input.line.id,
      qty: input.qty,
      of: input.of,
      to: { actorId: input.to.actorId, locationId: input.to.locationId },
      containerLineId: input.containerLineId ?? null,
    };
    const carriers = [input.line.carrier, input.to].map((c) => c.actorId ?? c.locationId).filter((id): id is string => id !== null);
    return { campaignId: input.line.carrier.campaignId, kind: 'inventory.move', values: [lineKey(input.line.id), ...carriers.map(carrierKey)], versioned: input.line.id, payload };
  },
  answered: (line: InventoryLine) => ({ key: line.id, version: line.version }),
  // The line moved from: it changes (or goes) whether the move splits it, joins a stack or takes it whole.
  wrote: (input) => onLine(input.line.id),
  run: async (db, _user, given, meta): Promise<CommandResult<InventoryLine>> => {
    // A line's version only grows (one per change), so the newer of the two is sent: the one taken at send time, or the
    // screen's copy when it was read after that (a device with no Scene slice keeps the last answer's; review of #736).
    const version = meta?.seenVersion === undefined ? given.line.version : Math.max(meta.seenVersion, given.line.version ?? meta.seenVersion);
    const input = version === given.line.version ? given : { ...given, line: { ...given.line, version } };
    if (!isWholeCount(input.qty) || input.qty > input.of) return failed(`How many must be a whole number from 1 to ${input.of}.`);
    // One request (SB-6b, public.move_line): a same-name stack where it lands takes it (Q2, sw-6: part of a stack is
    // counted over, a whole line merged in and removed, the log keeping its copy, sw-9); nothing joined, the whole line
    // is handed over, or part of a stack is split off on this carrier and that copy handed over, so the access rules
    // check the giving like any other move. It answers the line as the person sees it.
    const whole = input.qty === input.of;
    const { data, error } = await db.rpc('move_line', {
      line: input.line.id,
      how_many: input.qty,
      whole,
      to_actor: input.to.actorId as string,
      to_location: input.to.locationId as string,
      to_container: (input.containerLineId ?? null) as string,
      ...(input.line.version !== undefined ? { seen_version: input.line.version } : {}),
    });
    if (error) return fromError(error);
    const row = (Array.isArray(data) ? data[0] : data) as unknown as LineRow | null | undefined;
    if (row) return ok(toLine(row));
    // Nothing matched: why, as a change to the line says it (changeLine).
    const why = await noLineWhy(db, input.line.id, requestIdOf(meta));
    return why.ok ? notAllowed() : why;
  },
});

/**
 * Give some or all of a line to someone or something outside the party ("Other…": an NPC, a shrine, anything),
 * taking it out of the party; the log says who or what it went to (M4 gate run). Part of a stack goes as its own
 * line, made and removed at once, so the rest stays as it was.
 */
export const giveAway = defineCommand({
  name: 'inventory.giveAway',
  describe: giveAwaySentence,
  // Give to → Other… (ruled 2026-10-25): Undo puts the item back. The database lists it in public.undoable_deletions.
  undo: ['deletion'],
  target: (input: { line: LineRef; qty: number; of: number; to: string }) => input.line.carrier,
  allowed: mayChangeCarrier,
  change: (input) => {
    if (!input.to.trim() || !isWholeCount(input.qty) || input.qty > input.of) return null;
    return lineTap<LeaveChange>(input.line, 'inventory.giveAway', { lineId: input.line.id, qty: input.qty, of: input.of }, carrierKeys(input.line.carrier));
  },
  // The line given from: it goes, or its count goes down where part of it goes.
  wrote: (input) => onLine(input.line.id),
  run: async (db, _user, given, meta): Promise<CommandResult<null>> => {
    const input = atSend(given, meta);
    const to = input.to.trim().slice(0, 100);
    if (!to) return failed('Say who or what it goes to.');
    if (!isWholeCount(input.qty) || input.qty > input.of) return failed(`How many must be a whole number from 1 to ${input.of}.`);
    let goes: { id: string; version?: number } = input.line;
    if (input.qty < input.of) {
      const made = await splitLine(db, input.line, input.qty);
      if (!made.ok) return made;
      goes = { id: made.value };
    }
    const named = fromWrite(await db.from('inventory_lines').update({ given_to: to, ...seen(goes) }).eq('id', goes.id).select('id, version'));
    if (!named.ok) {
      if (named.reason !== 'not-allowed') return named;
      // Already given away by this same request (a retry), or gone or changed since.
      const why = await noLineWhy(db, goes.id, requestIdOf(meta));
      return why.ok || why.reason !== 'not-allowed' ? why : named;
    }
    return removeLine(db, { id: goes.id, version: named.value.version }, requestIdOf(meta));
  },
});

/**
 * What the GM may change in a waiting one-off as they approve it (ruled 2026-10-24): its name and weight, and from MG-3
 * (#1033) the make form's other fields: its category, how many and its item data (the type's block, the words, the
 * made value), as `madeEdits` (makeItem.ts) gives them.
 */
export interface ApproveEdits {
  name: string;
  weightCoin: number | null;
  slots: number | null;
  category?: string;
  qty?: number;
  details?: Record<string, unknown>;
}

/** The GM approves a player's one-off: it counts from now on (logged). The GM may edit it first (ruled 2026-10-24). */
export const approveItem = defineCommand({
  name: 'inventory.approve',
  describe: approveSentence,
  target: (input: { line: LineRef; edits?: ApproveEdits }) => input.line.carrier,
  allowed: (user, carrier) => isGm(user, carrier.campaignId),
  // The line approved: its toast's Undo (MG-3).
  wrote: (input) => onLine(input.line.id),
  run: async (db, _user, input, meta): Promise<CommandResult<InventoryLine>> => {
    const patch: { approval: 'approved'; name?: string; weight_coin?: number | null; slots?: number | null; category?: string; qty?: number; item_data?: Json } = { approval: 'approved' };
    if (input.edits) {
      const edits = input.edits;
      const name = edits.name.trim();
      if (!name) return failed('The item needs a name.');
      const whole = (n: number | null) => n === null || (Number.isInteger(n) && n >= 0);
      if (!whole(edits.weightCoin) || !whole(edits.slots)) return failed('Weight and slots must be whole numbers.');
      if (edits.qty !== undefined && !isWholeCount(edits.qty)) return failed('How many must be a whole number, 1 or more.');
      if (edits.details !== undefined && (typeof edits.details !== 'object' || edits.details === null || Array.isArray(edits.details))) return failed('That item can’t be saved.');
      Object.assign(patch, {
        name,
        weight_coin: edits.weightCoin,
        slots: edits.slots,
        ...(edits.category !== undefined ? { category: edits.category } : {}),
        ...(edits.qty !== undefined ? { qty: edits.qty } : {}),
        ...(edits.details !== undefined ? { item_data: edits.details as Json } : {}),
      });
    }
    const saved = await changeLine<LineRow>(db, input.line, patch, COLUMNS, requestIdOf(meta));
    return saved.ok ? ok(toLine(saved.value)) : saved;
  },
});

/** The GM declines a player's one-off (Send back, B1): it goes (logged, with a full copy in the log). */
export const declineItem = defineCommand({
  name: 'inventory.decline',
  describe: declineSentence,
  // The GM declining a one-off (ruled 2026-10-25): Undo puts it back. The database lists it in public.undoable_deletions.
  undo: ['deletion'],
  target: (input: { line: LineRef }) => input.line.carrier,
  allowed: (user, carrier) => isGm(user, carrier.campaignId),
  // The line sent back: its toast's Undo (MG-3).
  wrote: (input) => onLine(input.line.id),
  run: async (db, _user, input, meta): Promise<CommandResult<null>> => removeLine(db, input.line, requestIdOf(meta)),
});

/** What Empty did: how many things moved, and one of them (its row holds the change; null when there were none). */
export interface Emptied {
  count: number;
  row: string | null;
}

/**
 * Empty a container in one step (ruled 2026-10-24): what's directly inside goes to Carried (on the same carrier),
 * to another carrier, or is dropped. One logged change; only the contents move (a bag inside takes its own along).
 */
export const emptyContainer = defineCommand({
  name: 'inventory.empty',
  describe: emptySentence,
  // Empty… → Drop all (ruled 2026-10-25): Undo puts back what was in it. The database lists it in public.undoable_deletions.
  undo: ['deletion'],
  target: (input: { line: LineRef; to: 'carried' | 'drop' | CarrierRef }) => ({ from: input.line.carrier, to: typeof input.to === 'object' ? input.to : input.line.carrier }),
  allowed: (user, target: { from: CarrierRef; to: CarrierRef }) => mayChangeCarrier(user, target.from) && mayReceive(user, target.from, target.to),
  // One of the things that were inside (the container itself does not change); none when it was empty.
  wrote: (_input, emptied: Emptied) => (emptied.row === null ? null : onLine(emptied.row)),
  run: async (db, _user, input): Promise<CommandResult<Emptied>> => {
    // What's inside, as this person sees it; if the access rules move fewer, the change wasn't theirs to make.
    const found = await db.from('inventory_lines').select('id').eq('container_line_id', input.line.id);
    if (found.error) return failed(found.error.message);
    const count = found.data.length;
    if (count === 0) return ok({ count: 0, row: null });
    const inside = db.from('inventory_lines');
    const moved = (result: { data: { id: string }[] | null; error: { code?: string; message: string } | null }): CommandResult<Emptied> =>
      result.error
        ? result.error.code === '42501'
          ? notAllowed()
          : failed(result.error.message)
        : (result.data?.length ?? 0) < count
          ? notAllowed()
          : ok({ count: result.data?.length ?? 0, row: result.data?.[0]?.id ?? null });
    const done =
      input.to === 'drop'
        ? moved(await inside.delete().eq('container_line_id', input.line.id).select('id'))
        : input.to === 'carried'
          ? moved(await inside.update({ container_line_id: null }).eq('container_line_id', input.line.id).select('id'))
          : moved(await inside.update({ ...carrierColumns(input.to), container_line_id: null, equipped: false }).eq('container_line_id', input.line.id).select('id'));
    return done;
  },
});

/**
 * Magic armour's base (07, `armour.baseArmour: { choose }`; ruled 2026-10-29): picked once, by whoever may change the
 * item, when it's found or later from "Choose base armour"; after that only the GM changes it. Logged.
 * `takeOff` (bq3-8, ruled 2026-11-04): worn armour whose picked base the wearer's class can't wear comes off in the
 * same change, carried, so one log line says both and one Undo puts both back. The caller checks the class.
 */
export const setBaseArmour = defineCommand({
  name: 'inventory.setBaseArmour',
  describe: setBaseArmourSentence,
  target: (input: { line: LineRef & { baseArmourId: string | null }; baseArmourId: string; takeOff?: boolean }) => ({
    ...input.line.carrier,
    picked: input.line.baseArmourId !== null,
  }),
  allowed: (user, target: CarrierRef & { picked: boolean }) => isGm(user, target.campaignId) || (!target.picked && mayChangeCarrier(user, target)),
  wrote: (input) => onLine(input.line.id),
  run: async (db, _user, input, meta): Promise<CommandResult<InventoryLine>> => {
    if (!input.baseArmourId.trim()) return failed('Choose the base armour.');
    const patch = { base_armour_id: input.baseArmourId, ...(input.takeOff ? { equipped: false } : {}) };
    const saved = await changeLine<LineRow>(db, input.line, patch, COLUMNS, requestIdOf(meta));
    return saved.ok ? ok(toLine(saved.value)) : saved;
  },
});

/** Pin an item to At hand on its character's Player screen, or unpin it (logged). Pins leave with the item. */
export const pinItem = defineCommand({
  name: 'inventory.pin',
  describe: pinSentence,
  target: (input: { line: LineRef; pinned: boolean }) => input.line.carrier,
  allowed: (user, carrier) => carrier.actorId !== null && mayChangeCarrier(user, carrier),
  // The line it pinned, for a toast's Undo (cs-40).
  wrote: (input) => onLine(input.line.id),
  run: async (db, _user, input, meta): Promise<CommandResult<boolean>> => {
    const saved = await changeLine<{ pinned: boolean }>(db, input.line, { pinned: input.pinned }, 'pinned', requestIdOf(meta));
    return saved.ok ? ok(saved.value.pinned) : saved;
  },
});

/**
 * Hide something that shows in At hand by itself (in hand, or worn or held with charges), or show it there again
 * (ruled 2026-10-23; detailed log only). Like a pin, the choice goes when the item leaves the character.
 */
export const hideFromAtHand = defineCommand({
  name: 'inventory.atHand',
  describe: atHandSentence,
  log: 'verbose',
  target: (input: { line: LineRef; hidden: boolean }) => input.line.carrier,
  allowed: (user, carrier) => carrier.actorId !== null && mayChangeCarrier(user, carrier),
  change: (input) => lineTap<AtHandChange>(input.line, 'inventory.atHand', { lineId: input.line.id, hidden: input.hidden }),
  run: async (db, _user, given, meta): Promise<CommandResult<boolean>> => {
    const input = atSend(given, meta);
    const saved = await changeLine<{ at_hand_hidden: boolean }>(db, input.line, { at_hand_hidden: input.hidden }, 'at_hand_hidden', requestIdOf(meta));
    return saved.ok ? ok(saved.value.at_hand_hidden) : saved;
  },
});

/**
 * The facts a hidden field of the old per-field "Reveal …" button is (K22): its bonus, its curse, its true name, each
 * power, each field of a hidden `fields` block; null for anything else (the GM's notes, say), which is written as before.
 */
function factsOfField(field: string, value: unknown): FactId[] | null {
  if (field === 'bonus' || field === 'cursed' || field === 'name') return [field];
  if (field === 'properties') return Array.isArray(value) && value.length > 0 ? value.map((_, i) => `power:${i}` as const) : null;
  // An item's abilities with uses (RC-10a, #988): each a fact of its own, as each power is.
  if (field === 'abilities') return Array.isArray(value) && value.length > 0 ? value.map((_, i) => `ability:${i}` as const) : null;
  if (field === 'fields') {
    const labels = value && typeof value === 'object' && !Array.isArray(value) ? Object.keys(value) : [];
    return labels.length > 0 ? labels.map((label) => `fields.${label}` as const) : null;
  }
  return null;
}

/**
 * The GM shows the holder one of an item's hidden fields (a curse, the true bonus): it's added to what the line
 * says about its item, where its holder (and everyone who sees the line) can read it. Logged. A field that is a fact
 * (its bonus, curse, true name, powers, a hidden field) is told through the database's tell (public.tell_item) while
 * K2 hasn't replaced this button: the line then records what was told, so a told bonus counts in the player's numbers
 * (review of #40, finding 5).
 */
export const revealItemField = defineCommand({
  name: 'inventory.reveal',
  describe: revealSentence,
  target: (input: { line: LineRef; field: string; value: unknown }) => input.line.carrier,
  allowed: (user, carrier) => isGm(user, carrier.campaignId),
  run: async (db, _user, input, meta): Promise<CommandResult<InventoryLine>> => {
    const facts = factsOfField(input.field, input.value);
    if (facts) {
      const { data, error } = await db.rpc('tell_item', { line: input.line.id, facts, ...seenVersion(input.line) });
      if (error) return fromError(error);
      // Nothing of it hidden as a fact (a one-off's own field, say): written as before.
      if (typeof data === 'number' && data > 0) return lineNow(db, input.line.id);
    }
    // Read fresh, and saved only if nothing changed in between.
    const found = fromWrite(await db.from('inventory_lines').select('item_data, version').eq('id', input.line.id));
    if (!found.ok) return found;
    const details = (found.value.item_data && typeof found.value.item_data === 'object' ? found.value.item_data : {}) as Record<string, unknown>;
    const saved = await changeLine<LineRow>(
      db,
      { id: input.line.id, version: found.value.version },
      { item_data: { ...details, [input.field]: input.value } as Json },
      COLUMNS,
      requestIdOf(meta),
    );
    return saved.ok ? ok(toLine(saved.value)) : saved;
  },
});

/** What a reader has been shown of an item (B15, p2p-29): its real name and what it does, as its piece says them. */
export interface ItemTruth {
  lineId: string;
  name: string;
  text: string;
}

/**
 * The lines as the reader knows them (B15, p2p-29; page 30, HM4): a line whose magic item's truth was shown carries the
 * real name and, as its description, what it does; every other line is unchanged. The truths come from the database
 * (public.item_truths), only for lines the reader may read and only once shown, so nothing here can reveal more.
 */
export function withTruths(lines: readonly InventoryLine[], truths: readonly ItemTruth[]): InventoryLine[] {
  const byLine = new Map(truths.filter((t) => t.name.trim() && t.text.trim()).map((t) => [t.lineId, t]));
  return lines.map((line) => {
    const truth = byLine.get(line.id);
    return truth ? { ...line, name: truth.name.trim(), details: { ...line.details, description: truth.text.trim() } } : line;
  });
}
/** The line as this person now sees it, read back after a database function changed it. */
async function lineNow(db: Db, lineId: string): Promise<CommandResult<InventoryLine>> {
  const read = fromWrite(await db.from('inventory_lines').select(COLUMNS).eq('id', lineId));
  if (!read.ok) return read;
  const line = toLine(read.value as unknown as LineRow);
  return ok((await withTrueCategories(db, line.campaignId, [line]))[0] ?? line);
}

/** A line whose copy may carry a face's category (MG-4 ⚑ 1, #1034) or charges (#1995): not identified, or its true name told. */
const mayCarryFace = (line: Pick<InventoryLine, 'identified' | 'revealedFields'>) => line.identified === false || (line.revealedFields ?? []).includes('name');

/**
 * The GM's own read of the true category (public.line_true_categories; MG-4 ⚑ 1, #1034): while "That it's magic" is
 * hidden, a line's copy carries its category's face ("ring" for "magic-ring") for everyone, and the GM's device lays the
 * true one back over it. Anyone else's read gets no row, so their lines stay as the database sent them. A failed read
 * changes nothing.
 */
export async function withTrueCategories(db: Db, campaignId: string, lines: InventoryLine[]): Promise<InventoryLine[]> {
  if (!lines.some(mayCarryFace)) return lines;
  const read = await db.rpc('line_true_categories', { campaign: campaignId });
  if (read.error || !Array.isArray(read.data) || read.data.length === 0) return lines;
  const byLine = new Map((read.data as { line_id: unknown; category: unknown }[]).map((r) => [String(r.line_id), String(r.category ?? '')]));
  return lines.map((line) => {
    const category = byLine.get(line.id);
    if (category === undefined) return line;
    return { ...line, category, details: 'category' in line.details ? { ...line.details, category } : line.details };
  });
}

/** The version the person's copy showed, as the database functions take it. */
const seenVersion = (line: { version?: number }) => (line.version !== undefined ? { seen_version: line.version } : {});

/**
 * The GM tells the players one fact still hidden on an item, or every one (K22b; k22-4 to k22-6, pick 6): the database
 * copies what is told from the entry and its hidden part onto the line (public.tell_item), never from a device, and the
 * line, its holder's sheet and the log follow. On a magic item any fact tells "That it's magic" too. A fact told
 * already changes nothing. Undone by the log's Undo; after it the players' log leaves the tell out (k22-10).
 */
export const tellItem = defineCommand({
  name: 'inventory.tell',
  describe: tellSentence,
  // `fact`: one fact, "everything", or a list of facts told as one act (the Reveal pop-up's "Tell them everything" when
  // a hidden count was never set: every fact but that one, review of #50).
  target: (input: { line: LineRef; fact: FactId | 'everything' | FactId[] }) => input.line.carrier,
  allowed: (user, carrier) => isGm(user, carrier.campaignId),
  wrote: (input) => onLine(input.line.id),
  run: async (db, _user, input): Promise<CommandResult<InventoryLine>> => {
    const facts = Array.isArray(input.fact) ? input.fact : [input.fact];
    const { error } = await db.rpc('tell_item', { line: input.line.id, facts, ...seenVersion(input.line) });
    // A refusal the database raised carries a code and its own words; no code: no answer came back (offline, a network
    // error), so the message is empty and the pop-up says "Try again" (review of #50).
    if (error) return error.code ? fromError(error) : failed('');
    return lineNow(db, input.line.id);
  },
});

/**
 * The GM hides told facts again (B3; the twin of inventory.tell): the database takes each fact asked that is told off the
 * line, and puts the line's copy back to what it holds with that fact untold (public.untell_item); "That it's magic" hides
 * only the spark (B5), "everything" every told fact. A fact not told changes nothing. Undone by the log's Undo, which tells it again.
 * Its log line, and the tells it takes back while it stands, are the GM's alone (hard rule 5).
 */
/**
 * A hide's log line, the GM's alone (review of PR 1060, nit; cs-42): "You hid the spark on the Ring of the still pool
 * from Wren again.", "… hid the Ring of the still pool's true name from the party again.", "… hid 2 facts about …".
 * The item by the name it had before the hide (the GM reads the truth), else the item's name now.
 */
export const untellSentence: LogSentence = (entry, { by, names, named }) => {
  const { main } = entry;
  const listOf = (value: unknown) => (Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : []);
  const now = new Set(listOf(main.after?.revealed_fields));
  const hidden = listOf(main.before?.revealed_fields).filter((f) => !now.has(f));
  const thing = String(main.before?.name ?? '') || String(main.after?.name ?? '') || named(names.items, main.targetId, 'an item');
  const place = names.itemPlaces?.get(String(main.targetId));
  const from = typeof place?.location_id === 'string' ? 'the party' : named(names.characters, place?.actor_id, 'the players');
  const item = withThe(thing);
  if (hidden.length === 1 && hidden[0] === 'magic') return by(`hid the spark on ${item} from ${from} again`);
  if (hidden.length === 1 && hidden[0] === 'name') return by(`hid ${possessive(item)} true name from ${from} again`);
  if (hidden.length > 1) return by(`hid ${hidden.length.toLocaleString('en')} facts about ${item} from ${from} again`);
  return by(`hid a fact about ${item} from ${from} again`);
};

export const untellItem = defineCommand({
  name: 'inventory.untell',
  describe: untellSentence,
  target: (input: { line: LineRef; fact: FactId | 'everything' | FactId[] }) => input.line.carrier,
  allowed: (user, carrier) => isGm(user, carrier.campaignId),
  wrote: (input) => onLine(input.line.id),
  run: async (db, _user, input): Promise<CommandResult<InventoryLine>> => {
    const facts = Array.isArray(input.fact) ? input.fact : [input.fact];
    const { error } = await db.rpc('untell_item', { line: input.line.id, facts, ...seenVersion(input.line) });
    // As the tell: a refusal carries a code and its own words; none means no answer came back.
    if (error) return error.code ? fromError(error) : failed('');
    return lineNow(db, input.line.id);
  },
});

/**
 * The GM changes what players see of an item (K22b, k22-1, k22-3): what it appears as and "What you notice"; while it is
 * unidentified its name follows (an empty one reads as its category's singular name). Logged for the GM alone (pick 3).
 */
export const editItemLook = defineCommand({
  name: 'inventory.editLook',
  describe: editLookSentence,
  target: (input: { line: LineRef; appearsAs: string; noticed: string }) => input.line.carrier,
  allowed: (user, carrier) => isGm(user, carrier.campaignId),
  wrote: (input) => onLine(input.line.id),
  run: async (db, _user, input): Promise<CommandResult<InventoryLine>> => {
    const { error } = await db.rpc('edit_item_look', {
      line: input.line.id,
      appears_as: input.appearsAs.trim().slice(0, 200),
      noticed: input.noticed.trim().slice(0, 2000),
      ...seenVersion(input.line),
    });
    return error ? fromError(error) : lineNow(db, input.line.id);
  },
});

/** Everything carried in a campaign that this person may see, and the campaign's Party stash. */
/** When each of these lines was made (`created_at`), by id: the GM's made-thing sheet's "today" (MG-3). Empty if unread. */
export async function loadLineDays(db: Db, ids: readonly string[]): Promise<Map<string, string>> {
  if (ids.length === 0) return new Map();
  const { data, error } = await db.from('inventory_lines').select('id, created_at').in('id', [...ids]);
  if (error) return new Map();
  return new Map((data ?? []).map((row) => [String(row.id), String(row.created_at)] as const));
}

export async function loadInventory(db: Db, campaignId: string): Promise<{ lines: InventoryLine[]; stashId: string | null } | null> {
  const [lines, stash] = await Promise.all([
    db.from('inventory_lines').select(COLUMNS).eq('campaign_id', campaignId).order('created_at'),
    db.from('locations').select('id').eq('campaign_id', campaignId).eq('kind', 'stash').maybeSingle(),
  ]);
  if (lines.error || stash.error) return null;
  const read = await withTrueCategories(db, campaignId, (lines.data as LineRow[]).map(toLine));
  // B15: only a line a truth was shown for carries the pointer (itemData.truthPiece); without one, nothing more is read.
  // No truths read (the read failed): every item as its plain self, never an error for the Pack.
  let shown: ItemTruth[] = [];
  if (pointsAtTruth(read)) {
    const truths = await db.rpc('item_truths', { campaign: campaignId });
    shown = truths.error || !Array.isArray(truths.data) ? [] : readTruths(truths.data);
  }
  return { lines: withTruths(read, shown), stashId: (stash.data as { id: string } | null)?.id ?? null };
}

/** Whether a line points at a truth (B15): only then are the truths read. */
const pointsAtTruth = (lines: readonly InventoryLine[]) => lines.some((line) => typeof line.details.truthPiece === 'string');
/** public.item_truths' rows as the lines take them. Pure. */
const readTruths = (rows: readonly { line_id: unknown; name: unknown; body: unknown }[]): ItemTruth[] =>
  rows.map((t) => ({ lineId: String(t.line_id), name: String(t.name ?? ''), text: String(t.body ?? '') }));

/**
 * The inventory as `loadInventory` gives it, from the rows of the campaign store's parts (perf P3b, #727): the lines,
 * the campaign's stashes and the item truths (public.scene_for_players calls item_truths only when a line points at
 * one, as `loadInventory` does). Null as `loadInventory`'s stash read refuses: more than one stash. Pure.
 */
export function inventoryOf(
  lineRows: readonly Record<string, unknown>[],
  stashRows: readonly { id?: unknown }[],
  truthRows: readonly { line_id: unknown; name: unknown; body: unknown }[],
): { lines: InventoryLine[]; stashId: string | null } | null {
  if (stashRows.length > 1) return null;
  const read = lineRows.map((row) => toLine(row as unknown as LineRow));
  const stash = stashRows[0];
  return { lines: withTruths(read, pointsAtTruth(read) ? readTruths(truthRows) : []), stashId: stash ? String(stash.id) : null };
}

/**
 * A carrier with a name to show ("Ash", "Party Stash"). `kind` (what a character, hireling or animal is) and
 * `portraitAssetId` are the Give sheet's, and the portrait the Pack page's too; the campaign store takes it from the
 * marchers' part, which sends no animal's.
 * `dead`: a dead character keeps its page and its name, but nothing is offered to it (`living`; #1870).
 */
export type NamedCarrier = CarrierRef & { name: string; kind?: string; portraitAssetId?: string | null; dead?: true };

/** The carriers a thing or coin may go to: all but the dead (PKT2; the database refuses one that dies meanwhile). */
export const living = (carriers: readonly NamedCarrier[]): NamedCarrier[] => carriers.filter((c) => !c.dead);

/** Who carries things in a campaign: approved characters that are not archived (the dead are marked), and the Party stash. */
export async function loadCarriers(db: Db, campaignId: string): Promise<NamedCarrier[] | null> {
  const [actors, places] = await Promise.all([
    db.from('actors').select('id, name, owner_user_id, status, kind, portrait_asset_id').eq('campaign_id', campaignId).eq('approval', 'approved').neq('status', 'archived').order('name'),
    db.from('locations').select('id, name').eq('campaign_id', campaignId).eq('kind', 'stash'),
  ]);
  if (actors.error || places.error) return null;
  return carriersOf(campaignId, actors.data, places.data);
}

/**
 * The carriers as `loadCarriers` gives them, from its two reads' rows, or from the campaign store's parts (perf P3b,
 * #727: the campaign's characters by name and its stashes), picked as its read picks them. Pure.
 */
export function carriersOf(
  campaignId: string,
  actors: readonly { id: string; name: string; owner_user_id: string | null; status?: string; approval?: string; kind?: string; portrait_asset_id?: string | null }[],
  places: readonly { id: string; name: string }[],
): NamedCarrier[] {
  const carrying = actors.filter((a) => (a.approval === undefined || a.approval === 'approved') && a.status !== 'archived');
  return [
    ...carrying.map((a) => ({ campaignId, actorId: a.id, locationId: null, ownerUserId: a.owner_user_id, archived: false, name: a.name, ...(a.kind ? { kind: a.kind } : {}), ...(a.portrait_asset_id ? { portraitAssetId: a.portrait_asset_id } : {}), ...(a.status === 'dead' ? { dead: true as const } : {}) })),
    ...places.map((l) => ({ campaignId, actorId: null, locationId: l.id, ownerUserId: null, archived: false, name: shownPlaceName(l.name) })),
  ];
}

/** The campaign's encumbrance mode ("none" when unset). Null if unread. */
export async function loadInventorySettings(db: Db, campaignId: string): Promise<{ mode: EncumbranceMode; rechargeDefault: boolean } | null> {
  const found = await db.from('campaigns').select('settings').eq('id', campaignId).maybeSingle();
  if (found.error) return null;
  return { mode: encumbranceModeOf(found.data?.settings), rechargeDefault: rechargeDefaultOf(found.data?.settings) };
}
