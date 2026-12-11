// A supplement's groups and pick lists (sp-10, sp-11, sp-13, sp-4; docs/specs/supplement-format.md; 07 "Supplements:
// parts, groups and pick lists"). A top-level `groups` list nests two levels at most (a heading, then a rule set); an
// option or a part names its `group`. A group may be pick one (one option, the setting's own way its first choice) or
// pick many (`of` classes or races: each class or kindred naming it is allowed one by one). `category` with no group
// reads as a heading with no id, as today's topics do. Pure; read alike by the importer and the checker (through
// packFile.ts) and by the option gate (optionGate.ts, the pick-many reason). The screens are spec C's.

import { ID } from './entryId.ts';
import type { OptionalRule } from './options.ts';
import type { RuleSource } from './ruleGroups.ts';
import { resolveReplaced } from './stack.ts';
import { readRulesFor, type RulesFor } from './rulesFor.ts';
import type { SupplementPart } from './supplementParts.ts';

export type GroupMode = 'pickOne' | 'pickMany';
export type PickOf = 'classes' | 'races';
const MODES: readonly GroupMode[] = ['pickOne', 'pickMany'];
/** The entry kind a pick-many group lists. */
const MEMBER_KIND: Readonly<Record<PickOf, string>> = { classes: 'class', races: 'race' };

