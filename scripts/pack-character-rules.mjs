// PLT6 of spec player-tab (#1829): the pack checker's notes on two rules on characters at one place of one chapter, and
// on a chapter of a setting that isn't one of its groups (a supplement may name one its setting lacks, so it earns none).
// A marked piece is a group, a part, a GM reference panel (on a rules set or at the top level) or a panel's entry with
// `rulesFor: "character"`. One with no chapter or no place, or a value the app doesn't know, is said by the reader of
// the mark (src/modules/library/rulesFor.ts, through the pack reader and pack-reference.mjs), so not here. One pack at
// a time: a supplement's piece stands under its own name, so it never shares a place with the setting's; but the file
// alone doesn't show that a supplement wrote one chapter of the setting by its id and by its name. Notes: the exit code
// stays.
//
// Used by scripts/pack-scene-format.mjs; tested in scripts/pack-character-rules.test.mjs with an invented pack.
import { characterChapters } from '../src/modules/library/characterChapters.ts';
import { requiredIds } from '../src/modules/library/libraryList.ts';
import { readRulesMark } from '../src/modules/library/rulesFor.ts';
import { readGroups } from '../src/modules/library/supplementGroups.ts';
import { writtenForNone } from '../src/modules/library/supplementParts.ts';

const isObject = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);
const isText = (value) => typeof value === 'string' && value.trim() !== '';
const listOf = (owner, part) => (Array.isArray(owner[part]) ? owner[part].filter(isObject) : []);
const label = (piece) => [piece.name, piece.title, piece.heading, piece.id].find(isText)?.trim() ?? '(no name)';

/** Every piece of a file that can carry the mark, as read, each named in words. */
function piecesOf(file) {
  const read = (data, name) => ({ mark: readRulesMark(data).mark, piece: name });
  const panels = [...listOf(file, 'rulesSets').flatMap((rules) => listOf(rules, 'gmReference')), ...listOf(file, 'gmReference')];
  return [
    ...listOf(file, 'groups').map((group) => read(group, `the group "${label(group)}"`)),
    ...listOf(file, 'parts').map((part) => read(part, `the part "${label(part)}"`)),
    ...panels.flatMap((panel) => [
      read(panel, `the panel "${label(panel)}"`),
      ...listOf(panel, 'entries').map((entry) => read(entry, `the entry "${label(entry)}" of the panel "${label(panel)}"`)),
    ]),
  ];
}

/** One line for each chapter a setting lacks, and for each place of a chapter that two or more pieces of the file have. Never throws. */
export function characterRuleNotes(file) {
  if (!isObject(file)) return [];
  const { groups } = readGroups(file.groups ?? []);
  const chapters = characterChapters({ groups, pieces: piecesOf(file) });
  const meta = isObject(file.meta) ? file.meta : {};
  // As the import reads it (packFile.ts): a pack that names no other kind is a setting.
  const kind = meta.kind === 'adventure' || meta.kind === 'homebrew' ? meta.kind : 'setting';
  const setting = writtenForNone({ kind, supplement: { requires: requiredIds(meta.requires), writtenFor: isText(meta.prefers) ? meta.prefers : undefined } });
  const lacks = setting ? chapters.filter((c) => !groups.some((g) => g.name === c.name)) : [];
  const unknown = lacks.map(({ name, packs }) => `rules on characters: the chapter "${name}" isn't one of this setting's groups, so it stands last; named by ${packs[0].pieces.map((p) => p.piece).join(' and ')}.`);
  const twice = chapters.flatMap(({ name, packs }) => {
    const at = new Map();
    for (const { mark, piece } of packs.flatMap((p) => p.pieces)) if (mark.place) at.set(mark.place, [...(at.get(mark.place) ?? []), piece]);
    return [...at]
      .filter(([, pieces]) => pieces.length > 1)
      .map(([place, pieces]) => `rules on characters: ${pieces.join(' and ')} have one place, ${place}, in the chapter "${name}"; give each its own.`);
  });
  return [...unknown, ...twice];
}
