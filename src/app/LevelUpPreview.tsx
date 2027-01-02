// The level-up preview (the level-up loop, LU11, #833; spec docs/specs/level-up-loop.md, "The level-up preview" and
// "The screens", LU11; rulings lu-20 to lu-27; page 75, frames 75-E1, E2, E3, RA and P2, approved 2026-12-08):
// a whole-screen sheet, as Share party XP and Prepare are built. Left: Hit points (dice entry A: the Roll row, then the
// average stepper opening on the average; or the set gain and why), and What changes as a table on a tile, old to new,
// with its source. Right: Abilities and traits as the Player tab's rows, marked New or Changed, each with Read;
// Choices as rows opening creation's pickers (LU8), keeping the pick. The class's level rules are the open book beside the
// ✕. The standard look since #2514 (sheets level-up-…, approved 2026-12-29): red headings, each list on a tile. The foot says
// what is left; Confirm level N stays tappable (hard rule 10): with something left it says what, and when everything is
// made it hands the picks to `onConfirm`, or, with no command to run, says in a pop-up that it comes next.
//   LevelUpSheet: the sheet for one level, from the reader's preview and the pickers' data.
//   LevelUpPreview: the sheet for a character in a campaign's setting, one level after another (story 69). With
//     `taking` (LU12b, #834; lu-25, lu-26, lu-31, lu-32; frame 75-F1) Confirm runs `level.confirm` in one request; its
//     toast's Undo is the player's one undo of the level; a level undone reopens with its earlier picks. The level is
//     the character's next as the preview opens, kept while it is open (it closes if the level moves elsewhere), and
//     Confirm closes back to the notice, so a second level waiting goes through the gate again (review of #1049,
//     Important 1); a trait-list pick goes into its sheet field (#1352); the garb reached goes in the pack (#1329).
// Pop-ups opened from inside keep their own form (CLAUDE.md; #864, #877).
import { useEffect, useMemo, useState } from 'react';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { undoLatest } from '../core/undo.ts';
import { confirmLevel, type LevellingCharacter } from '../modules/characters/levelUpData.ts';
import { diceRange } from '../modules/characters/creationRules.ts';
import { previewFootWords, type LevelUpPreview as Preview, type PreviewAbility, type PreviewChoice } from '../modules/characters/levelUpPreview.ts';
import { levelRolled } from '../modules/characters/levelRoll.ts';
import { classEntry, raceEntry } from '../modules/characters/listEntries.ts';
import { hpAverageLine, hpFromRoll, hpWorkedLine } from '../modules/characters/whoTheyAre.ts';
import type { CampaignSetting } from '../modules/library/settingInPlay.ts';
import { packAndPage } from '../modules/library/sourceTitles.ts';
import { entryByRef, idsOfRef } from '../modules/library/stack.ts';
import type { FieldDefinition } from '../modules/characters/fields.ts';
import { layoutHints, traitListsOf, traitSteps } from '../modules/characters/traitLists.ts';
import { useBlockedSheet } from '../ui/BlockedSheet.tsx';
import { AverageStepper, EntryPanel } from '../ui/creation.tsx';
import { Dialog, SheetScope } from '../ui/Dialog.tsx';
import { DiceWords } from '../ui/dice.tsx';
import { ListRow, RowList } from '../ui/parts.tsx';
import { Embers } from '../ui/Embers.tsx';
import { RuleBookButton } from '../ui/RuleBookButton.tsx';
import { SectionHeading } from '../ui/SectionHeading.tsx';
import { useToast } from '../ui/ToastHost.tsx';
import { useRefusal } from '../ui/refusal.tsx';
import { LevelUpChallenge, NO_LEVEL_PICKS } from './LevelUpChallenge.tsx';
import { loadLevelTaking, NO_TAKING, type LevelTaking } from '../modules/characters/levelTaking.ts';
import { heldTraits, hpChangeWords, hpGainOf, languageField, levelConfirmOf, levelGains, levelToastGains, levelToastWords, picksOfRecord, sendWithGarb, traitFields } from './levelUpConfirm.ts';
import { campaignChoices } from './weaponSetup.ts';
import { HpRollRow } from './HpRollRow.tsx';
import { registry } from './services.ts';
import { whyNotUndone } from './undoWords.ts';
import { useWornGear } from './EquipWarning.tsx';
import { ChoicePicker, levelUpFor, offeredSpells, type LevelUpCharacter, type LevelUpPickers, type LevelUpPicks } from './levelUpPickers.tsx';
import { useSpellListPick, type SpellListBy } from './SpellListPick.tsx';
import { ChoiceRows, languagePicked, madeWords, ReadAbility, waitsForList, WhatChanges } from './levelUpPreviewParts.tsx';
import './LevelUpPreview.css';

export type { LevelUpCharacter, LevelUpPicks, LevelUpPickers } from './levelUpPickers.tsx';

