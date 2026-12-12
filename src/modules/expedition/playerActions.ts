// The pack's common player actions (07 `exploration.playerActions`, added 2026-10-31; ruled 2026-10-30, DG10): a
// grouped reference. No cost or table; an optional chance since DT2 (below). The top rules set that lists any wins (as the stack
// does). Pure. Players' Something else… that showed it was removed at the M5 gate (A5); the list moves to the GM
// reference screen (B4), which will read it from here. The players' Activities on their Scene read it again (mc-45a,
// plan dec-9-the-players-scene P6): only those with rule text, each opening its rule.
// An action's `text` is plain words or pf-18's `{ blocks }` (d5-16, 2026-11-20; frame 01-08j), read by the one reader
// (readWordsOrBlocks, library/ruleText.ts): `text` keeps its words for a line and a search, `blocks` its blocks for its
// sheet. Plain words read exactly as before.
// An action may carry a `chance` (DT2, dungeon-turn spec; the checks' chance format, read by `rollChanceOf`): the GM's
// Player Actions sheet shows it with its die; none reads "no roll".
import { readWordsOrBlocks, type RuleTextBlocks } from '../library/ruleText.ts';
import { rollChanceOf, type Chance } from './modes.ts';

export interface PlayerAction {
  id: string;
  name: string;
  /** The heading it sorts under ("Doors", "Searching"); actions without one go under "Other". */
  group: string;
  /** The rule's words: plain words as written; a rule in blocks as its plain words. '' when it has none. */
  text: string;
  /** The rule's blocks when the pack sets it out in pf-18's blocks (d5-16); null for plain words or none. */
  blocks: RuleTextBlocks | null;
  /** Its page reference, if the pack gives one. */
  source: string | null;
  /** Its chance (DT2), as a check writes one; null when the pack gives none or writes one that can't be read. */
  chance: Chance | null;
}

export interface ActionGroup {
  name: string;
  actions: PlayerAction[];
}

/** The heading for actions the pack gives no group. */
export const OTHER_GROUP = 'Other';

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const words = (value: unknown): string | null => (typeof value === 'string' && value.trim() ? value.trim() : null);

/** A list of actions as the pack writes them, in its order: an entry with no name is left out; one with no id is named `<prefix>-<n>`. */
function readActionList(listed: unknown, prefix: string): PlayerAction[] {
  if (!Array.isArray(listed)) return [];
  return listed.filter(isRecord).flatMap((a, i): PlayerAction[] => {
    const name = words(a.name);
    if (!name) return [];
    const rule = readWordsOrBlocks(a.text);
    return [{ id: words(a.id) ?? `${prefix}-${i}`, name, group: words(a.group) ?? OTHER_GROUP, text: rule.words, blocks: rule.blocks, source: words(a.source), chance: rollChanceOf(a.chance) }];
  });
}

/** The common player actions of the highest rules set (lowest first in `rulesSets`) that lists any. */
export function readPlayerActions(rulesSets: readonly Record<string, unknown>[]): PlayerAction[] {
  for (const rules of [...rulesSets].reverse()) {
    const actions = readActionList(isRecord(rules.exploration) ? rules.exploration.playerActions : undefined, 'action');
    if (actions.length > 0) return actions;
  }
  return [];
}

/**
 * A place's own activities (SC4 of docs/specs/scene-loop.md; sl-8, sb-2): the place's `playerActions`, in the pack's
 * order, then its Area's, each in the common actions' shape (07, A place's own activities). `place` and `area` are the
 * pack's entries as written (the Area null for a place in none); an empty list when neither has any. Pure: it decides
 * nothing about who may read them. A player's device gets a place's only through the players' read of a shown place,
 * which the database decides (hard rule 5).
 */
export function placeOwnActions(place: unknown, area: unknown): PlayerAction[] {
  const listOf = (entry: unknown) => (isRecord(entry) ? entry.playerActions : undefined);
  return [...readActionList(listOf(place), 'place-action'), ...readActionList(listOf(area), 'area-action')];
}

/**
 * The players' Activities (plan dec-9-the-players-scene P6; mc-45a, 2026-11-12; frames 01-08, 01-08e, 01-08j): a
 * player's aid, not something the app does. The common player actions whose rule the pack carries, in the pack's order
 * and words; one the pack names without rule text is left out, and none at all means no block. A tap opens the rule;
 * nothing is proposed.
 */
export function activitiesWithRules(rulesSets: readonly Record<string, unknown>[]): PlayerAction[] {
  return readPlayerActions(rulesSets).filter((a) => a.text !== '');
}

/** Grouped in the pack's order of first appearance ("Other" last), keeping only the actions the search finds. */
export function groupActions(actions: readonly PlayerAction[], search = ''): ActionGroup[] {
  const query = search.trim().toLowerCase();
  const found = query ? actions.filter((a) => `${a.name} ${a.group} ${a.text}`.toLowerCase().includes(query)) : actions;
  const groups = new Map<string, PlayerAction[]>();
  for (const action of found) groups.set(action.group, [...(groups.get(action.group) ?? []), action]);
  const ordered = [...groups.entries()].filter(([name]) => name !== OTHER_GROUP);
  const other = groups.get(OTHER_GROUP);
  return [...ordered, ...(other ? [[OTHER_GROUP, other] as const] : [])].map(([name, list]) => ({ name, actions: list }));
}
