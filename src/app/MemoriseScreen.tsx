// Memorise (loop 9b, MP-3 #991; spec magic-tab-memorise-and-pray, Solution: Memorise and The book not at hand; page 84,
// frames 84-C1, 84-C2 and 84-P2, approved 2026-12-10, the tablet frames redrawn and approved 2026-12-17,
// `redraw-17-dec`). An arcane caster's sheet for the next rest, opened from Next rest's Memorise and from turning its
// Same as today switch off (84-R1). The facts are `spellSheetView`'s (MP-2); the drawing is `RestSheet`'s, which Pray
// (MP-4) shares. Unlike Prepare, nothing is saved until Memorise: ✕ leaves the choice as it was (84-R1: "closing that
// sheet with no choice leaves it on"); Memorise saves the choice, Same as today drops it, each with a toast and Undo.
import { useRef, useState } from 'react';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import type { MyCharacter } from '../core/myCharacters.ts';
import type { Db } from '../core/supabase.ts';
import { chooseSpells, firstSpellsOpen, nextReady } from '../modules/characters/magicState.ts';
import { chooseOneFewer, chooseOneMore } from '../modules/characters/magicView.ts';
import type { RecoverKind } from '../modules/characters/magicTabView.ts';
import { spellSheetView, type SpellSheetLevel, type SpellSheetStep } from '../modules/characters/memorisePray.ts';
import { preparedProblem, slotsOf, type CharacterPlay, type PreparedSpell } from '../modules/characters/playState.ts';
import type { CampaignSetting } from '../modules/library/settingInPlay.ts';
import { entryByRef } from '../modules/library/stack.ts';
import { useBlockedSheet } from '../ui/BlockedSheet.tsx';
import { EntryPanel } from '../ui/creation.tsx';
import { WarningSign } from '../ui/parts.tsx';
import { RuleText } from '../ui/RuleText.tsx';
import { useToast } from '../ui/ToastHost.tsx';
import type { characterFigures } from './fromSetting.ts';
import { fullGroup } from './listLevelGroup.ts';
import { EMPTY_BOOK, fullLevelWhy, noneChosenTitle, noneChosenWhy, OPEN_LINE, prepareSource } from './PrepareScreen.tsx';
import { RestSheet, type RestButton, type RowWay } from './RestSheet.tsx';
import { registry } from './services.ts';
import { spellFacts } from './spellFacts.ts';

type Figures = ReturnType<typeof characterFigures>;

/** How the spells come back, in the ⓘ's first sentence (07 `spellcasting.recover`); no time: the pack gives none yet. */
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

/** + on a spell already chosen, where the class takes each spell once (`duplicates: false`; story 7): the pop-up's words. */
export const duplicateTitle = (spell: string) => `${spell} is chosen`;
export const duplicateWhy = (who: string, spell: string) => `${who} can memorise ${spell} only once.`;

/** The book not at hand (84-C2): the Notice's lead, why, and what stays. */
export const NO_BOOK_LEAD = 'Your spell book is not with you.';
export const NO_BOOK_WHY = 'An arcane caster memorises only from a book at hand.';
export const KEEPS_LINE = 'You keep the spells already in memory until you cast them.';

