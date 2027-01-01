// The one place that knows a character's Gear while the app is open (#1986): the Gear step, its shop, kits, the given gear,
// the patron's garb, the trinket, the pick tables and Undo all change the creation record through it.
//   It holds the record as last read or saved, with its row's stamp, and the changes on their way. What a screen shows is
// the saved record with every waiting change made to it, so a tap shows at once and none waits behind a save.
//   In the background, one request at a time: the waiting changes in one save of the record (the price, the list and the
// pack work they owe, gearOwed.ts), then that work, then the record without it, with the next change if there is one.
//   A save goes through only on the record as this device last read it. On any other it reads again, makes the changes to
// what is there, and saves that; a buy the coin no longer covers leaves the list.
//   No answer is not a failure. The record is read again, and because a change made twice changes nothing the second time,
// the same save is simply sent once more. Only when that can't be done either is the person told that nothing was bought;
// should the first one show later after all, it is taken back.
import { useSyncExternalStore } from 'react';
import { campaignStore, type CampaignStore } from '../core/campaignStore.ts';
import { loadCreationRecord } from '../core/characterSheet.ts';
import { NO_ANSWER } from '../core/commandQueue.ts';
import { runCommand } from '../core/commands.ts';
import { editCharacter } from '../modules/characters/commands.ts';
import { owedOf, sameRecord, withoutDone, type GearStep, type OwedGroup, type Rec } from './gearOwed.ts';
import { doStep, reading, within, type GearOf } from './gearPackWork.ts';
import { registry } from './services.ts';

export type { GearOf } from './gearPackWork.ts';

export interface GearChange {
  /** The record with the change made; or the coin left, when it doesn't cover it. Made twice, it changes nothing more. */
  make: (record: Rec) => { record: Rec } | { left: number };
  /** Takes it back, if it was saved after the person was told that it wasn't. */
  takeBack?: (record: Rec) => Rec;
  /** Told once that has been done. */
  wentBack?: () => void;
  /** What was bought and for how much, for the words when it can't be saved. */
  buy?: { label: string; price: number };
}
export interface NotBought {
  label: string;
  price: number;
  /** The coin left, when that was why; null: not saved. */
  left: number | null;
}
export type GearEnd =
  | { ok: true }
  | {
      ok: false;
      message: string;
      /** It left the list before it was sent (Undo), or the person signed out: nothing to say. */
      quiet: boolean;
      /** Every buy that ended with it, for one message, given to the first of them alone. */
      notBought: NotBought[];
    };

interface Waiting {
  change: GearChange;
  tell: (end: GearEnd) => void;
}
interface Ledger {
  of: GearOf;
  store: CampaignStore;
  saved: { record: Rec; stamp: string } | null;
  /** False: another save may have come in between, so it is read before the next one. */
  fresh: boolean;
  sending: Waiting[];
  waiting: Waiting[];
  /** Told as not saved, with no way to know: taken back at the next read. */
  disowned: { takeBack: (record: Rec) => Rec; wentBack?: (() => void) | undefined }[];
  /** Steps done, still on the saved record. */
  done: Set<string>;
  /** Steps that this app put on the record and has not sent. */
  unsent: Set<string>;
  /** The pack work of this opening of the app: when each step was done (`gearClock`), null while it isn't. */
  work: Map<string, { group: OwedGroup; at: number | null }>;
  /** Why the pack work stopped short. */
  trouble: string | null;
  running: Promise<void> | null;
  /** The pack changed: the screen reads it again. */
  packTick: number;
  version: number;
  listeners: Set<() => void>;
  subscribe: (listener: () => void) => () => void;
}

/** By the person's store of the campaign, which sign-out throws away (clearCampaignStores), and these with it. */
const kept = new WeakMap<CampaignStore, Map<string, Ledger>>();
const storeOf = ({ db, user, character }: Pick<GearOf, 'db' | 'user' | 'character'>) => campaignStore(db, user.id, character.campaignId);
let clock = 0;
/** A moment, for what was done before a read and after it. */
export const gearClock = () => ++clock;

