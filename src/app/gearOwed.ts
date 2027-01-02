// What the Gear step still owes the pack (#1986): the creation record is saved first, with the price, the list and this,
// in one write; then the pack work is done, a step at a time; then the record is saved without it. So an app that closes
// in between finishes it at the next opening. Pure: how the record holds it, and the pack as it will be.
//   Kept short, because the database allows the whole record 16,000 bytes. Every step's id is made at the tap and is the
// request's id, so a step sent twice is done once; an added line's id is its step's id.
import type { InventoryLine, ItemCopy } from '../modules/inventory/inventory.ts';
import { equipPlan, withHandsKept, type HandsKept } from '../modules/inventory/wieldHands.ts';
import { plainLinks } from '../modules/library/linkMarks.ts';

export type Rec = Record<string, unknown>;
export type AddPlace = 'carried' | 'bag' | 'on';

/** An item as the record names it: its id in the packs, or `=` and its name for a one-off. */
export interface GearItem {
  item: ItemCopy;
  /** The entry's data, for a line that is not in the pack yet. */
  data: Rec;
}
export type ItemOf = (ref: string) => GearItem | null;

export type GearStep =
  /** Off the character, for a buy that goes on in its place. */
  | { kind: 'off'; id: string; line: string }
  | { kind: 'add'; id: string; ref: string; qty: number; place: AddPlace }
  /** As many more on a line that is there. */
  | { kind: 'more'; id: string; line: string; qty: number; ref: string }
  /**
   * Into the hands by the two-hands rule: what it puts away comes back with its Undo. `first`: taken off before it;
   * `replace`: what the player picked where both hands are full (#1876). `hands`: the hands that lines take by the
   * kindred's or class's own rule (#2651), as the tap read them, so the pack is changed as the player saw it.
   */
  | { kind: 'hold'; id: string; line: string; first: string[]; replace?: string; hands?: HandsKept }
  | { kind: 'out'; id: string; line: string; qty: number };

/** The steps of one tap, in order, and what its adds share. */
export interface OwedGroup {
  /** What was paid, in words; left out: found, not bought. */
  cost?: string;
  note?: string;
  /** The line that the `bag` adds go into. */
  bag?: string;
  /** Magic armour's base. */
  base?: string;
  /** The setting hides its charges. */
  hidden?: true;
  steps: GearStep[];
}

const isRecord = (value: unknown): value is Rec => typeof value === 'object' && value !== null && !Array.isArray(value);
const KINDS = { off: '-', add: '+', more: '*', hold: 'h', out: 'x' } as const;
/** Before the id that a `hold` replaces, among the ids it takes off first. */
const REPLACES = '>';
const PLACES: AddPlace[] = ['carried', 'bag', 'on'];

const pack = (step: GearStep): unknown[] => {
  if (step.kind === 'add') return [KINDS.add, step.id, step.ref, step.qty, PLACES.indexOf(step.place)];
  if (step.kind === 'more') return [KINDS.more, step.id, step.line, step.qty, step.ref];
  if (step.kind === 'hold') return [KINDS.hold, step.id, step.line, ...step.first, ...(step.replace ? [REPLACES + step.replace] : []), ...(step.hands ? [step.hands] : [])];
  if (step.kind === 'out') return [KINDS.out, step.id, step.line, step.qty];
  return [KINDS.off, step.id, step.line];
};
/** A step as stored; null for anything this app doesn't know, which stays on the record untouched. */
function unpack(value: unknown): GearStep | null {
  if (!Array.isArray(value)) return null;
  const [kind, id, what, ...rest] = value as unknown[];
  if (typeof id !== 'string' || typeof what !== 'string') return null;
  const qty = Number.isInteger(rest[0]) && (rest[0] as number) > 0 ? (rest[0] as number) : null;
  if (kind === KINDS.off) return { kind: 'off', id, line: what };
  if (kind === KINDS.hold) {
    const ids = rest.filter((one): one is string => typeof one === 'string');
    const replace = ids.find((one) => one.startsWith(REPLACES))?.slice(REPLACES.length);
    const kept = Object.entries(rest.find(isRecord) ?? {}).filter((one): one is [string, number] => typeof one[1] === 'number');
    return { kind: 'hold', id, line: what, first: ids.filter((one) => !one.startsWith(REPLACES)), ...(replace ? { replace } : {}), ...(kept.length > 0 ? { hands: Object.fromEntries(kept) } : {}) };
  }
  if (qty === null) return null;
  if (kind === KINDS.add) return { kind: 'add', id, ref: what, qty, place: PLACES[rest[1] as number] ?? 'carried' };
  if (kind === KINDS.more) return { kind: 'more', id, line: what, qty, ref: typeof rest[1] === 'string' ? rest[1] : '' };
  if (kind === KINDS.out) return { kind: 'out', id, line: what, qty };
  return null;
}

