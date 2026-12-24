// The rest sheets' choice (loop 9b; MP-3 #991 built it for Memorise, MP-4 #992 shares it with Pray; spec
// magic-tab-memorise-and-pray, The screens; page 84, 84-C1, 84-D1, 84-D2). What both sheets keep and do, so Pray
// reuses Memorise's and never copies it: the choice being made (from what the next rest would bring), the facts
// (`spellSheetView`, after the patron's penalty), + and − with their pop-ups, a reversible row's way, the spell's own
// panel, and the two saves, the foot's button (Memorise or Pray) and Same as today, each closing the sheet with a toast
// and Undo. Nothing is saved until one of them: ✕ leaves the choice as it was (84-R1).
import { useEffect, useRef, useState } from 'react';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import type { MyCharacter } from '../core/myCharacters.ts';
import type { Db } from '../core/supabase.ts';
import { chooseSpells, firstSpellsOpen, nextReady } from '../modules/characters/magicState.ts';
import { chooseOneFewer, chooseOneMore } from '../modules/characters/magicView.ts';
import { spellSheetView, type SpellSheetLevel, type SpellSheetStep } from '../modules/characters/memorisePray.ts';
import type { PatronStanding } from '../modules/characters/patronStanding.ts';
import { preparedProblem, slotsOf, type CharacterPlay, type PreparedSpell } from '../modules/characters/playState.ts';
import type { CampaignSetting } from '../modules/library/settingInPlay.ts';
import { entryByRef } from '../modules/library/stack.ts';
import { useBlockedSheet } from '../ui/BlockedSheet.tsx';
import { EntryPanel } from '../ui/creation.tsx';
import { RuleText } from '../ui/RuleText.tsx';
import { useToast } from '../ui/ToastHost.tsx';
import { readAfterRefusal, saveChoice, usePlayNow, type Choice } from './choiceSaves.ts';
import type { characterFigures } from './fromSetting.ts';
import { fullGroup } from './listLevelGroup.ts';
import { fullLevelWhy, noneChosenTitle, noneChosenWhy, prepareSource } from './PrepareScreen.tsx';
import type { RowWay } from './RestSheet.tsx';
import { registry } from './services.ts';
import { spellFacts } from './spellFacts.ts';

type Figures = ReturnType<typeof characterFigures>;

/** + on a spell already chosen, where the class takes each spell once (`duplicates: false`; story 7): the pop-up's words. */
export const duplicateTitle = (spell: string) => `${spell} is chosen`;
/** `verb`: the sheet's own word, "memorise" or "pray for". */
export const duplicateWhy = (who: string, spell: string, verb = 'memorise') => `${who} can ${verb} ${spell} only once.`;

/** The toasts (stories 12, 13 and 27), each with Undo. */
export const MEMORISED_TOAST = 'Chosen for your next rest';
export const READY_NOW_TOAST = 'Your spells are ready';
export const SAME_AS_TODAY_TOAST = 'Today’s spells again at your next rest';
/** Same as today when today's spells no longer fit the slots (Prepare's refusal, in today's words). */
export const TODAY_NO_LONGER_FITS = 'Today’s spells no longer fit your slots. Choose again.';

