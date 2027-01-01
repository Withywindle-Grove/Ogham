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
import { readFileSync } from 'node:fs';
import { basename, dirname } from 'node:path';
import { checkEntry, EDITABLE } from '../src/modules/library/editor.ts';
import { readPackFile } from '../src/modules/library/packMarkdown.ts';
import { conditionLookNotes, conditionNoteNotes, tablesWithoutDescription } from './pack-descriptions.mjs';
import { entrySizeErrors, entrySizeNotes } from './pack-entry-size.mjs';
import { FORMAT_ONLY_PARTS, USES_PER, formatCounts, formatNotes, rumourWeatherErrors, rumourWeatherLibraryErrors } from './pack-format.mjs';
import { kitDiceFinding } from './pack-additions.mjs';
import { bundlePictures, readPackOrBundle } from './pack-bundle.mjs';
import { accepter, readAccepts } from './pack-accepts.mjs';
import { exceptClassNotes } from './pack-equipment.mjs';
import { weaponBarAndArmourLibraryNotes } from './pack-weapon-bars.mjs';
import { repeatedSentenceNotes } from './pack-repeated-sentence.mjs';
import { itemClashNotes, sameNameOptionNotes, sameNamePairLines } from './pack-library.mjs';
import { manualAppliedNotes, manualNotes, manualOptions } from './pack-manual.mjs'; import { noDefaultLines, noDefaultNotes } from './pack-no-default.mjs'; // PB1 (#2545)
import { fieldGateNotes, optionGateNotes, patchLibraryErrors, patchLibraryNotes, patchPathErrors } from './pack-option-gates.mjs';
import { homelessFields, isOverlay, layoutKeys, sheetFieldNotes, sheetFieldsOf, ungatedHomes } from './pack-sheet-fields.mjs';
import { carriesAsList, carryBonusBandNotes } from './pack-carry-as.mjs';
import { uncommonReferenceNotes } from './pack-uncommon-spells.mjs';
import { knownListNotes } from './pack-minor-spells.mjs';
import { abilityCapNotes } from './pack-ability-caps.mjs';
import { thingReferenceNotes } from './pack-things.mjs';
import { saveModifierNotes } from './pack-save-modifiers.mjs';
import { keyedReversibleFinding } from './pack-reversible.mjs';
import { raceOptionNotes } from '../src/modules/library/raceOptions.ts';
import { classReachNotes } from '../src/modules/library/raceReach.ts';
import { weaponModeDrawsNotes } from './pack-weapon-modes.mjs';
import { monsterOverlayLibrary } from './pack-monster-overlay.mjs';
import { requiredIds, todayShapeLibraryNotes } from './pack-today-shapes.mjs';
import { statBlockLayoutFindings } from './pack-stat-block-layout.mjs';
import { holdsRefNotes, ruledFieldFindings } from './pack-ruled-fields.mjs'; import { magicTabNotes } from './pack-magic-tab.mjs'; import { hiddenWeaponNotes } from './pack-hidden-weapon.mjs'; // #1738, #2669; one line: the file is at its 400
import { procedureErrors } from './pack-procedure.mjs';
import { ruleTextErrors } from './pack-rule-text.mjs';
import { rollsErrors } from './pack-rolls.mjs';
import { abilityRollErrors } from './pack-ability-rolls.mjs';
import { shopPlaceErrors } from './pack-town.mjs';
import { groupReplacesErrors, replacesErrors } from '../src/modules/library/replaces.ts';
import { abilityOptionList, countNotes, sourceCodeNotes, sourceListNotes } from './pack-built-shapes.mjs';
import { tableRowErrors } from './pack-stack.mjs';
import { printStack } from './pack-stack-report.mjs';
import { treasureItemNotes } from './pack-treasure-items.mjs'; import { foundLookNotes } from './pack-found-look.mjs'; // #2285; one line, as above
import { areaAddedLinks, areaEntrances, areaNotes, explorationErrors, outdoorsErrors } from './pack-areas.mjs';
import { arrivalPlaceNotes, beingTwiceNotes, placeActionNotes } from './pack-place-notes.mjs';
import { classMarkErrors, classMarkNotes, patchedMarkNotes } from './pack-class-marks.mjs';
import { adventureMarkNotes } from './pack-adventure-marks.mjs';
import { kitAddedCount, kitAddedLines, kitAddedNotes } from './pack-kit-added.mjs';
import { coreNamesToolkitNotes } from '../src/modules/library/packReferences.ts';
import { expectedNotesHead, groupImportNotes } from '../src/modules/library/expectedNotes.ts';
import { listFormLines, listFormNotes, memberChangeErrors } from './pack-patch-lists.mjs';
import { twoGateNotes } from './pack-part-gates.mjs';
import { CHECKOUT } from './pack-paths.mjs';
import { crossPart } from './pack-stack-names.mjs';
import { checkerArgs, printSceneStack, sceneFormatNotes } from './pack-scene-format.mjs';

