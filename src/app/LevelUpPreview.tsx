// The level-up preview (the level-up loop, LU11, #833; spec docs/specs/level-up-loop.md, "The level-up preview" and
// "The screens", LU11; rulings lu-20 to lu-27; page 75, frames 75-E1, E2, E3, RA and P2, approved 2026-12-08):
// a whole-screen sheet, as Share party XP and Prepare are built. Left: Hit points (dice entry A: the Roll row, then the
// average stepper opening on the average and saying so; or the set gain and why), and What changes as a book table, old
// to new, with its source. Right: Abilities and traits as the Player tab's rows, marked New or Changed, each with Read;
// Choices as rows opening creation's pickers (LU8), keeping the pick; "Read your class's level rules ›". The foot says
// what is left; Confirm level N stays tappable (hard rule 10): with something left it says what, and when everything is
// made it hands the picks to `onConfirm`, or, with no command to run, says in a pop-up that it comes next.
//   LevelUpSheet: the sheet for one level, from the reader's preview and the pickers' data.
//   LevelUpPreview: the sheet for a character in a campaign's setting, one level after another (story 69). With
//     `taking` (LU12b, #834; lu-25, lu-26, lu-31, lu-32; frame 75-F1) Confirm runs `level.confirm` in one request; its
//     toast's Undo is the player's one undo of the level; a level undone reopens with its earlier picks. The level is
//     the character's next, read from the character, and Confirm closes back to the notice, so a second level waiting
//     goes through the gate again (review of #1049, Important 1); a trait-list pick goes into its sheet field (#1352).
// Pop-ups opened from inside keep their own form (CLAUDE.md; #864, #877).
import { useEffect, useMemo, useState } from 'react';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { undoLatest } from '../core/undo.ts';
import { confirmLevel, type LevellingCharacter } from '../modules/characters/levelUpData.ts';
import { diceRange } from '../modules/characters/creationRules.ts';
import { previewFootWords, type LevelUpPreview as Preview, type PreviewAbility, type PreviewChoice } from '../modules/characters/levelUpPreview.ts';
import { classEntry } from '../modules/characters/listEntries.ts';
import { traitPickName } from '../modules/characters/traitLists.ts';
import { hpAskLine, hpAverageLine, hpFromRoll, hpWorkedLine } from '../modules/characters/whoTheyAre.ts';
import type { CampaignSetting } from '../modules/library/settingInPlay.ts';
import { packAndPage } from '../modules/library/sourceTitles.ts';
import { entryByRef, idsOfRef } from '../modules/library/stack.ts';
import type { FieldDefinition } from '../modules/characters/fields.ts';
import { layoutHints, traitListsOf, traitSteps } from '../modules/characters/traitLists.ts';
import { useBlockedSheet } from '../ui/BlockedSheet.tsx';
import { AVERAGE_LINE, AverageStepper, BookTable, EntryPanel } from '../ui/creation.tsx';
import { Dialog, SheetScope } from '../ui/Dialog.tsx';
import { dieOf, RollRow } from '../ui/dice.tsx';
import { ListRow, RowList, SourceLine, UsePips } from '../ui/parts.tsx';
import { useToast } from '../ui/ToastHost.tsx';
import { loadLevelTaking, NO_TAKING, type LevelTaking } from '../modules/characters/levelTaking.ts';
import { hpChangeWords, hpGainOf, levelConfirmOf, levelGains, levelToastWords, picksOfRecord, traitFields } from './levelUpConfirm.ts';
import { campaignChoices } from './weaponSetup.ts';
import { registry } from './services.ts';
import { whyNotUndone } from './undoWords.ts';
import { ChoicePicker, levelUpFor, type LevelUpCharacter, type LevelUpPickers, type LevelUpPicks } from './levelUpPickers.tsx';
import './LevelUpPreview.css';

export type { LevelUpCharacter, LevelUpPicks, LevelUpPickers } from './levelUpPickers.tsx';

/** What Confirm says once everything is made where no command can run (the gallery; hard rule 10: tappable, says why). */
export const CONFIRM_LATER = { title: 'Confirm comes next', why: 'Taking the level from here is on its way. Your picks are made; until then the level waits here, and nothing is lost.' };

