// The setting's encounter rules, for the pop-up the encounter run's counter opens (spec encounter-steps, ES1; es-3;
// mockup december/78, frames 78-3 and 78-P3). The same sections the GM reference's Combat panel shows as "Encounters"
// (gmReference.ts reads its paths from here): each rules set's `procedures.encounter`, then its free-form `encounter`,
// top pack first, as the book format's blocks (cef-1 to cef-11) for the Spread reader, and their source line. Nothing
// when no rules set has either. The shapes are free-form (07, reference sections), so the reader takes what it can:
//   words                one paragraph to each line the pack writes
//   rule text in blocks  its blocks (pf-18); its `source` blocks go to the source line
//   a list               its words as a list; an item with a name and words as a lead-in ("Name. words")
//   a group of keys      its `note`, `text` (and the other words keys) as paragraphs; each other key a sub-heading with
//                        its value under it (a group one level down: a lead-in per key with words)
// Anything else (a number, a flag, `gmOnly`) is left out, never shown raw. Pure.
import { labelOf } from './describe.ts';
import { readRuleText, type RuleBlock } from './ruleText.ts';
import { packAndPage, sourceWords, tidyPage, titledSource, type SourceTitles } from './sourceTitles.ts';

/** Where a rules set keeps its encounter rules, in the order they show (the GM reference reads the same, 07). */
export const ENCOUNTER_RULE_PATHS: readonly (readonly string[])[] = [['procedures', 'encounter'], ['encounter']];

/** One rules set, with its pack's short name and sources map (for the source line). */
export interface EncounterRulesSet {
  shortName: string;
  rules: Record<string, unknown>;
  titles?: SourceTitles;
}

export interface EncounterRules {
  blocks: RuleBlock[];
  /** "Fen Almanac, pp. 40 to 41": each pack's pages after its name (single pages joined), packs joined by "; "; a pack's name alone where it gives no page. */
  source: string;
}

/** Keys whose words are a section's own paragraphs, not a sub-heading; the GM reference reads the same (gmReference.ts). */
export const WORDS_KEYS: readonly string[] = ['note', 'notes', 'explain', 'text', 'description'];
/** Bookkeeping keys, never shown. */
const SKIPPED = ['source', 'gmOnly'];

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const isWords = (value: unknown): value is string => typeof value === 'string' && value.trim() !== '';
const at = (data: Record<string, unknown>, path: readonly string[]): unknown => path.reduce<unknown>((value, key) => (isRecord(value) ? value[key] : undefined), data);

/** Words, or rule text in blocks, as blocks; the source blocks' words go to `sources`. Anything else gives none. */
function wordBlocks(value: unknown, sources: string[]): RuleBlock[] {
  if (typeof value === 'string')
    return value
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean)
      .map((text) => ({ kind: 'p', text }));
  const { value: read } = isRecord(value) ? readRuleText(value) : { value: null };
  if (read === null || typeof read === 'string') return [];
  sources.push(...read.blocks.flatMap((b) => (b.kind === 'source' ? [b.text] : [])));
  return read.blocks.filter((b) => b.kind !== 'source');
}

/** A list: its words as one list, an item with a name and words as a lead-in, in the pack's order. */
function listBlocks(items: readonly unknown[]): RuleBlock[] {
  const blocks: RuleBlock[] = [];
  for (const item of items) {
    const name = isRecord(item) ? [item.name, item.heading, item.title].find(isWords) : undefined;
    const words = isRecord(item) ? [item.text, item.note, item.description].find(isWords) : undefined;
    const last = blocks[blocks.length - 1];
    if (isWords(item)) {
      if (last?.kind === 'list') last.items.push(item.trim());
      else blocks.push({ kind: 'list', items: [item.trim()], numbered: false });
    } else if (name && words) blocks.push({ kind: 'lead', lead: name.trim(), text: words.trim() });
  }
  return blocks;
}

/** A value under a sub-heading: words, blocks, a list, or a group read as a lead-in per key with words. */
function valueBlocks(value: unknown, sources: string[]): RuleBlock[] {
  if (Array.isArray(value)) return listBlocks(value);
  if (isRecord(value) && !('blocks' in value))
    return Object.entries(value).flatMap(([key, v]): RuleBlock[] => (!SKIPPED.includes(key) && isWords(v) ? [{ kind: 'lead', lead: labelOf(key), text: v.trim() }] : []));
  return wordBlocks(value, sources);
}

/** One section as blocks: its words keys as paragraphs, then a sub-heading for each other key with something under it. */
function sectionBlocks(value: unknown, sources: string[]): RuleBlock[] {
  if (Array.isArray(value)) return listBlocks(value);
  if (!isRecord(value) || 'blocks' in value) return wordBlocks(value, sources);
  const page = sourceWords(value.source);
  if (page) sources.push(page);
  const own = WORDS_KEYS.flatMap((key) => wordBlocks(value[key], sources));
  const parts = Object.entries(value)
    .filter(([key]) => !WORDS_KEYS.includes(key) && !SKIPPED.includes(key))
    .flatMap(([key, v]): RuleBlock[] => {
      const under = valueBlocks(v, sources);
      return under.length > 0 ? [{ kind: 'h', text: labelOf(key) }, ...under] : [];
    });
  return [...own, ...parts];
}

/**
 * The encounter rules of the campaign's rules sets (`sets` top pack first): every set's `procedures.encounter` then
 * `encounter`, as blocks, and the source line (without "From your setting's rules:", which the reader adds). Null when
 * none has words in either.
 */
export function encounterRules(sets: readonly EncounterRulesSet[]): EncounterRules | null {
  const blocks: RuleBlock[] = [];
  const lines: string[] = [];
  for (const { shortName, rules, titles = {} } of sets) {
    const pages: string[] = [];
    let shown = false;
    for (const path of ENCOUNTER_RULE_PATHS) {
      const sources: string[] = [];
      const found = sectionBlocks(at(rules, path), sources);
      if (found.length === 0) continue;
      shown = true;
      blocks.push(...found);
      pages.push(...sources.map((page) => titledSource(page, titles)));
    }
    if (!shown) continue;
    // The pack's pages after its name, single pages joined ("pp. 40 to 41"); its name alone only when it gave no page.
    const joined = joinPages(pages).map((page) => packAndPage(shortName, page, titles));
    lines.push(...(joined.length > 0 ? joined : shortName.trim() ? [shortName.trim()] : []));
  }
  return blocks.length > 0 ? { blocks, source: [...new Set(lines)].join('; ') } : null;
}

/**
 * One pack's pages, in its order, with its single pages ("p. 40", "p. 41") made one: "pp. 40 to 41" when they run on,
 * "pp. 40, 44" when they don't (as the spread's source line reads, 78-3). Any other page stays as written.
 */
function joinPages(pages: readonly string[]): string[] {
  const single = (page: string) => /^p\. (\d+)$/.exec(tidyPage(page))?.[1];
  const numbers = [...new Set(pages.flatMap((page) => single(page) ?? []).map(Number))].sort((a, b) => a - b);
  const others = [...new Set(pages.filter((page) => single(page) === undefined))];
  if (numbers.length < 2) return [...new Set(pages)];
  const runsOn = numbers[numbers.length - 1]! - numbers[0]! === numbers.length - 1;
  return [runsOn ? `pp. ${numbers[0]} to ${numbers[numbers.length - 1]}` : `pp. ${numbers.join(', ')}`, ...others];
}
