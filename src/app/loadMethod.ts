// The campaign's load method as the setting rules make it (docs/04 Campaign settings `encumbrance.mode`; ruled
// 2026-10-24: the optional-rules row "Encumbrance" decides it). The same reading at set-up (the Encumbrance row's
// default) and when the GM changes an optional rule later (A3, bq3-13: the load method follows, every load read again).
//   A rules set an option switches off gives none (#1971).
//   modesOfferedBy: the modes the packs give data for ("Not tracked" always).
//   loadMethodOf: the mode the packs' rules sets set for these choices, when offered; else "Not tracked".
//   broughtLoadMethod: another mode than the campaign's that a pack about to be attached brings (#2100): the GM is
//     asked before it counts.
//   choicesKeepingLoad: the joining pack's choices once the GM keeps the campaign's mode (#2100).
//   loadStackOf, loadInUse: how Rules for this campaign reads the mode with the GM's picks, and what a rule's row shows
//     where the stored choices and the campaign's mode differ (#2100).
import type { EncumbranceMode } from '../core/campaignSettings.ts';
import { combineEncumbrance, modesOffered } from '../modules/inventory/encumbrance.ts';
import { resolveRules, type Choices } from '../modules/library/options.ts';
import type { PackEntry } from '../modules/library/packFile.ts';
import { choicesReadThrough } from '../modules/library/renamedChoices.ts';
import { choiceOf, ruleGroupsOf, type RuleGroupPicks, type RuleSource } from '../modules/library/ruleGroups.ts';
import { campaignPresets, rulesSetsInForce, type ChosenPack } from '../modules/library/rulesInForce.ts';

/** The load methods the packs give data for, under these choices ("none" always). */
export function modesOfferedBy(packs: readonly ChosenPack[]): EncumbranceMode[] {
  return modesOffered(combineEncumbrance(rulesSetsInForce(readThrough(packs)).map(({ pack, entry }) => resolveRules(entry.data, pack.choices).encumbrance)));
}

/** Each pack's choices read through a renamed option (renamedChoices.ts, ticket #315): for reading only, never saved. */
const readThrough = (packs: readonly ChosenPack[]): ChosenPack[] => packs.map((p) => ({ entries: p.entries, choices: choicesReadThrough(p.choices, p.entries), ...(p.link ? { link: p.link } : {}) }));

/** The load method the packs set under these choices, when they give its data; else "none". */
export function loadMethodOf(packs: readonly ChosenPack[]): EncumbranceMode {
  const mode = campaignPresets(readThrough(packs)).encumbranceMode;
  return mode && modesOfferedBy(packs).includes(mode) ? mode : 'none';
}

/** One pack's entries, its choices and the optional rules it shows (an option another pack extends with its choices, of-1). */
export interface PackRules extends ChosenPack {
  rules: readonly { id: string; choices: readonly { id: string }[] }[];
}

/**
 * The options whose choice moves the load method (ruled 2026-10-24: Encumbrance is one optional-rules row; gate check
 * 4): an option with a choice that gives another method than the current choices do. While any does, that option is
 * the campaign's one switch for how load is carried (as in Rules for this campaign, A3), and set-up shows no
 * Encumbrance row of the app's own beside it. Read from what the rules sets say, never by option id; an overlay's
 * choice joined to a base option (`extends`) is tried on the base's pack, where its choice is kept.
 */
export function loadSwitchesOf(packs: readonly PackRules[]): string[] {
  const now = loadMethodOf(packs);
  const switches: string[] = [];
  packs.forEach((pack, at) => {
    for (const rule of pack.rules) {
      const moves = rule.choices.some((choice) => {
        if (pack.choices[rule.id] === choice.id) return false;
        const tried = packs.map((p, i) => (i === at ? { ...p, choices: { ...p.choices, [rule.id]: choice.id } } : p));
        return loadMethodOf(tried) !== now;
      });
      if (moves && !switches.includes(rule.id)) switches.push(rule.id);
    }
  });
  return switches;
}

/** One pack of a campaign's stack, for the readings below. */
export interface StackedRules extends PackRules {
  packId: string;
}

/**
 * The packs as the load method reads them, lowest first: where the GM picked which pack's rule counts for a topic that
 * moves the load method (`ruleGroups`, 07 `ruleKey`), that pack is read last, so its choice wins, as its rule does.
 */
function loadOrder<P extends StackedRules & RuleSource>(lowestFirst: readonly P[], picks: RuleGroupPicks): P[] {
  const switches = new Set(loadSwitchesOf(lowestFirst));
  const picked = ruleGroupsOf([...lowestFirst].reverse(), picks).find((g) => g.picked && g.offers.length > 1 && g.offers.some((o) => switches.has(o.rule.id)));
  const winner = picked && lowestFirst.find((p) => p.packId === picked.winner.source.packId);
  return winner ? [...lowestFirst.filter((p) => p !== winner), winner] : [...lowestFirst];
}