export function owedOf(record: unknown): OwedGroup[] {
  const all = isRecord(record) && Array.isArray(record.gearOwed) ? record.gearOwed.filter(isRecord) : [];
  return all.map((group) => ({
    ...(typeof group.cost === 'string' ? { cost: group.cost } : {}),
    ...(typeof group.note === 'string' ? { note: plainLinks(group.note) } : {}),
    ...(typeof group.bag === 'string' ? { bag: group.bag } : {}),
    ...(typeof group.base === 'string' ? { base: group.base } : {}),
    ...(group.hidden === true ? { hidden: true as const } : {}),
    steps: (Array.isArray(group.steps) ? group.steps : []).flatMap((step) => unpack(step) ?? []),
  }));
}

/** The record with this owed too. */
export function owing(record: Rec, group: OwedGroup): Rec {
  if (group.steps.length === 0) return record;
  const { steps, ...shared } = group;
  return { ...record, gearOwed: [...(Array.isArray(record.gearOwed) ? record.gearOwed : []), { ...shared, steps: steps.map(pack) }] };
}

/** The record without the steps that are done; no list at all when none is left. */
export function withoutDone(record: Rec, done: ReadonlySet<string>): Rec {
  if (!Array.isArray(record.gearOwed)) return record;
  const left = record.gearOwed.flatMap((group) => {
    if (!isRecord(group) || !Array.isArray(group.steps)) return [];
    const steps = group.steps.filter((step) => !(Array.isArray(step) && done.has(String(step[1]))));
    return steps.length > 0 ? [{ ...group, steps }] : [];
  });
  const rest = { ...record };
  delete rest.gearOwed;
  return left.length > 0 ? { ...rest, gearOwed: left } : rest;
}

/** The same record, whatever order the database keeps its keys in. */
export function sameRecord(a: unknown, b: unknown): boolean {
  const plain = (value: unknown): unknown =>
    Array.isArray(value) ? value.map(plain) : isRecord(value) ? Object.fromEntries(Object.keys(value).filter((key) => value[key] !== undefined).sort().map((key) => [key, plain(value[key])])) : value;
  return JSON.stringify(plain(a)) === JSON.stringify(plain(b));
}

const whole = (value: unknown) => (typeof value === 'number' && Number.isInteger(value) && value > 0 ? value : null);

/** The pack's lines with what is owed done to them: the load, the hands and the bags as they will be. */
export function packWith(lines: readonly InventoryLine[], owed: readonly OwedGroup[], itemOf: ItemOf, on: { campaignId: string; actorId: string }): InventoryLine[] {
  let now = [...lines];
  const change = (id: string, patch: Partial<InventoryLine>) => (now = now.map((l) => (l.id === id ? { ...l, ...patch } : l)));
  for (const group of owed) {
    for (const step of group.steps) {
      if (step.kind === 'add') {
        const found = itemOf(step.ref);
        if (!found || now.some((l) => l.id === step.id)) continue;
        now.push({
          ...found.item,
          id: step.id,
          details: found.data,
          sourcePackId: null,
          sourceEntryId: step.ref.startsWith('=') ? null : step.ref,
          chargesLeft: null,
          chargesHidden: group.hidden === true,
          chargesUsed: 0,
          spentShown: false,
          pinned: false,
          atHandHidden: false,
          approval: 'approved',
          perUnits: whole(found.data.bundle) ?? 1,
          version: 0,
          baseArmourId: group.base ?? null,
          campaignId: on.campaignId,
          actorId: on.actorId,
          locationId: null,
          qty: step.qty,
          containerLineId: step.place === 'bag' ? (group.bag ?? null) : null,
          equipped: step.place === 'on',
          howGot: group.cost === undefined ? 'found' : 'bought',
          cost: group.cost ?? '',
          notes: group.note ?? '',
        });
      } else if (step.kind === 'off') change(step.line, { equipped: false });
      else {
        const line = now.find((l) => l.id === step.line);
        if (!line) continue;
        if (step.kind === 'more') change(line.id, { qty: line.qty + step.qty });
        else if (step.kind === 'hold') {
          const seen = withHandsKept(now, step.hands);
          const away = equipPlan(seen.find((l) => l.id === line.id) ?? line, seen, step.first, step.replace).putAway.map((l) => l.id);
          now = now.map((l) => (l.id === line.id ? { ...l, equipped: true, containerLineId: null } : away.includes(l.id) ? { ...l, equipped: false } : l));
        } else if (step.qty >= line.qty) now = now.filter((l) => l.id !== line.id);
        else change(line.id, { qty: line.qty - step.qty });
      }
    }
  }
  return now;
}
