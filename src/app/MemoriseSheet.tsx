// Memorise (loop 9b, MP-3 #991; spec docs/specs/magic-tab-memorise-and-pray.md, Solution "Memorise" and "The book not
// at hand", The screens; page 84, frames 84-C1, 84-C2 and 84-P2, approved 2026-12-10, mt-27, mt-37). An arcane caster's
// Next rest opens it from the Magic tab. Drawn from MP-2's `spellSheetView` (src/modules/characters/memorisePray.ts),
// which holds the rule's parts, the levels, the counts, each row's way and why + refuses; nothing here works them out
// again. The choice is held on the sheet and saved by Memorise (story 13), with a toast and Undo; Same as today saves
// today's set in one tap (story 12). Its parts are in RestSheetParts.tsx, so Pray (MP-4) composes the same ones.
import { useState, type ReactNode } from 'react';
import './MemoriseSheet.css';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import { possessive } from '../core/nameWords.ts';
import type { MyCharacter } from '../core/myCharacters.ts';
import type { Db } from '../core/supabase.ts';
import { chooseSpells, firstSpellsOpen, nextReady, sameAsYesterday } from '../modules/characters/magicState.ts';
import type { RecoverKind } from '../modules/characters/magicTabView.ts';
import { chooseOneFewer, chooseOneMore, type SpellCount } from '../modules/characters/magicView.ts';
import { spellSheetView, type SpellSheetLevel, type SpellSheetStep, type SpellSheetView } from '../modules/characters/memorisePray.ts';
import { preparedProblem, slotsOf, type CharacterPlay, type PreparedSpell } from '../modules/characters/playState.ts';
import { entryByRef } from '../modules/library/stack.ts';
import type { CampaignSetting } from '../modules/library/settingInPlay.ts';
import { useBlockedSheet } from '../ui/BlockedSheet.tsx';
import { EntryPanel } from '../ui/creation.tsx';
import { BookTypeScope, Dialog, SheetScope } from '../ui/Dialog.tsx';
import { RowList, StackedButton } from '../ui/parts.tsx';
import { RuleText } from '../ui/RuleText.tsx';
import { useToast } from '../ui/ToastHost.tsx';
import type { characterFigures } from './fromSetting.ts';
import { fullGroup, nothingInBook } from './listLevelGroup.ts';
import { countedNames, EMPTY_BOOK, fullLevelWhy, noneChosenTitle, noneChosenWhy, nothingToChoose, OPEN_LINE, prepareSource } from './PrepareScreen.tsx';
import { RestLevelHead, RestRuleNotice, RestSheetFoot, RestStepRow } from './RestSheetParts.tsx';
import { registry } from './services.ts';

type Figures = ReturnType<typeof characterFigures>;

// ---------------------------------------------------------------------------------------------------------------
// The words (84-C1, 84-C2; the voice guide in 06)

/** When the spells come back, by the class's kind of recovery (07 `spellcasting.recover`); no time: no pack field gives one yet. */
const RECOVER_RULE: Record<RecoverKind, string> = {
  restAndStudy: 'a full night’s sleep with no break, then study.',
  rest: 'a full night’s sleep with no break.',
  prayer: 'rest, then prayer.',
};

/** The rule Notice's lead (84-C1): "Ready after your next rest:", bold. */
export const READY_AFTER = 'Ready after your next rest';

/** "Only spells in the book you have with you." (84-C1): a book caster only. */
export const BOOK_ONLY = 'Only spells in the book you have with you.';

/**
 * The rule Notice's words (84-C1): the lead and what follows it. While the first spells are open (fsr-1, story 14) the
 * lead is the built first line, "Until your first cast or rest, what you choose is ready at once.", with no rest after it.
 */
export function memoriseRule(rule: SpellSheetView['rule'], open: boolean): { lead: string; rest: string } {
  const book = rule.bookOnly ? ` ${BOOK_ONLY}` : '';
  if (open) return { lead: OPEN_LINE, rest: book.trim() };
  if (rule.recover === null) return { lead: `${READY_AFTER}.`, rest: book.trim() };
  return { lead: `${READY_AFTER}:`, rest: `${RECOVER_RULE[rule.recover]}${book}` };
}