/**
 * The load method a pack about to be attached brings, when it isn't the campaign's (#2100; Francis, 2026-12-24: the app
 * asks first). Null when there is nothing to ask: the pack says nothing of load, a pack above it decides, or the packs
 * give no data for the method it names. `stack` lowest first, the joining pack in the place it will have.
 */
export function broughtLoadMethod(stack: readonly StackedRules[], joiningId: string, now: EncumbranceMode): EncumbranceMode | null {
  const named = campaignPresets(readThrough(stack)).encumbranceMode;
  const next = loadMethodOf(stack);
  if (!named || named !== next || next === now) return null;
  // The pack that decides: the topmost whose own rules sets name a method, under every pack's choices.
  const namesOne = (pack: StackedRules) =>
    campaignPresets(readThrough(stack).map((p, i) => (stack[i] === pack ? p : { ...p, entries: p.entries.filter((e) => e.kind !== 'rulesSet') }))).encumbranceMode !== undefined;
  const decides = [...stack].reverse().find(namesOne);
  // A pack that names none can still bring one: the data a pack under it lacked.
  return decides?.packId === joiningId || loadMethodOf(stack.filter((p) => p.packId !== joiningId)) !== next ? next : null;
}

/** The first choice of a rule that moves the load method to `mode`: its pack, the rule and the choice; null when none does. */
function choiceGiving(stack: readonly StackedRules[], mode: EncumbranceMode, packIds: readonly string[]): { packId: string; ruleId: string; choiceId: string } | null {
  for (const pack of [...stack].reverse()) {
    if (!packIds.includes(pack.packId)) continue;
    for (const rule of pack.rules) {
      for (const choice of rule.choices) {
        const tried = stack.map((p) => (p === pack ? { ...p, choices: { ...p.choices, [rule.id]: choice.id } } : p));
        if (loadMethodOf(tried) === mode) return { packId: pack.packId, ruleId: rule.id, choiceId: choice.id };
      }
    }
  }
  return null;
}

/**
 * The joining pack's choices once the GM keeps the campaign's way of counting (#2100): its rule that moves the load
 * method takes the choice that gives the campaign's. As they were when no choice of the pack gives it.
 */
export function choicesKeepingLoad(stack: readonly StackedRules[], joiningId: string, now: EncumbranceMode): Choices {
  const choices = stack.find((p) => p.packId === joiningId)?.choices ?? {};
  const kept = choiceGiving(stack, now, [joiningId]);
  return kept ? { ...choices, [kept.ruleId]: kept.choiceId } : choices;
}

/** The rules as the campaign uses them (#2100). */
export interface LoadInUse<S> {
  /** The sources, the rule that names the load method at the choice that gives the campaign's own. */
  sources: readonly S[];
  /** The ids of the rules that would set the load method, when none of their choices gives the campaign's own. */
  unmet: readonly string[];
}

/**
 * The sources (top first, as `ruleSourcesOf` gives them) as the load method reads them: lowest first, the GM's pick
 * last, each rule at the choice its row shows (a rule with none stored, new in an update, at its default). An option
 * that declares no default has no choice until one is stored, as the setting in play reads it (#2048).
 */
export const loadStackOf = <S extends RuleSource>(sources: readonly S[], entriesOf: (packId: string) => readonly PackEntry[], picks: RuleGroupPicks) =>
  loadOrder(
    [...sources].reverse().map((s) => {
      const entries = entriesOf(s.packId);
      const noDefault = new Set(entries.flatMap((e) => (e.kind === 'option' && typeof e.data.default !== 'string' ? [e.packEntryId] : [])));
      const shown = s.rules.flatMap((r) => (noDefault.has(r.id) ? [] : [[r.id, choiceOf(r, s.choices)] as const]));
      return { ...s, choices: { ...Object.fromEntries(shown), ...s.choices }, entries };
    }),
    picks,
  );

/**
 * What the rules' rows say of load (#2100). How load counts is the campaign's own setting, `now`; a pack added, moved or
 * removed can leave the rule that names it saying another way. Then the rule shows the choice that gives the campaign's
 * way; where none does, it is `unmet`, and the row names the way itself. For reading only: what is stored stays.
 */
export function loadInUse<S extends RuleSource>(sources: readonly S[], entriesOf: (packId: string) => readonly PackEntry[], picks: RuleGroupPicks, now: EncumbranceMode): LoadInUse<S> {
  const stack = loadStackOf(sources, entriesOf, picks);
  if (loadMethodOf(stack) === now) return { sources, unmet: [] };
  const shown = choiceGiving(stack, now, stack.map((p) => p.packId));
  if (!shown) return { sources, unmet: loadSwitchesOf(stack) };
  return { sources: sources.map((s) => (s.packId === shown.packId ? { ...s, choices: { ...s.choices, [shown.ruleId]: shown.choiceId } } : s)), unmet: [] };
}
