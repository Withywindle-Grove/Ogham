// The Party Stash as data (docs/specs/pack-tab.md, PKT9; #1881; page 100, 100-P16): the loose things, then one box for each
// container, everything by name; and the campaign's lines as a take leaves them. No words: the screen holds them.
import type { EncumbranceMode } from '../../core/campaignSettings.ts';
import type { EncumbranceRules } from './encumbrance.ts';
import type { InventoryLine, NamedCarrier } from './inventory.ts';
import { bagHolds, type PackBag } from './packPlaces.ts';
import { byName, weightOf, within, type PackTabRow } from './packTabView.ts';
import { isContainer } from './packView.ts';

export interface StashPlaces {
  loose: PackTabRow[];
  bags: PackBag[];
}

/** `lines`: the campaign's, or the stash's alone; only the stash's are read. */
export function stashPlaces({ lines, locationId, mode, rules }: { lines: readonly InventoryLine[]; locationId: string; mode: EncumbranceMode; rules: EncumbranceRules }): StashPlaces {
  const own = lines.filter((l) => l.locationId === locationId && l.approval !== 'pending');
  const rowsOf = (some: readonly InventoryLine[]) => some.map((line) => ({ line, weight: weightOf([line], rules, mode) })).sort(byName);
  const boxes = own.filter(isContainer);
  const boxed = new Set(boxes.map((b) => b.id));
  const things = own.filter((l) => !isContainer(l));
  return {
    // A thing whose container is not here any more stands loose: nothing in the stash goes unseen.
    loose: rowsOf(things.filter((l) => l.containerLineId === null || !boxed.has(l.containerLineId))),
    bags: rowsOf(boxes).map(({ line: container }) => ({
      container,
      rows: rowsOf(things.filter((l) => l.containerLineId === container.id)),
      holds: bagHolds(container, own, mode),
      weight: weightOf([container, ...within(container, own)], rules, mode),
    })),
  };
}

/** The lines as a take leaves them: this many of the thing on the taker, loose; a whole container with all in it. */
export function afterTake(lines: readonly InventoryLine[], lineId: string, qty: number, taker: Pick<NamedCarrier, 'actorId' | 'locationId'>): InventoryLine[] {
  const line = lines.find((l) => l.id === lineId);
  if (!line || qty < 1) return [...lines];
  const theirs = { actorId: taker.actorId, locationId: taker.locationId, equipped: false };
  if (qty < line.qty) return [...lines.map((l) => (l === line ? { ...l, qty: l.qty - qty } : l)), { ...line, ...theirs, id: `${line.id}:taken`, qty, containerLineId: null }];
  const goes = new Set(within(line, lines).map((l) => l.id));
  return lines.map((l) => (l === line ? { ...l, ...theirs, containerLineId: null } : goes.has(l.id) ? { ...l, ...theirs } : l));
}
