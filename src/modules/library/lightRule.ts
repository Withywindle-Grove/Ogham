// The book's words on a light (#2463): what the open book in a light's pop-up opens, the same for a lit light and for one
// in the pack. From the light type: its `rule` (07, lightTypes: `{ text, source? }`, the text as any other rule text),
// else its `notes` as plain words. Pure.
import { blocksOfRead, tablesOf, type RuleBlock } from '../expedition/placeRules.ts';
import { sourcePlace } from './describe.ts';
import { plainRuleBlocks } from './plainRuleText.ts';
import { readRuleText, ruleTextWords } from './ruleText.ts';
import type { SourceTitles } from './sourceTitles.ts';
import { entryByRef, type ResolvedEntry } from './stack.ts';

export interface LightRule {
  /** The light type's name: the title, and which rule the book's spoken name says. */
  name: string;
  blocks: readonly RuleBlock[];
  /** The book and the page ("Fen rules, p. 12"); null where the pack gives none, or the text ends with its own source. */
  source: string | null;
}

const ruleOf = (data: Record<string, unknown>): Record<string, unknown> =>
  typeof data.rule === 'object' && data.rule !== null && !Array.isArray(data.rule) ? (data.rule as Record<string, unknown>) : {};
const notesOf = (data: Record<string, unknown>): string => (typeof data.notes === 'string' ? data.notes.trim() : '');

/** The words behind the book for the light type a thing names (`lightTypeId`); null where it names none or the pack has no words. */
export function lightRuleOf(
  entries: readonly ResolvedEntry[] | null | undefined,
  packs: readonly { packId: string; shortName: string; sourceTitles?: SourceTitles }[],
  lightTypeId: unknown,
): LightRule | null {
  const entry = entryByRef(entries, 'lightType', lightTypeId);
  if (!entry || !entries) return null;
  const { text, source } = ruleOf(entry.data);
  const ruled = blocksOfRead(readRuleText(text).value, tablesOf(entries, entry.packId));
  const blocks = ruled.length > 0 ? ruled : plainRuleBlocks(notesOf(entry.data));
  if (blocks.length === 0) return null;
  const pack = packs.find((p) => p.packId === entry.packId);
  const place = (from: unknown) => sourcePlace(from, pack?.shortName ?? '', () => undefined, undefined, pack?.sourceTitles ?? {});
  return { name: entry.name, blocks, source: blocks.some((b) => b.kind === 'source') ? null : (place(source) ?? place(entry.data.source)) };
}

/** A light type's rule in one run of words, for the Scene's line "The rule.": its `notes` as written, else its `rule` as plain words. */
export const lightRuleWords = (data: Record<string, unknown>): string => notesOf(data) || ruleTextWords(readRuleText(ruleOf(data).text).value);
