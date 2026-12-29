import type { PartyXpPart } from '../../modules/characters/partyXpRead.ts';
import { BreakdownSheet } from '../../ui/BreakdownSheet.tsx';
import { InfoWords, RULE_SOURCE_TITLE } from '../../ui/InfoWords.tsx';
import { WithInfo } from '../../ui/WithInfo.tsx';
import { BookTable } from '../../ui/creation.tsx';
import './PartyXp.css';

/** A figure with its thousands marked: "99,999". */
const xpNumber = (n: number) => n.toLocaleString('en');

/** "the silver chalice and the reed ring": names joined as a sentence says them. */
const joined = (names: readonly string[]) => (names.length < 2 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`);

/**
 * The Party XP pop-up (frame 75-A2): a book pop-up, its words first; one row a source that holds XP, in the pack's order,
 * with what fed it and its sum, and the total (bold) last; the treasure carried and not counted yet; the pack's own words
 * and page.
 */
export function PartyXpSheet({ part, onClose, preview = false }: { part: PartyXpPart; onClose: () => void; preview?: boolean }) {
  const { view } = part;
  // The source line behind ⓘ (75-A2; #1330 D6), after the rule's last word; after the table's title where the rule has no
  // words (std-21, #2456).
  const sourceInfo = part.source && <InfoWords title={RULE_SOURCE_TITLE} words={`From your setting: ${part.source}`} />;
  const rows = view.buckets.filter((b) => b.lines.length > 0).map((b) => [b.source.name, b.lines.map((l) => l.what).join(', '), xpNumber(b.sum)]);
  return (
    <BreakdownSheet title="Party XP" lead="Shared by the party until the GM gives it out, back in a safe place." onClose={onClose} preview={preview}>
      <div className="party-xp">
        <BookTable title="Party XP by source" titleInfo={part.rule.length > 0 ? null : sourceInfo} head={['Source', 'What', 'XP']} rows={[...rows, ['All', '', xpNumber(view.total)]]} marked={rows.length} wordsColumn={1} titleStart />
        {view.notCounted.length > 0 && <p className="reading">Not counted yet: {joined(view.notCounted)}. Treasure counts once, when it reaches a settlement.</p>}
        {/* The pack's own words, in italic (page 75's standard: the pack's words in italics). */}
        {part.rule.map((words, i) => (
          <p key={`${i}:${words}`} className="reading party-xp__rule">
            <WithInfo info={i === part.rule.length - 1 && sourceInfo}>{words}</WithInfo>
          </p>
        ))}
      </div>
    </BreakdownSheet>
  );
}

/** "Fighter, level 2"; with no class shown, "Level 2" (the level tile's line). */
export const levelTitle = (className: string, level: number): string => (className.trim() ? `${className.trim()}, level ${level}` : `Level ${level}`);
