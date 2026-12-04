// A setting's rules in the book's chapters (docs/specs/setting-switches.md, C1, ticket #377; mockup december/57, approved
// 2026-11-30, for the words; lb-2, lb-11 to lb-16, lb-25). Pure: the one tree the Rules tab and set-up step 3 both draw,
// read from the pack's parts, groups and options and the campaign's choices. The order in a chapter (C-2 A): its parts in
// the `parts` order, each core rule followed by the choices that change it, then the second-level groups that name it;
// last, what names no core rule. Two optional rules or more under one core rule are a fold.
//   A core rule is a `rules` part; an option changes the core rule its `part` names; a chapter is a top group. A follow-up
// is an option whose `requires` names an option of its chapter: hidden while it isn't offered, its stored choice never
// touched. `choiceCounts` is the one counting rule: every head, chapter and fold line here is made from it.

import { allowedParts } from './campaignAllowed.ts';
import type { OptionalRule } from './options.ts';
import type { EntryKind } from './packFile.ts';
import { partHolds } from './partRows.ts';
import { switchChoices } from './ruleChoices.ts';
import { choiceOf, ruleOffered, settleRequires, WHEN_WORDS, type RuleSource } from './ruleGroups.ts';
import { groupOf, groupTree, type GroupNode } from './supplementGroups.ts';
import type { SupplementSource } from './supplementList.ts';
import { partOf, startingParts, type SupplementPart } from './supplementParts.ts';

/**
 * A rule's page and when it can change, as its row said them before page 57, for its ⓘ in a chapter (sitting C of
 * #459): "p. 12. Can't change once the campaign starts.", or "Can change at any time." with no page.
 */
export function pageAndWhen(rule: Pick<OptionalRule, 'source' | 'changeLater'>): string {
  const when = WHEN_WORDS[rule.changeLater];
  return `${[rule.source, `${when.charAt(0).toUpperCase()}${when.slice(1)}`].filter(Boolean).join('. ')}.`;
}

/** A core rule: always on, with no control (lb-11). */
export interface CoreRow {
  kind: 'core';
  part: SupplementPart;
  /** "Core rule", or "Core rule. 10 kindreds" where it holds something. */
  line: string;
  state: 'Always on';
}

/** A choice: an optional rule (the Switch) or a pick-one (named ways, lb-16), as its choices read (`switchChoices`). */
export interface ChoiceRow {
  kind: 'rule' | 'pickOne';
  rule: OptionalRule;
  /** "Changes Carrying", "Follows Open songs", "1 more choice when on", "Pick one", or '' with nothing to say (C7). */
  line: string;
  /** An optional rule switched on; a pick-one never counts as on (C-3 A). */
  on: boolean;
  /** A pick-one's chosen way, '' for an optional rule. */
  way: string;
  /** Not the book's own choice. */
  changed: boolean;
}

/** A GM toolkit part, its own Switch (lb-14). */
export interface ToolkitRow {
  kind: 'toolkit';
  part: SupplementPart;
  /** "GM toolkit, on from the start. 2 articles, 6 tables". */
  line: string;
  on: boolean;
}

/** Several optional rules under one heading: a core rule's own, or a second-level group's. */
export interface ChoiceFold {
  kind: 'fold';
  key: string;
  name: string;
  /** "8 choices, 2 on". */
  count: string;
  rows: ChoiceRow[];
}

export type SettingRow = CoreRow | ChoiceRow | ToolkitRow | ChoiceFold;

export interface SettingChapter {
  key: string;
  name: string;
  /** "9 choices, 3 on", "1 choice, Light", "4 choices, none on; GM toolkit off". */
  count: string;
  rows: SettingRow[];
}

export interface SettingTree {
  /** "The setting. 41 choices, 6 on."; on set-up, "41 choices, 6 on as the book suggests". */
  head: string;
  /** The line a setting with no choices shows in place of its chapters, '' with any. */
  noChoices: string;
  chapters: SettingChapter[];
  /** What sits in no chapter. */
  loose: SettingRow[];
}

