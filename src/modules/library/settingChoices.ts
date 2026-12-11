// The campaign's choices in play (spec setting-in-play, "The settled choices"): every option's choice, read through a
// rename and an overlay, add-ons at their default when their parent hasn't the choice they need, and each attached
// pack's own option also under its pack's keys (cl-1). The setting in play (settingInPlay.ts) settles them once and
// hands them out as `choices`; these readers are what it settles them with.
import type { CampaignPack } from './campaignPacks.ts';
import { gateOf } from './campaignAllowed.ts';
import { packChoiceKey, requiresOf, specParts, withRequires } from './optionGate.ts';
import { entryByRef } from './stack.ts';
import { readOptions } from './options.ts';
import type { RuleGroup } from './ruleGroups.ts';
import { extendsOption, madeChoice, oldIdsOf } from './renamedChoices.ts';
import { partOff } from './supplementParts.ts';

/**
 * The words for an option spec's choices ("Bronze"; several: "Bronze, Reed slots"): each choice's `short`, else its
 * name, from the option in the campaign; a choice the campaign doesn't know reads as written.
 */
export function choiceWords(all: readonly { kind: string; packEntryId: string; data: Record<string, unknown> }[], spec: string): string {
  const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
  return specParts(spec)
    .map((part) => {
      // An option the spec names by an old id (arch2-7; KG-8).
      const option = entryByRef(all, 'option', part.option);
      const choice = (Array.isArray(option?.data.choices) ? option.data.choices : []).filter(isRecord).find((c) => String(c.id ?? '') === (part.choice || 'on'));
      const words = choice ? [choice.short, choice.name].find((w): w is string => typeof w === 'string' && w.trim() !== '') : undefined;
      return words?.trim() || (part.choice ? `${part.option}=${part.choice}` : part.option);
    })
    .join(', ');
}

/**
 * The choice in play for a pack's option (its default when none), by the option's id; undefined when the campaign
 * hasn't it. A pack's own option reads that pack's own choice even when another pack decides its ruleKey group
 * (ruled 2026-11-02): the group's effective choice is `groupChoice`.
 */
export function choiceInPlay(setting: { all: readonly { kind: string; packEntryId: string; packId: string; data: Record<string, unknown> }[]; packs: readonly CampaignPack[] }, optionId: string, packId?: string): string | undefined {
  // With a pack id, that pack's own option (a cross-pack key, cl-1); else the first of that id.
  const option = setting.all.find((e) => e.kind === 'option' && e.packEntryId === optionId && (packId === undefined || e.packId === packId));
  if (!option) return undefined;
  // An option that extends another (of-1) has no choice of its own: the base's counts.
  if (typeof option.data.extends === 'string' && option.data.extends.trim()) return undefined;
  const pack = setting.packs.find((p) => p.packId === option.packId);
  // An adventure's own rule while its adventure isn't allowed (sp-4, US 27): at its default, its stored choice kept.
  if (pack && partOff(option.data, gateOf(pack))) return typeof option.data.default === 'string' ? option.data.default : undefined;
  // Read through a rename (spec supplement-import, ticket #315): a choice stored under an old id the option replaces
  // counts, the new id first; the stored map is never rewritten.
  const stored = pack?.optionChoices ?? {};
  const own = setting.all.filter((e) => e.kind === 'option' && e.packId === option.packId);
  const replaces = oldIdsOf(own, 'option', optionId);
  const chosen: unknown = madeChoice(stored, { id: optionId, replaces });
  // A choice an overlay brought (of-1) counts only while that overlay is attached; else the default, as on the Rules row.
  const known = choiceIdsOf(setting.all, option, replaces);
  if (typeof chosen === 'string' && (known.size === 0 || known.has(chosen))) return chosen;
  return typeof option.data.default === 'string' ? option.data.default : undefined;
}

/** An option's choice ids, with those of every attached option that extends it (of-1), by its id or an old one (`replaces`). */
function choiceIdsOf(all: readonly { kind: string; data: Record<string, unknown> }[], option: { packEntryId: string; data: Record<string, unknown> }, replaces: readonly string[]): Set<string> {
  const ids = (data: Record<string, unknown>) => (Array.isArray(data.choices) ? data.choices : []).flatMap((c: unknown) => (c && typeof c === 'object' && typeof (c as { id?: unknown }).id === 'string' ? [(c as { id: string }).id] : []));
  const extending = all.filter((e) => e.kind === 'option' && extendsOption(e.data.extends, { id: option.packEntryId, replaces }));
  return new Set([...ids(option.data), ...extending.flatMap((e) => ids(e.data))]);
}

/**
 * Every option's choice in play, by option id (the default where none was made). An add-on whose parent hasn't the
 * choice it `requires` reads its default, whatever is stored (07; A1, bq3-13).
 */
export function choicesInPlay(setting: { all: readonly { kind: string; packEntryId: string; packId: string; data: Record<string, unknown> }[]; packs: readonly CampaignPack[] }): Record<string, string> {
  const out: Record<string, string> = {};
  const options = setting.all.filter((e) => e.kind === 'option');
  for (const option of options) {
    const chosen = choiceInPlay(setting, option.packEntryId);
    if (chosen !== undefined) out[option.packEntryId] = chosen;
  }
  // Each add-on at its default (its declared one, else its first choice, as readOptions reads it).
  const addOns = readOptions(options.filter((o) => Object.keys(requiresOf(o.data)).length > 0).map((o) => ({ kind: 'option' as const, packEntryId: o.packEntryId, name: o.packEntryId, data: o.data })));
  return { ...withRequires(addOns, out) };
}