/** A level's line under its head (84-C1): "3 a day. 3 chosen" / "2 a day. None chosen". */
export const restLevelLine = (l: Pick<SpellSheetLevel, 'slots' | 'chosen'>) => `${l.slots} a day. ${l.chosen === 0 ? 'None' : l.chosen} chosen`;

/** The book not at hand (84-C2): the warning's first line, why, and what stays. */
export const NO_BOOK_TITLE = 'Your spell book is not with you.';
export const NO_BOOK_WHY = 'An arcane caster memorises only from a book at hand.';
export const NO_BOOK_KEEPS = 'You keep the spells already in memory until you cast them.';

/** The rule links in the foot (84-C1, 84-C2): their words, and the chapter's topic each opens at. */
export const MEMORISING_LINK = 'Rules: Memorising spells';
export const LOST_BOOKS_LINK = 'Rules: Lost spell books';

/**
 * + on a spell the class lets be memorised only once (`duplicates: false`, story 7): the pop-up's title and why. "Glimmer
 * is chosen already" / "Wenna's class memorises each spell once only. Choose another spell."
 */
export const duplicateTitle = (spell: string) => `${spell} is chosen already`;
export const duplicateWhy = (who: string) => `${possessive(who)} class memorises each spell once only. Choose another spell.`;

/** + on a withheld level (the patron's penalty; MP-4 reaches it, Memorise never does): "Level 2 is withheld". */
export const withheldTitle = (title: string) => `${title} is withheld`;
export const WITHHELD_WHY = 'Your patron withholds these spells for now.';

/** Same as today's refusal when today's set no longer fits (as Prepare's, in this sheet's words). */
export const TODAY_NO_LONGER_FITS = "Today's spells no longer fit your slots. Choose again.";

/** The toasts: Memorise's (story 13) and Same as today's (story 12). While the first spells are open, ready now. */
export const memorisedToast = (names: string, open: boolean) =>
  names ? `${open ? 'Ready now' : 'Chosen for your next rest'}: ${names}` : open ? 'Nothing ready now' : 'Nothing chosen for your next rest';
export const sameAsTodayToast = (names: string) => `Same as today: ${names}`;

// ---------------------------------------------------------------------------------------------------------------
// The sheet as drawn

export interface MemoriseSheetProps {
  view: SpellSheetView;
  /** A spell's name and its quiet line ("5 turns, 30 ft"). */
  nameOf: (spell: string, level: number, inPack: boolean) => string;
  lineOf: (spell: string, level: number, inPack: boolean) => string;
  /** A reversible spell's reversed name ('' where the pack writes none: "<name>, reversed"). */
  reversedNameOf: (spell: string, level: number) => string;
  /** A level's heading: the list's name for it, else "Level N" (lv-1). */
  levelTitle: (level: number) => string;
  /** A level's word for several of its spells, mid-sentence ("glimmers"): the cantrip group's empty line. */
  manyOf: (level: number) => string;
  /** The way a row's switch shows (null when its copies differ). */
  wayOf: (step: SpellSheetStep, level: number) => 'normal' | 'reversed' | null;
  /** A book caster with nothing in the book (story 17): the built note, alone. */
  emptyBook: boolean;
  /** The first spells are open (fsr-1, story 14): the Notice says so and Same as today is not offered. */
  firstSpellsOpen: boolean;
  onMore: (step: SpellSheetStep, l: SpellSheetLevel) => void;
  onFewer: (step: SpellSheetStep, l: SpellSheetLevel) => void;
  onWay: (step: SpellSheetStep, l: SpellSheetLevel, way: 'normal' | 'reversed') => void;
  onOpen: (spell: string, level: number) => void;
  onSameAsToday: () => void;
  onMemorise: () => void;
  /** The rule links, each null where the setting has no magic chapter. */
  onRules: ((topic: 'memorising' | 'lostBooks') => void) | null;
  onBook: () => void;
  onClose: () => void;
  preview?: boolean;
  /** Its pop-ups, each in its own form (CLAUDE.md: a pop-up from inside a sheet). */
  children?: ReactNode;
}

/**
 * Memorise as drawn (84-C1, 84-C2, 84-P2), apart from where its facts come from, so the component gallery can draw it
 * with invented spells (`preview`). The sheet from the foot on a phone (its own `SheetScope`), a centred card on a
 * tablet; in the book's faces (pq-1) with the large title (mt-37's plain ✕).
 */
