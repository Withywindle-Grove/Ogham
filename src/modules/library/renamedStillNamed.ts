// An id renamed by an entry's `replaces` that another pack still names (spec supplement-import, ticket #343; spec A's
// review, R8, ruled at sitting C 2026-12-01). replaces.ts checks a rename within its own pack only; in a stack, a
// supplement can rename an id another pack still uses, and nothing would say so. Here, for each pack's renames (the
// claims `replacedBy` keeps, so a refused rename says nothing), every other pack's entry whose data holds the old id,
// anywhere in it, as a whole value or as a pack's reference to it (`mire-zine:bog-lurker`): a table row's
// `statBlockIds`, a kit line's `itemId`, a `requires` list. An entry's own `id` and `replaces` are not names of it. No
// note while another pack still has an entry of that kind with the old id: the name still finds that one.
// The walk doesn't know what a value stands for: a value equal to the old id is named whatever its field. Notes only.
// Read by `pack:check --stack` (scripts/check-pack.mjs) and the import preview's "Good to know" (PackPreview). Pure.
import { PACK_PARTS, type PackEntry } from './packFile.ts';
import { replacedBy } from './replaces.ts';

/** A pack as the checker's stack and the preview's attached packs hold it: its name and its read entries. */
export interface NamingPack {
  name: string;
  entries: readonly PackEntry[];
}

export interface StillNamed {
  /** The pack whose entry renames the id. */
  renamedIn: string;
  oldId: string;
  newId: string;
  /** The pack that still names the old id, and where: its entries, as `tables: "Wandering marsh"`. */
  namedIn: string;
  at: string[];
}

const fileKey = new Map<string, string>(Object.entries(PACK_PARTS).map(([part, kind]) => [kind, part]));

/** Every string inside a value, trimmed, into `out`. */
function strings(value: unknown, out: Set<string>): Set<string> {
  if (typeof value === 'string') out.add(value.trim());
  else if (Array.isArray(value)) for (const v of value) strings(v, out);
  else if (typeof value === 'object' && value !== null) for (const v of Object.values(value)) strings(v, out);
  return out;
}

/** The ids an entry's data names: each string in it, and the id of each `<pack id>:<id>`. Its own `id` and `replaces` aren't names. */
function namedBy(entry: PackEntry): Set<string> {
  const found = new Set<string>();
  for (const [field, value] of Object.entries(entry.data)) if (field !== 'id' && field !== 'replaces') strings(value, found);
  for (const text of [...found]) {
    const ref = /^[a-z0-9-]+:([a-z0-9-]+)$/.exec(text);
    if (ref) found.add(ref[1]!);
  }
  return found;
}

/**
 * The renames of the packs at `renamers` that the packs at `namers` (never the renamer itself) still name, in the
 * packs' order. Each entry is walked once, however many renames there are (a rebuild may rename hundreds of ids).
 */
function notes(packs: readonly NamingPack[], renamers: readonly number[], namers: readonly number[]): StillNamed[] {
  const has = packs.map((pack) => new Set(pack.entries.map((e) => `${e.kind}/${e.packEntryId}`)));
  const names = new Map<number, Set<string>[]>();
  const namesOf = (j: number) => names.get(j) ?? names.set(j, packs[j]!.entries.map(namedBy)).get(j)!;
  const found: StillNamed[] = [];
  for (const i of renamers) {
    // Old id → its new id, left out while another pack still has an entry of that kind with the old id.
    const renamed = new Map<string, string>();
    for (const [key, entry] of replacedBy(packs[i]!.entries)) {
      if (has.some((ids, j) => j !== i && ids.has(key))) continue;
      renamed.set(key.slice(key.indexOf('/') + 1), entry.packEntryId);
    }
    if (renamed.size === 0) continue;
    for (const j of namers.filter((j) => j !== i)) {
      const at = new Map<string, string[]>();
      namesOf(j).forEach((ids, k) => {
        const entry = packs[j]!.entries[k]!;
        for (const oldId of ids) if (renamed.has(oldId)) at.set(oldId, [...(at.get(oldId) ?? []), `${fileKey.get(entry.kind) ?? entry.kind}: "${entry.name}"`]);
      });
      for (const [oldId, newId] of renamed) {
        const where = at.get(oldId);
        if (where) found.push({ renamedIn: packs[i]!.name, oldId, newId, namedIn: packs[j]!.name, at: where });
      }
    }
  }
  return found;
}

/** Each rename in one pack that another of the packs still names, in the packs' order. */
export function renamedStillNamed(packs: readonly NamingPack[]): StillNamed[] {
  const all = packs.map((_, i) => i);
  return notes(packs, all, all);
}

/** One note in words: `Mire zine renames "bog-lurker" to "fen-lurker"; Fen setting still names "bog-lurker" in tables: "Wandering marsh".` */
export function stillNamedLine(note: StillNamed): string {
  const shown = note.at.length > 4 ? [...note.at.slice(0, 3), `${note.at.length - 3} more`] : note.at;
  const where = shown.length === 1 ? shown[0] : `${shown.slice(0, -1).join(', ')} and ${shown.at(-1)}`;
  return `${note.renamedIn} renames "${note.oldId}" to "${note.newId}"; ${note.namedIn} still names "${note.oldId}" in ${where}.`;
}

/** The import preview's notes for one pack (first) against the packs it would sit with: its renames, and theirs it still names. */
export function stillNamedLines(pack: NamingPack, others: readonly NamingPack[]): string[] {
  const packs = [pack, ...others];
  const rest = others.map((_, i) => i + 1);
  return [...notes(packs, [0], rest), ...notes(packs, rest, [0])].map(stillNamedLine);
}
