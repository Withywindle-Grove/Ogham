// Checks a setting-rules pack file the way the app's importer reads it, without the app or the database:
//   npm run pack:check -- packs/my-pack/my-pack.pack.json
//   npm run pack:check -- packs/a/a.pack.json packs/b/b.pack.json   (several: each, then together as a library)
//   npm run pack:check -- ../my-packs/zine                            (a folder: every pack file in it, by name)
//   npm run pack:check -- --stack setting zine overlay                 (a stack, lowest first, as a campaign holds it; #306)
// Runs from this checkout on any file or folder, inside it or not (T2, ticket #302): a path is read from the folder the
// command was typed in, and the first line names the checkout the checker ran from.
// Prints what it holds (counts per kind, the same the app's import preview shows), anything left out and why,
// and entries the in-app editor would refuse to save as they are. Reads the app's own code (Node runs
// TypeScript directly), so the answer is the app's answer. Never sends the file anywhere.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkEntry, EDITABLE } from '../src/modules/library/editor.ts';
import { readPackFile } from '../src/modules/library/packMarkdown.ts';
import { conditionLookNotes, conditionNoteNotes } from './pack-descriptions.mjs';
import { FORMAT_ONLY_PARTS, USES_PER, formatCounts, formatNotes, rumourWeatherErrors, rumourWeatherLibraryErrors } from './pack-format.mjs';
import { kitDiceFinding } from './pack-additions.mjs';
import { bundlePictures, readPackOrBundle } from './pack-bundle.mjs';
import { accepter, readAccepts } from './pack-accepts.mjs';
import { repeatedSentenceNotes } from './pack-repeated-sentence.mjs';
import { itemClashNotes, sameNameOptionNotes, sameNamePairLines } from './pack-library.mjs';
import { manualAppliedNotes, manualNotes, manualOptions } from './pack-manual.mjs';
import { fieldGateNotes, optionGateNotes, patchLibraryErrors, patchLibraryNotes, patchPathErrors } from './pack-option-gates.mjs';
import { homelessFields, isOverlay, layoutKeys, sheetFieldNotes, sheetFieldsOf, ungatedHomes } from './pack-sheet-fields.mjs';
import { carriesAsList, carryBonusBandNotes } from './pack-carry-as.mjs';
import { uncommonReferenceNotes } from './pack-uncommon-spells.mjs';
import { saveModifierNotes } from './pack-save-modifiers.mjs';
import { keyedReversibleFinding } from './pack-reversible.mjs';
import { raceOptionNotes } from '../src/modules/library/raceOptions.ts';
import { classReachNotes } from '../src/modules/library/raceReach.ts';
import { weaponModeDrawsNotes } from './pack-weapon-modes.mjs';
import { monsterOverlayLibrary } from './pack-monster-overlay.mjs';
import { requiredIds, todayShapeLibraryNotes } from './pack-today-shapes.mjs';
import { statBlockLayoutFindings } from './pack-stat-block-layout.mjs';
import { holdsRefNotes, ruledFieldFindings } from './pack-ruled-fields.mjs';
import { procedureErrors } from './pack-procedure.mjs';
import { ruleTextErrors } from './pack-rule-text.mjs';
import { rollsErrors } from './pack-rolls.mjs';
import { abilityRollErrors } from './pack-ability-rolls.mjs';
import { shopPlaceErrors } from './pack-town.mjs';
import { groupReplacesErrors, replacesErrors } from '../src/modules/library/replaces.ts';
import { abilityOptionList, countNotes, sourceCodeNotes, sourceListNotes } from './pack-built-shapes.mjs';
import { premadeRefNotes } from './pack-premades.mjs';
import { oldIdUses, pinnedCopyNotes, sharedGroupNotes, sharedPartNotes, stackOrderNotes, stackReferences, stackWins, tableRowErrors } from './pack-stack.mjs';
import { treasureItemNotes } from './pack-treasure-items.mjs';
import { areaAddedLinks, areaEntrances, areaNotes } from './pack-areas.mjs';
import { adventureMarkNotes } from './pack-adventure-marks.mjs';
import { coreNamesToolkitNotes } from '../src/modules/library/packReferences.ts';