export function MemoriseSheet(props: MemoriseSheetProps) {
  const { view, nameOf, lineOf, reversedNameOf, levelTitle, manyOf, wayOf, emptyBook, firstSpellsOpen: open, onMore, onFewer, onWay, onOpen, onRules, preview = false } = props;
  const rule = memoriseRule(view.rule, open);
  const stepRow = (step: SpellSheetStep, l: SpellSheetLevel) => {
    const name = nameOf(step.spell, l.level, step.inPack);
    return (
      <RestStepRow
        key={step.spell}
        name={name}
        line={lineOf(step.spell, l.level, step.inPack)}
        count={step.count}
        max={step.mayAdd ? step.count + l.empty : step.count}
        onMore={() => onMore(step, l)}
        onFewer={() => onFewer(step, l)}
        onOpen={() => onOpen(step.spell, l.level)}
        way={step.way ? { normal: name, reversed: step.way.reversedName || reversedNameOf(step.spell, l.level), value: wayOf(step, l.level), onChange: (w) => onWay(step, l, w) } : null}
      />
    );
  };
  // An empty book's note stands alone (Prepare's fix 3): a level shows under it only while a spell there is chosen.
  const levels = emptyBook ? view.levels.filter((l) => l.steps.length > 0) : view.levels;
  const offersToday = view.sameAsToday.offers && !open;

  return (
    <SheetScope.Provider value>
      <BookTypeScope.Provider value>
        <Dialog label="Memorise" onClose={props.onClose} largeTitle preview={preview}>
          {view.bookAtHand ? (
            <div className="memorise">
              <RestRuleNotice>
                <b>{rule.lead}</b>
                {rule.rest ? ` ${rule.rest}` : ''}
              </RestRuleNotice>
              {emptyBook && <p className="rest-sheet__note">{EMPTY_BOOK}</p>}
              {levels.map((l) => (
                <section key={l.level} className="rest-level" aria-label={levelTitle(l.level)}>
                  <RestLevelHead title={levelTitle(l.level)} line={restLevelLine(l)} />
                  {l.steps.length === 0 ? (
                    <p className="rest-sheet__note">{l.group ? nothingInBook(manyOf(l.level)) : nothingToChoose(l.level)}</p>
                  ) : (
                    <RowList>{l.steps.map((s) => stepRow(s, l))}</RowList>
                  )}
                </section>
              ))}
              <RestSheetFoot rules={onRules ? { label: MEMORISING_LINK, onOpen: () => onRules('memorising') } : null}>
                {offersToday && (
                  <button type="button" className="button-secondary rest-foot__button" onClick={props.onSameAsToday}>
                    Same as today
                  </button>
                )}
                <button type="button" className="button-primary rest-foot__button" onClick={props.onMemorise}>
                  Memorise
                </button>
              </RestSheetFoot>
            </div>
          ) : (
            <div className="memorise">
              <RestRuleNotice warning={NO_BOOK_TITLE}>{NO_BOOK_WHY}</RestRuleNotice>
              <p className="rest-sheet__keeps">{NO_BOOK_KEEPS}</p>
              <RestSheetFoot rules={onRules ? { label: LOST_BOOKS_LINK, onOpen: () => onRules('lostBooks') } : null}>
                <StackedButton icon="spell-book" label="Spellbook" aria-haspopup="dialog" onClick={props.onBook} />
              </RestSheetFoot>
            </div>
          )}
          <SheetScope.Provider value={false}>{props.children}</SheetScope.Provider>
        </Dialog>
      </BookTypeScope.Provider>
    </SheetScope.Provider>
  );
}

// ---------------------------------------------------------------------------------------------------------------
// The sheet in the app

/**
 * Memorise on the Magic tab (story 1): reads the character, holds the choice while open, and saves it with Memorise.
 * `bookAtHand`: false when no book is with the caster (84-C2). Loop 9c gives books a state (SB-6 #1000); until then the
 * Magic tab leaves it out and the one book is at hand.
 */
