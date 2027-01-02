import { useState, type ReactNode } from 'react';
import type { CurrentUser } from '../../core/commands.ts';
import type { MyCharacter } from '../../core/myCharacters.ts';
import type { Db } from '../../core/supabase.ts';
import { firstSpellsOpen } from '../../modules/characters/magicState.ts';
import { pinnedSpellBlocks, type PinnedSpellBlock } from '../../modules/characters/pinnedSpellBlocks.ts';
import type { CharacterPlay } from '../../modules/characters/playState.ts';
import type { TimeUnits } from '../../modules/expedition/clock.ts';
import { useBlockedSheet } from '../../ui/BlockedSheet.tsx';
import type { EmberKind } from '../../ui/Embers.tsx';
import { tappedButton } from '../../ui/onScreen.ts';
import { castingKindOf } from '../../modules/characters/magicTabView.ts';
import type { CampaignSetting } from '../../modules/library/settingInPlay.ts';
import type { characterFigures } from '../fromSetting.ts';
import { chooseIn } from '../chooseWords.ts';
import { SpellSheet, useCast } from '../MagicTab.tsx';
import { useCastRisk } from '../SpellRisk.tsx';
import type { ServedPatron } from '../patronStandingRead.ts';
import { prepareSource } from '../PrepareScreen.tsx';
import { spellFacts } from '../spellFacts.ts';
import { unreadCastWords, withheldCastWords } from '../withheldWords.ts';
import { diceFace, type RollFace } from '../WeaponInHand.tsx';

/** What the Player screen hands the pinned spells (Player sitting piece 2). */
export interface PinnedSpellsInput {
  setting: CampaignSetting;
  figures: ReturnType<typeof characterFigures>;
  character: MyCharacter;
  play: CharacterPlay;
  onChanged: () => void;
  /** The campaign's time units, for the length of a light a cast starts (MG6); null or missing: a cast lights nothing. */
  lightUnits?: TimeUnits | null;
  /** The caster's patron and what it withholds, as the screen read it (`useServedPatron`). */
  served: ServedPatron;
}

/**
 * A pinned spell's state line (frame M4g; psb-5): "Ready, 1 of 2 left" while ready today, every level together
 * (psb-6), "Ready, 0 of 2 left" with none left; "Not ready today" for a spell in the book not ready today. The Magic tab's
 * words (ruled 2026-11-28, "6b"): its "N of M left" count and its "ready today". An always-ready glimmer
 * with no uses a day reads "At will", the tab's word, with no count (sitting C, M6), or its limit in the book's words (#2520);
 * a rune's line has those words or none, never "At will" (#2521).
 */
const pinnedSpellState = (block: PinnedSpellBlock) => (!block.ready ? 'Not ready today' : block.atWill ? (block.limitWords ?? (block.rune ? '' : 'At will')) : `Ready, ${block.left} of ${block.times} left`);

/** A pinned one that is there to read, with no Cast: a rune (#2521), or a power whose limit is words alone (#2661). */
const onlyToRead = (block: PinnedSpellBlock) => block.ready && (!!block.rune || (!!block.atWill && !!block.limitWords));

/** Why Cast can't cast (hard rule 10, psb-5): the blocked-action pop-up's line. */
function cantCastWords(block: PinnedSpellBlock, name: string, choosesAtOnce: boolean, where: string): string {
  if (block.ready) return `There are no castings of it left today. ${name} is ready again after you rest.`;
  return choosesAtOnce ? `${name} isn't ready today. Choose it in ${where}: what you choose is ready at once.` : `${name} isn't ready today. Choose it in ${where}; it's ready after you rest.`;
}

/**
 * The pinned spells as At hand shows them, in the pins' order (`pinnedSpellBlocks`): a spell pin is live while the
 * spell is ready today or in the caster's book (Prepare's candidates: a book caster's book, any other caster's list).
 * Cast passes over the levels the patron withholds (`served`).
 */