function ledgerOf(of: GearOf): Ledger {
  const store = storeOf(of);
  const byCharacter = kept.get(store) ?? new Map<string, Ledger>();
  kept.set(store, byCharacter);
  const found = byCharacter.get(of.character.id);
  if (found) {
    found.of = of;
    return found;
  }
  const listeners = new Set<() => void>();
  const subscribe = (listener: () => void) => {
    listeners.add(listener);
    return () => void listeners.delete(listener);
  };
  const ledger: Ledger = { of, store, saved: null, fresh: false, sending: [], waiting: [], disowned: [], done: new Set(), unsent: new Set(), work: new Map(), trouble: null, running: null, packTick: 0, version: 0, listeners, subscribe };
  byCharacter.set(of.character.id, ledger);
  return ledger;
}
function changed(ledger: Ledger) {
  ledger.version += 1;
  for (const listener of [...ledger.listeners]) listener();
}
const signedOut = (ledger: Ledger) => storeOf(ledger.of) !== ledger.store;

/** The record as it stands now, every waiting change made to it. `before`: the record as the screen was given it. */
export function gearNow(of: GearOf, before: Rec): Rec {
  const ledger = ledgerOf(of);
  let record = ledger.saved?.record ?? before;
  for (const { change } of [...ledger.sending, ...ledger.waiting]) {
    const made = change.make(record);
    if ('record' in made) record = made.record;
  }
  return record;
}
/** Draws the screen again as things are changed, saved and put in the pack; `packTick` moves when the pack has changed. */
export function useGear(of: GearOf): { packTick: number; read: boolean } {
  const ledger = ledgerOf(of);
  useSyncExternalStore(ledger.subscribe, () => ledger.version);
  return { packTick: ledger.packTick, read: ledger.saved !== null };
}
/** The pack work that lines read at `readAt` don't show yet. */
export function owedSince(of: GearOf, record: Rec, readAt: number): OwedGroup[] {
  const { work } = ledgerOf(of);
  const done = [...work.values()].filter((one) => one.at !== null && one.at > readAt).map((one) => one.group);
  const waits = owedOf(record).map((group) => ({ ...group, steps: group.steps.filter((step) => (work.get(step.id)?.at ?? null) === null) }));
  return [...done, ...waits];
}

/** Changes the Gear: shown at once, saved in its turn. Answers once it is saved, or can't be. */
export function changeGear(of: GearOf, change: GearChange): Promise<GearEnd> {
  const ledger = ledgerOf(of);
  return new Promise((tell) => {
    ledger.waiting.push({ change, tell });
    void start(ledger);
    changed(ledger);
  });
}
/** Undo of a change that still waits: it leaves the list and nothing is sent. False: it was sent, or isn't there. */
export function dropWaiting(of: GearOf, change: GearChange): boolean {
  const ledger = ledgerOf(of);
  const found = ledger.waiting.find((one) => one.change === change);
  if (!found) return false;
  ledger.waiting = ledger.waiting.filter((one) => one !== found);
  changed(ledger);
  found.tell({ ok: false, message: '', quiet: true, notBought: [] });
  return true;
}

/** Reads the record as it is now, and does what it still owes the pack: at each opening of the step. */
export async function openGear(of: GearOf): Promise<void> {
  const ledger = ledgerOf(of);
  ledger.fresh = false;
  await start(ledger);
}
/** Waits until nothing is on its way, trying once more what could not be put in; says why something still can't be, or null. */
export async function finishGear(of: GearOf): Promise<string | null> {
  const ledger = ledgerOf(of);
  while (ledger.running) await ledger.running;
  // One said not to be bought may still show: looked for before the step is left.
  if (ledger.disowned.length > 0) ledger.fresh = false;
  await start(ledger);
  return !ledger.fresh ? NO_ANSWER : toDo(ledger).length > 0 ? (ledger.trouble ?? NO_ANSWER) : null;
}
/**
 * Before the character is sent or its class changed: what the record still owes the pack goes in. `creation`: the record as
 * the screen read it. Null when all is in, else why not.
 */
