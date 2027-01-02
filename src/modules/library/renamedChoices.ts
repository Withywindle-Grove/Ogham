// A campaign's rule choice on a renamed option (spec supplement-import, "Renamed ids read through"; ticket #315 part b).
// A campaign pack stores its choices by option id (`campaign_packs.option_choices`); when an update renames an option
// through its `replaces`, the stored key is the old id. The choice is read through the rename at every read, never
// by rewriting the stored map: under the option's own id first (the new id wins when both are stored), else under an
// old id it replaces, in the order its `replaces` lists them. The old ids are replaces.ts' (`replacedBy`), so a claim
// the checker refuses (story 19) moves no choice. Pure.
import type { Choices, OptionalRule } from './options.ts';
import { replacedBy } from './replaces.ts';

type Entry = { kind: string; packEntryId: string; data: Record<string, unknown> };

/** Each entry's old ids, keyed "<kind>/<id>": its `replaces`, less any refused claim. `entries` are one pack's. */
export function oldIdsByEntry(entries: readonly Entry[]): Map<string, string[]> {
  const out = new Map<string, string[]>();
  for (const [key, entry] of replacedBy(entries)) {
    const at = `${entry.kind}/${entry.packEntryId}`;
    out.set(at, [...(out.get(at) ?? []), key.slice(entry.kind.length + 1)]);
  }
  return out;
}

/** The old ids that now read as this entry (oldIdsByEntry, for one entry). */
export function oldIdsOf(entries: readonly Entry[], kind: string, id: string): string[] {
  return oldIdsByEntry(entries).get(`${kind}/${id}`) ?? [];
}

/**
 * The choice a map holds under an id. Only its own keys: an id is a pack author's word, so it may also be a name every
 * object inherits ("constructor"; ticket #499).
 */
export function ownChoice(choices: Readonly<Choices>, id: string): string | undefined {
  return Object.hasOwn(choices, id) ? choices[id] : undefined;
}

/** The choice made for an option, read through its rename; undefined when none was made under any of its ids. */
export function madeChoice(choices: Choices, option: { id: string; replaces?: readonly string[] }): string | undefined {
  return [option.id, ...(option.replaces ?? [])].map((id) => ownChoice(choices, id)).find((choice) => choice !== undefined);
}

/**
 * The choice picked for a rule: made, and one the rule still has; undefined where a reader falls back on the default.
 * For a rule its book leaves open (`noDefault`, brl-3) only this is a pick.
 */
export function pickedChoice(rule: OptionalRule, choices: Choices): string | undefined {
  const made = madeChoice(choices, rule);
  return rule.choices.some((c) => c.id === made) ? made : undefined;
}

/**
 * Whether the choice made for a rule is one the rule no longer has (#2634): the pack renamed or dropped it, or the pack that
 * brought it has left. The default counts until the GM picks again; the stored choice stays as it is (rsm-9).
 */
export const isGone = (rule: OptionalRule, choices: Choices): boolean => madeChoice(choices, rule) !== undefined && pickedChoice(rule, choices) === undefined;

/** The choice the book prefers; undefined for a rule its book leaves open (`noDefault`, brl-2): no screen calls a choice of it the book's. */
export const bookDefault = (rule: OptionalRule): string | undefined => (rule.noDefault ? undefined : rule.defaultChoice);

/** Whether the choice in use differs from the book's; never for a rule its book leaves open (`noDefault`). */
export const isChanged = (rule: OptionalRule, choices: Choices): boolean => !rule.noDefault && (pickedChoice(rule, choices) ?? rule.defaultChoice) !== rule.defaultChoice;

/**
 * The choices with a rule put back at its default, as a hidden add-on is (A1): the default is stored. For a rule its
 * book leaves open (`noDefault`) the pick goes instead, so the default never reads as the GM's own pick.
 */
export function atDefault(rule: OptionalRule, choices: Choices): Choices {
  if (!rule.noDefault) return { ...choices, [rule.id]: rule.defaultChoice };
  return Object.fromEntries(Object.entries(choices).filter(([id]) => id !== rule.id && !rule.replaces?.includes(id)));
}

/**
 * Whether an option's `extends` (of-1) names this base option: by its own id or an old id it replaces (review of spec
 * supplement-import, finding 2), so an overlay written before an update renamed its base still joins it. Read wherever
 * an overlay is matched to its base (ruleGroups.ts' `withExtends`, settingChoices.ts' `choiceInPlay`).
 */
export function extendsOption(extendsId: unknown, option: { id: string; replaces?: readonly string[] }): boolean {
  const id = typeof extendsId === 'string' ? extendsId.trim() : '';
  return id !== '' && (id === option.id || (option.replaces ?? []).includes(id));
}

/**
 * The choices as a reader keyed by option id reads them (a rules set's `byOption`): each renamed option's choice added
 * under its new id when only an old id holds one. A new map, for reading only: never saved (the stored keys stay as
 * they are). The same map back when nothing is renamed.
 */
export function choicesReadThrough(choices: Choices, entries: readonly Entry[]): Choices {
  const added: Choices = {};
  for (const [key, entry] of replacedBy(entries)) {
    if (entry.kind !== 'option' || ownChoice(choices, entry.packEntryId) !== undefined || ownChoice(added, entry.packEntryId) !== undefined) continue;
    const chosen = ownChoice(choices, key.slice('option/'.length));
    if (chosen !== undefined) added[entry.packEntryId] = chosen;
  }
  return Object.keys(added).length === 0 ? choices : { ...choices, ...added };
}
