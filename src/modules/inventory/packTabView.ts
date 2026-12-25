// The Pack tab as data (spec pack-tab-lists-and-rules, The readers; page 85, frame 85-A1; LR-1, #1022): one pure reader
// gives the groups in order (At hand, Worn and in hand, Carried loose, each container as its own box, the quiver, Tiny
// things), each sorted by the chosen head, and the tiles' values. It composes the built readers (`groupPack`,
// `readCarried`, `roomLeft`, `atHandLines`, `isTiny`, `carriedLoad`, `bagFill`) and repeats none of them. No words: the
// screens hold them.
import type { EncumbranceMode } from '../../core/campaignSettings.ts';
import type { ChargeRules } from './charges.ts';
import { bagFill, carriedLoad, loadMovement, movementUnit, toLoadLine, type BagFill, type CarriedLoad, type EncumbranceRules } from './encumbrance.ts';
import type { InventoryLine } from './inventory.ts';
import { atHandLines, carrierLines, groupPack, heldIn, isContainer, isTiny, roomLeft, shownName, typeHidden } from './packView.ts';
import type { ScoreRecord } from '../characters/scores.ts';
import { characterLoad, readCarried } from './carriedReading.ts';
import type { TreasureSwitch } from './treasureSwitch.ts';
import { drawnLines, modeState, weaponModesOf, type WeaponModes } from './weaponModes.ts';

/** The column head chosen (F-021, B3): by name A to Z, or by weight heaviest first; `reversed` turns the order round. */
export interface PackSort {
  by: 'name' | 'weight';
  reversed: boolean;
}

/** One row: the line and its weight in the mode's unit (a stack's whole weight; "small" and none as 0). */
export interface PackTabRow {
  line: InventoryLine;
  weight: number;
  /** In the quiver: the kind the weapon fires now (pt-29, "In use ✓"). */
  inUse?: boolean;
  /** In the quiver: the weapon and mode a tap makes fire this kind instead (the built Quiver, `setWeaponMode`). */
  fires?: { weaponLineId: string; modeId: string };
}

/** A folded group's one line (pt-13): how many things, and the first names in the order it shows them. */
export interface FoldSummary {
  count: number;
  first: InventoryLine[];
}

/** A carrier limited by count and kind (G-280; 07 ZS-T13): `capacityCount` and `holds`, null where it doesn't say. */
export interface CarrierLimit {
  count: number | null;
  holds: string[] | null;
}

export type PackTabGroup =
  | { kind: 'atHand' | 'worn' | 'loose' | 'gear'; rows: PackTabRow[] }
  /** A thing kept apart, one group per category; `category` is '' for the things whose type is hidden from who looks (`HIDDEN_TYPE`). */
  | { kind: 'other'; category: string; rows: PackTabRow[] }
  | { kind: 'tiny'; rows: PackTabRow[]; fold: FoldSummary }
  | {
      kind: 'box';
      container: InventoryLine;
      rows: PackTabRow[];
      /** Its weight with all in it (B4). */
      weight: number;
      /** What it holds of its most, uncut ("Holds 450 of 400"), as its sheet reads it (`heldIn`); null without a most. */
      room: { held: number; of: number } | null;
      /** A bag that weighs by how full it is (eq-5), else null. */
      fill: BagFill | null;
      fold: FoldSummary;
    }
  | { kind: 'quiver'; container: InventoryLine; rows: PackTabRow[]; weight: number; limit: CarrierLimit; held: number; fold: FoldSummary };

export interface PackTabView {
  groups: PackTabGroup[];
  /** The foot's count: everything carried, a stack counting each of its things. */
  count: number;
  tiles: {
    load: CarriedLoad;
    /** The band's movement as a turn and a round figure (spec 10c, A turn and a round); null when it gives no figure. */
    move: TurnAndRound | null;
    /** The three heaviest things, a container with all in it as one (B4), ties by name; nothing weightless. */
    heaviest: PackTabRow[];
    /** What waits for the GM (a one-off not yet approved): how many, and the first by name. */
    waiting: { count: number; first: InventoryLine | null };
    /** The Party stash's count, when its lines are given. */
    stash: { things: number } | null;
  };
}