export function pinnedSpellsOf({ setting, figures, character, play, served }: Omit<PinnedSpellsInput, 'onChanged'>) {
  if (!play.pins.some((p) => p.kind === 'spell')) return [];
  const source = prepareSource(setting, figures, character);
  const bookLevel = (spell: string) => [...source.candidates].find(([, ids]) => ids.includes(spell))?.[0] ?? null;
  // An always-ready glimmer reads through the cantrip group, as on the Magic tab (MG3; review finding 2).
  return pinnedSpellBlocks(play.pins, play, (spell) => bookLevel(spell) !== null, source.cantrips, served.withheld, source.kindred.held).map((block) => ({ ...block, readAt: (block.ready ? block.level : bookLevel(block.spell)) ?? 1 }));
}

type PinnedSpellsProps = PinnedSpellsInput & { db: Db; user: CurrentUser; blocks: ReturnType<typeof pinnedSpellsOf> };

/** One pinned spell as the Player tab's row draws it (#1835). */
export interface PinnedSpellView {
  block: ReturnType<typeof pinnedSpellsOf>[number];
  /** The reversed name while the casting Cast spends is memorised that way. */
  name: string;
  /** "Ready, 1 of 2 left", "At will", "Not ready today"; '' for a rune with no words for its limit. */
  state: string;
  kind: EmberKind;
  /** The roll, then the range, each where the spell has one. */
  faces: { key: string; face: RollFace }[];
  onOpen: () => void;
  /** Null for one that is there to read (`onlyToRead`). */
  onCast: (() => void) | null;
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
  blocks,
  lightUnits = null,
  served,
}: PinnedSpellsProps): { views: PinnedSpellView[]; popUps: ReactNode } {
  const [open, setOpen] = useState<string | null>(null);
  const risk = useCastRisk(db, setting, character.id);
  const blocked = useBlockedSheet();
  const facts = spellFacts(setting, figures, character);
  const castNow = useCast({ db, user, character, play, onChanged, facts, lightUnits, explain: blocked.explain });
  const choiceOf = (b: (typeof blocks)[number]) => facts.choiceOf(b.spell, b.readAt, facts.packSpells.has(b.spell));
  const shown = open ? blocks.find((b) => b.spell === open) : undefined;
  // The caster chip's colour, for the embers (loop 9a, RC-5; mt-23).
  const kind = castingKindOf(figures.klass);

  /** `reversed`: from the sheet's two-way Cast (RC-7); `fromBlock`: the block's own Cast, which asks which way first. */
  function cast(b: (typeof blocks)[number], { reversed = false, fromBlock = false }: { reversed?: boolean; fromBlock?: boolean } = {}) {
    const name = choiceOf(b).name;
    const level = b.ready ? b.castLevel : null;
    if (b.ready && b.withheld !== undefined) return blocked.explain(`Can't cast ${name}`, withheldCastWords(setting, served.patron, b.withheld).join(' '), tappedButton());
    if (b.ready && b.unread) {
      if (served.standing === null) served.again();
      return blocked.explain(`Can't cast ${name}`, unreadCastWords(setting, served.patron, served.standing).join(' '), tappedButton());
    }
    if (level === null) return blocked.explain(`Can't cast ${name}`, cantCastWords(b, name, firstSpellsOpen(play), chooseIn(castingKindOf(figures.klass))), tappedButton());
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
      faces: [
        ...(roll ? [{ key: 'roll', face: diceFace(roll.dice, roll.words) }] : []),
        ...(range ? [{ key: 'range', face: { die: null, figure: range, label: 'range' } }] : []),
      ],
      onOpen: () => setOpen(b.spell),
      onCast: onlyToRead(b) ? null : () => cast(b, { fromBlock: true }),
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
          cast={shown.ready && !onlyToRead(shown) ? { kind, castings: shown.atWill ? null : { left: shown.left, times: shown.times }, onCast: (reversed) => cast(shown, { reversed }), risk } : null}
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
 * A spell to read: the entry of the one whose cast lit the light (the magic loop, MG6; SB-9; frame 68-F1), opened by the
 * light's name At hand, or of the one a note's link names (`SpellLinksContext`, #2143): the Magic tab's own spell sheet, read
 * at the spell's level in the caster's book, to read (Cast stays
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