/** What Confirm says once everything is made where no command can run (the gallery; hard rule 10: tappable, says why). */
export const CONFIRM_LATER = { title: 'Confirm comes next', why: 'Taking the level from here is on its way. Your picks are made; until then the level waits here, and nothing is lost.' };

const NOTHING_WORN: readonly [] = [];

/** The sheet for one level (75-E1 to E3, P2). `preview` (the gallery's): drawn in place. */
export function LevelUpSheet({
  name,
  preview,
  pickers,
  initial,
  sourceOf,
  onRules,
  onKindred,
  onConfirm,
  listBy = null,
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
  /** The open book beside the ✕, your class's level rules (lu-21): the class's entry; left out, no book. */
  onRules?: () => void;
  /** The open book beside the ✕ of a growth: the kindred's entry (#2569); left out, no book. */
  onKindred?: () => void;
  /**
   * Confirm with every choice made: hands the picks on, with each choice's words as made (LU12b). Left out, Confirm
   * says it comes next. A refusal it answers with (the database's reason) is said in the pop-up from Confirm (92-8).
   */
  onConfirm?: (picks: LevelUpPicks, made: readonly (string | null)[], foot: { rollLeft: boolean; choicesLeft: number }) => void | Promise<string | null>;
  /** Who may pick a missing spell list from here (#2575). */
  listBy?: SpellListBy | null;
  onClose: () => void;
  drawn?: boolean;
}) {
  // A limit the stepper meets says why from the tapped − or + (92-8), as creation's does.
  const { tip, refuse, failed } = useRefusal();
  const blocked = useBlockedSheet();
  const [picks, setPicks] = useState<LevelUpPicks>(() => initial ?? NO_LEVEL_PICKS(preview));
  const [reading, setReading] = useState<PreviewAbility | null>(null);
  const [picking, setPicking] = useState<PreviewChoice | null>(null);
  const listPick = useSpellListPick(listBy, pickers.listFirst?.owed ?? null, blocked.explain);
  const spellName = (id: string) => [...(pickers.spellPlan?.learned.flatMap((g) => g.options) ?? []), ...(pickers.cantripPlan?.cantrips?.options ?? [])].find((o) => o.id === id)?.name ?? id;
  const { to, hp } = preview;
  const made = preview.choices.map((c) => (waitsForList(c, pickers) ? null : madeWords(c, picks, pickers, spellName)));
  const choicesLeft = made.filter((m) => m === null).length;
  const rollLeft = hp.kind === 'roll' && (!picks.hp.touched || hpFromRoll(picks.hp.text, hp.rule) === null);
  const say = previewFootWords({ rollLeft, choicesLeft });
  const ready = !rollLeft && choicesLeft === 0;
  const source = sourceOf(preview.source);

  const setHp = (text: string) => setPicks((p) => ({ ...p, hp: { text, touched: true } }));
  const gained = hp.kind === 'roll' ? (hpFromRoll(picks.hp.text, hp.rule) ?? null) : null;
  const hpLine = (before: number | null, after: number | null) => (before === null || after === null ? null : `Hit points ${before} → ${after}`);

  const rolledLine = hp.kind === 'roll' ? hpLine(hp.before, hp.before === null ? null : hp.before + (gained ?? hpFromRoll(String(hp.average), hp.rule) ?? 0)) : null;
  const hitPoints =
    hp.kind === 'roll' ? (
      <>
        <HpRollRow rule={hp.rule} />
        <div className="level-up__roll">
          <AverageStepper
            id={`level-up-hp-${to}`}
            label="Hit points rolled"
            text={picks.hp.text}
            touched={picks.hp.touched}
            caption={hpWorkedLine(picks.hp.text, hp.rule)}
            untouchedLine={hpAverageLine(hp.average, hp.rule)}
            onChange={setHp}
            onStep={(by) => {
              const range = diceRange(hp.rule.dice) ?? { min: 1, max: 999 };
              const now = /^\s*\d+\s*$/.test(picks.hp.text) ? Number(picks.hp.text.trim()) : hp.average;
              const next = now + by;
              if (next < range.min || next > range.max) return refuse(`${hp.rule.dice} gives ${range.min}–${range.max}.`);
              setHp(String(next));
            }}
          />
        </div>
        {rolledLine && <p className="level-up__quiet">{rolledLine}</p>}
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
      <LevelUpChallenge words={preview.challenge} level={to} />
      <section className="level-up__group" aria-labelledby={`level-up-hp-head-${to}`}>
        <SectionHeading level={3} id={`level-up-hp-head-${to}`}>
          Hit points
        </SectionHeading>
        <div className="tile-surface level-up__tile">{hitPoints}</div>
      </section>
      <WhatChanges changes={preview.changes} to={to} source={source} />
    </div>
  );

  const abilityRow = (a: PreviewAbility) => {
    const usesWords = a.uses ? `${a.uses.count} of ${a.uses.count}${a.uses.per ? `, back each ${a.uses.per}` : ''}` : '';
    const sub = a.sub || [usesWords, a.note].filter(Boolean).join('. ');
    return (
      <ListRow
        key={a.key}
        title={
          <span>
            {a.name} <span className="level-up__tag">{a.tag}</span>
          </span>
        }
        // At the row's right where it fits, else on a line of its own under the words (#2514); each roll with its die.
        value={a.change ? <DiceWords>{a.change}</DiceWords> : undefined}
        sub={
          a.uses && !a.sub ? (
            <>
              <Embers left={a.uses.count} spent={0} kind="plain" /> {sub}
            </>
          ) : (
            sub
          )
        }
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
        <SectionHeading level={3} id={`level-up-abilities-${to}`}>
          Abilities and traits
        </SectionHeading>
        {preview.abilities.length > 0 ? <RowList tile>{preview.abilities.map(abilityRow)}</RowList> : <p className="reading">{`Nothing new at level ${to}.`}</p>}
      </section>
      <section className="level-up__group" aria-labelledby={`level-up-choices-${to}`}>
        <SectionHeading level={3} id={`level-up-choices-${to}`}>
          Choices <span className="level-up__say">{preview.choices.length === 0 ? 'none at this level' : `${preview.choices.length - choicesLeft} of ${preview.choices.length} made`}</span>
        </SectionHeading>
        <ChoiceRows {...{ preview, made, picks, pickers, mayPickList: listPick.may }} onOpen={(c) => (waitsForList(c, pickers) ? listPick.tap() : setPicking(c))} />
      </section>
    </div>
  );

  // Confirm's refusals (what is left, the database's, no command yet) are said from Confirm itself (92-8; #1406).
  const confirm = async (button: Element) => {
    if (!ready) return blocked.explain('Not ready yet', `${say}. Every choice is made before the level is taken. Close this to come back later: level ${to} keeps waiting.`, button);
    if (!onConfirm) return blocked.explain(CONFIRM_LATER.title, CONFIRM_LATER.why, button);
    const refused = await onConfirm(picks, made, { rollLeft, choicesLeft });
    if (refused) failed(refused, button);
  };

  return (
    <Dialog label={`${name} reaches level ${to}`} full onClose={onClose} preview={drawn} headAction={onRules && <RuleBookButton label="Your class’s level rules" onOpen={onRules} />}>
      <div className="level-up">
        <div className="level-up__cols">
          {left}
          {right}
        </div>
        <div className="level-up__foot">
          <span className="level-up__foot-say">{say}</span>
          <button type="button" className="button-primary" onClick={(event) => void confirm(event.currentTarget)}>
            {`Confirm level ${to}`}
          </button>
        </div>
      </div>
      {/* Pop-ups opened from the sheet keep their own form (CLAUDE.md; #864, #877). */}
      <SheetScope.Provider value={false}>
        {blocked.sheet}
        {tip}
        {listPick.popUp}
        {reading && <ReadAbility ability={reading} source={reading.from === 'garb' || reading.from === 'power' ? null : source} onClose={() => setReading(null)} />}
        {picking && (
          <ChoicePicker
            choice={picking}
            level={to}
            picks={picks}
            pickers={pickers}
            rules={picking.kind === 'growth' ? onKindred && <RuleBookButton label="Your kindred’s rules" onOpen={onKindred} /> : onRules && <RuleBookButton label="Your class’s level rules" onOpen={onRules} />}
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

/**
 * The preview for a character. With `taking`: the character's next level as it opens (closing if it moves); Confirm takes it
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
    /** Every need of the level's gate is met (`LevelGateRead.ready`); the command refuses otherwise (lu-25). */
    needsMet: boolean;
    /** Told the level taken once Confirm has run, and null when its toast's Undo is tapped (the notice holds it meanwhile). */
    onTaken?: (level: number | null) => void;
    listBy?: SpellListBy;
  };
  onConfirm?: (level: number, picks: LevelUpPicks) => void;
  onClose: () => void;
}) {
  // The gallery's place in its list of levels; with `taking` the level is the character's own next.
  const [step, setStep] = useState(0);
  // With `taking`, the level is pinned as the preview opens (review of #1049 delta, nit 1).
  const [pinned] = useState(character.level + 1);
  const moved = !!taking && character.level + 1 !== pinned;
  const [rules, setRules] = useState<'class' | 'kindred' | null>(null);
  // The trainings allowed and the undone records (lu-31), read once as the preview opens; until then, none.
  const [read, setRead] = useState<LevelTaking | null>(taking ? null : NO_TAKING);
  const toast = useToast();
  const { db, fieldDefs } = taking ?? {};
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
  // The character's level moved while open (taken on another device, or undone): close, back to the notice.
  useEffect(() => {
    if (moved) onClose();
  }, [moved, onClose]);
  const to = taking ? pinned : levels[step];
  // The armour class that changes (#2641) is the sheet's own, with what the character wears; the gallery's wears nothing.
  const wornNow = useWornGear(taking?.db as Db, taking?.who.campaignId ?? '', actorId ?? '', 0, setting);
  const worn = taking ? wornNow : NOTHING_WORN;
  const built = useMemo(() => (to === undefined ? null : levelUpFor(setting, character, to, fieldDefs, worn)), [setting, character, to, fieldDefs, worn]);
  if (!built || to === undefined || !read || moved) return null;
  const steps = traitSteps([...(taking?.fieldDefs ?? [])], traitListsOf(setting.all), { layout: layoutHints(setting.all), raceId: idsOfRef(setting.all, 'race', character.raceRef), choices: campaignChoices(setting) });
  const earlier = read.undoneFor(to);
  const next = () => (step + 1 < levels.length ? setStep(step + 1) : onClose());
  // Confirm (lu-26): one writing request (`sendWithGarb`); the sheet closes, so its toast with Undo stays (lu-32; 92-9; #1406), and an Undo
  // refused later keeps its error toast (92-10). Refused, the sheet stays and the reason goes to Confirm's pop-up.
  const take = taking
    ? async (picks: LevelUpPicks, made: readonly (string | null)[], foot: { rollLeft: boolean; choicesLeft: number }) => {
        const preview = built.preview;
        const gains = levelGains(preview, made);
        const tongues = (taking.fieldDefs ?? []).find((f) => f.key.toLowerCase() === 'languages' && !f.hidden)?.key;
        const figures = { ...traitFields(steps, character.fields, picks.traits), ...languageField(tongues, character.fields, languagePicked(picks, built.pickers)) };
        const rolled = built.pickers.roll ? levelRolled(built.pickers.roll, picks.roll ?? []).spells : [];
        const done = await sendWithGarb(preview, setting.items ?? [], (garb) =>
          runCommand(registry, taking.db, taking.user, confirmLevel, levelConfirmOf({ who: taking.who, preview, picks, gains, trainingId: read.trainingFor(to)?.id ?? null, figures, garb, rolled, book: character.spellBook, left: { ...foot, needsMet: taking.needsMet } })),
        );
        // Refused (lu-25): the sheet stays, and the reason is said from Confirm (92-8; #1406).
        if (!done.ok) return done.message;
        taking.onTaken?.(to);
        const before = preview.hp.kind === 'none' ? null : preview.hp.before;
        const words = levelToastWords(character.name, to, hpChangeWords(before, hpGainOf(preview, picks).gain), levelToastGains(preview, made));
        toast({
          text: words,
          onUndo: () => {
            taking.onTaken?.(null);
            void undoLatest(registry, taking.db, taking.user, taking.who.campaignId, confirmLevel.name, done.target ?? null).then((undone) => {
              const why = whyNotUndone(undone);
              if (why) toast({ text: why, error: true });
            });
          },
        });
        // Back to the notice: the next level, if one waits, goes through its gate there (Important 1).
        onClose();
        return null;
      }
    : null;
  const klassPack = entryByRef(setting.all, 'class', character.classRef)?.packId;
  const packName = klassPack ? (setting.packs.find((p) => p.packId === klassPack)?.shortName ?? setting.packs.find((p) => p.packId === klassPack)?.name ?? '') : '';
  const sourceOf = (source: string | null) => (source ? (packName ? packAndPage(packName, source) : source) : null);
  const entry = rules === 'class' ? classEntry(built.entryCtx, character.classRef) : rules ? raceEntry(built.entryCtx, character.raceRef) : null;
  const pickers = { ...built.pickers, traitHeld: heldTraits(steps, character.fields) };
  return (
    <>
      <LevelUpSheet
        key={to}
        name={character.name}
        preview={built.preview}
        pickers={pickers}
        {...(earlier ? { initial: picksOfRecord(earlier, built.preview, offeredSpells(pickers)) } : {})}
        sourceOf={sourceOf}
        listBy={taking?.listBy ?? null}
        {...(character.classRef ? { onRules: () => setRules('class') } : {})}
        {...(character.raceRef ? { onKindred: () => setRules('kindred') } : {})}
        {...(take
          ? { onConfirm: (picks: LevelUpPicks, made: readonly (string | null)[], foot: { rollLeft: boolean; choicesLeft: number }) => take(picks, made, foot) }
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
          <EntryPanel name={entry.name} meta={entry.meta} lead={entry.lead} description={entry.description} headings={entry.headings} onClose={() => setRules(null)} asSheet />
        </SheetScope.Provider>
      )}
    </>
  );
}
