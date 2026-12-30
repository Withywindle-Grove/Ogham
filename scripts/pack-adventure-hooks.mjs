// The pack checker's notes on an adventure's hooks (docs/design/rulings/dec-pack-formats-2026-11-11.md, pf-7 and
// pf-7a): a `giverNpcId` that names no npc in this pack; and a hook whose `name` holds a giver's name that players may not
// read (raq-5, #2418), since a send copies the hook's name to their devices. Each entry's shape is the importer's to say (dec-12 piece B:
// the importer reads them with src/modules/library/adventureHooks.ts and its notes are the import's warnings, which
// the checker prints), so it isn't said twice here. An `[[adventureHook:id|label]]` link that names no hook is said
// by the link check (scripts/pack-town.mjs), with every other kind of link (pf-5a). Warnings only; nothing blocks.
//
// Used by scripts/pack-format.mjs; tested in scripts/pack-adventure-hooks.test.mjs with invented packs.
import { giverIsGms, readAdventureHooks } from '../src/modules/library/adventureHooks.ts';
import { plainLinks } from '../src/modules/library/linkMarks.ts';
import { nameIn } from './pack-person-boxes.mjs';

const isObject = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);
const isText = (value) => typeof value === 'string' && value.trim() !== '';

/**
 * The giver's printed names that players may not read: none for a giver they may. A person's name is hidden when the
 * giver is the GM's (`giverIsGms`), and when the pack writes another for players (`playerView.name`, 07 §5).
 */
function hiddenNames(file, written, hook, npc) {
  const forPlayers = npc && isObject(npc.playerView) && isText(npc.playerView.name);
  if (!forPlayers && !giverIsGms(file, written, hook.giverNpcId)) return [];
  return (npc ? [npc.name, npc.shortName] : [hook.giver?.name]).filter(isText);
}

/** Everything this file checks. */
export function adventureHookNotes(file) {
  if (!isObject(file)) return [];
  const { hooks } = readAdventureHooks(file);
  const notes = [];
  // The first of a repeated id is the one the importer keeps, for a person and for a hook.
  const firstById = (list) => new Map((Array.isArray(list) ? list : []).filter((e) => isObject(e) && isText(e.id)).map((e) => [e.id.trim(), e]).reverse());
  const npcs = firstById(file.npcs);
  const written = firstById(file.adventureHooks);
  for (const hook of hooks) {
    if (hook.giverNpcId && !npcs.has(hook.giverNpcId)) notes.push(`adventureHooks: "${hook.id}": giverNpcId "${hook.giverNpcId}" names no npc in this pack; the GM sees no one giving it.`);
    const name = plainLinks(hook.name);
    if (hiddenNames(file, written.get(hook.id), hook, npcs.get(hook.giverNpcId)).some((hidden) => nameIn(hidden).test(name)))
      notes.push(`adventureHooks: "${hook.id}": its name has its giver's name in it, which the pack keeps from players; sent, players read it. Write the person's playerView.name in its place, or the book's label alone ("Requests").`);
  }
  return notes;
}
