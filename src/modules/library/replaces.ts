// Entry `replaces: [old ids]` (F4, sp-16, design/rulings/loop7-supplement-packs-2026-11-30.md; spec supplement-format,
// ticket #305): any entry may list the ids it had before. The reader keeps the list on the entry as written; this file
// gives the map from each old id to its new entry, for spec B's Update (carrying characters over), and the refusals
// that keep a rename unambiguous (story 19): an old id still in the pack, the entry's own id, an id two entries both
// claim. An old id belongs to its kind, as an entry id does (07: unique among the pack's entries of the same kind).
// A lookup by id that fails reads it through `resolveReplaced` (stack.ts; spec setting-format A-D12, ticket #364). Pure.
import { ID } from './entryId.ts';
import { PACK_PARTS, type PackEntry } from './packFile.ts';

/** A group read as an entry for the refusals (its `replaces`, 07 "groups[].replaces"). */
const GROUP = 'group';
// The file part of a kind, read when a message is built, never while the file loads: packFile.ts reaches this file
// through the groups' reader (supplementGroups.ts → stack.ts), so PACK_PARTS isn't there yet at load time.
const partOfKind = (kind: string): string => Object.entries(PACK_PARTS).find(([, k]) => k === kind)?.[0] ?? (kind === GROUP ? 'groups' : kind);
const where = (entry: AnyEntry) => `${partOfKind(entry.kind)}: "${entry.packEntryId}"`;

/** An entry as any reader holds it (a reader's own entry type may name its kind as plain text, and may carry no name). */
type AnyEntry = Omit<PackEntry, 'kind' | 'name'> & { kind: string };

interface Claim<T extends AnyEntry = PackEntry> {
  entry: T;
  oldId: string;
}

/** Every entry's well-formed claims and the refusals, in the pack's order. */
function read<T extends AnyEntry>(entries: readonly T[]): { claims: Claim<T>[]; errors: string[]; refused: Set<string> } {
  const present = new Set(entries.map((e) => `${e.kind}/${e.packEntryId}`));
  const claims: Claim<T>[] = [];
  const errors: string[] = [];
  for (const entry of entries) {
    const list = entry.data.replaces;
    if (list === undefined) continue;
    if (!Array.isArray(list)) {
      errors.push(`${where(entry)}: replaces should be a list of old ids, like ["<old id>"].`);
      continue;
    }
    list.forEach((raw, i) => {
      const oldId = typeof raw === 'string' ? raw.trim() : '';
      if (!ID.test(oldId)) errors.push(`${where(entry)}: replaces entry ${i + 1} should be an old id (lowercase letters, digits and dashes).`);
      else if (oldId === entry.packEntryId) errors.push(`${where(entry)}: replaces names its own id; an entry can't replace itself.`);
      else if (present.has(`${entry.kind}/${oldId}`)) errors.push(`${where(entry)}: replaces names "${oldId}", which is still in this pack; an old id must be gone, or the rename is ambiguous.`);
      else if (!claims.some((c) => c.entry === entry && c.oldId === oldId)) claims.push({ entry, oldId });
    });
  }
  // An old id two entries of one kind both claim goes to neither.
  const refused = new Set<string>();
  const byKey = new Map<string, T[]>();
  for (const { entry, oldId } of claims) byKey.set(`${entry.kind}/${oldId}`, [...(byKey.get(`${entry.kind}/${oldId}`) ?? []), entry]);
  for (const [key, claimants] of byKey) {
    if (claimants.length < 2) continue;
    refused.add(key);
    const oldId = key.slice(key.indexOf('/') + 1);
    const names = claimants.map((e) => `"${e.packEntryId}"`);
    errors.push(`${partOfKind(claimants[0]!.kind)}: "${oldId}" is claimed by both ${names.slice(0, -1).join(', ')} and ${names[names.length - 1]} in replaces; an old id may go to one entry only.`);
  }
  return { claims, errors, refused };
}

/**
 * Each old id to the entry that replaces it, keyed "<kind>/<old id>" (an old id belongs to its kind). A refused claim
 * (story 19) is left out, so a rename the checker refuses never moves anything.
 */
export function replacedBy<T extends AnyEntry>(entries: readonly T[]): Map<string, T> {
  const { claims, refused } = read(entries);
  const map = new Map<string, T>();
  for (const { entry, oldId } of claims) if (!refused.has(`${entry.kind}/${oldId}`)) map.set(`${entry.kind}/${oldId}`, entry);
  return map;
}

/** The refusals of a pack's entry `replaces` (story 19), for pack:check: each an error, the rename left out. */
export function replacesErrors(entries: readonly PackEntry[]): string[] {
  return read(entries).errors;
}

/**
 * The refusals of the pack's groups' `replaces` (07: a pick-many group may carry it the same way; review of spec
 * setting-format, finding 4), for pack:check: the same as an entry's, a group read as an entry of its own kind. A group
 * with no valid id is the groups' reader's note, so it is passed over here.
 */
export function groupReplacesErrors(groups: unknown): string[] {
  if (!Array.isArray(groups)) return [];
  const asEntries = groups.flatMap((raw: unknown) => {
    if (typeof raw !== 'object' || raw === null || !('id' in raw) || typeof raw.id !== 'string' || !ID.test(raw.id.trim())) return [];
    return [{ kind: GROUP, packEntryId: raw.id.trim(), data: 'replaces' in raw ? { replaces: raw.replaces } : {} }];
  });
  return read(asEntries).errors;
}
