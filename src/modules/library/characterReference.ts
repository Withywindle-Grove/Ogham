// The rules on characters as the Player tab's Reference reads them (#1840; docs/specs/player-tab.md, PLT7; ptb-13, ptb-14;
// page 99, 99-P15 to P17, U2, Q8, Q9). Pure: what stands in which chapter, never how it is drawn.
// Three things are sections: a rule the packs mark (`characterRules`: a panel, an entry of one, an optional rule's
// notes), and each class and each race whose group or part is marked. `characterChapters` sets them in chapters.
// What a player may not know of is left out before the chapters are made, so no title, count or gap tells of it (hard
// rule 5); it is left out for the GM too, whose view is the player's own page.
import { characterChapters, type MarkedPiece } from './characterChapters.ts';
import { characterRules, inCampaign, placeOfMark, type ChapterSection } from './gearRules.ts';
import { readablePart } from './entryRead.ts';
import { panelOpenToPlayers } from './packFile.ts';
import type { RuleSource } from './ruleGroups.ts';
import type { ResolvedEntry } from './stack.ts';
import { groupNamed, groupOf } from './supplementGroups.ts';
import { isSetting, partOf } from './supplementParts.ts';

export interface ReferenceSection {
  packId: string;
  /** Known by the pack's ids, or its words where the pack gives none: a pin finds it again after the pack is updated. */
  key: string;
  title: string;
  /** An option switches it off in this campaign. */
  off: boolean;
  /** The rule's words, or the class or the race whose whole entry is read. */
  of: { rule: ChapterSection } | { kind: 'class' | 'race'; entry: ResolvedEntry };
}

export interface ReferenceChapter {
  name: string;
  /** The setting's own first (`name` null), then each supplement's under its name. */
  packs: { packId: string; name: string | null; sections: ReferenceSection[] }[];
}

type EntriesOf = (packId: string) => readonly ResolvedEntry[];

/** A pack's classes and races whose group or part is marked, in the pack's order. */
function entrySections(source: RuleSource, setting: RuleSource | undefined, entries: readonly ResolvedEntry[]): MarkedPiece<ReferenceSection>[] {
  const own = source.supplement?.groups ?? [];
  // A supplement's class can name the setting's group, whose list it joins.
  const groups = [...own, ...(setting?.supplement?.groups ?? []).filter((g) => !groupNamed(own, g.id))];
  return entries.flatMap((whole): MarkedPiece<ReferenceSection>[] => {
    if (whole.kind !== 'class' && whole.kind !== 'race') return [];
    // The GM's device has the fields a `gmOnly` list hides (the import lists a credit line there); a player's has not.
    // Read as players read it, so the GM's view is their page. A mark that is no list still shuts the entry.
    const entry = Array.isArray(whole.data.gmOnly) ? { ...whole, data: readablePart(whole.data) } : whole;
    const state = inCampaign(entry);
    if (state === 'out' || !panelOpenToPlayers(entry.data)) return [];
    const part = source.supplement?.parts.find((p) => p.id === partOf(entry.data));
    const stands = placeOfMark([{ group: groupOf(entry.data) }], groups) ?? placeOfMark([part], groups);
    if (!stands) return [];
    return [{ mark: { rulesFor: 'character', ...stands }, piece: { packId: source.packId, key: `${entry.kind}:${entry.packEntryId}`, title: entry.name, off: state === 'off', of: { kind: whole.kind, entry } } }];
  });
}

/** The chapters with a section to read, the setting's first and in its order; none when no pack marks a rule. */
export function characterReference(sources: readonly RuleSource[], entriesOf: EntriesOf): ReferenceChapter[] {
  // The setting whose groups are the chapters; one with no groups (a small pack beside it) has none to give.
  const setting = sources.find((s) => isSetting(s) && (s.supplement?.groups ?? []).length > 0) ?? sources.find((s) => isSetting(s));
  const ordered = setting ? [setting, ...sources.filter((s) => s !== setting)] : [...sources];
  const rules = new Map(characterRules(sources, entriesOf).map((pack) => [pack.packId, pack.sections]));
  const packs = ordered.map((source) => ({
    groups: source.supplement?.groups ?? [],
    pieces: [
      ...(rules.get(source.packId) ?? []).flatMap((rule): MarkedPiece<ReferenceSection>[] =>
        rule.gmOnly || rule.leftOut || !rule.stands ? [] : [{ mark: { rulesFor: 'character', ...rule.stands }, piece: { packId: source.packId, key: rule.key, title: rule.title, off: !!rule.off, of: { rule } } }],
      ),
      ...entrySections(source, setting, entriesOf(source.packId)),
    ],
  }));
  // With no setting among them every pack is another one, its chapters under their own names.
  const chapters = setting ? characterChapters(packs[0]!, packs.slice(1)) : characterChapters({ groups: [], pieces: [] }, packs);
  return chapters.map(({ name, packs: found }) => ({
    name,
    packs: found.map(({ pack, pieces }) => {
      const source = ordered[setting ? pack : pack - 1]!;
      return { packId: source.packId, name: source === setting ? null : source.name, sections: pieces.map((p) => p.piece) };
    }),
  }));
}
