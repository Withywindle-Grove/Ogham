import { useMemo, useState, type ReactNode } from 'react';
import type { CurrentUser } from '../../core/commands.ts';
import type { MyCharacter } from '../../core/myCharacters.ts';
import type { Db } from '../../core/supabase.ts';
import { firstSpellsOpen } from '../../modules/characters/magicState.ts';
import { pinnedSpellBlocks, type PinnedSpellBlock } from '../../modules/characters/pinnedSpellBlocks.ts';
import type { CharacterPlay } from '../../modules/characters/playState.ts';
import type { TimeUnits } from '../../modules/expedition/clock.ts';
import { useBlockedSheet } from '../../ui/BlockedSheet.tsx';
import { Embers, type EmberKind } from '../../ui/Embers.tsx';
import { PinnedName, StackedButton } from '../../ui/parts.tsx';
import { castingKindOf, withheldLevels } from '../../modules/characters/magicTabView.ts';
import { patronOf } from '../../modules/characters/patrons.ts';
import type { CampaignSetting } from '../../modules/library/settingInPlay.ts';
import type { characterFigures } from '../fromSetting.ts';
import { chooseIn } from '../chooseWords.ts';
import { SpellSheet, useCast } from '../MagicTab.tsx';
import { useServesStanding } from '../patronStandingRead.ts';
import { prepareSource } from '../PrepareScreen.tsx';
import { spellFacts } from '../spellFacts.ts';
import { withheldCastWords } from '../withheldWords.ts';
import { diceFace, FaceLines, type RollFace } from '../WeaponInHand.tsx';

/** What the Player screen hands At hand for its pinned spells (Player sitting piece 2). */
export interface PinnedSpellsInput {
  setting: CampaignSetting;
  figures: ReturnType<typeof characterFigures>;
  character: MyCharacter;
  play: CharacterPlay;
  onChanged: () => void;
  /** The campaign's time units, for the length of a light a cast starts (MG6); null or missing: a cast lights nothing. */
  lightUnits?: TimeUnits | null;
}

/**
 * A pinned spell's state line (frame M4g; psb-5): "Ready, 1 of 2 left" while ready today, every level together
 * (psb-6), "Ready, 0 of 2 left" with none left; "Not ready today" for a spell in the book not ready today. The Magic tab's
 * words (ruled 2026-11-28, "6b"): its "N of M left" count (ReadySpellRow) and its "ready today". An always-ready glimmer
 * with no uses a day reads "At will", the tab's word, with no count (sitting C, M6).
 */
const pinnedSpellState = (block: PinnedSpellBlock) => (!block.ready ? 'Not ready today' : block.atWill ? 'At will' : `Ready, ${block.left} of ${block.times} left`);

/** Why Cast can't cast (hard rule 10, psb-5): the blocked-action pop-up's line. */
function cantCastWords(block: PinnedSpellBlock, name: string, choosesAtOnce: boolean, where: string): string {
  if (block.ready) return `There are no castings of it left today. ${name} is ready again after you rest.`;
  return choosesAtOnce ? `${name} isn't ready today. Choose it in ${where}: what you choose is ready at once.` : `${name} isn't ready today. Choose it in ${where}; it's ready after you rest.`;
}

/**
 * The pinned spells as At hand shows them, in the pins' order (`pinnedSpellBlocks`): a spell pin is live while the
 * spell is ready today or in the caster's book (Prepare's candidates: a book caster's book, any other caster's list).
 * `withheld`: the levels the patron withholds, which Cast passes over.
 */
export function pinnedSpellsOf({ setting, figures, character, play }: Omit<PinnedSpellsInput, 'onChanged'>, withheld: ReadonlySet<number> = new Set()) {
  if (!play.pins.some((p) => p.kind === 'spell')) return [];
  const source = prepareSource(setting, figures, character);
  const bookLevel = (spell: string) => [...source.candidates].find(([, ids]) => ids.includes(spell))?.[0] ?? null;
  // An always-ready glimmer reads through the cantrip group, as on the Magic tab (MG3; review finding 2).
  return pinnedSpellBlocks(play.pins, play, (spell) => bookLevel(spell) !== null, source.cantrips, withheld).map((block) => ({ ...block, readAt: (block.ready ? block.level : bookLevel(block.spell)) ?? 1 }));
}

type PinnedSpellsProps = PinnedSpellsInput & { db: Db; user: CurrentUser; blocks: ReturnType<typeof pinnedSpellsOf> };

