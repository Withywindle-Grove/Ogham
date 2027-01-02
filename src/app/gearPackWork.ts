// The Gear's pack work (#1986): one step that the creation record owes the pack (gearOwed.ts), done once however often it
// is sent. gearSaves.ts says when; this only does it.
import { NO_ANSWER, TAP_LIMIT } from '../core/commandQueue.ts';
import { failed, runCommand, type CommandResult, type CurrentUser } from '../core/commands.ts';
import { loadRequestDone } from '../core/events.ts';
import type { Db } from '../core/supabase.ts';
import { undoLatest } from '../core/undo.ts';
import type { CharacterRef } from '../modules/characters/commands.ts';
import { addItem, equipItem, loadInventory, onLine, removeItem, setItemQty, type CarrierRef, type InventoryLine } from '../modules/inventory/inventory.ts';
import { withHandsKept } from '../modules/inventory/wieldHands.ts';
import type { GearStep, ItemOf, OwedGroup } from './gearOwed.ts';
import { registry } from './services.ts';

/** Whose Gear it is, and who changes it. */
export interface GearOf {
  db: Db;
  user: CurrentUser;
  character: CharacterRef;
  itemOf: ItemOf;
  /** Says what a thing already bought could not do (go into the hands). */
  say?: (message: string) => void;
}

/** Answers within the app's limit, or NO_ANSWER. One that lands later does no harm: a step is done once by its id, and a save goes through on one row only. */
export async function within<T>(work: Promise<CommandResult<T>>): Promise<CommandResult<T>> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const none = new Promise<CommandResult<T>>((done) => (timer = setTimeout(() => done(failed(NO_ANSWER)), TAP_LIMIT)));
  return Promise.race([work.catch(() => failed<T>(NO_ANSWER)), none]).finally(() => clearTimeout(timer));
}
export const reading = <T>(work: Promise<T | null>) => within(work.then((value) => (value === null ? failed<T>(NO_ANSWER) : { ok: true as const, value })));

/** One step of the pack work; null when it is done, else why not. A step done before, by any device, is done. `first`: it was never sent. */
export async function doStep(of: GearOf, group: OwedGroup, step: GearStep, first: boolean): Promise<string | null> {
  const { db, user, character, itemOf } = of;
  const carrier: CarrierRef = { campaignId: character.campaignId, actorId: character.id, locationId: null, ownerUserId: character.ownerUserId, archived: false };
  const same = { requestId: step.id };
  async function add(ref: string, qty: number, place: string): Promise<string | null> {
    const found = itemOf(ref);
    if (!found) return "That entry isn't in the pack any more.";
    const added = await within(
      runCommand(
        registry,
        db,
        user,
        addItem,
        {
          carrier,
          item: found.item,
          qty,
          howGot: group.cost === undefined ? 'found' : 'bought',
          ...(group.cost === undefined ? {} : { cost: group.cost }),
          ...(group.note === undefined ? {} : { note: group.note }),
          containerLineId: place === 'bag' ? (group.bag ?? null) : null,
          equipped: place === 'on',
          // The record holds the line's id from the tap, so it is always a line of its own.
          join: false,
          chargesHidden: group.hidden === true,
          baseArmourId: group.base ?? null,
        },
        same,
      ),
    );
    return added.ok ? null : added.message;
  }
  // Sent before, here or by another device: the log says whether it was done, also when what it put in has gone since.
  const doneBefore = async (): Promise<boolean | null> => {
    const found = await reading(loadRequestDone(db, step.id));
    return found.ok ? found.value.done : null;
  };
  if (step.kind === 'add') {
    const before = first ? false : await doneBefore();
    return before === false ? add(step.ref, step.qty, step.place) : before ? null : NO_ANSWER;
  }

  // The rest change a line that is there: its version guards them, so what another device did in between is seen.
  let said = NO_ANSWER;
  for (let attempt = 0; attempt < 3; attempt++) {
    const lines = await reading(loadInventory(db, character.campaignId).then((all) => all?.lines ?? null));
    if (!lines.ok) return NO_ANSWER;
    const line = lines.value.find((l) => l.id === step.line);
    if (step.kind === 'off' || step.kind === 'hold') {
      const on = step.kind === 'hold';
      if (!line || line.equipped === on) return null;
      const mine = lines.value.filter((l) => l.actorId === character.id);
      const put = await within(runCommand(registry, db, user, equipItem, { line: { id: line.id, carrier, version: line.version }, equipped: on, ...(on && step.kind === 'hold' ? { lines: withHandsKept(mine, step.hands), first: step.first, replace: step.replace ?? null } : {}) }, on ? same : {}));
      if (put.ok) return null;
      if (put.reason === 'stale') continue;
      if (!on && put.reason !== 'not-allowed') return put.message;
      // Bought all the same, and carried: said, not tried for ever.
      of.say?.(put.message);
      return null;
    }
    // A count is changed again by the same step sent twice, so the log is asked on every try, and only after the line is
    // read: what lands before that read shows in the log, and what lands after it moves the line's version.
    const landed = await doneBefore();
    if (landed !== false) return landed ? null : NO_ANSWER;
    if (!line) return step.kind === 'more' ? add(step.ref, step.qty, 'carried') : null;
    const result = step.kind === 'more' ? await raise(line, step.qty) : await takeOut(line, step.qty);
    if (result.ok) return null;
    said = result.message;
    // Only a line that moved on is read again and tried again.
    if (result.reason !== 'stale') return said;
  }
  return said;

  function raise(line: InventoryLine, qty: number) {
    return within(runCommand(registry, db, user, setItemQty, { line: { id: line.id, carrier, version: line.version }, qty: line.qty + qty }, same));
  }
  async function takeOut(line: InventoryLine, qty: number): Promise<CommandResult<number>> {
    let version = line.version;
    // Bought into the hands past two hands (#1016): its put-on is undone first, which brings back what it put away. A
    // thing with no put-on of its own, or one that can't be undone any more, only comes out.
    if (line.equipped && qty >= line.qty) {
      const off = await reading(undoLatest(registry, db, user, character.campaignId, equipItem.name, onLine(line.id)));
      if (!off.ok) return off;
      if (off.value.kind === 'undone' && off.value.result.ok) {
        const now = await reading(loadInventory(db, character.campaignId));
        if (!now.ok) return now;
        version = now.value.lines.find((l) => l.id === line.id)?.version ?? version;
      }
    }
    return within(runCommand(registry, db, user, removeItem, { line: { id: line.id, carrier, version }, qty: Math.min(qty, line.qty), of: line.qty }, same));
  }
}