const none = (n: number) => (n === 0 ? 'none' : String(n));
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/**
 * The spec's one counting rule. `choices` are every choice counted, a hidden follow-up among them; `toolkits` the toolkit
 * parts beside them, never choices. `count` is the plain count ("9 choices, 3 on", "no choices"); `line` is a chapter's:
 * one whose only choices are pick-ones names their ways (C-3 A), and "; GM toolkit off" is said only while it is off.
 */
export function choiceCounts(
  choices: readonly Pick<ChoiceRow, 'kind' | 'on' | 'way'>[],
  toolkits: readonly Pick<ToolkitRow, 'on'>[] = [],
): { choices: number; on: number; toolkitOff: boolean; count: string; line: string } {
  const on = choices.filter((c) => c.on).length;
  const total = plural(choices.length, 'choice', 'choices');
  const count = choices.length === 0 ? 'no choices' : `${total}, ${none(on)} on`;
  const onlyWays = choices.length > 0 && choices.every((c) => c.kind === 'pickOne');
  const toolkitOff = toolkits.length > 0 && toolkits.every((t) => !t.on);
  return { choices: choices.length, on, toolkitOff, count, line: `${onlyWays ? `${total}, ${choices.map((c) => c.way).join(', ')}` : count}${toolkitOff ? '; GM toolkit off' : ''}` };
}

/** What page 57 calls the things a core rule or a toolkit holds, in the order it lists them. */
const HOLDS: Partial<Record<EntryKind, [string, string]>> = {
  race: ['kindred', 'kindreds'],
  gmReferencePanel: ['article', 'articles'],
  spellList: ['list', 'lists'],
  spell: ['spell', 'spells'],
  statBlock: ['creature', 'creatures'],
  item: ['item', 'items'],
};

/** "This setting has no optional rules. Its 38 core rules are always on, and its GM toolkit is on." (57-4). */
function noChoicesWords(coreRules: number, toolkits: readonly ToolkitRow[]): string {
  const said = [
    ...(coreRules > 0 ? [coreRules === 1 ? 'Its core rule is always on' : `Its ${coreRules} core rules are always on`] : []),
    ...(toolkits.length > 0 ? [`its GM toolkit is ${choiceCounts([], toolkits).toolkitOff ? 'off' : 'on'}`] : []),
  ].join(', and ');
  return `This setting has no optional rules.${said ? ` ${said.charAt(0).toUpperCase()}${said.slice(1)}.` : ''}`;
}

/** A setting as its rows read it: its parts, its choices in play, and what each option is to them. */
function settingReader(settled: readonly RuleSource[], source: RuleSource & { supplement: SupplementSource }) {
  const { parts, entries, formatVersion } = source.supplement;
  const allowed = allowedParts({ kind: source.kind, optionChoices: source.choices, parts });
  const starting = startingParts(parts, source.kind);
  const dataOf = new Map(entries.filter((e) => e.kind === 'option').map((e) => [e.packEntryId, e.data]));
  const partNamed = (rule: OptionalRule) => parts.find((p) => p.id === partOf(dataOf.get(rule.id) ?? {}));
  const lineOf = (words: string, part: SupplementPart) =>
    [words, partHolds(entries.filter((e) => e.kind !== 'option' && partOf(e.data) === part.id), formatVersion, HOLDS)].filter(Boolean).join('. ');
  return {
    /** The rules the chapters list; an adventure's own are its adventure's (sp-13). */
    rules: source.rules.filter((r) => partNamed(r)?.kind !== 'adventure'),
    current: (rule: OptionalRule) => choiceOf(rule, source.choices),
    offered: (rule: OptionalRule) => ruleOffered(settled, source, rule),
    /** The core rule an option changes: the rules part it names. */
    coreOf: (rule: OptionalRule) => (partNamed(rule)?.kind === 'rules' ? partNamed(rule) : undefined),
    dataOf: (rule: OptionalRule) => dataOf.get(rule.id) ?? {},
    coreRow: (part: SupplementPart): CoreRow => ({ kind: 'core', part, line: lineOf('Core rule', part), state: 'Always on' }),
    toolkitRow: (part: SupplementPart): ToolkitRow => {
      const on = allowed.includes(part.id);
      const state = !on ? 'switched off' : starting.includes(part.id) ? 'on from the start' : 'on';
      return { kind: 'toolkit', part, line: lineOf(`GM toolkit, ${state}`, part), on };
    },
  };
}
type SettingReader = ReturnType<typeof settingReader>;

