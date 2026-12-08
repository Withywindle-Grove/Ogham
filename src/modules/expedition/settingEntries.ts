// An entry of the setting named from a place, a person or a find (07 ZS-T9, G-277; spec encounter-loop-b, EB1, #798):
// a place's `contents` line, a person (`npcs`) and a treasure line may name a stat block or an item of a pack the
// adventure requires, as `statBlockRef` / `itemRef` written "<meta.id>:<id>" (07 §13), beside the same-pack
// `statBlockId` / `itemId`; a `contents` line may carry its own `hp`. The one reader of those fields: the GM's screens
// (EB5) and anything else that names such an entry read it here, as a table row's `statBlockRef` (rowLinks.ts) and a
// shop line's `itemRef` (packShops.ts) are read. Pure. The GM's alone: these entries are the GM's kinds.
import { resolveReplaced } from '../library/stack.ts';

/** The kinds a line may name here. */
export type SettingKind = 'statBlock' | 'item';

/** What a line names: the entry's kind and bare id, and the pack it names by its `meta.id` (null: the line's own pack). */
export interface SettingRef {
  kind: SettingKind;
  id: string;
  pack: string | null;
}

/** The fields each kind is named by: another pack's ref first, then the same-pack id. */
const FIELDS: Record<SettingKind, { ref: string; own: string }> = { statBlock: { ref: 'statBlockRef', own: 'statBlockId' }, item: { ref: 'itemRef', own: 'itemId' } };

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const words = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');

/**
 * The entry a contents line, a person or a treasure line names of `kind`: its `statBlockRef` / `itemRef`
 * ("<meta.id>:<id>"; one with no colon is a bare id of any attached pack), else its `statBlockId` / `itemId` (its own
 * pack). Null when it names none.
 */
export function settingRefOf(line: unknown, kind: SettingKind): SettingRef | null {
  if (!isObject(line)) return null;
  const { ref, own } = FIELDS[kind];
  const written = words(line[ref]);
  if (written) {
    const at = written.indexOf(':');
    if (at < 0) return { kind, id: written, pack: null };
    const id = written.slice(at + 1).trim();
    const pack = written.slice(0, at).trim();
    return id && pack ? { kind, id, pack } : null;
  }
  const id = words(line[own]);
  return id ? { kind, id, pack: null } : null;
}

/** An attached pack: its id in the campaign and the `meta.id` a ref names it by. */
export interface SettingPack {
  packId: string;
  refId?: string | null;
}

/** A campaign entry as found here: its pack, kind and id, and its data (for an old id another entry `replaces`). */
export interface SettingEntry {
  packId: string;
  kind: string;
  packEntryId: string;
  data?: unknown;
}

/**
 * The campaign entry a line names (EB1), or null. A ref naming a pack by its `meta.id` is found only in an attached pack
 * with that id (a pack not attached: nothing, so no row shows); a bare id is found in `home` (the line's own pack, the
 * place's or the person's) first, then in `packs`' order. In each, the entry's own id first, else the one whose
 * `replaces` names it (A-D12, `resolveReplaced`).
 */
export function settingEntryOf<E extends SettingEntry>(ref: SettingRef | null, packs: readonly SettingPack[], entries: readonly E[], home: string | null): E | null {
  if (!ref) return null;
  const order = ref.pack !== null ? packs.filter((p) => words(p.refId) === ref.pack).map((p) => p.packId) : [...(home ? [home] : []), ...packs.map((p) => p.packId).filter((p) => p !== home)];
  for (const packId of order) {
    const pool = entries.filter((e) => e.packId === packId && e.kind === ref.kind);
    const found = resolveReplaced(
      pool.map((entry) => ({ entry, kind: entry.kind, packEntryId: entry.packEntryId, data: isObject(entry.data) ? entry.data : {} })),
      ref.kind,
      ref.id,
    );
    if (found) return found.entry;
  }
  return null;
}

/** A contents line's own hit points (07 ZS-T9): a whole number from 0; null when it gives none, or none the app can read. */
export function contentsHpOf(line: unknown): number | null {
  if (!isObject(line)) return null;
  const hp = line.hp;
  return typeof hp === 'number' && Number.isInteger(hp) && hp >= 0 ? hp : null;
}
