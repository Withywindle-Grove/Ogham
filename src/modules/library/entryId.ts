// A valid entry id in a pack file, lowercase letters, digits and dashes, and the longest name. Their own file so the pack reader
// (packFile.ts) and the adventure hooks' reader (adventureHooks.ts), which packFile.ts uses, share them without a cycle.
export const ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/**
 * The longest name the library stores, for a pack and for each entry (library_entries.name and packs.name, 1 to 200, in
 * 20261022120000_m3_library.sql). Counted as the database counts: by character, not by UTF-16 unit.
 */
export const NAME_MAX = 200;
export const nameLength = (name: string) => [...name].length;
