// The spell's sheet (loop 9a, RC-7; frame 84-F1), in its own file since the Magic tab's rebuild (RC-6): opened by the
// Magic tab's rows, Spell lists, the Spell book, the pinned spell's block At hand and the light's name At hand.
import { Fragment } from 'react';
import './MagicTab.css';
import type { CurrentUser } from '../core/commands.ts';
import type { MyCharacter } from '../core/myCharacters.ts';
import type { Db } from '../core/supabase.ts';
import { noPlayRow, type CharacterPlay } from '../modules/characters/playState.ts';
import { EntryPanel } from '../ui/creation.tsx';
import { ButtonRow } from '../ui/parts.tsx';
import { InfoWords } from '../ui/InfoWords.tsx';
import { RuleText } from '../ui/RuleText.tsx';
import { EntryPinStar } from './player/PlayerTraits.tsx';
import type { spellFacts } from './spellFacts.ts';

/** Behind the ⓘ in a spell's To cast notice (#1133 C-75, Francis 2026-12-19). */
export const LEAVES_MEMORY = 'Once cast, it leaves your memory.';

/**
 * A spell opened (loop 9a, RC-7; frame 84-F1 without "What it does in play", approved 2026-12-10, mt-7, mt-19): in the
 * book format, one line of labelled facts (Level with the caster's kind, Range, Duration, Save), its whole description
 * as the pack gives it (`RuleText`), a reversible spell's reversed form under its own sub-heading with its own figures,
 * the "To cast" Notice where the pack says what casting needs (`spellcasting.castingNeeds`, sitting B, B3; left out
 * where it does not), its page; the Pin star and a plain ✕ at the head (pss-6, psb-4, mt-37). At its foot, while a
 * casting is left (`onCast`), Cast; for a reversible spell whose way is chosen at the cast (`reverseAt: "cast"`,
 * G-250), one button a way, the spell's name and its reversed name; else "Got it". Opened by the Magic tab's rows, the
 * pinned spell's block At hand and the light's name At hand.
 */
export function SpellSheet({
  db,
  user,
  character,
  play,
  facts,
  choice,
  spell,
  onCast,
  onClose,
  onChanged,
  staysReady = false,
  memorisedReversed = false,
}: {
  db: Db;
  user: CurrentUser;
  character: MyCharacter;
  play: CharacterPlay;
  facts: ReturnType<typeof spellFacts>;
  choice: ReturnType<ReturnType<typeof spellFacts>['choiceOf']>;
  /** The spell's id: its pin's key. */
  spell: string;
  /** Cast, while a casting is left: `reversed` is true for the reversed way (the two-way Cast); else null. */
  onCast: ((reversed?: boolean) => void) | null;
  onClose: () => void;
  onChanged: () => void;
  /** An always-ready spell (a cantrip group at will or with uses a day): it never leaves the memory, so the Notice
   *  does not say it does. */
  staysReady?: boolean;
  /** Memorised the reversed way (MP-3, story 11): the sheet is titled by the reversed name, and Cast says it. */
  memorisedReversed?: boolean;
}) {
  // Its whole description (mm-12): its notes, else its blurb, as the book sets them out.
  const described = facts.describe(choice);
  const headings = facts.headingsOf(choice);
  const fact = (label: string) => headings.find((h) => h.label === label)?.text ?? '';
  const level = fact('Level');
  const line = [
    { label: 'Level', text: level && facts.kind ? `${level}, ${facts.kind}` : level },
    { label: 'Range', text: fact('Range') },
    { label: 'Duration', text: fact('Duration') },
    { label: 'Save', text: fact('Saves') },
  ].filter((f) => f.text);
  const reversed = facts.reversedOf(choice);
  const reversedName = reversed ? reversed.name || `${choice.name}, reversed` : '';
  const twoWay = !!onCast && !!reversed && facts.reverseOf(spell)?.at === 'cast';
  const title = memorisedReversed && reversedName ? reversedName : choice.name;
  const extra = (
    <>
      {line.length > 0 && <FactsLine className="book-line spell-sheet__facts" facts={line} />}
      {described.blocks.length > 0 && <RuleText blocks={described.blocks} />}
      {reversed && (
        <>
          <h3 className="book-subhead">Reversed: {reversedName}</h3>
          {reversed.facts.length > 0 && <FactsLine className="book-line spell-sheet__reversed-facts" facts={reversed.facts} />}
        </>
      )}
      {facts.castingNeeds && (
        // The Notice look (mt-38 finding 1): a full box, no side bar.
        <p className="spell-sheet__need" role="note">
          <b>To cast:</b> {facts.castingNeeds}
          {/* #1133 C-75 (Francis, 2026-12-19): "To cast" stays; what a cast does to the memory goes behind an ⓘ. */}
          {staysReady ? '' : (
            <>
              {' '}
              <InfoWords title="Once cast" words={LEAVES_MEMORY} />
            </>
          )}
        </p>
      )}
    </>
  );
  const ways = twoWay && onCast && (
    <ButtonRow
      label="Cast which way"
      answers
      options={[
        { value: 'normal', label: `Cast ${choice.name}` },
        { value: 'reversed', label: `Cast ${reversedName}` },
      ]}
      value={null}
      onChange={(way) => onCast(way === 'reversed')}
    />
  );
  return (
    <EntryPanel
      name={title}
      headAction={<EntryPinStar db={db} user={user} character={character} name={choice.name} kind="spell" pinKey={spell} pins={play.pins} noRow={noPlayRow(play)} onChanged={onChanged} />}
      headings={[]}
      extra={extra}
      source={described.source}
      onClose={onClose}
      {...(ways
        ? { foot: ways }
        : onCast
          ? { action: { label: 'Cast', spoken: `Cast ${title}`, icon: 'magic-palm' as const, onAction: () => onCast(false) } }
          : { backLabel: 'Got it', backIcon: 'check-mark' as const })}
      asSheet
    />
  );
}

/**
 * A book line of labelled facts, one after another, joined by commas (84-F1 draws middle dots; words rule 11: "Level 2,
 * Range 60 ft, Duration 1 turn").
 */
function FactsLine({ className, facts }: { className: string; facts: readonly { label: string; text: string }[] }) {
  return (
    <p className={className}>
      {facts.map((f, i) => (
        <Fragment key={f.label}>
          {i > 0 && ', '}
          <span className="book-label">{f.label}</span> {f.text}
        </Fragment>
      ))}
    </p>
  );
}

