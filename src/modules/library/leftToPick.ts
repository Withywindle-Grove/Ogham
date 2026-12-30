// The rules a new campaign has still to pick (docs/specs/pick-before-start.md, PB1; brl-1 to brl-3): an option whose
// book prefers none of its choices carries `noDefault: true` (07). It is picked once a choice is stored for it
// (`pickedChoice`), never by the default that other readers fall back on. Pure.
import type { OptionalRule } from './options.ts';
import { pickedChoice } from './renamedChoices.ts';
import { offeredSources, ruleClashes, setupOrder, type RuleGroup, type RuleGroupPicks, type RuleSource } from './ruleGroups.ts';

/** One rule left to pick. */
export interface RuleLeft {
  packId: string;
  rule: OptionalRule;
  /** The shared topic in words, as its card at the top names it, when the rule is picked there; absent for a rule with a row of its own. */
  topic?: string;
}

/** Marked, with something to choose: a rule with one choice draws no control, so nobody could answer it. */
const isAsked = (rule: OptionalRule): boolean => rule.noDefault === true && rule.choices.length > 1;

const isLeft = (rule: OptionalRule, source: RuleSource): boolean => isAsked(rule) && pickedChoice(rule, source.choices) === undefined;

/** The winning rules of the shared topics with nothing picked, by id: `decidedAbove`'s `unmet` on a new campaign. */
export const topicsLeft = (clashes: readonly RuleGroup[]): string[] => clashes.filter(({ winner }) => isLeft(winner.rule, winner.source)).map(({ winner }) => winner.rule.id);

/**
 * The rules left to pick, in the order of the picked packs (`sources`) and each pack's own order: marked, on offer (an
 * add-on whose parent lacks the choice it needs is not asked), nothing picked. A topic two packs share is asked once,
 * for the pack that wins it (`picks`); the other packs' rules on it are not.
 */
export function rulesLeftToPick(sources: readonly RuleSource[], picks: RuleGroupPicks = {}): RuleLeft[] {
  const offered = offeredSources(sources);
  const clashes = ruleClashes(setupOrder(offered.map((s) => ({ ...s, id: s.packId }))), picks);
  return offered.flatMap((source) =>
    source.rules.flatMap((rule): RuleLeft[] => {
      if (!isLeft(rule, source)) return [];
      const { packId } = source;
      const shared = clashes.find((c) => c.offers.some((o) => o.source.packId === packId && o.rule.id === rule.id));
      if (!shared) return [{ packId, rule }];
      return shared.winner.source.packId === packId ? [{ packId, rule, topic: shared.topic }] : [];
    }),
  );
}

/**
 * The marked rules the group "Pick before you start" asks, picked or not, in the same order: on offer, and decided by no
 * shared topic (its card asks those). `offered` are the sources after `offeredSources`.
 */
export function rulesAsked<S extends RuleSource>(offered: readonly S[], clashes: readonly RuleGroup[]): { source: S; rule: OptionalRule }[] {
  const shared = (source: S, rule: OptionalRule) => clashes.some((c) => c.offers.some((o) => o.source.packId === source.packId && o.rule.id === rule.id));
  return offered.flatMap((source) => source.rules.filter((rule) => isAsked(rule) && !shared(source, rule)).map((rule) => ({ source, rule })));
}
