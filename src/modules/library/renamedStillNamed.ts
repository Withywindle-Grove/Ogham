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

/** Whether a value holds a string the test accepts, anywhere inside it. */
function holds(value: unknown, names: (text: string) => boolean): boolean {
  if (typeof value === 'string') return names(value.trim());
  if (Array.isArray(value)) return value.some((v) => holds(v, names));
  if (typeof value === 'object' && value !== null) return Object.values(value).some((v) => holds(v, names));
  return false;
}

/** Each rename in one pack that another of the packs still names, in the packs' order. */
export function renamedStillNamed(packs: readonly NamingPack[]): StillNamed[] {
  const found: StillNamed[] = [];
  packs.forEach((pack, i) => {
    const others = packs.filter((_, j) => j !== i);
    for (const [key, entry] of replacedBy(pack.entries)) {
      const kind = key.slice(0, key.indexOf('/'));
      const oldId = key.slice(key.indexOf('/') + 1);
      if (others.some((other) => other.entries.some((e) => e.kind === kind && e.packEntryId === oldId))) continue;
      // An old id is lowercase letters, digits and dashes (replaces.ts), so it needs no escaping here.
      const reference = new RegExp(`^[a-z0-9-]+:${oldId}$`);
      const names = (text: string) => text === oldId || reference.test(text);
      for (const other of others) {
        const at = other.entries
          .filter((e) => Object.entries(e.data).some(([field, value]) => field !== 'id' && field !== 'replaces' && holds(value, names)))
          .map((e) => `${fileKey.get(e.kind) ?? e.kind}: "${e.name}"`);
        if (at.length > 0) found.push({ renamedIn: pack.name, oldId, newId: entry.packEntryId, namedIn: other.name, at });
      }
    }
  });
  return found;
}

/** One note in words: `Mire zine renames "bog-lurker" to "fen-lurker"; Fen setting still names "bog-lurker" in tables: "Wandering marsh".` */
export function stillNamedLine(note: StillNamed): string {
  const shown = note.at.length > 4 ? [...note.at.slice(0, 3), `${note.at.length - 3} more`] : note.at;
  const where = shown.length === 1 ? shown[0] : `${shown.slice(0, -1).join(', ')} and ${shown.at(-1)}`;
  return `${note.renamedIn} renames "${note.oldId}" to "${note.newId}"; ${note.namedIn} still names "${note.oldId}" in ${where}.`;
}

/** The import preview's notes for one pack (first) against the packs it would sit with: its renames, and theirs it still names. */
export function stillNamedLines(pack: NamingPack, others: readonly NamingPack[]): string[] {
  return renamedStillNamed([pack, ...others])
    .filter((note) => note.renamedIn === pack.name || note.namedIn === pack.name)
    .map(stillNamedLine);
}
