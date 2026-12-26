// The new Pack tab as data (docs/specs/pack-tab.md, PKT4; #1873; page 100, 100-P1, P3, P4): the places at the left (Worn
// and in hand, Carried loose, then Gear in armour mode and what is not carried) and one box for each container at the
// right, everything by name. A pinned thing and a tiny thing stand in their place. No words: the screen holds them.
import type { EncumbranceMode } from '../../core/campaignSettings.ts';
import type { EncumbranceRules } from './encumbrance.ts';
import type { InventoryLine } from './inventory.ts';
import { byName, carrierLimit, firing, firingWeapons, inside, otherGroups, weightOf, within, type PackTabRow } from './packTabView.ts';
import { carrierLines, groupPack, heldIn, isContainer, typeHidden } from './packView.ts';

/** `category`: of a group that is not carried ('' when its type is hidden from who looks, `HIDDEN_TYPE`). `weight`: its rows' together; 0 for none. */
export interface PackPlace {
  kind: 'worn' | 'loose' | 'gear' | 'other';
  category: string | null;
  rows: PackTabRow[];
  weight: number;
}

export interface PackBag {
  container: InventoryLine;
  rows: PackTabRow[];
  /** What it holds of its most, uncut; in things when it counts things (a quiver). Null without a most. */
  holds: { held: number; of: number } | null;
  /** Its weight with all in it. */
  weight: number;
}

/** What a container holds of its most, from its carrier's lines (`PackBag.holds`). */
export function bagHolds(container: InventoryLine, lines: readonly InventoryLine[], mode: EncumbranceMode): PackBag['holds'] {
  const count = carrierLimit(container)?.count ?? null;
  return count !== null ? { held: inside(container, lines).reduce((sum, l) => sum + l.qty, 0), of: count } : heldIn(container, lines, mode);
}

export interface PackPlaces {
  left: PackPlace[];
  bags: PackBag[];
}

export function packPlaces({
  lines,
  carrierId,
  mode,
  rules,
  gm = false,
}: {
  /** The pack's lines (the character's, or the campaign's: only the carrier's are read). */
  lines: readonly InventoryLine[];
  carrierId: string;
  mode: EncumbranceMode;
  rules: EncumbranceRules;
  /** The GM's own view; left out, a type hidden from a player gives no heading (hard rule 5). */
  gm?: boolean;
}): PackPlaces {
  const own = lines.filter((l) => l.actorId === carrierId && l.approval === 'approved');
  const carried = carrierLines(own, carrierId, rules);
  const rowsOf = (some: readonly InventoryLine[]) => some.map((line) => ({ line, weight: weightOf([line], rules, mode) })).sort(byName);
  const groups = groupPack(own, mode, rules);
  const inGroup = (key: string) => (groups.find((g) => g.key === key)?.lines ?? []).filter((l) => !isContainer(l));
  const place = (kind: PackPlace['kind'], rows: PackTabRow[], category: string | null = null): PackPlace => ({ kind, category, rows, weight: rows.reduce((sum, r) => sum + r.weight, 0) });

  // A thing that waits for the GM (from before #1825) counts for nothing yet: a row in Carried loose, with no weight.
  const waiting = lines.filter((l) => l.actorId === carrierId && l.approval === 'pending').map((line) => ({ line, weight: 0 }));
  const gear = rowsOf(inGroup('gear'));
  const others = otherGroups(groups, (l) => typeHidden(l, gm), rowsOf).flatMap((g) => (g.kind === 'other' ? [place('other', g.rows, g.category)] : []));

  const weapons = firingWeapons(own);
  return {
    left: [place('worn', rowsOf(inGroup('worn'))), place('loose', [...rowsOf(inGroup('carried')), ...waiting].sort(byName)), ...(gear.length > 0 ? [place('gear', gear)] : []), ...others],
    bags: rowsOf(carried.filter(isContainer)).map(({ line: container }) => ({
      container,
      rows: rowsOf(inGroup(container.id)).map((r) => ({ ...r, ...firing(r.line, weapons, own, carrierId) })),
      holds: bagHolds(container, carried, mode),
      weight: weightOf([container, ...within(container, carried)], rules, mode),
    })),
  };
}
