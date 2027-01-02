// What a campaign allows of a supplement (docs/specs/supplement-switches.md, "The campaign's allowed state"; C-1 A,
// ruled at sitting B): its toolkit and adventure parts (sp-12) and the members of its pick-many groups (sp-11), kept
// per attached pack inside the pack link's own option choices under reserved keys, so `rules.setOptions` saves them,
// logs them and undoes them as built, with no migration and no new command.
//   "$part:<part id>" and "$pick:<class or kindred id>", each "on" or "off". An option's id is lowercase letters,
// digits and dashes (entryId.ts ID), so a reserved key never meets one. "off" is written when the GM switches a piece
// off, so a reader can tell "switched off" from "never stored" (a setting's `startsOn` part, docs/specs/setting-switches.md).
// Attaching a pack stores none of them: every part and every member is off (sp-3), but for a setting's toolkit parts
// marked `startsOn`, a setting's own pick-many members and an adventure pack's, which are allowed until "off" is stored
// (lb-3, lb-12; 62-3; CL-1 B, cl-17). A supplement's member in a required pack's group (cl-2) reads its own pack's rule. Allowing an adventure turns its
// own rules on in the same change (sp-4); switching it off leaves their choices stored, and the campaign reads them at
// their defaults while it is off (settingChoices.ts `choicesInPlay`); allowed again, they count as the GM left them
// (#446; 60-4). Pure.

import type { Choices } from './optionGate.ts';
import { madeChoice, oldIdsOf } from './renamedChoices.ts';
import { gateAllows, startingChoices, type PickGate, type SupplementGroup } from './supplementGroups.ts';
import type { PackKind } from './packFile.ts';
import { entryByRef } from './stack.ts';
import { startingParts, type PartGate, type SupplementPart } from './supplementParts.ts';

export const PART_KEY = '$part:';
export const PICK_KEY = '$pick:';

/** The reserved key a part's allowed state is stored under. */
export const partKey = (partId: string) => `${PART_KEY}${partId}`;
/** The reserved key a pick-many member's allowed state is stored under. */
export const pickKey = (memberId: string) => `${PICK_KEY}${memberId}`;
/** Whether an option-choices key is one of the campaign's allowed state, not an option's. */
export const isAllowedKey = (key: string) => key.startsWith(PART_KEY) || key.startsWith(PICK_KEY) || key.startsWith(KEPT_KEY);

/**
 * A setting's rule its parent hides is stored at its default, as everywhere, so every reader (the database's too) reads
 * it as off; what the GM chose is kept beside it under "$kept:<option id>" until the parent is back (#378, story 23 of
 * docs/specs/setting-switches.md). `changesWith` (ruleGroups.ts) is the one writer.
 */
export const KEPT_KEY = '$kept:';
export const keptKey = (optionId: string) => `${KEPT_KEY}${optionId}`;
/** The choices with every kept one back under its own rule, as if nothing were hidden. */
export const withKeptBack = (choices: Choices): Choices =>
  Object.fromEntries([...Object.entries(choices).filter(([key]) => !key.startsWith(KEPT_KEY)), ...Object.entries(choices).flatMap(([key, value]) => (key.startsWith(KEPT_KEY) ? [[key.slice(KEPT_KEY.length), value]] : []))]);
/** `settled` (the hidden rules at their default) with what each of them had in `chosen` kept beside it. */
export const keepingHidden = (chosen: Choices, settled: Choices): Choices => ({
  ...settled,
  ...Object.fromEntries(Object.entries(chosen).flatMap(([id, choice]) => (settled[id] === choice ? [] : [[keptKey(id), choice]]))),
});

/** The choices with nothing kept for these rules: a preset or Reset that sets them replaces what was kept. */
export const withoutKept = (choices: Choices, ruleIds: readonly string[]): Record<string, string> =>
  Object.fromEntries(Object.entries(choices).filter(([key]) => !ruleIds.some((id) => keptKey(id) === key)));

/**
 * Reset to the books' defaults on set-up (sitting C of #459): the rules at `defaults`, every toolkit, article and pick list
 * as stored, as the Rules tab's Reset leaves them; a choice kept for a hidden follow-up is a rule's, so it goes.
 */
