import { useState, type ReactNode } from 'react';
import type { PartyXpPart } from '../../modules/characters/partyXpRead.ts';
import { BreakdownSheet } from '../../ui/BreakdownSheet.tsx';
import { InfoWords, RULE_SOURCE_TITLE } from '../../ui/InfoWords.tsx';
import { BookTable } from '../../ui/creation.tsx';
import { ListRow, RowList } from '../../ui/parts.tsx';
import type { LevelFigures } from '../CharacterSheet.tsx';
import { WhereFromPopUp } from '../SharePartyXp.tsx';
import type { LastShare } from '../useLastShare.ts';
import './PartyXp.css';

/**
 * The level block on the Player screen's left, directly above Details (dec-13 C1, ps-2, ps-8): the hosted sheet hands
 * over the level's figures (`SheetParts.level`) and this draws them as `PlayerLevelBlock` below (C3), so the shared
 * sheet imports nothing from the Player screen (the cloud review of #909).
 */
export function PlayerLevel({ part, partyXp = null, lastShare = null }: { part: LevelFigures | null | undefined; partyXp?: PartyXpPart | null; lastShare?: LastShare | null }) {
  return part ? <PlayerLevelBlock {...part} partyXp={partyXp} lastShare={lastShare} /> : null;
}

/** A figure with its thousands marked: "99,999". */
const xpNumber = (n: number) => n.toLocaleString('en');

/** "the silver chalice and the reed ring": names joined as a sentence says them. */
const joined = (names: readonly string[]) => (names.length < 2 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`);

/**
 * The Party XP pop-up (frame 75-A2): a book pop-up, its words first; one row a source that holds XP, in the pack's order,
 * with what fed it and its sum, and the total (bold) last; the treasure carried and not counted yet; the pack's own words
 * and page; Got it.
 */
export function PartyXpSheet({ part, onClose, preview = false }: { part: PartyXpPart; onClose: () => void; preview?: boolean }) {
  const { view } = part;
  const rows = view.buckets.filter((b) => b.lines.length > 0).map((b) => [b.source.name, b.lines.map((l) => l.what).join(', '), xpNumber(b.sum)]);
  return (
    <BreakdownSheet title="Party XP" lead="Shared by the party until the GM gives it out, back in a safe place." onClose={onClose} preview={preview}>
      <div className="party-xp">
        <BookTable title="Party XP by source" head={['Source', 'What', 'XP']} rows={[...rows, ['All', '', xpNumber(view.total)]]} marked={rows.length} wordsColumn={1} titleStart />
        {view.notCounted.length > 0 && <p className="reading">Not counted yet: {joined(view.notCounted)}. Treasure counts once, when it reaches a settlement.</p>}
        {/* The pack's own words, in italic (page 75's standard: the pack's words in italics). */}
        {part.rule.map((words, i) => (
          <p key={`${i}:${words}`} className="reading party-xp__rule">
            {words}
          </p>
        ))}
        {/* The source line behind ⓘ at the foot (75-A2; #1330 D6). */}
        {part.source && <InfoWords title={RULE_SOURCE_TITLE} words={`From your setting: ${part.source}`} end />}
      </div>
    </BreakdownSheet>
  );
}

/** "Fighter, level 2"; with no class shown, "Level 2" (frame P1's level line). */
export const levelTitle = (className: string, level: number): string => (className.trim() ? `${className.trim()}, level ${level}` : `Level ${level}`);

/**
 * The level block as frame P1 draws it (dec-13 C3, ps-8; approved ps-9, 2026-11-14), without its chevron (tfr-2; page
 * M1, approved 2026-11-19): one row whose tap opens how the level is worked out, reading the class beside the level ("Fighter, level 2"), the experience under it
 * ("2,400 of 4,000 experience"), the experience bar, and the company, muted, last. Each part shows only when the
 * character has it. The class form switch (eq-8) stays under the row, as on the sheet. The **Level block** variant of
 * the List row (06): `ListRow` with its line made of these parts. From a tablet's width up the experience sits on the
 * title's line, after it, as P1 draws it; on a phone it sits under the title, as P2 draws it (PlayerScreen.css; the
 * lead's ruling, 2026-11-15).
 */
export function PlayerLevelBlock({
  className,
  level,
  experience,
  fraction,
  company,
  onOpen,
  formSwitch = null,
  partyXp = null,
  lastShare = null,
}: {
  /** The class's name as the sheet shows it; '' for none. */
  className: string;
  level: number;
  /** "2,400 of 4,000 experience", or '' when none is recorded. */
  experience: string;
  /** How far to the next level, 0 to 1; null for no bar (no experience, no next level). */
  fraction: number | null;
  /** The character's company; null or '' for none. */
  company: string | null;
  onOpen: () => void;
  formSwitch?: ReactNode;
  /** Party XP (LU3, 75-A1): its row under the experience, hidden while it is 0; null or absent, none. */
  partyXp?: PartyXpPart | null;
  /** Last share-out (LU13, lu-37; 86-C1, C2): its row under Party XP, shown while Party XP is 0; null or absent, none. */
  lastShare?: LastShare | null;
}) {
  const [partyOpen, setPartyOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const party = partyXp && partyXp.view.total > 0 ? partyXp : null;
  // A fraction that isn't a number draws no bar (never `NaN%`).
  const title = levelTitle(className, level);
  const width = fraction === null || !Number.isFinite(fraction) ? null : Math.round(Math.min(1, Math.max(0, fraction)) * 100);
  const line =
    experience || width !== null || company ? (
      <>
        {experience && <span className="player-level__line">{experience}</span>}
        {width !== null && (
          <span className="advancement__bar player-level__bar" aria-hidden="true">
            <span className="advancement__fill" style={{ inlineSize: `${width}%` }} />
          </span>
        )}
        {company && <span className="player-level__line player-level__company">{company}</span>}
      </>
    ) : undefined;
  return (
    <section className="sheet__section sheet__block player-level" aria-label="Level">
      <RowList>
        {/* The company stays in what a screen reader hears: the label replaces the row's words, so leaving it out would
            hide it (the cloud review of #909 asked; kept on purpose). */}
        {/* No chevron (tfr-2, page M1): the row is a figure, like the tiles, and keeps its tap. */}
        <ListRow title={title} sub={line} openLabel={`${[title, experience, company].filter(Boolean).join(', ')}: how it's worked out`} onOpen={onOpen} chevron={false} />
        {/* Party XP (LU3, lu-1; frame 75-A1): the party's, not the character's, so its own row, with its chevron. */}
        {party && (
          <ListRow
            title={`Party XP, ${xpNumber(party.view.total)}`}
            sub="Shared by the party. Given out back in safety"
            openLabel={`Party XP ${xpNumber(party.view.total)}: open the sources`}
            onOpen={() => setPartyOpen(true)}
          />
        )}
        {/* Last share-out (LU13, lu-37; 86-C1): the character's last share, opening where it came from (LU5, 75-B3). */}
        {lastShare && (
          <ListRow
            title={`Last share-out, +${xpNumber(lastShare.given)}`}
            sub={lastShare.when ?? undefined}
            openLabel={`Last share-out, plus ${xpNumber(lastShare.given)}: where it came from`}
            onOpen={() => setShareOpen(true)}
          />
        )}
      </RowList>
      {formSwitch}
      {party && partyOpen && <PartyXpSheet part={party} onClose={() => setPartyOpen(false)} />}
      {lastShare && shareOpen && <WhereFromPopUp name={lastShare.name} given={lastShare.given} read={lastShare.read} onClose={() => setShareOpen(false)} />}
    </section>
  );
}
