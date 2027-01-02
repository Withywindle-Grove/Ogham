// What the GM's dungeon map holds of a plan before a read has it, and where a sent line starts (DungeonMap.tsx).
import type { Square } from '../modules/expedition/dungeonMaps.ts';
import type { GroupPlan } from '../modules/expedition/groupPlans.ts';

export const same = (a: Square | undefined, b: Square | undefined) => !!a && !!b && a[0] === b[0] && a[1] === b[1];

/** A sent line from the group's marker, which the line itself may leave out. */
export const startOf = (path: readonly Square[], marker: Square | undefined): readonly Square[] => (marker && !same(path[0], marker) ? [marker, ...path] : path);

/** A plan this device has just drawn or cleared, shown until the read of round `until` has it (null: still saving). */
export interface Ahead {
  group: number;
  plan: GroupPlan | null;
  until: number | null;
}
