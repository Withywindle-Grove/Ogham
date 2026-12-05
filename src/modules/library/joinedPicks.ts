// Another pack's classes and kindreds in a pick-many group (cl-2, ticket #606; docs/specs/creation-loop.md; ZS-S4): a
// class or kindred whose `group` names a pick-many group of a pack its `meta.requires` names joins that list, read and
// stored on its own pack (CL-1 ruled B at sitting B, 2026-12-05). Pure: who joins, and a list's change split by the pack
// each member is stored on. The gate creation reads is campaignAllowed.ts `groupsWithRequired`.

import { pickAllowed } from './campaignAllowed.ts';
import type { Choices } from './optionGate.ts';
import type { RuleSource } from './ruleGroups.ts';
import { packAndPage, type SourceTitles } from './sourceTitles.ts';
import { groupOf, type SupplementGroup } from './supplementGroups.ts';
import type { ListEntry, PickMember } from './supplementList.ts';

const words = (value: unknown) => (typeof value === 'string' ? value.trim() : '');

/**
 * A class or kindred of another attached pack that joins one of this pack's pick-many groups (cl-2, ZS-S4): its own
 * pack, its source line ("From Reed Zine, p. 4"), and whether its own pack link allows it (its own pack's rule, CL-1 B).
 */
export interface JoinedEntry extends ListEntry {
  packId: string;
  from: string;
  allowed: boolean;
}

/** The entry kind a pick-many group lists. */
const MEMBER_KIND: Readonly<Record<NonNullable<SupplementGroup['of']>, string>> = { classes: 'class', races: 'race' };

/** An attached pack as `joinedEntries` reads it: how others name it, what its gate reads, its own entries. */
export interface JoiningPack {
  packId: string;
  /** The ids other packs' `meta.requires` name it by (its `meta.id`, its link id). */
  refIds: readonly string[];
  shortName: string;
  sourceTitles?: SourceTitles;
  kind: RuleSource['kind'];
  choices: Choices;
  groups?: readonly SupplementGroup[];
  prefers?: string;
  requires?: readonly string[];
  entries: readonly ListEntry[];
}

/**
 * The other packs' classes and kindreds that join `target`'s pick-many groups (cl-2): those of a pack whose
 * `meta.requires` names the target, whose `group` is one of the target's pick-many groups of their kind and not a
 * group of their own pack (its own groups are read first, ZS-S4). In the packs' order, then each pack's.
 */
export function joinedEntries(target: JoiningPack, packs: readonly JoiningPack[]): JoinedEntry[] {
  const lists = (target.groups ?? []).filter((g) => g.mode === 'pickMany' && g.of);
  return packs.flatMap((pack) => {
    if (pack.packId === target.packId || !pack.requires?.some((id) => target.refIds.includes(id))) return [];
    const allows = pickAllowed({ kind: pack.kind, optionChoices: pack.choices, ...(pack.prefers ? { prefers: pack.prefers } : {}), ...(pack.requires ? { requires: pack.requires } : {}) });
    return pack.entries.flatMap((entry): JoinedEntry[] => {
      const id = groupOf(entry.data);
      const list = lists.find((g) => g.id === id && MEMBER_KIND[g.of!] === entry.kind);
      if (!list || pack.groups?.some((g) => g.id === id)) return [];
      return [{ ...entry, packId: pack.packId, from: `From ${packAndPage(pack.shortName, words(entry.data.source), pack.sourceTitles)}`, allowed: allows(entry.packEntryId) }];
    });
  });
}

/** A joined member's id in its list: its pack and its own id, so it never meets an own member's id. */
export const joinedId = (packId: string, memberId: string) => `${packId}/${memberId}`;

/**
 * A pick list's change split by the pack each member is stored on (cl-2): the list's own pack for its own members,
 * each joined member's own pack for it, with the members' own ids. In the order first met.
 */
export function picksByPack(members: readonly PickMember[], ids: readonly string[], ownPackId: string): { packId: string; memberIds: string[] }[] {
  const out: { packId: string; memberIds: string[] }[] = [];
  for (const id of ids) {
    const member = members.find((m) => m.id === id);
    const packId = member?.packId ?? ownPackId;
    const memberId = member?.memberId ?? id;
    const at = out.find((o) => o.packId === packId);
    if (at) at.memberIds.push(memberId);
    else out.push({ packId, memberIds: [memberId] });
  }
  return out;
}

/**
 * A visit's Undo split by pack (56-2, cl-2): each member the visit turned on goes back off, each it turned off goes
 * back on, on the pack it is stored on, matched by pack and member, so a setting member and a joined member that
 * share an id each get their own state back. In the order first met.
 */
export function picksBackByPack(
  members: readonly PickMember[],
  visit: { added: readonly string[]; removed: readonly string[] },
  ownPackId: string,
): { packId: string; on: string[]; off: string[] }[] {
  const out: { packId: string; on: string[]; off: string[] }[] = [];
  const put = (packId: string, memberId: string, on: boolean) => {
    let at = out.find((o) => o.packId === packId);
    if (!at) out.push((at = { packId, on: [], off: [] }));
    (on ? at.on : at.off).push(memberId);
  };
  for (const [ids, on] of [[visit.added, false], [visit.removed, true]] as const)
    for (const { packId, memberIds } of picksByPack(members, ids, ownPackId)) for (const memberId of memberIds) put(packId, memberId, on);
  return out;
}