/** A chapter's choices as rows, each with its follow-ups after it. `all` are the chapter's rules. */
function choiceReader({ current, offered, coreOf }: SettingReader, all: readonly OptionalRule[]) {
  const parentOf = (rule: OptionalRule) => all.find((r) => r.id !== rule.id && rule.requires?.[r.id]);
  const followUps = (rule: OptionalRule) => all.filter((f) => parentOf(f) === rule);
  const rowOf = (rule: OptionalRule, heading?: SupplementPart): ChoiceRow => {
    const pair = switchChoices(rule.choices);
    const way = rule.choices.find((c) => c.id === current(rule));
    const on = pair !== null && current(rule) === pair.on && offered(rule);
    const parent = parentOf(rule);
    const core = coreOf(rule);
    const says = parent ? `Follows ${parent.name}` : !pair ? 'Pick one' : core && core !== heading ? `Changes ${core.name}` : '';
    const waiting = pair && !on ? followUps(rule).filter((f) => !offered(f) && f.requires?.[rule.id]?.includes(pair.on)).length : 0;
    return {
      kind: pair ? 'rule' : 'pickOne',
      rule,
      line: [says, waiting > 0 ? `${plural(waiting, 'more choice', 'more choices')} when on` : ''].filter(Boolean).join('. '),
      on,
      way: pair ? '' : (way?.short ?? way?.name ?? ''),
      changed: current(rule) !== rule.defaultChoice,
    };
  };
  const shown = (rules: readonly OptionalRule[], heading?: SupplementPart): ChoiceRow[] => rules.flatMap((r) => [rowOf(r, heading), ...shown(followUps(r).filter(offered), heading)]);
  const counted = (rules: readonly OptionalRule[]): ChoiceRow[] => rules.flatMap((r) => [rowOf(r), ...counted(followUps(r))]);
  return {
    /** The rules on offer that follow no other: those that have a place of their own. */
    leading: all.filter((r) => !parentOf(r) && offered(r)),
    /** Rules as rows, each follow-up on offer right after its parent, at the same indent (C4). */
    shown,
    /** The same with the hidden follow-ups: what a count counts. */
    counted,
    /** Two rules or more under one heading fold; one stands by itself. `core` is the core rule the fold sits under. */
    folded: (key: string, name: string, rules: readonly OptionalRule[], core?: SupplementPart): SettingRow[] =>
      rules.length < 2 ? shown(rules) : [{ kind: 'fold', key, name, count: choiceCounts(counted(rules)).line, rows: shown(rules, core) }],
  };
}

