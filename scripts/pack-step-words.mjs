// The pack checker's notes on the words of a creation step (#2492; 07, "The words of a creation step"): the marks `step`,
// `choice` and `optionalRule` on an entry of a GM reference panel (on a rules set or at the top level), on an ability of a
// class or a kindred (the step "spells" alone, #2501), or on one `lead` block inside such an entry's text. What the app can't use is noted: a `step` that is no creation step, an
// `optionalRule` that names nothing, a `choice` with no `step` or that is no method of the option, a mark in a panel that
// is the GM's alone, and a page on the methods, or on the alignments (`who`, #2500), that leaves one of them out. Notes only: the exit code stays as it was.
//
// Used by scripts/pack-format.mjs; tested in scripts/pack-step-words.test.mjs with invented packs.
import { specParts } from '../src/modules/library/optionGate.ts';
import { panelOpenToPlayers } from '../src/modules/library/packFile.ts';
import { alignmentNames } from './pack-creation.mjs';

const isObject = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);
const isText = (value) => typeof value === 'string' && value.trim() !== '';
const listOf = (value) => (Array.isArray(value) ? value.filter(isObject) : []);
const MARKS = ['step', 'choice', 'optionalRule'];
const marked = (piece) => isObject(piece) && MARKS.some((mark) => piece[mark] !== undefined);

/** The methods a player may pick among: every choice another choice of a `creation-method` option lists. */
function methodsOf(file) {
  const choices = listOf(file.options).filter((o) => o.ruleKey === 'creation-method').flatMap((o) => listOf(o.choices));
  const picked = new Set(choices.flatMap((c) => (Array.isArray(c.methods) ? c.methods : [])));
  return choices.map((c) => c.id).filter((id) => isText(id) && picked.has(id));
}