/** The toasts (stories 12 and 13), each with Undo. */
export const MEMORISED_TOAST = 'Chosen for your next rest';
export const READY_NOW_TOAST = 'Your spells are ready';
export const SAME_AS_TODAY_TOAST = 'Today’s spells again at your next rest';
/** Same as today when today's spells no longer fit the slots (Prepare's refusal, in today's words). */
export const TODAY_NO_LONGER_FITS = 'Today’s spells no longer fit your slots. Choose again.';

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
  const toast = useToast();
  const blocked = useBlockedSheet();
  const [open, setOpen] = useState<{ spell: string; level: number } | null>(null);
  // The choice being made, from what the next rest would bring (the choice, or today's spells); saved only by Memorise.
  const [draft, setDraft] = useState<PreparedSpell[]>(() => [...nextReady(play)]);
  // The way picked on a reversible row with nothing chosen yet, by "level:spell", for its next +.
  const [ways, setWays] = useState<ReadonlyMap<string, boolean>>(new Map());
  const busy = useRef(false);
  const slots = slotsOf(figures.filled);
  const facts = spellFacts(setting, figures, character);
  const source = prepareSource(setting, figures, character);
  const group = source.cantrips?.group.ready === 'prepared' ? source.cantrips.group : null;
  const glimmers = group ? { level: group.level, size: group.size, title: facts.levelTitle(group.level) } : null;
  const spells = setting.all.filter((e) => e.kind === 'spell');
  const casting: unknown = figures.klass?.spellcasting;
  const listId = typeof casting === 'object' && casting !== null && 'listId' in casting && typeof casting.listId === 'string' ? casting.listId : '';
  const atOnce = firstSpellsOpen(play);
  const view = spellSheetView({
    klass: figures.klass,
    play: { prepared: play.prepared, chosen: draft, spellsCast: play.spellsCast },
    slots,
    candidates: source.candidates,
    packSpells: facts.packSpells,
    wholeList: source.wholeList,
    cantrips: group,
    spellData: (spell) => entryByRef(spells, 'spell', spell)?.data ?? null,
    classKeys: [character.classRef ?? '', listId].filter(Boolean),
    bookAtHand,
  });
  const who = character.name.trim() || 'This character';
  const nameOf = (spell: string, level: number, inPack = facts.packSpells.has(spell)) => facts.choiceOf(spell, level, inPack).name;
  const key = (spell: string, level: number) => `${level}:${spell}`;

  const wayOf = (step: SpellSheetStep, level: number): RowWay => {
    const reversed = step.reversedCount ?? 0;
    if (step.count === 0) return ways.get(key(step.spell, level)) ? 'reversed' : 'normal';
    return reversed === step.count ? 'reversed' : reversed === 0 ? 'normal' : null;
  };

  function more(step: SpellSheetStep, l: SpellSheetLevel) {
    const name = nameOf(step.spell, l.level, step.inPack);
    if (step.refusal === 'duplicate') return blocked.explain(duplicateTitle(name), duplicateWhy(who, name));
    const full = l.group ? fullGroup(who, l, facts.levelTitle(l.level), (n) => facts.countOf(l.level, n)) : { title: `${facts.levelTitle(l.level)} is full`, why: fullLevelWhy(who, l) };
    if (step.refusal) return blocked.explain(full.title, full.why);
    const reversed = step.way !== null && wayOf(step, l.level) === 'reversed';
    const next = chooseOneMore(draft, step.spell, l.level, slots, glimmers, reversed);
    if (!next) return blocked.explain(full.title, preparedProblem([...draft, { spell: step.spell, level: l.level }], slots, glimmers) ?? full.why);
    setDraft(next);
  }

  function fewer(step: SpellSheetStep, l: SpellSheetLevel) {
    if (step.count === 0) {
      const name = nameOf(step.spell, l.level, step.inPack);
      return blocked.explain(noneChosenTitle(name), noneChosenWhy(who, name, atOnce));
    }
    setDraft(chooseOneFewer(draft, step.spell, l.level));
  }

  // A reversible spell's way (84-C1): every copy chosen at the level takes it, and the next + adds that way.
  function way(step: SpellSheetStep, l: SpellSheetLevel, reversed: boolean) {
    setWays((was) => new Map(was).set(key(step.spell, l.level), reversed));
    setDraft((list) => list.map((p) => (p.spell === step.spell && p.level === l.level ? { spell: p.spell, level: p.level, ...(reversed ? { reversed: true as const } : {}) } : p)));
  }

  /** Saves `chosen` (null: Same as today), closes, and toasts `text` with Undo putting back what was there. */
  async function save(chosen: PreparedSpell[] | null, text: string) {
    if (busy.current) return;
    busy.current = true;
    const result = await runCommand(registry, db, user, chooseSpells, { character, chosen, slots, glimmers });
    busy.current = false;
    if (!result.ok) return toast({ text: result.message, error: true });
    onChanged();
    onClose();
    // While the first spells are open the list went straight to today's (fsr-1), so Undo puts today's back; otherwise
    // the choice before.
    const before = chosen !== null && atOnce ? play.prepared : play.chosen;
    toast({
      text,
      onUndo: () =>
        void runCommand(registry, db, user, chooseSpells, { character, chosen: before, slots, glimmers }).then((undone) => {
          if (!undone.ok) toast({ text: undone.message, error: true });
          onChanged();
        }),
    });
  }

  function sameAsToday() {
    // Nothing chosen: the next rest already brings today's spells back (the switch is on).
    if (play.chosen === null) return onClose();
    if (!view.sameAsToday.fits) return blocked.explain('Same as today', TODAY_NO_LONGER_FITS);
    void save(null, SAME_AS_TODAY_TOAST);
  }

  const shown = open ? facts.choiceOf(open.spell, open.level, facts.packSpells.has(open.spell)) : null;
  const described = shown ? facts.describe(shown) : null;
  const rules = (label: string, topic: 'memorising' | 'lostBooks') => (onRules ? { label, onOpen: () => onRules(topic) } : null);
  const buttons: RestButton[] = view.bookAtHand
    ? [
        { label: 'Same as today', icon: 'refresh', onClick: sameAsToday },
        { label: 'Memorise', icon: 'night-sleep', onClick: () => void save(draft, atOnce ? READY_NOW_TOAST : MEMORISED_TOAST), primary: true },
      ]
    : [{ label: 'Spellbook', icon: 'spell-book', onClick: onSpellbook }];

  return (
    <RestSheet
      title="Memorise"
      info={memoriseRule(view.rule, atOnce)}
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
      note={view.bookAtHand && source.emptyBook ? EMPTY_BOOK : null}
      view={view}
      levelTitle={facts.levelTitle}
      nameOf={nameOf}
      lineOf={(spell, level, inPack) => facts.lineOf(facts.choiceOf(spell, level, inPack))}
      wayOf={(step, l) => wayOf(step, l.level)}
      onWay={way}
      onMore={more}
      onFewer={fewer}
      onOpen={(spell, level) => setOpen({ spell, level })}
      rules={view.bookAtHand ? rules('Memorising spells', 'memorising') : rules('Lost spell books', 'lostBooks')}
      buttons={buttons}
      onClose={onClose}
    >
      {shown && open && (
        // The spell in the book's format (mm-12), as Prepare opens it; nothing to cast here, so Got it.
        <EntryPanel
          name={shown.name}
          headings={facts.headingsOf(shown).filter((h) => h.label !== 'Rules')}
          extra={described && described.blocks.length > 0 ? <RuleText blocks={described.blocks} /> : undefined}
          source={described?.source ?? ''}
          onClose={() => setOpen(null)}
          backLabel="Got it"
          backIcon="check-mark"
          asSheet
        />
      )}
      {blocked.sheet}
    </RestSheet>
  );
}