export const withRulesAtDefaults = (choices: Choices, defaults: Choices): Choices => ({
  ...Object.fromEntries(Object.entries(choices).filter(([key]) => key.startsWith(PART_KEY) || key.startsWith(PICK_KEY))),
  ...defaults,
});

const idsUnder = (choices: Choices, prefix: string) =>
  Object.entries(choices).flatMap(([key, value]) => (key.startsWith(prefix) && value === 'on' ? [key.slice(prefix.length)] : []));

/** The pick-many member ids a pack link allows, in the order stored. */
export const allowedPicks = (choices: Choices): string[] => idsUnder(choices, PICK_KEY);

/**
 * Whether a pack link's pick lists start allowed: the setting itself (kind `setting`, written for no other pack,
 * by `prefers` or `requires`; `writtenForNone`, supplementParts.ts) and a pack of kind `adventure`, whether or not it
 * names a setting (CL-1 B, cl-17, sitting B of 5 December). A supplement's, an add-on's, and a `prefers`-only setting
 * pack's start off (sp-3; ruled "Keep as add-on", 4 December). The one rule the gate and a switch-off's date
 * (`switchedOffAt`) read.
 */
export const picksStartAllowed = (pack: Partial<Pick<AllowedSource, 'kind' | 'prefers' | 'requires'>>): boolean =>
  pack.kind === 'adventure' || (pack.kind === 'setting' && !pack.prefers && (pack.requires?.length ?? 0) === 0);

/**
 * A pack's groups as its gate reads them (cl-2, ZS-S4): its own first, then the groups of each attached pack its
 * `meta.requires` names (by that pack's `meta.id`, else its link id), so a supplement's class or kindred naming the
 * setting's pick-many group joins it. The member still reads its own pack's rule and its own link's stored picks
 * (CL-1 B, cl-17). Undefined when there are none, so a pack with neither reads as before.
 */
export function groupsWithRequired(
  pack: Pick<AllowedSource, 'groups' | 'requires'>,
  packs: readonly { metaId?: string; refId?: string | null; groups?: readonly SupplementGroup[] }[],
): readonly SupplementGroup[] | undefined {
  const required = (pack.requires ?? []).flatMap((id) => packs.find((p) => p.metaId === id || p.refId === id)?.groups ?? []);
  return required.length === 0 ? pack.groups : [...(pack.groups ?? []), ...required];
}

/**
 * A pack link's pick-many gate: a supplement's or an add-on's members are off until stored "on" (sp-3); the setting
 * itself has its lists start allowed (`picksStartAllowed`), so only a member stored "off" is out (page 62, 62-3,
 * approved 2026-12-04: "12 of 12 allowed" on set-up), as a `startsOn` toolkit is. Attaching stores nothing either way.
 */
function pickGateOf(pack: Pick<AllowedSource, 'kind' | 'optionChoices' | 'groups' | 'prefers' | 'requires'>): PickGate {
  const groups = pack.groups ? { groups: pack.groups } : {};
  if (!picksStartAllowed(pack)) return { ...groups, picked: allowedPicks(pack.optionChoices) };
  return { ...groups, off: Object.entries(pack.optionChoices).flatMap(([key, value]) => (key.startsWith(PICK_KEY) && value === 'off' ? [key.slice(PICK_KEY.length)] : [])) };
}

/** Each pack with its groups as its gate reads them (`groupsWithRequired`): for readers handed the packs alone. */
export const withRequiredGroups = <T extends Pick<AllowedSource, 'groups' | 'requires'> & { metaId?: string; refId?: string | null }>(packs: readonly T[]): T[] =>
  packs.map((p) => {
    const groups = groupsWithRequired(p, packs);
    return groups === p.groups ? p : { ...p, groups };
  });

/** Whether a pack link allows a pick-many member, by id: the gate's own reading, for a list's row and its pop-up. */
export const pickAllowed = (pack: Pick<AllowedSource, 'kind' | 'optionChoices' | 'prefers' | 'requires'>) => {
  const gate = pickGateOf(pack);
  return (memberId: string): boolean => gateAllows(gate, memberId);
};

