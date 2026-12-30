// The one pop-up for a spell and for a power (specs/magic-tab.md, MGT5, #2132; page 104, frames 104-B1, B2, G4 and
// Q8): opened by the Magic tab's rows, Spell lists, the Spell book, the pinned spell's block At hand and the light's
// name At hand.
import { useState, type ReactNode } from 'react';
import './MagicTab.css';
import type { CurrentUser } from '../core/commands.ts';
import type { MyCharacter } from '../core/myCharacters.ts';
import type { Db } from '../core/supabase.ts';
import { noPlayRow, type CharacterPlay } from '../modules/characters/playState.ts';
import type { RuleBlock } from '../modules/expedition/placeRules.ts';
import { Embers, type EmberKind } from '../ui/Embers.tsx';
import type { SetIconName } from '../ui/iconSet.ts';
import { StackedButton } from '../ui/parts.tsx';
import { InfoWords } from '../ui/InfoWords.tsx';
import { RuleText } from '../ui/RuleText.tsx';
import { ThingPopUp } from '../ui/ThingPopUp.tsx';
import { CastRiskLine, type CastRisk } from './SpellRisk.tsx';
import { EntryPinStar } from './player/PlayerTraits.tsx';
import type { spellFacts } from './spellFacts.ts';
import { plainLinks } from '../modules/library/linkMarks.ts';

/** Behind the ⓘ on a spell's To cast line (#1133 C-75, Francis 2026-12-19). */
export const LEAVES_MEMORY = 'Once cast, it leaves your memory.';

/** The icon every spell has (specs/magic-tab.md, MGT4: "the one spell icon that the app has"). */
const SPELL_ICON: SetIconName = 'crystal-shine';

/** What is left of a spell or a power: its embers. */
export interface CastingsLeft {
  left: number;
  times: number;
}

/** A labelled line of the pop-up ("Range 30 paces"). */
interface Fact {
  label: string;
  text: string;
}

const countWords = ({ left, times }: CastingsLeft) => `${left} of ${times} left today`;

/**
 * What a spell and a power put in the one pop-up of a thing (`ThingPopUp`; 104-B1, 104-A8): the embers right after the
 * name, a line for each labelled fact, the pack's whole text, `children` (what only a spell has) and the source as the
 * pack writes it. The count of the embers is in the spoken name and not on the screen; `countInWords` (the Player tab,
 * 99-P19) draws the embers on a line of their own with the words, until question 6 of the spec is answered.
 */
function CastSheet({
  name,
  icon,
  look,
  kind,
  castings,
  countInWords = false,
  back = '',
  limit = '',
  die,
  star,
  roll,
  opening = [],
  facts,
  blocks,
  results = [],
  source,
  children,
  foot,
  onClose,
}: {
  name: string;
  icon: SetIconName;
  look: 'spell' | 'power';
  kind: EmberKind;
  castings: CastingsLeft | null;
  countInWords?: boolean;
  /** When its uses come back, after the count in words ("back each day", 99-P20). */
  back?: string;
  /** A limit that the app does not count, in words, where the count stands ("Once a turn"; #2536). */
  limit?: string;
  /** The dice alone, at the right of that line (#2536). */
  die?: ReactNode;
  star?: ReactNode;
  /** What the player rolls at the table, first under the head (104-E9). */
  roll?: ReactNode;
  /** Words of the text that stand before the facts (104-E2). */
  opening?: readonly RuleBlock[] | undefined;
  facts: readonly Fact[];
  blocks: readonly RuleBlock[];
  /** What its roll gives, a line each, under its words (104-E3); no special case, so with no pointer. */
  results?: readonly RuleBlock[] | undefined;
  source: string;
  children?: ReactNode;
  foot?: ReactNode;
  onClose: () => void;
}) {
  const beside = castings && !countInWords;
  const count = castings && countWords(castings);
  const marked = look === 'power' ? 'ability' : true;
  const marks = castings && <Embers left={castings.left} spent={castings.times - castings.left} kind={kind} {...(beside ? { said: `, ${count}` } : {})} />;
  return (
    <ThingPopUp
      name={name}
      icon={icon}
      look={look}
      mark={beside ? marks : undefined}
      said={beside && count ? count : undefined}
      star={star}
      left={
        castings && countInWords ? (
          <>
            {marks} {back ? `${castings.left} of ${castings.times} left, ${back}` : count}
          </>
        ) : (
          limit
        )
      }
      act={die}
      rolls={roll}
      source={source}
      foot={foot}
      onClose={onClose}
    >
      {opening.length > 0 && <RuleText marked={marked} blocks={opening} />}
      <Facts facts={facts} />
      {blocks.length > 0 && <RuleText marked={marked} blocks={blocks} />}
      {results.length > 0 && <RuleText blocks={results} />}
      {opening.length === 0 && facts.length === 0 && blocks.length === 0 && !roll && !die && !children && <p className="entry-panel__empty">Your setting says nothing more about {name}.</p>}
      {children}
    </ThingPopUp>
  );
}