export function MemoriseScreen({
  db,
  user,
  character,
  setting,
  figures,
  play,
  onClose,
  onChanged,
  rulesSheet,
  rulesAt,
  bookSheet,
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
  /** The magic chapter's sheet at a section, opened from the foot's link; null where the setting has no chapter. */
  rulesSheet: ((at: string | null, onClose: () => void) => ReactNode) | null;
  /** The chapter's section about a topic (`chapterSection`), or null: the sheet opens at its start. */
  rulesAt: (topic: 'memorising' | 'lostBooks') => string | null;
  /** The Spellbook sheet (84-C2's Spellbook). */
  bookSheet: (onClose: () => void) => ReactNode;
  bookAtHand?: boolean;
}) {
  const toast = useToast();
  const blocked = useBlockedSheet();
  const [open, setOpen] = useState<{ spell: string; level: number } | null>(null);
  const [over, setOver] = useState<null | { kind: 'rules'; at: string | null } | { kind: 'book' }>(null);
  // The choice held here until Memorise (story 13): from the choice already made, else today's set.
  const [draft, setDraft] = useState<PreparedSpell[]>(() => [...nextReady(play)]);
  // A row's way picked on its switch, kept for its next + while none of it is chosen (84-C1).
  const [picked, setPicked] = useState<ReadonlyMap<string, 'normal' | 'reversed'>>(new Map());
  const [saving, setSaving] = useState(false);
  const slots = slotsOf(figures.filled);
  const { facts, swapped, candidates, emptyBook, wholeList, cantrips } = prepareSource(setting, figures, character);
  const group = cantrips?.group.ready === 'prepared' ? cantrips.group : null;
  const glimmers = group ? { level: group.level, size: group.size, title: facts.levelTitle(group.level) } : null;
  const atOnce = firstSpellsOpen(play);
  const spells = setting.all.filter((e) => e.kind === 'spell');
  const casting: unknown = figures.klass?.spellcasting;
  const listId = typeof casting === 'object' && casting !== null && 'listId' in casting && typeof casting.listId === 'string' ? casting.listId : '';
  const view = spellSheetView({
    klass: figures.klass,
    play: { prepared: play.prepared, chosen: draft, spellsCast: play.spellsCast },
    slots,
    candidates,
    packSpells: facts.packSpells,
    wholeList,
    cantrips: group,
    spellData: (spell) => entryByRef(spells, 'spell', spell)?.data ?? null,
    classKeys: [character.classRef ?? '', listId].filter(Boolean),
    bookAtHand,
  });
  const who = character.name.trim() || 'This character';
  const choiceOf = (spell: string, level: number, inPack = facts.packSpells.has(spell)) => facts.choiceOf(spell, level, inPack);
  const nameOf = (spell: string, level: number, inPack = facts.packSpells.has(spell)) => {
    const name = choiceOf(spell, level, inPack).name;
    const from = swapped.from.get(spell);
    return from ? `${name}, from ${from}` : name;
  };
  const reversedNameOf = (spell: string, level: number) => {
    const choice = choiceOf(spell, level);
    return facts.reversedOf(choice)?.name || `${choice.name}, reversed`;
  };
  // A counted list in words, a spell memorised the reversed way by its reversed name ("Glimmer ×2, Make fear").
  const counted = (counts: readonly SpellCount[]) => countedNames(counts, (c) => (c.reversed ? reversedNameOf(c.spell, c.level) : nameOf(c.spell, c.level)));
  const wayKey = (spell: string, level: number) => `${level}:${spell}`;
  const wayOf = (step: SpellSheetStep, level: number): 'normal' | 'reversed' | null => {
    const reversed = step.reversedCount ?? 0;
    if (step.count > 0 && reversed > 0 && reversed < step.count) return null;
    if (step.count > 0) return reversed > 0 ? 'reversed' : 'normal';
    return picked.get(wayKey(step.spell, level)) ?? 'normal';
  };

  function more(step: SpellSheetStep, l: SpellSheetLevel) {
    const name = nameOf(step.spell, l.level, step.inPack);
    const title = facts.levelTitle(l.level);
    if (step.refusal === 'withheld') return blocked.explain(withheldTitle(title), WITHHELD_WHY);
    if (step.refusal === 'full') {
      const full = l.group ? fullGroup(who, l, title, (n) => facts.countOf(l.level, n)) : { title: `${title} is full`, why: fullLevelWhy(who, l) };
      return blocked.explain(full.title, full.why);
    }
    if (step.refusal === 'duplicate') return blocked.explain(duplicateTitle(name), duplicateWhy(who));
    const next = chooseOneMore(draft, step.spell, l.level, slots, glimmers, wayOf(step, l.level) === 'reversed');
    if (!next) return blocked.explain(`${title} is full`, preparedProblem([...draft, { spell: step.spell, level: l.level }], slots, glimmers) ?? fullLevelWhy(who, l));
    setDraft(next);
  }

  function fewer(step: SpellSheetStep, l: SpellSheetLevel) {
    if (!step.mayRemove) {
      const name = nameOf(step.spell, l.level, step.inPack);
      return blocked.explain(noneChosenTitle(name), noneChosenWhy(who, name, atOnce));
    }
    setDraft(chooseOneFewer(draft, step.spell, l.level));
  }

  // The switch sets the way of every copy of the spell at that level, and of the next one + adds.
  function changeWay(step: SpellSheetStep, l: SpellSheetLevel, way: 'normal' | 'reversed') {
    setPicked(new Map(picked).set(wayKey(step.spell, l.level), way));
    setDraft(draft.map((p) => (p.spell === step.spell && p.level === l.level ? { spell: p.spell, level: p.level, ...(way === 'reversed' ? { reversed: true as const } : {}) } : p)));
  }

  /** Back to the choice before, the toast's Undo: Memorise's own command with the list it replaced. */
  async function undoTo(before: PreparedSpell[] | null) {
    const result = await runCommand(registry, db, user, chooseSpells, { character, chosen: before, slots, glimmers });
    if (!result.ok) return toast({ text: result.message, error: true });
    onChanged();
  }

  async function memorise() {
    if (saving) return;
    setSaving(true);
    // While the first spells are open the choice becomes what is ready (fsr-1), so Undo gives back today's set.
    const before = atOnce ? play.prepared : play.chosen;
    const result = await runCommand(registry, db, user, chooseSpells, { character, chosen: draft, slots, glimmers });
    setSaving(false);
    if (!result.ok) return toast({ text: result.message, error: true });
    onChanged();
    onClose();
    toast({ text: memorisedToast(counted(view.chosenForRest), atOnce), onUndo: () => void undoTo(before) });
  }

  async function sameAsToday() {
    if (!view.sameAsToday.fits) return blocked.explain('Same as today', TODAY_NO_LONGER_FITS);
    if (saving) return;
    setSaving(true);
    const result = await runCommand(registry, db, user, sameAsYesterday, { character });
    setSaving(false);
    if (!result.ok) return toast({ text: result.message, error: true });
    onChanged();
    onClose();
    toast({ text: sameAsTodayToast(counted(view.sameAsToday.would)), onUndo: () => void undoTo(result.value.before) });
  }

  const shown = open ? choiceOf(open.spell, open.level) : null;
  const described = shown ? facts.describe(shown) : null;

  return (
    <MemoriseSheet
      view={view}
      nameOf={nameOf}
      lineOf={(spell, level, inPack) => facts.lineOf(choiceOf(spell, level, inPack))}
      reversedNameOf={reversedNameOf}
      levelTitle={facts.levelTitle}
      manyOf={facts.manyOf}
      wayOf={wayOf}
      emptyBook={emptyBook}
      firstSpellsOpen={atOnce}
      onMore={more}
      onFewer={fewer}
      onWay={changeWay}
      onOpen={(spell, level) => setOpen({ spell, level })}
      onSameAsToday={() => void sameAsToday()}
      onMemorise={() => void memorise()}
      onRules={rulesSheet ? (topic) => setOver({ kind: 'rules', at: rulesAt(topic) }) : null}
      onBook={() => setOver({ kind: 'book' })}
      onClose={onClose}
    >
      {shown && open && (
        // The spell opened (mm-12), as Prepare opens it: in the book's format, Got it at its foot.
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
      {over?.kind === 'rules' && rulesSheet?.(over.at, () => setOver(null))}
      {over?.kind === 'book' && bookSheet(() => setOver(null))}
      {blocked.sheet}
    </MemoriseSheet>
  );
}
