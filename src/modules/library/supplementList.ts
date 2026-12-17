// A supplement's group on the Optional rules list (docs/specs/supplement-switches.md, "The supplement's group on the
// list", C2; mockup december/56, frames 56-1, 56-3 and 56-6, approved 2026-11-30; sp-2, sp-3, sp-9, sp-10). Pure: the
// words and the shape the screen draws, read from the pack's parts and groups (supplementParts.ts, supplementGroups.ts)
// and the campaign's choices, the allowed state among them (campaignAllowed.ts). Set-up step 3 and the Rules tab draw it
// alike (`SupplementGroup`, src/ui/ruleRows.tsx).
//   * The head: what it holds ("31 rules, 30 toolkit, 6 adventures, none on") and "Written for <setting>" (on another
//     setting, "Written for <setting>; some rules may not fit."; nothing blocked).
//   * The Optional rules kind: its topics (the pack's headings, a category with no group read as one), each with its
//     rows one indent in: a rule, a pick-one (one option, "Pick one." before its source) or a pick list (pick many;
//     its members, `pickMembers`; its visit's toast, `pickVisitWords`; C3). A rule set under a heading joins its
//     heading's rows (one indent at most). Three topics or more are folds; two or fewer plain headings. A topic's timing is said once on its line; a row that differs says its own.
//   * The GM toolkit and Adventures kinds (C05, #326; 56-3; sp-12, sp-4, sp-13): one row per article, the whole row a
//     Switch saying what it holds ("Reed Zine 2. 8 creatures, 1 table", `partHolds`); the allowed ones always show, the
//     rest fold ("28 more, none allowed", `partFold`; both in partRows.ts). An adventure's own rules are its adventure's, never in the
//     Optional rules kind: listed under it while it is allowed, each "From <adventure>".
// A pack without parts has no layout: it draws as today.

import { allowedParts, pickAllowed } from './campaignAllowed.ts';
import { requiredIds } from './libraryList.ts';
import { partHolds, type PartRow } from './partRows.ts';
import { pieceKey, switchedOffWords, whoUsesWords } from './pieceUsers.ts';
import type { OptionalRule } from './options.ts';
import type { Choices } from './optionGate.ts';
import { choiceOf, type RuleSource } from './ruleGroups.ts';
import { groupMembers, groupOf, groupTree, settingWayOf, type GroupNode, type SupplementGroup } from './supplementGroups.ts';
import { joinedId, type JoinedEntry } from './joinedPicks.ts';
import { partOf, writtenForNone, type SupplementPart } from './supplementParts.ts';

/** An entry as the layout reads it: the pack's options, and its classes and kindreds (pick lists' members). */
export interface ListEntry {
  kind: string;
  packEntryId: string;
  data: Record<string, unknown>;
}

/** What a source needs to draw as a supplement: its parts and groups, its own entries, the "Written for" line. */
export interface SupplementSource {
  parts: readonly SupplementPart[];
  groups?: readonly SupplementGroup[];
  entries: readonly ListEntry[];
  /** "Written for Fen Rules, Advanced" (and "; some rules may not fit." on another setting), '' when it names none. */
  writtenFor: string;
  /** The packs it needs (`meta.requires`): an add-on's setting; none for the setting itself (Q3 of 4 December). */
  requires?: readonly string[];
  /** The pack's format version, which decides how a place's stored `type` reads (lb-18, E-D2); absent: 1. */
  formatVersion?: number;
  /** Other packs' classes and kindreds that join its pick-many groups (cl-2, `joinedEntries`); absent: none. */
  joined?: readonly JoinedEntry[];
}

/** A topic's timing, said once on its line (C3; 56's words table). `warn` has no words of its own on page 56 (⚑). */
export const TIMING_WORDS: Record<OptionalRule['changeLater'], string> = {
  allow: 'Can change any time',
  warn: 'Can change, asks first',
  lock: 'Until the campaign starts',
};