function Facts({ facts }: { facts: readonly Fact[] }) {
  return facts.map((f) => (
    <p key={f.label} className="book-line cast-sheet__fact">
      <span className="book-label">{f.label}</span> {plainLinks(f.text)}
    </p>
  ));
}

/** The reversed way's figures: its own, and the spell's where it has none of its own, as its cast reads them (`spellInPlay`). */
function reversedFacts(own: readonly Fact[], reversed: readonly Fact[]): Fact[] {
  const labels = [...own, ...reversed.filter((f) => !own.some((o) => o.label === f.label))];
  return labels.map((f) => reversed.find((r) => r.label === f.label) ?? f);
}

/**
 * A spell opened: its Duration, Range and Save, its whole text, its reversed form under a sub-heading with that form's
 * own figures and words (`reversed.text`, #1293), and "To cast" where the pack says what casting needs
 * (`spellcasting.castingNeeds`). At its foot **Cast**, the one accent. A spell whose way is chosen at the cast
 * (`reverseAt: "cast"`, G-250) shows one way at a time, its own first: **Reverse**, at the left, turns the pop-up to the
 * other way and casts nothing, and Cast casts the way that shows (#2370, Francis 2026-12-28; it replaces 104-B2's button
 * for each way). Opened from a list, a book or a light it is only to read: no embers, no Cast. With none left Cast
 * stays, and `onCast` says why (hard rule 10).
 */
export function SpellSheet({
  db,
  user,
  character,
  play,
  facts,
  choice,
  spell,
  cast = null,
  onClose,
  onChanged,
  staysReady = false,
  memorisedReversed = false,
  countInWords = false,
}: {
  db: Db;
  user: CurrentUser;
  character: MyCharacter;
  play: CharacterPlay;
  facts: ReturnType<typeof spellFacts>;
  choice: ReturnType<ReturnType<typeof spellFacts>['choiceOf']>;
  /** The spell's id: its pin's key. */
  spell: string;
  /**
   * The spell as it is ready today: `castings` its embers (null: at will), `onCast` its Cast, `reversed` true while a
   * two-way spell's pop-up is turned, `risk` why it may fail (#2426). Null where the spell is only to read.
   */
  cast?: { kind: EmberKind; castings: CastingsLeft | null; onCast: (reversed: boolean) => void; risk?: CastRisk | null } | null;
  onClose: () => void;
  onChanged: () => void;
  /** An always-ready spell (a cantrip group at will or with uses a day): it never leaves the memory, so no ⓘ says so. */
  staysReady?: boolean;
  /** Memorised the reversed way (MP-3, story 11): the pop-up is titled by the reversed name, and Cast says it. */
  memorisedReversed?: boolean;
  /** The Player tab's pop-up says the count in words (99-P19; question 6 of specs/magic-tab.md is open). */
  countInWords?: boolean;
}) {
  const described = facts.describe(choice);
  const lines = facts.linesOf(choice);
  const reversed = facts.reversedOf(choice);
  const reversedName = reversed ? reversed.name || `${choice.name}, reversed` : '';
  const twoWay = !!cast && !!reversed && !memorisedReversed && facts.reverseOf(spell)?.at === 'cast';
  // Null until Reverse is tapped: the pop-up opens at the spell's own way, and a screen reader hears each turn's title.
  const [turn, setTurn] = useState<boolean | null>(null);
  const turned = twoWay && turn === true;
  const title = (memorisedReversed || turned) && reversedName ? reversedName : choice.name;
  const own = { heading: choice.name, facts: lines, blocks: described.blocks };
  const other = reversed && { heading: `Reversed: ${reversedName}`, facts: reversed.facts, blocks: reversed.blocks };
  let first: typeof own = own;
  let second: typeof own | null = other;
  if (twoWay) {
    // One way at a time. A reversed way with no words of its own is described in the spell's, so those stand under it.
    if (turned) first = { ...reversed, heading: title, facts: reversedFacts(lines, reversed.facts) };
    second = turned && reversed.blocks.length === 0 && own.blocks.length > 0 ? { ...own, facts: [] } : null;
  } else if (memorisedReversed && other && other.blocks.length > 0) {
    // Memorised the reversed way, with words of its own: those words come first, and the spell's own form goes under
    // the sub-heading.
    first = other;
    second = own;
  }
  const castButton = <StackedButton icon="magic-palm" label="Cast" variant="primary" aria-label={`Cast ${title}`} onClick={() => cast?.onCast(turned)} />;
  return (
    <CastSheet
      name={title}
      icon={SPELL_ICON}
      look="spell"
      kind={cast?.kind ?? null}
      castings={cast?.castings ?? null}
      countInWords={countInWords}
      star={<EntryPinStar db={db} user={user} character={character} name={choice.name} kind="spell" pinKey={spell} pins={play.pins} noRow={noPlayRow(play)} onChanged={onChanged} plain />}
      facts={first.facts}
      blocks={first.blocks}
      source={described.source}
      onClose={onClose}
      foot={
        cast && (
          <>
            {twoWay && (
              <>
                <span className="visually-hidden" aria-live="polite">
                  {turn === null ? '' : title}
                </span>
                <StackedButton icon="duality-mask" label="Reverse" onClick={() => setTurn(!turned)} />
              </>
            )}
            {castButton}
          </>
        )
      }
    >
      {(second || facts.castingNeeds || cast?.risk) && (
        <>
          {second && (
            <>
              <h3 className="book-subhead">{second.heading}</h3>
              <Facts facts={second.facts} />
              {second.blocks.length > 0 && <RuleText marked blocks={second.blocks} />}
            </>
          )}
          {facts.castingNeeds && (
            <p className="book-line cast-sheet__fact">
              <span className="book-label">To cast</span> {facts.castingNeeds}
              {!staysReady && (
                <>
                  {' '}
                  <InfoWords title="Once cast" words={LEAVES_MEMORY} />
                </>
              )}
            </p>
          )}
          {cast?.risk && <CastRiskLine risk={cast.risk} />}
        </>
      )}
    </CastSheet>
  );
}