/** One pinned spell as a screen draws it: At hand's block, and the new Player tab's row (#1835). */
export interface PinnedSpellView {
  block: ReturnType<typeof pinnedSpellsOf>[number];
  /** The reversed name while the casting Cast spends is memorised that way. */
  name: string;
  /** "Ready, 1 of 2 left", "At will", "Not ready today". */
  state: string;
  kind: EmberKind;
  embers: ReactNode;
  /** The roll, then the range, each where the spell has one. */
  faces: { key: string; face: RollFace }[];
  onOpen: () => void;
  onCast: () => void;
}

/**
 * The character's patron, and the levels it withholds: they cast nothing here either, as on the Magic tab (#2141,
 * #1005). The standing is read only with a patron.
 */
export function useWithheld({ db, setting, figures, character }: Pick<PinnedSpellsProps, 'db' | 'setting' | 'figures' | 'character'>) {
  const patron = useMemo(() => patronOf(character.creation, setting.all.filter((e) => e.kind === 'patron')), [character.creation, setting]);
  const [standing] = useServesStanding(db, character.id, castingKindOf(figures.klass) === 'divine' && patron !== null);
  return { patron, withheld: withheldLevels(standing) };
}

/** The pinned spells' views, their cast and their pop-ups, for whichever shape draws them. */
export function usePinnedSpells({
  db,
  user,
  setting,
  figures,
  character,
  play,
  onChanged,
  blocks: given,
  lightUnits = null,
}: PinnedSpellsProps): { views: PinnedSpellView[]; popUps: ReactNode } {
  const [open, setOpen] = useState<string | null>(null);
  const blocked = useBlockedSheet();
  const facts = spellFacts(setting, figures, character);
  const castNow = useCast({ db, user, character, play, onChanged, facts, lightUnits });
  const { patron, withheld } = useWithheld({ db, setting, figures, character });
  const blocks = withheld.size > 0 ? pinnedSpellsOf({ setting, figures, character, play }, withheld) : given;
  const choiceOf = (b: (typeof blocks)[number]) => facts.choiceOf(b.spell, b.readAt, facts.packSpells.has(b.spell));
  const shown = open ? blocks.find((b) => b.spell === open) : undefined;
  // The embers, as the spell's Magic tab row draws them (loop 9a, RC-5; mt-23): in the caster chip's colour, for a
  // spell ready more than once or with uses a day; an at-will glimmer has none.
  const kind = castingKindOf(figures.klass);
  const embersOf = (b: (typeof blocks)[number]) =>
    b.ready && !b.atWill && (b.times > 1 || !!b.usesPerDay) ? (
      <>
        {' '}
        <Embers left={b.left} spent={b.times - b.left} kind={kind} />
      </>
    ) : null;

  /** `reversed`: from the sheet's two-way Cast (RC-7); `fromBlock`: the block's own Cast, which asks which way first. */
  function cast(b: (typeof blocks)[number], { reversed = false, fromBlock = false }: { reversed?: boolean; fromBlock?: boolean } = {}) {
    const name = choiceOf(b).name;
    const level = b.ready ? b.castLevel : null;
    if (b.ready && b.withheld !== undefined) return blocked.explain(`Can't cast ${name}`, withheldCastWords(setting, patron, b.withheld).join(' '));
    if (level === null) return blocked.explain(`Can't cast ${name}`, cantCastWords(b, name, firstSpellsOpen(play), chooseIn(castingKindOf(figures.klass))));
    // A reversible spell whose way is chosen at the cast asks which way first, on its sheet (G-250; 84-F1).
    if (fromBlock && facts.packSpells.has(b.spell) && facts.reverseOf(b.spell)?.at === 'cast') return setOpen(b.spell);
    setOpen(null);
    // A casting memorised the reversed way (MP-2, MP-3 story 11) is cast that way, never asked again.
    const memorised = b.ready && !!b.castReversed;
    const way = reversed || memorised ? facts.reversedOf(choiceOf(b)) : null;
    // A glimmer's uses a day go with the cast, as the Magic tab sends them (MG3, SB-5).
    void castNow(b.spell, level, way ? way.name || `${name}, reversed` : name, b.ready ? (b.usesPerDay ?? null) : null, !!way, memorised);
  }
  /** The block's name: the reversed name while the casting Cast spends is memorised that way (review of PR 1320, finding 1). */
  const nameOf = (b: (typeof blocks)[number]) => {
    const choice = choiceOf(b);
    if (!b.ready || !b.castReversed) return choice.name;
    return facts.reversedOf(choice)?.name || `${choice.name}, reversed`;
  };

  const views = blocks.map((b): PinnedSpellView => {
    const choice = choiceOf(b);
    const roll = facts.rollOf(choice);
    const range = facts.headingsOf(choice).find((h) => h.label === 'Range')?.text ?? '';
    return {
      block: b,
      name: nameOf(b),
      state: pinnedSpellState(b),
      kind,
      embers: embersOf(b),
      faces: [
        ...(roll ? [{ key: 'roll', face: diceFace(roll.dice, roll.words) }] : []),
        ...(range ? [{ key: 'range', face: { die: null, figure: range, label: 'range' } }] : []),
      ],
      onOpen: () => setOpen(b.spell),
      onCast: () => cast(b, { fromBlock: true }),
    };
  });
  const popUps = (
    <>
      {shown && (
        <SpellSheet
          db={db}
          user={user}
          character={character}
          play={play}
          facts={facts}
          choice={choiceOf(shown)}
          spell={shown.spell}
          // The Player tab keeps the count in words (99-P19) until question 6 of specs/magic-tab.md is answered.
          cast={shown.ready ? { kind, castings: shown.atWill ? null : { left: shown.left, times: shown.times }, onCast: (reversed) => cast(shown, { reversed }) } : null}
          countInWords
          memorisedReversed={shown.ready && !!shown.castReversed}
          staysReady={shown.ready && !!(shown.atWill || shown.usesPerDay)}
          onClose={() => setOpen(null)}
          onChanged={onChanged}
        />
      )}
      {blocked.sheet}
    </>
  );
  return { views, popUps };
}

