// The attached packs as one value (ap4-3, spec setting-in-play) and the one builder of rule sources: "which pack does
// this id name" has one answer, each pack's gate reads its required packs' groups (cl-2), and every rule source carries
// its supplement and the joined picks. Pure: the setting in play (settingInPlay.ts) builds both from the packs and
// entries held in memory.
import type { CampaignEntry, CampaignPack } from './campaignPacks.ts';
import { gateOf, groupsWithRequired, pickAllowed, type AllowedSource } from './campaignAllowed.ts';
import { joinedEntries, type JoiningPack } from './joinedPicks.ts';
import { readOptions, readPresets } from './options.ts';
import { withExtends, type RuleSource } from './ruleGroups.ts';
import { stackOrder } from './stack.ts';
import { writtenForWords } from './supplementList.ts';

/**
 * The attached packs as one value (ap4-3): "which pack does this id name" has one answer, and each pack's gate reads
 * its own groups and those of the packs it requires (cl-2), as the setting reads them.
 */
export interface AttachedPacks {
  /** The links, top of the stack first. */
  readonly list: readonly CampaignPack[];
  /** The pack a pack id names: its library row's id (`packId`), its `meta.id` (`metaId`) or the id other packs name it by (`refId`); undefined when none is attached. */
  find(id: string): CampaignPack | undefined;
  /** A pack's part and pick-many gate, its required packs' groups included (campaignAllowed.ts gateOf); undefined for a pack with neither, or not attached. */
  gate(packId: string): ReturnType<typeof gateOf>;
  /** What a pack's pick-many gate reads (`pickAllowed`'s inputs): its kind, its stored choices, its `prefers` and `requires`. */
  allowing(packId: string): Pick<AllowedSource, 'kind' | 'optionChoices' | 'prefers' | 'requires'> | undefined;
  /** Whether a pack's link allows a pick-many member, by id (`pickAllowed`); false for a pack not attached. */
  pickAllowed(packId: string, memberId: string): boolean;
}

/** The attached packs as one value (ap4-3). */
export function attachedPacksOf(packs: readonly CampaignPack[]): AttachedPacks {
  const list = stackOrder([...packs]);
  const byRow = new Map(packs.map((p) => [p.packId, p]));
  const gates = new Map(packs.map((p) => [p.packId, gateOf({ ...p, groups: groupsWithRequired(p, packs) })]));
  const allowing = (packId: string) => {
    const pack = byRow.get(packId);
    return pack ? { kind: pack.kind, optionChoices: pack.optionChoices, ...(pack.prefers ? { prefers: pack.prefers } : {}), ...(pack.requires ? { requires: pack.requires } : {}) } : undefined;
  };
  const allows = new Map(packs.map((p) => [p.packId, pickAllowed(allowing(p.packId)!)]));
  return {
    list,
    // The row id first: it is the one id no other pack can share.
    find: (id) => byRow.get(id) ?? list.find((p) => p.metaId === id) ?? list.find((p) => p.refId === id),
    gate: (packId) => gates.get(packId),
    allowing,
    pickAllowed: (packId, memberId) => allows.get(packId)?.(memberId) ?? false,
  };
}

/**
 * Every rule source, from one builder (spec setting-in-play, "One builder of rule sources"): top of the stack first,
 * each attached pack's optional rules and presets read from `rulesOf` (its entries as written), its stored choices,
 * and for a pack with parts its supplement (sp-8, sp-10): its parts and groups, its own entries from `ownOf` (#560),
 * "Written for" (sp-9), what it requires, its format version, and the other packs' classes and kindreds joining its
 * pick lists (cl-2). An option extending another pack's (of-1) joins its base's choices (`withExtends`).
 */
export function ruleSourcesOf(
  packs: readonly CampaignPack[],
  rulesOf: (packId: string) => readonly CampaignEntry[],
  ownOf: (packId: string) => readonly CampaignEntry[] = rulesOf,
): RuleSource[] {
  const links = stackOrder([...packs]);
  // Each link as a pack whose members may join another's pick list (cl-2).
  const joiningOf = (link: CampaignPack): JoiningPack => ({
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
  const named = links.map((l) => ({ refId: l.refId ?? null, name: l.name }));
  return withExtends(
    links.map((link, at): RuleSource => {
      const own = rulesOf(link.packId);
      const presets = readPresets(own.filter((e) => e.kind === 'rulesSet'));
      return {
        packId: link.packId,
        name: link.name,
        shortName: link.shortName,
        kind: link.kind,
        rules: readOptions(own.filter((e) => e.kind === 'option')),
        choices: link.optionChoices,
        ...(presets.length > 0 ? { presets } : {}),
        ...(link.parts
          ? {
              supplement: {
                parts: link.parts,
                ...(link.groups ? { groups: link.groups } : {}),
                entries: ownOf(link.packId),
                writtenFor: writtenForWords(link.prefers, named),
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