/** One row of a topic: a rule (a pick-one among them), or a pick list (pick many). */
export type SupplementItem =
  | {
      kind: 'rule';
      rule: OptionalRule;
      pickOne: boolean;
      on: boolean;
      /** Its own timing when it differs from its topic's, else ''. */
      when: string;
      /** An adventure's own rule (sp-13): the adventure's name, its source line "From <adventure>". */
      from?: string;
    }
  | { kind: 'pick'; group: SupplementGroup; members: number; allowed: number; on: boolean };

export interface SupplementTopic {
  /** The heading's group id ('' for a category with no group, so the name keys it). */
  key: string;
  name: string;
  /** "4 rules, none on". */
  count: string;
  /** "Can change any time": the most common timing of its rules, '' when it has none. */
  when: string;
  items: SupplementItem[];
  /** It holds a choice (a pick-one or a pick list), so it starts open (05 Optional rules grouped: choose-one groups open first; 56-1). */
  startOpen: boolean;
}

export interface SupplementKind {
  /** "31, none on" (rules) or "30, none allowed" (toolkit, adventures). */
  count: string;
}

export interface SupplementLayout {
  /** "31 rules, 30 toolkit, 6 adventures, none on". */
  holds: string;
  writtenFor: string;
  /** The Optional rules kind; null when the pack has no rules to switch. */
  rules: (SupplementKind & { topics: SupplementTopic[]; loose: SupplementItem[]; foldTopics: boolean }) | null;
  /** The GM toolkit and Adventures kinds, a row per article in the pack's order; null when the pack has none. */
  toolkit: (SupplementKind & { rows: PartRow[] }) | null;
  adventures: (SupplementKind & { rows: PartRow[] }) | null;
}

const none = (n: number) => (n === 0 ? 'none' : String(n));
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

type Timing = OptionalRule['changeLater'];

/** A row's timing: a rule's own; a pick list's allowed members change any time (56-1: "Characters … Can change any time"). */
const timingOf = (item: SupplementItem): Timing => (item.kind === 'rule' ? item.rule.changeLater : 'allow');

/** The timing most of these rows share (the first row's on a tie); '' for none. */
function commonTiming(items: readonly SupplementItem[]): Timing | '' {
  const timings = items.map(timingOf);
  const counts = new Map<Timing, number>();
  for (const t of timings) counts.set(t, (counts.get(t) ?? 0) + 1);
  let best: Timing | '' = '';
  for (const t of timings) if (best === '' || (counts.get(t) ?? 0) > (counts.get(best) ?? 0)) best = t;
  return best;
}

/**
 * The supplement's group as the list draws it, or null for a source that isn't one (no parts): that source draws as
 * today. `rules` are the source's rules on offer (after `withExtends` and `offeredSources`); one not among them (an
 * add-on hidden, an overlay shown on its base) has no row. Counts walk the rules and the parts, never the choices' keys.
 */