/**
 * The pinned spells' blocks, first in At hand (pss-5, euf-6, pg28-2; page 28, frame M4g, approved 2026-11-20): the
 * **Weapon in hand** block's spell variant (06's inventory), its ink edge and its parts, not a copy. Each block: the
 * small filled star and the name, a tap that opens the spell's sheet (the Magic tab's own, its star filled); the state
 * line; the roll line when the spell's duration is rolled ("d6 +2 turns") and the range line when it has one ("30 paces
 * range"), each on its own line; Cast at the right. Cast runs the Magic tab's cast, its toast and Undo; with none
 * left, or not ready today, Cast stays a button and says why in a pop-up (hard rule 10, psb-5). No handle (pg28-2).
 */
export function PinnedSpells(props: PinnedSpellsProps) {
  const { views, popUps } = usePinnedSpells(props);
  return (
    <>
      <ul className="pack__rows pinned-spells" aria-label="Pinned spells">
        {views.map(({ block, name, state, embers, faces, onOpen, onCast }) => (
          <li key={block.spell} className="pack__item weapon-in-hand weapon-in-hand--spell">
            <div className="weapon-in-hand__top">
              <button type="button" className="pack__row-main" aria-haspopup="dialog" onClick={onOpen}>
                <span className="pack__name">
                  <PinnedName>{name}</PinnedName>
                  {embers}
                </span>{' '}
                <span className="auth__meta pack__sub">{state}</span>
              </button>
              <div className="weapon-in-hand__actions">
                <StackedButton icon="magic-palm" label="Cast" aria-label={`Cast ${name}`} className="pack__use" onClick={onCast} />
              </div>
            </div>
            <FaceLines faces={faces} stacked />
          </li>
        ))}
      </ul>
      {popUps}
    </>
  );
}

/**
 * A spell to read: the entry of the one whose cast lit the light (the magic loop, MG6; SB-9; frame 68-F1), opened by the
 * light's name At hand, or of the one a note's link names (`SpellLinksContext`, #2143): the Magic tab's own spell sheet, read at the spell's level in the caster's book, to read (Cast stays
 * on the Magic tab and the pinned spells).
 */
export function LightSpellSheet({ db, user, input, spell, onClose }: { db: Db; user: CurrentUser; input: PinnedSpellsInput; spell: string; onClose: () => void }) {
  const { setting, figures, character, play, onChanged } = input;
  const facts = spellFacts(setting, figures, character);
  const source = prepareSource(setting, figures, character);
  const level = [...source.candidates].find(([, ids]) => ids.includes(spell))?.[0] ?? 0;
  return (
    <SpellSheet
      db={db}
      user={user}
      character={character}
      play={play}
      facts={facts}
      choice={facts.choiceOf(spell, level, facts.packSpells.has(spell))}
      spell={spell}
      onClose={onClose}
      onChanged={onChanged}
    />
  );
}
