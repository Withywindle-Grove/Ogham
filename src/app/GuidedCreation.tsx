// Guided character creation, the first steps, rebuilt on the creation step shell (M5b step 0c, slice 2;
// design/rulings/m5b-0c-creation-rebuild-2026-11-01.md cr-1 … cr-11; docs/05 "Guided creation, rebuilt"; mockups
// creation/00–03): Method (only when the player has a path to choose), Scores (tiles from the dice average), Race and
// Class (pick rows with fit lines, the scores strip, the entry's full rules with Pick / Unpick, the folded "Not open
// to …" group), Adjust scores (the rule's buttons, the bank, Undo per trade; absent without the rule as data). Back
// keeps every value; Next checks and says what's wrong, never disabled. The app never rolls: scores are rolled at
// the table and typed in. What's chosen then fills "Who are they?" (Characters.tsx).
import { packAndPage } from '../modules/library/sourceTitles.ts';
import { tablesOf } from '../modules/expedition/placeRules.ts';
import { readSpread, spreadBlocks } from '../modules/library/spread.ts';
import { SpreadReader } from '../ui/SpreadReader.tsx';
import { entryByRef, stackOrder } from '../modules/library/stack.ts';
import { alphabetical } from '../modules/characters/creationOrder.ts';
import { Fragment, useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { abilityDescription, abilityKeys, abilityNote, cappedLine, classesFor, classKindredId, creationMethods, defaultRace, kindredOf, methodHides, methodsToPick, offeredToKindred, raceAsPlayed, raceScores, raceStep, readScore, withRace, type CappedScore, type CreationMethod, type ScoreLimits, unaskedKindred } from '../modules/characters/creation.ts';
import { adjustmentRule, scoreLimitsOf, scoresRule, startOverTriggered } from '../modules/characters/creationRules.ts';
import {
  adjustLead,
  adjustProblem,
  ASK_GM_NOTE,
  closedClassNote,
  whyNotOpen,
  adjustStepExists,
  adjustTileWords,
  APP_HELP,
  bankOf,
  canLower,
  canRaise,
  classFit,
  classHeadings,
  keptByClass,
  keptLine,
  methodHint,
  methodLeavesOut,
  modifierWords,
  pickProblem,
  primesOf,
  primeXpBands,
  primeXpLine,
  raceHeadings,
  requirementFit,
  scoresProblem,
  secondClassLine,
  specialApprovalOf,
  SPECIAL_NOTE,
  STEP_TITLES,
  thresholdLine,
  tradeableScores,
  tradeChips,
  tradedScores,
  tradesHint,
  withoutChip,
  type Fit,
  type SpecialApproval,
  type Trade,
} from '../modules/characters/creationSteps.ts';
import { APP_WHY, blurbOf, descriptionOf, scoresWhy, stepGuide, stepTitle, type GuideStep } from '../modules/characters/creationGuide.ts';
import { scoreRange } from '../modules/library/fills.ts';
import { entriesInPlay } from '../modules/library/optionGate.ts';
import { namesakeSource } from '../modules/library/namesakes.ts';
import type { ResolvedEntry } from '../modules/library/stack.ts';
import { classLevelTable, classXpTable } from '../modules/characters/startingXp.ts';
import { Dialog } from '../ui/Dialog.tsx';
import { dieOf, RollRow } from '../ui/dice.tsx';
import { forgetKept, keepPicks, type KeptPicks } from './keptCreation.ts';
import { useBackWord, useCreationLeave, useLeaveWord } from '../ui/creation.tsx';
import { Note, WarningLine } from '../ui/parts.tsx';
import { Icon } from '../ui/icons.tsx';
import { AdjustTile, ApprovalFold, BookTable, CreationStep, EntryPanel, PickRow, PrimeXpTable, ScoresStrip, ScoreTile, ScoreTiles, StartOverCallout, TradeChips } from '../ui/creation.tsx';
import { useScreenToast } from '../ui/screenToast.tsx';
import { useRefusal } from '../ui/refusal.tsx';
import { groupChoice, settledChoices, type CampaignSetting } from '../modules/library/settingInPlay.ts';
import { packSaying, stepPage, stepRules, stepWords, type StepSection } from '../modules/library/stepWords.ts';
import { StepRules } from './StepRules.tsx';
import { StepWords } from '../ui/StepWords.tsx';
import { StyledWords } from '../ui/BookMarks.tsx';
import { choiceWords, sectionWords } from './sectionWords.ts';
import { patronWordsOf, patronsWordOf } from '../modules/library/magicTabFields.ts';
import { aOrAn, offeredPatronApproval, patronClosedEntry, patronClosedPickLine, patronEntry, patronFitTo, patronNotOpen, patronRowLine, patronsFor } from '../modules/characters/patrons.ts';
import { useCreationSplit } from './useWide.ts';

export interface GuidedChoice {
  method: string | null;
  race: ResolvedEntry | null;
  klass: ResolvedEntry;
  /** As rolled at the table. */
  rolled: Record<string, number>;
  /** After the race's changes and the player's trades. */
  scores: Record<string, number>;
  /** Kept for older records; the rebuilt steps never ask it. */
  reason?: string;
  /** Picks whose requirement isn't met (ruled 2026-11-02): kept on the creation record for the GM's approval view. */
  special?: SpecialApproval[];
  /**
   * The scores left at the dice average, never touched (final drafts A5, slice B): the review and the GM's card say
   * "the average, not rolled". A flag per score, never a comparison of values.
   */
  scoresAverage?: string[];
  /**
   * The patron picked on the Patron step (the #636 rework, pt-10, 2026-11-12): for a class a patron in play names;
   * null for none (a class with none, or not picked yet). Absent on older records.
   */
  patron?: { id: string; name: string } | null;
  /** The patron put off with Decide later (the lead's ruling A, 2026-11-11): "patron" goes on the To finish list. */
  patronLater?: boolean;
}

export type GuidedStep = 'method' | 'scores' | 'race' | 'class' | 'patron' | 'adjust';
type Step = GuidedStep;

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

/** The creation methods the player picks among (one or none means no method step). */
function methodsOf(setting: CampaignSetting): CreationMethod[] {
  // The creation-method group's winner (one choice per ruleKey group, 07), not the first pack found.
  const winner = groupChoice(setting, 'creation-method');
  const methods = creationMethods(
    setting.all.filter((e) => e.kind === 'option' && (!winner || (e.packEntryId === winner.optionId && e.packId === winner.packId))),
    (optionId) => (winner && optionId === winner.optionId ? winner.choiceId : settledChoices(setting)[optionId]),
  );
  return methodsToPick(methods);
}

/** Whether the method this character was made by asks for a kindred: without the step, the review offers no Change of it (#2636). */
export function kindredAsked(setting: CampaignSetting, methodId: string | null): boolean {
  const picks = methodsOf(setting);
  const method = picks.find((m) => m.id === methodId) ?? (picks.length === 1 ? picks[0]! : null);
  return raceStep(method, entriesInPlay(setting.all).filter((e) => e.kind === 'race')) !== 'none';
}

/**
 * How many steps guided creation's first part has for this character: the method only when there's a choice, the
 * scores, the race only when the method asks for one, the class, and Adjust scores only when it showed for this
 * character: the setting has the trade as data and the class and scores leave a trade to make (cr-3, cr-11). Counting
 * Adjust from the rule alone numbered the steps after it past one that never showed (gate walk 2026-11-05).
 */
export function guidedStepCount(setting: CampaignSetting, choice: GuidedChoice | null, alignmentNames: readonly string[] = []): number {
  const picks = methodsOf(setting);
  const method = picks.find((m) => m.id === choice?.method) ?? (picks.length === 1 ? picks[0]! : null);
  const races = entriesInPlay(setting.all).filter((e) => e.kind === 'race');
  const mode = raceStep(method, races, defaultRace(setting.rulesSets, races) !== null);
  return (picks.length > 1 ? 1 : 0) + 1 + (mode === 'none' ? 0 : 1) + 1 + (choice && patronStepShown(setting, choice.klass.packEntryId, alignmentNames) ? 1 : 0) + (adjustShown(setting, choice) ? 1 : 0);
}

/** The class's alignment limit crossed with its patrons (fix-patron-class-alignment), with the campaign's alignment names (Who they are's rows). */
export const patronFitOf = (setting: CampaignSetting, classId: string, alignmentNames: readonly string[] = []) =>
  patronFitTo(entryByRef(setting.all, 'class', classId)?.data, alignmentNames);

/**
 * The patrons a class is offered (pt-10): those in play whose followers name it, with their pack when two share a name,
 * each with how it sits with the class's alignment limit (fix-patron-class-alignment: ok, soft or closed).
 */
export const patronsOffered = (setting: CampaignSetting, classId: string, alignmentNames: readonly string[] = []) =>
  patronsFor(setting.all.filter((e) => e.kind === 'patron'), classId, setting.packs, patronFitOf(setting, classId, alignmentNames));

/**
 * Whether the Patron step shows for a class (pt-10, mockup creation/final/14-08): straight after Class, only when a
 * patron in play names the class among its followers and the class may follow it (one its alignment limit closes
 * doesn't count: fix-patron-class-alignment). Without one (a class no patron names, every patron's option off, or every
 * patron closed to it) there is no step, no count for it and nothing marking its absence.
 */
export const patronStepShown = (setting: CampaignSetting, classId: string, alignmentNames: readonly string[] = []): boolean => patronsOffered(setting, classId, alignmentNames).some((o) => o.fit !== 'closed');

/** "A Marsh Chaplain follows a patron." (14-05): the class's own name, with a or an. */
export const aClass = (name: string) => `${/^[aeiou]/i.test(name.trim()) ? 'An' : 'A'} ${name.trim()}`;

/**
 * Whether the Adjust scores step counts for this choice (cr-3): the rule as data, and a trade the class and the scores
 * (as rolled, with the kindred's changes) leave open. Before the class is picked it may show, so it counts.
 */
export function adjustShown(setting: CampaignSetting, choice: GuidedChoice | null): boolean {
  const rule = adjustmentRule(setting.rulesSets);
  if (!rule) return false;
  if (!choice) return true;
  return adjustStepExists(rule, choice.klass, abilityKeys(setting.rulesSets), withRace(choice.rolled, raceAsPlayed(choice.race, choice.klass), scoreLimitsOf(setting.rulesSets)), (key) => key);
}

/** The chosen choice of an option, as the campaign set it (else the option's default). */
const optionChoice = (setting: CampaignSetting, optionId: string): string | undefined => settledChoices(setting)[optionId];

/**
 * Whether a rule gated by an option applies (a start-over or re-roll rule's `option`, read from the pack): on unless
 * the campaign's choice (else the default) is off, no or false; an option the campaign doesn't have counts as on.
 */
export function optionOn(setting: CampaignSetting, optionId: string): boolean {
  return !['off', 'no', 'false'].includes(String(optionChoice(setting, optionId) ?? 'on').toLowerCase());
}

/** Whether an optional rule the pack marks `severalClasses` is on in this campaign (lrs-7). */
const severalClassesOn = (setting: CampaignSetting): boolean =>
  setting.all.some((e) => e.kind === 'option' && e.data.severalClasses === true && optionChoice(setting, e.packEntryId) !== undefined && optionOn(setting, e.packEntryId));

export function GuidedCreation({
  setting,
  labels,
  names,
  onDone,
  onBack,
  backOnFirst = false,
  keep,
  kept,
  reviewBack = false,
  resume,
  stepsAfter = 0,
  stepsAfterFor,
  finishOnPick = true,
  alignmentNames = [],
}: {
  setting: CampaignSetting;
  /**
   * The names of the alignment rows Who they are offers (the campaign's alignment field, else the setting's list): the
   * Patron step crosses each patron's followers with the class's alignment limit against them (fix-patron-class-alignment).
   */
  alignmentNames?: readonly string[];
  /** A friendly name for an ability key (from the campaign's fields), when there is one. */
  labels: (key: string) => string | undefined;
  /** An ability's full name (cw-11: shown on the Scores step), when there is one; else the short name. */
  names?: (key: string) => string | undefined;
  /**
   * `picked`: the class's Pick ended these steps (ct-1, Pick → Next); the caller says so with Undo, which puts back
   * `before`, the choice as that Pick found it (null: no class was held).
   */
  onDone: (choice: GuidedChoice, picked?: { before: GuidedChoice | null }) => void;
  onBack: () => void;
  /** Back in the foot on the first of these steps too (a redo from the review: its Back returns there; cw-11). */
  backOnFirst?: boolean;
  /** A redo from the review (cw-11): Back on the step it opened on, with nothing changed, returns there (`onBack`). */
  reviewBack?: boolean;
  /**
   * Whose picks Leave keeps on this device (cw-13): the signed-in player and the campaign. Left out (a redo from the
   * review: the draft holds them), Leave keeps nothing. Reaching Who they are forgets them.
   */
  keep?: { userId: string; campaignId: string };
  /** Picks kept from an earlier Leave (Continue where you left off): every value back, editable. */
  kept?: KeptPicks | null;
  /**
   * Back from "Who are they?" (the adjustments) or Change beside the class (the class), with what was chosen.
   * `unpick`: the Undo of a class Pick that moved on (ct-1): the class step again, nothing picked on it.
   */
  resume?: { choice: GuidedChoice; step: GuidedStep; unpick?: boolean };
  /** How many steps come after these (Who are they?, gear, languages…, the review), before a class is picked: the Method hint's count. */
  stepsAfter?: number;
  /**
   * How many steps come after these for a choice (its class decides the later steps): the counter's total from the
   * step after the class pick (ruled B 2026-11-05). Without it, `stepsAfter`.
   */
  stepsAfterFor?: (choice: GuidedChoice) => number;
  /**
   * Whether a Pick on the last of these steps ends them (ct-1). Off for a redo from the review (cf-7), whose end writes
   * the change: there the step stays until Next.
   */
  finishOnPick?: boolean;
}) {
  const id = useId();
  // The entry beside the list from 700 px (final drafts A10).
  const wide = useCreationSplit();
  const toast = useScreenToast();
  // Every refusal here is said from the tapped button, until the next tap (page 92 part 2, 92-8); the toasts left are
  // the changes that leave the view (92-9).
  const { tip, refuse } = useRefusal();
  // The Kindred and Class steps' names, in the pack's words.
  const raceTitle = stepTitle(setting.rulesSets, 'race', STEP_TITLES.race);
  const classTitle = stepTitle(setting.rulesSets, 'class', STEP_TITLES.class);
  /** A step with the pop-up from the button beside it. */
  const withTip = (step: ReactNode) => (
    <>
      {step}
      {tip}
    </>
  );
  const picks = methodsOf(setting);
  const races = entriesInPlay(setting.all).filter((e) => e.kind === 'race');
  // The spell lists, for a minor-only caster's casting type on its class entry (pp-13).
  const spellLists = setting.all.filter((e) => e.kind === 'spellList');
  // The packs in stack order: between two rows of one name on Kindred and Class, the higher pack's first (cs-38).
  const packOrder = stackOrder(setting.packs).map((p) => p.packId);
  // A class gated by an optional rule that's off isn't offered at all (kindred-as-class classes; ct-10; of-3).
  const everyClass = setting.all.filter((e) => e.kind === 'class');
  const classes = entriesInPlay(everyClass);
  const keys = abilityKeys(setting.rulesSets);
  const rule = scoresRule(setting.rulesSets);
  // Each score's lowest and highest: the kindred's changes stop there (cl-7).
  const limits = scoreLimitsOf(setting.rulesSets);
  const adjust = adjustmentRule(setting.rulesSets);
  const label = (key: string) => labels(key) ?? key;
  const fullName = (key: string) => names?.(key) ?? label(key);
  // A class's level table in its entry (dec-10 C, cs-16): its titles, its own pack's experience and its hit dice by
  // level, in the book's table style; nothing when the class carries none of them.
  const levelTableOf = (k: ResolvedEntry) => {
    const table = classLevelTable(k.data, classXpTable(k, setting.xpTables ?? [], setting.packs));
    return table ? <BookTable title={`${k.name} by level`} head={table.head} rows={table.rows} wordsColumn={table.head.indexOf('Title')} /> : undefined;
  };

  // Picks kept on this device from an earlier Leave (cw-13), read once: a pick the packs no longer have is dropped, and
  // the walk lands on its step, which says so.
  const [restored] = useState(() => (!resume && kept ? restoreKept(kept, picks, races, classes, setting.rulesSets, !!adjust) : null));
  // Back from "Who are they?" lands on the adjustments, or on the class when the setting has no trade as data.
  const [stepAsked, setStepAsked] = useState<Step>(restored ? restored.step : resume ? resumedStep(resume, setting, !!adjust, alignmentNames) : picks.length > 1 ? 'method' : 'scores');
  // Next was tapped on this step with nothing picked: only then the foot's line has its warning sign (crs-13).
  const [nextRefused, setNextRefused] = useState(false);
  const setStep = (to: Step) => {
    setNextRefused(false);
    setStepAsked(to);
  };
  const [method, setMethod] = useState<CreationMethod | null>(restored ? restored.method : ((resume && picks.find((m) => m.id === resume.choice.method)) ?? (picks.length === 1 ? picks[0]! : null)));
  // The tiles start at the dice average (cr-9); a resumed character shows what was typed.
  const [typed, setTyped] = useState<Record<string, string>>(() =>
    restored
      ? { ...Object.fromEntries(keys.map((k) => [k, rule ? String(rule.average) : ''])), ...restored.typed }
      : resume
        ? Object.fromEntries(Object.entries(resume.choice.rolled).map(([k, v]) => [k, String(v)]))
        : Object.fromEntries(keys.map((k) => [k, rule ? String(rule.average) : ''])),
  );
  // Which scores the player has touched (final drafts A5): any step or typing, for good, even back to the average.
  // Untouched, a tile shows the average in the lighter weight with its line. A resumed character's record says which
  // were left at the average (`scoresAverage`); one without the list was rolled throughout.
  const [touched, setTouched] = useState<string[]>(() =>
    restored ? (restored.touched ?? keys) : resume ? keys.filter((k) => !(resume.choice.scoresAverage ?? []).includes(k)) : [],
  );
  const touch = (key: string) => setTouched((was) => (was.includes(key) ? was : [...was, key]));
  // The kindred picked on the Kindred step; on the kindred-as-class path there is none (the class sets it, cs-4).
  const [race, setRace] = useState<ResolvedEntry | null>(() => {
    if (restored) return restored.race;
    const resumed = (resume && picks.find((m) => m.id === resume.choice.method)) ?? (picks.length === 1 ? picks[0]! : null);
    return resume && raceStep(resumed, races, defaultRace(setting.rulesSets, races) !== null) !== 'none' ? resume.choice.race : null;
  });
  const [klass, setKlass] = useState<ResolvedEntry | null>(restored ? restored.klass : resume && !resume.unpick ? resume.choice.klass : null);
  // A class opened from a race's Open classes chip (ct-2): its entry, to read only.
  const [chipClass, setChipClass] = useState<string | null>(null);
  const [trades, setTrades] = useState<Trade[]>(() => (restored ? restored.trades : resume && adjust ? tradesFrom(resume.choice, adjust, race !== null || !classKindredId(resume.choice.klass.data), limits) : []));
  // The patron (pt-10): picked on its own step after Class, by id; put off with Decide later; the class it was picked
  // under (a change of class clears it, mockup 14-07); the one whose entry is open; the pop-up of Next with none (14-05).
  const [patronId, setPatronId] = useState<string | null>(restored ? (restored.patron?.id ?? null) : (resume?.choice.patron?.id ?? null));
  const [patronLater, setPatronLater] = useState<boolean>(restored ? restored.patronLater : !!resume?.choice.patronLater);
  const [patronClass, setPatronClass] = useState<string | null>(restored ? (restored.klass?.packEntryId ?? null) : (resume?.choice.klass.packEntryId ?? null));
  const [patronOpen, setPatronOpen] = useState<string | null>(null);
  const [patronAsk, setPatronAsk] = useState(false);
  /**
   * The patron's part of the choice for a class (pt-10): the one picked while the class is offered it, else null, and
   * Decide later only while none is. `later` overrides the state (Decide later's own tap, before the state is read again).
   */
  function patronOf(c: ResolvedEntry, later = patronLater): Pick<GuidedChoice, 'patron' | 'patronLater'> {
    const offered = patronsOffered(setting, c.packEntryId, alignmentNames);
    const picked = offered.find((o) => o.patron.id === patronId)?.patron ?? null;
    return { patron: picked ? { id: picked.id, name: picked.name } : null, ...(!picked && offered.some((o) => o.fit !== 'closed') && later ? { patronLater: true } : {}) };
  }
  /** The patron as Leave keeps it on the device (cw-13). */
  function keptPatron(): Pick<KeptPicks, 'patron' | 'patronLater'> {
    const picked = klass ? patronsOffered(setting, klass.packEntryId, alignmentNames).find((o) => o.patron.id === patronId)?.patron : undefined;
    return { patron: picked ? { id: picked.id, name: picked.name } : null, patronLater };
  }
  // What a kept pick the packs dropped says on its step's status line (cw-13), until something is picked there.
  const notice = restored?.notice ?? null;
  const hostLeave = useCreationLeave();
  /** Leave (cw-13): the picks so far stay on this device, keyed by player and campaign; then out, as the host says. */
  const leaveHere = keep
    ? () => {
        // Kept quietly (92-T: a confirmation gets no toast); Create offers the kept picks again.
        keepPicks(keep.userId, keep.campaignId, {
          step,
          method: method?.id ?? null,
          typed,
          race: race ? { id: race.packEntryId, name: race.name } : null,
          klass: klass ? { id: klass.packEntryId, name: klass.name } : null,
          trades,
          touched,
          ...keptPatron(),
        });
        hostLeave?.();
      }
    : undefined;
  /** On to Who they are: the draft takes over, so the kept picks go (cw-13), and no later pick is kept again (A12). */
  const finished = useRef(false);
  const done = (choice: GuidedChoice, picked?: { before: GuidedChoice | null }) => {
    finished.current = true;
    if (keep) forgetKept(keep.userId, keep.campaignId);
    onDone(choice, picked);
  };
  // The entry whose full rules are open (a panel beside the list, or a sheet).
  const [opened, setOpened] = useState<string | null>(null);
  // The start-over callout, once answered with Keep them.
  const [keptWeak, setKeptWeak] = useState(false);
  // Changing the class away from a kindred-class reopens the Kindred step once (cs-4): its traits are back.
  const [kindredReopened, setKindredReopened] = useState(false);
  // The ability whose name was tapped on Scores (cw-11): what it does, then what its number does.
  const [explained, setExplained] = useState<string | null>(null);

  const rolled = Object.fromEntries(keys.flatMap((k) => (readScore(typed[k] ?? '') === null ? [] : [[k, readScore(typed[k]!)!]])));
  const usual = defaultRace(setting.rulesSets, races);
  const raceMode = raceStep(method, races, usual !== null);
  // A step with nothing to ask is skipped, never shown empty (mockup creation/13): Scores when the setting lists no
  // ability scores goes straight on to the Kindred step (or the Class), and Back from there skips it too.
  const noScores = keys.length === 0;
  const step: Step = stepAsked === 'scores' && noScores ? (raceMode === 'none' ? 'class' : 'race') : stepAsked;
  // Every pick before Who they are is kept on this device as it's made (after-test A12), not only on Leave: an app
  // update, a closed tab or a flat battery loses nothing. The opening state isn't kept (nothing picked yet); reaching
  // Who they are forgets them (done, above). Compared by value, so a double mount (React's strict mode) keeps nothing.
  const openedAs = useRef<string | null>(null);
  // Something is kept on this device (a pick made here, or picks continued from before): creation's ⋯ then reads
  // "Save and leave", else "Leave" (final draft 9).
  const pickedNow = JSON.stringify({ step, method: method?.id ?? null, typed, race: race?.packEntryId ?? null, klass: klass?.packEntryId ?? null, trades, touched, patronId, patronLater });
  const [pickedAtOpen] = useState(pickedNow);
  const keptHere = !!restored || pickedNow !== pickedAtOpen;
  useLeaveWord(keep && keptHere ? 'Save and leave' : 'Leave');
  const keepUser = keep?.userId;
  const keepCampaign = keep?.campaignId;
  useEffect(() => {
    if (!keepUser || !keepCampaign || finished.current) return;
    const now: KeptPicks = {
      step,
      method: method?.id ?? null,
      typed,
      race: race ? { id: race.packEntryId, name: race.name } : null,
      klass: klass ? { id: klass.packEntryId, name: klass.name } : null,
      trades,
      touched,
      ...keptPatron(),
    };
    const said = JSON.stringify(now);
    if (openedAs.current === null) openedAs.current = said;
    if (said === openedAs.current) return;
    keepPicks(keepUser, keepCampaign, now);
    // keptPatron reads the patron's state, listed here.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [keepUser, keepCampaign, step, method, typed, race, klass, trades, touched, patronId, patronLater]);
  const toScores = () => (!noScores ? setStep('scores') : picks.length > 1 ? setStep('method') : onBack());
  // "Fen rules · p. 12": the pack's short name and the entry's page (cr-1: source and page on every row).
  const sourceOf = (entry: ResolvedEntry) => {
    const pack = setting.packs.find((p) => p.packId === entry.packId);
    const page = typeof entry.data.source === 'string' ? entry.data.source.trim() : '';
    // The page alone when it names its book already (07 meta.sourceTitles, retest 4 T6).
    return packAndPage(pack?.shortName ?? pack?.name ?? '', page, pack?.sourceTitles);
  };
  // A class's or kindred's spread as the book prints it in its entry (FX2-11b, #758; fx2-27, frame 72-B7; #2118), Pick at its
  // foot; the source line reads the pack's pages ("Fen Almanac, pp. 18 to 19", B25). No level in creation, so no row
  // is bold. No spread: undefined, and the entry is today's (fx2-28, B2).
  const spreadOf = (entry: ResolvedEntry) => {
    const spread = readSpread(entry.data);
    const blocks = spread ? spreadBlocks(spread, tablesOf(setting.all, entry.packId ?? null)) : [];
    if (!spread || blocks.length === 0) return undefined;
    const pack = setting.packs.find((p) => p.packId === entry.packId);
    const source = spread.sources.length > 0 ? packAndPage(pack?.shortName ?? pack?.name ?? '', spread.sources.join('; '), pack?.sourceTitles) : sourceOf(entry);
    return (foot: ReactNode) => <SpreadReader key={entry.packEntryId} name={entry.name} blocks={blocks} source={source} foot={foot} />;
  };
  // "From Fen rules" under a race's or class's name, only when another pack has one of the same name (sn-1, plan dec-1 1d).
  const fromOf = namesakeSource(entriesInPlay(setting.all), (packId) => {
    const pack = setting.packs.find((p) => p.packId === packId);
    return pack?.shortName ?? pack?.name ?? '';
  }, setting.packs);
  const classNameOf = (classId: string) => entryByRef(everyClass, 'class', classId)?.name;
  // A class the method being played hides (fxb-1, fxb-2) is not offered at all, but for the one this draft holds (fxb-4).
  const hiddenHere = (c: ResolvedEntry) => methodHides(c, method) && c.packEntryId !== klass?.packEntryId;
  // Nor is it an Open classes chip on the Kindred step (FX7 b).
  // A kindred may name the class by an old id (arch2-7; KG-8).
  const classOffered = (classId: string) => {
    const named = entryByRef(everyClass, 'class', classId);
    return !named || classes.some((c) => c.packEntryId === named.packEntryId && !hiddenHere(c));
  };
  // The scores after the kindred's changes, as the class plays the kindred (a kindred-class replaces them, cs-4).
  // With no Kindred step, a class that is no kindred itself may play the setting's default one (#2636).
  // A draft saved without one, its class kept, stays without: another kindred would clear its later picks (creation.redo).
  const savedWithout = (c: ResolvedEntry) => !!resume && !resume.choice.race && c.packEntryId === resume.choice.klass.packEntryId;
  const pickedFor = (c: ResolvedEntry | null) => race ?? (raceMode === 'none' && c && !savedWithout(c) ? unaskedKindred(c, usual) : null);
  const played = raceAsPlayed(pickedFor(klass), klass);
  const afterRace = withRace(rolled, played, limits);
  const scoresWith = (c: ResolvedEntry) => withRace(rolled, raceAsPlayed(pickedFor(c), c), limits);
  // The kindred the character has (cs-4): a kindred-class sets its own.
  const kindredWith = (c: ResolvedEntry) => kindredOf(c.data, pickedFor(c), races);
  const scores = adjust ? tradedScores(afterRace, trades, adjust) : afterRace;
  // A redo from the review (cw-11): the step it opened on and what was chosen then. Back there with nothing changed
  // goes back to the review (Kindred and Class each have their own Change, Design 2026-11-06); anything changed, or
  // another step: the step before, as usual.
  const now = JSON.stringify([method?.id ?? null, typed, race?.packEntryId ?? null, klass?.packEntryId ?? null, trades, touched, patronId, patronLater]);
  const [opened0] = useState({ step, now });
  const toReview = reviewBack && now === opened0.now && step === opened0.step;
  const back = (before: () => void) => () => (toReview ? onBack() : before());
  // Back from that step says where it goes (P22, 2026-11-06).
  useBackWord(toReview ? 'Back to review' : null);

  // The step counter counts only this character's steps (cr-3).
  // Adjust scores: counted while the class isn't picked yet (it may show), then only when the class leaves a trade.
  const adjustCounted = !!adjust && (!klass || adjustStepExists(adjust, klass, keys, afterRace, label));
  // The Patron step (pt-10): straight after Class, counted once the class picked is offered a patron.
  const patronCounted = (!!klass && patronStepShown(setting, klass.packEntryId, alignmentNames)) || step === 'patron';
  const mine: Step[] = [...(picks.length > 1 ? (['method'] as const) : []), ...(noScores ? [] : (['scores'] as const)), ...(raceMode === 'none' ? [] : (['race'] as const)), 'class', ...(patronCounted ? (['patron'] as const) : []), ...(adjustCounted || step === 'adjust' ? (['adjust'] as const) : [])];
  // No total until the class is picked (ruled B 2026-11-05): "Step 3" on Class; from the step after the pick (Adjust
  // scores here, else Who they are) "Step 4 of N", N worked out for the class picked.
  const after = (c: ResolvedEntry) => (stepsAfterFor ? stepsAfterFor({ method: method?.id ?? null, race: kindredWith(c), klass: c, rolled, scores: scoresWith(c), ...patronOf(c) }) : stepsAfter);
  const counter = { at: mine.indexOf(step) + 1, of: (step === 'adjust' || step === 'patron') && klass ? mine.length + after(klass) : null };
  const guideOf = (key: GuideStep | 'adjust') => {
    const guide = stepGuide(setting.rulesSets, key);
    return { why: guide.why, help: guide.help ?? APP_HELP[key] ?? null };
  };
  const optionData = (methodId: string) => setting.all.find((e) => e.kind === 'option' && e.packEntryId === methodId)?.data ?? {};

  /** The picks flagged for the GM (ruled 2026-11-02): a race or class whose requirement the scores don't meet. */
  const specials = (): SpecialApproval[] =>
    [
      race && specialApprovalOf('race', race, requirementFit(race, rolled, fullName)),
      klass && specialApprovalOf('class', klass, classFit(klass, race, method, afterRace, setting.rulesSets, fullName, spellLists)),
      // A patron marked for the GM (`approval: "gm"`), or outside a soft alignment limit (fix-patron-class-alignment): flagged, from the Patron step (pt-10).
      klass && offeredPatronApproval(patronsOffered(setting, klass.packEntryId, alignmentNames).find((o) => o.patron.id === patronId), patronFitOf(setting, klass.packEntryId, alignmentNames), klass.name.toLowerCase()),
    ].filter((s): s is SpecialApproval => !!s);
  // The scores left at the average (A5): on the record, so the review and the GM's card can say so.
  const averaged = () => {
    const left = keys.filter((k) => !touched.includes(k));
    return left.length > 0 ? { scoresAverage: left } : {};
  };
  /** The choice as it stands, with these trades; null until a class is picked. */
  const choiceWith = (withTrades: Trade[], later = patronLater): GuidedChoice | null =>
    klass && { method: method?.id ?? null, race: kindredWith(klass), klass, rolled, scores: adjust ? tradedScores(afterRace, withTrades, adjust) : afterRace, special: specials(), ...averaged(), ...patronOf(klass, later) };
  const finish = (withTrades: Trade[], later = patronLater) => {
    const choice = choiceWith(withTrades, later);
    if (choice) done(choice);
  };
  /**
   * Whether this class, picked on a redo, moves the player back to the Kindred step first (cs-4): the class it replaces
   * was a kindred-class and this one isn't, on a path with a Kindred step, not yet reopened.
   */
  const reopensKindred = (c: ResolvedEntry) => !!resume && !kindredReopened && raceMode !== 'none' && !!classKindredId(resume.choice.klass.data) && !classKindredId(c.data);
  const reopenKindred = (c: ResolvedEntry) => {
    setKindredReopened(true);
    setStep('race');
    toast({ text: `${c.name} picked. Your kindred’s own traits are back: check your kindred, then Next.` });
  };
  /** "Bog folk picked · Undo" (ct-1): the toast after a Pick moved on; its Undo returns to the step with the pick undone. */
  const pickedToast = (name: string, special: boolean, undo: () => void) => toast({ text: `${name} picked${special ? ': needs the GM’s special approval' : ''}`, onUndo: undo });

  /** Next with no kindred or class picked: why, beside the button, and the sign on the foot's line. */
  const refuseNext = (why: string) => {
    setNextRefused(true);
    refuse(why);
  };

  /** The tables a pack's marked words name by id: its own first. */
  const tableOf = (words: StepSection) => tablesOf(setting.all, words.packId);

  // Method (cr-8): only with a player-chosen path; the hint says how many steps the pick gives; no Decide later.
  if (step === 'method') {
    const stepsWith = (m: CreationMethod) => {
      const mode = raceStep(m, races, usual !== null);
      return 1 + 1 + (mode === 'none' ? 0 : 1) + 1 + (adjustCounted ? 1 : 0) + stepsAfter;
    };
    const guide = guideOf('method');
    /**
     * A method's tap (its row, or Pick in its entry): picks it, or takes it off. A method that hides the class the draft
     * holds takes the class off, alone, with a toast and Undo, which puts the method and the class back (FX7 a). Any
     * other tap clears nothing and says nothing, as before.
     */
    const pickMethod = (m: CreationMethod) => {
      const next = method?.id === m.id ? null : m;
      setMethod(next);
      if (!klass || !methodHides(klass, next)) return;
      const was = { method, klass };
      setKlass(null);
      toast({
        text: `${klass.name} isn't offered with ${m.name}. Your class was cleared.`,
        onUndo: () => {
          setMethod(was.method);
          setKlass(was.klass);
          setStep('method');
        },
      });
    };
    // The book's own page on the methods, where the pack marks its words for this step (#2492): its title and line, what it
    // says of each method on the method's tile, and its other rules behind a tap. No marks: null, and the step as before.
    const page = stepPage(stepWords(setting, 'method'), picks.map((m) => m.id), groupChoice(setting, 'creation-method')?.packId);
    /** A method's words as one text: each further block under its small heading; the first one's is the method's name. */
    const wordsOf = (m: CreationMethod) => choiceWords(page?.of(m.id) ?? [], m.name);
    // A method's entry (its row's ⓘ reads the same, cef-9): what it means, always one line.
    const methodHeadings = (m: CreationMethod) => [{ label: 'What it means', text: typeof optionData(m.id).notes === 'string' ? String(optionData(m.id).notes) : blurbOf(optionData(m.id)) || `${stepsWith(m)} steps.` }];
    return withTip(
      <CreationStep
        onLeave={leaveHere}
        title={page?.intro?.title || stepTitle(setting.rulesSets, 'method', STEP_TITLES.method)}
        counter={counter}
        why={guide.why}
        intro={page?.intro ? <StepWords text={sectionWords(page.intro)} tableOf={tableOf(page.intro)} /> : undefined}
        help={guide.help}
        helpChoices={picks.map((m) => ({ name: m.name, blurb: blurbOf(optionData(m.id)) }))}
        onBack={onBack}
        backOnFirst={backOnFirst}
        hint={methodHint(method, method ? stepsWith(method) : 0)}
        onNext={() => (method ? setStep('scores') : refuse('Pick one first.'))}
      >
        <div className="pick-rows" role="group" aria-label="Methods">
          {picks.map((m) => {
            const option = setting.all.find((e) => e.kind === 'option' && e.packEntryId === m.id);
            const isOpen = opened === m.id;
            const said = wordsOf(m);
            return (
              <Fragment key={m.id}>
                <PickRow
                  name={m.name}
                  words={said}
                  tableOf={said && tableOf(page!.of(m.id)[0]!)}
                  blurb={blurbOf(optionData(m.id))}
                  // A method that leaves classes out says so before it is picked (dec-10 B, cs-6).
                  fit={[{ text: `about ${stepsWith(m)} steps` }, ...((leaves) => (leaves ? [{ text: leaves, warn: true }] : []))(methodLeavesOut(m, classes))]}
                  // The book's words stand on the tile itself: no line says where they come from (the approved picture).
                  source={option && !said ? sourceOf(option) : undefined}
                  picked={method?.id === m.id}
                  onPick={() => pickMethod(m)}
                  onOpen={() => setOpened(isOpen ? null : m.id)}
                  entry={{ headings: methodHeadings(m) }}
                />
                {isOpen && (
                  <EntryPanel
                    name={m.name}
                    meta={option ? sourceOf(option) : undefined}
                    headings={methodHeadings(m)}
                    picked={method?.id === m.id}
                    onPick={() => {
                      pickMethod(m);
                      setOpened(null);
                    }}
                    onClose={() => setOpened(null)}
                    asSheet
                  />
                )}
              </Fragment>
            );
          })}
        </div>
        <StepRules setting={setting} rules={page?.rules ?? []} />
      </CreationStep>
    );
  }

  // Scores (cr-9): tiles from the dice average, the modifier and what it affects live, the start-over rule offered.
  if (step === 'scores') {
    const guide = guideOf('scores');
    const values = Object.fromEntries(keys.map((k) => [k, readScore(typed[k] ?? '')]));
    const problem = scoresProblem(keys, values, rule, fullName, (k) => scoreRange(setting.rulesSets, k));
    const entered = keys.filter((k) => values[k] !== null).length;
    const weak = !keptWeak && entered === keys.length && keys.length > 0 && startOverTriggered(rule, rolled, (optionId) => optionOn(setting, optionId));
    const stepBy = (key: string, by: 1 | -1) => {
      const now = readScore(typed[key] ?? '') ?? rule?.average ?? 10;
      touch(key);
      setTyped({ ...typed, [key]: String(Math.max(1, Math.min(99, now + by))) });
    };
    const rolledCount = keys.filter((k) => touched.includes(k)).length;
    // What a number changes (cw-11): the modifier's words; blank where the setting's table gives none at that number
    // (P4, 2026-11-06: the "No change" label is dropped, on a tablet tile as on a phone row).
    const wordsOf = (key: string) => modifierWords(setting.rulesSets, key, values[key] ?? null);
    const explainedKey = explained && keys.includes(explained) ? explained : null;
    return withTip(
      <CreationStep
        onLeave={leaveHere}
        title={stepTitle(setting.rulesSets, 'scores', STEP_TITLES.scores)}
        counter={counter}
        wide
        // One line of what the step is (final draft 1); the dice are in the Roll row under it.
        why={guide.why === APP_WHY.scores && keys.length > 0 ? scoresWhy(keys.length) : guide.why}
        // The dice in a Roll row, out of the title (final drafts A2, A9), between the line and Help me choose.
        roll={rule && keys.length > 0 ? <RollRow die={dieOf(rule.dice)}>{`Roll ${rule.dice} at the table for each score, then enter what you rolled.`}</RollRow> : undefined}
        help={guide.help}
        onBack={back(() => (picks.length > 1 ? setStep('method') : onBack()))}
        backOnFirst={backOnFirst}
        // "3 of 6 rolled" (final draft 1): the scores touched, a flag each (A5).
        hint={problem ?? (keys.length === 0 ? 'Nothing to enter' : `${rolledCount} of ${keys.length} rolled`)}
        stop={!!problem}
        onNext={() => {
          if (problem) return refuse(problem);
          setStep(raceMode === 'none' ? 'class' : 'race');
        }}
      >
        {keys.length === 0 && <p className="auth__meta">Your setting doesn’t list ability scores, so there’s nothing to enter here.</p>}
        <ScoreTiles>
          {keys.map((key) => (
            <ScoreTile
              key={key}
              id={`${id}-${key}`}
              label={fullName(key)}
              long={fullName(key)}
              value={typed[key] ?? ''}
              onChange={(text) => {
                touch(key);
                setTyped({ ...typed, [key]: text });
              }}
              onStep={(by) => stepBy(key, by)}
              // Untouched (A5, std-25): only a screen reader hears that it starts at the average.
              average={!touched.includes(key)}
              words={wordsOf(key)}
              onExplain={() => setExplained(key)}
            />
          ))}
        </ScoreTiles>
        {explainedKey && (
          <AbilityExplained
            name={fullName(explainedKey)}
            description={abilityDescription(setting.rulesSets, explainedKey)}
            note={abilityNote(setting.rulesSets, explainedKey)}
            value={values[explainedKey] ?? null}
            words={modifierWords(setting.rulesSets, explainedKey, values[explainedKey] ?? null)}
            onClose={() => setExplained(null)}
          />
        )}
        {weak && rule?.startOver && (
          <StartOverCallout
            text={rule.startOver.note || 'By this setting’s rule you may start over.'}
            onStartOver={() => {
              const was = { typed, touched };
              // Back to the dice average, as the step first opened (ct3-1): never empty tiles, and untouched (A5).
              setTyped(Object.fromEntries(keys.map((k) => [k, rule ? String(rule.average) : ''])));
              setTouched([]);
              setKeptWeak(false);
              toast({
                text: 'Started over: the scores are back at the average.',
                onUndo: () => {
                  setTyped(was.typed);
                  setTouched(was.touched);
                },
              });
            }}
            onKeep={() => setKeptWeak(true)}
          />
        )}
      </CreationStep>
    );
  }

  // The strip on Kindred and Class (cr-10): a capped score's entry is the tap to its pop-up (cl-11).
  const stripScores = (changes: ResolvedEntry | null) => {
    const { scores: after, capped } = raceScores(rolled, changes, limits);
    return keys.map((k) => {
      const base = rolled[k];
      const delta = changes && isRecord(changes.data.abilityModifiers) ? changes.data.abilityModifiers[k] : undefined;
      return {
        label: label(k),
        value: after[k] === undefined ? '—' : String(after[k]),
        was: base === undefined ? undefined : String(base),
        why: typeof delta === 'number' && delta !== 0 && changes ? `${changes.name.toLowerCase()} ${delta > 0 ? '+' : '−'}${Math.abs(delta)}` : undefined,
        ...(capped[k] ? { capped: { name: fullName(k), onTap: () => setExplained(k) } } : {}),
      };
    });
  };
  // The score's pop-up opened from a capped strip entry (cl-11), with the line that says why (cl-7).
  const stripExplained = (changes: ResolvedEntry | null) => {
    const capped = explained && keys.includes(explained) ? raceScores(rolled, changes, limits).capped[explained] : undefined;
    if (!explained || !capped) return null;
    return (
      <AbilityExplained
        name={fullName(explained)}
        description={abilityDescription(setting.rulesSets, explained)}
        note={abilityNote(setting.rulesSets, explained)}
        value={capped.limit}
        words={modifierWords(setting.rulesSets, explained, capped.limit)}
        capped={capped}
        onClose={() => setExplained(null)}
      />
    );
  };

  // Race (cr-10): the strip with racial changes live, fit lines, the entry's six headings, Ask the GM on an unmet pick.
  if (step === 'race') {
    const guide = guideOf('race');
    const fits = new Map<string, Fit>(races.map((r) => [r.packEntryId, requirementFit(r, rolled, fullName)]));
    const pickedFit = race ? { fit: fits.get(race.packEntryId)! } : null;
    const problem = raceMode === 'optional' && !race && usual ? null : pickProblem(raceTitle, pickedFit, false);
    // Pick → Next (ct-1): a pick moves to the class at once with "<name> picked · Undo"; Picked ✓ tapped unpicks and stays.
    const pickRace = (r: ResolvedEntry) => {
      setOpened(null);
      setChipClass(null);
      if (race?.packEntryId === r.packEntryId) return setRace(null);
      const was = { race, klass };
      setRace(r);
      // A kindred-class belongs to its own kindred only (cs-4): another kindred unpicks it.
      if (klass && !offeredToKindred(klass, r)) setKlass(null);
      setStep('class');
      pickedToast(r.name, !!fits.get(r.packEntryId)?.problem, () => {
        setRace(was.race);
        setKlass(was.klass);
        setStep('race');
      });
    };
    const openEntry = races.find((r) => r.packEntryId === opened) ?? null;
    const chipEntry = entryByRef(everyClass, 'class', chipClass) ?? null;
    const panel = chipEntry ? (
      // A class from Open classes (ct-2), to read: picked on the next step.
      <EntryPanel
        name={chipEntry.name}
        meta={sourceOf(chipEntry)}
        lead={blurbOf(chipEntry.data)}
        description={descriptionOf(chipEntry.data)}
        headings={classHeadings(chipEntry, openEntry, withRace(rolled, openEntry, limits), setting.rulesSets, fullName, races, raceTitle, spellLists)}
        extra={levelTableOf(chipEntry)}
        spread={spreadOf(chipEntry)}
        onClose={() => setChipClass(null)}
        backTo={openEntry ? openEntry.name : undefined}
        asSheet={!wide}
      />
    ) : openEntry ? (
      <EntryPanel
        name={openEntry.name}
        meta={sourceOf(openEntry)}
        lead={blurbOf(openEntry.data)}
        description={descriptionOf(openEntry.data)}
        headings={raceHeadings(openEntry, rolled, fullName, classNameOf, classOffered, setting.rulesSets)}
        picked={race?.packEntryId === openEntry.packEntryId}
        onPick={() => pickRace(openEntry)}
        onChip={setChipClass}
        spread={spreadOf(openEntry)}
        onClose={() => setOpened(null)}
        asSheet={!wide}
      />
    ) : null;
    // Rows needing the GM's special approval fold after the open ones (Francis, retest 2, 2026-11-07).
    const needsGm = (r: ResolvedEntry) => !!fits.get(r.packEntryId)?.problem || !!fits.get(r.packEntryId)?.blocked;
    // Each group in alphabetical order, whatever pack each comes from (cs-38).
    const openRaces = alphabetical(races.filter((r) => !needsGm(r)), packOrder);
    const gmRaces = alphabetical(races.filter(needsGm), packOrder);
    const raceRow = (r: ResolvedEntry) => (
      <PickRow
        key={r.packEntryId}
        name={r.name}
        blurb={blurbOf(r.data)}
        fit={fits.get(r.packEntryId)!.parts}
        source={sourceOf(r)}
        from={fromOf(r)}
        picked={race?.packEntryId === r.packEntryId}
        onPick={() => pickRace(r)}
        onOpen={() => {
          setChipClass(null);
          setOpened(opened === r.packEntryId ? null : r.packEntryId);
        }}
        entry={{ lead: blurbOf(r.data), description: descriptionOf(r.data), headings: raceHeadings(r, rolled, fullName, classNameOf, classOffered, setting.rulesSets) }}
      />
    );
    return withTip(
      <CreationStep
        onLeave={leaveHere}
        title={raceTitle}
        counter={counter}
        why={guide.why}
        help={guide.help}
        helpChoices={races.map((r) => ({ name: r.name, blurb: blurbOf(r.data) }))}
        onBack={back(toScores)}
        strip={<ScoresStrip scores={stripScores(race)} />}
        panel={wide ? panel : undefined}
        decideLater={raceMode === 'optional' && usual ? { label: `Use ${usual.name}`, onPick: () => { setRace(usual); setStep('class'); } } : undefined}
        hint={race ? `${race.name} picked${pickedFit?.fit.problem ? ': needs the GM’s special approval' : ''}` : (problem ?? `Pick one, or use ${usual?.name ?? 'the default'}`)}
        stop={!race && !!problem && nextRefused}
        onNext={() => {
          if (problem) return refuseNext(problem);
          if (!race && usual) setRace(usual);
          setStep('class');
        }}
      >
        {notice?.step === 'race' && !race && <Note tone="info">{notice.text}</Note>}
        <div className="pick-rows" role="group" aria-label={raceTitle}>
          {openRaces.map(raceRow)}
          <ApprovalFold key="race-approval" count={gmRaces.length} more={openRaces.length > 0} holdsPick={!!race && gmRaces.includes(race)}>
            {gmRaces.map(raceRow)}
          </ApprovalFold>
        </div>
        {!wide && panel}
        {stripExplained(race)}
      </CreationStep>
    );
  }

  // Class (cr-10, cr-7): open classes first, the rest in a folded "Not open to …" group, never hidden.
  if (step === 'class') {
    const guide = guideOf('class');
    const secondClass = secondClassLine(race, raceTitle, severalClassesOn(setting));
    // A kindred-class is listed under its own kindred only (cs-4), neither open nor "Not open to …" for another. A class
    // the method hides is not listed at all, open or folded, but for the one this draft holds (fxb-1 to fxb-4).
    const listed = classes.filter((c) => offeredToKindred(c, race) && !hiddenHere(c));
    const open = classesFor(listed, method, race, afterRace).map((o) => o.entry);
    const closed = listed.filter((c) => !open.some((o) => o.packEntryId === c.packEntryId));
    const fitOf = (c: ResolvedEntry) => classFit(c, race, method, raceMode === 'none' ? scoresWith(c) : afterRace, setting.rulesSets, fullName, spellLists);
    // Open rows first; the ones needing the GM's special approval (closed, or open with an unmet need) fold after them
    // (Francis, retest 2, 2026-11-07).
    // Alphabetical within each place, the closed ones still last (cs-38).
    const freeClasses = alphabetical(open.filter((c) => !fitOf(c).problem && !fitOf(c).blocked), packOrder);
    const gmClasses = [...alphabetical(open.filter((c) => !freeClasses.includes(c)), packOrder), ...alphabetical(closed, packOrder)];
    // A closed class is picked only by asking the GM (final drafts C, ⚑3): once picked it's flagged, not blocked.
    const pickedFit = klass ? { fit: { ...fitOf(klass), blocked: null } } : null;
    const problem = pickProblem(classTitle, pickedFit, false);
    // Pick → Next (ct-1): a pick moves on at once (Adjust scores, else Who they are) with "<name> picked, Undo".
    // `asked`: Ask the GM to allow it on a closed class's entry: taken all the same, flagged for the GM's approval.
    const pickClass = (c: ResolvedEntry, asked = false) => {
      setOpened(null);
      if (klass?.packEntryId === c.packEntryId) return setKlass(null);
      // A hard limit (cs-3): only asking takes it; a stray tap says why instead of picking it.
      const blocked = fitOf(c).blocked;
      if (blocked && !asked) return refuse(blocked);
      const was = { klass, trades, patronId, patronLater, patronClass };
      setKlass(c);
      setTrades([]);
      // A change of class clears the patron picked under the old one (mockup 14-07), said in the toast with Undo.
      const cleared = (!!patronId || patronLater) && patronClass !== null && patronClass !== c.packEntryId;
      if (cleared) {
        setPatronId(null);
        setPatronLater(false);
      }
      setPatronClass(c.packEntryId);
      const undo = () => {
        setKlass(was.klass);
        setTrades(was.trades);
        setPatronId(was.patronId);
        setPatronLater(was.patronLater);
        setPatronClass(was.patronClass);
        setStep('class');
      };
      const say = () => (cleared ? toast({ text: `Class changed. Your ${patronsWordOf(setting, patronsOffered(setting, was.patronClass ?? '', alignmentNames).filter((o) => !was.patronId || o.patron.id === was.patronId).map((o) => o.patron)).said} was cleared.`, onUndo: undo }) : pickedToast(c.name, !!fitOf(c).problem, undo));
      if (reopensKindred(c)) return reopenKindred(c);
      if (patronStepShown(setting, c.packEntryId, alignmentNames)) {
        // The Patron step comes straight after Class (pt-10).
        setStep('patron');
        say();
      } else if (adjustStepExists(adjust, c, keys, scoresWith(c), label)) {
        setStep('adjust');
        say();
      } else if (finishOnPick && !cleared) {
        // The last of these steps: the caller moves on and says so with Undo. A patron cleared by the change stays here
        // with its own toast and Undo instead (14-07), and Next moves on.
        done({ method: method?.id ?? null, race: kindredWith(c), klass: c, rolled, scores: scoresWith(c), ...averaged(), patron: null, special: [race && specialApprovalOf('race', race, requirementFit(race, rolled, fullName)), specialApprovalOf('class', c, fitOf(c))].filter((s): s is SpecialApproval => !!s) }, { before: choiceWith(trades) });
      } else if (cleared) say();
    };
    // With no row there is no entry to open (fxb-1).
    // One reading of a class's headings for its row and its pop-up, so the two never disagree (the row's ⓘ, cef-9).
    const headingsOf = (c: ResolvedEntry) => classHeadings(c, race, raceMode === 'none' ? scoresWith(c) : afterRace, setting.rulesSets, fullName, races, raceTitle, spellLists);
    const openEntry = classes.find((c) => c.packEntryId === opened && !hiddenHere(c)) ?? null;
    const openPicked = !!openEntry && klass?.packEntryId === openEntry.packEntryId;
    // Closed and not yet asked for: the sign and why, the rule in words, and Ask the GM to allow it (final drafts C).
    const openBlocked = openEntry && !openPicked ? fitOf(openEntry).blocked : null;
    const openKindred = openEntry ? raceAsPlayed(race, openEntry) : null;
    const panel = openEntry ? (
      <EntryPanel
        name={openEntry.name}
        meta={sourceOf(openEntry)}
        lead={blurbOf(openEntry.data)}
        description={descriptionOf(openEntry.data)}
        headings={headingsOf(openEntry)}
        extra={levelTableOf(openEntry)}
        spread={spreadOf(openEntry)}
        picked={openPicked}
        onPick={openBlocked ? undefined : () => pickClass(openEntry)}
        onClose={() => setOpened(null)}
        closed={
          openBlocked
            ? {
                why: whyNotOpen(openEntry, method, openKindred) ?? openBlocked,
                note: closedClassNote(openEntry, race, openKindred ? sourceOf(openKindred) : '') || `${openBlocked} ${ASK_GM_NOTE}`,
                onAsk: () => pickClass(openEntry, true),
              }
            : undefined
        }
        asSheet={!wide}
      />
    ) : null;
    // A class the kindred's hard limit rules out (cs-3) is a not-allowed row (cw-8, cw-11): ▲ and why at full contrast, no
    // Pick; its text opens the entry, which says why at its top and has no Pick either.
    const row = (c: ResolvedEntry) => {
      const fit = fitOf(c);
      // Closed: why stands first, as a warning on its own line, so the line after it starts without its comma.
      const parts = fit.blocked ? fit.parts.flatMap((p, n) => (n === 0 ? [{ ...p, warn: true }] : n === 1 && p.text === ', ' ? [] : [p])) : fit.parts;
      const picked = klass?.packEntryId === c.packEntryId;
      return (
        <PickRow
          key={c.packEntryId}
          name={c.name}
          blurb={blurbOf(c.data)}
          fit={parts}
          source={sourceOf(c)}
          from={fromOf(c)}
          picked={picked}
          // Asked for and picked (final drafts C): Picked ✓ shows, so it can be taken off like any pick.
          closed={!!fit.blocked && !picked}
          onPick={() => pickClass(c)}
          onOpen={() => setOpened(opened === c.packEntryId ? null : c.packEntryId)}
          entry={{ lead: blurbOf(c.data), description: descriptionOf(c.data), headings: headingsOf(c), part: levelTableOf(c) }}
        />
      );
    };
    return withTip(
      <CreationStep
        onLeave={leaveHere}
        title={classTitle}
        counter={counter}
        why={guide.why}
        help={guide.help}
        helpChoices={open.map((c) => ({ name: c.name, blurb: blurbOf(c.data) }))}
        // The prime experience table (R3-7), marked for the class picked; the rows' fit lines keep the experience now.
        helpExtra={<PrimeXpTable bands={primeXpBands(setting.rulesSets, klass, afterRace)} prime={primesOf(klass).length === 1 ? fullName(primesOf(klass)[0]!) : undefined} />}
        onBack={back(() => (raceMode === 'none' ? toScores() : setStep('race')))}
        strip={<ScoresStrip lead={race?.name} scores={stripScores(played)} />}
        panel={wide ? panel : undefined}
        hint={klass ? `${klass.name} picked${pickedFit?.fit.problem ? ': needs the GM’s special approval' : ''}` : (problem ?? '')}
        stop={!klass && !!problem && nextRefused}
        onNext={() => {
          if (problem) return refuseNext(problem);
          if (!klass) return;
          if (reopensKindred(klass)) return reopenKindred(klass);
          if (patronStepShown(setting, klass.packEntryId, alignmentNames)) setStep('patron');
          else if (adjustStepExists(adjust, klass, keys, afterRace, label)) setStep('adjust');
          else finish([]);
        }}
      >
        {secondClass && <p className="second-class-line">{secondClass}</p>}
        {notice?.step === 'class' && !klass && <Note tone="info">{notice.text}</Note>}
        {classes.length === 0 && <p className="auth__meta">Your setting has no classes to pick from.</p>}
        {open.length === 0 && classes.length > 0 && <p className="auth__meta">{NO_CLASS_OPEN}</p>}
        {/* The classes needing the GM's approval fold after the open ones (retest 2), each with the sign and why; a
            closed one's tap opens its entry, which offers Ask the GM to allow it (final drafts C). */}
        <div className="pick-rows" role="group" aria-label="Classes">
          {freeClasses.map(row)}
          <ApprovalFold key="class-approval" count={gmClasses.length} more={freeClasses.length > 0} holdsPick={!!klass && gmClasses.some((c) => c.packEntryId === klass.packEntryId)}>
            {gmClasses.map(row)}
          </ApprovalFold>
        </div>
        {!wide && panel}
        {stripExplained(played)}
      </CreationStep>
    );
  }

  // Patron (pt-10; mockups creation/final/14-01 … 14-07): its own step straight after Class, for a class a patron in play
  // names. Pick rows (the ⓘ opens the patron's entry), the ones needing the GM's approval folded after the rest, the
  // pick kept on the step with a toast and Undo; Next with none picked opens a pop-up (14-05), never disabled.
  if (step === 'patron' && klass) {
    const offered = patronsOffered(setting, klass.packEntryId, alignmentNames);
    const picked = offered.find((o) => o.patron.id === patronId)?.patron ?? null;
    const pickedOffer = offered.find((o) => o.patron.id === picked?.id) ?? null;
    // The class's alignment limit crossed with each patron's followers (fix-patron-class-alignment): one outside a soft
    // limit needs the GM's special approval, as one marked `approval: "gm"` does; one outside a hard limit is closed: a
    // not-allowed row (cw-8), folded with the approval ones as closed alignments are, unless it's the one picked (a pick
    // kept from before), which keeps its Picked ✓ so it can be taken off.
    const special = (o: (typeof offered)[number]) => o.patron.needsGm || o.fit === 'soft';
    const shut = (o: (typeof offered)[number]) => o.fit === 'closed' && o.patron.id !== picked?.id;
    const free = offered.filter((o) => !special(o) && !shut(o));
    const gm = offered.filter((o) => special(o) && !shut(o));
    const closed = offered.filter(shut);
    const fitTo = patronFitOf(setting, klass.packEntryId, alignmentNames);
    const klassWord = klass.name.toLowerCase();
    // The patrons' own word (MGT12): a class whose patrons are all circles reads "Circle".
    const words = patronsWordOf(setting, offered.map((o) => o.patron));
    const narrows = offered.some((o) => !shut(o) && o.patron.alignments.length > 0);
    // A closed patron kept from before (review of #665, nit 1): its row keeps Picked ✓ (to take it off) with the ▲ line,
    // and Next holds with the line Send to the GM uses, as a kept closed alignment holds Who they are.
    const anyOpen = offered.some((o) => o.fit !== 'closed');
    const keptClosed = pickedOffer?.fit === 'closed' ? patronClosedPickLine(klassWord, pickedOffer.patron.name, offered.some((o) => o !== pickedOffer && o.fit !== 'closed'), words.said) : null;
    /** On from the Patron step: Adjust scores when the class leaves a trade, else Who they are. */
    // Change Patron from the review (a redo opened here): straight back, the scores and trades untouched.
    const onward = (later = patronLater) => (adjustStepExists(adjust, klass, keys, afterRace, label) && !(!finishOnPick && opened0.step === 'patron') ? setStep('adjust') : finish(trades, later));
    const pickPatron = (id: string) => {
      setPatronOpen(null);
      // A pick and Picked ✓ (taken off) stay on this step and show in place (92-T: a result the screen shows): no toast;
      // the other tap undoes it.
      if (picked?.id === id) return setPatronId(null);
      const o = offered.find((x) => x.patron.id === id);
      // A closed patron has no Pick (its row and its entry say why); nothing picks it.
      if (!o || o.fit === 'closed') return;
      setPatronId(id);
      setPatronClass(klass.packEntryId);
      setPatronLater(false);
    };
    const row = (o: (typeof offered)[number]) => {
      const { patron: p, label: name } = o;
      return (
        <PickRow
          key={p.id}
          name={name}
          blurb={patronRowLine(p)}
          {...(special(o) && !shut(o) ? { fit: [{ text: SPECIAL_NOTE, warn: true }] } : {})}
          // A class whose hard alignment limit its followers don't meet (fix-patron-class-alignment): the build's closed-row words (cw-8).
          {...(o.fit === 'closed' ? { fit: [{ text: patronNotOpen(klassWord), warn: true }], ...(shut(o) ? { closed: true } : {}) } : {})}
          picked={p.id === picked?.id}
          onPick={() => pickPatron(p.id)}
          onOpen={() => setPatronOpen(p.id)}
          entry={entryOf(p) ?? undefined}
        />
      );
    };
    const open = offered.find((o) => o.patron.id === patronOpen) ?? null;
    const names = {
      spell: (spellId: string) => entryByRef(setting.all, 'spell', spellId)?.name,
      klass: (classId: string) => entryByRef(everyClass, 'class', classId)?.name,
    };
    // The ⓘ entry as #636 built it (picture 15; Francis, 2026-11-12: it stays as built).
    const entryOf = (p: (typeof offered)[number]['patron']) => patronEntry(p, { ...names, words: patronWordsOf(setting, p) }, setting.packs.find((pk) => pk.packId === p.packId)?.name ?? '');
    const entry = open ? entryOf(open.patron) : null;
    return withTip(
      <CreationStep
        onLeave={leaveHere}
        title={words.tile}
        counter={counter}
        // One sentence under the count (14-01), because it carries a consequence: only when a patron here does narrow it.
        why={narrows ? `Your ${words.said} sets or narrows your alignment.` : null}
        help={null}
        onBack={back(() => setStep('class'))}
        // Decide later (the lead's ruling A): the patron goes on the To finish list; it can't reach approval without one.
        decideLater={
          picked
            ? undefined
            : {
                onPick: () => {
                  setPatronLater(true);
                  onward(true);
                },
              }
        }
        hint={keptClosed ?? (picked ? `${picked.name} picked${pickedOffer && special(pickedOffer) ? '. Your GM decides on the review' : ''}` : patronLater ? 'Put off: on your To finish list' : `No ${words.said} yet`)}
        stop={!!keptClosed}
        // Nothing open to pick (every patron closed, a kept one taken off): on, with no pop-up asking for one.
        onNext={() => (keptClosed ? refuse(keptClosed) : picked || patronLater || !anyOpen ? onward() : setPatronAsk(true))}
      >
        {/* Every patron needs the GM's approval (14-07): their rows under one line, no fold. */}
        <div className="pick-rows" role="group" aria-label={`${words.tile}s`}>
          {/* Closed patrons fold after the rest, as closed alignment rows do (cw-8; retest 2, 2026-11-07). */}
          {free.length === 0 ? (
            <>
              {gm.length > 0 && <p className="creation-group__line">{`Every ${words.said} here needs the GM’s approval.`}</p>}
              {gm.map(row)}
              <ApprovalFold key="patron-closed" count={closed.length} more={gm.length > 0}>
                {closed.map(row)}
              </ApprovalFold>
            </>
          ) : (
            <>
              {free.map(row)}
              <ApprovalFold key="patron-approval" count={gm.length + closed.length} more holdsPick={!!pickedOffer && gm.includes(pickedOffer)}>
                {gm.map(row)}
                {closed.map(row)}
              </ApprovalFold>
            </>
          )}
        </div>
        {open && entry && (
          // The ⓘ: the patron's entry as a sheet (as built in #636: its line, the description, then its headings); Pick at the foot.
          <EntryPanel
            name={open.label}
            meta={entry.meta || undefined}
            tagline={entry.tagline || undefined}
            source={entry.source}
            lead={entry.lead || undefined}
            description={entry.description}
            // A closed patron's entry (cp-1): one ▲ line in the row's words, the why plain under it, no heading of its
            // own, and no Pick at its foot (a kept one keeps Picked ✓ to take it off); it closes by its ✕ only.
            headings={entry.headings}
            {...(open.fit === 'closed' ? { closed: patronClosedEntry(open.patron, fitTo.limit, klassWord) } : {})}
            picked={open.patron.id === picked?.id}
            {...(shut(open) ? {} : { onPick: () => pickPatron(open.patron.id) })}
            onClose={() => setPatronOpen(null)}
            asSheet
          />
        )}
        {patronAsk && (
          // Next with none picked (14-05): why the step can't be passed, and the two ways out.
          <PatronFirstDialog
            className={klass.name}
            said={words.said}
            classStep={classTitle}
            onBack={() => {
              setPatronAsk(false);
              setStep('class');
            }}
            onChoose={() => setPatronAsk(false)}
          />
        )}
      </CreationStep>
    );
  }

  // Adjust scores (cr-11): the rule's buttons only, the bank, Undo per trade; a forbidden tap answers in a line.
  if (!adjust || !klass) {
    // Without the rule as data (or a class) there's no step: back to the class.
    return withTip(
      <CreationStep onLeave={leaveHere} title={STEP_TITLES.adjust} counter={counter} why={guideOf('adjust').why} help={null} onBack={() => setStep('class')} hint="Your setting has no trade rule as data" onNext={() => (klass ? finish([]) : setStep('class'))}>
        <p className="auth__meta">Your setting has no adjustment rule as data, so there’s nothing to trade here.</p>
      </CreationStep>
    );
  }
  const guide = guideOf('adjust');
  const bank = bankOf(trades);
  const primes = primesOf(klass);
  const problem = adjustProblem(trades);
  const answer = (why: string) => refuse(why);
  // Option C (ct-3): only the tradeable scores have tiles; a line names the ones kept as rolled.
  const tradeable = tradeableScores(adjust, keys, klass, label);
  // The book's rule in a tile that opens, where the pack marks its words for this step (#2500), of the pack whose rule it
  // is. It says what the app's line, the line on scores no class trades and the help's note said; the score that this
  // class alone keeps is still named. No marks: the step as before.
  const bookRules = stepRules(stepWords(setting, 'adjust'), packSaying(setting, 'abilityAdjustment'));
  const said = bookRules.length > 0;
  const keptAsRolled = keptLine(said ? keptByClass(adjust, tradeable.kept, klass) : tradeable.kept, fullName);
  const xpBands = primeXpBands(setting.rulesSets, klass, scores);
  // The lead names the prime(s) and the rule in one breath (final draft 1, P8; two primes: the pack's line, P10).
  const lead = adjustLead(adjust, klass, setting.rulesSets, fullName);
  // The rule's own note moves behind Help me choose, with its source.
  const ruleNote = adjust.note ? `${adjust.note}${adjust.source ? ` ${adjust.source}` : ''}` : null;
  // A lowering and a raise show in place (92-T: a result the screen shows; was a toast with Undo, Design on #544): the
  // tiles say what they were, the foot says what is left to spend, and each trade's chip ✕ undoes it. No toast.
  const lowerScore = (key: string) => setTrades([...trades, { kind: 'lower' as const, key }]);
  const raise = (key: string) => setTrades([...trades, { kind: 'raise' as const, key }]);
  return withTip(
    <CreationStep
      onLeave={leaveHere}
      title={STEP_TITLES.adjust}
      counter={counter}
      wide
      why={
        said ? null : (
          <>
            <b>{lead.bold}</b>
            {lead.rest}
          </>
        )
      }
      help={said ? null : (ruleNote ?? guide.help)}
      // The prime experience table inside Help me choose (R3-7), the character's band marked; the pack's prose stays the lead.
      helpExtra={xpBands && <PrimeXpTable bands={xpBands} prime={primesOf(klass).length === 1 ? fullName(primesOf(klass)[0]!) : undefined} />}
      onBack={back(() => {
        // Back to Class resets every trade (cr-11), with Undo.
        if (trades.length > 0) {
          const was = trades;
          setTrades([]);
          toast({ text: 'Trades reset.', onUndo: () => setTrades(was) });
        }
        setStep(patronStepShown(setting, klass.packEntryId, alignmentNames) ? 'patron' : 'class');
      })}
      // No scores strip on Adjust (Francis, retest 2, 2026-11-07): the full tiles are the scores here; the strip stays on
      // Kindred and Class (cr-10).
      hint={problem ?? tradesHint(trades)}
      stop={!!problem}
      onNext={() => (problem ? refuse(problem) : finish(trades))}
    >
      <StepRules setting={setting} rules={bookRules} />
      {keptAsRolled && <p className="creation-group__line">{keptAsRolled}</p>}
      <ScoreTiles>
        {keys
          .filter((key) => tradeable.lowerable.includes(key) || tradeable.raisable.includes(key))
          .map((key) => {
            const now = scores[key] ?? 0;
            const prime = primes.includes(key);
            const lower = canLower(adjust, key, now, klass, fullName);
            const raiseOk = canRaise(adjust, key, now, klass, bank, fullName);
            // Only the control the rule allows (final draft 1, Francis 2026-11-07): + on a prime, − on the others, none
            // at or under the floor, with the reason in the tile.
            const lowers = !prime && tradeable.lowerable.includes(key);
            const atFloor = lowers && now <= adjust.floor;
            // The threshold in the direction the tile's control allows (Design on #544): up for a prime's +, down for
            // a −, "now" only for a tile with none.
            // A prime shows its experience instead (Design / Francis, 2026-11-07); its modifier only when the class's
            // experience doesn't say.
            const line = (prime ? primeXpLine(klass, key, setting.rulesSets, scores) : '') || thresholdLine(setting.rulesSets, key, now, prime ? 'up' : lowers && !atFloor ? 'down' : 'none', adjust.floor);
            const words = adjustTileWords(line, atFloor ? (now < adjust.floor ? 'under' : 'at') : null, adjust.floor);
            return (
              <AdjustTile
                key={key}
                label={fullName(key)}
                long={fullName(key)}
                onExplain={() => setExplained(key)}
                value={now}
                // A traded score says what it was (Design on #555: the strip is gone from Adjust).
                was={afterRace[key]}
                words={words.warn ? <WarningLine>{words.text}</WarningLine> : words.text}
                prime={prime}
                // A shown control with nothing banked, or one the rule can't take now, answers why (never disabled).
                lower={lowers && !atFloor ? { label: `−${adjust.lowerBy}`, aria: `Lower ${fullName(key)} by ${adjust.lowerBy}`, onTap: () => (lower.ok ? lowerScore(key) : answer(lower.why)) } : undefined}
                raise={prime ? { label: `+${adjust.raiseBy}`, aria: `Raise ${fullName(key)} by ${adjust.raiseBy}`, onTap: () => (raiseOk.ok ? raise(key) : answer(raiseOk.why)) } : undefined}
              />
            );
          })}
      </ScoreTiles>
      {explained && keys.includes(explained) && (
        <AbilityExplained
          name={fullName(explained)}
          description={abilityDescription(setting.rulesSets, explained)}
          note={abilityNote(setting.rulesSets, explained)}
          value={scores[explained] ?? null}
          words={modifierWords(setting.rulesSets, explained, scores[explained] ?? null)}
          capped={raceScores(rolled, played, limits).capped[explained]}
          onClose={() => setExplained(null)}
        />
      )}
      {/* The trade chips keep the short names ("WIT −2"): many to a row (Design, 2026-11-06); each ✕ undoes its trade. */}
      <TradeChips chips={tradeChips(trades, adjust, label)} onUndo={(n) => setTrades(withoutChip(trades, n))} />
    </CreationStep>
  );
}

/**
 * Picks kept on the device (cw-13), read against the campaign's packs as they are now: the method, kindred and class by
 * id; one the packs no longer have is dropped, and the walk lands on its step with a line saying so. Otherwise it
 * lands where the player left, or on the first pick still missing before it.
 */
function restoreKept(kept: KeptPicks, picks: CreationMethod[], races: ResolvedEntry[], classes: ResolvedEntry[], rulesSets: CampaignSetting['rulesSets'], hasAdjust: boolean) {
  const method = picks.find((m) => m.id === kept.method) ?? (picks.length === 1 ? picks[0]! : null);
  const mode = raceStep(method, races, defaultRace(rulesSets, races) !== null);
  const race = kept.race && mode !== 'none' ? (entryByRef(races, 'race', kept.race.id) ?? null) : null;
  const klass = entryByRef(classes, 'class', kept.klass?.id) ?? null;
  const gone = (name: string) => `${name} isn't in this campaign's rules any more. Pick again.`;
  let step: GuidedStep = kept.step;
  let notice: { step: 'race' | 'class'; text: string } | null = null;
  if (picks.length > 1 && !method) step = 'method';
  else if (kept.race && mode !== 'none' && !race) {
    step = 'race';
    notice = { step: 'race', text: gone(kept.race.name) };
  } else if (kept.klass && !klass) {
    step = 'class';
    notice = { step: 'class', text: gone(kept.klass.name) };
  } else if (step === 'method' && picks.length <= 1) step = 'scores';
  else if (step === 'race' && mode === 'none') step = 'class';
  else if (step === 'adjust' && (!hasAdjust || !klass)) step = 'class';
  else if (step === 'patron' && !klass) step = 'class';
  const klassKept = notice?.step === 'race' ? null : klass;
  return {
    step,
    method,
    race,
    klass: klassKept,
    typed: kept.typed,
    touched: kept.touched,
    trades: klass && notice === null ? kept.trades : [],
    notice,
    // The patron kept with its class (pt-10); one the class isn't offered any more reads as none on the step.
    patron: klassKept ? (kept.patron ?? null) : null,
    patronLater: !!klassKept && !!kept.patronLater,
  };
}

/**
 * The step a resumed walk opens on: Back from Who they are asks for the adjustments; without a trade to make there (no
 * trade rule, or none this class and these scores leave open, as Next decides: cr-3), the Patron step when the class
 * has one (pt-10), else the class. A Patron step for a class with no patron: the class.
 */
function resumedStep(resume: { choice: GuidedChoice; step: GuidedStep }, setting: CampaignSetting, hasAdjust: boolean, alignmentNames: readonly string[] = []): GuidedStep {
  const patronHere = patronStepShown(setting, resume.choice.klass.packEntryId, alignmentNames);
  // A closed patron kept from before opens its step too, for a class whose every patron is closed: it is taken off there.
  const keptHere = !!resume.choice.patron && patronsOffered(setting, resume.choice.klass.packEntryId, alignmentNames).some((o) => o.patron.id === resume.choice.patron?.id);
  if (resume.step === 'patron') return patronHere || keptHere ? 'patron' : 'class';
  if (resume.step !== 'adjust') return resume.step;
  const rule = adjustmentRule(setting.rulesSets);
  const trade = hasAdjust && adjustStepExists(rule, resume.choice.klass, abilityKeys(setting.rulesSets), withRace(resume.choice.rolled, raceAsPlayed(resume.choice.race, resume.choice.klass), scoreLimitsOf(setting.rulesSets)), (key) => key);
  if (trade) return 'adjust';
  // No trade to make: Next went past Adjust scores (cr-3), so Back does too (fix-adjust-scores-skipped, 2026-11-13).
  return patronHere ? 'patron' : 'class';
}

/** The trades a resumed character's scores imply, so Back to the adjustments shows them (lowerings first, then raises). */
function tradesFrom(choice: GuidedChoice, rule: { lowerBy: number; raiseBy: number }, kindredCounts: boolean, limits: ScoreLimits): Trade[] {
  // The race's changes unless the class set the race on a path with no Kindred step (the kindred-as-class path).
  const base = withRace(choice.rolled, kindredCounts ? raceAsPlayed(choice.race, choice.klass) : null, limits);
  const trades: Trade[] = [];
  for (const [key, after] of Object.entries(choice.scores)) {
    const before = base[key];
    if (before === undefined || after === before) continue;
    if (after < before) for (let n = 0; n < Math.round((before - after) / rule.lowerBy); n++) trades.push({ kind: 'lower', key });
  }
  for (const [key, after] of Object.entries(choice.scores)) {
    const before = base[key];
    if (before === undefined || after <= before) continue;
    for (let n = 0; n < Math.round((after - before) / rule.raiseBy); n++) trades.push({ kind: 'raise', key });
  }
  return trades;
}

/**
 * What a score does (cw-11, mockup creation/12 "A tap on Might"): the full name as the pop-up's title, what the ability
 * is in plain words (the pack's `description`, else its `blurb`), what this number does ("At 13: +1 melee, open
 * doors."), then the setting's rules note on it. Read only; ✕ closes.
 */
function AbilityExplained({ name, description, note, value, words, capped, onClose }: { name: string; description: string; note: string; value: number | null; words: string; capped?: CappedScore; onClose: () => void }) {
  return (
    <Dialog label={name} onClose={onClose}>
      {description && <p className="reading"><StyledWords>{description}</StyledWords></p>}
      {value !== null && <p className="reading">{words ? `At ${value}: ${words}.` : `At ${value}, nothing changes in play.`}</p>}
      {note && <p className="reading ability-explained__note"><StyledWords>{note}</StyledWords></p>}
      {!description && !note && <p className="reading">Your setting says nothing more about {name}.</p>}
      {/* A score the kindred's change took past the setting's range (cl-7; 63-C2): the one line, on the info edge. */}
      {capped && (
        <p className="reading ability-explained__capped">
          <b>{`Capped at ${capped.limit}.`}</b> {cappedLine(capped)}
        </p>
      )}
    </Dialog>
  );
}

/** No class open to the pick: the fact only (#1133 R4-52, Francis 2026-12-19: the how-to sentence went). */
export const NO_CLASS_OPEN = 'No class is open to this pick.';

/**
 * "Pick a patron first" (14-05; cs-27, cs-50, picture creation/final 23-H5): Next on the Patron step with none picked.
 * One sentence why, and the two ways out as buttons, the accent outermost: back to the class step (as the pack names
 * it), or choose a patron. A dialog with buttons has no X.
 */
export function PatronFirstDialog({ className, said, classStep, onBack, onChoose, preview = false }: { className: string; said: string; classStep: string; onBack: () => void; onChoose: () => void; preview?: boolean }) {
  return (
    <Dialog label={`Pick ${aOrAn(said)} first`} onClose={onChoose} preview={preview} noClose>
      <p className="reading">{`${aClass(className)} follows ${aOrAn(said)}.`}</p>
      <div className="dialog__actions">
        {/* #1133 R3-14 (Francis, 2026-12-19): back to the class takes the back icon; Choose a patron has none that fits. */}
        <button type="button" className="button-secondary" onClick={onBack}>
          <Icon name="back" size={20} />
          {`Back to ${classStep}`}
        </button>
        <button type="button" className="button-primary" onClick={onChoose}>
          {`Choose ${aOrAn(said)}`}
        </button>
      </div>
    </Dialog>
  );
}