/**
 * The choices with each attached pack's option also under its pack's key (`packChoiceKey`, cl-1), so a cross-pack key
 * ("fen-rules:lift-kindred-limits=on", ZS-T3) reads that pack's switch: the option read by its bare id gives its choice
 * in play (an add-on hidden at its default included); another pack's option of the same id, its own. The key names
 * the pack as other packs do: its link's `metaId` and `refId` (the ids `groupsWithRequired` finds a pack by), never
 * the library row's id. A pack the campaign hasn't attached has no key, so a key naming it is off. A lookup built
 * when the setting is read, not a store.
 */
export function withPackChoices(setting: { all: readonly { kind: string; packEntryId: string; packId: string; data: Record<string, unknown> }[]; packs: readonly CampaignPack[] }, choices: Readonly<Record<string, string>>): Record<string, string> {
  const out: Record<string, string> = { ...choices };
  const options = setting.all.filter((e) => e.kind === 'option');
  for (const option of options) {
    const first = options.find((o) => o.packEntryId === option.packEntryId);
    const chosen = first === option ? choices[option.packEntryId] : choiceInPlay(setting, option.packEntryId, option.packId);
    if (chosen === undefined) continue;
    const pack = setting.packs.find((p) => p.packId === option.packId);
    for (const ref of new Set([pack?.metaId, pack?.refId])) if (ref) out[packChoiceKey(ref, option.packEntryId)] = chosen;
  }
  return out;
}

/** The campaign's choices in play with each pack's own option also under its pack's keys (cl-1): the one reading the kindred line and the setting share. */
export const choicesWithPackKeys = (setting: Parameters<typeof choicesInPlay>[0]): Record<string, string> => withPackChoices(setting, choicesInPlay(setting));

/**
 * The keys of the campaign's choices that hold one attached pack's option's choice (kindred abilities line, seam 1):
 * its bare id when it is the copy the bare id reads (the first option of that id, as `withPackChoices` reads it), and
 * its pack's keys (`packChoiceKey`, its link's `metaId` and `refId`). The kindred line tries each of the rule's
 * choices under every one of them, so a cross-pack key reads the choice tried (cl-1). None for a pack not attached.
 */
export function ruleChoiceKeys(setting: { all: readonly { kind: string; packEntryId: string; packId: string }[]; packs: readonly CampaignPack[] }, optionId: string, packId: string): string[] {
  const first = setting.all.find((e) => e.kind === 'option' && e.packEntryId === optionId);
  const pack = setting.packs.find((p) => p.packId === packId);
  return [...(first?.packId === packId ? [optionId] : []), ...[...new Set([pack?.metaId, pack?.refId])].flatMap((ref) => (ref ? [packChoiceKey(ref, optionId)] : []))];
}

/** The rule that counts for a `ruleKey` group (the campaign's effective choice for the topic); null when no attached pack has the key. */
export function groupChoice(setting: { readonly ruleGroups: readonly RuleGroup[] }, ruleKey: string): { optionId: string; packId: string; choiceId: string } | null {
  const group = setting.ruleGroups.find((g) => g.ruleKey === ruleKey);
  if (!group) return null;
  return { optionId: group.winner.rule.id, packId: group.winner.source.packId, choiceId: group.winner.choiceId };
}

/**
 * The settled choices a screen reads (spec setting-in-play, SP3): the setting's own `choices`, cross-pack keys included,
 * as every entry of `all` was read; for a setting built by hand without them, the same reading from its entries. No
 * screen settles the choices again on raw arrays.
 */
export const settledChoices = (setting: Parameters<typeof choicesInPlay>[0] & { readonly choices?: Readonly<Record<string, string>> }): Readonly<Record<string, string>> =>
  setting.choices ?? choicesWithPackKeys(setting);

/**
 * One attached pack's own option's choice in play, read from the settled choices (SP7, #845): under its bare id when
 * that pack's copy is the one the bare id reads, else under its pack's keys (`ruleChoiceKeys`, cl-1). Undefined when
 * the settled choices hold none for it (an option that extends another, a pack not attached).
 */
export function packChoiceOf(setting: Parameters<typeof settledChoices>[0], optionId: string, packId: string): string | undefined {
  const settled = settledChoices(setting);
  return ruleChoiceKeys(setting, optionId, packId)
    .map((key) => settled[key])
    .find((chosen) => chosen !== undefined);
}

/**
 * The settled choices as they would read with these packs' stored choices (a change the GM is weighing, not saved
 * yet), so a screen can compare before with after without settling the choices itself (SP7, #845). It reads the
 * setting's `all` (its entries as in play, options and patches applied), while the setting settles its own choices from
 * the stacked entries before those are applied: the two agree unless a patch or a `byOption` changes an option's
 * default or choices (review of #848, C10).
 */
export const choicesIfStored = (setting: Parameters<typeof choicesInPlay>[0], packs: readonly CampaignPack[]): Record<string, string> =>
  choicesWithPackKeys({ all: setting.all, packs });