export function supplementLayout(source: Pick<RuleSource, 'kind' | 'rules' | 'choices'> & { supplement?: SupplementSource }): SupplementLayout | null {
  const supplement = source.supplement;
  if (!supplement || supplement.parts.length === 0) return null;
  const { parts, groups = [], entries } = supplement;
  const choices: Choices = source.choices;
  const allows = pickAllowed({ kind: source.kind, optionChoices: choices, prefers: supplement.writtenFor, requires: supplement.requires });
  const kindOf = (rule: OptionalRule) => parts.find((p) => p.id === partOf(entries.find((e) => e.kind === 'option' && e.packEntryId === rule.id)?.data ?? {}))?.kind;
  // The rules kind's own rules: an adventure's own rules are listed under their adventure (#326).
  const rules = source.rules.filter((r) => kindOf(r) !== 'adventure');
  const byId = new Map(rules.map((r) => [r.id, r]));
  const pickOneIds = new Set(groups.filter((g) => g.mode === 'pickOne').map((g) => g.id));
  const groupOfRule = (id: string) => groupOf(entries.find((e) => e.kind === 'option' && e.packEntryId === id)?.data ?? {});
  const ruleOn = (rule: OptionalRule) => choiceOf(rule, choices) !== rule.defaultChoice;
  const ruleItem = (rule: OptionalRule): SupplementItem => ({ kind: 'rule', rule, pickOne: pickOneIds.has(groupOfRule(rule.id)), on: ruleOn(rule), when: '' });
  const pickItem = (group: SupplementGroup): SupplementItem => {
    const members = groupMembers(group.id, entries, groups).map((e) => e.packEntryId);
    const allowed = members.filter(allows).length;
    return { kind: 'pick', group, members: members.length, allowed, on: allowed > 0 };
  };
  const optionItems = (ids: readonly string[]) => ids.flatMap((id) => (byId.has(id) ? [ruleItem(byId.get(id)!)] : []));
  // A heading's rows: each rule set under it in the file's order first (a pick list, a pick-one's one rule, or a plain
  // rule set's rules joining the heading's: one indent at most), then its own rules (56-1: the choices lead).
  const nodeItems = (node: GroupNode): SupplementItem[] => [
    ...node.children.flatMap((child) => {
      const group = groups.find((g) => g.id === child.id);
      return group?.mode === 'pickMany' ? [pickItem(group)] : optionItems(child.options);
    }),
    ...optionItems(node.options),
  ];
  const tree = groupTree(groups, entries.filter((e) => e.kind === 'option' && byId.has(e.packEntryId)), parts);
  const topics: SupplementTopic[] = [];
  const loose: SupplementItem[] = [];
  for (const node of tree) {
    const group = groups.find((g) => g.id === node.id);
    // A pick list or pick-one with no heading above it is a row of its own, under the kind.
    if (group?.mode === 'pickMany') loose.push(pickItem(group));
    else if (group?.mode === 'pickOne') loose.push(...optionItems(node.options));
    else {
      const items = nodeItems(node);
      if (items.length > 0) topics.push({ key: node.id || `category:${node.name}`, name: node.name, count: '', when: '', items, startOpen: false });
    }
  }
  // A rule in no heading and no category sits under the kind itself.
  const placed = new Set([...topics.flatMap((t) => t.items), ...loose].flatMap((i) => (i.kind === 'rule' ? [i.rule.id] : [])));
  loose.push(...rules.filter((r) => !placed.has(r.id)).map(ruleItem));
  for (const topic of topics) {
    const timing = commonTiming(topic.items);
    topic.when = timing ? TIMING_WORDS[timing] : '';
    topic.items = topic.items.map((i) => (i.kind === 'rule' && i.rule.changeLater !== timing ? { ...i, when: TIMING_WORDS[i.rule.changeLater] } : i));
    topic.count = `${plural(topic.items.length, 'rule', 'rules')}, ${none(topic.items.filter((i) => i.on).length)} on`;
    topic.startOpen = topic.items.some((i) => i.kind === 'pick' || i.pickOne);
  }
  const looseItems = loose.map((i) => (i.kind === 'rule' ? { ...i, when: TIMING_WORDS[i.rule.changeLater] } : i));
  const ruleItems = [...topics.flatMap((t) => t.items), ...looseItems];
  const rulesOn = ruleItems.filter((i) => i.on).length;
  const { toolkit, adventures } = partKinds({ ...source, supplement });
  const kinds = [toolkit, adventures].flatMap((kind) => kind?.rows ?? []);
  const on = rulesOn + kinds.filter((row) => row.allowed).length;
  const holds = [
    ...(ruleItems.length > 0 ? [plural(ruleItems.length, 'rule', 'rules')] : []),
    ...(toolkit ? [`${toolkit.rows.length} toolkit`] : []),
    ...(adventures ? [plural(adventures.rows.length, 'adventure', 'adventures')] : []),
    `${none(on)} on`,
  ].join(', ');
  return {
    holds,
    writtenFor: supplement.writtenFor,
    rules: ruleItems.length > 0 ? { count: `${ruleItems.length}, ${none(rulesOn)} on`, topics, loose: looseItems, foldTopics: topics.length >= 3 } : null,
    toolkit,
    adventures,
  };
}