/** One attached pack as the gate reads it: its kind, its stored choices, and the parts and groups its file has (absent: none). */
export interface AllowedSource {
  kind: PackKind;
  optionChoices: Choices;
  parts?: readonly SupplementPart[];
  groups?: readonly SupplementGroup[];
  /** The setting a supplement names (`meta.prefers`, sp-9; words or an id, only whether one is named counts here). */
  prefers?: string;
  /** The packs it needs (`meta.requires`): an add-on needs its setting; the setting itself needs none (Q3 of 4 December). */
  requires?: readonly string[];
}

/**
 * The part ids a pack link allows: those stored "on", in the order stored, then a setting's toolkit parts that start on
 * (`startingParts`) and have nothing stored.
 */
export function allowedParts(pack: Pick<AllowedSource, 'kind' | 'optionChoices' | 'parts'>): string[] {
  const starting = startingParts(pack.parts ?? [], pack.kind).filter((id) => pack.optionChoices[partKey(id)] === undefined);
  return [...idsUnder(pack.optionChoices, PART_KEY), ...starting];
}

/**
 * The part and pick-many gate for one attached pack (optionGate.ts): a pack with parts allows only its
 * `allowedParts`; a pack with groups allows only the members stored "on". A pack with neither gets no gate, so it reads
 * as before.
 */
export function gateOf(pack: AllowedSource): (PartGate & PickGate) | undefined {
  if (!pack.parts && !pack.groups) return undefined;
  return {
    parts: pack.parts ?? [],
    ...(pack.parts ? { allowed: allowedParts(pack) } : {}),
    ...(pack.groups ? pickGateOf(pack) : {}),
  };
}

/** Whether a choice that the option still has is stored for it, under its own id or an old one. */
function hasChoice(choices: Choices, entries: readonly { kind: string; packEntryId: string; data: Record<string, unknown> }[], id: string): boolean {
  const made = madeChoice(choices, { id, replaces: oldIdsOf(entries, 'option', id) });
  const listed: unknown = entryByRef(entries, 'option', id)?.data.choices;
  return made !== undefined && Array.isArray(listed) && listed.some((c: unknown) => (c as { id?: unknown } | null)?.id === made);
}

/**
 * Where Reset to the books' defaults puts the own rules of each adventure allowed now or before (#446): on, which is how
 * they start (sp-4) and what their rows call the book's choice. Without it a reset would read as the GM's own "off" when
 * the adventure is allowed again. Nothing for an adventure never allowed: its rules start on by themselves.
 */
export const adventureDefaults = (
  choices: Choices,
  parts: readonly SupplementPart[],
  entries: readonly { kind: string; packEntryId: string; data: Record<string, unknown> }[],
): Choices => startingChoices(parts, entries, parts.filter((p) => choices[partKey(p.id)] !== undefined).map((p) => p.id));

/**
 * The link's choices with a part allowed or not (sp-12), the one change `rules.setOptions` saves (its Undo saves the
 * choices before). Allowing an adventure turns each of its own rules with an `on` choice on with it (sp-4); switching
 * it off leaves their choices as stored, and allowing it again brings them back (#446; 60-4): a key stored for the part
 * says that it was allowed before. A rule with no choice stored then (an update brought it) starts on. Before the first
 * time the stored choices are the book's defaults from the attach step, never the GM's. `entries` are the pack's own
 * entries (its options among them).
 */
export function withPartAllowed(
  choices: Choices,
  part: SupplementPart,
  allowed: boolean,
  entries: readonly { kind: string; packEntryId: string; data: Record<string, unknown> }[],
): Choices {
  const starting = allowed && part.kind === 'adventure' ? startingChoices([part], entries, [part.id]) : {};
  const before = choices[partKey(part.id)] !== undefined;
  const own = Object.fromEntries(Object.entries(starting).filter(([id]) => !(before && hasChoice(choices, entries, id))));
  return { ...choices, ...own, [partKey(part.id)]: allowed ? 'on' : 'off' };
}

/**
 * `choices` with the keys a change moved (those that differ between `from` and `to`) set as `to` has them, a key `to`
 * lacks taken out; every other key stays as it is. A change replayed on a link's choices read fresh (a change saved
 * since the screen read them is kept), or, from after to before, its Undo, which puts back only what it moved.
 */
export function withMoved(choices: Choices, from: Choices, to: Choices): Choices {
  const out = { ...choices };
  for (const key of new Set([...Object.keys(from), ...Object.keys(to)])) {
    if (from[key] === to[key]) continue;
    if (to[key] === undefined) delete out[key];
    else out[key] = to[key]!;
  }
  return out;
}