export async function settleGear(of: GearOf, creation: unknown): Promise<string | null> {
  const known = kept.get(storeOf(of))?.get(of.character.id);
  // Another device may have changed what is owed since it was read.
  if (known) known.fresh = false;
  return known || owedOf(creation).length > 0 ? finishGear(of) : null;
}
/** Another part of creation saved the record: the Gear goes on from that one. `stamp`: its row's, when it is known. */
export function gearSavedAs(of: Pick<GearOf, 'db' | 'user' | 'character'>, record: Rec, stamp?: string): void {
  const ledger = kept.get(storeOf(of))?.get(of.character.id);
  if (!ledger) return;
  ledger.fresh = !ledger.running && stamp !== undefined;
  if (ledger.running) return;
  ledger.saved = { record, stamp: stamp ?? '' };
  changed(ledger);
}
/** Before the record is read and written by another part of creation: what is on its way ends first. */
export async function gearAtRest(of: Pick<GearOf, 'db' | 'user' | 'character'>): Promise<void> {
  const ledger = kept.get(storeOf(of))?.get(of.character.id);
  while (ledger?.running) await ledger.running;
}

// In the background --------------------------------------------------------------------------------------------------

interface ToDo {
  group: OwedGroup;
  step: GearStep;
}
const toDo = (ledger: Ledger): ToDo[] =>
  owedOf(ledger.saved?.record).flatMap((group) => group.steps.filter((step) => !ledger.done.has(step.id)).map((step) => ({ group, step })));

/** The add of this line, when it still could not go in. */
const neverIn = (ledger: Ledger, line: string) => toDo(ledger).flatMap(({ step }) => (step.kind === 'add' && step.id === line ? [step] : []))[0];

function start(ledger: Ledger): Promise<void> {
  ledger.running ??= run(ledger).catch(() => {
    // A fault in here never holds the step: what waited ends unsaved.
    ledger.running = null;
    endAll(ledger, NO_ANSWER);
  });
  return ledger.running;
}
async function run(ledger: Ledger): Promise<void> {
  // Whoever starts it has listed its change by the time the first turn begins.
  await null;
  const tried = new Set<string>();
  let packed = false;
  let halted = false;
  ledger.trouble = null;
  while (!signedOut(ledger)) {
    if (!ledger.fresh && !(await read(ledger))) {
      endAll(ledger, NO_ANSWER);
      break;
    }
    if (ledger.waiting.length > 0) {
      await saveWaiting(ledger);
      continue;
    }
    const next: ToDo | undefined = halted ? undefined : toDo(ledger).find(({ step }) => !tried.has(step.id));
    if (next) {
      tried.add(next.step.id);
      // Put back before it could go in: neither is owed any more. Of more than went back, the rest is still to go in.
      const never: Extract<GearStep, { kind: 'add' }> | undefined = next.step.kind === 'out' ? neverIn(ledger, next.step.line) : undefined;
      if (never && next.step.kind === 'out' && next.step.qty < never.qty) continue;
      const said: string | null = never ? null : await doStep(ledger.of, next.group, next.step, ledger.unsent.delete(next.step.id));
      if (said === null) {
        packed = true;
        ledger.done.add(next.step.id);
        if (never) ledger.done.add(never.id);
        ledger.work.set(next.step.id, { group: { ...next.group, steps: [next.step] }, at: gearClock() });
      } else {
        ledger.trouble ??= said;
        halted = said === NO_ANSWER;
        // What is still on is in the way of what goes on in its place.
        if (next.step.kind === 'off') for (const { id } of next.group.steps) tried.add(id);
      }
      changed(ledger);
      continue;
    }
    // The record without what is done; not saved now, the next save leaves it out.
    if (ledger.done.size === 0 || !(await saveWaiting(ledger))) break;
  }
  if (signedOut(ledger)) endAll(ledger, '', true);
  ledger.running = null;
  if (packed) ledger.packTick += 1;
  changed(ledger);
  if (ledger.waiting.length > 0) void start(ledger);
}