/** Every panel of the file with its name, its rules set's first. */
function panelsOf(file) {
  const named = (where, top) => (panel, i) => ({ panel, top, where: `${where}, panel ${isText(panel.title) ? `"${panel.title.trim()}"` : isText(panel.id) ? `"${panel.id.trim()}"` : `#${i + 1}`}` });
  return [
    ...listOf(file.rulesSets).flatMap((rules) => listOf(rules.gmReference).map(named(`rulesSets: "${isText(rules.id) ? rules.id : '(no id)'}": gmReference`, false))),
    ...listOf(file.gmReference).map(named('gmReference', true)),
  ];
}

/** Every ability of the file's classes and kindreds with its owner's name, and whether the owner has first spells. */
function abilitiesOf(file) {
  const named = (list) => (owner) => {
    const more = [owner.optionalAbilities, ...(isObject(owner.byOption) ? Object.values(owner.byOption) : [])].filter(isObject);
    const magic = [owner, ...more].flatMap((o) => (list === 'races' ? [o] : [o.spellcasting].filter(isObject)));
    const spells = magic.some((m) => m.firstSpells !== undefined || m.known !== undefined);
    return [owner, ...more].flatMap((o) => listOf(o.abilities)).map((ability, i) => ({ ability, spells, at: `${list}: "${isText(owner.id) ? owner.id : '(no id)'}", ability ${isText(ability.name) ? `"${ability.name.trim()}"` : `#${i + 1}`}` }));
  };
  return [...listOf(file.classes).flatMap(named('classes')), ...listOf(file.races).flatMap(named('races'))];
}

/** `steps`: the creation steps' names (pack-format.mjs, CREATION_STEPS). Never throws on odd input. */
export function stepWordNotes(file, steps) {
  if (!isObject(file)) return [];
  const notes = [];
  const methods = methodsOf(file);
  const options = new Map(listOf(file.options).map((o) => [o.id, listOf(o.choices).map((c) => c.id)]));
  // An option of another pack this one needs can't be looked up here.
  const alone = !(isObject(file.meta) && Array.isArray(file.meta.requires) && file.meta.requires.length > 0);
  const same = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();
  const alignments = [...alignmentNames(file)];
  const told = new Set();
  const toldAlignments = [];
  let page = false;
  let chapter = false;

  const ruleNotes = (at, value) => {
    const named = Array.isArray(value) ? value : [value];
    if (named.length === 0 || !named.every(isText)) return notes.push(`${at}: optionalRule should be an option's id, or a list of them; a step never shows these words.`);
    for (const { option, choice, pack } of named.flatMap((spec) => specParts(spec))) {
      if (pack || !alone) continue;
      if (!options.has(option)) notes.push(`${at}: optionalRule names "${option}", which isn't an option in this pack; a step never shows these words.`);
      else if (!options.get(option).includes(choice || 'on')) notes.push(`${at}: optionalRule names the choice "${choice || 'on'}" of "${option}", which it doesn't have; a step never shows these words.`);
    }
  };
  const markNotes = (at, piece, open) => {
    if (piece.optionalRule !== undefined) ruleNotes(at, piece.optionalRule);
    if (piece.step === undefined) {
      if (piece.choice !== undefined) notes.push(`${at}: choice says which choice of a step the words belong to, but there is no step.`);
      return;
    }
    if (!steps.includes(piece.step)) return notes.push(`${at}: step ${JSON.stringify(piece.step)} isn't a creation step (${steps.join(', ')}); the words show on none.`);
    if (!open) notes.push(`${at}: is marked for the step "${piece.step}", but its panel is the GM's alone, so it never shows there.`);
    if (piece.step === 'who') {
      if (piece.choice !== undefined && !(isText(piece.choice) && (alignments.length === 0 || alignments.some((name) => same(name, piece.choice))))) {
        if (alone) notes.push(`${at}: choice ${JSON.stringify(piece.choice)} isn't one of the setting's alignments (${alignments.join(', ')}); the words never show.`);
        return;
      }
      if (!open) return;
      chapter = true;
      if (piece.choice !== undefined) toldAlignments.push(piece.choice);
      return;
    }
    if (piece.step !== 'method') return;
    if (piece.choice !== undefined && !methods.includes(piece.choice)) {
      if (alone) notes.push(`${at}: choice ${JSON.stringify(piece.choice)} isn't a method a player may pick (the choices a "creation-method" option lists in methods); the words never show.`);
      return;
    }
    if (!open) return;
    page = true;
    if (piece.choice !== undefined) told.add(piece.choice);
  };

  /** The marks of one piece (a panel's entry, an ability), on it or on a lead block of its text. */
  const pieceNotes = (at, piece, text, read) => {
    if (marked(piece)) read(at, piece);
    const blocks = isObject(text) ? listOf(text.blocks) : [];
    blocks.filter(marked).forEach((block) => {
      if (!isText(block.lead)) return notes.push(`${at}: a mark for a creation step stands on a block that isn't a lead; it is read on a whole entry or on a lead block alone.`);
      if (piece.step !== undefined) return notes.push(`${at}, "${block.lead.trim()}": the whole entry has a step, so the mark inside it isn't read.`);
      read(`${at}, "${block.lead.trim()}"`, block);
    });
  };

  for (const { panel, where, top } of panelsOf(file)) {
    // At the top level a list hides only the fields it names (gearRules.ts, panelClosed).
    const open = panelOpenToPlayers(panel) || (top && Array.isArray(panel.gmOnly) && !panel.gmOnly.includes('entries'));
    listOf(panel.entries).forEach((entry, i) => {
      const at = `${where}, entry ${isText(entry.heading) ? `"${entry.heading.trim()}"` : `#${i + 1}`}`;
      pieceNotes(at, entry, entry.text, (where, piece) => markNotes(where, piece, open));
    });
  }
  for (const { ability, at, spells } of abilitiesOf(file)) {
    pieceNotes(at, ability, ability.note, (where, piece) => {
      if (piece.step === undefined || !steps.includes(piece.step)) return markNotes(where, piece, true);
      if (piece.optionalRule !== undefined) ruleNotes(where, piece.optionalRule);
      if (piece.step !== 'spells') notes.push(`${where}: step "${piece.step}" isn't read on an ability; only "spells" is, so the words show on no step.`);
      else if (piece.choice !== undefined) notes.push(`${where}: choice isn't read on an ability; the words show whatever is picked.`);
      else if (!spells && alone) notes.push(`${where}: is marked for the step "spells", but its class or kindred has no first spells, so it never shows there.`);
    });
  }
  if (page && alone) for (const method of methods.filter((m) => !told.has(m))) notes.push(`step "method": the page says nothing of the method "${method}"; its tile shows the app's own lines alone.`);
  if (chapter && alone) {
    if (toldAlignments.length === 0) notes.push('step "who": no words are marked with an alignment (choice), so none of the marked words show.');
    else for (const name of alignments.filter((a) => !toldAlignments.some((t) => same(t, a)))) notes.push(`step "who": the chapter says nothing of the alignment "${name}"; its tile opens the alignmentNotes alone.`);
  }
  return notes;
}