// Several files are checked one after another, then together as a library (M5b step 0d.5):
//   npm run pack:check -- packs/a/a.pack.json packs/b/b.pack.json
const CHECKOUT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
// npm runs a script in the checkout; INIT_CWD is where the command was typed, so a path is read from there (T2).
const typedIn = process.env.npm_lifecycle_event === 'pack:check' && process.env.INIT_CWD ? process.env.INIT_CWD : process.cwd();
/** A pack file in a folder: "<name>.pack.json", "<name>.pack.md" or a bundle ".zip"; notes and other files are passed over. */
const PACK_FILE = /(\.pack\.(json|md|markdown)|\.zip)$/i;
/** Each path given (`path` to read, `shown` as typed), a folder giving its pack files in name order. */
function packPaths(given) {
  return given.flatMap((arg) => {
    const path = resolve(typedIn, arg);
    let stat = null;
    try {
      stat = statSync(path);
    } catch {
      return [{ path, shown: arg, missing: true }];
    }
    if (!stat.isDirectory()) return [{ path, shown: arg }];
    const inside = readdirSync(path).filter((name) => PACK_FILE.test(name)).sort();
    return inside.length > 0 ? inside.map((name) => ({ path: join(path, name), shown: join(arg, name) })) : [{ path, shown: arg, empty: true }];
  });
}
console.log(`Checking with the checkout at ${CHECKOUT}`);
// `--stack` (T4): the paths are a stack, lowest first; the stack's own checks follow the together checks.
const stacked = process.argv.includes('--stack');
const given = packPaths(process.argv.slice(2).filter((arg) => arg !== '--stack'));
if (given.length === 0) {
  console.error(
    "Which file? For example: npm run pack:check -- packs/my-pack/my-pack.pack.json (name several files to check them as one library, or a folder to check every pack file in it)",
  );
  process.exit(2);
}
const unreadable = given.filter((g) => g.missing || g.empty);
if (unreadable.length > 0) {
  for (const g of unreadable) console.error(g.missing ? `There's no file or folder at ${g.path}.` : `The folder ${g.path} holds no pack file (<name>.pack.json, <name>.pack.md or a .zip bundle).`);
  process.exit(2);
}
const paths = given.map((g) => g.path);
// Notes already ruled (A-D15): the side file beside each pack given, folded at print time; errors are never folded.
const accepts = accepter(readAccepts(paths.map((path) => dirname(path))));

