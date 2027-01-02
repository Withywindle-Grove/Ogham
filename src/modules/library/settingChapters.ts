// A setting's rules in the book's chapters (docs/specs/setting-switches.md, C1, ticket #377; mockup december/57, approved
// 2026-11-30, for the words; lb-2, lb-11 to lb-16, lb-25). Pure: the one tree the Rules tab and set-up step 3 both draw,
// read from the pack's parts, groups and options and the campaign's choices. The order in a chapter (C-2 A): its parts in
// the `parts` order, each core rule followed by the choices that change it, then the second-level groups that name it;
// last, what names no core rule. Two optional rules or more under one core rule are a fold.
//   A core rule is a `rules` part; an option changes the core rule its `part` names; a chapter is a top group. A follow-up
// is an option whose `requires` names an option of its chapter: hidden while it isn't offered, its stored choice never
// touched. `choiceCounts` is the one counting rule: every head, chapter and fold line here is made from it.
//   A pick list (a pick-many group of classes or kindreds) is a row right under the core rule it limits, the rules part
// its members name, in that core rule's chapter; it is never a choice, and a chapter's line names it only while some
// of it is off ("3 classes off"; "3 off" on a phone, Q-crit-2). A setting's own adventures are one Adventures fold after
// the last chapter, exactly as a supplement's (`partKinds`). An add-on is headed "Written for <setting>." where the
// setting itself is "The setting." (page 62, frames 62-1 and 62-3, approved 2026-12-04; Q1 to Q3 of that sitting).

import { allowedParts, gateOf, pickAllowed, withRequiredGroups, type AllowedSource } from './campaignAllowed.ts';
import { optionGate } from './optionGate.ts';
import type { OptionalRule } from './options.ts';
import type { EntryKind } from './packFile.ts';
import { partHolds } from './partRows.ts';
import { switchChoices } from './ruleChoices.ts';
import { isChanged } from './renamedChoices.ts';
import { choiceOf, ruleOffered, settleRequires, WHEN_WORDS, type RuleSource } from './ruleGroups.ts';
import { groupMembers, groupOf, groupTree, type GroupNode, type PickOf, type SupplementGroup } from './supplementGroups.ts';
import { partKinds, type SupplementLayout, type SupplementSource } from './supplementList.ts';
import { isSetting, partOf, startingParts, type SupplementPart } from './supplementParts.ts';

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

/** A pick list (pick many): its row with the built button, "9 of 12 allowed ▾" (62-1). Never a choice. */
export interface PickRow {
  kind: 'pick';
  group: SupplementGroup;
  /** The core rule it limits, whose words its ⓘ says first (#595; 134-2); on set-up too. */
  core?: SupplementPart;
  /** "Changes Classes and levels"; '' on set-up, where core rules are not listed (critique finding 3 of page 62), or with no core rule. */
  line: string;
  of: PickOf;
  members: number;
  allowed: number;
  /**
   * "No class is allowed: nobody can make a character." while the setting itself allows none of its list, '' otherwise:
   * nothing allowed stays allowed, and the row says what it means (ds4-words, critique finding 5 of page 62, frame 62-4).
   * It counts every attached pack ("Count every pack", ruled 4 December): while any pack allows a member of the kind
   * (an add-on's list, a homebrew pack's classes, the setting's own outside any list), it says nothing, so it is never
   * false; with none allowed anywhere, every list of the kind at none says it, an add-on's too (`kindsAllowed`).
   */
  nobody: string;
}

export type SettingRow = CoreRow | ChoiceRow | ToolkitRow | ChoiceFold | PickRow;

export interface SettingChapter {
  key: string;
  name: string;
  /** "9 choices, 3 on", "1 choice, Light", "4 choices, none on; GM toolkit off", "5 choices, 2 on; 3 classes off". */
  count: string;
  /** The same on a phone, one line at 375 px: "5 choices, 2 on; 3 off" (Q-crit-2, critique finding 4 of page 62). */
  shortCount: string;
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
  /** The setting's own adventures, after its last chapter (62-1, 62-3); null when it has none. */
  adventures: SupplementLayout['adventures'];
}

const none = (n: number) => (n === 0 ? 'none' : String(n));
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** What a pick list lists, as a chapter's line counts it off (62-1: "3 classes off"). */
const MEMBER_WORDS: Readonly<Record<PickOf, [string, string]>> = { classes: ['class', 'classes'], races: ['kindred', 'kindreds'] };

