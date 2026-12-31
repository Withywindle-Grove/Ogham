// Where a pack's `parts` and `groups` lists, and its file's order of its optional rules (#462), are stored (review R2 of
// spec A, docs/specs/supplement-format.md): in the pack's extra_meta under keys of the app's own, as `meta.prefers` and
// `meta.credits` are, so no column is added. The import writes them (library.ts toArgs), a file's own meta never holds
// them (the reader leaves them out, with a note), "About this file" skips them, and an export writes the lists back at
// the file's top level and the rules in their order (exportPack.ts). Pure.
import { readGroups, type SupplementGroup } from './supplementGroups.ts';
import { readParts, type SupplementPart } from './supplementParts.ts';

export const STORED_PARTS = '$parts';
export const STORED_GROUPS = '$groups';
export const STORED_DOWNTIME = '$downtime';
/** The ids of the pack's optional rules in the file's order: no list of the file's own, but the order of its `options`. */
export const STORED_OPTION_ORDER = '$optionOrder';
export const STORED_LISTS: readonly string[] = [STORED_PARTS, STORED_GROUPS, STORED_DOWNTIME, STORED_OPTION_ORDER];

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

/** A stored pack's optional rules by id, in its file's order (#462); undefined for a pack stored without one. */
export function storedOptionOrder(extraMeta: unknown): string[] | undefined {
  const value = recordOf(extraMeta)[STORED_OPTION_ORDER];
  return Array.isArray(value) ? value.filter((id): id is string => typeof id === 'string') : undefined;
}

/** The ids of a file's optional rules, in its order (#462); undefined with fewer than two, which need none. */
export function optionOrderOf(entries: readonly { kind: string; packEntryId: string }[]): string[] | undefined {
  const ids = entries.flatMap((e) => (e.kind === 'option' ? [e.packEntryId] : []));
  return ids.length > 1 ? ids : undefined;
}

/**
 * Entries with the optional rules among them in the file's order (#462): the database gives entries back in no set
 * order. The rules share out the places they stood in; one the order does not name comes after those it names.
 */
export function inOptionOrder<Entry extends { kind: string; packEntryId: string }>(entries: readonly Entry[], order: readonly string[] | undefined): Entry[] {
  if (!order) return [...entries];
  const at = new Map(order.map((id, i) => [id, i]));
  const place = (entry: Entry) => at.get(entry.packEntryId) ?? order.length;
  const rules = entries.filter((e) => e.kind === 'option').sort((a, b) => place(a) - place(b));
  let next = 0;
  return entries.map((e) => (e.kind === 'option' ? (rules[next++] ?? e) : e));
}

/** The pack's extra meta as stored: what the file said about itself, and its parts, groups, downtime and rules' order when it has them. */
export function withStoredLists(extra: Record<string, unknown>, lists: { parts?: readonly SupplementPart[]; groups?: readonly SupplementGroup[]; downtime?: Record<string, unknown>; optionOrder?: readonly string[] }): Record<string, unknown> {
  return { ...extra, ...(lists.parts ? { [STORED_PARTS]: lists.parts } : {}), ...(lists.groups ? { [STORED_GROUPS]: lists.groups } : {}), ...(lists.downtime ? { [STORED_DOWNTIME]: lists.downtime } : {}), ...(lists.optionOrder ? { [STORED_OPTION_ORDER]: lists.optionOrder } : {}) };
}