/**
 * A pack's GM toolkit and Adventures kinds (C05, #326; 56-3; sp-12, sp-4, sp-13), each null when it has none: a row per
 * article in the pack's order, saying what it holds, allowed or not; an adventure's own rules on offer listed under it,
 * "From <adventure>" (their timing is not said: 56-3). A supplement's group draws both; a setting's chapters draw its
 * Adventures after its last chapter, exactly so (page 62, 62-1 and 62-3, approved 2026-12-04).
 */
export function partKinds(source: Pick<RuleSource, 'kind' | 'rules' | 'choices'> & { supplement: SupplementSource }): Pick<SupplementLayout, 'toolkit' | 'adventures'> {
  const { parts, entries, formatVersion } = source.supplement;
  const partsAllowed = allowedParts({ kind: source.kind, optionChoices: source.choices, parts });
  const ownRules = (part: SupplementPart) =>
    source.rules
      .filter((r) => partOf(entries.find((e) => e.kind === 'option' && e.packEntryId === r.id)?.data ?? {}) === part.id)
      .map((rule): Extract<SupplementItem, { kind: 'rule' }> => ({ kind: 'rule', rule, pickOne: false, on: choiceOf(rule, source.choices) !== rule.defaultChoice, when: '', from: part.name }));
  const partRow = (part: SupplementPart): PartRow => ({
    part,
    meta: [part.source ?? '', partHolds(entries.filter((e) => e.kind !== 'option' && partOf(e.data) === part.id), formatVersion)].filter(Boolean).join('. '),
    allowed: partsAllowed.includes(part.id),
    rules: part.kind === 'adventure' ? ownRules(part) : [],
  });
  const partsKind = (kind: SupplementPart['kind']) => {
    const rows = parts.filter((p) => p.kind === kind).map(partRow);
    return rows.length > 0 ? { count: `${rows.length}, ${none(rows.filter((row) => row.allowed).length)} allowed`, rows } : null;
  };
  return { toolkit: partsKind('toolkit'), adventures: partsKind('adventure') };
}

/**
 * A supplement row's source line (56-1, 56's words table): "Pick one." before a pick-one's source; the rule's page
 * reference (the pack's short name without one: the head names the pack already); its own timing last when it differs
 * from its topic's: "Reed Zine 5, p. 30. Until the campaign starts".
 */
export function supplementSourceLine(item: Extract<SupplementItem, { kind: 'rule' }>, shortName: string): string {
  // An adventure's own rule says whose it is (sp-13; 56's words table: "From <adventure>").
  if (item.from) return `From ${item.from}`;
  const where = [item.pickOne ? 'Pick one.' : '', item.rule.source || shortName].filter(Boolean).join(' ');
  return item.when ? `${where}. ${item.when}` : where;
}

/** A pack as "Written for" names it: the id other packs name it by, and its name. */
export interface NamedPack {
  refId: string | null;
  name: string;
}

/**
 * "Written for <setting>" (sp-9): the pack `prefers` names, by its name when the library or the campaign has it, else
 * by the id itself (as a missing `requires` is named); on another setting (that pack not among `attached`, the
 * attached packs value, ap4-3), "Written for <setting>; some rules may not fit." Nothing is blocked. '' when the
 * supplement names none. `known` is the library's packs, by the id other packs name them by.
 */
export function writtenForWords(prefers: string | undefined, attached: { find(id: string): { name: string } | undefined }, known: readonly NamedPack[] = []): string {
  if (!prefers) return '';
  const here = attached.find(prefers);
  const name = here?.name ?? known.find((p) => p.refId === prefers)?.name ?? prefers;
  return here ? `Written for ${name}` : `Written for ${name}; some rules may not fit.`;
}

/**
 * The pack a pack was written for, as kept in its extra meta (packFile.ts): its `meta.prefers` (sp-9), else the first
 * pack it needs (`meta.requires`), so an add-on says "Written for <setting>" with nothing for its author to add (Q3 of
 * the sitting of 4 December). Undefined for a pack that names neither: the setting itself.
 */
