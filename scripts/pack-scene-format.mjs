// The pack checker's notes on the new Scene's pack format (spec pack-format-for-the-scene, PF1 to PF7), gathered in one
// place so scripts/check-pack.mjs, which stays at 400 lines (cs-10), calls this module once per file and once per
// stack: a later row adds its own module's notes to `sceneFormatNotes` (and to `printSceneStack` when a stack shows
// more), never another call in check-pack.mjs. Also the checker's arguments: `--stack` and `--previous <file>` (PF1:
// the pack's earlier version, whose book-text row ids this one must keep). Notes only: the exit code
// stays (the errors, PF5's open table and PF10's hazard row, are in scripts/pack-ruled-fields.mjs).
//
// Used by scripts/check-pack.mjs; each row's notes are tested in its own module's test (PF1: pack-book-marks.test.mjs).
import { readFileSync } from 'node:fs';
import { bookMarkNotes, bookMarkStackNotes } from './pack-book-marks.mjs';
import { characterRuleNotes } from './pack-character-rules.mjs';
import { levelNotes } from './pack-levels.mjs';
import { magicRowNotes } from './pack-magic-rows.mjs';
import { nothingNamedNotes, nothingNamedStackNotes } from './pack-names-nothing.mjs';
import { packPaths } from './pack-paths.mjs';
import { pictureNotes } from './pack-pf6-pictures.mjs';
import { personBoxNotes } from './pack-person-boxes.mjs';
import { hookRumourNotes } from './pack-pf7-hooks-rumours.mjs';
import { printedSheetNotes } from './pack-printed-sheet.mjs';
import { quietPartNotes } from './pack-quiet-parts.mjs';
import { ruleHitNotes, ruleHitStackNotes } from './pack-rule-hits.mjs';
import { tableCreatureNotes } from './pack-table-creatures.mjs';
import { tableTitleNotes } from './pack-table-titles.mjs';
import { waysStacksGearNotes } from './pack-ways-stacks-gear.mjs';

/** One file's notes on the new Scene's format. `stacked`: one of a stack; `previous`: its earlier version, as JSON;
 *  `picture`: the bundle's picture reader, null for a plain file (PF6). */
export function sceneFormatNotes(file, { stacked = false, previous = null, picture = null, several = false } = {}) {
  return [
    ...bookMarkNotes(file, { stacked, previous }),
    ...levelNotes(file),
    ...ruleHitNotes(file, { stacked }), // what a place's rule does (#1912)
    ...waysStacksGearNotes(file), // PF3, PF4 (#1560)
    ...personBoxNotes(file), // spb-1 (#2058)
    ...tableTitleNotes(file), // the title over a shown table row (#2092)
    ...tableCreatureNotes(file), // a row's creature with no stat block (#2368)
    ...magicRowNotes(file), // PF5
    ...pictureNotes(file, { picture }), // PF6: a creature's or a person's picture; `picture`, a bundle's reader
    ...hookRumourNotes(file), // PF7
    ...characterRuleNotes(file), // PLT6 of spec player-tab (#1829)
    ...nothingNamedNotes(file, { several, stacked }), // an id that names nothing (#2094)
    ...quietPartNotes(file), // small faults that passed unsaid (#2094, #1289)
    ...printedSheetNotes(file, { picture }), // PRS2 of spec print-sheets (#1976): the setting's printed character sheet
  ];
}

/** Prints what only the stack shows (`--stack`) under its own heading; notes, the exit code stays. */
export function printSceneStack(packs, accepts) {
  const files = packs.map((p) => p.file);
  const print = (title, notes) => notes.length > 0 && console.log(`\n${title} across the stack (${notes.length}):\n${notes.map((n) => `  - ${n}`).join('\n')}`);
  print('Book-text marks', accepts.fold(bookMarkStackNotes(files)));
  print('Place rules', accepts.fold(ruleHitStackNotes(files)));
  print('Ids that name nothing', accepts.fold(nothingNamedStackNotes(files)));
}

/**
 * The checker's arguments: `--stack` (T4), `--previous <file>` (PF1; read as JSON, null when not given; exit 2 when
 * it can't be read) and the files or folders given (pack-paths.mjs).
 */
export function checkerArgs(args) {
  const stacked = args.includes('--stack');
  const at = args.indexOf('--previous');
  const rest = args.filter((arg, i) => arg !== '--stack' && (at < 0 || (i !== at && i !== at + 1)));
  let previousFile = null;
  if (at >= 0) {
    const [found] = packPaths([args[at + 1] ?? '']);
    try {
      previousFile = JSON.parse(readFileSync(found.path, 'utf8'));
    } catch {
      console.error(`--previous: can't read ${args[at + 1] ?? '(no file named)'} as a pack file in JSON.`);
      process.exit(2);
    }
  }
  return { stacked, previousFile, given: packPaths(rest) };
}
