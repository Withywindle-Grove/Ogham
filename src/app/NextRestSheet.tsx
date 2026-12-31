// The pop-up that Next rest opens (specs/magic-tab.md, MGT8): Memorise (104-C1) for an arcane caster (`castingType: "arcane"`, mt-2),
// Pray (104-C2) for a divine one; a caster whose class names no casting kind keeps the built Prepare screen. Its rule book opens Magic rules
// at its topic's section of the chapter as this caster reads it, never another kind's (#2287; no icon with no chapter).
import type { ComponentProps } from 'react';
import { chapterFor, chapterSection, type ChapterPack } from '../modules/characters/magicChapter.ts';
import type { CastingKind } from '../modules/characters/magicTabView.ts';
import { MemoriseScreen } from './MemoriseScreen.tsx';
import { PrayScreen } from './PrayScreen.tsx';
import { PrepareScreen } from './PrepareScreen.tsx';

export function NextRestSheet({
  kind,
  chapter,
  onRulesAt,
  ...sheet
}: ComponentProps<typeof PrepareScreen> & {
  kind: CastingKind | null;
  chapter: readonly ChapterPack[];
  /** Magic rules, opened at a section (null: its start). */
  onRulesAt: (at: string | null) => void;
  /** The Spell book sheet: not used while what stands over Memorise with every book lost waits for its drawing (#2145). */
  onSpellbook: () => void;
}) {
  const rulesAt = <T extends Parameters<typeof chapterSection>[1]>() => (chapter.length > 0 ? (topic: T) => onRulesAt(chapterSection(chapterFor(chapter, kind), topic)) : null);
  if (kind === 'arcane') return <MemoriseScreen {...sheet} onRules={rulesAt<'memorising'>()} />;
  if (kind === 'divine') return <PrayScreen {...sheet} onRules={rulesAt<'divine' | 'disfavour'>()} />;
  return <PrepareScreen {...sheet} />;
}
