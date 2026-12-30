// The pack checker's notes on a person's box in a place's book text (spb-1, #2058; 07 §2 "Marks in a place's book text",
// §5 `playerView.description`). When the GM shows such a box, players get the person's name and the description for
// players, never the box's own words (`playerView.name`, spb-2, else `name`). So these are worth a look:
// - a person whose box the GM can show (`tap.npc`, with an `id`) and who has no description players may read;
// - a box the GM can show that is titled with a person's name and does not say it is that person's (`tap.npc`): it reads
//   as any other box, and its words go to players whole;
// - on a person or a stat block, a `playerView.name` players can't be given (not words, over 200 characters, or kept for
//   the GM by `gmOnly`);
// - the printed name of one with a `playerView.name` in words players may get: their description, their picture's
//   words, or a row of a place's text the GM can show (a table named by id is not looked into);
// - a stat block of a person who has a `playerView.name` (named by the person's `statBlockId`, or with their name), and
//   none of its own.
// Notes only: nothing blocks an import, and the exit code stays.
//
// Used by scripts/check-pack.mjs through scripts/pack-scene-format.mjs; tested in scripts/pack-person-boxes.test.mjs.
import { isDangerTap } from '../src/modules/expedition/bookRows.ts';

const isObject = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);
const isText = (value) => typeof value === 'string' && value.trim() !== '';
const listOf = (value) => (Array.isArray(value) ? value : []);
const label = (entry) => (isText(entry.id) ? entry.id.trim() : isText(entry.name) ? entry.name.trim() : '(no id)');
const plain = (words) => words.trim().toLowerCase();

/** Whether a title is this name, or starts with it and goes on past a word's end ("Wren, Lantern Warden"). */
const titledWith = (title, name) => plain(title).startsWith(plain(name)) && !/^[-\p{L}\p{N}]/u.test(plain(title).slice(plain(name).length));

/** A block's own words, marks and ids left out. */
const wordsOf = (block) =>
  typeof block === 'string' ? [block] : Array.isArray(block) ? block.flatMap(wordsOf) : isObject(block) ? Object.entries(block).flatMap(([key, value]) => (['id', 'tap', 'tableRef', 'statLine', 'statBlockId', 'source'].includes(key) ? [] : wordsOf(value))) : [];

const escaped = (words) => words.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** The name, whole, as written or in capitals: "Ash" is not in "full of ash". */
export const nameIn = (name) => new RegExp(`(?<![\\p{L}\\p{N}])(?:${escaped(name.trim())}|${escaped(name.trim().toUpperCase())})(?![\\p{L}\\p{N}])`, 'u');

/** The notes on the people, or the creatures (`list`), with a name for players (spb-2). */
function aliasNotes(list, people, rows) {
  return people.flatMap((person) => {
    const alias = isObject(person.playerView) ? person.playerView.name : undefined;
    if (alias === undefined || alias === null || (typeof alias === 'string' && !alias.trim())) return [];
    const at = `${list}: "${label(person)}"`;
    const kept = Array.isArray(person.gmOnly) && person.gmOnly.includes('playerView');
    if (!isText(alias) || [...alias.trim()].length > 200 || kept) return [`${at}: playerView.name should be words, 200 characters or fewer, and not kept by gmOnly; until then players get no name for them at all.`];
    if (!isText(person.name)) return [];
    // The short name too: an encounter names a creature by it.
    const names = [person.name, person.shortName].filter(isText).map(nameIn);
    const printed = { test: (words) => names.some((name) => name.test(words)) };
    if (names[0].test(alias)) return [`${at}: playerView.name has the printed name in it, so players read the name it should hide.`];
    const told = [['playerView.description', person.playerView.description], ['imageAlt', person.imageAlt]].filter(([, words]) => isText(words) && printed.test(words)).map(([field]) => field);
    const ids = [person.id, ...listOf(person.replaces)];
    const read = (row) => (row.of[list].some((id) => ids.includes(id)) ? row.own[list] : row.words);
    const shown = rows.filter((row) => read(row).some((words) => printed.test(words))).map((row) => row.at);
    return [
      ...(told.length ? [`${at}: ${told.join(' and ')} has the printed name, and players read it; write it with playerView.name.`] : []),
      ...(shown.length ? [`${at}: ${shown.length === 1 ? 'a row' : `${shown.length} rows`} the GM can show has the printed name (${shown.slice(0, 3).join('; ')}${shown.length > 3 ? '; …' : ''}); shown, players read it.`] : []),
    ];
  });
}

