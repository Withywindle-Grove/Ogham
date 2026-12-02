// One table of cases for a place's type read by its pack's format version (spec place-words, E-D2 and E-D8; lb-18),
// shared by the three readers' tests so they cannot drift: the app's placeTypeOf (src/modules/expedition/
// placeTree.test.ts), the database's private.place_type (supabase/tests/place-words-357-stored-types.test.ts) and the
// fake database's ways-on twin (src/testing/fakeDbWaysOnRead.test.ts). Every word a pack might write, in every
// version the reader knows: the new words, the old ones, a word neither knows, and the near misses (capitals, blanks)
// that no reader trims or lowers, and names every object inherits (`constructor`, `toString`), which are no type.

/** One case: the word a pack writes, its format version, and the type every reader gives ('' for none). */
export interface PlaceTypeCase {
  word: string;
  formatVersion: number;
  type: '' | 'region' | 'area' | 'location' | 'floor' | 'room' | 'building';
}

/** What versions 1 to 3 read (`site` the Area, `area` the Location) and what version 4 reads (the words as written). */
const OLD: Record<string, PlaceTypeCase['type']> = { region: 'region', site: 'area', area: 'location', location: '', floor: 'floor', room: 'room', building: 'building' };
const NEW: Record<string, PlaceTypeCase['type']> = { region: 'region', site: '', area: 'area', location: 'location', floor: 'floor', room: 'room', building: 'building' };
/** Words that are no type in any version. */
const NEVER = ['cavern', 'hex', '', 'Area', 'SITE', ' area', 'location ', 'constructor', 'toString'];

export const PLACE_TYPE_CASES: PlaceTypeCase[] = [1, 2, 3, 4].flatMap((formatVersion) => [
  ...Object.entries(formatVersion < 4 ? OLD : NEW).map(([word, type]) => ({ word, formatVersion, type })),
  ...NEVER.map((word) => ({ word, formatVersion, type: '' as const })),
]);