const NO_LEVEL_PICKS = (preview: Preview): LevelUpPicks => ({
  hp: { text: preview.hp.kind === 'roll' ? String(preview.hp.average) : '', touched: false },
  traits: {},
  spells: [],
  cantrips: [],
  expertise: null,
});

/** Whether a choice is made, and its words once it is ("Fen knack: Reed-step"). */
function madeWords(choice: PreviewChoice, picks: LevelUpPicks, pickers: LevelUpPickers, names: (id: string) => string): string | null {
  if (choice.kind === 'trait') {
    const list = pickers.traitList(choice.listId);
    const chosen = picks.traits[choice.listId] ?? [];
    return list && chosen.length >= choice.count ? `${choice.name}: ${chosen.map((p) => traitPickName(list, p)).join(', ')}` : null;
  }
  if (choice.kind === 'spell') return picks.spells.length >= choice.count ? `${choice.name}: ${picks.spells.map(names).join(', ')}` : null;
  if (choice.kind === 'known') return picks.cantrips.length >= choice.count ? `${choice.name}: ${picks.cantrips.map(names).join(', ')}` : null;
  return picks.expertise ? `${choice.name}: ${choice.count === 1 ? '1 point' : `${choice.count} points`} spent` : null;
}

/** The sheet for one level (75-E1 to E3, P2). `preview` (the gallery's): drawn in place. */
export function LevelUpSheet({
  name,
  preview,
  pickers,
  initial,
  sourceOf,
  onRules,
  onConfirm,
  onClose,
  drawn = false,
}: {
  name: string;
  preview: Preview;
  pickers: LevelUpPickers;
  /** The picks to open with (Undo reopens the preview with the earlier picks, lu-31); left out, none. */
  initial?: LevelUpPicks;
  /** A source ("p. 20") as its pack and page ("Fen sample, p. 20"); null when it can't say. */
  sourceOf: (source: string | null) => string | null;
  /** "Read your class's level rules ›" (lu-21): the class's entry; left out, no link. */
  onRules?: () => void;
  /**
   * Confirm with every choice made: hands the picks on, with each choice's words as made (LU12b). Left out, Confirm
   * says it comes next.
   */
  onConfirm?: (picks: LevelUpPicks, made: readonly (string | null)[]) => void;
  onClose: () => void;
  drawn?: boolean;
}) {
  const toast = useToast();
  const blocked = useBlockedSheet();
  const [picks, setPicks] = useState<LevelUpPicks>(() => initial ?? NO_LEVEL_PICKS(preview));
  const [reading, setReading] = useState<PreviewAbility | null>(null);
  const [picking, setPicking] = useState<PreviewChoice | null>(null);
  const spellName = (id: string) => [...(pickers.spellPlan?.learned.flatMap((g) => g.options) ?? []), ...(pickers.cantripPlan?.cantrips?.options ?? [])].find((o) => o.id === id)?.name ?? id;
  const { to, hp } = preview;
  const made = preview.choices.map((c) => madeWords(c, picks, pickers, spellName));
  const choicesLeft = made.filter((m) => m === null).length;
  const rollLeft = hp.kind === 'roll' && (!picks.hp.touched || hpFromRoll(picks.hp.text, hp.rule) === null);
  const say = previewFootWords({ rollLeft, choicesLeft });
  const ready = !rollLeft && choicesLeft === 0;
  const source = sourceOf(preview.source);

  const setHp = (text: string) => setPicks((p) => ({ ...p, hp: { text, touched: true } }));
  const gained = hp.kind === 'roll' ? (hpFromRoll(picks.hp.text, hp.rule) ?? null) : null;
  const hpLine = (before: number | null, after: number | null) => (before === null || after === null ? null : `Hit points ${before} → ${after}`);

  const hitPoints =
    hp.kind === 'roll' ? (
      <>
        <RollRow die={dieOf(hp.rule.dice)}>{hpAskLine(hp.rule)}</RollRow>
        <div className="level-up__roll">
          <AverageStepper
            id={`level-up-hp-${to}`}
            label="Hit points rolled"
            text={picks.hp.text}
            touched={picks.hp.touched}
            caption={hpWorkedLine(picks.hp.text, hp.rule)}
            untouchedLine={[`${AVERAGE_LINE}. Type what you rolled.`, hpAverageLine(hp.average, hp.rule)].filter(Boolean).join(' ')}
            onChange={setHp}
            onStep={(by) => {
              const range = diceRange(hp.rule.dice) ?? { min: 1, max: 999 };
              const now = /^\s*\d+\s*$/.test(picks.hp.text) ? Number(picks.hp.text.trim()) : hp.average;
              const next = now + by;
              if (next < range.min || next > range.max) return toast({ text: `${hp.rule.dice} gives ${range.min}–${range.max}.` });
              setHp(String(next));
            }}
          />
        </div>
        {hpLine(hp.before, hp.before === null ? null : hp.before + (gained ?? hpFromRoll(String(hp.average), hp.rule) ?? 0)) && (
          <p className="level-up__quiet">{hpLine(hp.before, hp.before === null ? null : hp.before + (gained ?? hpFromRoll(String(hp.average), hp.rule) ?? 0))}</p>
        )}
      </>
    ) : hp.kind === 'set' ? (
      <p className="reading level-up__set">
        {`+${hp.gain} ${hp.gain === 1 ? 'hit point' : 'hit points'}, no roll: from level ${hp.fromLevel} your class gains a set number.`}
        {hpLine(hp.before, hp.after) ? ` ${hpLine(hp.before, hp.after)}` : ''}
      </p>
    ) : (
      <p className="reading level-up__set">Your class names no hit die: your GM gives the hit points for this level.</p>
    );

  const left = (
    <div className="level-up__col">
      <section className="level-up__group" aria-labelledby={`level-up-hp-head-${to}`}>
        <h3 id={`level-up-hp-head-${to}`} className="level-up__heading">
          Hit points
        </h3>
        {hitPoints}
      </section>
      <section className="level-up__group" aria-label={`What changes at level ${to}`}>
        {preview.changes.length > 0 ? (
          <BookTable title={`What changes at level ${to}`} head={['What', 'Now', `Level ${to}`]} rows={preview.changes.map((c) => [c.what, c.now, c.then])} wordsColumn={0} titleStart />
        ) : (
          <p className="reading">{`No figure on your sheet changes at level ${to}.`}</p>
        )}
        {source && <SourceLine>From your setting: {source}</SourceLine>}
      </section>
    </div>
  );

  const abilityRow = (a: PreviewAbility) => {
    const usesWords = a.uses ? `${a.uses.count} of ${a.uses.count}${a.uses.per ? `, back each ${a.uses.per}` : ''}` : '';
    const sub = a.sub || [usesWords, a.note].filter(Boolean).join('. ');
    return (
      <ListRow
        key={a.key}
        title={
          <>
            {a.name} <span className="level-up__tag">{a.tag}</span>
          </>
        }
        sub={
          a.uses && !a.sub ? (
            <>
              <UsePips uses={a.uses.count} spent={0} ink /> {sub}
            </>
          ) : (
            sub
          )
        }
        {...(a.change ? { value: a.change } : {})}
        onOpen={() => setReading(a)}
        openLabel={`${a.name}, ${a.tag.toLowerCase()}${a.change ? `, ${a.change}` : ''}`}
        action="Read"
        actionLabel={`Read ${a.name}`}
        onAction={() => setReading(a)}
      />
    );
  };

  const right = (
    <div className="level-up__col">
      <section className="level-up__group" aria-labelledby={`level-up-abilities-${to}`}>
        <h3 id={`level-up-abilities-${to}`} className="level-up__heading">
          Abilities and traits
        </h3>
        {preview.abilities.length > 0 ? <RowList>{preview.abilities.map(abilityRow)}</RowList> : <p className="reading">{`Nothing new at level ${to}.`}</p>}
      </section>
      <section className="level-up__group" aria-labelledby={`level-up-choices-${to}`}>
        <h3 id={`level-up-choices-${to}`} className="level-up__heading">
          Choices <span className="level-up__say">{preview.choices.length === 0 ? 'none at this level' : `${preview.choices.length - choicesLeft} of ${preview.choices.length} made`}</span>
        </h3>
        {preview.choices.length > 0 ? (
          <RowList>
            {preview.choices.map((c, i) => (
              <ListRow key={c.key} title={made[i] ?? c.name} sub={made[i] ? undefined : c.sub} value={made[i] ? 'Change' : 'Choose'} onOpen={() => setPicking(c)} openLabel={`${made[i] ?? c.name}, ${made[i] ? 'change' : 'choose'}`} />
            ))}
          </RowList>
        ) : (
          <p className="reading level-up__quiet">{`Nothing to choose at level ${to}.`}</p>
        )}
        {onRules && (
          <button type="button" className="button-quiet level-up__rules" onClick={onRules}>
            Read your class’s level rules ›
          </button>
        )}
      </section>
    </div>
  );

  const confirm = () => {
    if (!ready) return blocked.explain('Not ready yet', `${say}. Every choice is made before the level is taken. Close this to come back later: level ${to} keeps waiting.`);
    if (onConfirm) return onConfirm(picks, made);
    blocked.explain(CONFIRM_LATER.title, CONFIRM_LATER.why);
  };

  return (
    <Dialog label={`${name} reaches level ${to}`} full onClose={onClose} preview={drawn}>
      <div className="level-up">
        <div className="level-up__cols">
          {left}
          {right}
        </div>
        <div className="level-up__foot">
          <span className="level-up__foot-say">{say}</span>
          <button type="button" className="button-primary" onClick={confirm}>
            {`Confirm level ${to}`}
          </button>
        </div>
      </div>
      {/* Pop-ups opened from the sheet keep their own form (CLAUDE.md; #864, #877). */}
      <SheetScope.Provider value={false}>
        {blocked.sheet}
        {reading && <ReadAbility ability={reading} source={reading.from === 'garb' ? null : source} onClose={() => setReading(null)} />}
        {picking && (
          <ChoicePicker
            choice={picking}
            level={to}
            picks={picks}
            pickers={pickers}
            onPicks={(next) => {
              setPicks(next);
              setPicking(null);
            }}
            onClose={() => setPicking(null)}
          />
        )}
      </SheetScope.Provider>
    </Dialog>
  );
}