/** One file's notes on the boxes of its people. */
export function personBoxNotes(file) {
  if (!isObject(file)) return [];
  const people = listOf(file.npcs).filter((p) => isObject(p) && isText(p.id));
  const notes = [];
  const boxed = new Set();
  // Each row the GM can show: its words, whose box it is (`of`), and what players read of the row's own words when it is
  // theirs (`own`): none of a person's, and a creature's without the title, which goes out as the name for players.
  const rows = [];
  for (const place of listOf(file.locations).filter(isObject)) {
    const blocks = isObject(place.gm) && isObject(place.gm.text) ? listOf(place.gm.text.blocks) : [];
    blocks.forEach((block, i) => {
      if (isObject(block) && isText(block.id) && !isDangerTap(block.tap)) {
        const box = listOf(block.box);
        const isPersons = box.length > 0 && isObject(block.tap) && isText(block.tap.npc);
        const of = { npcs: isPersons ? [block.tap.npc.trim()] : [], statBlocks: box.flatMap((b) => (isObject(b) && isText(b.statBlockId) ? [b.statBlockId.trim()] : [])) };
        rows.push({ at: `"${label(place)}" block ${i + 1}`, of, own: { npcs: [], statBlocks: isPersons ? [] : wordsOf(box) }, words: isPersons ? [] : wordsOf(block) });
      }
      if (!isObject(block) || !Array.isArray(block.box) || !isText(block.id) || isDangerTap(block.tap)) return;
      if (isObject(block.tap) && 'npc' in block.tap) {
        if (isText(block.tap.npc)) boxed.add(block.tap.npc.trim());
        return;
      }
      const named = isText(block.title) ? people.find((p) => isText(p.name) && titledWith(block.title, p.name)) : undefined;
      if (named) notes.push(`locations: "${label(place)}": gm.text block ${i + 1}: the box "${block.title.trim()}" has the name of person "${label(named)}" and no "tap": { "npc": "${label(named)}" }; shown, its words go to the players whole.`);
    });
  }
  for (const person of people) {
    const ids = [person.id, ...listOf(person.replaces)].filter(isText).map((id) => id.trim());
    if (!ids.some((id) => boxed.has(id))) continue;
    const looks = isObject(person.playerView) ? person.playerView.description : undefined;
    const kept = Array.isArray(person.gmOnly) && person.gmOnly.includes('playerView');
    const alias = isObject(person.playerView) ? person.playerView.name : undefined;
    const mark = person.gmOnly;
    if (Array.isArray(mark) ? mark.includes('name') && !isText(alias) : mark !== undefined && mark !== false) {
      notes.push(`npcs: "${label(person)}" has a box with an id, and gmOnly keeps the person or the name for the GM; the box can't be shown to players.`);
      continue;
    }
    if (!isText(looks) || kept) notes.push(`npcs: "${label(person)}" has a box the GM can show and no playerView.description players may read; shown, the box gives players the name alone.`);
  }
  // An encounter and the party's XP name a person by their stat block, where they have one.
  const veiled = people.filter((p) => isText(p.name) && isObject(p.playerView) && isText(p.playerView.name));
  const nameKept = (b) => Array.isArray(b.gmOnly) && b.gmOnly.includes('name');
  for (const block of listOf(file.statBlocks).filter((b) => isObject(b) && isText(b.name) && !nameKept(b) && !(isObject(b.playerView) && isText(b.playerView.name)))) {
    const called = (entry) => [entry.name, entry.shortName].filter(isText).map(plain);
    const same = veiled.find((p) => (isText(p.statBlockId) && p.statBlockId.trim() === label(block)) || called(p).some((name) => called(block).includes(name)));
    if (same) notes.push(`statBlocks: "${label(block)}" is person "${label(same)}", who has a playerView.name, and has none of its own; players read the stat block's name in an encounter and in the party's XP.`);
  }
  return [...notes, ...aliasNotes('npcs', people, rows), ...aliasNotes('statBlocks', listOf(file.statBlocks).filter((b) => isObject(b) && isText(b.id)), rows)];
}
