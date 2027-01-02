// The book's whole words of an optional rule (#2493; std-39): each entry of the packs' GM reference panels that carries the
// rule's mark (`optionalRule`; 07, "The words of a creation step"), or one marked `lead` block inside such an entry. The
// GM reads them behind the rule's ⓘ, where the rule is switched, so they are read while it is off too. That is what sets
// this reader apart from `stepWords`, which a player's page reads: it shows the words only while the rule is on, and never
// those of a panel that is the GM's alone. The screens that draw these words are the GM's, and the database sends a player
// no such panel (hard rule 5). Pure; `ruleSourcesOf` hands each pack's words out with its rules.
import { entryOf, panelEntries, panelsOf, type Panel } from './gearRules.ts';
import { plainTrimmed } from './linkMarks.ts';
import { specParts } from './optionGate.ts';
import type { PackEntry } from './packFile.ts';
import { isRuleTextBlocks } from './ruleText.ts';
import { leadName, type StepSection } from './stepWords.ts';

/** What the packs' books say of one rule. */
export interface RuleWords {
  /** Each marked piece under its own heading: the rule's own pack first, then the others, each in its own order. */
  sections: StepSection[];
  /** The packs' tables, for one that the words name by its id. */
  tables: readonly (PackEntry & { packId: string })[];
}

/** One pack as this reader takes it: its entries as written, and its optional rules by every id they go by. */
export interface WordsPack {
  packId: string;
  entries: readonly PackEntry[];
  rules: readonly { id: string; replaces?: readonly string[] }[];
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

/** The first printed page among a panel's entries; after every other where it names none. */
const firstPage = (panel: Panel): number => Math.min(...panelEntries(panel).map((e) => Number(/\bpp?\.\s*(\d+)/.exec(typeof e.source === 'string' ? e.source : '')?.[1] ?? Infinity)), Infinity);

/**
 * A pack's panels in the book's order: a rules set's as its file lists them, then those of their own by their first page,
 * because the database gives entries back in no set order.
 */
function inBookOrder(panels: readonly Panel[]): Panel[] {
  const own = panels.filter((p) => p.top).map((panel) => ({ panel, page: firstPage(panel) }));
  own.sort((a, b) => (a.page === b.page ? a.panel.key.localeCompare(b.panel.key) : a.page - b.page));
  return [...panels.filter((p) => !p.top), ...own.map((o) => o.panel)];
}

/**
 * Every rule's words, by its pack's id and then its own. `packs`: top of the stack first. `packOf`: the pack a mark names
 * ("fen-rules:tides=on"). A mark with no pack names a rule of its own pack, else the first pack's that has it, as the
 * campaign's choices are read. A panel that two packs hold is read once, from the pack on top.
 */
export function ruleWordsOf(packs: readonly WordsPack[], packOf: (id: string) => string | undefined): Map<string, Record<string, RuleWords>> {
  const ruleIn = (pack: WordsPack | undefined, id: string) => pack?.rules.find((r) => r.id === id || r.replaces?.includes(id));
  /** The rules a mark names, each "<pack's id> <rule's id>". */
  const named = (pack: WordsPack, mark: unknown): string[] =>
    [...new Set((Array.isArray(mark) ? mark : [mark]).flatMap((spec) => specParts(spec)).flatMap((part) => {
      const homes = part.pack ? packs.filter((p) => p.packId === packOf(part.pack!)) : [pack, ...packs];
      const home = homes.find((p) => ruleIn(p, part.option));
      return home ? [`${home.packId} ${ruleIn(home, part.option)!.id}`] : [];
    }))];

  const found: { rule: string; section: StepSection }[] = [];
  const read = new Set<string>();
  for (const pack of packs) {
    // As they are read for the rules on characters: a panel that an option switches off is read too.
    for (const panel of inBookOrder(panelsOf(pack.entries, 'character'))) {
      if (read.has(panel.key)) continue;
      read.add(panel.key);
      const title = plainTrimmed(panel.data.title ?? panel.data.name);
      panelEntries(panel).forEach((entry, i) => {
        const key = `${pack.packId}:${panel.key}:${i}`;
        const add = (rules: readonly string[], at: string, heading: string, text: unknown, table?: unknown) => {
          const said = rules.length > 0 ? entryOf(at, heading || null, text, entry.source, table) : null;
          if (said) for (const rule of rules) found.push({ rule, section: { key: at, packId: pack.packId, title: heading || title, chapter: null, gmOnly: false, entries: [said] } });
        };
        const whole = entry.optionalRule === undefined ? [] : named(pack, entry.optionalRule);
        add(whole, key, plainTrimmed(entry.heading), entry.text, entry.tableId);
        if (!isRuleTextBlocks(entry.text)) return;
        entry.text.blocks.forEach((block, n) => {
          if (!isRecord(block) || block.lead === undefined || block.optionalRule === undefined) return;
          add(named(pack, block.optionalRule).filter((rule) => !whole.includes(rule)), `${key}.${n}`, leadName(block.lead), { blocks: [block] });
        });
      });
    }
  }

  const out = new Map<string, Record<string, RuleWords>>();
  if (found.length === 0) return out;
  const tables = packs.flatMap((p) => p.entries.filter((e) => e.kind === 'table').map((e) => ({ ...e, packId: p.packId })));
  for (const pack of packs) {
    for (const { id } of pack.rules) {
      const sections = found.filter((f) => f.rule === `${pack.packId} ${id}`).map((f) => f.section);
      if (sections.length === 0) continue;
      const own = [...sections.filter((s) => s.packId === pack.packId), ...sections.filter((s) => s.packId !== pack.packId)];
      out.set(pack.packId, { ...out.get(pack.packId), [id]: { sections: own, tables } });
    }
  }
  return out;
}