/**
 * The spec's one counting rule. `choices` are every choice counted, a hidden follow-up among them; `toolkits` the toolkit
 * parts beside them, never choices; `picks` the pick lists, never choices either. `count` is the plain count ("9
 * choices, 3 on", "no choices"); `line` is a chapter's: one whose only choices are pick-ones names their ways (C-3 A);
 * "; 3 classes off" is said only while some of a list is off (62-1), and "; GM toolkit off" only while it is off.
 * `short` is `line` on a phone, the lists' members off counted as "3 off" so it stays one line (Q-crit-2).
 */
export function choiceCounts(
  choices: readonly Pick<ChoiceRow, 'kind' | 'on' | 'way'>[],
  toolkits: readonly Pick<ToolkitRow, 'on'>[] = [],
  picks: readonly Pick<PickRow, 'of' | 'members' | 'allowed'>[] = [],
): { choices: number; on: number; toolkitOff: boolean; count: string; line: string; short: string } {
  const on = choices.filter((c) => c.on).length;
  const total = plural(choices.length, 'choice', 'choices');
  const count = choices.length === 0 ? 'no choices' : `${total}, ${none(on)} on`;
  const onlyWays = choices.length > 0 && choices.every((c) => c.kind === 'pickOne');
  const toolkitOff = toolkits.length > 0 && toolkits.every((t) => !t.on);
  const offOf = (of: PickOf) => picks.filter((p) => p.of === of).reduce((n, p) => n + p.members - p.allowed, 0);
  const listsOff = (['classes', 'races'] as const).flatMap((of) => (offOf(of) > 0 ? [`${plural(offOf(of), ...MEMBER_WORDS[of])} off`] : []));
  const allOff = offOf('classes') + offOf('races');
  const head = onlyWays ? `${total}, ${choices.map((c) => c.way).join(', ')}` : count;
  const tail = toolkitOff ? '; GM toolkit off' : '';
  return {
    choices: choices.length,
    on,
    toolkitOff,
    count,
    line: `${head}${listsOff.map((words) => `; ${words}`).join('')}${tail}`,
    short: `${head}${allOff > 0 ? `; ${allOff} off` : ''}${tail}`,
  };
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

/** What a pick list's row says while none of it is allowed (ds4-words, 62-4). */
export const nobodyWords = (of: PickOf) => `No ${MEMBER_WORDS[of][0]} is allowed: nobody can make a character.`;

/** One attached pack as `kindsAllowed` reads it: what its gate reads (`AllowedSource`) and its own entries. */
export type PackAllowing = AllowedSource & { entries: readonly { kind: string; packEntryId: string; data: Record<string, unknown> }[]; metaId?: string; refId?: string | null };

/**
 * The kinds of pick-list member (classes, kindreds) some attached pack allows one of, through the one gate creation
 * reads (`gateOf`, `optionGate`): a pack with no parts or groups offers all its own; a list's member, a part's
 * entry or an option's entry counts only while in play. What a list's "nobody can make a character" counts ("Count
 * every pack", ruled 4 December). The screens pass it for every attached pack, those without parts among them.
 */
export function kindsAllowed(packs: readonly PackAllowing[]): Set<PickOf> {
  // A member joining a required pack's list (cl-2) is gated by that list, as creation reads it.
  return kindsIn(withRequiredGroups(packs).flatMap((pack) => {
    const gate = gateOf(pack);
    return pack.entries.filter((entry) => (entry.kind === 'class' || entry.kind === 'race') && optionGate(entry, pack.optionChoices, gate).inPlay);
  }));
}

/**
 * The kinds of pick-list member among entries already in play: on the Rules tab, the campaign's own reading
 * (`entriesInPlay` of the campaign's entries, every pack's gate and the campaign's choices in play), which
 * `kindsAllowed` reads the same way for set-up, where there is no campaign yet.
 */
export const kindsIn = (entries: readonly { kind: string }[]): Set<PickOf> =>
  new Set(entries.flatMap((e): PickOf[] => (e.kind === 'class' ? ['classes'] : e.kind === 'race' ? ['races'] : [])));

/** What the campaign's sources show of what every pack allows: those with parts carry their entries; others are left out. */
const kindsAllowedIn = (sources: readonly RuleSource[]) =>
  kindsAllowed(
    sources.flatMap((s) =>
      s.supplement
        ? [{ kind: s.kind, optionChoices: s.choices, parts: s.supplement.parts, groups: s.supplement.groups ?? [], ...(s.supplement.writtenFor ? { prefers: s.supplement.writtenFor } : {}), ...(s.supplement.requires ? { requires: s.supplement.requires } : {}), entries: s.supplement.entries }]
        : [],
    ),
  );

/** A setting as its rows read it: its parts, its choices in play, and what each option is to them. */
function settingReader(settled: readonly RuleSource[], source: RuleSource & { supplement: SupplementSource }, setUp: boolean, anyAllowed: ReadonlySet<PickOf>) {
  const { parts, groups = [], entries, formatVersion } = source.supplement;
  const allowed = allowedParts({ kind: source.kind, optionChoices: source.choices, parts });
  const allows = pickAllowed({ kind: source.kind, optionChoices: source.choices, prefers: source.supplement.writtenFor, requires: source.supplement.requires });
  // Each pick list with the core rule it limits: the first rules part its members name (62-1).
  const picks = groups.flatMap((group) => {
    if (group.mode !== 'pickMany' || !group.of) return [];
    const members = groupMembers(group.id, entries, groups);
    const core = parts.find((p) => p.kind === 'rules' && members.some((m) => partOf(m.data) === p.id));
    // Another pack's members that join the list (cl-2) count with its own, each as its own pack allows it (CL-1 B).
    const joined = (source.supplement.joined ?? []).filter((e) => groupOf(e.data) === group.id);
    const inList = members.filter((m) => allows(m.packEntryId)).length + joined.filter((e) => e.allowed).length;
    const all = members.length + joined.length;
    const nobody = inList === 0 && all > 0 && !anyAllowed.has(group.of) ? nobodyWords(group.of) : '';
    const row: PickRow = { kind: 'pick', group, ...(core ? { core } : {}), line: core && !setUp ? `Changes ${core.name}` : '', of: group.of, members: all, allowed: inList, nobody };
    return [{ row, core }];
  });
  const starting = startingParts(parts, source.kind);
  const dataOf = new Map(entries.filter((e) => e.kind === 'option').map((e) => [e.packEntryId, e.data]));
  const partNamed = (rule: OptionalRule) => parts.find((p) => p.id === partOf(dataOf.get(rule.id) ?? {}));
  const lineOf = (words: string, part: SupplementPart) =>
    [words, partHolds(entries.filter((e) => e.kind !== 'option' && partOf(e.data) === part.id), formatVersion, HOLDS)].filter(Boolean).join('. ');
  return {
    /** The rules the chapters list; an adventure's own are its adventure's (sp-13). */
    rules: source.rules.filter((r) => partNamed(r)?.kind !== 'adventure'),
    current: (rule: OptionalRule) => choiceOf(rule, source.choices),
    /** Whether it differs from the book's choice; never for a rule its book leaves open. */
    changed: (rule: OptionalRule) => isChanged(rule, source.choices),
    offered: (rule: OptionalRule) => ruleOffered(settled, source, rule),
    /** The core rule an option changes: the rules part it names. */
    coreOf: (rule: OptionalRule) => (partNamed(rule)?.kind === 'rules' ? partNamed(rule) : undefined),
    dataOf: (rule: OptionalRule) => dataOf.get(rule.id) ?? {},
    /** The pick lists right under this core rule; with none given, those that limit no core rule. */
    picksUnder: (core?: SupplementPart): PickRow[] => picks.filter((p) => p.core === core).map((p) => p.row),
    /** The group a pick list limiting no core rule sits under: its chapter, or a second-level group of it. */
    pickChapter: (row: PickRow) => row.group.parentId ?? '',
    picks: picks.map((p) => p.row),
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
function choiceReader({ current, changed, offered, coreOf }: SettingReader, all: readonly OptionalRule[]) {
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
      changed: changed(rule),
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
function chapterRows(reader: SettingReader, here: readonly SupplementPart[], node: Pick<GroupNode, 'id' | 'options' | 'children'>, setUp: boolean): { rows: SettingRow[]; choices: ChoiceRow[] } {
  const { coreOf, coreRow, toolkitRow, picksUnder, pickChapter } = reader;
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
      ...picksUnder(part),
      // In the pack's order, the optional rules together where the first of them stands.
      ...changing.flatMap((r) => (!isSwitch(r) ? choices.shown([r]) : r === switches[0] ? choices.folded(part.id, part.name, switches, part) : [])),
      ...setsUnder(part),
    ];
  });
  // A pick list limiting no core rule sits at the end of the chapter its group is under, directly or by a sub-group.
  const inChapter = new Set([node, ...node.children].map((n) => n.id));
  const ownPicks = node.id ? picksUnder().filter((row) => inChapter.has(pickChapter(row))) : [];
  return { rows: [...rows, ...choices.shown(direct.filter((r) => !coreHere(r))), ...setsUnder(), ...ownPicks], choices: choices.counted(choices.leading) };
}

/**
 * The setting's tree, or null for a pack without parts (it draws as today). `sources` are the campaign's sources after
 * `withExtends` and before `offeredSources`: a hidden follow-up is counted, so its rule must be here. `setUp` leaves the
 * core rules out (lb-11) and says set-up's head. `kindsAllowed` is what every attached pack allows (`kindsAllowed`),
 * for a list's "nobody can make a character"; without it, what the sources with parts allow. `leaveOut` are this pack's
 * rules that stand elsewhere on the screen (New campaign's "Pick before you start"): no row, and no count.
 */
export function settingChapters(
  sources: readonly RuleSource[],
  packId: string,
  { setUp = false, kindsAllowed: anyAllowed, leaveOut }: { setUp?: boolean; kindsAllowed?: ReadonlySet<PickOf>; leaveOut?: ReadonlySet<string> } = {},
): SettingTree | null {
  const settled = settleRequires(sources);
  const whole = settled.find((s) => s.packId === packId);
  if (!whole?.supplement || whole.supplement.parts.length === 0) return null;
  const source = { ...whole, supplement: whole.supplement, rules: leaveOut ? whole.rules.filter((r) => !leaveOut.has(r.id)) : whole.rules };
  const { groups = [] } = source.supplement;
  const reader = settingReader(settled, { ...source, supplement: source.supplement }, setUp, anyAllowed ?? kindsAllowedIn(settled));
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
  const section = (here: readonly SupplementPart[], node: Pick<GroupNode, 'id' | 'options' | 'children'>) => {
    const { rows, choices } = chapterRows(reader, here, node, setUp);
    all.push(...choices);
    const counts = choiceCounts(choices, here.filter((p) => p.kind === 'toolkit').map(reader.toolkitRow), rows.filter((r) => r.kind === 'pick'));
    return { rows, count: counts.line, shortCount: counts.short };
  };
  const chapters = tree.map((node) => {
    const inNode = new Set([node, ...node.children].flatMap((n) => n.parts));
    return { key: node.id || `category:${node.name}`, name: node.name, ...section(parts.filter((p) => inNode.has(p.id)), node) };
  });
  const loose = section(parts.filter((p) => !placedParts.has(p.id)), { id: '', options: reader.rules.map((r) => r.id).filter((id) => !placedRules.has(id)), children: [] });
  // A pick list with no core rule and no heading sits with the loose rows.
  const shown = chapters.filter((c) => c.rows.length > 0);
  const placedPicks = new Set([...shown.flatMap((c) => c.rows), ...loose.rows].flatMap((r) => (r.kind === 'pick' ? [r.group.id] : [])));
  const { choices, count } = choiceCounts(all);
  const toolkits = parts.filter((p) => p.kind === 'toolkit').map(reader.toolkitRow);
  const adventures = partKinds({ ...source, supplement: source.supplement }).adventures;
  // The setting itself is "The setting."; an add-on says whose it is (Q3 of the sitting of 4 December).
  const { writtenFor } = source.supplement;
  const addOn = !isSetting(source);
  const whose = addOn ? `${writtenFor.replace(/\.$/, '')}.` : 'The setting.';
  const { picks } = reader;
  // A setting with no choices has no chapters: its pick lists sit between its one line and its toolkit (62-4).
  if (choices === 0 && source.rules.length < whole.rules.length) return { head: `${whose} No other choices.`, noChoices: '', chapters: [], loose: [...picks, ...toolkits], adventures };
  if (choices === 0) return { head: `${whose} No choices.`, noChoices: noChoicesWords(parts.filter((p) => p.kind === 'rules').length, toolkits), chapters: [], loose: [...picks, ...toolkits], adventures };
  const setUpHead = all.some((c) => c.changed) ? count : `${count} as the book suggests`;
  const head = !setUp ? `${whose} ${count}.` : addOn ? `${whose} ${setUpHead}` : setUpHead;
  return { head, noChoices: '', chapters: shown, loose: [...loose.rows, ...picks.filter((p) => !placedPicks.has(p.group.id))], adventures };
}
