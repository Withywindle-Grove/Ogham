// The book at Scores and at Saves (#1834; 99-P1): the setting's rule on it, whole, from the pack's own section where one
// is marked for players, else the rules set's words on saves. No rule, no book.
import { useState } from 'react';
import { adventuringChapter, characterRules, type ChapterPack, type ChapterSection } from '../../modules/library/gearRules.ts';
import { BreakdownSheet } from '../../ui/BreakdownSheet.tsx';
import { Dialog } from '../../ui/Dialog.tsx';
import { RuleBookButton } from '../../ui/RuleBookButton.tsx';
import type { PageFigures } from '../CharacterSheet.tsx';
import { chapterFor, RuleEntries, sourceWords, type ChapterSetting } from '../RuleChapter.tsx';

/** The section's title: these words alone, or first in it ("Saving throws", "Ability scores"). */
const TITLES = {
  scores: /^(the )?((ability|characteristic|attribute) )?scores?$/i,
  saves: /^(the )?(saves?|saving throws?)$/i,
} as const;

type Read = Parameters<typeof chapterFor>[0];

/** The first section with such a title that this reader may read and the campaign has not switched off, in the order of `reads`; null for none. */
export function sectionTitled(is: (title: string) => boolean, reads: readonly Read[], setting: ChapterSetting, gm: boolean): { pack: ChapterPack; section: ChapterSection } | null {
  for (const read of reads) {
    for (const pack of chapterFor(read, setting, gm)) {
      const section = pack.sections.find((s) => !s.off && is(s.title.trim()));
      if (section) return { pack, section };
    }
  }
  return null;
}

/**
 * The section titled for `on` that a player may read, the rules on characters before the rules on adventuring; null for
 * none. The GM's view shows the player's own page (pg32-3), so a section the pack keeps for the GM never counts,
 * nor a rule this campaign switches off.
 */
export function figureRule(on: keyof typeof TITLES, setting: ChapterSetting): { pack: ChapterPack; section: ChapterSection } | null {
  return sectionTitled((title) => TITLES[on].test(title), [characterRules, adventuringChapter], setting, false);
}

export function FigureRule({ on, figures }: { on: keyof typeof TITLES; figures: PageFigures }) {
  const [open, setOpen] = useState(false);
  const { setting, saveRule } = figures;
  const found = setting && figureRule(on, setting);
  const words = on === 'saves' ? saveRule : null;
  if (!found && !words) return null;
  const close = () => setOpen(false);
  return (
    <>
      <RuleBookButton label={on === 'scores' ? 'Scores rule' : 'Saves rule'} onOpen={() => setOpen(true)} />
      {open && setting && found && (
        <Dialog label={found.section.title} onClose={close} reading>
          <RuleEntries setting={setting} packId={found.pack.packId} section={found.section} />
          <p className="auth__meta">{sourceWords(found.section, found.pack.name, found.section.chapter)}</p>
        </Dialog>
      )}
      {open && !found && words && (
        <BreakdownSheet title="Saves" {...(words.line ? { roll: { die: words.line.sides, words: words.line.words } } : {})} rule={[words.words]} source={words.source} onClose={close} />
      )}
    </>
  );
}
