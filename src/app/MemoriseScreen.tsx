// Memorise (loop 9b, MP-3 #991; spec magic-tab-memorise-and-pray, Solution: Memorise and The book not at hand; page 84,
// frames 84-C1, 84-C2 and 84-P2, approved 2026-12-10, the tablet frames redrawn and approved 2026-12-17,
// `redraw-17-dec`). An arcane caster's sheet for the next rest, opened from Next rest's Memorise and from turning its
// Same as today switch off (84-R1). The facts are `spellSheetView`'s (MP-2); the drawing is `RestSheet`'s, which Pray
// (MP-4) shares. Unlike Prepare, nothing is saved until Memorise: ✕ leaves the choice as it was (84-R1: "closing that
// sheet with no choice leaves it on"); Memorise saves the choice, Same as today drops it, each with a toast and Undo.
import type { CurrentUser } from '../core/commands.ts';
import type { MyCharacter } from '../core/myCharacters.ts';
import type { Db } from '../core/supabase.ts';
import type { RecoverKind } from '../modules/characters/magicTabView.ts';
import type { CharacterPlay } from '../modules/characters/playState.ts';
import type { CampaignSetting } from '../modules/library/settingInPlay.ts';
import { WarningSign } from '../ui/parts.tsx';
import type { characterFigures } from './fromSetting.ts';
import { EMPTY_BOOK, OPEN_LINE } from './PrepareScreen.tsx';
import { useRestChoice } from './restChoice.tsx';
import { RestSheet, type RestButton } from './RestSheet.tsx';

type Figures = ReturnType<typeof characterFigures>;

/** How the spells come back, in the ⓘ's first sentence (07 `spellcasting.recover`); no time: `recoverMinutes` is the new Scene’s to show. */
const RECOVER_RULE: Record<RecoverKind, string> = {
  restAndStudy: 'Ready after your next rest: a full night’s sleep with no break, then study.',
  rest: 'Ready after your next rest: a full night’s sleep with no break.',
  prayer: 'Ready after your next rest, then prayer.',
};

/**
 * Memorise's rule, behind the head's ⓘ (84-C1 as redrawn): when the spells are ready, from the class's recovery, and
 * for a book caster "Only spells in the book you have with you."; while the first spells are open (fsr-1) the one line
 * that what is chosen is ready at once.
 */
export function memoriseRule(rule: { recover: RecoverKind | null; bookOnly: boolean }, open = false): string {
  if (open) return OPEN_LINE;
  const ready = rule.recover ? RECOVER_RULE[rule.recover] : 'Ready after your next rest.';
  return rule.bookOnly ? `${ready} Only spells in the book you have with you.` : ready;
}

/** The book not at hand (84-C2): the Notice's lead, why, and what stays. */
export const NO_BOOK_LEAD = 'Your spell book is not with you.';
export const NO_BOOK_WHY = 'An arcane caster memorises only from a book at hand.';
export const KEEPS_LINE = 'You keep the spells already in memory until you cast them.';

export function MemoriseScreen({
  db,
  user,
  character,
  setting,
  figures,
  play,
  onClose,
  onChanged,
  onRules,
  onSpellbook,
  bookAtHand = true,
}: {
  db: Db;
  user: CurrentUser;
  character: MyCharacter;
  setting: CampaignSetting;
  figures: Figures;
  play: CharacterPlay;
  onClose: () => void;
  onChanged: () => void;
  /** "Rules: … ›": Magic rules at the topic's section; null with no magic chapter (no link). */
  onRules: ((topic: 'memorising' | 'lostBooks') => void) | null;
  /** Spellbook, with no book at hand (84-C2): the Spell book sheet. */
  onSpellbook: () => void;
  /** Whether the book is with the caster (84-C2). Until loop 9c's book state, the one book always is. */
  bookAtHand?: boolean;
}) {
  const rest = useRestChoice({ db, user, character, setting, figures, play, onClose, onChanged, bookAtHand });
  const { view } = rest;
  const rules = (label: string, topic: 'memorising' | 'lostBooks') => (onRules ? { label, onOpen: () => onRules(topic) } : null);
  const buttons: RestButton[] = view.bookAtHand
    ? [
        { label: 'Same as today', icon: 'refresh', onClick: rest.sameAsToday },
        { label: 'Memorise', icon: 'night-sleep', onClick: rest.choose, primary: true },
      ]
    : [{ label: 'Spellbook', icon: 'spell-book', onClick: onSpellbook }];

  return (
    <RestSheet
      title="Memorise"
      info={memoriseRule(view.rule, rest.atOnce)}
      notice={
        view.bookAtHand ? undefined : (
          <>
            <p className="rest-sheet__notice" role="note">
              <span className="rest-sheet__notice-lead">
                <WarningSign /> {NO_BOOK_LEAD}
              </span>{' '}
              {NO_BOOK_WHY}
            </p>
            <p className="rest-sheet__keeps">{KEEPS_LINE}</p>
          </>
        )
      }
      note={view.bookAtHand && rest.source.emptyBook ? EMPTY_BOOK : null}
      {...rest.rows}
      rules={view.bookAtHand ? rules('Memorising spells', 'memorising') : rules('Lost spell books', 'lostBooks')}
      buttons={buttons}
      onClose={onClose}
    >
      {rest.popUps}
    </RestSheet>
  );
}
