// What this device keeps for a town's page (#2246): which full tiles stand open (openTiles.ts) and the place last read
// (townRead.ts). The two lists hold marks alone, never a person's id, a name or an id of a pack (the last review, 7): what
// a mark stands for is found by marking what the page has at hand. Sign-out clears both, as it does the device's copy (dc-1).
export const OPEN_TILES = 'grimoire.openTiles.2';
export const TOWN_READ = 'grimoire.townRead.2';
/** As they were kept at first, with names and ids. */
const OLD = ['grimoire.openTiles', 'grimoire.townRead'];

const drop = (keys: readonly string[]) => {
  try {
    for (const key of keys) localStorage.removeItem(key);
  } catch {
    // Storage is blocked: nothing was kept.
  }
};
export const dropOldTownStores = () => drop(OLD);
export const forgetTownStores = () => drop([...OLD, OPEN_TILES, TOWN_READ]);

/** The same words give the same mark: 53 bits (cyrb53). It hides words from a reader of the storage, it does not lock them. */
export function markOf(...parts: readonly (string | number)[]): string {
  const text = JSON.stringify(parts);
  let a = 0xdeadbeef;
  let b = 0x41c6ce57;
  for (let i = 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i);
    a = Math.imul(a ^ code, 2654435761);
    b = Math.imul(b ^ code, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
}