export function useRestChoice({
  db,
  user,
  character,
  setting,
  figures,
  play: row,
  onClose,
  onChanged,
  bookAtHand = true,
  standing = null,
  verb = 'memorise',
}: {
  db: Db;
  user: CurrentUser;
  character: MyCharacter;
  setting: CampaignSetting;
  figures: Figures;
  play: CharacterPlay;
  onClose: () => void;
  onChanged: () => void;
  /** Whether the book is with the caster (84-C2). Until loop 9c's book state, the one book always is. */
  bookAtHand?: boolean;
  /** The patron's standing (Pray, 84-D2): its penalty lowers or withholds levels. */
  standing?: PatronStanding | null;
  /** The sheet's word in the duplicates pop-up: "memorise" or "pray for". */
  verb?: string;
}) {
  const toast = useToast();
  const blocked = useBlockedSheet();
  const [open, setOpen] = useState<{ spell: string; level: number } | null>(null);
  // The choice being made, from what the next rest would bring (the choice, or today's spells); saved only by the foot.
  // The choice as it stands, though its save is on its way or the row on screen is from before it (#1991).
  const owner = { db, userId: user.id, campaignId: character.campaignId, characterId: character.id };
  const play = usePlayNow(owner, row);
  const [draft, setDraft] = useState<PreparedSpell[]>(() => [...nextReady(play)]);
  // The way picked on a reversible row with nothing chosen yet, by "level:spell", for its next +.
  const [ways, setWays] = useState<ReadonlyMap<string, boolean>>(new Map());
  const busy = useRef(false);
  // A save may answer after this sheet was closed: it must not close the one opened since.
  const onScreen = useRef(false);
  useEffect(() => {
    onScreen.current = true;
    return () => void (onScreen.current = false);
  }, []);
  const close = () => {
    if (onScreen.current) onClose();
  };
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
    standing,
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
    if (step.refusal === 'duplicate') return blocked.explain(duplicateTitle(name), duplicateWhy(who, name, verb));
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

  /** Saves `chosen` (null: Same as today), closes, and toasts where it went, with Undo putting back what was there. */
  async function save(chosen: Choice) {
    if (busy.current) return;
    busy.current = true;
    // In its turn after any save of the choice still on its way (#1991).
    const send = (choice: Choice) => saveChoice(owner, row, choice, (signal) => runCommand(registry, db, user, chooseSpells, { character, chosen: choice, slots, glimmers }, { signal }));
    const { result, before, quiet } = await send(chosen);
    busy.current = false;
    if (quiet) return close();
    if (!result.ok) {
      toast({ text: result.message, error: true });
      return readAfterRefusal(owner, onChanged);
    }
    onChanged();
    close();
    // Undo puts back what was saved before: the choice, or today's spells while the first ones are open (fsr-1).
    toast({
      text: chosen === null ? SAME_AS_TODAY_TOAST : result.value.atOnce ? READY_NOW_TOAST : MEMORISED_TOAST,
      onUndo: () =>
        void send(before).then((undone) => {
          if (undone.quiet) return;
          if (undone.result.ok) return onChanged();
          toast({ text: undone.result.message, error: true });
          void readAfterRefusal(owner, onChanged);
        }),
    });
  }

  /**
   * The foot's Memorise or Pray: saves the choice. A level the patron withholds keeps nothing (84-D2): its spells, out
   * of sight there, are left out of what is saved, as the rest would cut them.
   */
  function choose() {
    const withheld = new Set(view.levels.filter((l) => l.withheld).map((l) => l.level));
    void save(draft.filter((p) => !withheld.has(p.level)));
  }

  function sameAsToday() {
    // Nothing chosen: the next rest already brings today's spells back (the switch is on).
    if (play.chosen === null) return onClose();
    if (!view.sameAsToday.fits) return blocked.explain('Same as today', TODAY_NO_LONGER_FITS);
    void save(null);
  }

  const shown = open ? facts.choiceOf(open.spell, open.level, facts.packSpells.has(open.spell)) : null;
  const described = shown ? facts.describe(shown) : null;
  const panel =
    shown && open ? (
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
    ) : null;

  return {
    view,
    facts,
    source,
    atOnce,
    nameOf,
    /** The props `RestSheet` takes for the rows. */
    rows: {
      view,
      levelTitle: facts.levelTitle,
      nameOf,
      lineOf: (spell: string, level: number, inPack: boolean) => facts.lineOf(facts.choiceOf(spell, level, inPack)),
      wayOf: (step: SpellSheetStep, l: SpellSheetLevel) => wayOf(step, l.level),
      onWay: way,
      onMore: more,
      onFewer: fewer,
      onOpen: (spell: string, level: number) => setOpen({ spell, level }),
    },
    choose,
    sameAsToday,
    /** The sheet's pop-ups: the spell's panel and a refusal's why. */
    popUps: (
      <>
        {panel}
        {blocked.sheet}
      </>
    ),
  };
}