async function read(ledger: Ledger): Promise<boolean> {
  const { db, character } = ledger.of;
  const found = await reading(loadCreationRecord(db, character.id));
  if (!found.ok) return false;
  const { creation, stamp } = found.value;
  ledger.saved = { record: typeof creation === 'object' && creation !== null && !Array.isArray(creation) ? (creation as Rec) : {}, stamp };
  ledger.fresh = true;
  // What was said not to be bought, and shows after all, goes back, before what is being saved; one that never landed
  // changes nothing.
  const first = ledger.sending.length > 0 ? ledger.sending : ledger.waiting;
  for (const one of ledger.disowned.splice(0))
    if (!sameRecord(one.takeBack(ledger.saved.record), ledger.saved.record))
      first.unshift({ change: { make: (record) => ({ record: one.takeBack(record) }) }, tell: (end) => (end.ok ? one.wentBack?.() : void ledger.disowned.push(one)) });
  changed(ledger);
  return true;
}

/** Everything on its way ends unsaved, the buys in one message. */
function endAll(ledger: Ledger, message: string, quiet = false, short: Waiting[] = [], left = new Map<Waiting, number>()) {
  const ended = [...short, ...ledger.sending, ...ledger.waiting];
  ledger.sending = [];
  ledger.waiting = [];
  tellEnd(ledger, ended, message, quiet, left);
}
function tellEnd(ledger: Ledger, ended: Waiting[], message: string, quiet: boolean, left: Map<Waiting, number>) {
  if (ended.length === 0) return;
  changed(ledger);
  const buys = ended.filter((one) => one.change.buy);
  const notBought = buys.map((one) => ({ ...one.change.buy!, left: left.get(one) ?? null }));
  for (const one of ended) one.tell({ ok: false, message, quiet: quiet || (buys.length > 0 && one !== buys[0]), notBought: one === buys[0] ? notBought : [] });
}

const stepIds = (record: Rec) => owedOf(record).flatMap((group) => group.steps.map((step) => step.id));

/** Saves the waiting changes, and the record without the steps done, in one write. True when it is saved. */
async function saveWaiting(ledger: Ledger): Promise<boolean> {
  ledger.sending = ledger.waiting;
  ledger.waiting = [];
  const short: Waiting[] = [];
  const left = new Map<Waiting, number>();
  // Another device keeps changing it, or the line keeps losing the answer: not for ever.
  let moved = 0;
  let lost = 0;
  for (;;) {
    if (signedOut(ledger)) return (endAll(ledger, '', true), false);
    const { record, stamp } = ledger.saved!;
    let next = withoutDone(record, ledger.done);
    for (const one of ledger.sending) {
      const made = one.change.make(next);
      if ('record' in made) next = made.record;
      else {
        short.push(one);
        left.set(one, made.left);
      }
    }
    ledger.sending = ledger.sending.filter((one) => !short.includes(one));
    // Nothing new in it: the save whose answer was lost got through, or there was nothing to change.
    const same = sameRecord(next, record);
    const owed = stepIds(record);
    for (const id of stepIds(next)) if (!owed.includes(id)) ledger.unsent.add(id);
    let message = NO_ANSWER;
    if (!same) {
      const { db, user, character } = ledger.of;
      const result = await within(runCommand(registry, db, user, editCharacter, { character, changes: { creation: next }, seen: stamp }));
      if (result.ok) {
        ledger.saved = { record: next, stamp: result.value.stamp ?? '' };
      } else {
        message = result.message;
        const stale = result.reason === 'stale';
        const again = stale ? ++moved < 6 : ++lost < 2 && result.reason !== 'not-allowed';
        ledger.fresh = false;
        const there = await read(ledger);
        if (there && again) continue;
        // Sent, and not known to be refused: it may show yet.
        if (!stale) ledger.disowned.push(...ledger.sending.flatMap(({ change: { takeBack, wentBack } }) => (takeBack ? [{ takeBack, wentBack }] : [])));
        return (endAll(ledger, message, false, short, left), false);
      }
    }
    const still = stepIds(ledger.saved!.record);
    for (const id of ledger.done) if (!still.includes(id)) ledger.done.delete(id);
    const through = ledger.sending;
    ledger.sending = [];
    changed(ledger);
    for (const { tell } of through) tell({ ok: true });
    tellEnd(ledger, short, message, false, left);
    return true;
  }
}