export interface PackTabInput {
  /** The pack's lines (the character's, or the campaign's: only the carrier's are read). */
  lines: readonly InventoryLine[];
  carrierId: string;
  mode: EncumbranceMode;
  rules: EncumbranceRules;
  charges: ChargeRules;
  tinyCategories: ReadonlySet<string>;
  treasureSwitch: TreasureSwitch;
  sort: PackSort;
  stashLines?: readonly InventoryLine[];
  /** The carrier's own coin (FB-11), counted in the load one weight a coin; null when none is read. Never the stash's. */
  purse: Readonly<Record<string, number>> | null;
  /** What holds the carrier's scores, for the score that moves the limit (#1872); null when none is read. */
  scores: ScoreRecord | null;
  /**
   * The GM's own view (not the GM's view as the player). Left out, the list is a player's: an untold magic thing kept
   * apart is not grouped under its category's name (`typeHidden`; delta review of PR 1060, finding 1; hard rule 5).
   */
  gm?: boolean;
}

/** The "Other" group's category for things whose type is hidden from who looks: one group, headed by a plain word. */
export const HIDDEN_TYPE = '';

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

/** A container's count and kinds (G-280), or null when it gives neither in a form the app reads. */
export function carrierLimit(container: InventoryLine): CarrierLimit | null {
  const block = isObject(container.details.container) ? container.details.container : null;
  const raw = block?.capacityCount;
  const count = typeof raw === 'number' && Number.isInteger(raw) && raw > 0 ? raw : null;
  const holds = Array.isArray(block?.holds) ? block.holds.filter((h): h is string => typeof h === 'string' && h.trim() !== '') : [];
  return count === null && holds.length === 0 ? null : { count, holds: holds.length > 0 ? holds : null };
}

/** What is directly in a container (not worn or held). */
export const inside = (container: InventoryLine, lines: readonly InventoryLine[]) => lines.filter((l) => l.containerLineId === container.id && !l.equipped);

/** Everything in a container at any depth (a bag in a bag), for its weight with all in it. */
export function within(container: InventoryLine, lines: readonly InventoryLine[]): InventoryLine[] {
  const found: InventoryLine[] = [];
  const seen = new Set([container.id]);
  for (let layer = inside(container, lines); layer.length > 0; ) {
    const fresh = layer.filter((l) => !seen.has(l.id));
    fresh.forEach((l) => seen.add(l.id));
    found.push(...fresh);
    layer = fresh.flatMap((l) => inside(l, lines));
  }
  return found;
}

/** A thing a container may take (`cannotTake`): a line already carried, or one about to be added (Add item, F1). */
/** A thing as `cannotTake` weighs it; `perUnits`, how many its weight is for (a bundle's, 07), is 1 when left out. */
export type TakenThing = Pick<InventoryLine, 'id' | 'name' | 'category' | 'qty' | 'weightCoin' | 'slots' | 'stack' | 'containerLineId' | 'equipped' | 'details'> &
  Partial<Pick<InventoryLine, 'perUnits'>>;

/**
 * What some lines weigh together in the mode's unit, as the load counts them (`carriedLoad`), without the small-gear lump:
 * a thing alone is its own weight ("small" is 0), a container with all in it is the container's share of the load.
 */
export function weightOf(lines: readonly TakenThing[], rules: EncumbranceRules, mode: EncumbranceMode): number {
  const noLump: EncumbranceRules = rules.coin ? { ...rules, coin: { ...rules.coin, miscGearCoin: 0 } } : rules;
  const load = carriedLoad(lines.map(toLoadLine), noLump, mode, { armour: 'none' });
  return load.mode === 'none' ? 0 : load.load;
}

/**
 * Why a container cannot take a thing (G-280; Move to's "cannot take it", pt-8), or null when it can: `kind` when its
 * `holds` leaves the thing's category out, `full` when the thing would pass its `capacityCount` or its weight room
 * (`roomLeft`). The thing itself, if already in it, is not counted against it. Move to and Add item both read it (F1).
 */
export function cannotTake(container: InventoryLine, line: TakenThing, lines: readonly InventoryLine[], mode: EncumbranceMode, rules?: EncumbranceRules): 'kind' | 'full' | null {
  const others = lines.filter((l) => l.id !== line.id);
  const limit = carrierLimit(container);
  if (limit?.holds && !limit.holds.includes(line.category)) return 'kind';
  if (limit?.count != null && inside(container, others).reduce((sum, l) => sum + l.qty, 0) + line.qty > limit.count) return 'full';
  const room = roomLeft(container, others, mode);
  if (room && weightOf([line], rules ?? NO_RULES, mode) > room.left) return 'full';
  return null;
}