/** The link's choices with these pick-many members allowed or not (sp-11; Allow all and Allow none are one change). */
export function withPicks(choices: Choices, memberIds: readonly string[], allowed: boolean): Choices {
  return { ...choices, ...Object.fromEntries(memberIds.map((id) => [pickKey(id), allowed ? 'on' : 'off'])) };
}

/** A logged change as the switch-off reader needs it (core/events.ts LogEvent). */
interface LoggedChange {
  type: string;
  seq: number;
  targetTable: string;
  targetId: string | null;
  before: Record<string, unknown> | null;
  after: Record<string, unknown> | null;
  createdAt: string;
}

const stateIn = (row: Record<string, unknown> | null, key: string): string | undefined => {
  const choices = row?.option_choices;
  if (!choices || typeof choices !== 'object' || Array.isArray(choices)) return undefined;
  const value = (choices as Record<string, unknown>)[key];
  return typeof value === 'string' ? value : undefined;
};

/** Whether a piece's key reads as allowed while nothing is stored: a setting's `startsOn` toolkit, or a member of a list that starts allowed. */
function startsAllowed(key: string, pack: Partial<Pick<AllowedSource, 'kind' | 'parts' | 'prefers' | 'requires'>>): boolean {
  if (key.startsWith(PART_KEY)) return startingParts(pack.parts ?? [], pack.kind ?? '').includes(key.slice(PART_KEY.length));
  return key.startsWith(PICK_KEY) && picksStartAllowed(pack);
}

/**
 * When a piece was switched off (56-4: "Switched off on 2 December, in New kindreds."), read from the change's own
 * logged event: the newest `rules.setOptions` line on the pack link whose choices took the piece's key from "on" to
 * anything else (an Undo is a new `rules.setOptions` too), or took it from nothing to "off" where nothing stored reads
 * as allowed (`pack`, the link as the gate reads it): the first switch-off of a toolkit on from the start (`startsOn`),
 * or of a setting's own list member (62-3). "Allow none" on a list that starts off writes "off" over nothing for
 * members never on: no date. Null when no such line is found, or the newest line on the key left it on. `key` is
 * `partKey` or `pickKey`; the events are the campaign's `rules.setOptions` lines (loadCommandLog).
 */
export function switchedOffAt(
  events: readonly LoggedChange[],
  linkId: string,
  key: string,
  pack: Partial<Pick<AllowedSource, 'kind' | 'parts' | 'prefers' | 'requires'>>,
): { at: string } | null {
  const touching = events
    .filter((e) => e.type === 'rules.setOptions' && e.targetTable === 'campaign_packs' && e.targetId === linkId && stateIn(e.before, key) !== stateIn(e.after, key))
    .sort((a, b) => b.seq - a.seq);
  const newest = touching[0];
  if (!newest) return null;
  const before = stateIn(newest.before, key);
  const after = stateIn(newest.after, key);
  // A toolkit on from the start, or a setting's list member allowed from the start (62-3), goes off from nothing stored.
  const fromStart = before === undefined && after === 'off' && startsAllowed(key, pack);
  if (!fromStart && (before !== 'on' || after === 'on')) return null;
  return { at: newest.createdAt };
}

/**
 * The list a piece is switched in (56-4's "in New kindreds"): a pick-many member's group, or a part's group, by name.
 * Null when the key names nothing in the pack, or the part sits in no group.
 */
export function listOf(key: string, pack: Pick<AllowedSource, 'parts' | 'groups'>, entries: readonly { kind: string; packEntryId: string; data: Record<string, unknown> }[]): string | null {
  const groupName = (id: unknown) => (typeof id === 'string' ? (pack.groups?.find((g) => g.id === id.trim())?.name ?? null) : null);
  if (key.startsWith(PART_KEY)) return groupName(pack.parts?.find((p) => p.id === key.slice(PART_KEY.length))?.group);
  if (key.startsWith(PICK_KEY)) {
    const id = key.slice(PICK_KEY.length);
    // A pick stored under an old id (arch2-7; KG-8): a class's or a kindred's.
    return groupName((entryByRef(entries, 'class', id) ?? entryByRef(entries, 'race', id))?.data.group);
  }
  return null;
}
