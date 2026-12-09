// The burden's words (FX2-5, #746; fx2-15, fx2-17; spec fixes-loop-2): its heading and each level's name. The app has
// no words of its own for a level (fx2-17): a level reads its own label when named; else the name at its place in a
// pack's `levelNames` (the setting's own first, then the highest pack in the campaign that gives a list as long as the
// levels), and the pop-up says which pack gave them; else as built. The heading is the highest pack's `heading`, else
// "Encumbrance". Pure functions; `nameLevels` applies them to the campaign's combined rules (campaignSetting.ts).
import type { EncumbranceRules, Tier } from './encumbrance.ts';

/** The heading where no pack gives one (fx2-15). */
export const BURDEN_HEADING = 'Encumbrance';

/** One pack's encumbrance section in the campaign, as the stack reads it (its byOption already resolved). */
export interface BurdenSource {
  /** The pack's name, for "Level names: from your … pack." */
  pack: string;
  section: unknown;
}

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const isWords = (value: unknown): value is string => typeof value === 'string' && value.trim() !== '';

/** A limit as its label may write it: "400", "1600" or "1,600". */
const figures = (max: number) => [...new Set([String(max), max.toLocaleString('en')])];

/**
 * A level with no name of its own: no label, or a label that holds its own limit's figure ("Up to 400 coins"), which
 * only says the table's limit again (fx2-17; the spec's own choice, B7).
 */
export function isUnnamed(tier: Pick<Tier, 'label' | 'max'>): boolean {
  if (!isWords(tier.label)) return true;
  return figures(tier.max).some((f) => new RegExp(`(^|[^0-9,])${f}([^0-9,]|$)`).test(tier.label));
}

/** The burden's heading (fx2-15): the highest pack's `heading` that is words, else "Encumbrance". `sources` lowest first. */
export function burdenHeading(sources: readonly BurdenSource[]): string {
  for (const source of [...sources].reverse()) {
    const heading = isObject(source.section) ? source.section.heading : undefined;
    if (isWords(heading)) return heading.trim();
  }
  return BURDEN_HEADING;
}

/** A pack's `levelNames` when it is a list of words; null otherwise. */
const levelNamesOf = (section: unknown): string[] | null => {
  const names = isObject(section) ? section.levelNames : undefined;
  return Array.isArray(names) && names.length > 0 && names.every(isWords) ? names.map((n) => n.trim()) : null;
};

/**
 * Each level's word, lowest first (fx2-17): its own label when named; else the name at its place in a `levelNames` as
 * long as the levels, the levels' own pack first, then the highest other pack; else as built (its label, maybe empty).
 * `from` names the pack that gave the names when it is not the levels' own (the pop-up's "Level names" line).
 * `sources` lowest first; `own` the pack the levels came from (null when not known).
 */
export function levelWords(levels: readonly Tier[], sources: readonly BurdenSource[], own: string | null): { words: string[]; from: string | null } {
  const built = levels.map((t) => t.label);
  if (levels.length === 0 || !levels.some(isUnnamed)) return { words: built, from: null };
  const top = [...sources].reverse();
  const giving = [...top.filter((s) => s.pack === own), ...top.filter((s) => s.pack !== own)].find((s) => levelNamesOf(s.section)?.length === levels.length);
  const names = giving ? levelNamesOf(giving.section) : null;
  if (!giving || !names) return { words: built, from: null };
  const words = levels.map((t, i) => (isUnnamed(t) ? (names[i] ?? t.label) : t.label));
  return { words, from: giving.pack === own ? null : giving.pack };
}

/** The highest pack whose section gives this mode's levels (`coin.tiers`, `slot.tiers`). */
function levelsPack(sources: readonly BurdenSource[], mode: 'coin' | 'slot'): string | null {
  for (const source of [...sources].reverse()) {
    const part = isObject(source.section) ? source.section[mode] : undefined;
    if (isObject(part) && Array.isArray(part.tiers)) return source.pack;
  }
  return null;
}

/** A level with its new word; its label as the pack wrote it stays in `rawLabel`, the database's word (#764). */
const renamed = (tier: Tier, word: string): Tier => (word === tier.label ? tier : { ...tier, label: word, rawLabel: tier.rawLabel ?? tier.label });

// twin: private.load_tier_words (the same rule in SQL: change both, or say in pr-text.md why not; scripts/twin-check.mjs)
/** The campaign's combined rules with the burden's heading and each level's word (fx2-15, fx2-17). `sources` lowest first. */
export function nameLevels(rules: EncumbranceRules, sources: readonly BurdenSource[]): EncumbranceRules {
  const named = <T extends { tiers: Tier[] }>(part: T | null, mode: 'coin' | 'slot'): (T & { namesFrom: string | null }) | null => {
    if (!part) return null;
    const { words, from } = levelWords(part.tiers, sources, levelsPack(sources, mode));
    return { ...part, tiers: part.tiers.map((t, i) => renamed(t, words[i] ?? t.label)), namesFrom: from };
  };
  return { ...rules, heading: burdenHeading(sources), coin: named(rules.coin, 'coin'), slot: named(rules.slot, 'slot') };
}