/** Read on an ability (75-E1): its words, its uses, its source; a garb tier's words and that it goes into the pack. */
function ReadAbility({ ability, source, onClose }: { ability: PreviewAbility; source: string | null; onClose: () => void }) {
  return (
    <Dialog label={ability.name} bookHeading reading onClose={onClose}>
      {ability.from === 'garb' ? <p className="reading">{ability.sub}.</p> : null}
      {ability.note ? <p className="reading">{ability.note}</p> : <p className="reading level-up__quiet">Your setting doesn't describe this ability.</p>}
      {ability.change && <p className="reading">{`From this level: ${ability.change}.`}</p>}
      {ability.uses && <p className="reading">{`${ability.uses.count === 1 ? '1 use' : `${ability.uses.count} uses`}${ability.uses.per ? `, back each ${ability.uses.per}.` : '. Your GM says when they come back.'}`}</p>}
      {source && <SourceLine>From your setting: {source}</SourceLine>}
    </Dialog>
  );
}

/**
 * The preview for a character. With `taking`: the character's next level, read from the character; Confirm takes it
 * and closes, back to the notice, whose gate reads the next level afresh once the character has reloaded (a second
 * level behind training waits for it; review of #1049, Important 1). Without (the gallery): one level after another
 * (story 69), each level's picks handed to `onConfirm`. Closing keeps every level waiting (lu-25).
 */
export function LevelUpPreview({
  setting,
  character,
  levels,
  taking,
  onConfirm,
  onClose,
}: {
  setting: CampaignSetting;
  character: LevelUpCharacter;
  /** The levels waiting, in order (`levelsWaiting`). */
  levels: readonly number[];
  /**
   * Who takes the level, and how (LU12b): Confirm runs `level.confirm` and shows its toast with Undo. Left out
   * (the gallery), Confirm hands the picks to `onConfirm`, or says it comes next.
   */
  taking?: {
    db: Db;
    user: CurrentUser;
    who: LevellingCharacter;
    /** The campaign's sheet fields: the one that keeps a trait list gets the level's pick (#1352). Left out, none. */
    fieldDefs?: readonly FieldDefinition[];
  };
  onConfirm?: (level: number, picks: LevelUpPicks) => void;
  onClose: () => void;
}) {
  // The gallery's place in its list of levels; with `taking` the level is the character's own next.
  const [step, setStep] = useState(0);
  const [rules, setRules] = useState(false);
  // The trainings allowed and the undone records (lu-31), read once as the preview opens; until then, none.
  const [read, setRead] = useState<LevelTaking | null>(taking ? null : NO_TAKING);
  const toast = useToast();
  const db = taking?.db;
  const actorId = taking?.who.id;
  useEffect(() => {
    if (!db || !actorId) return;
    let current = true;
    void loadLevelTaking(db, actorId).then(
      (found) => current && setRead(found ?? NO_TAKING),
      () => current && setRead(NO_TAKING),
    );
    return () => {
      current = false;
    };
  }, [db, actorId]);
  const to = taking ? character.level + 1 : levels[step];
  const built = useMemo(() => (to === undefined ? null : levelUpFor(setting, character, to)), [setting, character, to]);
  if (!built || to === undefined || !read) return null;
  const earlier = read.undoneFor(to);
  const next = () => (step + 1 < levels.length ? setStep(step + 1) : onClose());
  // Confirm (lu-26): one request; its toast's Undo is the player's (lu-32). Refused, the sheet stays with the reason.
  const take = taking
    ? async (picks: LevelUpPicks, made: readonly (string | null)[]) => {
        const preview = built.preview;
        const gains = levelGains(preview, made);
        const steps = traitSteps([...(taking.fieldDefs ?? [])], traitListsOf(setting.all), { layout: layoutHints(setting.all), raceId: idsOfRef(setting.all, 'race', character.raceRef), choices: campaignChoices(setting) });
        const figures = traitFields(steps, character.fields, picks.traits);
        const input = levelConfirmOf({ who: taking.who, preview, picks, gains, trainingId: read.trainingFor(to)?.id ?? null, figures });
        const done = await runCommand(registry, taking.db, taking.user, confirmLevel, input);
        if (!done.ok) return toast({ text: done.message, error: true });
        const before = preview.hp.kind === 'none' ? null : preview.hp.before;
        const words = levelToastWords(character.name, to, hpChangeWords(before, hpGainOf(preview, picks).gain), gains.map((g) => g.split(': ').pop() ?? g));
        toast({
          text: words,
          onUndo: () =>
            void undoLatest(registry, taking.db, taking.user, taking.who.campaignId, confirmLevel.name, done.target ?? null).then((undone) => {
              const why = whyNotUndone(undone);
              if (why) toast({ text: why, error: true });
            }),
        });
        // Back to the notice: the next level, if one waits, goes through its gate there (Important 1).
        onClose();
      }
    : null;
  const klassPack = entryByRef(setting.all, 'class', character.classRef)?.packId;
  const packName = klassPack ? (setting.packs.find((p) => p.packId === klassPack)?.shortName ?? setting.packs.find((p) => p.packId === klassPack)?.name ?? '') : '';
  const sourceOf = (source: string | null) => (source ? (packName ? packAndPage(packName, source) : source) : null);
  const entry = rules ? classEntry(built.entryCtx, character.classRef) : null;
  return (
    <>
      <LevelUpSheet
        key={to}
        name={character.name}
        preview={built.preview}
        pickers={built.pickers}
        {...(earlier ? { initial: picksOfRecord(earlier, built.preview) } : {})}
        sourceOf={sourceOf}
        {...(character.classRef ? { onRules: () => setRules(true) } : {})}
        {...(take
          ? { onConfirm: (picks: LevelUpPicks, made: readonly (string | null)[]) => void take(picks, made) }
          : onConfirm
            ? {
                onConfirm: (picks: LevelUpPicks) => {
                  onConfirm(to, picks);
                  next();
                },
              }
            : {})}
        onClose={onClose}
      />
      {entry && (
        <SheetScope.Provider value={false}>
          <EntryPanel name={entry.name} meta={entry.meta} lead={entry.lead} description={entry.description} headings={entry.headings} onClose={() => setRules(false)} backLabel="Got it" asSheet />
        </SheetScope.Provider>
      )}
    </>
  );
}
