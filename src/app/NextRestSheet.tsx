// The sheet Next rest opens (loop 9b; MP-3 #991, MP-4 #992; spec magic-tab-memorise-and-pray, The screens; page 84):
// Memorise (84-C1) for an arcane caster (`castingType: "arcane"`, mt-2), Pray (84-D1) for a divine one; a caster whose
// class names no casting kind keeps the built Prepare screen. Each sheet's "Rules: … ›" opens Magic rules at its topic's
// section of the chapter (none with no chapter).
import type { ComponentProps } from 'react';
import { chapterSection, type ChapterPack } from '../modules/characters/magicChapter.ts';
import type { CastingKind } from '../modules/characters/magicTabView.ts';
import { MemoriseScreen } from './MemoriseScreen.tsx';
import { PrayScreen } from './PrayScreen.tsx';
import { PrepareScreen } from './PrepareScreen.tsx';

export function NextRestSheet({
  kind,
  chapter,
  onRulesAt,
  onSpellbook,
  ...sheet
}: ComponentProps<typeof PrepareScreen> & {
  kind: CastingKind | null;
  chapter: readonly ChapterPack[];
  /** Magic rules, opened at a section (null: its start). */
  onRulesAt: (at: string | null) => void;
  /** Memorise with no book at hand: the Spell book sheet. */
  onSpellbook: () => void;
}) {
  const rulesAt = <T extends Parameters<typeof chapterSection>[1]>() => (chapter.length > 0 ? (topic: T) => onRulesAt(chapterSection(chapter, topic)) : null);
  if (kind === 'arcane') return <MemoriseScreen {...sheet} onRules={rulesAt<'memorising' | 'lostBooks'>()} onSpellbook={onSpellbook} />;
  if (kind === 'divine') return <PrayScreen {...sheet} onRules={rulesAt<'divine' | 'disfavour'>()} />;
  return <PrepareScreen {...sheet} />;
}
