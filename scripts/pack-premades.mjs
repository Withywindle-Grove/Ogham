// The pack checker's note on an adventure's premades across a stack (07 §11, §13; spec adventure-format B3, ticket
// #374): a premade's `classRef` or an `itemRefs` entry, written "<meta.id>:<id>", that resolves in no pack of the stack
// (no pack with that meta.id, or that pack has no such class or item). Each premade's own shape (a ref not written
// "<pack id>:<id>", its level, its use) is the importer's to say (src/modules/library/keptParts.ts), so it isn't said
// twice here. Run with `--stack` only: a file alone can't show the packs its premades name. Notes; the exit code stays.
//
// Used by scripts/check-pack.mjs; tested in scripts/pack-premades.test.mjs with invented packs.
import { packIdOf } from './pack-stack.mjs';

const isObject = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);
const isText = (value) => typeof value === 'string' && value.trim() !== '';
const idsOf = (file, part) => new Set((isObject(file) && Array.isArray(file[part]) ? file[part] : []).filter((e) => isObject(e) && isText(e.id)).map((e) => e.id.trim()));

/** Each premade reference in the stack that names a class or item no pack of the stack holds. */
export function premadeRefNotes(packs) {
  const held = new Map(packs.map((p) => [packIdOf(p), { classes: idsOf(p.file, 'classes'), items: idsOf(p.file, 'items') }]));
  const notes = [];
  for (const pack of packs) {
    const premades = isObject(pack.file) && Array.isArray(pack.file.premades) ? pack.file.premades.filter(isObject) : [];
    premades.forEach((premade, index) => {
      const at = `${pack.name}, premades: "${isText(premade.id) ? premade.id.trim() : `entry ${index + 1}`}"`;
      const refs = [
        ...(isText(premade.classRef) ? [{ field: 'classRef', ref: premade.classRef.trim(), part: 'classes', word: 'a class' }] : []),
        ...(Array.isArray(premade.itemRefs) ? premade.itemRefs.filter(isText).map((ref) => ({ field: 'itemRefs', ref: ref.trim(), part: 'items', word: 'an item' })) : []),
      ];
      for (const { field, ref, part, word } of refs) {
        const [packId, id] = ref.split(':');
        if (!packId || !id) continue;
        const named = held.get(packId);
        if (!named) notes.push(`${at}: ${field} "${ref}" names the pack "${packId}", which isn't in this stack.`);
        else if (!named[part].has(id)) notes.push(`${at}: ${field} "${ref}" names "${id}", which isn't ${word} of "${packId}".`);
      }
    });
  }
  return notes;
}
