// Where a pack's `parts` and `groups` lists are stored (review R2 of spec A, docs/specs/supplement-format.md): in the
// pack's extra_meta under two keys of the app's own, as `meta.prefers` and `meta.credits` are, so no column is added.
// The import writes them (library.ts toArgs), a file's own meta never holds them (the reader leaves them out, with a
// note), "About this file" skips them, and an export writes them back at the file's top level (exportPack.ts). Pure.
import { readGroups, type SupplementGroup } from './supplementGroups.ts';
import { readParts, type SupplementPart } from './supplementParts.ts';

export const STORED_PARTS = '$parts';
export const STORED_GROUPS = '$groups';
export const STORED_DOWNTIME = '$downtime';
export const STORED_LISTS: readonly string[] = [STORED_PARTS, STORED_GROUPS, STORED_DOWNTIME];

const recordOf = (extraMeta: unknown): Record<string, unknown> =>
  extraMeta && typeof extraMeta === 'object' && !Array.isArray(extraMeta) ? (extraMeta as Record<string, unknown>) : {};

/** A stored pack's parts (sp-8), read again from its extra_meta; undefined for a pack stored without a `parts` list. */
export function storedParts(extraMeta: unknown): SupplementPart[] | undefined {
  const value = recordOf(extraMeta)[STORED_PARTS];
  return value === undefined ? undefined : readParts(value).parts;
}

/** A stored pack's groups (sp-10, sp-11), read again from its extra_meta; undefined for a pack stored without a `groups` list. */
export function storedGroups(extraMeta: unknown): SupplementGroup[] | undefined {
  const value = recordOf(extraMeta)[STORED_GROUPS];
  return value === undefined ? undefined : readGroups(value).groups;
}

/** A stored pack's `downtime` section (07, Downtime; packDowntime.ts); undefined for a pack stored without one. */
export function storedDowntime(extraMeta: unknown): Record<string, unknown> | undefined {
  const value = recordOf(extraMeta)[STORED_DOWNTIME];
  return value === undefined ? undefined : recordOf(value);
}

/** The pack's extra meta as stored: what the file said about itself, and its parts, groups and downtime when it has them. */
export function withStoredLists(extra: Record<string, unknown>, lists: { parts?: readonly SupplementPart[]; groups?: readonly SupplementGroup[]; downtime?: Record<string, unknown> }): Record<string, unknown> {
  return { ...extra, ...(lists.parts ? { [STORED_PARTS]: lists.parts } : {}), ...(lists.groups ? { [STORED_GROUPS]: lists.groups } : {}), ...(lists.downtime ? { [STORED_DOWNTIME]: lists.downtime } : {}) };
}
