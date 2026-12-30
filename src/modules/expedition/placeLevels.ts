// The levels the party is in, for the GM's Region sheets (PF2 of spec pack-format-for-the-scene, G-305 to G-307;
// srp-9): the place, each place it sits in up to the region, then the setting, narrowest first. Each level gives the
// book's Knowledge (its own `facts` and `gm.sections`; B-1: there is no `knowledge` field), its Rules (its own `rules`, 07 "A
// place's `rules`") and its encounter check (`encounterCheck`, 07 §4). A rule the pack marks `encounter: true` is the
// book's encounter rule for its level: only the narrowest level with an encounter rule or a check has its encounter
// rules in force; a wider level's are superseded, so the GM never rolls two encounter checks. A level with none of
// these is left out. Pure; a place entry is the GM's, so nothing here reaches a player (hard rule 5). The pack checker
// (scripts/pack-levels.mjs) notes the marks this reader can't use.
import type { Check } from './modes.ts';
import { readPlaceFacts, type LeadLine, type PlaceSection } from './placeFacts.ts';
import { placeCheckOf, readPlaceRules, type ChainEntry, type PlaceRule } from './placeRules.ts';

/** A rule of a level: an encounter rule is `inForce` or `superseded`; any other rule is `null`. */
export interface LevelRule {
  rule: PlaceRule;
  encounter: 'inForce' | 'superseded' | null;
}

/** One level the party is in, narrowest first. */
export interface Level {
  /** The place this level is; null for the setting's level. */
  owner: ChainEntry | null;
  name: string;
  /** Its short facts, "Tides. Two a day.", in the pack's order (rgs-1). Never any for the setting. */
  facts: LeadLine[];
  /** Its Knowledge: its own `gm.sections`, as the place facts reader reads them. Never any for the setting. */
  sections: PlaceSection[];
  /** Its Rules, in the pack's order. Never any for the setting. */
  rules: LevelRule[];
  /** Its own encounter check (a place's `encounterCheck`; the setting's: the mode's check), null when it has none. */
  check: Check | null;
}

const isObject = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value);

/** The ids of a place's rules the pack marks `encounter: true` (a rule with no id is no rule: `readPlaceRules`). */
export function encounterRuleIds(data: Record<string, unknown>): Set<string> {
  const rules = Array.isArray(data.rules) ? data.rules : [];
  return new Set(rules.flatMap((r) => (isObject(r) && r.encounter === true && typeof r.id === 'string' ? [r.id.trim()] : [])));
}

/** Whether a place has its own encounter check (07 §4: an object, `none` included). */
const hasCheck = (data: Record<string, unknown>): boolean => isObject(data.encounterCheck);

/**
 * The levels from the place up to the region, narrowest first (`chain`, as `chainOf` gives it), then the setting's
 * level when `setting` gives a check (its name and the mode's check only). Each place level has its name, its facts, its
 * `gm.sections`, its `rules` and its own `encounterCheck`; a level with none of these is left out. The narrowest level
 * with an encounter rule or a check wins: its encounter rules are in force, every wider level's are superseded.
 */
export function levelsAt(chain: readonly ChainEntry[], setting: { name: string; check: Check | null } | null = null): Level[] {
  const winner = chain.find((e) => encounterRuleIds(e.data).size > 0 || hasCheck(e.data)) ?? null;
  const levels = chain.flatMap((owner): Level[] => {
    const marked = encounterRuleIds(owner.data);
    const rules = readPlaceRules(owner.data).map((rule) => ({ rule, encounter: marked.has(rule.id) ? (owner === winner ? ('inForce' as const) : ('superseded' as const)) : null }));
    const { facts, sections } = readPlaceFacts(owner.data);
    const check = hasCheck(owner.data) ? (placeCheckOf([owner], [])?.check ?? null) : null;
    return facts.length > 0 || sections.length > 0 || rules.length > 0 || check ? [{ owner, name: owner.name, facts, sections, rules, check }] : [];
  });
  return setting?.check ? [...levels, { owner: null, name: setting.name, facts: [], sections: [], rules: [], check: setting.check }] : levels;
}

/** The Region sheet's Knowledge tab (97-G68, #1742): the levels with facts or Knowledge of their own, narrowest first. */
export const knowledgeLevels = (levels: readonly Level[]): Level[] => levels.filter((l) => l.facts.length > 0 || l.sections.length > 0);

/**
 * The Region sheet's Rules tab (97-G24, #1742): the levels with a rule of their own that holds, narrowest first. A
 * superseded encounter rule is left out, so of several only the narrowest shows, and with it a level left with nothing.
 */
export const ruleLevels = (levels: readonly Level[]): Level[] =>
  levels.map((l) => ({ ...l, rules: l.rules.filter((r) => r.encounter !== 'superseded') })).filter((l) => l.rules.length > 0);