// Several files are checked one after another, then together as a library (M5b step 0d.5); the paths: pack-paths.mjs.
console.log(`Checking with the checkout at ${CHECKOUT}`);
// `--stack` (T4): the paths are a stack, lowest first; the stack's own checks follow the together checks. `--previous` (PF1).
const { stacked, previousFile, given } = checkerArgs(process.argv.slice(2));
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
    console.log("Format parts the app reads from M5 and M7 (checked here, not imported yet):");
    for (const [part, count] of Object.entries(newParts))
      console.log(`  ${part}: ${count}`);
  }
  // In a run of several files these are checked together below, so the file's own "check it together" lines are left out
  // (as the carry-bonus notes are): an uncommon spell's list and place ids (us-1), a save modifier's raceField (pf-21), a
  // weapon rule's bars and a narrowing armourAllowed (pp-11, pp-12), minor spells known (pp-13), an ability's cap (pp-17).
  const togetherLater = paths.length > 1 ? new Set([...uncommonReferenceNotes([file]), ...knownListNotes([file]), ...abilityCapNotes([file]), ...thingReferenceNotes([file]), ...exceptClassNotes([file]), ...weaponBarAndArmourLibraryNotes([file]), ...saveModifierNotes([file]).filter((n) => n.includes('no kindred'))]) : new Set();
  const notes = [...formatNotes(file).filter((n) => !togetherLater.has(n)), ...entrySizeNotes(entries)];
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
  // An option's `manual` that isn't true or false (ex-7); its `noDefault` mark (PB1, #2545).
  notes.push(...manualNotes(entries), ...noDefaultNotes(entries), ...manualAppliedNotes([{ entries, file }]));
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
  notes.push(...arrivalPlaceNotes(file), ...beingTwiceNotes(file), ...classMarkNotes(entries), ...(paths.length > 1 ? [] : patchedMarkNotes([{ name: meta.name, file, entries }])), ...placeActionNotes(file)); // fxl-4, fxl-8 (FX6); fxb-5 (FX7; #684: several files, together below); SC4 (#912)
  notes.push(...areaNotes(file), ...adventureMarkNotes(file), ...coreNamesToolkitNotes(file), ...repeatedSentenceNotes(entries));
  // The zine's shapes (spec zine-rebuild): a malformed patch into a list (ZS-T1); an entry behind two gates (ZS-T14).
  notes.push(...listFormNotes(file), ...twoGateNotes(file, entries), ...magicTabNotes(file), ...hiddenWeaponNotes(file)); // and the Magic tab's fields (#1738); magic gear with attack numbers (#2669)
  // A kit line's `added` that is not a plain true (cl-5, #610).
  notes.push(...kitAddedNotes(file), ...sceneFormatNotes(file, { stacked, previous: previousFile, picture: picked.picture, several: paths.length > 1 })); // and the new Scene's (PF1 on)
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

  // Each kit's added lines (cl-5, #610): lines the pack wrote where the book prints none, for reviewers to read.
  const kitAdded = kitAddedLines(file);
  if (kitAdded.length > 0)
    console.log(`\nAdded kit lines, per kit (${kitAddedCount(file)}; lines the book doesn't print; reviewers read them):\n${kitAdded.map((m) => `  - ${m}`).join('\n')}`);

  // Every option the app doesn't apply yet (ex-7): listed, not a fault; the app shows them as "Run by hand".
  const manual = manualOptions(entries);
  if (manual.length > 0)
    console.log(`\nRun by hand, the app doesn't apply these yet (${manual.length}):\n${manual.map((m) => `  - ${m}`).join("\n")}`);
  for (const line of noDefaultLines(entries)) console.log(line); // The options a new campaign must pick (brl-3): listed, not a fault.

  // Tables with no description (07, G-44; #592): a list, so the Pack Creator fills each; the GM's list shows a bare name.
  const bare = tablesWithoutDescription(file);
  if (bare.length > 0) console.log(`\nTables with no description; the GM's list shows a bare name (${bare.length}):\n${bare.map((m) => `  - ${m}`).join('\n')}`);

  // Patches into a list (ZS-T1): a list, not a fault, so a slip of the pen shows; the app applies them (cl-3, #607).
  const listForms = listFormLines(file);
  if (listForms.length > 0) console.log(`\nPatches into a list (${listForms.length}):\n${listForms.map((m) => `  - ${m}`).join('\n')}`);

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

  // The reader's notes grouped (I4, #320): the real ones first, then one line with the count, then the expected ones.
  if (warnings.length > 0) {
    const { real, expected } = groupImportNotes(warnings);
    const lines = [...real.map((w) => `  - ${w}`), ...(expected.length > 0 ? [`  ${expectedNotesHead(expected.length)}:`, ...expected.map((w) => `    - ${w}`)] : [])];
    console.log(`\nGood to know (${warnings.length}):\n${lines.join('\n')}`);
  }
  // Shapes the app can't read: a procedure on a place or the rules set (pf-14) and rule text (pf-18). Errors, so the
  // exit code is 1.
  // A patch path that can never be followed (pf-19: a forbidden or empty step) is an error too.
  // So is a rules set's `rolls` with a die the app can't draw or a pass it doesn't know (pf-20).
  // A weather table that is a table of rumours (dec-12 E follow-up): a player rolling the weather would read rumours.
  // An ability's `roll` that isn't a skill's shape (plf-6): the app passes it over, so its row would show no chance.
  // A shop naming no location of its pack (tsn-5): the app can't find it, nor its map number.
  // An entry's `replaces` that would make a rename ambiguous (F4, story 19): an old id still present, its own id, an id
  // two entries claim. A group's `replaces` the same (07 groups[].replaces).
  // A table whose rows the app can't all show (T9), by pack and table id; a place's unknown `exploration` (SB1) or `outdoors` (#2438).
  const formatErrors = accepts.errors([...procedureErrors(file), ...ruleTextErrors(file), ...patchPathErrors(file), ...memberChangeErrors(file), ...rollsErrors(file), ...rumourWeatherErrors(file), ...abilityRollErrors(file), ...shopPlaceErrors(file), ...classMarkErrors(entries, file), ...replacesErrors(entries), ...groupReplacesErrors(file?.groups), ...tableRowErrors(meta.name, file), ...explorationErrors(file), ...outdoorsErrors(file), ...entrySizeErrors(entries)]);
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
// Warnings of all the files together, the exit code stays: a held line naming another file's item (G-228, #192), and words that tell a hidden item (#2285).
const printWarnings = (head, notes) => notes.length > 0 && console.log(`\n${head} (${notes.length}):\n${notes.map((n) => `  - ${n}`).join('\n')}`);
printWarnings('What people carry', accepts.fold(holdsRefNotes(packs).map((n) => `Warning: ${n}`)));
printWarnings('Words that tell a hidden item', accepts.fold(foundLookNotes(packs).map((n) => `Warning: ${n}`)));
if (packs.length > 1) {
  // Same-named options across packs without a ruleKey (07, ruleKey; ruled 2026-11-02). A warning: the exit code stays.
  // A class's raceMaxLevels against every pack's races (pg-2): notes the files alone couldn't show (a race in another
  // file, a clash across packs). Warnings too.
  const alone = new Set(packs.flatMap((p) => classReachNotes(p.entries)));
  const all = packs.flatMap((p) => p.entries);
  // A race's byOption naming an option (cs-5): checked alone an overlay names its base's, so only here is a missing one a note.
  // A key naming a required pack's option, "<pack id>:<option id>=<choice>" (ZS-T3), is the stack's check (pack-stack-names.mjs).
  const unknownOptions = raceOptionNotes(all, true).filter((n) => n.includes("isn't in any of these packs") && !/byOption "([^"]*)"/.exec(n)?.[1].split(',').every(crossPart));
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
  // Minor spells known with no list to read from (pp-13), and an ability's cap naming a condition no pack has (pp-17).
  const [minor, caps] = [knownListNotes(packs.map((p) => p.file), true), abilityCapNotes(packs.map((p) => p.file), true)];
  // A save modifier's raceField no kindred in the stack carries (pf-21).
  const raceFields = saveModifierNotes(packs.map((p) => p.file), true);
  // A manual option a patch in the stack applies (the patch may sit in another pack): only what checking alone didn't say.
  const manualAlone = new Set(packs.flatMap((p) => manualAppliedNotes([p])));
  const manualApplied = manualAppliedNotes(packs).filter((n) => !manualAlone.has(n));
  const library = accepts.fold([...sameNameOptionNotes(packs), ...manualApplied, ...itemClashNotes(packs), ...classReachNotes(all, true).filter((n) => !alone.has(n)), ...unknownOptions, ...gates, ...fieldGates, ...patchLibraryNotes(packs), ...patchedMarkNotes(packs), ...sheet, ...bands, ...uncommon, ...minor, ...caps, ...thingReferenceNotes(packs.map((p) => p.file), true), ...raceFields, ...exceptClassNotes(packs.map((p) => p.file)), ...weaponBarAndArmourLibraryNotes(packs.map((p) => p.file))]);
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
// The stack's own checks (`--stack`): scripts/pack-stack-report.mjs.
if (stacked) for (const print of [printStack, printSceneStack]) print(packs, accepts);
// The side file's own notes and the count of notes it accepted end the run (nothing without a side file).
for (const line of accepts.ending()) console.log(line);
process.exit(Math.max(...results.map((r) => r.code), libraryErrors.length > 0 ? 1 : 0));
