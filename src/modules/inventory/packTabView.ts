// What the Pack page's readers share (LR-1, #1022; `packPlaces`, `addItemTable`, `stashPlaces`): a carrier's limits, what
// is in it, what a thing weighs, whether a container can take it, and what a quiver's weapon fires. No words: the screens
// hold them.
import type { EncumbranceMode } from '../../core/campaignSettings.ts';
import { carriedLoad, movementUnit, toLoadLine, type EncumbranceRules } from './encumbrance.ts';
import type { InventoryLine } from './inventory.ts';
import { type groupPack, roomLeft, shownName } from './packView.ts';
import { drawnLines, modeState, weaponModesOf, type WeaponModes } from './weaponModes.ts';

/** One row: the line and its weight in the mode's unit (a stack's whole weight; "small" and none as 0). */
export interface PackTabRow {
  line: InventoryLine;
  weight: number;
  /** In the quiver: the kind the weapon fires now (pt-29, "In use ✓"). */
  inUse?: boolean;
  /** In the quiver: the weapon and mode a tap makes fire this kind instead (the built Quiver, `setWeaponMode`). */
  fires?: { weaponLineId: string; modeId: string };
}

/** A carrier limited by count and kind (G-280; 07 ZS-T13): `capacityCount` and `holds`, null where it doesn't say. */
export interface CarrierLimit {
  count: number | null;
  holds: string[] | null;
}

/** A thing kept apart, one group per category; `category` is '' for the things whose type is hidden from who looks (`HIDDEN_TYPE`). */
export interface OtherGroup {
  category: string;
  rows: PackTabRow[];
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

/** A thing as `cannotTake` weighs it; `perUnits`, how many its weight is for (a bundle's, 07), is 1 when left out. */
export type TakenThing = Pick<InventoryLine, 'id' | 'name' | 'category' | 'qty' | 'weightCoin' | 'slots' | 'stack' | 'containerLineId' | 'equipped' | 'details'> &
  Partial<Pick<InventoryLine, 'perUnits' | 'conditions'>>;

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
): OtherGroup[] {
  const apart = groups.filter((g) => g.other);
  const shown = apart.map((g): OtherGroup => ({ category: g.key.slice('other:'.length), rows: rowsOf(g.lines.filter((l) => !hidden(l))) }));
  const untold = rowsOf(apart.flatMap((g) => g.lines.filter(hidden)));
  return [...shown.filter((g) => g.rows.length > 0), ...(untold.length > 0 ? [{ category: HIDDEN_TYPE, rows: untold }] : [])];
}