/** Checks one file and prints what it found; returns its exit code and, when it reads, the pack's name and entries. */
async function checkOne(path) {
  // A bundle (B14): the pack file inside the .zip is checked as any pack file is.
  const picked = await readPackOrBundle(basename(path), readFileSync(path));
  if (!picked.ok) {
    console.error(`Can't be imported: ${picked.message}`);
    return { code: 1, pack: null };
  }
  const fileText = picked.text;
  const read = readPackFile(picked.name, fileText);
  if (!read.ok) {
    console.error(`Can't be imported: ${read.message}`);
    return { code: 1, pack: null };
  }

  const { meta, counts, problems, entries } = read.pack;
  // Parts the format defines that the app doesn't read yet (07) aren't "unknown": the format checks below cover them.
  const formatOnly =
    FORMAT_ONLY_PARTS.length > 0
      ? new RegExp(`^"(${FORMAT_ONLY_PARTS.join("|")})" isn't a part`)
      : null;
  const warnings = accepts.fold(read.pack.warnings.filter((w) => !formatOnly?.test(w)));
  console.log(
    `${meta.name}${meta.version ? ` (version ${meta.version})` : ""}, format version ${meta.formatVersion}, ${meta.kind}`,
  );
  console.log(`${entries.length} entries:`);
  for (const [kind, count] of Object.entries(counts))
    console.log(`  ${kind}: ${count}`);

  // The parts 07 defines that the app doesn't read yet (M7 and M7b, "Characters, XP and spells"; the exploration
  // fields of G-07, "Exploration"): checked against the format, read by the app from M5 and M7.
  let file = null;
  try {
    file = JSON.parse(fileText);
  } catch {
    // A Markdown pack has none of the new parts (they're JSON only).
  }
  const newParts = formatCounts(file);
  if (Object.keys(newParts).length > 0) {
    console.log(
      "Format parts the app reads from M5 and M7 (checked here, not imported yet):",
    );
    for (const [part, count] of Object.entries(newParts))
      console.log(`  ${part}: ${count}`);
  }
  // In a run of several files, an uncommon spell's list and place ids are checked together below (us-1): the file's
  // own "check it together" lines would repeat or contradict that, so they're left out, as the carry-bonus notes are.
  // So are a save modifier's raceField lines naming a field no kindred carries (pf-21): the stack may carry it.
  const togetherLater = paths.length > 1 ? new Set([...uncommonReferenceNotes([file]), ...saveModifierNotes([file]).filter((n) => n.includes('no kindred'))]) : new Set();
  const notes = formatNotes(file).filter((n) => !togetherLater.has(n));
  // A Markdown pack's conditions need their brief effect too (07, conditions): checked on what the reader made of them.
  if (file === null) {
    const markdownConditions = entries
      .filter((e) => e.kind === "condition")
      .map((e) => ({ name: e.name, ...e.data }));
    notes.push(...conditionNoteNotes(markdownConditions), ...conditionLookNotes(markdownConditions));
  }
  // Entries' option gates and byOption keys against the pack's own options (of-12; an overlay's base is checked below).
  notes.push(...optionGateNotes(entries));
  // Sheet fields for some classes or kindreds only (cs-3), and a field from a table players can't read.
  // (An overlay's field for a class of the pack it requires isn't wrong alone: only the stack shows the class.)
  notes.push(...fieldGateNotes(entries, false, requiredIds(file).length > 0));
  // An option's `manual` that isn't true or false (ex-7).
  notes.push(...manualNotes(entries), ...manualAppliedNotes([{ entries, file }]));
  // The printed sheet's fields (sr-10): the list's shape and its option gates.
  notes.push(...sheetFieldNotes(file, entries.filter((e) => e.kind === 'option')));
  // A gated printed field homed in a layout field with no gate: the sheet would show it with the option off (of-9).
  notes.push(...ungatedHomes(file, entries));
  // meta.replaces may never name another pack in your library (07); one file alone can't show the library.
  if (Array.isArray(file?.meta?.replaces) && file.meta.replaces.length > 0) {
    notes.push(
      "meta.replaces: this checker reads one file, so it can't see your library; make sure none of these ids belongs to another pack you have (other than the one this replaces).",
    );
  }
  // Format notes, in order (each module's head says what it finds): F9, F13; a source list (A-F6, #374); a treasure line
  // with no itemId (A-I1, #376); an Area (lb-19, #372); the #373 marks; a core entry naming the toolkit (lb-14); A-D16.
  notes.push(...countNotes(file), ...sourceCodeNotes(file), ...sourceListNotes(file), ...treasureItemNotes([{ name: meta.name, file, entries }]));
  notes.push(...areaNotes(file), ...adventureMarkNotes(file), ...coreNamesToolkitNotes(file), ...repeatedSentenceNotes(entries));
  const shownNotes = accepts.fold(notes);
  if (shownNotes.length > 0)
    console.log(
      `\nFormat notes (${shownNotes.length}):\n${shownNotes.map((n) => `  - ${n}`).join("\n")}`,
    );

  // Each Area's entrances (lb-19, #372): routes into it from another Area; a list, not a fault.
  const entrances = areaEntrances(file);
  if (entrances.length > 0)
    console.log(
      `\nEntrances, per Area (${entrances.length}; routes into it from another Area):\n${entrances.map((m) => `  - ${m}`).join("\n")}`,
    );

  // The links the Pack Creator added, per Area (lb-21, #373): to take to the GM before the pack is finalized.
  const added = areaAddedLinks(file);
  if (added.length > 0)
    console.log(
      `\nAdded links, per Area (links the book doesn't draw; take them to the GM before the pack is finalized):\n${added.map((m) => `  - ${m}`).join("\n")}`,
    );

  // Every option the app doesn't apply yet (ex-7): listed, not a fault; the app shows them as "Run by hand".
  const manual = manualOptions(entries);
  if (manual.length > 0)
    console.log(
      `\nRun by hand, the app doesn't apply these yet (${manual.length}):\n${manual.map((m) => `  - ${m}`).join("\n")}`,
    );

  // Abilities an option switches (F2, plf-11): a list, not a fault, so a gate on the wrong ability shows.
  const switched = abilityOptionList(entries);
  if (switched.length > 0)
    console.log(
      `\nAbilities shown only under an option (${switched.length}):\n${switched.map((m) => `  - ${m}`).join("\n")}`,
    );

  // Armour that carries as another category than it's worn as (al-1): a list, not a fault, so a typo shows.
  const carriesAs = carriesAsList([file]);
  if (carriesAs.length > 0)
    console.log(
      `\nArmour that carries as another category than it's worn as (${carriesAs.length}):\n${carriesAs.map((m) => `  - ${m}`).join("\n")}`,
    );

  // Printed fields with no home (sr-10): no `home`, or one naming nothing. An overlay's home that isn't in its own
  // layout waits for the stack (name its base's file too).
  const fields = sheetFieldsOf(file);
  if (fields.length > 0) {
    const { homeless, waiting } = homelessFields(file, layoutKeys(entries), isOverlay(file));
    console.log(`\nPrinted sheet fields: ${fields.length}, ${homeless.length} with no home.`);
    if (homeless.length > 0) console.log(`Printed fields with no home (${homeless.length}):\n${homeless.map((h) => `  - ${h}`).join('\n')}`);
    if (waiting.length > 0) console.log(`Homes this overlay's base may have (${waiting.length}; check it with its base's file too):\n${waiting.map((h) => `  - ${h}`).join('\n')}`);
  }

  // The stat block layout (pf-13, pf-13a): errors the app can't read (exit 1), warnings for likely typos.
  const layout = statBlockLayoutFindings(file);
  accepts.errors(layout.errors);
  const layoutNotes = accepts.fold(layout.warnings);
  if (layout.errors.length > 0) console.log(`\nStat block layout, to fix (${layout.errors.length}):\n${layout.errors.map((e) => `  - ${e}`).join('\n')}`);
  if (layoutNotes.length > 0) console.log(`\nStat block layout notes (${layoutNotes.length}):\n${layoutNotes.map((w) => `  - ${w}`).join('\n')}`);

  // A bundle's pictures (B14, p2p-27): a missing one is named; the pack still imports, so the exit code stays.
  if (picked.picture) {
    const pictures = bundlePictures(file, picked.picture);
    console.log(`\nBundle: the pack file is ${picked.name}; pictures for ${pictures.found} of ${pictures.maps === 1 ? '1 map' : `${pictures.maps} maps`}.`);
    const missing = accepts.fold(pictures.missing);
    if (missing.length > 0) console.log(`Missing pictures (${missing.length}; the pack still imports, and each can be added by hand):\n${missing.map((m) => `  - ${m}`).join('\n')}`);
  }

  if (warnings.length > 0) console.log(`\nGood to know (${warnings.length}):\n${warnings.map((w) => `  - ${w}`).join('\n')}`);
  // Shapes the app can't read: a procedure on a place or the rules set (pf-14) and rule text (pf-18). Errors, so the
  // exit code is 1.
  // A patch path that can never be followed (pf-19: a forbidden or empty step) is an error too.
  // So is a rules set's `rolls` with a die the app can't draw or a pass it doesn't know (pf-20).
  // A weather table that is a table of rumours (dec-12 E follow-up): a player rolling the weather would read rumours.
  // An ability's `roll` that isn't a skill's shape (plf-6): the app passes it over, so its row would show no chance.
  // A shop naming no location of its pack (tsn-5): the app can't find it, nor its map number.
  // An entry's `replaces` that would make a rename ambiguous (F4, story 19): an old id still present, its own id, an id
  // two entries claim. A group's `replaces` the same (07 groups[].replaces).
  // A table whose rows the app can't all show (T9), named by pack and table id.
  const formatErrors = accepts.errors([...procedureErrors(file), ...ruleTextErrors(file), ...patchPathErrors(file), ...rollsErrors(file), ...rumourWeatherErrors(file), ...abilityRollErrors(file), ...shopPlaceErrors(file), ...replacesErrors(entries), ...groupReplacesErrors(file?.groups), ...tableRowErrors(meta.name, file)]);
  if (formatErrors.length > 0) console.log(`\nErrors (${formatErrors.length}):\n${formatErrors.map((e) => `  - ${e}`).join('\n')}`);
  accepts.errors(problems);
  if (problems.length > 0) console.log(`\nLeft out (${problems.length}):\n${problems.map((p) => `  - ${p}`).join('\n')}`);

  // The importer is lenient on purpose; the editor checks each entry more strictly before saving it.
  const strict = entries
    .filter((entry) => EDITABLE.includes(entry.kind))
    // A kit line's dice quantity (07, G-57) isn't a mistake, though the editor can't save it yet.
    .map((entry) => ({
      entry,
      found: checkEntry(entry.kind, entry.data).filter(
        (f) =>
          !(entry.kind === "startingKit" && kitDiceFinding(entry.data, f)) &&
          // A spell's reversible keyed by list (a5-1) isn't a mistake either.
          !(entry.kind === "spell" && keyedReversibleFinding(entry.data, f)),
      ),
    }))
    .filter(({ found }) => found.length > 0);
  if (strict.length > 0) {
    console.log(
      `\nThe editor would ask for fixes before saving these (${strict.length}):`,
    );
    for (const { entry, found } of strict.slice(0, 40))
      console.log(`  - ${entry.kind} "${entry.name}": ${found.join(" ")}`);
    if (strict.length > 40) console.log(`  … and ${strict.length - 40} more`);
  }

  // The file's own id and the packs it needs (07 meta.requires: `[{ packId }]` or ids), for the library checks.
  const requires = Array.isArray(file?.meta?.requires)
    ? file.meta.requires
        .map((r) => (typeof r === "string" ? r : r?.packId))
        .filter((r) => typeof r === "string")
    : [];
  return {
    // An error on a ruled field (pf-12d, rp-6, pf-17; printed among the format notes as "Error: …") fails the check too;
    // a warning alone doesn't.
    code: problems.length > 0 || layout.errors.length > 0 || formatErrors.length > 0 || ruledFieldFindings(file).some((f) => f.level === 'error') ? 1 : 0,
    pack: {
      name: meta.name,
      entries,
      file,
      id: typeof file?.meta?.id === "string" ? file.meta.id : null,
      requires,
    },
  };
}

