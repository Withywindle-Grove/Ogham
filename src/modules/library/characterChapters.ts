// The rules on characters by chapter (spec player-tab, PLT6, "The chapter and the order"; ptb-13; ticket #1829). Pure.
// A piece marked `rulesFor: "character"` names its chapter and its place in it (rulesFor.ts, readRulesMark). The
// setting's groups are the chapters, in their order in the pack. A supplement's piece names the setting's chapter and
// stands there after the setting's own. A chapter the setting doesn't have stands last, under its own name.
import type { RulesMark } from './rulesFor.ts';
import { groupNamed, type SupplementGroup } from './supplementGroups.ts';

/** A piece of a pack with its mark as read. */
export interface MarkedPiece<T> {
  mark: RulesMark;
  piece: T;
}

/** One pack's groups, and its pieces in the pack's order. */
export interface MarkedPack<T> {
  groups: readonly SupplementGroup[];
  pieces: readonly MarkedPiece<T>[];
}

export interface CharacterChapter<T> {
  name: string;
  /** One for each pack with a piece here: its index in the packs given, and its pieces by place, those with none last. */
  packs: { pack: number; pieces: MarkedPiece<T>[] }[];
}

/** Sorts a piece with no place after every place. */
const NO_PLACE = Number.MAX_SAFE_INTEGER;
const byPlace = (a: MarkedPiece<unknown>, b: MarkedPiece<unknown>) => (a.mark.place ?? NO_PLACE) - (b.mark.place ?? NO_PLACE);

/** The group a chapter's words name: by its id (or an id it had before), else by its name. */
const chapterGroup = (groups: readonly SupplementGroup[], chapter: string): SupplementGroup | undefined =>
  groupNamed(groups, chapter) ?? groups.find((g) => g.name.toLowerCase() === chapter.toLowerCase());

/**
 * The chapters that hold a rule on characters, in order. `packs` has the setting's first, then each other pack in the
 * campaign's order. A piece with no mark for characters, or with no chapter, is left out (the checker names it).
 */
export function characterChapters<T>(packs: readonly MarkedPack<T>[]): CharacterChapter<T>[] {
  const setting = packs[0]?.groups ?? [];
  const known = new Map(setting.map((group): [string, CharacterChapter<T>] => [group.id, { name: group.name, packs: [] }]));
  const others = new Map<string, CharacterChapter<T>>();
  packs.forEach(({ groups, pieces }, pack) => {
    for (const marked of pieces) {
      const words = marked.mark.rulesFor === 'character' ? marked.mark.chapter : undefined;
      if (!words) continue;
      // The id of the pack's own group is not a name to show: the group's name is, and the setting may have it too.
      const own = chapterGroup(groups, words)?.name ?? words;
      const group = chapterGroup(setting, words) ?? chapterGroup(setting, own);
      let chapter = group ? known.get(group.id) : others.get(own.toLowerCase());
      if (!chapter) {
        chapter = { name: own, packs: [] };
        others.set(own.toLowerCase(), chapter);
      }
      const last = chapter.packs.at(-1);
      if (last?.pack === pack) last.pieces.push(marked);
      else chapter.packs.push({ pack, pieces: [marked] });
    }
  });
  const chapters = [...known.values(), ...others.values()].filter((c) => c.packs.length > 0);
  return chapters.map((c) => ({ ...c, packs: c.packs.map((p) => ({ ...p, pieces: [...p.pieces].sort(byPlace) })) }));
}