export interface SupplementGroup {
  id: string;
  name: string;
  /** The heading it sits under; absent on a heading (and on a group read as one: too deep, or an unknown parent). */
  parentId?: string;
  mode?: GroupMode;
  /** A pick-many group's members' kind; only on pick many. */
  of?: PickOf;
  /** The ids it had before (entry `replaces`, F4; spec setting-format A-D12, #365): a class or kindred naming one joins it. */
  replaces?: string[];
  /** The gear mark (B1, rulesFor.ts): the chapter is gear's rules. Kept only when known. */
  rulesFor?: RulesFor;
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const text = (value: unknown) => (typeof value === 'string' ? value.trim() : '');

/**
 * A pack's `groups` list as groups, and what was off in it. A group with no valid id, or twice, is left out; an unknown
 * mode, or a pick many not listing classes or races, reads as a plain group; a group under a group that itself sits
 * under one (deeper than two, a loop included), or under a group the pack doesn't have, reads as a heading. Each said once.
 */
export function readGroups(value: unknown): { groups: SupplementGroup[]; notes: string[] } {
  const groups: SupplementGroup[] = [];
  const notes: string[] = [];
  if (!Array.isArray(value)) return { groups, notes: ['groups: should be a list; left out.'] };
  const parents = new Map<string, string>();
  value.forEach((raw, index) => {
    if (!isRecord(raw)) return notes.push(`groups: entry ${index + 1} isn't a group; left out.`);
    const id = text(raw.id);
    if (!ID.test(id)) return notes.push(`groups: entry ${index + 1} has no valid id (lowercase letters, digits and dashes); left out.`);
    if (groups.some((g) => g.id === id)) return notes.push(`groups: "${id}" appears twice; the second was left out.`);
    const group: SupplementGroup = { id, name: text(raw.name) || id };
    if (text(raw.parentId)) parents.set(id, text(raw.parentId));
    // Its old ids, as an entry's `replaces` (F4): the well-formed ones kept; resolveReplaced refuses the rest.
    const replaces = Array.isArray(raw.replaces) ? raw.replaces.map(text).filter((old) => ID.test(old) && old !== id) : [];
    if (replaces.length > 0) group.replaces = replaces;
    const mark = readRulesFor(raw.rulesFor);
    if (mark.value) group.rulesFor = mark.value;
    if (mark.note) notes.push(`groups: "${group.name}": ${mark.note}`);
    if (raw.mode !== undefined) {
      const mode = MODES.find((m) => m === raw.mode);
      if (!mode) notes.push(`groups: "${group.name}" has mode ${JSON.stringify(raw.mode)}; the modes are pickOne and pickMany. It is read as a plain group.`);
      else if (mode === 'pickMany' && raw.of !== 'classes' && raw.of !== 'races') {
        notes.push(`groups: "${group.name}" is pick many but lists ${JSON.stringify(raw.of ?? null)}; it lists classes or races. It is read as a plain group.`);
      } else {
        group.mode = mode;
        if (mode === 'pickMany') group.of = raw.of as PickOf;
      }
    }
    groups.push(group);
  });
  // Two levels at most: a parent must be one of the pack's headings (a group with no parent of its own).
  for (const group of groups) {
    const parentId = parents.get(group.id);
    if (!parentId) continue;
    const parent = groups.find((g) => g.id === parentId);
    if (!parent) notes.push(`groups: "${group.name}" sits under "${parentId}", which isn't one of this pack's groups. It is read as a heading.`);
    else if (parents.has(parent.id)) notes.push(`groups: "${group.name}" sits under "${parent.name}", which sits under another group: two levels at most. It is read as a heading.`);
    else group.parentId = parentId;
  }
  // Keep each group's keys in the file's order of meaning: id, name, parentId, mode, of, replaces, rulesFor.
  return {
    groups: groups.map(({ id, name, parentId, mode, of, replaces, rulesFor }) => ({ id, name, ...(parentId ? { parentId } : {}), ...(mode ? { mode } : {}), ...(of ? { of } : {}), ...(replaces ? { replaces } : {}), ...(rulesFor ? { rulesFor } : {}) })),
    notes,
  };
}

/** The group an entry names ('' for none). */
export const groupOf = (data: Record<string, unknown>): string => text(data.group);

/**
 * The group an id names now: the group with that id, else the one whose `replaces` names it (`resolveReplaced`; spec
 * setting-format A-D12, #365). Undefined when no group has it, now or before.
 */
function groupNamed(groups: readonly SupplementGroup[], groupId: string): SupplementGroup | undefined {
  const own = groups.find((g) => g.id === groupId);
  if (own || !groupId) return own;
  const asEntries = groups.map((group) => ({ group, kind: 'group', packEntryId: group.id, data: group.replaces ? { replaces: group.replaces } : {} }));
  return resolveReplaced(asEntries, 'group', groupId)?.group;
}

/** The id of the group an entry names, as it is now (an old id read as its group's id; no groups given, as written). */
const groupIdOf = (data: Record<string, unknown>, groups: readonly SupplementGroup[] | undefined): string => {
  const named = groupOf(data);
  return (groups && groupNamed(groups, named)?.id) || named;
};

interface EntryLike {
  kind: string;
  packEntryId: string;
  data: Record<string, unknown>;
}

/** One group of the tree: its options, its parts and (pick many) its members, by id, in the pack's order. */
export interface GroupNode {
  /** '' for a heading read from an option's `category` (no group named). */
  id: string;
  name: string;
  mode?: GroupMode;
  of?: PickOf;
  options: string[];
  parts: string[];
  members: string[];
  /** The rule sets under a heading (the second level); always empty on the second level. */
  children: GroupNode[];
}

/** The classes or kindreds that name a pick-many group, in the pack's order (sp-11: the members are read from the entries). */
export function groupMembers<T extends EntryLike>(groupId: string, entries: readonly T[], groups?: readonly SupplementGroup[]): T[] {
  const group = groups?.find((g) => g.id === groupId);
  const kinds = group?.of ? [MEMBER_KIND[group.of]] : Object.values(MEMBER_KIND);
  return entries.filter((e) => kinds.includes(e.kind) && groupIdOf(e.data, groups) === groupId);
}

/**
 * The tree spec C draws (sp-10): each heading in the file's order with its rule sets under it, then a heading with no id
 * per option `category` not in a group (in the order the categories first appear). An option naming a group the pack
 * doesn't have falls back to its category; an option with neither sits in no heading.
 */
export function groupTree(groups: readonly SupplementGroup[], entries: readonly EntryLike[], parts: readonly SupplementPart[] = []): GroupNode[] {
  const known = new Set(groups.map((g) => g.id));
  const options = entries.filter((e) => e.kind === 'option');
  const node = (group: SupplementGroup): GroupNode => ({
    id: group.id,
    name: group.name,
    ...(group.mode ? { mode: group.mode } : {}),
    ...(group.of ? { of: group.of } : {}),
    options: options.filter((o) => groupOf(o.data) === group.id).map((o) => o.packEntryId),
    parts: parts.filter((p) => p.group === group.id).map((p) => p.id),
    members: group.mode === 'pickMany' ? groupMembers(group.id, entries, groups).map((e) => e.packEntryId) : [],
    children: [],
  });
  const tree = groups.filter((g) => !g.parentId).map(node);
  for (const group of groups.filter((g) => g.parentId)) tree.find((n) => n.id === group.parentId)?.children.push(node(group));
  const byCategory = new Map<string, string[]>();
  for (const option of options.filter((o) => !known.has(groupOf(o.data)))) {
    const category = text(option.data.category);
    if (category) byCategory.set(category, [...(byCategory.get(category) ?? []), option.packEntryId]);
  }
  return [...tree, ...[...byCategory].map(([name, ids]) => ({ id: '', name, options: ids, parts: [], members: [], children: [] }))];
}

/**
 * The campaign's pick-many gate: the packs' groups, and either the member ids the campaign allows (a supplement's lists,
 * every member off until allowed, sp-3) or, for a setting's own lists, which start allowed (page 62, 62-3, approved
 * 2026-12-04), the member ids switched off.
 */
export type PickGate = { groups?: readonly SupplementGroup[]; picked?: readonly string[] } | { groups?: readonly SupplementGroup[]; off: readonly string[] };

/** Whether a pick-many gate lets this member in: the one reading of `picked` and `off`. */
export const gateAllows = (gate: PickGate, memberId: string): boolean => ('off' in gate ? !gate.off.includes(memberId) : (gate.picked?.includes(memberId) ?? false));

/**
 * The pick-many group that keeps this class or kindred out of play ('' while it is in play by its group). Only a member
 * of its group's own kind is gated; an option's or a part's group is a heading. With no groups given, nothing is gated,
 * so every reader behaves as before until spec C stores the allowed ids.
 */
export function pickOff(entry: { kind: string; packEntryId?: string; data: Record<string, unknown> }, gate: PickGate | undefined): string {
  const groupId = groupOf(entry.data);
  if (!groupId || !gate?.groups) return '';
  const group = groupNamed(gate.groups, groupId);
  if (!group?.of || group.mode !== 'pickMany' || MEMBER_KIND[group.of] !== entry.kind) return '';
  const id = entry.packEntryId ?? text(entry.data.id);
  return gateAllows(gate, id) ? '' : group.id;
}

/** The members of a pick-many group the campaign allows, by id ("3 of 16 allowed"); none while no ids are stored (sp-3). */
export function pickedMembers(groupId: string, entries: readonly EntryLike[], picked: readonly string[] | undefined, groups?: readonly SupplementGroup[]): string[] {
  return groupMembers(groupId, entries, groups).map((e) => e.packEntryId).filter((id) => picked?.includes(id) ?? false);
}

/** The setting's own rule a pick-one rivals (C10): the pack and the option, so the screen says the setting's name. */
export interface SettingWay {
  packId: string;
  packName: string;
  shortName: string;
  optionId: string;
  optionName: string;
}

/**
 * The setting's own option a pick-one carries the `ruleKey` of (sp-10, C10, tf-1): the first attached setting pack (top
 * of the stack first) other than the pick-one's own with an option of that key. Null when the pick-one has no
 * `ruleKey` or no attached setting has a rule of it.
 */
export function settingWayOf(option: OptionalRule, ownPackId: string, sources: readonly RuleSource[]): SettingWay | null {
  if (!option.ruleKey) return null;
  for (const source of sources) {
    if (source.packId === ownPackId || source.kind !== 'setting') continue;
    const rule = source.rules.find((r) => r.ruleKey === option.ruleKey && !r.extends);
    if (rule) return { packId: source.packId, packName: source.name, shortName: source.shortName, optionId: rule.id, optionName: rule.name };
  }
  return null;
}

/** An adventure part's own rules (sp-13): the options naming it, by id, in the pack's order, under each adventure part. */
export function adventureRules(parts: readonly SupplementPart[], entries: readonly EntryLike[]): { partId: string; options: string[] }[] {
  return parts
    .filter((p) => p.kind === 'adventure')
    .map((p) => ({ partId: p.id, options: entries.filter((e) => e.kind === 'option' && text(e.data.part) === p.id).map((e) => e.packEntryId) }));
}

/**
 * The choices an adventure's own rules start at (sp-4): `on` for each one with an `on` choice, once its part is allowed
 * (no allowed list given: every part is, as the part gate reads it). A rule with no `on` choice is left at its default.
 */
export function startingChoices(parts: readonly SupplementPart[], entries: readonly EntryLike[], allowed: readonly string[] | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  for (const { partId, options } of adventureRules(parts, entries)) {
    if (allowed && !allowed.includes(partId)) continue;
    for (const id of options) {
      const option = entries.find((e) => e.kind === 'option' && e.packEntryId === id);
      const choices = Array.isArray(option?.data.choices) ? option.data.choices.filter(isRecord) : [];
      if (choices.some((c) => c.id === 'on')) out[id] = 'on';
    }
  }
  return out;
}

/**
 * The checker's notes on what names a group (spec A, The checker): a pick-one holding other than one option; an entry
 * naming a pick-many group that isn't of what it lists. Entries are listed by the file part they came from.
 */
export function groupNotes(groups: readonly SupplementGroup[] | undefined, entries: readonly { key: string; name: string; kind: string; data: Record<string, unknown> }[]): string[] {
  if (!groups) return [];
  const notes: string[] = [];
  for (const group of groups.filter((g) => g.mode === 'pickOne')) {
    const held = entries.filter((e) => e.kind === 'option' && groupOf(e.data) === group.id).length;
    if (held !== 1) notes.push(`groups: "${group.name}" is pick one but holds ${held} options; a pick-one holds exactly one option, the setting's own way its first choice.`);
  }
  for (const entry of entries) {
    const group = groups.find((g) => g.id === groupOf(entry.data));
    if (group?.mode === 'pickMany' && group.of && MEMBER_KIND[group.of] !== entry.kind) {
      notes.push(`${entry.key}: "${entry.name}" names "${group.name}", a pick-many of ${group.of}, so it is never offered there.`);
    }
  }
  return notes;
}