export function storedPrefers(extraMeta: unknown): string | undefined {
  const meta: Record<string, unknown> = extraMeta && typeof extraMeta === 'object' && !Array.isArray(extraMeta) ? { ...extraMeta } : {};
  const prefers = typeof meta.prefers === 'string' ? meta.prefers.trim() : '';
  return prefers || requiredIds(meta.requires)[0] || undefined;
}

/**
 * The setting's name a pick-one's first choice shows (C10): the setting's own rule it rivals (its `ruleKey`), else the
 * first attached setting that isn't a supplement (top of the stack first). '' when none is attached (the choice keeps
 * its own name).
 */
export function settingNameFor(rule: OptionalRule, ownPackId: string, sources: readonly RuleSource[]): string {
  const way = settingWayOf(rule, ownPackId, sources);
  if (way) return way.packName;
  return sources.find((s) => s.packId !== ownPackId && writtenForNone(s))?.name ?? '';
}

/** A pick-one's choices with its first one named by the setting (C10); its pack's short label goes, so a segment says the name. */
export function pickOneChoices<C extends { name: string; short?: string }>(choices: readonly C[], settingName: string): C[] {
  if (!settingName || choices.length === 0) return [...choices];
  const [first, ...rest] = choices;
  const named: C = { ...first!, name: settingName };
  delete named.short;
  return [named, ...rest];
}

/**
 * What a supplement's row says in place of the built row's own (C2, C10): its source line, and for a pick-one its
 * choices with the first named by the setting; for an adventure's own rule, "From <adventure>" and on as its default
 * (sp-4). `sources` are the campaign's sources on offer.
 */
export function supplementRow(
  item: Extract<SupplementItem, { kind: 'rule' }>,
  source: RuleSource,
  sources: readonly RuleSource[],
): { source: string; choices?: OptionalRule['choices']; defaultChoice?: string } {
  const line = supplementSourceLine(item, source.shortName);
  // An adventure's own rule starts on with its adventure (sp-4, sp-13: "on by default"), so on is not "changed" (56-3).
  if (item.from && item.rule.choices.some((c) => c.id === 'on')) return { source: line, defaultChoice: 'on' };
  return item.pickOne ? { source: line, choices: pickOneChoices(item.rule.choices, settingNameFor(item.rule, source.packId, sources)) } : { source: line };
}

/** One member of a pick list as its pop-up draws it (56-2): its name, its source line, what it is (behind ⓘ), allowed or not. */
export interface PickMember {
  id: string;
  name: string;
  /** Its own page reference, else the part it comes in ("Reed Zine 2"), else ''. */
  source: string;
  /** Its description and notes, for its ⓘ; '' with none. */
  about: string;
  allowed: boolean;
  /** The characters using it, by name (#328; `charactersUsing`): its rows say so while it is off. Absent where none are read (set-up). */
  usedBy?: readonly string[];
  /** Another pack's member joining the list (cl-2): its own pack and its own id there; absent on the list's own. */
  packId?: string;
  memberId?: string;
}

const words = (value: unknown) => (typeof value === 'string' ? value.trim() : '');

/**
 * A pick list's members (C3; sp-11), in the pack's order: each class or kindred naming the group, allowed as the
 * campaign's gate reads it (`pickAllowed`, campaignAllowed.ts: a supplement's when stored "on", sp-3; a setting's until
 * stored "off", 62-3). With `usersOf` (the Rules tab, #328), each says who uses it, asked by its key ("race/ash-kin",
 * `pieceKey`).
 */
