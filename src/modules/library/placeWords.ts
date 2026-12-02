// A pack's places in the words of the version a copy writes (place-words E-D4, ticket #359): an export and a Copy to
// library write a pack holding places as version 4, each place's `type` read by the version it was stored in
// (`placeTypeOf`), so the copy reads the same as the original.
import { PLACE_TYPES, placeTypeOf } from '../expedition/placeTree.ts';
import type { PackEntry } from './packFile.ts';

/**
 * A pack's entries for a copy that writes them anew (place-words E-D4: an export, a Copy to library): a pack holding
 * places is written as version 4, each place's `type` in the new words read by the version it was stored in, so the
 * copy reads the same as the original; a pack with no places keeps its entries and the given version. A word that
 * reads as no type stays as written, unless version 4 would read it as one (`location` in an older pack): then it
 * goes, so it still reads as no type.
 */
export function placesInNewWords<E extends Pick<PackEntry, 'kind' | 'data'>>(entries: readonly E[], storedVersion: number, otherwise: number): { formatVersion: number; entries: E[] } {
  if (!entries.some((e) => e.kind === 'location')) return { formatVersion: otherwise, entries: [...entries] };
  return {
    formatVersion: 4,
    entries: entries.map((e) => {
      if (e.kind !== 'location' || e.data.type === undefined) return e;
      const type = placeTypeOf(e.data.type, storedVersion);
      if (type !== '') return { ...e, data: { ...e.data, type } };
      if (!(PLACE_TYPES as readonly unknown[]).includes(e.data.type)) return e;
      const data = { ...e.data };
      delete data.type;
      return { ...e, data };
    }),
  };
}
