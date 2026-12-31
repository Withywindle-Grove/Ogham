// What each tap of the Gear step and its shop changes on the creation record (#1986): a buy or a kit, putting one back, the
// given gear, the patron's garb, the trinket and a pick table's rows. Pure. gearSaves.ts makes a change again on every newer
// record it reads, so each one changes nothing where it is made already, and every id is made once, at the tap.
import { patronGarbGiven } from './patronGarb.ts';
import { trinketOf, type TrinketPick } from '../modules/characters/kindredTables.ts';
import { classGearOf, givenGearOf, givenPicksOf, purchaseCount, purchasesOf, takeOneOut, withoutEntry, type Purchase } from '../modules/characters/startingGear.ts';
import { owedOf, owing, type GearStep, type OwedGroup, type Rec } from './gearOwed.ts';
import type { GearChange, NotBought } from './gearSaves.ts';

export type Lines = Purchase['lines'];
/** The record with the step's own parts brought up to it (the coin, the special approvals). */
type Dress = (record: Rec) => Rec;
/** One id for each thing asked for, the same one each time. */
type IdOf = (what: string) => string;
export function idsOnce(): IdOf {
  const made = new Map<string, string>();
  return (what) => made.get(what) ?? (made.set(what, crypto.randomUUID()), made.get(what)!);
}

const spentOf = (record: Rec) => (typeof record.spentBase === 'number' ? record.spentBase : 0);
const without = (record: Rec, key: string): Rec => Object.fromEntries(Object.entries(record).filter(([one]) => one !== key));
/** Out of the pack, the last in first: what is in a bag before the bag. */
const outs = (lines: Lines, idOf: IdOf): OwedGroup => ({ steps: [...lines].reverse().map(({ id, qty }) => ({ kind: 'out', id: idOf(`out ${id}`), line: id, qty })) });

/** Which purchase it is: by its first line, or by its name when it put nothing in the pack. */
const keyOf = (p: Purchase): string => p.lines[0]?.id ?? p.label;

/** Puts a purchase back, its price refunded: all of it, or one of several (caf-1), and that only where it still holds as many. */
export function putBack(asked: Purchase, one: boolean, dress: Dress): GearChange {
  const idOf = idsOnce();
  return {
    make: (record) => {
      const bought = purchasesOf(record.bought);
      const found = bought.findLast((p) => keyOf(p) === keyOf(asked));
      if (!found || (one && purchaseCount(found).count !== purchaseCount(asked).count)) return { record };
      const part = one ? takeOneOut(found) : { refund: found.price, lines: found.lines, left: null };
      return { record: dress(owing({ ...record, spentBase: Math.max(0, spentOf(record) - part.refund), bought: withoutEntry(bought, found, part.left) }, outs(part.lines, idOf))) };
    },
  };
}

/** Takes or buys: its price, its line on the list and what goes in the pack. `leftOf`: the coin a record leaves. */
export function take(purchase: Purchase, group: OwedGroup, dress: Dress, leftOf: (record: Rec) => number): GearChange {
  const back = putBack(purchase, false, dress);
  const first = keyOf(purchase);
  return {
    buy: { label: purchase.label, price: purchase.price },
    make: (record) => {
      const bought = purchasesOf(record.bought);
      // On the list, or put back again since with the pack work of both still to do.
      if (bought.some((p) => keyOf(p) === first) || owedOf(record).some((g) => g.steps.some((step) => step.id === first))) return { record };
      const left = leftOf(dress(record));
      if (purchase.price > 0 && purchase.price > left) return { left };
      return { record: dress(owing({ ...record, spentBase: spentOf(record) + purchase.price, bought: [...bought, purchase] }, group)) };
    },
    takeBack: (record) => {
      const made = back.make(record);
      return 'record' in made ? made.record : record;
    },
  };
}

/** The given gear, once (`givenGear`). */
export const give = (lines: Lines, group: OwedGroup, dress: Dress): GearChange => ({
  make: (record) => ({ record: givenGearOf(record) !== null ? record : dress(owing({ ...record, givenGear: lines }, group)) }),
});

/** A thing of the class's: which of its lines it fills (the ids that line's item may have been given under), and how it goes in. */
export interface ClassPiece extends GarbPiece {
  slot: string;
  slotIds: readonly string[];
}
/** The class's things not given yet. */
export const classGearDue = <T extends { slotIds: readonly string[] }>(record: Rec, pieces: readonly T[]): T[] => {
  const had = classGearOf(record);
  return pieces.filter((piece) => !had.some(({ slot }) => piece.slotIds.includes(slot)));
};
/** The class's things, each once (`classGear`, #2674). `pick`: the player's own pick, which takes the place of the one given. */
export function classGear(pieces: readonly ClassPiece[], group: Omit<OwedGroup, 'steps'>, pick: boolean, dress: Dress): GearChange {
  const idOf = idsOnce();
  return {
    make: (record) => {
      let given = classGearOf(record);
      let next = record;
      const steps: GearStep[] = [];
      for (const { slot, slotIds, itemIds, itemId, qty, step } of pieces) {
        const had = given.find((one) => slotIds.includes(one.slot));
        if (had && (!pick || itemIds.includes(had.item))) continue;
        if (had) next = owing(next, outs([had], idOf));
        const now = { slot, item: itemId, id: step.id, qty };
        given = had ? given.map((one) => (one === had ? now : one)) : [...given, now];
        steps.push(step);
      }
      return { record: steps.length > 0 ? dress(owing({ ...next, classGear: given }, { ...group, steps })) : record };
    },
  };
}

