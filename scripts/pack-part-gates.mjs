// One gate per entry (ZS-T14, ruled by the driver 2026-12-04; docs/specs/zine-rebuild.md, "Parts and gates"): an
// article's buyable things sit in its `rules` part under the article's option, its creatures, GM tables and advice in
// its `toolkit` part with no option, an adventure part's entries under the part alone (sp-13). An entry in a `toolkit`
// or `adventure` part that also carries an `option` sits behind two switches (the GM allows the part AND switches the
// option on), so it is noted. Options themselves are left to the parts notes (an option in a toolkit part; an
// adventure's own rules, which name their part by design). One file alone; notes, never errors. Used by
// scripts/check-pack.mjs; tested in scripts/pack-zine-shapes.test.mjs (invented packs).
import { entryOptionSpec } from '../src/modules/library/optionGate.ts';
import { PACK_PARTS } from '../src/modules/library/packFile.ts';

const isObject = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);
const isText = (value) => typeof value === 'string' && value.trim() !== '';
const PART_OF = new Map(Object.entries(PACK_PARTS).map(([part, kind]) => [kind, part]));

/** The gated parts by id: `toolkit` and `adventure` (a `rules` part never gates its entries). */
function gatedParts(file) {
  const parts = isObject(file) && Array.isArray(file.parts) ? file.parts.filter(isObject) : [];
  return new Map(parts.filter((p) => isText(p.id) && (p.kind === 'toolkit' || p.kind === 'adventure')).map((p) => [p.id.trim(), p]));
}

/** An entry behind two gates: a toolkit or adventure part, and its own option. entries: as the app's reader returns them. */
export function twoGateNotes(file, entries) {
  const gated = gatedParts(file);
  if (gated.size === 0) return [];
  const notes = [];
  for (const entry of entries.filter((e) => e.kind !== 'option' && e.kind !== 'patch')) {
    const part = isText(entry.data?.part) ? gated.get(entry.data.part.trim()) : undefined;
    const option = part ? entryOptionSpec(entry.data) : '';
    if (!option) continue;
    const name = isText(part.name) ? part.name.trim() : part.id;
    notes.push(`${PART_OF.get(entry.kind) ?? entry.kind}: "${entry.packEntryId}" is in "${name}", ${part.kind === 'adventure' ? 'an' : 'a'} ${part.kind} part, and behind the option "${option}" too, so it needs two switches. Keep one gate: the part alone, or the option with the entry in a rules part (ZS-T14).`);
  }
  return notes;
}