// Plain weights only (no lump, no tiers): what `cannotTake` weighs a thing by when no rules are given.
const NO_RULES: EncumbranceRules = {
  mode: null,
  armour: null,
  coin: { maxLoadCoin: null, tiers: [], overMax: '', miscGearCoin: 0, miscGearCategories: [] },
  slot: { baseSlots: null, tiers: [], overMax: '' },
  treasureWeights: {},
  containers: 'hold-only',
  separateCategories: [],
};

/** A band's movement as figures (spec 10c): the turn figure, the round figure in brackets (or none), and the unit. */
export interface TurnAndRound {
  turn: number;
  round: number | null;
  unit: string;
}

/**
 * A band's movement text split into its turn and round figures ("120’ (40’)" → 120 and 40; "120 ft" → 120 and none), the
 * unit read as `speedUnitOf` reads it, a prime mark (’ or ′) read as "ft". Null for text with no figure.
 */
export function turnAndRound(movement: string | null | undefined): TurnAndRound | null {
  const found = movement?.match(/^\D*?(\d{1,3}(?:,\d{3})+|\d+)\s*([’′])?/u);
  if (!movement || !found?.[1]) return null;
  const round = movement.slice(found[0].length).match(/\(\D*?(\d+)/);
  return { turn: Number(found[1].replace(/,/g, '')), round: round ? Number(round[1]) : null, unit: found[2] ? 'ft' : movementUnit(movement) };
}

export const byName = (a: PackTabRow, b: PackTabRow) =>
  shownName(a.line.name).localeCompare(shownName(b.line.name), undefined, { sensitivity: 'base' }) || a.line.id.localeCompare(b.line.id);

function sorter(sort: PackSort): (a: PackTabRow, b: PackTabRow) => number {
  const natural = sort.by === 'weight' ? (a: PackTabRow, b: PackTabRow) => b.weight - a.weight || byName(a, b) : byName;
  return sort.reversed ? (a, b) => natural(b, a) : natural;
}

const foldOf = (rows: readonly PackTabRow[]): FoldSummary => ({ count: rows.length, first: rows.slice(0, 3).map((r) => r.line) });

/** The weapons that fire from a quiver or pouch, held ones first: each with its modes. */
export function firingWeapons(lines: readonly InventoryLine[]): { weapon: InventoryLine; modes: WeaponModes }[] {
  return lines
    .flatMap((weapon) => {
      const modes = weaponModesOf(weapon.details);
      return modes && (modes.button === 'quiver' || modes.button === 'pouch') ? [{ weapon, modes }] : [];
    })
    .sort((a, b) => Number(b.weapon.equipped) - Number(a.weapon.equipped));
}

/** A quiver row's In use, or the mode that would fire it (pt-29; the built Quiver, `modeState`, `drawnLines`). */
export function firing(line: InventoryLine, weapons: ReturnType<typeof firingWeapons>, lines: readonly InventoryLine[], carrierId: string): Pick<PackTabRow, 'inUse' | 'fires'> {
  for (const { weapon, modes } of weapons) {
    const state = modeState(modes, weapon.modeId ?? null, lines, carrierId);
    if (state.engaged && state.mode && drawnLines(state.mode, modes, lines, carrierId).some((l) => l.id === line.id)) return { inUse: true };
    const other = modes.list.find((m) => m !== state.mode && drawnLines(m, modes, lines, carrierId).some((l) => l.id === line.id));
    if (other) return { inUse: false, fires: { weaponLineId: weapon.id, modeId: other.id } };
  }
  return {};
}

/**
 * The "Other" groups, one per category, in `groupPack`'s order; a thing whose type is hidden from who looks leaves its
 * category's group for one last group (`HIDDEN_TYPE`), so neither the heading nor the grouping says its category.
 */
export function otherGroups(
  groups: ReturnType<typeof groupPack>,
  hidden: (line: InventoryLine) => boolean,
  rowsOf: (lines: readonly InventoryLine[]) => PackTabRow[],
): PackTabGroup[] {
  const apart = groups.filter((g) => g.other);
  const shown = apart.map((g): PackTabGroup => ({ kind: 'other', category: g.key.slice('other:'.length), rows: rowsOf(g.lines.filter((l) => !hidden(l))) }));
  const untold = rowsOf(apart.flatMap((g) => g.lines.filter(hidden)));
  return [...shown.filter((g) => g.rows.length > 0), ...(untold.length > 0 ? [{ kind: 'other' as const, category: HIDDEN_TYPE, rows: untold }] : [])];
}

/** The Pack tab as data (85-A1): the groups in order, each sorted by the chosen head, and the tiles' values. */
export function packTabView(input: PackTabInput): PackTabView {
  const { carrierId, mode, rules, charges, tinyCategories, sort } = input;
  // The carrier's approved lines, things kept apart included (the "Other" groups); `carried` leaves those out.
  const own = input.lines.filter((l) => l.actorId === carrierId && l.approval === 'approved');
  const carried = carrierLines(own, carrierId, rules);
  const order = sorter(sort);
  const rowOf = (line: InventoryLine): PackTabRow => ({ line, weight: weightOf([line], rules, mode) });
  const rowsOf = (lines: readonly InventoryLine[]) => lines.map(rowOf).sort(order);

  // A pinned thing with an action is At hand only; a tiny thing is in Tiny things only; a container is its box, not a row.
  const atHand = atHandLines(carried, charges).filter((l) => l.pinned);
  const tiny = carried.filter((l) => isTiny(l, tinyCategories) && !isContainer(l));
  const containers = carried.filter(isContainer).sort((a, b) => byName(rowOf(a), rowOf(b)));
  const elsewhere = new Set([...atHand, ...tiny, ...containers].map((l) => l.id));
  const groups = groupPack(own, mode, rules);
  const groupRows = (key: string) => rowsOf((groups.find((g) => g.key === key)?.lines ?? []).filter((l) => !elsewhere.has(l.id)));

  const weapons = firingWeapons(own);
  const boxes = containers.map((container): PackTabGroup => {
    const rows = groupRows(container.id);
    const weight = weightOf([container, ...within(container, carried)], rules, mode);
    const limit = carrierLimit(container);
    if (limit) {
      const fired = rows.map((r) => ({ ...r, ...firing(r.line, weapons, own, carrierId) }));
      const held = inside(container, carried).reduce((sum, l) => sum + l.qty, 0);
      return { kind: 'quiver', container, rows: fired, weight, limit, held, fold: foldOf(fired) };
    }
    const bag = toLoadLine(container);
    const fill = mode === 'coin' || mode === 'slot' ? bagFill(bag, [bag, ...carried.filter((l) => l.id !== container.id).map(toLoadLine)], mode) : null;
    return { kind: 'box', container, rows, weight, room: heldIn(container, carried, mode), fill, fold: foldOf(rows) };
  });

  const tinyRows = rowsOf(tiny);
  const listed: PackTabGroup[] = [
    { kind: 'atHand', rows: rowsOf(atHand) },
    { kind: 'worn', rows: groupRows('worn') },
    { kind: 'loose', rows: groupRows('carried') },
    ...boxes.filter((b) => b.kind === 'box'),
    ...boxes.filter((b) => b.kind === 'quiver'),
    { kind: 'gear', rows: groupRows('gear') },
    { kind: 'tiny', rows: tinyRows, fold: foldOf(tinyRows) },
    ...otherGroups(groups, (l) => typeHidden(l, input.gm ?? false), rowsOf),
  ];

  // Heaviest (B4): each thing not inside a container, a container weighed with all in it.
  const ids = new Set(carried.map((l) => l.id));
  const topLevel = carried.filter((l) => l.equipped || l.containerLineId === null || !ids.has(l.containerLineId));
  const heaviest = topLevel
    .map((line) => ({ line, weight: weightOf(isContainer(line) ? [line, ...within(line, carried)] : [line], rules, mode) }))
    .filter((r) => r.weight > 0)
    .sort((a, b) => b.weight - a.weight || byName(a, b))
    .slice(0, 3);

  const { load } = readCarried({ campaign: characterLoad(rules, mode, carrierId, input.treasureSwitch), lines: own, carrierId, purse: input.purse, scores: input.scores });
  const waiting = input.lines.filter((l) => l.actorId === carrierId && l.approval === 'pending').map(rowOf).sort(byName);
  return {
    groups: listed.filter((g) => g.kind === 'box' || g.kind === 'quiver' || g.rows.length > 0),
    count: own.reduce((sum, l) => sum + l.qty, 0),
    tiles: {
      load,
      move: turnAndRound(loadMovement(load)),
      heaviest,
      waiting: { count: waiting.length, first: waiting[0]?.line ?? null },
      stash: input.stashLines ? { things: input.stashLines.length } : null,
    },
  };
}