/** A garb item: the ids it may have been given under, the one it has now, and how it goes in. */
export interface GarbPiece {
  itemIds: readonly string[];
  itemId: string;
  qty: number;
  step: GearStep;
}
/** Whether this patron's garb is still to be given, or another patron's to come out. */
export const garbDue = (record: Rec, patron: string, pieces: readonly { itemIds: readonly string[] }[]): boolean => {
  const had = patronGarbGiven(record);
  return had && had.patron !== patron ? true : patron !== '' && pieces.some((piece) => !piece.itemIds.some((id) => had?.items.includes(id)));
};
/**
 * The garb of this patron (''  for none) in the pack, once, another patron's out first. An item given before is never given
 * twice, by the id it was given under too when an Update has renamed it since (#1890).
 */
export function garb(patron: string, pieces: readonly GarbPiece[], dress: Dress): GearChange {
  const idOf = idsOnce();
  return {
    make: (record) => {
      if (!garbDue(record, patron, pieces)) return { record };
      const had = patronGarbGiven(record);
      const mine = had?.patron === patron ? had : null;
      const cleared = had && !mine ? owing(without(record, 'patronGarb'), outs(had.lines, idOf)) : record;
      if (patron === '') return { record: dress(cleared) };
      const due = pieces.filter((piece) => !piece.itemIds.some((id) => mine?.items.includes(id)));
      const lines = [...(mine?.lines ?? []), ...due.map(({ step, qty }) => ({ id: step.id, qty }))];
      const items = [...new Set([...(mine?.items ?? []), ...due.map(({ itemId }) => itemId)])];
      return { record: dress(owing({ ...cleared, patronGarb: { patron, lines, items } }, { steps: due.map(({ step }) => step) })) };
    },
  };
}

/** The trinket: the new one in and the old one out; null takes it off. */
export function trinket(next: TrinketPick | null, group: OwedGroup, dress: Dress): GearChange {
  const idOf = idsOnce();
  return {
    make: (record) => {
      const was = trinketOf(record);
      if (was?.lineId === next?.lineId) return { record };
      const changed = next ? { ...record, trinket: next } : without(record, 'trinket');
      const swapped = owing(changed, group);
      return { record: dress(was ? owing(swapped, outs([{ id: was.lineId, qty: 1 }], idOf)) : swapped) };
    },
  };
}

type Picked = ReturnType<typeof givenPicksOf>;
/**
 * A pick table's rows as marked (cs-15): those no longer marked come out, the row's last one first, then the new ones go in.
 * `put`: what one more of a row puts in the pack, given the row's picks so far; its ids from `idOf`.
 */
export function picks(tableId: string, want: readonly number[], put: (row: number, earlier: Picked, idOf: IdOf) => { lines: Lines; group: OwedGroup }, dress: Dress): GearChange {
  const idOf = idsOnce();
  const count = (rows: readonly number[], row: number) => rows.filter((one) => one === row).length;
  return {
    make: (record) => {
      let now = givenPicksOf(record, tableId);
      let next = record;
      let changed = false;
      const rows = () => now.map((p) => p.row);
      for (const row of new Set(rows()))
        while (count(rows(), row) > count(want, row)) {
          const at = rows().lastIndexOf(row);
          const nth = count(rows(), row);
          next = owing(next, outs(now[at]!.lines, (what) => idOf(`${row} ${nth} ${what}`)));
          now = now.filter((_, n) => n !== at);
          changed = true;
        }
      for (const row of new Set(want))
        while (count(rows(), row) < count(want, row)) {
          const nth = count(rows(), row);
          const { lines, group } = put(row, now.filter((p) => p.row === row), (what) => idOf(`${row} ${nth} ${what}`));
          next = owing(next, group);
          now = [...now, { row, lines }];
          changed = true;
        }
      if (!changed) return { record };
      const all = typeof record.givenPicks === 'object' && record.givenPicks !== null ? record.givenPicks : {};
      return { record: dress({ ...next, givenPicks: { ...all, [tableId]: now } }) };
    },
  };
}

/** What couldn't be bought, in one message (approved 2026-12-24, frame 92-10). `coin`: the pack's own word for it. */
export function notBoughtWords(list: readonly NotBought[], show: (base: number) => string, coin: string): string {
  // Four or more: two names, then the count (option B, Francis, 2026-12-24).
  const names = list.length < 4 ? list.map((one) => one.label).join(', ') : `${list[0]!.label}, ${list[1]!.label} and ${list.length - 2} more`;
  const what = list.length === 1 ? names : `${list.length} things: ${names}`;
  const left = list.every((one) => one.left !== null) ? Math.max(0, list.at(-1)!.left!) : null;
  const back = list.reduce((sum, one) => sum + one.price, 0);
  return `Couldn't buy ${what}. ${left !== null ? `Your ${coin} changed: ${show(left)} left.` : `Your ${show(back)} is back. Try again.`}`;
}