const results = [];
for (const { path, shown } of given) {
  if (paths.length > 1) console.log(`\n=== ${shown}`);
  results.push(await checkOne(path));
}
const packs = results.map((r) => r.pack).filter((p) => p !== null);
/** Errors only the packs together show (pf-19's refused sets); any makes the exit code 1. */
const libraryErrors = [];
// Weapon modes' draws.itemId against the items of every file given (G-211): notes, the exit code stays.
const drawNotes = accepts.fold(weaponModeDrawsNotes(packs));
if (drawNotes.length > 0) console.log(`\nWeapon mode notes (${drawNotes.length}):\n${drawNotes.map((n) => `  - ${n}`).join('\n')}`);
// A person's holds naming another file given here by its meta id, checked against its items (G-228, #192): warnings,
// the exit code stays.
const heldNotes = accepts.fold(holdsRefNotes(packs).map((n) => `Warning: ${n}`));
if (heldNotes.length > 0) console.log(`\nWhat people carry (${heldNotes.length}):\n${heldNotes.map((n) => `  - ${n}`).join('\n')}`);
if (packs.length > 1) {
  // Same-named options across packs without a ruleKey (07, ruleKey; ruled 2026-11-02). A warning: the exit code stays.
  // A class's raceMaxLevels against every pack's races (pg-2): notes the files alone couldn't show (a race in another
  // file, a clash across packs). Warnings too.
  const alone = new Set(packs.flatMap((p) => classReachNotes(p.entries)));
  const all = packs.flatMap((p) => p.entries);
  // A race's byOption naming an option (cs-5): checked alone an overlay names its base's, so only here is a missing one a note.
  const unknownOptions = raceOptionNotes(all, true).filter((n) =>
    n.includes("isn't in any of these packs"),
  );
  // Option gates against every pack's options (of-12), and overlay patches against every pack's entries (of-13).
  const gatesAlone = new Set(packs.flatMap((p) => optionGateNotes(p.entries)));
  const gates = optionGateNotes(all, true).filter((n) => !gatesAlone.has(n));
  const fieldGatesAlone = new Set(packs.flatMap((p) => fieldGateNotes(p.entries)));
  const fieldGates = fieldGateNotes(all, true).filter((n) => !fieldGatesAlone.has(n) && !n.includes("can't read"));
  // Sheet fields across the stack (sr-10): an overlay's homes against every pack's layouts, its gates against every
  // pack's options. Only what checking alone couldn't say.
  const keys = layoutKeys(all);
  const options = all.filter((e) => e.kind === 'option');
  const sheetAlone = new Set(packs.flatMap((p) => sheetFieldNotes(p.file, p.entries.filter((e) => e.kind === 'option'))));
  const sheet = [
    ...packs.flatMap((p) => sheetFieldNotes(p.file, options, true)).filter((n) => !sheetAlone.has(n)),
    ...packs.flatMap((p) => ungatedHomes(p.file, all, packs.map((q) => q.file))).filter((n) => !packs.some((q) => ungatedHomes(q.file, q.entries).includes(n))),
    ...packs.filter((p) => isOverlay(p.file)).flatMap((p) => homelessFields(p.file, keys).homeless.filter((h) => h.includes(': home "')).map((h) => `${p.name}: printed field with no home: ${h}`)),
  ];
  // A carry bonus in a banded stack (cb-1) and an uncommon spell's list or place (us-1), as only the stack shows them.
  const bandsAlone = new Set(packs.flatMap((p) => carryBonusBandNotes([p.file])));
  const bands = carryBonusBandNotes(packs.map((p) => p.file)).filter((n) => !bandsAlone.has(n));
  const uncommon = uncommonReferenceNotes(packs.map((p) => p.file), true);
  // A save modifier's raceField no kindred in the stack carries (pf-21).
  const raceFields = saveModifierNotes(packs.map((p) => p.file), true);
  // A manual option a patch in the stack applies (the patch may sit in another pack): only what checking alone didn't say.
  const manualAlone = new Set(packs.flatMap((p) => manualAppliedNotes([p])));
  const manualApplied = manualAppliedNotes(packs).filter((n) => !manualAlone.has(n));
  const library = accepts.fold([...sameNameOptionNotes(packs), ...manualApplied, ...itemClashNotes(packs), ...classReachNotes(all, true).filter((n) => !alone.has(n)), ...unknownOptions, ...gates, ...fieldGates, ...patchLibraryNotes(packs), ...sheet, ...bands, ...uncommon, ...raceFields]);
  console.log(`\n=== The ${packs.length} packs together`);
  console.log(
    library.length > 0
      ? `Library notes (${library.length}):\n${library.map((n) => `  - ${n}`).join("\n")}`
      : "No library notes.",
  );
  // A patch's set that a matched entry refuses (pf-19: a list index, or a value in the way): errors, so the exit code is 1.
  libraryErrors.push(...patchLibraryErrors(packs));
  // A weather table that is another pack's table of rumours (the review of #835): the database reads across packs.
  libraryErrors.push(...rumourWeatherLibraryErrors(packs.map((p) => p.file)));
  accepts.errors(libraryErrors);
  if (libraryErrors.length > 0) console.log(`Errors (${libraryErrors.length}):\n${libraryErrors.map((e) => `  - ${e}`).join('\n')}`);
  // Same-named entries of one kind with different ids (sn-1): information, so keeping both is a choice made on purpose.
  // In a campaign each shows its pack ("From <pack>", "<name> (from <pack>)"). Never a warning: the exit code stays.
  const pairs = sameNamePairLines(packs);
  if (pairs.length > 0) {
    console.log(
      `Same-named entries, for information (${pairs.length}; a campaign using these packs shows each with its pack's short name):\n${pairs.map((n) => `  - ${n}`).join("\n")}`,
    );
  }
  // Armour the stack's rules sets let the checker compare (al-1): only what checking each file alone didn't list.
  const carriesAlone = new Set(packs.flatMap((p) => carriesAsList([p.file])));
  const carriesAs = carriesAsList(packs.map((p) => p.file)).filter((l) => !carriesAlone.has(l));
  if (carriesAs.length > 0)
    console.log(
      `Armour that carries as another category than it's worn as, seen together (${carriesAs.length}):\n${carriesAs.map((m) => `  - ${m}`).join("\n")}`,
    );
}
if (packs.length > 1) {
  // Today's shapes that only the stack shows (sizes, conjured stat blocks, a tableRef's table) and each overlay link
  // against the stat blocks of the pack it names (fi-5). Notes: the exit code stays.
  const overlays = monsterOverlayLibrary(packs);
  const shapes = accepts.fold([...todayShapeLibraryNotes(packs, USES_PER), ...overlays.notes]);
  const bullets = (lines) => lines.map((n) => `  - ${n}`).join('\n');
  if (overlays.summary.length > 0) console.log(`\nOverlay links:\n${bullets(overlays.summary)}`);
  if (shapes.length > 0) console.log(`Shape notes across the packs (${shapes.length}):\n${bullets(shapes)}`);
}
if (stacked) {
  // The stack (T4, T5, T7): requires and order, what a later pack wins, references across, pinned copies; and each other
  // pack's use of an id an entry replaces (A-D11): a reference a warning, words a note. Notes and warnings only.
  const bullets = (lines) => lines.map((n) => `  - ${n}`).join('\n');
  const refs = stackReferences(packs);
  // A treasure line naming another pack's item by its words, with no itemId (A-I1, #376): what checking alone didn't say.
  const treasureItems = treasureItemNotes(packs, { across: true });
  const oldIds = oldIdUses(packs);
  console.log(`
=== The stack, lowest first: ${packs.map((p) => p.name).join(', ')}`);
  for (const [title, all, advice] of [['Order', stackOrderNotes(packs)], ['A later pack wins', stackWins(packs)], ['References resolved in another pack of the stack', refs.across], ['References found in no pack of the stack', refs.missing], ["Pick-many members another pack's group doesn't gate", refs.notGated.map((n) => `Warning: ${n}`)],['Pinned copies out of date', pinnedCopyNotes(packs)], ['A part id two packs share', sharedPartNotes(packs)], ['A group id two packs share', sharedGroupNotes(packs)], ["Treasure lines naming another pack's item, with no itemId", treasureItems], ['Premades naming what no pack of the stack holds', premadeRefNotes(packs)], ['Old ids a reference still names', oldIds.references.map((n) => `Warning: ${n}`), 'move each in the same rebuild'], ['Old ids in words', oldIds.text, 'read each']]) {
    const lines = accepts.fold(all);
    if (lines.length > 0) console.log(`${title} (${lines.length}${advice ? `; ${advice}` : ''}):
${bullets(lines)}`);
  }
}
// The side file's own notes and the count of notes it accepted end the run (nothing without a side file).
for (const line of accepts.ending()) console.log(line);
process.exit(Math.max(...results.map((r) => r.code), libraryErrors.length > 0 ? 1 : 0));
