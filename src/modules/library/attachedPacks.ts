// The attached packs as one value (ap4-3, spec setting-in-play) and the one builder of rule sources: "which pack does
// this id name" has one answer, each pack's gate reads its required packs' groups (cl-2), and every rule source carries
// its supplement and the joined picks. Pure: the setting in play (settingInPlay.ts) builds both from the packs and
// entries held in memory.
import type { CampaignPack } from './campaignPacks.ts';
import { gateOf, groupsWithRequired } from './campaignAllowed.ts';
import { joinedEntries, type JoiningPack } from './joinedPicks.ts';
import { readOptions, readPresets } from './options.ts';
import type { PackEntry } from './packFile.ts';
import { withExtends, type RuleSource } from './ruleGroups.ts';
import { ruleWordsOf } from './ruleWords.ts';
import { titledData } from './sourceTitles.ts';
import { stackOrder } from './stack.ts';
import { inOptionOrder } from './storedLists.ts';
import { writtenForWords, type ListEntry, type NamedPack } from './supplementList.ts';

/**
 * What the attached packs value reads of a pack's link: its ids, its place in the stack and its gate's inputs. An
 * attached pack (`CampaignPack`) has them all; the new-campaign steps make one from a library pack (`RuleSourcePack`).
 */
export type AttachedLink = Pick<CampaignPack, 'packId' | 'kind' | 'optionChoices' | 'priority'> & Partial<Pick<CampaignPack, 'metaId' | 'refId' | 'parts' | 'groups' | 'prefers' | 'requires'>>;

/**
 * The attached packs as one value (ap4-3): "which pack does this id name" has one answer, and each pack's gate reads
 * its own groups and those of the packs it requires (cl-2), as the setting reads them.
 */
export interface AttachedPacks<P extends AttachedLink = CampaignPack> {
  /** The links, top of the stack first. */
  readonly list: readonly P[];
  /** The pack a pack id names: its library row's id (`packId`), its `meta.id` (`metaId`) or the id other packs name it by (`refId`); undefined when none is attached. */
  find(id: string): P | undefined;
  /** A pack's part and pick-many gate, its required packs' groups included (campaignAllowed.ts gateOf); undefined for a pack with neither, or not attached. */
  gate(packId: string): ReturnType<typeof gateOf>;
}

/** The attached packs as one value (ap4-3), from the campaign's links or the packs picked at set-up. */
export function attachedPacksOf<P extends AttachedLink>(packs: readonly P[]): AttachedPacks<P> {
  const list = stackOrder([...packs]);
  const byRow = new Map(packs.map((p) => [p.packId, p]));
  const gates = new Map(packs.map((p) => [p.packId, gateOf({ ...p, groups: groupsWithRequired(p, packs) })]));
  return {
    list,
    // The row id first: it is the one id no other pack can share.
    find: (id) => byRow.get(id) ?? list.find((p) => p.metaId === id) ?? list.find((p) => p.refId === id),
    gate: (packId) => gates.get(packId),
  };
}

/**
 * What the builder reads of a pack: its link's fields that a rule source carries. An attached pack (`CampaignPack`)
 * has them all; the new-campaign steps make one from a library pack, and the attach command's read from its row.
 */
export type RuleSourcePack = Pick<CampaignPack, 'packId' | 'name' | 'shortName' | 'kind' | 'optionChoices' | 'priority'> &
  Partial<Pick<CampaignPack, 'metaId' | 'refId' | 'sourceTitles' | 'parts' | 'groups' | 'prefers' | 'requires' | 'formatVersion' | 'optionOrder'>>;

/** An entry with its sources named by the book's title (G-212); the same entry when nothing changes. */
function titled(entry: PackEntry, titles: NonNullable<RuleSourcePack['sourceTitles']>): PackEntry {
  const data = titledData(entry.data, titles);
  return data === entry.data ? entry : { ...entry, data };
}

