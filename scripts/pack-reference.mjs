// The pack checker's checks for the GM reference panels (`gmReference` on a rules set; ruled 2026-11-01, M5 gate B4,
// G-45; docs/07): 07 says pack:check warns when a panel has no entries or an entry has no text. It also says when
// the field isn't a list of panels, or a panel has no title (the screen would leave it out). Nothing here blocks
// an import: the app leaves such panels and entries out. A panel's `gmOnly` must be true or false; anything else is
// warned about, and the panel stays the GM's. The format's default (7c-18, 2026-12-03, replacing 2026-11-07's): a panel
// is player-readable unless it carries `"gmOnly": true`. Nothing here reads that default, and the app opens no panel to
// players yet (11 G-247), so every panel stays the GM's today.
//
// The gear mark (`rulesFor`, B1 of spec pack-tab-lists-and-rules): a panel or one of its entries may carry it; a value
// the app doesn't know, or a rule on characters with no chapter or place (#1829), is a note (`panelMarkNotes`, read
// through src/modules/library/rulesFor.ts), here and on the top-level panels (scripts/pack-additions.mjs). A part's and a group's are the pack reader's notes.
//
// Used by scripts/pack-format.mjs; tested in scripts/pack-reference.test.mjs with invented packs.
import { readRulesMark } from '../src/modules/library/rulesFor.ts';

const isObject = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);
const isText = (value) => typeof value === 'string' && value.trim() !== '';
/** A panel entry's text: words, or the book's blocks `{ blocks: [ … ] }` (pf-18; the GM reference reads them as words). */
export const isPanelText = (text) => isText(text) || (isObject(text) && Array.isArray(text.blocks) && text.blocks.length > 0);
const label = (entry) => (isText(entry.id) ? entry.id : isText(entry.name) ? entry.name : '(no id)');

/** What is off in a panel's mark and in its entries' (readRulesMark). `where` names the panel. */
export function panelMarkNotes(panel, where) {
  if (!isObject(panel)) return [];
  const own = readRulesMark(panel).notes.map((note) => `${where}: ${note}`);
  const entries = (Array.isArray(panel.entries) ? panel.entries : []).flatMap((entry, e) => {
    if (!isObject(entry)) return [];
    const which = `${where}, entry ${isText(entry.heading) ? `"${entry.heading.trim()}"` : `#${e + 1}`}`;
    return readRulesMark(entry).notes.map((note) => `${which}: ${note}`);
  });
  return [...own, ...entries];
}

/** Every rules set's gmReference panels. Never throws on odd input. */
export function gmReferenceNotes(file) {
  if (!isObject(file) || !Array.isArray(file.rulesSets)) return [];
  const notes = [];
  for (const rules of file.rulesSets.filter(isObject)) {
    if (rules.gmReference === undefined) continue;
    const where = `rulesSets: "${label(rules)}": gmReference`;
    if (!Array.isArray(rules.gmReference)) {
      notes.push(`${where} should be a list of panels, each { id, title, entries }.`);
      continue;
    }
    rules.gmReference.forEach((panel, p) => {
      if (!isObject(panel)) return notes.push(`${where}, panel #${p + 1} isn't a panel; it won't show.`);
      const name = isText(panel.title) ? `"${panel.title.trim()}"` : isText(panel.id) ? `"${panel.id.trim()}"` : `#${p + 1}`;
      if (!isText(panel.title)) notes.push(`${where}, panel ${name} has no title; it won't show.`);
      if (panel.gmOnly !== undefined && typeof panel.gmOnly !== 'boolean') notes.push(`${where}, panel ${name}: gmOnly should be true or false; it stays the GM's.`);
      notes.push(...panelMarkNotes(panel, `${where}, panel ${name}`));
      const entries = Array.isArray(panel.entries) ? panel.entries : [];
      if (entries.length === 0) return notes.push(`${where}, panel ${name} has no entries; it won't show.`);
      entries.forEach((entry, e) => {
        const which = isObject(entry) && isText(entry.heading) ? `"${entry.heading.trim()}"` : `#${e + 1}`;
        if (!isObject(entry) || !isPanelText(entry.text)) notes.push(`${where}, panel ${name}, entry ${which} has no text.`);
      });
    });
  }
  return notes;
}