/** A power as its pop-up reads it. */
export interface PowerEntry {
  name: string;
  /** `powerIconOf`: the pack's icon, else the sun. */
  icon: SetIconName;
  /** The first words of its text, where they stand before the facts (an activity, 104-E2). */
  opening?: readonly RuleBlock[];
  facts: readonly Fact[];
  blocks: readonly RuleBlock[];
  /** What its roll gives, a line each, after its words. */
  results?: readonly RuleBlock[];
  source: string;
}

/**
 * A power opened (104-A8, 2): the spell's pop-up with **Use** and the plain green embers. A power with no limit
 * (`uses` null) has neither. With none left Use stays, and `onUse` says why. Divinity opens it (#2142).
 * `act` is a button of its own in Use's place, there with no limit too (Turn, 104-E9, which then only writes the Log;
 * an activity's, 104-E2). `look` `spell` draws the icon in the blue of Arcana.
 */
export function PowerSheet({
  power,
  look = 'power',
  uses,
  star,
  roll,
  act,
  countInWords = false,
  back = '',
  limit = '',
  die,
  onUse,
  onClose,
}: {
  power: PowerEntry;
  look?: 'spell' | 'power';
  uses: CastingsLeft | null;
  /** Its Pin star. */
  star?: ReactNode;
  roll?: ReactNode;
  act?: { icon: SetIconName; label: string };
  /** As a spell's (`SpellSheet`): the Player tab's pop-up. */
  countInWords?: boolean;
  /** With `countInWords`: when its uses come back ("back each day", 99-P20). */
  back?: string;
  /** With no count: its limit in words, and its dice alone (`CastSheet`; #2536). */
  limit?: string;
  die?: ReactNode;
  onUse: () => void;
  onClose: () => void;
}) {
  const { icon, label } = act ?? { icon: 'pointing', label: 'Use' };
  return (
    <CastSheet
      name={power.name}
      icon={power.icon}
      look={look}
      kind="plain"
      castings={uses}
      countInWords={countInWords}
      back={back}
      limit={limit}
      die={die}
      star={star}
      roll={roll}
      opening={power.opening}
      facts={power.facts}
      blocks={power.blocks}
      results={power.results}
      source={power.source}
      onClose={onClose}
      foot={(uses || act) && <StackedButton icon={icon} label={label} variant="primary" aria-label={`${label} ${power.name}`} onClick={onUse} />}
    />
  );
}