/**
 * Every rule source, from one builder (spec setting-in-play, "One builder of rule sources"): top of the stack first,
 * each pack's optional rules and presets read from `rulesOf` (its own entries as written, each pack's never the
 * stack's: options never compete, and a rules set's presets are its own pack's), their sources named by the book's
 * title (G-212), its stored choices, and for a pack with parts its supplement (sp-8, sp-10): its parts and groups, its
 * own entries from `ownOf` (#560), "Written for" (sp-9; `known` names a pack not among these, as the new-campaign
 * steps name the library's), what it requires, its format version, and the other packs' classes and kindreds joining
 * its pick lists (cl-2). An option extending another pack's (of-1) joins its base's choices (`withExtends`).
 * The book's whole words of a rule come with them (`ruleWords`, #2493).
 * A pack's optional rules stand in its file's order (`optionOrder`, #462), in its rules and in its supplement's entries.
 * Every screen's sources come from here, so `ruleClashes` and `changesWith` give one answer for the same packs.
 */
export function ruleSourcesOf(
  packs: readonly RuleSourcePack[],
  rulesOf: (packId: string) => readonly PackEntry[],
  ownOf: (packId: string) => readonly ListEntry[] = rulesOf,
  known: readonly NamedPack[] = [],
): RuleSource[] {
  const links = stackOrder([...packs]);
  // Each link as a pack whose members may join another's pick list (cl-2).
  const joiningOf = (link: RuleSourcePack): JoiningPack => ({
    packId: link.packId,
    refIds: [link.metaId, link.refId].filter((id): id is string => !!id),
    shortName: link.shortName,
    ...(link.sourceTitles ? { sourceTitles: link.sourceTitles } : {}),
    kind: link.kind,
    choices: link.optionChoices,
    ...(link.groups ? { groups: link.groups } : {}),
    ...(link.prefers ? { prefers: link.prefers } : {}),
    ...(link.requires ? { requires: link.requires } : {}),
    entries: ownOf(link.packId),
  });
  const joining = links.map(joiningOf);
  const attached = attachedPacksOf(links);
  // The books' whole words of each rule (#2493), from the entries as written: a rule that is off reads just the same. An
  // entry an update took out of its pack (`removed`) is no word of the book any more.
  const wordsPacks = links.map((link) => {
    const entries = rulesOf(link.packId).filter((e) => !(e as { removed?: unknown }).removed).map((e) => titled(e, link.sourceTitles ?? {}));
    return { packId: link.packId, entries, rules: readOptions(entries) };
  });
  const words = ruleWordsOf(wordsPacks, (id) => attached.find(id)?.packId);
  return withExtends(
    links.map((link, at): RuleSource => {
      const titles = link.sourceTitles ?? {};
      const own = inOptionOrder(rulesOf(link.packId), link.optionOrder)
        .filter((e) => e.kind === 'option' || e.kind === 'rulesSet')
        .map((e) => titled(e, titles));
      const presets = readPresets(own.filter((e) => e.kind === 'rulesSet'));
      return {
        packId: link.packId,
        name: link.name,
        shortName: link.shortName,
        kind: link.kind,
        rules: readOptions(own.filter((e) => e.kind === 'option')),
        choices: link.optionChoices,
        ...(presets.length > 0 ? { presets } : {}),
        ...(words.has(link.packId) ? { ruleWords: words.get(link.packId)! } : {}),
        ...(link.parts
          ? {
              supplement: {
                parts: link.parts,
                ...(link.groups ? { groups: link.groups } : {}),
                // The same list, not a copy, where there is no order to put it in.
                entries: link.optionOrder ? inOptionOrder(ownOf(link.packId), link.optionOrder) : ownOf(link.packId),
                writtenFor: writtenForWords(link.prefers, attached, known),
                ...(link.requires ? { requires: link.requires } : {}),
                ...(link.formatVersion !== undefined ? { formatVersion: link.formatVersion } : {}),
                joined: joinedEntries(joining[at]!, joining),
              },
            }
          : {}),
      };
    }),
  );
}
