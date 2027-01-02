// The rules sets that count before a campaign's setting is read (07: a rules set may carry an `option`, as any entry;
// #1971, #2048): New campaign, and a change of an optional rule before it is saved. Which count is the setting in play's
// own answer (`withRulesSetsInForce`, settingInPlay.ts), asked of the packs and choices held here. Pure.
import { isEncumbranceMode, type EncumbranceMode, type TimeLengths } from '../../core/campaignSettings.ts';
import type { AttachedLink } from './attachedPacks.ts';
import type { CampaignEntry, CampaignPack } from './campaignPacks.ts';
import { entryOptionSpec, specParts } from './optionGate.ts';
import { resolveRules, type Choices } from './options.ts';
import type { PackEntry } from './packFile.ts';
import { withRulesSetsInForce } from './settingInPlay.ts';
import type { ResolvedEntry } from './stack.ts';

/** A pack and its choices, lowest in the stack first; `link`: what is known of its link (its ids, parts and needs). */
export interface ChosenPack {
  readonly entries: readonly PackEntry[];
  readonly choices: Choices;
  readonly link?: AttachedLink;
}

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

/** Whether anything here could take a rules set away: most packs have nothing that does, and need no reading. */
const mayBeOff = ({ entries, link }: ChosenPack): boolean =>
  entries.some((e) => (e.kind === 'rulesSet' ? entryOptionSpec(e.data) !== '' || 'removed' in e || (!!link?.parts && 'part' in e.data) : e.kind === 'patch' && e.data.option === null && isObject(e.data.match) && e.data.match.kind === 'rulesSet'));

/**
 * The packs' rules sets in force, in the packs' order. A key that names another pack's option ("<pack id>:<option id>=
 * <choice id>") finds the pack by its link's ids; a pack given with none is taken for the one named when it has the option.
 */
export function rulesSetsInForce<P extends ChosenPack>(packs: readonly P[]): { pack: P; entry: PackEntry }[] {
  const sets = packs.flatMap((pack) => pack.entries.filter((e) => e.kind === 'rulesSet').map((entry) => ({ pack, entry })));
  if (sets.length === 0 || !packs.some(mayBeOff)) return sets;
  const idsOf = ({ link }: ChosenPack) => [link?.metaId, link?.refId].filter((id): id is string => !!id);
  const known = new Set(packs.flatMap(idsOf));
  const unknown = packs
    .flatMap((p) => p.entries.flatMap((e) => specParts(e.kind === 'rulesSet' ? entryOptionSpec(e.data) : e.kind === 'patch' ? e.data.byOption : '')))
    .filter((part) => part.pack !== undefined && !known.has(part.pack));
  const links = packs.map((p, at): CampaignPack => {
    const options = new Set(p.entries.flatMap((e) => (e.kind === 'option' ? [e.packEntryId] : [])));
    const named = idsOf(p).length > 0 ? undefined : unknown.find((part) => options.has(part.option))?.pack;
    return {
      id: String(at), campaignId: '', name: '', shortName: '', version: '', overrides: {}, campaignHomebrew: false,
      ...p.link,
      ...(named ? { metaId: named } : {}),
      // Its kind says which parts start allowed; the order given is the stack's.
      packId: String(at), kind: p.link?.kind ?? 'homebrew', priority: at,
      optionChoices: p.choices,
    };
  });
  const from = new Map<CampaignEntry, { pack: P; entry: PackEntry }>();
  const entries = packs.flatMap((pack, at) =>
    pack.entries.map((entry): CampaignEntry => {
      // Read afresh: an entry of a setting read before says what was off then (`optionOff`), at the choices of then.
      const sent: CampaignEntry & Partial<ResolvedEntry> = { ...entry, packId: String(at) };
      delete sent.optionOff;
      delete sent.offLabel;
      from.set(sent, { pack, entry });
      return sent;
    }),
  );
  return withRulesSetsInForce(links, entries).flatMap((e) => (e.kind === 'rulesSet' ? [from.get(e)!] : []));
}

/**
 * What setting rules preset when a new campaign starts: the encumbrance mode and time lengths of their rules
 * sets, after the optional rules chosen. Later packs sit on top and fill in only what they say.
 */
export function campaignPresets(
  packs: readonly ChosenPack[],
): { encumbranceMode?: EncumbranceMode; time: Partial<TimeLengths> } {
  const presets: { encumbranceMode?: EncumbranceMode; time: Partial<TimeLengths> } = { time: {} };
  // Every pack's choices, each pack's own over them: an overlay's byOption may name its base's option (of-1, extends).
  const every = Object.assign({}, ...packs.map((p) => p.choices)) as Choices;
  for (const { pack, entry } of rulesSetsInForce(packs)) {
    const rules = resolveRules(entry.data, { ...every, ...pack.choices });
    const mode = isObject(rules.encumbrance) ? rules.encumbrance.mode : undefined;
    if (isEncumbranceMode(mode)) presets.encumbranceMode = mode;
    if (isObject(rules.time)) {
      for (const key of ['roundSeconds', 'turnMinutes', 'dayHours'] as const) {
        const value = rules.time[key];
        if (typeof value === 'number' && Number.isInteger(value) && value > 0) presets.time[key] = value;
      }
    }
  }
  return presets;
}
