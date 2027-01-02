// One table of cases for a `contents` line of the pack "sunken-mill" that names a creature "reed-cutter" (#2052): is it the
// pack's own creature, or another pack's with the same id? It is held to by the app's count of a danger box
// (src/modules/expedition/bookRows.test.ts) and by the pack checker's note on one being written twice
// (scripts/pack-place-notes.test.mjs). Every name is invented (hard rule 2).
export const OWN_PACK = 'sunken-mill';
export const CREATURE = 'reed-cutter';

export const OWN_PACK_REF_CASES: readonly { says: string; line: Record<string, string>; own: boolean }[] = [
  { says: 'its plain id', line: { statBlockId: 'reed-cutter' }, own: true },
  { says: 'a ref with no pack', line: { statBlockRef: 'reed-cutter' }, own: true },
  { says: 'a ref with the pack’s own prefix', line: { statBlockRef: 'sunken-mill:reed-cutter' }, own: true },
  { says: 'the same, with spaces', line: { statBlockRef: ' sunken-mill : reed-cutter ' }, own: true },
  { says: 'a ref to another pack', line: { statBlockRef: 'mill-rules:reed-cutter' }, own: false },
];
