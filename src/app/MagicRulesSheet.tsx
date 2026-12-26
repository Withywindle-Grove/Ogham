// The setting's magic rules as an open book (specs/magic-tab.md, MGT13; mgt-39, mgt-45; page 104, frames 104-G1, G2
// and Q18, Q19, the tablet approved by Francis 2026-12-23): the chapter word for word, by section, as this kind of
// caster reads it; then `lists`, the character's own spell lists, where the caller has them (`SpellcastingBook`); then
// each other pack's sections under its own name. The pages are the Open book, the words the book's blocks.
import { useMemo, type ReactNode } from 'react';
import { chapterFor, chapterStart, type ChapterPack } from '../modules/characters/magicChapter.ts';
import type { TableOf } from '../modules/expedition/placeRules.ts';
import { BookBlocks } from '../ui/BookBlocks.tsx';
import { Dialog } from '../ui/Dialog.tsx';
import { OpenBook, type OpenBookGroup } from '../ui/OpenBook.tsx';
import { useCreationSplit } from './useWide.ts';

/** The part of the book that is the character's spell lists. */
export interface SpellListsPart {
  sections: readonly { id: string; title: string }[];
  /** One list's page. */
  page: (id: string) => ReactNode;
}

export function MagicRulesSheet({
  chapter,
  castingType = null,
  lists,
  label = 'Magic rules',
  at = null,
  tableOf,
  onClose,
  preview = false,
}: {
  chapter: readonly ChapterPack[];
  /** The class's `castingType`: a section marked for another kind does not show. Null: every section shows. */
  castingType?: string | null;
  lists?: SpellListsPart;
  /** The pop-up's spoken name: the words of the button that opened it. */
  label?: string;
  /** The section to open at (`chapterSection`, or a list's id); null opens at the caster's own first section. */
  at?: string | null;
  tableOf?: TableOf;
  onClose: () => void;
  /** Drawn in place for the gallery. */
  preview?: boolean;
}) {
  const twoPages = useCreationSplit();
  const read = useMemo(() => chapterFor(chapter, castingType), [chapter, castingType]);
  const sections = new Map(read.flatMap((pack) => pack.sections).map((s) => [s.id, s]));
  const packGroup = (pack: (typeof read)[number]): OpenBookGroup => ({
    id: pack.packId,
    name: pack.setting ? null : pack.name,
    // Words before the first heading have no name of their own.
    sections: pack.sections.map((s) => ({ id: s.id, title: s.title ?? 'Magic', sub: s.sub, opens: s.opens })),
  });
  const groups = [
    ...read.filter((pack) => pack.setting).map(packGroup),
    ...(lists && lists.sections.length > 0 ? [{ id: 'spell-lists', name: 'Spell lists', sections: lists.sections }] : []),
    ...read.filter((pack) => !pack.setting).map(packGroup),
  ];

  if (groups.length === 0)
    return (
      <Dialog label={label} untitled onClose={onClose} preview={preview}>
        <p>Your setting has no magic rules to read here.</p>
      </Dialog>
    );

  return (
    <OpenBook label={label} groups={groups} at={at} start={chapterStart(read, castingType)} twoPages={twoPages} backTo="Spells" onClose={onClose} preview={preview}>
      {(id) => {
        const section = sections.get(id);
        if (!section) return lists?.page(id);
        return (
          <>
            <BookBlocks text={{ blocks: section.blocks }} {...(tableOf ? { tableOf } : {})} />
            {section.source && <p className="book-source">{section.source}</p>}
          </>
        );
      }}
    </OpenBook>
  );
}