export function pickMembers(
  group: SupplementGroup,
  source: Pick<RuleSource, 'kind' | 'choices'> & { supplement: Pick<SupplementSource, 'parts' | 'groups' | 'entries' | 'writtenFor' | 'requires' | 'joined'> },
  usersOf?: (key: string, packId?: string) => readonly string[],
): PickMember[] {
  const { supplement } = source;
  const allows = pickAllowed({ kind: source.kind, optionChoices: source.choices, prefers: supplement.writtenFor, requires: supplement.requires });
  const about = (entry: ListEntry) => [words(entry.data.description), words(entry.data.notes)].filter(Boolean).join(' ');
  const own = groupMembers(group.id, supplement.entries, supplement.groups).map((entry) => ({
    id: entry.packEntryId,
    name: words(entry.data.name) || entry.packEntryId,
    source: words(entry.data.source) || (supplement.parts.find((p) => p.id === partOf(entry.data))?.name ?? ''),
    about: about(entry),
    allowed: allows(entry.packEntryId),
    ...(usersOf ? { usedBy: usersOf(pieceKey(entry)) } : {}),
  }));
  // Another pack's members of this list (cl-2): with its source line, read and stored on their own pack (CL-1 B).
  const joined = (supplement.joined ?? []).filter((entry) => groupOf(entry.data) === group.id).map((entry) => ({
    id: joinedId(entry.packId, entry.packEntryId),
    name: words(entry.data.name) || entry.packEntryId,
    source: entry.from,
    about: about(entry),
    allowed: entry.allowed,
    packId: entry.packId,
    memberId: entry.packEntryId,
    ...(usersOf ? { usedBy: usersOf(pieceKey(entry), entry.packId) } : {}),
  }));
  return [...own, ...joined];
}

/** A pick list's state, on its row's button and at its pop-up's head: "3 of 16 allowed" (56's words table). */
export const pickCountWords = (allowed: number, of: number): string => `${allowed} of ${of} allowed`;

/** A list's members as a toast names them: its name with a small first letter ("Kin-classes" → "kin-classes"). */
const membersNoun = (groupName: string) => groupName.charAt(0).toLowerCase() + groupName.slice(1);

/**
 * The one toast that closes a visit to a pick list (C4 of the critique; 56-2, 56's words table): "Allowed 3
 * kin-classes." and, both ways, "Allowed 3 kin-classes, removed 1.". One member is named ("Allowed Lantern Warden.");
 * a visit that only removed says "Removed 2 kin-classes." (not drawn on page 56), one member alone "Switched off
 * Moss-kin." (56-3's words). '' when the visit changed nothing, so no toast shows. `added` and `removed` are the
 * members' names, the net change between opening and closing.
 *   `inUse` (#328; 56-3, sp-15): the removed members characters use, with their names. One member alone is 56's toast,
 * "Switched off Ash-kin. Wren and Pell use it."; in a larger visit the sentence follows the visit's words, naming the
 * member ("Wren and Pell use Ash-kin."), or "them" when two or more are in use, each character once.
 */
export function pickVisitWords(groupName: string, added: readonly string[], removed: readonly string[], inUse: readonly { name: string; users: readonly string[] }[] = []): string {
  if (added.length === 0 && removed.length === 1) return switchedOffWords(removed[0]!, inUse.find((u) => u.name === removed[0])?.users ?? []);
  const some = (names: readonly string[]) => (names.length === 1 ? names[0]! : `${names.length} ${membersNoun(groupName)}`);
  const visit =
    added.length > 0 && removed.length > 0 ? `Allowed ${some(added)}, removed ${removed.length}.` : added.length > 0 ? `Allowed ${some(added)}.` : removed.length > 0 ? `Removed ${some(removed)}.` : '';
  const used = inUse.filter((u) => u.users.length > 0 && removed.includes(u.name));
  if (!visit || used.length === 0) return visit;
  const who = used.length === 1 ? whoUsesWords(used[0]!.users, used[0]!.name) : whoUsesWords([...new Set(used.flatMap((u) => u.users))], 'them');
  return `${visit} ${who}`;
}

/** A visit's net change: the members allowed at its close and not at its opening, and the other way round, by id. */
export function pickVisit(before: readonly string[], after: readonly string[]): { added: string[]; removed: string[] } {
  return { added: after.filter((id) => !before.includes(id)), removed: before.filter((id) => !after.includes(id)) };
}

