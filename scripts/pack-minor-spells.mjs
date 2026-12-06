// The pack checker's note on minor spells known with no list to read from (pp-13, ticket #625;
// docs/specs/player-pack-loop.md; 07 `spellcasting.known.listId`). A class's `spellcasting.known` (written on the class,
// or added by a patch, ZS-T1's third form) picks its minor spells from `known.listId`, else from the class's own
// `spellcasting.listId`. The note names a `known` with neither, and a list id that no spell list has.
// `knownListNotes(files, together)`: checked alone, a list (or the class a patch reaches) this file lacks may be in a
// pack it goes with (an overlay reads its base's lists), so only a `known` naming no list at all is noted; checked
// together (`together`), a list no file has, or a class a patch reaches that no file has, is noted too.
// Warnings only. Used by scripts/pack-format.mjs and scripts/check-pack.mjs; tested in scripts/pack-minor-spells.test.mjs.

const isObject = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);
const text = (value) => (typeof value === 'string' ? value.trim() : '');
const entriesOf = (file, part) => (isObject(file) && Array.isArray(file[part]) ? file[part].filter(isObject) : []);
const label = (entry) => text(entry.id) || text(entry.name) || '(no id)';
/** A class's own list ids: `spellcasting.listId`, one id or a list (cl-4). */
const ownLists = (casting) => (Array.isArray(casting?.listId) ? casting.listId.map(text).filter(Boolean) : text(casting?.listId) ? [text(casting.listId)] : []);

/** The `known` a patch's change adds or sets, with the list ids it writes beside it, or null. */
function patchedKnown(change) {
  if (!isObject(change)) return null;
  for (const [path, value] of Object.entries(change)) {
    if (path.trim() === 'spellcasting' && isObject(value) && isObject(value.known)) return { known: value.known, lists: ownLists(value) };
    if (path.trim() === 'spellcasting.known' && isObject(value) && !('delta' in value) && !('times' in value)) return { known: value, lists: [] };
  }
  return null;
}

/** Notes on `known` with no list to read from. files: one file alone, or every file checked together. */
export function knownListNotes(files, together = false) {
  const lists = new Set(files.flatMap((f) => entriesOf(f, 'spellLists')).map(label));
  const classes = new Map(files.flatMap((f) => entriesOf(f, 'classes')).map((c) => [label(c), c]));
  const NONE = 'has no list to pick its minor spells from: give known.listId (or spellcasting.listId) (pp-13).';
  const notes = [];
  const listNotes = (at, ids) => (together ? ids.filter((id) => !lists.has(id)).map((id) => `${at}: known picks from "${id}", a spell list that isn't in any of these packs (pp-13).`) : []);
  for (const file of files) {
    for (const klass of entriesOf(file, 'classes')) {
      const casting = klass.spellcasting;
      if (!isObject(casting) || !isObject(casting.known)) continue;
      const at = `classes: "${label(klass)}"`;
      const ids = text(casting.known.listId) ? [text(casting.known.listId)] : ownLists(casting);
      if (ids.length === 0) notes.push(`${at}: spellcasting.known ${NONE}`);
      else notes.push(...listNotes(at, ids));
    }
    entriesOf(file, 'patches').forEach((patch, i) => {
      const added = patchedKnown(patch.change);
      if (!added) return;
      const at = `patches #${i + 1}`;
      if (text(added.known.listId)) return void notes.push(...listNotes(at, [text(added.known.listId)]));
      if (added.lists.length > 0) return void notes.push(...listNotes(at, added.lists));
      // No list in the patch: the class it reaches must have its own.
      const ids = isObject(patch.match) && Array.isArray(patch.match.ids) ? patch.match.ids.map(text).filter(Boolean) : [];
      if (ids.length === 0) return void notes.push(`${at}: the known it adds ${NONE}`);
      for (const id of ids) {
        const klass = classes.get(id);
        if (!klass) {
          if (together) notes.push(`${at}: the known it adds names no list, and the class "${id}" isn't in any of these packs, so its spellcasting.listId can't be read (pp-13).`);
        }
        else {
          const own = ownLists(klass.spellcasting);
          if (own.length === 0) notes.push(`${at}: the known it adds to "${id}" ${NONE}`);
          else notes.push(...listNotes(at, own));
        }
      }
    });
  }
  return notes;
}
