// The Magic rules sheet (loop 9a, spec magic-tab-read-and-cast, Solution "Magic rules"; mt-9, mt-30, mt-37; page 84,
// frame 84-G1, approved 2026-12-10): the setting's magic chapter word for word, its headings as the contents at the
// left and the chosen section at the right in the book format, the other packs' magic rules after it under their own
// names. A tile opens it at its section (`at`, from `chapterSection`). The Magic tab's button opens it (RC-6).
// Under 700 px there is no room for two columns (84-G1 draws the tablet only): the contents are the first screen and a
// section opens over them with "‹ Back", as the GM reference does on a phone.
import { useState } from 'react';
import type { ChapterPack, ChapterSection } from '../modules/characters/magicChapter.ts';
import type { TableOf } from '../modules/expedition/placeRules.ts';
import { Dialog } from '../ui/Dialog.tsx';
import { SourceLine } from '../ui/parts.tsx';
import { RuleText } from '../ui/RuleText.tsx';
import { useCreationSplit } from './useWide.ts';
import './MagicRulesSheet.css';

/** A section's name in the contents and over its words: the heading as written; words before any heading are the chapter's opening. */
const titleOf = (section: ChapterSection) => section.title ?? 'Magic';

export function MagicRulesSheet({
  chapter,
  at = null,
  tableOf,
  onClose,
  preview = false,
}: {
  chapter: readonly ChapterPack[];
  /** The section to open at (a tile's, `chapterSection`); null opens at the start. */
  at?: string | null;
  tableOf?: TableOf;
  onClose: () => void;
  /** Drawn in place for the gallery. */
  preview?: boolean;
}) {
  const two = useCreationSplit();
  const sections = chapter.flatMap((pack) => pack.sections);
  const first = sections[0]?.id ?? null;
  const [chosen, setChosen] = useState<string | null>(() => (at && sections.some((s) => s.id === at) ? at : null));
  // Two columns always show a section; on a phone none is shown until one is picked.
  const shown = sections.find((s) => s.id === (chosen ?? (two ? first : null))) ?? null;

  if (sections.length === 0)
    return (
      <Dialog label="Magic rules" largeTitle onClose={onClose} preview={preview}>
        <p className="magic-rules__empty">Your setting has no magic rules to read here.</p>
      </Dialog>
    );

  const contents = (
    <nav className="magic-rules__contents" aria-label="Contents">
      {chapter.map((pack) => (
        <div key={pack.packId} className="magic-rules__pack">
          <p className="magic-rules__pack-name">{pack.setting ? 'Your setting' : pack.name}</p>
          <ul className="magic-rules__list">
            {pack.sections.map((section) => (
              <li key={section.id}>
                <button type="button" className="magic-rules__entry" aria-current={shown?.id === section.id ? 'true' : undefined} onClick={() => setChosen(section.id)}>
                  {titleOf(section)}
                </button>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </nav>
  );

  const section = shown && (
    <article className="magic-rules__section" aria-labelledby={`magic-rules-${shown.id}`}>
      <h3 id={`magic-rules-${shown.id}`} className="magic-rules__name">
        {titleOf(shown)}
      </h3>
      <RuleText text={{ blocks: shown.blocks }} {...(tableOf ? { tableOf } : {})} className="magic-rules__words" />
      {shown.source && <SourceLine>{shown.source}</SourceLine>}
    </article>
  );

  if (!two && shown)
    return (
      <Dialog label="Magic rules" largeTitle onClose={onClose} wide preview={preview} onBack={() => setChosen(null)} backTo="Contents">
        {section}
      </Dialog>
    );

  return (
    <Dialog label="Magic rules" largeTitle onClose={onClose} wide preview={preview}>
      <div className={two ? 'magic-rules magic-rules--two' : 'magic-rules'}>
        {contents}
        {two && section}
      </div>
    </Dialog>
  );
}