/** One chapter's rows (the order: see the head of this file) and every choice it counts. */
function chapterRows(reader: SettingReader, here: readonly SupplementPart[], node: Pick<GroupNode, 'options' | 'children'>, setUp: boolean): { rows: SettingRow[]; choices: ChoiceRow[] } {
  const { coreOf, coreRow, toolkitRow } = reader;
  const ids = new Set([node, ...node.children].flatMap((n) => n.options));
  const choices = choiceReader(reader, reader.rules.filter((r) => ids.has(r.id)));
  const leadingIn = (optionIds: readonly string[]) => choices.leading.filter((r) => optionIds.includes(r.id));
  const direct = leadingIn(node.options);
  const isSwitch = (rule: OptionalRule) => switchChoices(rule.choices) !== null;
  const coreHere = (rule: OptionalRule) => here.find((p) => p === coreOf(rule));
  // A second-level group goes under the core rule that sits in it, else the first its rules change.
  const sets = node.children.map((set) => {
    const rules = leadingIn(set.options);
    return { set, rules, core: here.find((p) => p.kind === 'rules' && (set.parts.includes(p.id) || rules.some((r) => coreOf(r) === p))) };
  });
  const setsUnder = (core?: SupplementPart) => sets.filter((s) => s.core === core).flatMap(({ set, rules }) => choices.folded(set.id, set.name, rules, core));
  const rows = here.flatMap((part): SettingRow[] => {
    if (part.kind === 'toolkit') return [toolkitRow(part)];
    const changing = direct.filter((r) => coreOf(r) === part);
    const switches = changing.filter(isSwitch);
    return [
      ...(setUp ? [] : [coreRow(part)]),
      // In the pack's order, the optional rules together where the first of them stands.
      ...changing.flatMap((r) => (!isSwitch(r) ? choices.shown([r]) : r === switches[0] ? choices.folded(part.id, part.name, switches, part) : [])),
      ...setsUnder(part),
    ];
  });
  return { rows: [...rows, ...choices.shown(direct.filter((r) => !coreHere(r))), ...setsUnder()], choices: choices.counted(choices.leading) };
}

/**
 * The setting's tree, or null for a pack without parts (it draws as today). `sources` are the campaign's sources after
 * `withExtends` and before `offeredSources`: a hidden follow-up is counted, so its rule must be here. `setUp` leaves the
 * core rules out (lb-11) and says set-up's head.
 */
export function settingChapters(sources: readonly RuleSource[], packId: string, { setUp = false }: { setUp?: boolean } = {}): SettingTree | null {
  const settled = settleRequires(sources);
  const source = settled.find((s) => s.packId === packId);
  if (!source?.supplement || source.supplement.parts.length === 0) return null;
  const { groups = [] } = source.supplement;
  const reader = settingReader(settled, { ...source, supplement: source.supplement });
  const parts = source.supplement.parts.filter((p) => p.kind !== 'adventure');
  // An option naming no group is in its core rule's chapter.
  const known = new Set(groups.map((g) => g.id));
  const options = reader.rules.map((r) => ({
    kind: 'option',
    packEntryId: r.id,
    data: known.has(groupOf(reader.dataOf(r))) ? reader.dataOf(r) : { ...reader.dataOf(r), group: reader.coreOf(r)?.group },
  }));
  const tree = groupTree(groups, options, parts);
  const nodes = tree.flatMap((n) => [n, ...n.children]);
  const placedParts = new Set(nodes.flatMap((n) => n.parts));
  const placedRules = new Set(nodes.flatMap((n) => n.options));
  const all: ChoiceRow[] = [];
  const section = (here: readonly SupplementPart[], node: Pick<GroupNode, 'options' | 'children'>) => {
    const { rows, choices } = chapterRows(reader, here, node, setUp);
    all.push(...choices);
    return { rows, count: choiceCounts(choices, here.filter((p) => p.kind === 'toolkit').map(reader.toolkitRow)).line };
  };
  const chapters = tree.map((node) => {
    const inNode = new Set([node, ...node.children].flatMap((n) => n.parts));
    return { key: node.id || `category:${node.name}`, name: node.name, ...section(parts.filter((p) => inNode.has(p.id)), node) };
  });
  const loose = section(parts.filter((p) => !placedParts.has(p.id)), { options: reader.rules.map((r) => r.id).filter((id) => !placedRules.has(id)), children: [] });
  const { choices, count } = choiceCounts(all);
  const toolkits = parts.filter((p) => p.kind === 'toolkit').map(reader.toolkitRow);
  if (choices === 0) return { head: 'The setting. No choices.', noChoices: noChoicesWords(parts.length - toolkits.length, toolkits), chapters: [], loose: toolkits };
  const head = !setUp ? `The setting. ${count}.` : all.some((c) => c.changed) ? count : `${count} as the book suggests`;
  return { head, noChoices: '', chapters: chapters.filter((c) => c.rows.length > 0), loose: loose.rows };
}
