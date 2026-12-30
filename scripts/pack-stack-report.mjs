// The stack's part of the pack checker's report (`--stack`; T4, T5, T7, A-D11, #340, #341, #343, #374, #376, #587, #592): each
// check across the stack, printed under its title. Notes and warnings only: the exit code stays. Moved out of
// scripts/check-pack.mjs whole when the merge of specs supplement-import and adventure-format took it past 400 lines
// (cs-10); the output is as before.
//
// Used by scripts/check-pack.mjs; each check is tested in its own module's test.

import { renamedStillNamed, stillNamedLine } from '../src/modules/library/renamedStillNamed.ts';
import { beingTwiceStackNotes } from './pack-place-notes.mjs';
import { premadeRefNotes } from './pack-premades.mjs';
import { oldIdUses, pinnedCopyNotes, sharedGroupNotes, sharedPartNotes, stackOrderNotes, stackReferences, stackWins } from './pack-stack.mjs';
import { choiceRequiresNotes, crossOptionNotes, listMemberNotes } from './pack-stack-names.mjs';
import { toolkitRefNotes, undefinedCategoryNotes } from './pack-stack-parts.mjs';
import { traitAskStackNotes } from './pack-trait-asks.mjs';
import { treasureItemNotes } from './pack-treasure-items.mjs';

/** Prints the stack's checks for `packs` (lowest first), folding notes already ruled through `accepts` (A-D15). */
export function printStack(packs, accepts) {
  // The stack (T4, T5, T7): requires and order, what a later pack wins, references across, pinned copies; and each other
  // pack's use of an id an entry replaces (A-D11): a reference a warning, words a note. Notes and warnings only.
  const bullets = (lines) => lines.map((n) => `  - ${n}`).join('\n');
  const refs = stackReferences(packs);
  // A treasure line naming another pack's item by its words, with no itemId (A-I1, #376): what checking alone didn't say.
  const treasureItems = treasureItemNotes(packs, { across: true });
  const oldIds = oldIdUses(packs);
  console.log(`
=== The stack, lowest first: ${packs.map((p) => p.name).join(', ')}`);
  for (const [title, all, advice] of [['Order', stackOrderNotes(packs)], ['A later pack wins', stackWins(packs)], ['References resolved in another pack of the stack', refs.across], ['References found in no pack of the stack', refs.missing], ["Pick-many members another pack's group doesn't gate", refs.notGated.map((n) => `Warning: ${n}`)], ['Pick-many groups named through requires, which the pick lists read later', refs.throughRequires], ["byOption naming a required pack's option that finds nothing", crossOptionNotes(packs)], ["A choice's requires that names no choice", choiceRequiresNotes(packs)], ['Choices at set levels never asked or kept', traitAskStackNotes(packs)], ['Patch list members that match nothing', listMemberNotes(packs)], ['Pinned copies out of date', pinnedCopyNotes(packs)], ['One being written twice', beingTwiceStackNotes(packs)], ['A part id two packs share', sharedPartNotes(packs)], ['A group id two packs share', sharedGroupNotes(packs)], ["Treasure lines naming another pack's item, with no itemId", treasureItems], ['Premades naming what no pack of the stack holds', premadeRefNotes(packs)], ['Item categories no pack of the stack defines', undefinedCategoryNotes(packs)], ["References into another pack's toolkit part", toolkitRefNotes(packs), 'the GM can switch it off'], ['Old ids a reference still names', oldIds.references.map((n) => `Warning: ${n}`), 'move each in the same rebuild'], ['Old ids in words', oldIds.text, 'read each']]) {
    const lines = accepts.fold(all);
    if (lines.length > 0) console.log(`${title} (${lines.length}${advice ? `; ${advice}` : ''}):
${bullets(lines)}`);
  }
  // An id one pack renames (entry `replaces`) that another pack of the stack still names (#343). Notes only.
  const stillNamed = renamedStillNamed(packs).map(stillNamedLine);
  if (stillNamed.length > 0) console.log(`Renamed ids another pack still names (${stillNamed.length}):\n${bullets(stillNamed)}`);
}
