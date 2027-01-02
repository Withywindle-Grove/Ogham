import { useEffect, useMemo, useState, type FormEvent, type MouseEvent, type ReactNode, useRef } from 'react';
import { useBlockedSheet } from '../ui/BlockedSheet.tsx';
import { loadCampaignSettings, loadNewCharacterRules, setActiveCharacter } from '../core/campaignCommands.ts';
import { hpRequiredOf, joinsAtOnce, startLevelFixedOf, startLevelLimit, startLevelOf } from '../core/campaignSettings.ts';
import { isGm, runCommand, type CurrentUser } from '../core/commands.ts';
import { loadActiveCharacterId, loadMyCharacters, loadSentBackBy, myCharactersOf, parseHpMax, type MyCharacter, type MyCharacterRow, type SentBackBy } from '../core/myCharacters.ts';
import { loadCreationRecord, loadSavedExpertise } from '../core/characterSheet.ts';
import { whenWords } from './SheetParts.tsx';
import type { Db } from '../core/supabase.ts';
import { classXpTable, startingXp } from '../modules/characters/startingXp.ts';
import { createCharacter, deleteCharacter, editCharacter, resubmitCharacter, sendCharacter } from '../modules/characters/commands.ts';
import { handMarks } from '../modules/characters/movement.ts';
import type { OpenCampaign } from './Campaigns.tsx';
import { companiesOf, companiesOn, loadCompanies, type Company } from '../core/companies.ts';
import { CampaignFields, type FieldHelp } from './CampaignFields.tsx';
import { FreeformPage } from './FreeformPage.tsx';
import { madeFreeform } from '../modules/characters/freeform.ts';
import { HpRollRow } from './HpRollRow.tsx';
import { BackstoryTile, NameTile, StartingLevel, WhoTile, levelHint, type Levels } from './WhoFields.tsx';
import { alignmentAbout, conModifierDice, extraLanguagesHint, hpModifierOf, literacyAbout, startingLanguages } from '../modules/characters/guidance.ts';
import { CharacterSheet } from './CharacterSheet.tsx';
import { CampaignHeading } from './CampaignHeading.tsx';
import { PartyList } from './PartyList.tsx';
import { PlayerScreen } from './PlayerScreen.tsx';
import { CampaignGone } from './player/PlayerStates.tsx';
import { YourCharactersSheet } from './playerPage/YourCharactersSheet.tsx';
import { WAITS_FOR_GM, waitsToast } from './switchWords.ts';
import { useOwnSwitch } from './useOwnSwitch.tsx';
import { useWide } from './useWide.ts';
import { DownloadCopyButton, RemoveCharacter } from './RemoveCharacter.tsx';
import { PhotoError, shrinkPortrait } from './image.ts';
import { Portrait, PortraitPicker, type PortraitChoice } from './Portrait.tsx';
import { applyPortrait } from './PortraitSheet.tsx';
import type { CharacterRef } from '../modules/characters/commands.ts';
import {
  fieldInputsFrom,
  fieldSummary,
  loadFieldDefinitions,
  readFieldInputs,
  type FieldDefinition,
  type FieldInputs,
  type FieldValue,
} from '../modules/characters/fields.ts';
import { highestLevelOf } from '../modules/characters/highestLevel.ts';
import { RetiredBanner } from './Retired.tsx';
import { aClass, GuidedCreation, guidedStepCount, kindredAsked, optionOn, type GuidedChoice, type GuidedStep } from './GuidedCreation.tsx';
import { loadCampaignSetting } from './campaignSetting.ts';
import type { CampaignSetting } from '../modules/library/settingInPlay.ts';
import { attackNamed } from './attackNamed.ts';
import { isOwnKindred, kindredAndClassNamed } from '../modules/characters/kindredAndClass.ts';
import { acStyleOf, characterAcBonuses, characterClassAc, creationAcLines, creationAcParts, creationExplainer, scoresOf, settingFills, withCreationAc } from './fromSetting.ts';
import { cardValues } from './sheetDetails.ts';
import { acDirectionStated } from '../modules/characters/play.ts';
import { signedNumber } from '../modules/characters/modifierColumns.ts';
import { pickedBonuses } from './pickedBonuses.ts';
import { classByBookRule } from './spellsLeft.ts';
import { draftRollLabel, recordRoll } from '../core/rolls.ts';
import { StartingGear } from './StartingGear.tsx';
import { LanguagesStep } from './LanguagesStep.tsx';
import { WeaponSkillsStep, weaponSkillsWhy } from './WeaponSkillsStep.tsx';
import { packAndPage } from '../modules/library/sourceTitles.ts';
import { ExpertiseStep, expertiseReviewLine, expertiseSetup, pointWords, sameExpertise } from './ExpertiseStep.tsx';
import { pointsAllowed, pointsSpent, readExpertise, type Expertise } from '../modules/characters/expertise.ts';
import { campaignChoices, setupApprovals, weaponSetup } from './weaponSetup.ts';
import { FirstSpellsStep } from './FirstSpellsStep.tsx';
import { NO_PICKS, bookOf, cleanPicks, firstSpellsPlan, firstSpellsProblem, picksFromBook, spellsStepTitle, spellsStepWhy, type FirstSpellsPicks, type FirstSpellsPlan } from '../modules/characters/firstSpells.ts';
import { setSpellBook, spellsKnown } from '../modules/characters/spellBook.ts';
import { pickedListOf, withSpellList } from '../modules/characters/spellListPick.ts';
import { TraitListStep } from './TraitListStep.tsx';
import { layoutHelp, layoutHints, notAskedAtCreation, laterKeepsPicks, nothingLeftToPick, overPicked, picksToKeep, ownedByTraitList, traitListsOf, pickedGearEntry, traitChoicesProblem, traitLookup, rolledAgain, traitPicksOf, traitPickWords, traitRequired, traitSteps, withoutTraitGrants, withTraitStepsOf, traitHelp, traitValue, traitValues, traitLines, type TraitList, type TraitPick, type TraitStep } from '../modules/characters/traitLists.ts';
import { gearOf } from './gearOf.ts';
import { changeCreation } from './creationRecord.ts';
import { gearSavedAs, settleGear } from './gearSaves.ts';
import { saveToFinish } from './toFinish.ts';
import { languageApprovals, languageDerived, languagesLine, languagesOfPlan, languagesPlan, languagesProblem, languagesStepExists, picksFromSaved, type LanguagePicks } from '../modules/characters/languagesStep.ts';
import { classLiteracyAt } from '../modules/characters/literacy.ts';
import { raceOrClassChanged, redoCreation } from '../modules/characters/redo.ts';
import { undoLatest } from '../core/undo.ts';
import { ownedByWeaponSkills, picksUsed, weaponSkillsOf, type WeaponSkill } from '../modules/characters/weaponSkills.ts';
import { grantedWords, grantTraitGear, traitGearStands, traitUnchanged, undoTraitGear } from './traitGear.ts';
import { entryRollPlan, rolledSpellOf, powerSpell, rolledSpellReview, type RolledSpell } from '../modules/characters/traitSpellRoll.ts';
import { creationTablesOf, DetailsStep, OneTableSheet, useNameRoll } from './KindredTables.tsx';
import { detailLines, detailsOf, detailsStepExists, isLong, nameTablesOf, NO_TABLES, physicalOf, rangeOf, rollWords, rowOf, rowWords, type CharacterDetails } from '../modules/characters/kindredTables.ts';
import { APP_WHY, languageText, laterSteps, packWhy, requiredSteps, settingLanguages, stepGuide, toFinishName, toFinishOf, type GuideStep, withToFinish } from '../modules/characters/creationGuide.ts';
import { abilityKeys, abilityNames, classKindredId, classLevelCap, classRace, holdsAbility, raceAsPlayed, type CreationEntry } from '../modules/characters/creation.ts';
import { classItems, kindredItems } from '../modules/characters/startingGear.ts';
import { GEAR_TITLE, coinsOf, kitsOffered, startingEquipment, startingPicks } from '../modules/characters/startingGear.ts';
import { CreationReview, SEND_OFFLINE, type ReviewBuilt, type ReviewData } from './CreationReview.tsx';
import { averageScoresLine, cantUseLine, exceptionsPart, firstProblem, gearGroups, gearLoadWords, moneyOf, scoresLine, type StepCheck } from './creationReview.ts';
import { characterLoad, readCarried } from '../modules/inventory/carriedReading.ts';
import { showFilled } from '../modules/library/fills.ts';
import { entriesInPlay, fieldsInPlay, fieldsOffFor, fieldUnsure, type FieldFor } from '../modules/library/optionGate.ts';
import { nameFromWords, namesakeSource } from '../modules/library/namesakes.ts';
import { CampaignRules } from './RulesBrowser.tsx';
import { registry } from './services.ts';
import { TopRow } from './TopRow.tsx';
import { CampaignMenuProvider, ShellMenuItems } from './shellMenu.tsx';
import { LogButton } from './campaignLog.tsx';
import { MessagesButton } from './Messages.tsx';
import { MenuItem } from '../ui/MoreMenu.tsx';
import './Characters.css';
import { useLogVersion } from './campaignLog.tsx';
import { playersSceneFromBefore, usePlayersScene } from './useCampaignStore.ts';
import { CastingStatus, equipCheckWith } from './EquipWarning.tsx';
import { StatusMarks, useStatusBook } from './Statuses.tsx';
import { Breakdown, ChoiceCard, GuidedInstruction, StackedButton } from '../ui/parts.tsx';
import { dieOf, RollRow } from '../ui/dice.tsx';
import { forgetKept, keptWhen, keptWords, readKept, type KeptPicks } from './keptCreation.ts';
import { ApprovalFold, AverageStepper, BookType, CreationBar, CreationLeave, CreationLoading, CreationStep, LeaveKeeps, useBackWord, useCreationLeave, useLeaveWord, DerivedFields, DetailRow, EntryPanel, PickGroup, PickRow, StartOverCallout, TableFold, type ReviewPart, type ReviewValue } from '../ui/creation.tsx';
import { alignmentEntry, fieldEntries, languageEntries, type EntryContext } from '../modules/characters/listEntries.ts';
import { languageList } from '../modules/characters/creationGuide.ts';
import { useFoldOpen } from './packOpen.ts';
import { classListOf, creationShown, patronGarbFor, patronInSetting, patronWordsIn } from './patronGarb.ts';
import { garbSwapFailed, swapPatronGarb } from './patronGarbSwap.ts';
import { alignmentClosedReason, alignmentLine, alignmentNamed, alignmentNamesOf, alignmentOffer, alignmentOfferSet, alignmentProblem, alignmentRequirement, alignmentRows, alignmentSetBy, alignmentSetProblem, alsoFillsField, derivedRows, diceRange, filledAt, hpAverageLine, hpFromRoll, hpMinimum, hpProblem, hpReroll, hpWorkedLine, mayAlsoFill, rerollOffered, rollsTwice, tableAlsoFills, tableFields, tablePickToast, whoHint, type HpRoll } from '../modules/characters/whoTheyAre.ts';
import { alignmentVisibility, diceAverage, languageNamer } from '../modules/characters/creationRules.ts';
import { patronWordsOf, patronsWordOf } from '../modules/library/magicTabFields.ts';
import { patronAskedIn, patronProblemIn, patronNameOf, patronAlignmentChange, patronAlignmentOffer, patronAlignmentProblem, offeredPatronApproval, patronFitTo, patronPickToast, patronsFor, type Patron } from '../modules/characters/patrons.ts';
import { APP_HELP, ASK_GM_NOTE, SPECIAL_NOTE, STEP_TITLES, withStepApprovals, type SpecialApproval } from '../modules/characters/creationSteps.ts';
import { alignmentFit, classAlignmentLimit } from '../modules/library/classLimits.ts';
import { stepTitle as guideTitle } from '../modules/characters/creationGuide.ts';

import { BookFaces } from '../ui/BookFaces.tsx';
import { Dialog } from '../ui/Dialog.tsx';
import { ErrorLine } from '../ui/ErrorLine.tsx';
import { Icon } from '../ui/icons.tsx';
import { SectionHeading } from '../ui/SectionHeading.tsx';
import { PinnedNote, ReviewScreen } from '../ui/organisms.tsx';
import { SentBackReview } from '../ui/SentBackReview.tsx';
import { NoticeToast, useErrorToast, useToast, type ToastRequest } from '../ui/ToastHost.tsx';
import { tappedButton, useRefusal } from '../ui/refusal.tsx';
import { loadInventoryAsShown } from '../modules/expedition/magicItemRows.ts';
import type { InventoryLine } from '../modules/inventory/inventory.ts';
import { reviewDetails } from './reviewDetails.ts';
import { creationAcOf, creationMagicOf, magicOf } from './reviewMagic.ts';
import { fromGmWords, givenToMe } from '../modules/characters/giving.ts';
import { FIXABLE, isReviewStep, reviewSections, SHOPPING, stepTitle, stillToDo, type ReviewStep, type StillToDo } from './reviewSections.ts';
import { changedSections, sentBackReview } from './sentBackReview.ts';
import { StillToDoPopUp } from './StillToDoPopUp.tsx';
import { possessive } from '../core/nameWords.ts';
import { entryByRef, idsOfEntry, idsOfRef, resolveReplaced } from '../modules/library/stack.ts';
import { tablesOf } from '../modules/expedition/placeRules.ts';
import { packSaying, stepPage, stepWords } from '../modules/library/stepWords.ts';
import { StepRules } from './StepRules.tsx';
import { StepWords } from '../ui/StepWords.tsx';
import { StyledWords } from '../ui/BookMarks.tsx';
import { choiceWords, sectionWords } from './sectionWords.ts';

/** The spells step's name (cs-2): Magic for glamours, runes and knacks, else the pack's, else "First spells". */
const spellsTitle = (rulesSets: readonly Record<string, unknown>[], plan: FirstSpellsPlan | null) => spellsStepTitle(plan, guideTitle(rulesSets, 'spells', STEP_TITLES.spells));

/** The highest level of this class and kindred, with its line (#2635). */
const highestFor = (klass: CreationEntry, race: CreationEntry | null) =>
  highestLevelOf({ klass: klass.data, classIds: idsOfEntry(klass), className: klass.name, race: raceAsPlayed(race, klass)?.data, raceName: race?.name ?? null });
const HP_HINT = 'Roll for your level at the table and type it, or leave it for your GM.';

/**
 * A card that opens its character from a tap anywhere on it, not only on the name (M4b re-test: it took several
 * taps). Its own controls (the portrait, Remove…) keep their taps; keyboards and screen readers use the Open button.
 */
const opensOnTap = (open?: () => void) =>
  open
    ? {
        'data-opens': '',
        onClick: (event: MouseEvent<HTMLDivElement>) => {
          if (!(event.target as HTMLElement).closest('button, a, input, label, select, textarea, summary, [role="dialog"]')) open();
        },
      }
    : {};
const HP_ERROR = 'HP max must be a whole number of at least 1, or left empty.';
const asRecord = (value: unknown): Record<string, unknown> => (typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : {});
/** A character's saved values for the fields left off a form (`off`), to send back unchanged so they stay saved (of-9, cs-3). */
const keptValues = (fields: unknown, off: ReadonlySet<string> | undefined): Record<string, FieldValue> =>
  off && off.size > 0 ? (Object.fromEntries(Object.entries(asRecord(fields)).filter(([key, value]) => off.has(key) && (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean'))) as Record<string, FieldValue>) : {};
const refOf = (c: MyCharacter): CharacterRef => ({ id: c.id, campaignId: c.campaignId, ownerType: c.ownerType, ownerUserId: c.ownerUserId, approval: c.approval, archived: c.archived, ...(c.dead ? { dead: true } : {}) });
/** What a race or class change clears (cf-7), said in the toast with Undo. */
const CLEARED_WORDS = 'the spells, gear, languages, weapon skills and traits after it are cleared';
/** A class change also clears the hit points (ruled B, amended 2026-11-02: the hit die is the class's). */
const CLASS_CLEARED_WORDS = 'the hit points, spells, gear, languages, weapon skills and traits after it are cleared';

/** The patron a creation record keeps (pt-10), as the guided choice carries it: picked, or put off with Decide later. */
function patronChoiceOf(creation: unknown): Pick<GuidedChoice, 'patron' | 'patronLater'> {
  const record = asRecord(creation);
  const saved = asRecord(record.patron);
  const patron = typeof saved.id === 'string' && saved.id ? { id: saved.id, name: typeof saved.name === 'string' ? saved.name : saved.id } : null;
  return { patron, ...(!patron && toFinishOf(record).includes('patron') ? { patronLater: true } : {}) };
}

/** One part of a sent-back character's pop-up: the name and level, the hit points, the details or the backstory. */
function CharacterFields({
  name,
  level,
  hp,
  backstory,
  onName,
  onLevel,
  onHp,
  onBackstory,
  fieldDefs,
  fieldInputs,
  onField,
  afterName,
  hpAsk,
  only,
  levels,
}: {
  name: string;
  level: number;
  hp: string;
  backstory: string;
  onName: (value: string) => void;
  onLevel: (value: number) => void;
  onHp: (value: string) => void;
  onBackstory: (value: string) => void;
  fieldDefs: FieldDefinition[];
  fieldInputs: FieldInputs;
  onField: (key: string, value: string | boolean) => void;
  /** Shown right under the name (the portrait picker). */
  afterName?: ReactNode;
  /** What the hint says when the campaign wants hit points; left out, they are optional. */
  hpAsk: { hint: string } | undefined;
  /** The review step whose inputs it holds (a sent-back character, B18); all of them when left out. */
  only?: 'who' | 'hp' | 'details' | 'story';
  levels?: Levels;
}) {
  const shows = (part: 'who' | 'hp' | 'details' | 'story') => !only || only === part;
  return (
    <>
      {shows('who') && (
      <>
      <div className="field">
        <label className="label" htmlFor="character-name">
          Name
        </label>
        <input
          id="character-name"
          className="field__input field__input--name"
          type="text"
          autoComplete="off"
          maxLength={80}
          value={name}
          onChange={(event) => onName(event.target.value)}
        />
      </div>
      {afterName}
      <div className="field" role="group" aria-labelledby="character-level-label">
        <span id="character-level-label" className="label">
          Starting level
        </span>
        <StartingLevel level={level} onLevel={onLevel} levels={levels} />
      </div>
      </>
      )}
      {shows('hp') && (
        <div className="field">
          <label className="label" htmlFor="character-hp">
            {hpAsk ? 'Hit points' : 'HP max (optional)'}
          </label>
          <input
            id="character-hp"
            className="field__input field__input--short"
            type="text"
            inputMode="numeric"
            autoComplete="off"
            maxLength={4}
            value={hp}
            onChange={(event) => onHp(event.target.value)}
            aria-describedby="character-hp-hint"
          />
          <p id="character-hp-hint" className="auth__meta">
            {hpAsk ? hpAsk.hint : HP_HINT}
          </p>
        </div>
      )}
      {shows('story') && (
      <div className="field">
        <label className="label" htmlFor="character-backstory">
          Backstory (optional)
        </label>
        <textarea
          id="character-backstory"
          className="field__input field__textarea"
          rows={4}
          maxLength={4000}
          value={backstory}
          onChange={(event) => onBackstory(event.target.value)}
        />
      </div>
      )}
      {shows('details') && <CampaignFields fields={fieldDefs} inputs={fieldInputs} onField={onField} />}
    </>
  );
}

/** The dice for starting HP: the class's hit dice at this level (filled), or its hit die. */
function hitDiceFor(setting: CampaignSetting, choice: GuidedChoice, level: number, fieldDefs: FieldDefinition[]): string | null {
  const { filled } = settingFills(setting, { level, scores: choice.scores, classRef: choice.klass.packEntryId, raceRef: choice.race?.packEntryId ?? null }, fieldDefs);
  if (typeof filled.hitDice === 'string' && filled.hitDice.trim()) return filled.hitDice.trim();
  const die = choice.klass.data.hitDie;
  return typeof die === 'string' && die.trim() ? die.trim() : null;
}

/** The setting's starting money roll (rules set startingMoney, the top one that says), as text; '' when none. */
function startingMoneyOf(rulesSets: readonly Record<string, unknown>[]): string {
  for (const rules of [...rulesSets].reverse()) if (typeof rules.startingMoney === 'string' && rules.startingMoney.trim()) return rules.startingMoney.trim();
  return '';
}

/** The race's and class's languages, once each, for an empty languages field; one named after a field follows it (N7). */
function languagesOf(choice: GuidedChoice, fieldDefs: readonly FieldDefinition[], inputs: FieldInputs, rulesSets: readonly Record<string, unknown>[]): string {
  return startingLanguages([choice.race?.data.languages, choice.klass.data.languages], fieldDefs, inputs, languageNamer(rulesSets));
}

/** What the setting fills in the fields for a guided choice at a level, by field key, as a field shows it; `fields` hold the traits picked. */
function fieldFills(setting: CampaignSetting, choice: GuidedChoice, level: number, fieldDefs: FieldDefinition[], fields: FieldInputs): Record<string, string> {
  const raceRef = choice.race?.packEntryId ?? null;
  const { filled, links } = settingFills(setting, { level, scores: choice.scores, classRef: choice.klass.packEntryId, raceRef, picked: pickedBonuses(setting, { fields, raceRef }, fieldDefs) }, fieldDefs);
  const fills: Record<string, string> = {};
  for (const def of fieldDefs) {
    const name = links.get(def.key);
    // A fill name may reach into a row ("abilityModifiers.WIT.literacy"): filledAt finds it (m5b-0c slice 3).
    const value = name ? filledAt(filled, name) : undefined;
    if (value !== undefined) fills[def.key] = showFilled(value);
  }
  return fills;
}

/**
 * What the rules had filled in a saved draft, by field key (#2102): the saved figure where the draft does not mark it as
 * typed, also when the pack gives another one since; where it does, what the rules give now.
 */
function savedFills(setting: CampaignSetting, choice: GuidedChoice, saved: MyCharacter, fieldDefs: FieldDefinition[]): Record<string, string> {
  const inputs = fieldInputsFrom(fieldDefs, saved.fields);
  const fills = Object.entries(fieldFills(setting, choice, saved.level, fieldDefs, inputs));
  return Object.fromEntries(fills.map(([key, value]) => [key, saved.editedFields.includes(key) ? value : String(inputs[key] ?? '')]));
}

/** What the rules fill at a level in the fields that the player did not change by hand. */
function linkedFills(setting: CampaignSetting, character: MyCharacter, atLevel: number, current: FieldInputs, fieldDefs: FieldDefinition[]): FieldInputs {
  const { filled, links } = settingFills(setting, { level: atLevel, scores: scoresOf(setting, character.fields, character.creation), classRef: character.classRef, raceRef: character.raceRef, picked: pickedBonuses(setting, { fields: current, raceRef: character.raceRef }, fieldDefs) }, fieldDefs);
  const gave: FieldInputs = {};
  for (const def of fieldDefs) {
    const name = links.get(def.key);
    if (name && filled[name] !== undefined && !character.editedFields.includes(def.key)) gave[def.key] = showFilled(filled[name]!);
  }
  return gave;
}

/**
 * A character that was sent back, with the figures that the rules fill at the level it has now (#672): the GM may have
 * asked for another level, and its saved figures are those of the old one. The same object when nothing differs.
 */
function atItsLevel(character: MyCharacter, setting: CampaignSetting, fieldDefs: FieldDefinition[]): MyCharacter {
  if (character.approval !== 'rejected' || !character.classRef) return character;
  const inputs = fieldInputsFrom(fieldDefs, character.fields);
  const gave = linkedFills(setting, character, character.level, inputs, fieldDefs);
  const values = readFieldInputs(fieldDefs, { ...inputs, ...gave });
  const changed = values.ok ? Object.keys(gave).filter((key) => values.values[key] !== undefined && String(gave[key]) !== String(inputs[key] ?? '')) : [];
  if (!values.ok || changed.length === 0) return character;
  return { ...character, fields: { ...asRecord(character.fields), ...Object.fromEntries(changed.map((key) => [key, values.values[key]])) } };
}

/** The GM's words on a character that was sent back (clo-2, 22-G5): "Your GM asks for a change", and "Maren, your GM, today". A GM who never chose a name is "Your GM" (nm-1). */
function SentBackNote({ note, by }: { note: string; by: SentBackBy | null }) {
  const when = by ? whenWords(by.at) : '';
  return (
    <PinnedNote from="your GM" title="Your GM asks for a change" by={by ? `${by.name ? `${by.name}, your GM` : 'Your GM'}${when ? `, ${when}` : ''}` : undefined}>
      <p>{note || "No note. Check with your GM, change what's needed, and send it again."}</p>
    </PinnedNote>
  );
}

/** On the sent-back review, before creation's ⋯, which holds neither (#2501). */
function SentBackBar() {
  return (
    <>
      <MessagesButton />
      <LogButton />
    </>
  );
}

/**
 * A new character's starting level from the campaign's setting (B21, ruled 2026-10-25): set by the campaign
 * ("You start at level N") or proposed by the player with a stepper, and what the line under it says.
 */
function levelChoice(settings: Record<string, unknown>, lowest: number, level: number): { max: number | null; hint: string } {
  const start = startLevelOf(settings);
  const max = startLevelLimit(start, lowest, startLevelFixedOf(settings));
  const then = !joinsAtOnce(settings, level, lowest) ? ' Your GM approves it.' : '';
  if (start === 'one') return { max, hint: `Everyone starts at the beginning.${then}` };
  if (start === 'lowest') return { max, hint: `The level of the lowest active character.${then}` };
  if (start === 'fixed') return { max, hint: `The level set for this campaign.${then}` };
  return { max, hint: `The party's lowest is level ${lowest}. Propose another and your GM decides.` };
}

/**
 * The toast when a character joins the party at once (walk fix, ruled 2026-11-12). Only a player's first approved
 * character becomes active by itself (05); when they already play another, the toast offers "Play as <name>": the
 * same switch as Your characters, with its rules, its result shown as a toast. Nothing changes until it's tapped.
 */
async function joinedToast(db: Db, user: CurrentUser, campaignId: string, character: { id: string; name: string }, show: (toast: ToastRequest) => void): Promise<ToastRequest> {
  const text = `${character.name} has joined the party.`;
  const active = await loadActiveCharacterId(db, campaignId, user.id);
  if (!active || active === character.id) return { text };
  const playAs = async () => {
    const target = { id: character.id, ownerUserId: user.id, approval: 'approved', archived: false };
    const result = await runCommand(registry, db, user, setActiveCharacter, { campaignId, character: target });
    if (!result.ok) show({ text: result.message, error: true });
    else show({ text: result.value.waiting ? waitsToast(character.name) : `${character.name} is now your active character.` });
  };
  return { text, action: { label: `Play as ${character.name}`, run: () => void playAs() } };
}

// "Who are they?": with setting rules that have classes, Guided (scores, race, class, adjustments, then this form,
// filled in) or Freeform first (ruled 2026-10-25); without, freeform only. Then "… is ready". Every creation step's
// Leave (cw-11) goes where Save and leave goes.
export function CreateCharacter(props: Omit<Parameters<typeof CreateCharacterSteps>[0], 'onStartOver' | 'onSentBack'>) {
  // Start over (final drafts D): the draft is deleted, and creation begins again at step 1, nothing kept.
  const [round, setRound] = useState(0);
  // Sent back: the GM's note on the review and on every step opened from it, until it goes again (sb-2).
  const [note, setNote] = useState<ReactNode>(null);
  return (
    // Creation's ⋯ carries the app's own menu (final draft 9): on a phone the app's row hides while creating.
    <CreationLeave onLeave={props.onLeave ?? props.onDone} menu={<ShellMenuItems />} note={note}>
      <CreateCharacterSteps key={round} {...props} draft={round === 0 ? props.draft : undefined} onStartOver={() => setRound((n) => n + 1)} onSentBack={(character, by) => setNote(<SentBackNote note={character.reviewNote} by={by} />)} />
    </CreationLeave>
  );
}

function CreateCharacterSteps({
  db,
  user,
  campaign,
  draft,
  onDone,
  onLeave = onDone,
  onStartOver,
  onSentBack,
}: {
  db: Db;
  user: CurrentUser;
  campaign: OpenCampaign;
  /** A guided draft reopened from Your characters (m5b-0c slice 7), or a guided character that the GM sent back (#672): it opens on its review, every step as saved. */
  draft?: MyCharacter;
  onDone: () => void;
  /** After Start over deleted the draft (final drafts D): creation again from step 1. */
  onStartOver: () => void;
  /** A character that was sent back has been read: its note, and who sent it. */
  onSentBack: (character: MyCharacter, by: SentBackBy | null) => void;
  /** Save and leave on the review (defaults to onDone). */
  onLeave?: () => void;
}) {
  const sentBack = draft?.approval === 'rejected';
  const [name, setName] = useState('');
  // The level (#2102). Once the draft is saved its own level is the one that counts, and the steps and the review go by
  // it; `who` holds the one being changed on Who they are, and goes when that step closes, by whatever way out.
  const [newLevel, setNewLevel] = useState(1);
  const [draftLevel, setDraftLevel] = useState<number | null>(draft?.level ?? null);
  const [who, setWho] = useState<{ level: number } | null>(null);
  const [hp, setHp] = useState('');
  // Whether the hit points' average stepper was touched (final drafts A5, C): untouched, the average stands and the
  // draft says so ("the average, not rolled"). A flag, never a comparison of values.
  const [hpTouched, setHpTouched] = useState(false);
  /** Back to the untouched average (a new class's die, a roll kept on the draft, Roll again). */
  const resetHp = () => {
    setHp('');
    setHpTouched(false);
  };
  /** Saved on the draft: that figure stands, and the box is empty until a new roll is typed (#2124). */
  const hpSaved = (saved: number | null | undefined) => {
    if (saved) setKeptHp(saved);
    resetHp();
  };
  // The roll the player chose to keep after the re-roll callout (cf-1): the callout stays hidden for it.
  const [keptRoll, setKeptRoll] = useState<string | null>(null);
  // A derived field tapped on Who they are (bq-2): its breakdown.
  const [breakdown, setBreakdown] = useState<{ title: string; lines: string[] } | null>(null);
  const [backstory, setBackstory] = useState('');
  const [busy, setBusy] = useState(false);
  // Table 92-T: a refusal (known at once, or back while the tapped button is on screen) is the pop-up from that button,
  // else an error toast; `setError(null)` clears nothing, the pop-up goes at the next tap.
  const { tip: refusalTip, refuse, failed: refusedBack } = useRefusal();
  const setError = (message: string | null) => {
    if (message) refusedBack(message, tappedButton());
  };
  /** A step's save refused by the server: from the step's tapped button while it is on screen, else an error toast. */
  const stepFailed = (message: string) => refusedBack(message, tappedButton());
  // Who they are's send that failed (follow-up E, mockup creation/13): on the foot's ▲ line, Next the retry; offline
  // says so in its own words.
  const [sendFailed, setSendFailed] = useState<string | null>(null);
  const [sent, setSent] = useState<string | null>(null);
  const [campaignFields, setFieldDefs] = useState<FieldDefinition[]>([]);
  const [fieldInputs, setFieldInputs] = useState<FieldInputs>({});
  const [portrait, setPortraitChoice] = useState<PortraitChoice>(null);
  const setSentNote = useErrorToast();
  const [joined, setJoined] = useState(false);
  const [rules, setRules] = useState<{ settings: Record<string, unknown>; lowest: number } | null>(null);
  const [setting, setSetting] = useState<CampaignSetting | null>(null);
  const [path, setPath] = useState<'start' | 'guided' | 'form' | null>(null);
  // Picks this player left in this campaign on this device (cw-13), offered before anything else; never for a draft.
  const [keptPicks, setKeptPicks] = useState<KeptPicks | null>(() => (draft ? null : readKept(user.id, campaign.id)));
  const [continueKept, setContinueKept] = useState(false);
  // Continue's sheet closed with ✕ (final drafts F): the start screen, the picks still kept.
  const [keptAside, setKeptAside] = useState(false);
  const [chosen, setChosen] = useState<GuidedChoice | null>(null);
  // The kindred and the class picked on the Freeform page (#2403), by id; '' while not picked.
  const [typedKindred, setTypedKindred] = useState('');
  const [typedClass, setTypedClass] = useState('');
  // No level above the class's highest (B21, #2635; the race may lower it), set by the campaign or proposed, guided or
  // Freeform. A saved draft's level stands as saved until it is changed.
  const klassNow = chosen?.klass ?? entryByRef(setting?.all, 'class', typedClass);
  const raceNow = chosen ? chosen.race : entryByRef(setting?.all, 'race', typedKindred);
  const highest = klassNow ? highestFor(klassNow, raceNow ?? null) : null;
  const cap = highest?.level ?? null;
  const level = who?.level ?? draftLevel ?? Math.min(newLevel, cap ?? Infinity);
  // A field whose option is off isn't asked (of-9), nor one not for the class or kindred picked (cs-3, `forClasses`,
  // `forRaces`); the values of both stay in the inputs and are sent back as they were, so they stay saved.
  const fieldsWho = chosen ? { classRef: chosen.klass.packEntryId, raceRef: chosen.race?.packEntryId ?? null } : { classRef: typedClass || null, raceRef: typedKindred || null };
  const fieldsOffNow = fieldsOffFor(setting, fieldsWho);
  // One for some classes or kindreds only is not asked for while theirs isn't known (#2658): Freeform may leave it empty.
  const fieldDefs = fieldsInPlay(campaignFields, fieldsOffNow).map((f) => (f.required && fieldUnsure(setting?.fieldsFor?.get(f.key), fieldsWho) ? { ...f, required: false } : f));
  // On the Freeform page a score has its full name, as in every creation step; a name of the GM's own stays (#2403).
  const typedFields = () => {
    const nameOf = abilityNames(setting?.rulesSets ?? [], fieldDefs);
    const keys = abilityKeys(setting?.rulesSets ?? []);
    return fieldDefs.map((f) => {
      const ability = keys.find((key) => holdsAbility(f.key, key));
      return ability ? { ...f, label: nameOf(ability).long } : f;
    });
  };
  /** The values of the fields hidden for this character (as typed or saved), to keep them saved. */
  const hiddenValues = (inputs: FieldInputs) => {
    const read = fieldsOffNow && fieldsOffNow.size > 0 ? readFieldInputs(campaignFields.filter((f) => fieldsOffNow.has(f.key)), inputs) : null;
    return read?.ok ? read.values : {};
  };
  // A field fed by a table opened on Who they are (the knight's liege, cs-3), by key.
  const [tableOpen, setTableOpen] = useState<string | null>(null);
  // A table field's row opened to read (cw-5: a liege's house, its entry with Pick at its foot).
  const [tableRowOpen, setTableRowOpen] = useState<{ key: string; at: number } | null>(null);
  // Going back into the guided steps from "Who are they?" (Back: the adjustments; Change: the class), with what was chosen.
  const [resumeAt, setResumeAt] = useState<GuidedStep | null>(null);
  // The Undo of a first class Pick that moved on to "Who are they?" (ct-1): the class step again with nothing picked.
  const [resumeUnpick, setResumeUnpick] = useState(false);
  // What the setting filled into linked fields last, so a value the player changed is kept (and marked edited).
  const [filledInputs, setFilledInputs] = useState<Record<string, string>>({});
  const [money, setMoney] = useState('');
  // After a guided character is made (a draft): the steps that follow "Who are they?" in the pack's order (ruled
  // 2026-11-01, ⚑ 2): its starting gear (ruled 2026-10-25) and its languages (M5b step 0); then the review.
  // The steps after "Who are they?": a guide step, or one trait list ("trait:<list id>"; M5b step 0b).
  // `review`: the step was opened from the review (Change ›, Do it now ›): no counter, and Next or Back returns there.
  // `back`: reached by Back (final drafts F): a step with nothing to ask says why instead of moving on.
  const [later, setLater] = useState<{ character: CharacterRef; creation: Record<string, unknown>; steps: string[]; at: number; review?: boolean; back?: boolean } | null>(null);
  // First spells' picks (m5b-0c slice 4), kept here so Back keeps them.
  const [spellPicks, setSpellPicks] = useState<FirstSpellsPicks>(NO_PICKS);
  // A guided character is a draft until it's sent from the review, after the gear (ruled 2026-10-26).
  const [drafted, setDrafted] = useState<string | null>(draft?.id ?? null);
  // The review (cr-18, m5b-0c slice 7): the draft, re-read after each change; Who they are changed from it edits the
  // draft instead of making one (`whoChange`); a reopened draft's hit points stay as saved until a new roll is typed.
  const [draftRef, setDraftRef] = useState<CharacterRef | null>(draft ? refOf(draft) : null);
  // One exit button (follow-up E, nit 4): once the draft exists the top button reads "Save and leave".
  useLeaveWord(draftRef ? 'Save and leave' : 'Leave');
  const hostLeave = useCreationLeave();
  const whoChange = who !== null;
  const [keptHp, setKeptHp] = useState<number | null>(null);
  const [savedPortrait, setSavedPortrait] = useState<string | null>(draft?.portraitAssetId ?? null);
  const [reviewVersion, setReviewVersion] = useState(0);
  // An alignment row's entry, opened from its text on Who they are (ct3-11).
  const [alignmentOpen, setAlignmentOpen] = useState<string | null>(null);
  // A closed alignment row's explanation (cw-8).
  const [alignmentClosed, setAlignmentClosed] = useState<string | null>(null);
  // A closed alignment asked for with Ask the GM to allow it (final drafts C, ⚑3): picked and flagged.
  const [alignmentAsked, setAlignmentAsked] = useState<string | null>(null);
  // Derived fields on Who they are start folded on every width; this device remembers how they were left (cw-7).
  const [derivedOpen, setDerivedOpen] = useFoldOpen('derived');
  const [resumed, setResumed] = useState(!draft);
  // Change › on Scores, Race or Class from the review (cf-7, follow-up C): the draft being redone, as saved when the
  // step was opened; the re-walk runs on the guided steps with every value kept, then `creation.redo` writes it.
  const [redo, setRedo] = useState<{ ref: CharacterRef; character: MyCharacter } | null>(null);
  // What Send said last of what can't go in the pack (#1986): said once, and the next tap sends.
  const gearTold = useRef('');
  // After a race or class change (ruled B, 2026-11-02): Who they are first, for the new hit-point roll, then these steps.
  const [afterWho, setAfterWho] = useState<{ character: CharacterRef; creation: Record<string, unknown>; steps: string[] } | null>(null);
  // Walking back before the review (ct3-5): Back from the first step after Who they are reopens it on the draft, and
  // its Back the guided steps (as a redo); going forward again picks up the same steps, every pick kept.
  const [walkBack, setWalkBack] = useState(false);
  // The one place the walk back ends (cs-39a, #750 review round 2): whenever the review is on screen, by whatever road
  // (Next from the last step, Back and forward again, Change and its finish, a changed kindred or class or its Undo, a
  // setting with nothing after Who they are), nothing is being walked back any more, so a step the review's Change opens
  // is one again. The same condition the review is drawn under (below, "the review comes last"). Start over remounts
  // these steps (CreateCharacter's key), which starts the flag afresh.
  const reviewShown = !!(drafted && chosen && setting && draftRef && !whoChange && !later && !redo);
  // Set during render, not in an effect (React's "adjusting state when something changes"): the review never draws a
  // frame with the flag still set, and nothing cascades.
  if (reviewShown && walkBack) setWalkBack(false);
  // A step opened from the review (Change, Do it now) says where its Back goes: "Back to review" (P22, 2026-11-06).
  // The guided steps' redo says it itself (GuidedCreation).
  // Freeform with no Guided to go back to: Back leaves, so it is not "Back to the step before".
  const freeformOnly = path === 'form' && !chosen && !setting?.all.some((e) => e.kind === 'class');
  // The sent-back review's goes to Your characters.
  useBackWord(!!later?.review || (whoChange && !walkBack) ? 'Back to review' : freeformOnly || (sentBack && reviewShown) ? 'Back' : null);
  const toast = useToast();

  // What a step after "Who are they?" has picked but not saved yet, so Back keeps it (cr-2; m5b-0c slice 6).
  const [stepPicks, setStepPicks] = useState<{ languages?: LanguagePicks; weaponSkills?: WeaponSkill[]; expertise?: Expertise; traits?: Record<string, TraitPick[]>; traitSpells?: Record<string, RolledSpell | null>; details?: CharacterDetails }>({});
  // The steps after "Who are they?" whose picks changed since they were last saved: Save and leave saves these (#2653).
  const [unsaved, setUnsaved] = useState<readonly string[]>([]);
  const touch = (step: string) => setUnsaved((was) => (was.includes(step) ? was : [...was, step]));
  // A trait list's saves go one after the other: two at once (Next, then Back and Save and leave) would give its gear twice.
  const traitSaveRef = useRef<Promise<unknown>>(Promise.resolve());
  // The lists whose pick is saved and whose gear could not go in: the next Save and leave tries again.
  const gearOwedRef = useRef(new Set<string>());
  const settled = (step: string) => setUnsaved((was) => (was.includes(step) ? was.filter((s) => s !== step) : was));
  // A draft reopened (m5b-0c slice 7): the choice, the values and the picks as saved, so every step and the review
  // read them as if the walk had just ended. Without its class in the setting it stays on the older review (below).
  function resumeDraft(saved: MyCharacter, setting: CampaignSetting, fieldDefs: FieldDefinition[]) {
    setResumed(true);
    const found = atItsLevel(saved, setting, fieldDefs);
    const creation = asRecord(found.creation);
    const klass = entryByRef(setting.all, 'class', found.classRef);
    if (!klass) return;
    const race = found.raceRef ? (entryByRef(setting.all, 'race', found.raceRef) ?? null) : null;
    const numbers = (value: unknown) => Object.fromEntries(Object.entries(asRecord(value)).filter((pair): pair is [string, number] => typeof pair[1] === 'number'));
    const choice: GuidedChoice = {
      method: typeof creation.method === 'string' ? creation.method : null,
      race,
      klass,
      rolled: numbers(creation.rolled),
      scores: numbers(creation.scores),
      ...(Array.isArray(creation.scoresAverage) ? { scoresAverage: creation.scoresAverage.filter((k): k is string => typeof k === 'string') } : {}),
      ...(Array.isArray(creation.specialApprovals) ? { special: creation.specialApprovals as SpecialApproval[] } : {}),
      ...(typeof creation.overrideReason === 'string' ? { reason: creation.overrideReason } : {}),
      ...patronChoiceOf(creation),
    };
    setChosen(choice);
    setName(found.name);
    setDraftLevel(found.level);
    setBackstory(found.backstory);
    setKeptHp(found.hpMax);
    // What the rules filled, so a value the player changed is still told apart (keep-or-use, edited fields).
    setFilledInputs(savedFills(setting, choice, found, fieldDefs));
    setFieldInputs(fieldInputsFrom(fieldDefs, found.fields));
    if (typeof creation.startingMoney === 'number') setMoney(String(creation.startingMoney));
    setUnsaved([]);
    setStepPicks({ weaponSkills: weaponSkillsOf(found.weaponSkills), expertise: readExpertise(found.expertise), details: detailsOf(found.fields) });
    const plan = firstSpellsPlan(classByBookRule(setting, klass, scoresOf(setting, found.fields, found.creation)), found.level, { spells: setting.all.filter((e) => e.kind === 'spell'), lists: entriesInPlay(setting.all).filter((e) => e.kind === 'spellList'), tables: entriesInPlay(setting.all).filter((e) => e.kind === 'table'), choices: campaignChoices(setting) }, raceAsPlayed(race, klass), patronInSetting(setting, found.creation), classListOf(setting, found), pickedListOf(found.creation));
    if (plan) setSpellPicks(picksFromBook(plan, spellsKnown(found.spellBook)));
    setPath('form');
  }

  useEffect(() => {
    let current = true;
    loadFieldDefinitions(db, campaign.id).then(
      (found) => current && found && setFieldDefs(found),
      () => undefined,
    );
    // The campaign's new-character settings; a new character starts at the most it may (ruled 2026-10-25).
    void loadNewCharacterRules(db, campaign.id).then((found) => {
      if (!current || !found) return;
      setRules(found);
      setNewLevel(startLevelLimit(startLevelOf(found.settings), found.lowest, startLevelFixedOf(found.settings)) ?? found.lowest);
    });
    // Guided is offered when the setting rules have classes; until they're read (or without them), freeform.
    void loadCampaignSetting(db, user.id, campaign.id).then((found) => {
      if (!current) return;
      setSetting(found);
      setPath((was) => was ?? (found?.all.some((e) => e.kind === 'class') ? 'start' : 'form'));
    });
    // A draft reopened: its values once the setting and the fields are both in.
    if (draft) {
      void Promise.all([loadFieldDefinitions(db, campaign.id).catch(() => null), loadCampaignSetting(db, user.id, campaign.id)]).then(([defs, found]) => {
        if (!current) return;
        if (found) resumeDraft(draft, found, defs ?? []);
        else setResumed(true);
      });
    }
    return () => {
      current = false;
    };
    // Once per campaign (a reopened draft is read once, as it opens).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [db, campaign.id, user.id]);
  /**
   * The setting's fills for the guided choice at a level: linked fields follow until the player edits them. `before`:
   * what the rules had filled in `base`, so a figure of theirs is told from one the player typed.
   */
  function refill(choice: GuidedChoice, atLevel: number, base: FieldInputs, before = filledInputs) {
    if (!setting) return base;
    const next = fieldFills(setting, choice, atLevel, fieldDefs, base);
    const updated = { ...base };
    for (const [key, value] of Object.entries(next)) if (base[key] === undefined || base[key] === '' || base[key] === before[key]) updated[key] = value;
    setFilledInputs(next);
    setFieldInputs(updated);
    return updated;
  }
  /**
   * `next` holds other trait picks than the screen does (#2662): the fields whose fill they change follow, save one the
   * player changed. A trait's step comes after the fills of `refill`. `keep` puts both on the screen, once saved.
   * `from`: what stood before these picks; when Save and leave saves two lists at once, the second starts from the
   * first one's saved fields, which the screen does not hold yet.
   */
  function afterPicks(next: FieldInputs, from = fieldInputs): { inputs: FieldInputs; keep: () => void } {
    const changed: Record<string, string> = {};
    if (chosen && setting) {
      const was = fieldFills(setting, chosen, level, fieldDefs, from);
      const filled = from === fieldInputs ? filledInputs : was;
      const now = fieldFills(setting, chosen, level, fieldDefs, next);
      // A figure only the old pick gave is in `was` alone: its field empties.
      for (const key of new Set([...Object.keys(was), ...Object.keys(now)])) if (now[key] !== was[key] && String(next[key] ?? '') === (filled[key] ?? '')) changed[key] = now[key] ?? '';
    }
    const inputs = { ...next, ...changed };
    const keep = () => {
      setFieldInputs(inputs);
      setFilledInputs((now) => ({ ...now, ...changed }));
    };
    return { inputs, keep };
  }
  /** The screen as the draft is saved (#2102): its level, its fields (the hidden ones' too, cs-3) and what the rules filled in them. */
  function showSaved(saved: MyCharacter, choice = chosen) {
    setDraftLevel(saved.level);
    setFieldInputs(fieldInputsFrom(campaignFields, saved.fields));
    if (choice && setting) setFilledInputs(savedFills(setting, choice, saved, fieldDefs));
  }
  const changeLevel = (value: number) => {
    if (busy) return; // The level being saved is the one that counts (#2102).
    if (who) setWho({ level: value });
    else setNewLevel(value);
    if (chosen) refill(chosen, value, fieldInputs);
  };
  // Sent back, the level is between the player and the GM, who may have asked for another: no starting level of the campaign's holds it.
  const setLevels = rules ? (sentBack ? { max: null, hint: levelHint(undefined) } : levelChoice(rules.settings, rules.lowest, level)) : undefined;
  const levels = setLevels && { ...setLevels, max: setLevels.max !== null && cap !== null ? Math.min(cap, setLevels.max) : setLevels.max, highest };
  const atOnce = rules && !sentBack ? joinsAtOnce(rules.settings, level, rules.lowest) : false;
  // HP only when a sheet layout asks (ruled 2026-10-24): the dice from the class at this level, rolled at the table.
  const hitDice = chosen && setting ? hitDiceFor(setting, chosen, level, fieldDefs) : null;
  // What the setting fills for this choice at this level (A5): the HP line's modifier, the language hint.
  // The expertise points picked so far (G-208): the class skills' figures follow them.
  const settingFilled = chosen && setting ? settingFills(setting, { level, scores: chosen.scores, classRef: chosen.klass.packEntryId, raceRef: chosen.race?.packEntryId ?? null, picked: pickedBonuses(setting, { fields: fieldInputs, raceRef: chosen.race?.packEntryId ?? null }, fieldDefs), ...(stepPicks.expertise ? { expertise: stepPicks.expertise } : {}) }, fieldDefs) : null;
  const baseFills = settingFilled?.filled ?? {};
  // The kindred's, class's and picked traits' AC bonuses (cs-7, pp-14): those that count unarmoured join creation's AC
  // and its parts, the traits picked so far included, so a new character's AC matches the sheet's (review of #651, #626).
  const acBonuses = chosen && setting ? characterAcBonuses(setting, { level, classRef: chosen.klass.packEntryId, raceRef: chosen.race?.packEntryId ?? null }, pickedBonuses(setting, { fields: fieldInputs, raceRef: chosen.race?.packEntryId ?? null }, fieldDefs)) : [];
  // The class's armour class by level (pp-8): creation's base with nothing worn, as the sheet's.
  const classAc = chosen && setting ? characterClassAc(setting, { level, classRef: chosen.klass.packEntryId }) : null;
  const guidedFills = chosen && setting ? withCreationAc(setting, baseFills, fieldDefs, acBonuses, classAc) : {};
  // AC's parts beside it on Derived fields (ct-5), when the AC is the unarmoured one worked out at creation.
  const acParts = setting && baseFills.ac === undefined && guidedFills.ac !== undefined ? creationAcParts(setting, guidedFills, (key) => abilityNames(setting.rulesSets, fieldDefs)(key).long, acBonuses, classAc) : null;
  // And what the race says beside a figure (a save's bonus by CON, a skill target in a situation; fills.ts raceNotes).
  const derivedNotes: Record<string, string> = { ...(settingFilled?.notes ?? {}), ...(acParts ? { ac: acParts } : {}) };
  // The attack is named as the sheet names it: never by the descending word where a higher armour class is better (124-7).
  const derivedDefs = attackNamed(setting, fieldDefs);
  const derivedFills = setting && typeof guidedFills.attack === 'number' && acDirectionStated(setting.rulesSets, acStyleOf(setting)) === 'ascending' ? { ...guidedFills, attack: signedNumber(guidedFills.attack) } : guidedFills;
  // A derived field's breakdown (bq-2: every worked-out figure tappable wherever it appears): the full sheet's words,
  // from the draft's picks; AC worked out at creation reads as the AC tile's pop-up, nothing worn yet.
  const explainDraft = chosen && setting ? creationExplainer(setting, { level, scores: chosen.scores, classRef: chosen.klass.packEntryId, raceRef: chosen.race?.packEntryId ?? null }, guidedFills, settingFilled, fieldDefs) : null;
  const derivedBreakdown = (key: string, label: string): { title: string; lines: string[] } | null => {
    const fill = fieldDefs.find((f) => f.key === key)?.fill?.trim();
    if (!fill || !explainDraft || !setting) return null;
    return { title: label, lines: fill === 'ac' && acParts ? creationAcLines(setting, baseFills, fieldDefs, acBonuses, classAc) : explainDraft(fill) };
  };
  // From a level whose class row stops the hit point modifier (#562), only the dice earned before the stop keep it
  // (Francis, sitting C, 9 December): the sum under the roll counts it on those dice only.
  const earlierDice = chosen ? conModifierDice(chosen.klass.data, level) : null;
  const hpScoreModifier = chosen && (earlierDice === null || earlierDice.count > 0) ? hpModifierOf(guidedFills) : null;
  const hpAsk = !!rules && hpRequiredOf(rules.settings);
  // Who they are (cr-12): the roll typed, the class's dice and the HP modifier shown, the pack's minimum applied.
  // The modifier's ability by its full name ("for your Grit", after-test A7/A9).
  const hpModifier = hitDice ? hpScoreModifier : null;
  // The kindred's trait that rolls each hit die twice (124-3a, 3S; clw-6).
  const hpTwice = chosen ? rollsTwice(raceAsPlayed(chosen.race ?? null, chosen.klass)?.data, level) : null;
  const hpRule: HpRoll | null =
    chosen && setting && hpAsk
      ? {
          dice: hitDice ?? '',
          modifier: hpModifier && { ...hpModifier, ability: abilityNames(setting.rulesSets, fieldDefs)(hpModifier.ability).long, ...(typeof chosen.scores[hpModifier.ability] === 'number' ? { score: chosen.scores[hpModifier.ability] } : {}) },
          minimum: hitDice ? hpMinimum(setting.rulesSets, hitDice) : null,
          ...(earlierDice && earlierDice.count > 0 ? { modifierDice: earlierDice } : {}),
          ...(hpTwice ? { twice: hpTwice } : {}),
        }
      : null;
  // The die's average, prefilled in the stepper until touched (final drafts A5, C); null without dice.
  const hpAverage = hpRule?.dice ? diceAverage(hpRule.dice) : null;
  // A reopened draft keeps its saved hit points while nothing new is entered (m5b-0c slice 7).
  const hpKeptNow = whoChange && hp.trim() === '' && keptHp !== null;
  // The average left as it was: it counts as the roll, flagged on the draft.
  const hpLeftAverage = !hpTouched && hpAverage !== null && !hpKeptNow;
  // The roll that counts: what was entered, else the average while untouched.
  const hpText = hpLeftAverage ? String(hpAverage) : hp;
  // The alignment as option rows with the pack's notes (cr-12), when the campaign keeps one and the setting names them.
  const alignmentField = fieldDefs.find((def) => def.key.toLowerCase() === 'alignment' && !def.hidden) ?? null;
  const alignments = chosen && setting && alignmentField ? alignmentRows(alignmentField.choices, setting.rulesSets) : [];
  // Their names, before a class is chosen too: the Patron step crosses each patron with the class's limit against them (fix-patron-class-alignment).
  const alignmentNames = setting ? alignmentNamesOf(fieldDefs, setting.rulesSets) : [];
  // The class's alignment limit (cs-3, rc-5): a hard one leaves the others out with a line; a soft one flags them.
  const alignmentLimit = chosen ? classAlignmentLimit(chosen.klass.data) : null;
  const klassWord = chosen?.klass.name.toLowerCase() ?? '';
  const alignmentOffered = alignmentOffer(alignments, alignmentLimit, klassWord);
  const alignmentPicked = (inputs: FieldInputs) => (alignmentField && typeof inputs[alignmentField.key] === 'string' ? String(inputs[alignmentField.key]) : '');
  /**
   * A closed alignment taken by Ask the GM to allow it (final drafts C, ⚑3): asked here, or flagged on the draft
   * already (a reopened draft). It stays flagged for the GM instead of blocking Next.
   */
  const alignmentAskedFor = (value: string) => !!value && (alignmentAsked === value || (chosen?.special ?? []).some((s) => s.step === 'alignment' && s.name === value));
  // The patron (December 1a), picked on the Patron step after Class (pt-10, 2026-11-12) and carried on the guided
  // choice: the one picked while the class is offered it (its own option on, its followers naming the class). Who they
  // are reads it for the alignment it sets or narrows.
  // Each with how it sits with the class's alignment limit (fix-patron-class-alignment): a closed one isn't on offer.
  const patronFit = chosen ? patronFitTo(chosen.klass.data, alignmentNames) : undefined;
  const patronsOffered = chosen && setting ? patronsFor(setting.all.filter((e) => e.kind === 'patron'), chosen.klass.packEntryId, setting.packs, patronFit) : [];
  const patronOffer = patronsOffered.find((o) => o.patron.id === chosen?.patron?.id) ?? null;
  const patron = patronOffer?.patron ?? null;
  // Put off (Decide later): only while a patron the class may follow is on offer and none is picked.
  const patronPutOff = patronsOffered.some((o) => o.fit !== 'closed') && !patron && !!chosen?.patronLater;
  /**
   * What a patron does to Who they are's fields (pt-3, pt-7; picked on its own step now, pt-10): it sets the alignment
   * when its followers have one, clears one they can't have, and fills the Affiliation field while that is empty or
   * still holds the last patron's name (`previous`). The fields it changes, and what it did, for the toast.
   */
  function patronFills(choice: GuidedChoice, inputs: FieldInputs, previous: string) {
    const next: Patron | null = choice.patron && setting ? (patronsFor(setting.all.filter((e) => e.kind === 'patron'), choice.klass.packEntryId, setting.packs).find((o) => o.patron.id === choice.patron!.id)?.patron ?? null) : null;
    const str = (key: string) => (typeof inputs[key] === 'string' ? String(inputs[key]) : '');
    const rows = alignmentField && setting ? alignmentRows(alignmentField.choices, setting.rulesSets) : [];
    const wasAlignment = alignmentField ? str(alignmentField.key) : '';
    const change = next && alignmentField && rows.length > 0 ? patronAlignmentChange(next, wasAlignment, rows) : null;
    const also = alsoFillsField(fieldDefs, 'affiliation');
    const alsoWas = also ? str(also.key) : '';
    const writeAlso = !!also && mayAlsoFill(alsoWas, previous) && alsoWas !== (next?.name ?? '') && (!!next || !!alsoWas);
    const fields: FieldInputs = {};
    if (change && alignmentField) fields[alignmentField.key] = 'set' in change ? change.set : '';
    if (writeAlso && also) fields[also.key] = next?.name ?? '';
    return { patron: next, fields, change, wasAlignment, also: writeAlso ? also : null };
  }
  /** The picks the GM approves specially: the race's and class's, a patron marked for the GM's approval, and the alignment when a soft limit leaves it out or it was asked for. */
  const specialWith = (inputs: FieldInputs): SpecialApproval[] => {
    const value = alignmentPicked(inputs);
    const flaggedPatron = offeredPatronApproval(patronOffer, patronFit, klassWord);
    const own = [...(chosen?.special ?? []).filter((s) => s.step !== 'alignment' && s.step !== 'patron'), ...(flaggedPatron ? [flaggedPatron] : [])];
    const fit = alignmentLimit && alignments.length > 0 ? alignmentFit(alignmentLimit, value) : 'ok';
    if (fit === 'soft' && alignmentLimit) return [...own, { step: 'alignment', entryId: value, name: value, requirement: alignmentRequirement(alignmentLimit, klassWord) }];
    if (fit === 'closed' && alignmentAskedFor(value)) return [...own, { step: 'alignment', entryId: value, name: value, requirement: alignmentClosedReason(klassWord, value).replace(/\.$/, '') }];
    return own;
  };
  // Guided creation explains alignment and literacy, names extra languages, and hides what the setting fills in (A5).
  const guidedHelp: Record<string, FieldHelp> = {};
  if (chosen && setting) {
    for (const def of fieldDefs) {
      const key = def.key.toLowerCase();
      if (key === 'alignment') guidedHelp[def.key] = { about: alignmentAbout(setting.rulesSets) };
      if (key === 'literacy') guidedHelp[def.key] = { about: literacyAbout(setting.rulesSets) };
      if (key === 'languages') guidedHelp[def.key] = { hint: extraLanguagesHint(guidedFills) ?? `Your ${guideTitle(setting.rulesSets, 'race', STEP_TITLES.race).toLowerCase()} and ${guideTitle(setting.rulesSets, 'class', STEP_TITLES.class).toLowerCase()} languages are filled in; your scores add none.` };
    }
  }
  const lists = setting ? traitListsOf(setting.all) : [];
  // The fields the sheet layout leaves to play (`atCreation: false`, ct3-3 ruled B 2026-11-03): no step asks them.
  const notAsked = setting ? notAskedAtCreation(setting.all, lists) : new Set<string>();
  // What the setting decides is filled in and not asked (05: defence, saves, attack, movement, race, title); literacy
  // is filled too but stays, with its ⓘ, because 05 has it explained. The ability scores were set in the steps
  // before, so they're kept but not shown again: they appear on the character screen (ruled 2026-10-26).
  const hideFilled = (def: FieldDefinition) =>
    !!chosen &&
    ((!!languagePlan && def.key === languagesField?.key) ||
      // The weapon skills step owns its sheet field, as the languages step owns languages.
      ownedByWeaponSkills(def.key, !!weapons) ||
      traits.some((t) => t.field.key === def.key) ||
      // A list's field the character doesn't take (ct3-4b: the list leaves out their race, or its option is off) is
      // never asked; one the sheet layout marks `atCreation: false` (ct3-3, ruled B 2026-11-03) stays for the sheet.
      ownedByTraitList(def, lists, layout) ||
      notAsked.has(def.key) ||
      !!def.fill ||
      (alignments.length > 0 && def.key === alignmentField?.key) ||
      def.key.toLowerCase() === 'race' ||
      Object.keys(chosen.scores).some((k) => holdsAbility(def.key, k)));
  // Starting money (ruled 2026-10-25, until purses in M7): the setting's roll, entered; saved for the shopping and M7.
  const moneyRoll = chosen && setting ? startingMoneyOf(setting.rulesSets) : '';
  // The languages step (N13, M5b step 0; on the shell, m5b-0c slice 6, cr-15): when the setting names languages and
  // the campaign keeps them in a text field. Given + Pick N more; skipped when there is nothing to pick, the given ones
  // then going straight to the sheet. The field belongs to the step either way (never asked on Who they are).
  const languagesField = fieldDefs.find((def) => def.key.toLowerCase() === 'languages' && !def.hidden && !notAsked.has(def.key) && (def.type === 'text' || def.type === 'longtext')) ?? null;
  const offeredLanguages = setting ? settingLanguages(setting.all.filter((e) => e.kind === 'race' || e.kind === 'class'), fieldDefs.map((f) => f.label), languageNamer(setting.rulesSets)) : [];
  // Trait lists (M5b step 0b): one step per list a sheet field points at, when the setting has the list.
  // On the shell (m5b-0c slice 6, cr-17): an option-gated list is absent when off; a per-race list follows the race.
  const layout = setting ? layoutHints(setting.all) : new Map<string, never>();
  /**
   * The steps after "Who are they?" for a choice at a level (the ones present, in the pack's order), with what each
   * reads: worked out for the choice made, and again for a new one when Change › redoes the race or class (cf-7).
   * Gear (cr-14, m5b-0c slice 5): when the setting rolls starting money, gives everyone starting equipment (cf-4), or
   * has kits for the class. First spells (cr-13): only for a class whose firstSpells or known gives something at this level.
   * Weapon skills (M5b-0b): only while the setting's weapon proficiency is on for the class.
   */
  // `list`: the spell list picked (cl-4), the step's pick unless a saved one is asked for.
  const plannedFor = (choice: GuidedChoice | null, atLevel: number, list: string | null = spellPicks.list ?? null) => {
    const rs = setting?.rulesSets ?? [];
    // The fields for THIS choice's class and kindred (after-test A3): a class changed from the review is planned with
    // the new class's fields (its combat talents), not those of the class picked before.
    const defs = fieldsInPlay(campaignFields, fieldsOffFor(setting, choice ? { classRef: choice.klass.packEntryId, raceRef: choice.race?.packEntryId ?? null } : null));
    // The kindred's starting items (cs-2) give the step too, as the class plays the kindred (cs-4).
    // A kindred's trinket table (cs-1) gives the step too: the trinket is rolled with the kit rolls.
    const trinketHere = !!setting && !!choice && creationTablesOf(setting, raceAsPlayed(choice.race, choice.klass)).trinket !== null;
    const gearHere = !!setting && (trinketHere || !!startingMoneyOf(rs) || startingEquipment(rs).length > 0 || startingPicks(rs).length > 0 || (!!choice && kindredItems(raceAsPlayed(choice.race, choice.klass)?.data).length > 0) || (!!choice && Object.values(classItems(choice.klass.data)).some((list) => list.length > 0)) || (!!choice && kitsOffered(entriesInPlay(setting.all).filter((e) => e.kind === 'startingKit'), choice.klass.packEntryId).kits.length > 0));
    const languagePlan =
      choice && setting && languagesField
        ? languagesPlan({
            rulesSets: rs,
            race: choice.race,
            klass: choice.klass,
            scores: choice.scores,
            alignment: alignmentField && typeof fieldInputs[alignmentField.key] === 'string' ? String(fieldInputs[alignmentField.key]) : null,
            fields: defs,
            legacy: offeredLanguages,
            // Who may learn each language (cs-6): the kindred's creature type, which a kindred-class keeps (cs-4).
            creatureType: typeof choice.race?.data.creatureType === 'string' ? choice.race.data.creatureType : '',
          })
        : null;
    const languagesStep = !!languagePlan && languagesStepExists(languagePlan);
    const languagesHere = choice ? languagesStep : !!languagesField && offeredLanguages.length > 0;
    const weapons = choice ? weaponSetup(setting, choice.klass.packEntryId, choice.race?.packEntryId ?? null, atLevel) : null;
    // Expertise (G-208, ex-3, ct-10): only while the class's points are in force (its option on).
    const expertise = choice ? expertiseSetup(choice.klass.data, rs) : null;
    const raceId = choice && setting ? (choice.race?.packEntryId ?? classRace(choice.klass.data, setting.all.filter((e) => e.kind === 'race'))?.packEntryId ?? null) : null;
    const traits = traitSteps(defs.filter((def) => !notAsked.has(def.key)), lists, setting ? { layout: layoutHints(setting.all), raceId, choices: campaignChoices(setting), ...(choice ? { taker: { classIds: idsOfRef(setting.all, 'class', choice.klass.packEntryId), level: atLevel } } : {}) } : {});
    const spellPlan =
      choice && setting
        ? firstSpellsPlan(classByBookRule(setting, choice.klass, choice.scores), atLevel, {
            // Every spell, those switched off marked: the plan keeps only those in play (of-2).
            spells: setting.all.filter((e) => e.kind === 'spell'),
            lists: entriesInPlay(setting.all).filter((e) => e.kind === 'spellList'),
            tables: entriesInPlay(setting.all).filter((e) => e.kind === 'table'),
            choices: campaignChoices(setting),
          }, raceAsPlayed(choice.race, choice.klass), patronsFor(setting.all.filter((e) => e.kind === 'patron'), choice.klass.packEntryId).find((o) => o.patron.id === choice.patron?.id)?.patron ?? null, classListOf(setting, { classRef: choice.klass.packEntryId, creation: withSpellList({}, list) }), list)
        : null;
    const expand = (steps: readonly GuideStep[]): string[] => steps.flatMap((s) => (s === 'traits' ? traits.map((t) => `trait:${t.id}`) : [s]));
    // Details (cs-1): optional, always last before the review, when the kindred (as played) has tables or dice for it.
    const kindredPlayed = choice ? raceAsPlayed(choice.race, choice.klass) : null;
    const details: string[] = setting && kindredPlayed && detailsStepExists(kindredPlayed, creationTablesOf(setting, kindredPlayed)) ? ['details'] : [];
    const present = (languagesIn: boolean): GuideStep[] => [...(spellPlan ? (['spells'] as const) : []), ...(gearHere ? (['gear'] as const) : []), ...(languagesIn ? (['languages'] as const) : []), ...(weapons ? (['weaponSkills'] as const) : []), ...(expertise ? (['expertise'] as const) : []), ...(traits.length > 0 ? (['traits'] as const) : [])];
    return {
      gearHere,
      languagePlan,
      languagesStep,
      weapons,
      expertise,
      raceId,
      traits,
      spellPlan,
      // For the step counter: those present, then the review (freeform counts the legacy languages field).
      steps: setting ? [...expand(laterSteps(rs, present(languagesHere))), ...details] : [],
      // What's walked once the draft is made (the languages only as a step with something to pick).
      walked: setting ? [...expand(laterSteps(rs, present(languagesStep))), ...details] : [],
    };
  };
  // The kindred as the character plays it (cs-4: a kindred-class keeps its kindred's tables) and its creation tables
  // (cs-1): the Name field's roll and the Details step read them.
  const kindredNow = chosen ? raceAsPlayed(chosen.race, chosen.klass) : null;
  const kindredTablesNow = setting && kindredNow ? creationTablesOf(setting, kindredNow) : NO_TABLES;
  // The Name field's tables on Who they are (final drafts C): the rows under the field, the open table as a sheet.
  const nameRoll = useNameRoll({ tables: nameTablesOf(kindredTablesNow), name, onName: setName });
  const planned = plannedFor(chosen, level);
  const { languagePlan, weapons, traits, spellPlan } = planned;
  // Skipped with nothing to pick (cr-15), or put off: the given languages are the sheet's from the start.
  const withGivenLanguages = (inputs: FieldInputs): FieldInputs => (languagePlan && languagesField ? { ...inputs, [languagesField.key]: languageText(languagePlan.given.map((g) => g.name)) } : inputs);
  const required = setting ? requiredSteps(setting.rulesSets) : new Set<string>();
  const laterPlanned = planned.steps;
  const ownSteps = setting ? guidedStepCount(setting, chosen ?? null, alignmentNames) : 0;
  const totalSteps = ownSteps + 1 + laterPlanned.length + 1;

  /** The trait-list steps whatever the class and level give: every list whose picks the draft may hold (#2102). */
  const everyTraitStep = () => (setting ? traitSteps(fieldDefs.filter((def) => !notAsked.has(def.key)), lists, { layout, raceId: planned.raceId, choices: campaignChoices(setting) }) : []);
  /** What the picks of these trait lists granted comes off the draft (#2102); null, or what went wrong. */
  async function takeTraitGrants(character: CharacterRef, steps: readonly TraitStep[]): Promise<string | null> {
    if (!setting) return null;
    for (const { id } of steps) {
      const gear = await grantTraitGear(db, user, setting, character, id, null);
      if (!gear.ok) return gear.message;
    }
    return null;
  }
  /** The picks of these trait lists, off the draft now, come off the screen too, and a toast says so. */
  function forgetTraitPicks(steps: readonly TraitStep[], keep: () => void) {
    if (steps.length === 0) return;
    const gone = new Set(steps.map((s) => s.id));
    const without = <T,>(all: Record<string, T> | undefined) => Object.fromEntries(Object.entries(all ?? {}).filter(([id]) => !gone.has(id)));
    keep();
    setStepPicks((was) => ({ ...was, traits: without(was.traits), traitSpells: without(was.traitSpells) }));
    toast({ text: `Level changed: the ${steps.map((s) => s.list.name).join(' and ')} picks are cleared.` });
  }

  /**
   * The draft's creation record with its alignment approval (step "alignment") replaced by this one, if any, and the
   * hit points' average flag set (`hpAverage`: true, false, or null to keep it); null when unchanged.
   */
  function draftCreationWith(record: Record<string, unknown>, special: readonly SpecialApproval[], hpAverage: boolean | null = null): Record<string, unknown> | null {
    const was = Array.isArray(record.specialApprovals) ? (record.specialApprovals as SpecialApproval[]) : [];
    // Who they are owns the alignment's approval (cs-3); the patron's is the Patron step's (pt-10), kept as saved.
    const whos = (s: SpecialApproval) => s.step === 'alignment';
    const next = [...was.filter((s) => !whos(s)), ...special.filter(whos)];
    const averageWas = record.hpAverage === true;
    if (JSON.stringify(next) === JSON.stringify(was) && (hpAverage === null || hpAverage === averageWas)) return null;
    const rest = { ...record };
    delete rest.specialApprovals;
    if (hpAverage !== null) {
      delete rest.hpAverage;
      if (hpAverage) rest.hpAverage = true;
    }
    return next.length > 0 ? { ...rest, specialApprovals: next } : rest;
  }

  async function send(event?: FormEvent) {
    event?.preventDefault();
    const special = specialWith(fieldInputs);
    if (busy) return;
    if (!name.trim()) return setError('Give your character a name.');
    // Guided: the roll typed gives the hit points (cr-12); freeform: the number typed. A reopened draft keeps its saved
    // hit points until a new roll is typed (m5b-0c slice 7).
    const kept = hpKeptNow;
    const hpMax = kept ? keptHp : hpRule ? (hpRule.dice ? (hpFromRoll(hpText, hpRule) ?? undefined) : parseHpMax(hpText)) : parseHpMax(hp);
    if (hpMax === null) return setError(HP_ERROR);
    if (hpAsk && hpMax === undefined) return setError(hpRule ? (hpProblem(hpText, hpRule) ?? 'Type the hit points you rolled.') : 'Type the hit points you rolled.');
    // The average left untouched is no roll: nothing is logged, and the draft is flagged (final drafts A5, C).
    const hpRolled = !!hpAsk && !!hitDice && !!hpMax && !hpLeftAverage;
    // Starting money is typed on the Gear step (cr-14); freeform has none. Changed from the review, the languages
    // picked since stay (the given ones are only filled in when the draft is made).
    // A level lowered after its picks (#2102): a list with set levels that holds more than the level gives is picked again.
    const tooMany = whoChange && chosen && level !== draftLevel ? overPicked(everyTraitStep(), traits, fieldInputs) : [];
    const cleared = afterPicks({ ...fieldInputs, ...Object.fromEntries(tooMany.map((t) => [t.field.key, ''])) });
    const inputs = whoChange ? cleared.inputs : withGivenLanguages(fieldInputs);
    const fields = readFieldInputs(chosen || whoChange ? fieldDefs : typedFields(), inputs, { creating: true });
    if (!fields.ok) return setError(fields.message);
    setBusy(true);
    setError(null);
    setSendFailed(null);
    // A send that didn't go: the guided steps say it on the foot's ▲ line (Next tries again); freeform as before.
    const failed = (message: string) => (chosen || whoChange ? setSendFailed(typeof navigator !== 'undefined' && navigator.onLine === false ? SEND_OFFLINE : message) : setError(message));
    // A filled field the player changed keeps their value, and the GM sees it was edited (keep-or-use later). A speed
    // typed by hand is marked too, guided or freeform; one the fill gave is stored unmarked and follows the rules (mv-2).
    const editedFields = handMarks(fieldDefs, Object.keys(filledInputs).filter((key) => String(fieldInputs[key] ?? '') !== filledInputs[key]), fieldInputs, filledInputs);
    // Who they are changed from the review (cr-18): the draft is edited, then the review again.
    if (whoChange && draftRef) {
      // First what the picks granted: a failure stops here with the picks still saved, so Next tries it again.
      const picked = chosen ? lists.filter((l) => nothingLeftToPick(l.id, lists, traits, inputs)) : [];
      const stuck = await takeTraitGrants(draftRef, tooMany);
      if (stuck) return (setBusy(false), failed(stuck));
      // An alignment a soft limit leaves out is flagged for the GM (cs-3): the draft's record says so, or no longer does.
      const changes = { name, level, hpMax: hpMax ?? null, hpCurrent: hpMax ?? null, backstory: backstory.trim(), fields: { ...hiddenValues(fieldInputs), ...fields.values }, editedFields };
      const recorded = alignmentLimit || !kept ? await changeCreation({ db, user, character: draftRef }, (now) => draftCreationWith(now, special, kept ? null : hpLeftAverage), changes) : null;
      const edited = recorded ?? (await runCommand(registry, db, user, editCharacter, { character: draftRef, changes }));
      if (edited.ok) {
        const problem = await applyPortrait(db, user, draftRef, portrait);
        if (problem) setSentNote(`The portrait didn't upload: ${problem} You can add it from your campaign page.`);
        else setPortraitChoice(null);
        // A new roll is kept (docs/05, Dice entry), labelled with the draft (ruled 2026-10-26).
        if (!kept && hpRolled && hitDice && hpMax) await runCommand(registry, db, user, recordRoll, { campaignId: campaign.id, expression: hitDice, result: hpRule ? Number(hpText.trim()) : hpMax, purpose: 'hp', gmOnly: false, label: draftRollLabel(name) });
        hpSaved(hpMax);
        forgetTraitPicks(tooMany, cleared.keep);
        // Those put off with no pick left to make at this level leave To finish, on the GM's card too (#2102).
        const putOff = picked.length > 0 ? toFinishOf((await loadCreationRecord(db, draftRef.id))?.creation) : [];
        for (const l of picked) if (putOff.includes(l.id)) await saveToFinish(db, user, draftRef, l.id, false);
      }
      setBusy(false);
      if (!edited.ok) return failed(edited.message);
      setWho(null);
      setDraftLevel(level);
      // The new roll after a race or class change (ruled B), or a walk back (ct3-5): on to the steps after it, else the review.
      if (afterWho) {
        setAfterWho(null);
        setWalkBack(false);
        // A trait list may come or go with the level (#2102). The steps after go on from the record as it is saved now: without
        // what was cleared, and without an average since replaced by a roll (#2124).
        const steps = withTraitStepsOf(planned.walked, afterWho.steps);
        const goesOn = picked.reduce((record, l) => withToFinish(record, l.id, false), withoutTraitGrants(recorded?.ok ? recorded.value : afterWho.creation, tooMany.map((t) => t.id)));
        if (steps.length > 0) return setLater({ ...afterWho, creation: goesOn, steps, at: 0 });
      }
      setReviewVersion((v) => v + 1);
      return;
    }
    // Made above level 1, the class's minimum experience for the level (cs-13), from its own pack's table (or the nearest below).
    const klass = chosen?.klass ?? entryByRef(setting?.all, 'class', typedClass);
    const xp = klass && setting ? startingXp(level, classXpTable(klass, setting.xpTables ?? [], setting.packs)) : 0;
    const result = await runCommand(registry, db, user, createCharacter, {
      campaignId: campaign.id,
      kind: 'pc' as const,
      name,
      level,
      hpMax,
      backstory,
      fields: { ...hiddenValues(fieldInputs), ...fields.values },
      editedFields,
      ...(chosen
        ? {
            classRef: chosen.klass.packEntryId,
            raceRef: chosen.race?.packEntryId ?? null,
            ...(xp > 0 ? { xp } : {}),
            creation: { method: chosen.method, rolled: chosen.rolled, scores: chosen.scores, ...(chosen.scoresAverage?.length ? { scoresAverage: chosen.scoresAverage } : {}), ...(special.length ? { specialApprovals: special } : {}), ...(chosen.reason ? { overrideReason: chosen.reason } : {}), ...(hpLeftAverage ? { hpAverage: true } : {}), ...(patron ? { patron: { id: patron.id, name: patron.name } } : {}), ...(patronPutOff ? { toFinish: ['patron'] } : {}) },
            draft: true,
          }
        : {
            ...(typedClass ? { classRef: typedClass, ...(xp > 0 ? { xp } : {}) } : {}),
            ...(typedKindred ? { raceRef: typedKindred } : {}),
            creation: { freeform: true as const },
          }),
    });
    if (result.ok) {
      const problem = await applyPortrait(db, user, result.value, portrait);
      if (problem) setSentNote(`The portrait didn't upload: ${problem} You can add it from your campaign page.`);
      // Every roll typed in is kept (docs/05, Dice entry): the HP here, the starting money on the Gear step.
      const rolls = [
        // Guided keeps the roll as the dice showed it (cr-12); freeform the total typed.
        ...(hpRolled && hitDice && hpMax ? [{ expression: hitDice, result: hpRule ? Number(hpText.trim()) : hpMax, purpose: 'hp' as const }] : []),
      ];
      // A guided character is a draft: its rolls carry its name for the GM (ruled 2026-10-26).
      const label = chosen ? draftRollLabel(name) : '';
      for (const roll of rolls) await runCommand(registry, db, user, recordRoll, { campaignId: campaign.id, ...roll, gmOnly: false, label });
    }
    setBusy(false);
    if (result.ok) {
      setJoined(result.value.approval === 'approved');
      if (chosen) setDraftRef(result.value);
      if (chosen) setDraftLevel(level);
      if (chosen) hpSaved(hpMax);
      // The given languages are the draft's now (F22): a later step that saves the fields (a trait list) keeps them.
      if (chosen) setFieldInputs(inputs);
      const steps = planned.walked;
      if (chosen && steps.length > 0) {
        const creation = { method: chosen.method, rolled: chosen.rolled, scores: chosen.scores, ...(chosen.scoresAverage?.length ? { scoresAverage: chosen.scoresAverage } : {}), ...(special.length ? { specialApprovals: special } : {}), ...(chosen.reason ? { overrideReason: chosen.reason } : {}), ...(hpLeftAverage ? { hpAverage: true } : {}), ...(patron ? { patron: { id: patron.id, name: patron.name } } : {}), ...(patronPutOff ? { toFinish: ['patron'] } : {}) };
        setLater({ character: result.value, creation, steps, at: 0 });
      } else if (chosen) setDrafted(result.value.id);
      else setSent(name.trim());
    } else failed(result.message);
  }

  // A draft reopened: wait for its values before showing a step.
  if (draft && !resumed) return <CreationLoading line="Opening your character…" />;

  // Sent back, the figures the rules fill are read at the level it has now, which the GM may have changed (Send saves them).
  const asReviewed = (c: MyCharacter) => (sentBack && setting ? atItsLevel(c, setting, fieldDefs) : c);
  // The review (cr-18; m5b-0c slice 7; mockup creation/09): a step opened from it (Change ›, Do it now ›) comes back.
  // Steps before the draft (scores, race, class) can't change yet (scope check 1).
  const openFromReview = (step: string, data: ReviewData) => {
    const c = asReviewed(data.character);
    const ref = refOf(c);
    setDraftRef(ref);
    // A step opened from the review starts from what's saved (another device may have changed it since).
    showSaved(c);
    // The hit points as saved, and no roll left in the box from a time Who they are was not saved (#2124).
    setKeptHp(c.hpMax);
    resetHp();
    setUnsaved([]);
    setStepPicks({ weaponSkills: weaponSkillsOf(c.weaponSkills), expertise: readExpertise(c.expertise), details: detailsOf(c.fields) });
    // The list as saved (cl-4): the review's Change reopens the step with it.
    const savedPlan = plannedFor(chosen, c.level, pickedListOf(c.creation)).spellPlan;
    if (savedPlan) setSpellPicks(picksFromBook(savedPlan, spellsKnown(c.spellBook)));
    const saved = asRecord(c.creation);
    // The patron as saved (another device may have changed it): the Patron step and Who they are read it from the choice.
    setChosen((was) => (was ? { ...was, ...patronChoiceOf(saved) } : was));
    setMoney(typeof saved.startingMoney === 'number' ? String(saved.startingMoney) : '');
    if (step === 'who') {
      setName(c.name);
      setBackstory(c.backstory);
      setSavedPortrait(c.portraitAssetId);
      setPortraitChoice(null);
      setError(null);
      // A draft saved above its class's highest level (before #2635) opens at the highest, its figures with it.
      const atLevel = Math.min(c.level, cap ?? Infinity);
      if (atLevel < c.level && setting && chosen) refill(chosen, atLevel, fieldInputsFrom(campaignFields, c.fields), savedFills(setting, chosen, c, fieldDefs));
      setWho({ level: atLevel });
      return;
    }
    // Scores, race and class (cf-7): the guided steps again, from the one tapped, with every value kept; the end of
    // the walk writes the choice through creation.redo (finishRedo).
    // A patron put off is finished where it is picked: on the Patron step (pt-10), a guided step like the class.
    if (step === 'method' || step === 'scores' || step === 'race' || step === 'class' || step === 'patron' || step === 'adjust') {
      setRedo({ ref, character: c });
      setResumeAt(step);
      setResumeUnpick(false);
      setPath('guided');
      return;
    }
    // A trait list is listed to finish under its own id, and walked as "trait:<id>".
    const walked = traits.some((t) => t.id === step) ? `trait:${step}` : step;
    if (laterPlanned.includes(walked)) return setLater({ character: ref, creation: asRecord(data.character.creation), steps: [walked], at: 0, review: true });
    refuse(`${toFinishName(step)} can't be changed here. Ask your GM.`);
  };
  // What each section says and every step's check, from the draft as saved.
  const buildReview = (data: ReviewData): ReviewBuilt => {
    const c = asReviewed(data.character);
    const rs = setting?.rulesSets ?? [];
    const creation = asRecord(c.creation);
    const values = asRecord(c.fields);
    const putOffs = toFinishOf(creation);
    const putOff = (step: string) => (putOffs.includes(step) ? 'to finish' : undefined);
    const open = (step: string) => () => openFromReview(step, data);
    const text = (value: unknown) => (value === undefined || value === null ? '' : typeof value === 'boolean' ? (value ? 'Yes' : 'No') : String(value).trim());
    // Full names wherever an ability is named (Francis via Design, 2026-11-06): "Strength 13 · Intelligence 9 · …".
    const label = (key: string) => abilityNames(rs, fieldDefs)(key).long;
    // Every pack-list value opens its entry (ct3-11): the kindred, the calling, the alignment, a trait, each language.
    const entryCtx: EntryContext | null = setting
      ? {
          all: setting.all,
          rulesSets: rs,
          packName: (id) => {
            const pack = setting.packs.find((p) => p.packId === id);
            return pack?.shortName ?? pack?.name ?? '';
          },
          packTitles: (id) => setting.packs.find((p) => p.packId === id)?.sourceTitles ?? {},
          scores: scoresOf(setting, c.fields, c.creation),
          label,
          raceRef: c.raceRef,
          classRef: c.classRef,
          creation,
        }
      : null;
    const fieldValues = (def: FieldDefinition, value: unknown): ReviewValue[] => (entryCtx ? fieldEntries(entryCtx, def, value, fieldDefs).map((e) => ({ text: e.name, entry: e })) : []);
    /** "Leaning: [Reed]"; languages the list doesn't have stay words after the tappable ones. Without an entry, words. */
    const listedLine = (lineLabel: string, def: FieldDefinition, raw: unknown, words: string): ReviewPart['lines'][number] => {
      // Languages one by one, in their order; one the list doesn't have stays words.
      const found: ReviewValue[] =
        def.key.toLowerCase() === 'languages' && entryCtx
          ? languageList(raw).map((n) => {
              const entry = languageEntries(entryCtx, def.key, n)[0];
              return entry ? { text: entry.name, entry } : { text: n };
            })
          : fieldValues(def, raw);
      if (!found.some((v) => v.entry)) return { text: lineLabel ? `${lineLabel}: ${words}` : words };
      return { text: lineLabel ? `${lineLabel}:` : '', values: found, joiner: ', ' };
    };
    const parts: ReviewPart[] = [];
    const checks: StepCheck[] = [];
    if (chosen) {
      const raceTitle = guideTitle(rs, 'race', STEP_TITLES.race);
      const classTitle = guideTitle(rs, 'class', STEP_TITLES.class);
      // "Lantern Warden (from Fen rules)" when another pack has one of the same name (sn-1, plan dec-1 1d); else the name.
      const fromOf = setting && entryCtx ? namesakeSource(entriesInPlay(setting.all), entryCtx.packName, setting.packs) : () => null;
      const fromWords = (entry: { kind: string; name: string; packId?: string; packEntryId: string }) => nameFromWords(fromOf(entry));
      const named = (entry: { kind: string; name: string; packId?: string; packEntryId: string }) => `${entry.name}${fromWords(entry)}`;
      // The patron (pt-10; mockup creation/final/14-09b, ruling B): a third line in this card with its own Change, which
      // opens the Patron step; the heading then names it. One put off reads "Not picked yet", to finish. A patron its
      // option switches off is hidden (pt-9), kept on the record; one whose pack is detached is still named.
      const patronName = patronNameOf(creationShown(setting, creation));
      // Asked only when a patron is open to the class (review of #665, nit 2): the same fit rule as Send's check.
      const patronAsked = !!setting && patronAskedIn(setting.all, chosen.klass.packEntryId, alignmentNames);
      // In the patron's own word (MGT12), or before one is picked in the word of those on offer.
      const patronWord = patronName ? patronWordsIn(setting, creation) : patronsWordOf(setting, patronsOffered.map((o) => o.patron));
      const patronLine = patronName
        ? [{ text: `${patronWord.tile}: ${patronName}`, onChange: open('patron'), changeLabel: `Change ${patronWord.said}` }]
        : patronAsked && putOffs.includes('patron')
          ? [{ text: `${patronWord.tile}: Not picked yet`, why: putOff('patron'), onChange: open('patron'), changeLabel: `Change ${patronWord.said}` }]
          : [];
      const title = patronLine.length > 0 ? `${raceTitle}, ${classTitle.toLowerCase()} and ${patronWord.said}` : `${raceTitle} and ${classTitle.toLowerCase()}`;
      // A kindred-class reads once (1c); each name read keeps its " (from <pack>)" when it has a namesake (1d).
      const oneLine = `${kindredAndClassNamed(chosen.race, chosen.klass, fromWords, isOwnKindred(chosen.klass, chosen.race))}, level ${c.level}`;
      // Two lines, each with its own Change (cw-11, Design 2026-11-06): the kindred's opens Kindred (a changed one walks
      // on through Class), the class's opens Class. A kindred-class (one pick) or no kindred: one line, one Change.
      // Plain text, no chips (R3-6, mockup creation/final/12): "Kindred: Stone kin".
      if (chosen.race && !classKindredId(chosen.klass.data)) {
        parts.push({
          id: 'class',
          title,
          lines: [
            { text: `${raceTitle}: ${named(chosen.race)}`, ...(setting && !kindredAsked(setting, chosen.method) ? {} : { onChange: open('race'), changeLabel: `Change ${raceTitle}` }) },
            { text: `${classTitle}: ${named(chosen.klass)}, level ${c.level}`, onChange: open('class'), changeLabel: `Change ${classTitle}` },
            ...patronLine,
          ],
        });
      } else if (patronLine.length > 0) {
        // One pick and a patron: a Change on each line.
        parts.push({
          id: 'class',
          title,
          lines: [{ text: oneLine, onChange: open('class'), changeLabel: `Change ${classTitle}` }, ...patronLine],
        });
      } else {
        parts.push({
          id: 'class',
          title,
          lines: [{ text: oneLine }],
          onChange: open('class'),
        });
      }
      const scores = scoresLine(creation, label);
      // The scores left at the average (A5) on a line of their own: "Wit 10, Lore 10: the average, not rolled".
      const average = averageScoresLine(creation, label);
      if (scores) parts.push({ id: 'scores', title: guideTitle(rs, 'scores', STEP_TITLES.scores), lines: [{ text: scores }, ...(average ? [{ text: average }] : [])], onChange: open('scores') });
    }
    // Who they are: what was typed or picked there (the fields other steps own, or the rules fill, are left out).
    const alignmentValue = alignmentField ? text(values[alignmentField.key]) : '';
    const shown = fieldDefs.filter((def) => !def.hidden && !hideFilled(def) && def.key !== alignmentField?.key && text(values[def.key]) !== '');
    parts.push({
      id: 'who',
      title: guideTitle(rs, 'who', STEP_TITLES.who),
      lines: [
        { text: c.name },
        ...(c.hpMax !== null ? [{ text: `${c.hpMax} hp` }] : hpRule ? [{ text: 'Hit points not typed yet' }] : []),
        // Plain text (R3-6): "Alignment: Reed".
        ...(alignmentField && alignmentValue ? [{ text: `${alignmentField.label}: ${alignmentValue}` }] : []),
        ...shown.map((def) => listedLine(def.label, def, values[def.key], text(values[def.key]))),
        ...(c.backstory.trim() ? [{ text: `Backstory: ${c.backstory.trim()}` }] : []),
        ...(c.portraitAssetId ? [{ text: 'Portrait chosen' }] : []),
      ],
      onChange: open('who'),
    });
    const alignmentMissing = !!alignmentField?.required && alignments.length > 0 && !alignmentValue;
    const whoFields = readFieldInputs(fieldDefs, fieldInputsFrom(fieldDefs, c.fields), { creating: true });
    checks.push(
      { step: 'who', problem: c.name.trim() ? null : 'Give your character a name.' },
      { step: 'who', problem: hpRule && c.hpMax === null ? 'Type the hit points you rolled.' : null, hitPoints: true },
      { step: 'who', problem: alignmentMissing ? `Pick your ${(alignmentField?.label ?? 'alignment').toLowerCase()}.` : whoFields.ok ? null : whoFields.message },
    );
    // A patron left on Decide later must not reach approval unfinished (the lead's ruling, 2026-11-11): Send to the GM
    // stays tappable, says why, and opens the Patron step (pt-10). So must a closed one kept from before (nit 1 of #665).
    checks.push({ step: 'patron', problem: patronProblemIn(setting?.all ?? [], c.classRef, creation, alignmentNames, setting?.rulesSets ?? [], atOnce) });
    // Only the fields with a value (ct-5): no "—".
    const derived = derivedRows(derivedDefs, derivedFills, derivedNotes).filter((r) => r.value !== '');
    // Each one opens its breakdown (bq-2).
    if (derived.length > 0) {
      // Tiles (R3-6, mockup creation/final/12): the Score tile with the name, the figure and its parts under, no
      // separators between; the saves their own group under "Saves". Each opens its breakdown (bq-2).
      const tileOf = (r: (typeof derived)[number]) => ({ key: r.key, label: r.label, value: r.value, ...(r.note ? { caption: r.note.replace(/ · /g, ', ') } : {}), ...(derivedBreakdown(r.key, r.label) ? { breakdown: derivedBreakdown(r.key, r.label)! } : {}) });
      const isSave = (r: (typeof derived)[number]) => {
        const def = fieldDefs.find((f) => f.key === r.key);
        return !!def && (/^saves(\.|$)/.test(def.fill ?? '') || /^saves?$/i.test(def.group ?? ''));
      };
      const others = derived.filter((r) => !isSave(r)).map(tileOf);
      const saves = derived.filter(isSave).map(tileOf);
      // Folded under its plain name (cw-7, cw-11), each figure a tap.
      parts.push({
        id: 'derived',
        title: 'Derived values',
        // "8 figures" (cs-23): the fold says how many; a tile is still a tap.
        note: `${derived.length} ${derived.length === 1 ? 'figure' : 'figures'}`,
        folded: true,
        lines: [...(others.length > 0 ? [{ text: '', tiles: { items: others } }] : []), ...(saves.length > 0 ? [{ text: '', tiles: { label: 'Saves', saves: true, items: saves } }] : [])],
      });
    }
    // The steps after Who they are, in the order walked.
    for (const step of laterPlanned) {
      if (step === 'spells' && spellPlan) {
        const book = spellsKnown(c.spellBook);
        // The words of the GM's card (#2644; clw-9): given, picked, rolled, or waiting; the kindred's powers under their list's name.
        const magic = setting ? magicOf(setting, spellPlan, c.spellBook) : [];
        for (const part of magic) parts.push({ id: part.id, title: part.title, lines: part.lines.map(({ lead, ...l }) => ({ ...l, ...(lead ? { lead: { text: `${lead}:`, quiet: true } } : {}) })), onChange: open('spells') });
        if (magic.length === 0) parts.push({ id: 'spells', title: spellsTitle(rs, spellPlan), lines: [{ text: 'None yet', why: putOff('spells') }], onChange: open('spells') });
        if (!putOffs.includes('spells')) {
          const problem = firstSpellsProblem(spellPlan, picksFromBook(spellPlan, book));
          checks.push({ step, problem: problem ? `${problem}.` : null });
        }
      } else if (step === 'gear') {
        const rules = setting?.encumbrance;
        // The load as the Pack tab counts it (C-D1), the GM's Carrying treasure switch included (C-D2).
        // No purse yet (FB-11): coin goes only to an approved character, and this is a draft.
        const load = rules ? readCarried({ campaign: characterLoad(rules, data.mode, c.id, data.treasureSwitch), lines: data.lines, carrierId: c.id, purse: null, scores: { fields: c.fields, creation: c.creation } }).load : null;
        // The coin's "from …" names the pick that added it (cw-11, rc-2).
        const pickName = (listId: string) => {
          const trait = traits.find((t) => t.id === listId);
          const value = trait ? text(values[trait.field.key]) : '';
          return trait && value ? (traitLookup(lists)(trait.field, value) ?? value) : null;
        };
        const money = moneyOf(creation, coinsOf(rs), pickName);
        // Gear as lines (cw-11): each kit with what it gave, each pick's things, the given gear folded, the count and load.
        const gear = gearGroups(creation, data.lines, load ? gearLoadWords(load, data.treasureSwitch) : '', (listId) => lists.find((l) => l.id === listId)?.name ?? 'From a pick', (tableId) => entryByRef(setting?.all, 'table', tableId)?.name ?? tableId);
        parts.push({
          id: 'gear',
          title: guideTitle(rs, 'gear', GEAR_TITLE),
          lines: [
            // A kit's thing its class can't wear or use says so (cw-11, Design 2026-11-06: "▲ Ring coat: a Reed Witch can't wear it; carried").
            ...gear.rows.map((r) => {
              if (!r.kit) return { text: r.label, sub: r.items };
              const warn = r.ids.flatMap((id) => {
                const line = data.lines.find((l) => l.id === id);
                if (!line || !(typeof line.details.slot === 'string' || !!line.details.weapon)) return [];
                return equipCheckWith(data.equip, line, []).blocked.length > 0 ? [cantUseLine(line.name, chosen?.klass.name ?? '', !!line.details.weapon && typeof line.details.slot !== 'string')] : [];
              });
              return { text: r.label, sub: r.items, ...(warn.length > 0 ? { warn } : {}) };
            }),
            ...(gear.given.length > 0 ? [{ text: 'Given', fold: { note: gear.givenCount, items: gear.given } }] : []),
            { text: gear.summary, why: putOff('gear') },
            // Over the coin it says "…: 2 gp over." in this line (cs-44, cs-45); Send lands on Gear with the check's message.
            { text: 'Starting coin', sub: money.text },
          ],
          onChange: open('gear'),
        });
        if (!putOffs.includes('gear')) checks.push({ step, problem: money.problem });
      } else if (step === 'languages' && languagesField && languagePlan) {
        parts.push({ id: 'languages', title: guideTitle(rs, 'languages', 'Languages'), lines: [text(values[languagesField.key]) ? { ...listedLine('', languagesField, values[languagesField.key], text(values[languagesField.key])), why: putOff('languages') } : { text: 'None yet', why: putOff('languages') }], onChange: open('languages') });
        if (!putOffs.includes('languages')) checks.push({ step, problem: languagesProblem(languagePlan, picksFromSaved(languagePlan, values[languagesField.key]), false) });
      } else if (step === 'weaponSkills' && weapons) {
        const picks = weaponSkillsOf(c.weaponSkills);
        const named = (itemId: string) => entryByRef(setting?.items, 'item', itemId)?.name ?? itemId;
        parts.push({
          id: 'weaponSkills',
          title: guideTitle(rs, 'weaponSkills', 'Weapon skills'),
          lines: [{ text: picks.length > 0 ? picks.map((p) => `${named(p.itemId)}${p.specialised ? ' (specialised)' : ''}`).join(', ') : 'None yet', why: putOff('weaponSkills') }],
          onChange: open('weaponSkills'),
        });
        const left = weapons.allowed - picksUsed(picks, weapons.proficiency);
        if (!putOffs.includes('weaponSkills')) checks.push({ step, problem: left > 0 ? `Pick ${left} more.` : null });
      } else if (step === 'expertise' && planned.expertise) {
        // One card with Change (ex-7, X7): the skills with points and their figures, "The rest 1-in-6"; put off, what waits.
        const setup = planned.expertise;
        const points = readExpertise(c.expertise);
        parts.push({ id: 'expertise', title: guideTitle(rs, 'expertise', setup.rule.name), lines: [{ text: expertiseReviewLine(setup, points, c.level, putOffs.includes('expertise')) }], onChange: open('expertise') });
        const left = pointsAllowed(setup.rule, c.level) - pointsSpent(points, setup.skills.map((s) => s.code));
        if (!putOffs.includes('expertise')) checks.push({ step, problem: left > 0 ? `Spend ${pointWords(left)}.` : null });
      } else if (step.startsWith('trait:')) {
        const trait = traits.find((t) => `trait:${t.id}` === step);
        if (!trait) continue;
        const value = text(values[trait.field.key]);
        const picks = value ? traitPicksOf(trait, value) : [];
        // A row that asks for two (#2571) is no result: the list asks for as many as it stands for.
        const { list: askedList, made } = rolledAgain(trait.list, picks);
        const many = askedList.rolls > 1;
        const shownValue = value ? (many ? picks.map((p) => traitPickWords(trait.list, p)).join(', ') : (traitLookup(lists)(trait.field, value) ?? value)) : 'Not picked yet';
        // A picked entry's spell roll (bq3-18): the spell rolled under the pick (the first that has one), or that it's still to roll.
        const pickedEntries = picks.flatMap((p) => ('entryId' in p ? trait.list.entries.filter((e) => e.id === p.entryId) : []));
        const entry = pickedEntries.find((e) => e.spellRoll) ?? pickedEntries[0];
        const roll = entry && setting ? rolledSpellReview(entryRollPlan(entry.spellRoll, setting.all), rolledSpellOf(creation, trait.id, entry.id)) : null;
        // N picks (pf-16): every pick in its order, each list entry tappable, a typed one as words.
        const found = many && value ? fieldValues(trait.field, value) : [];
        const manyLine = many && picks.length > 0 ? { text: '', values: picks.map((p) => ('entryId' in p ? (found.find((v) => v.entry && v.text === traitPickWords(trait.list, p)) ?? { text: traitPickWords(trait.list, p) }) : { text: traitValue(trait, p) })), joiner: ', ' } : null;
        parts.push({
          id: step,
          title: trait.list.name,
          lines: [{ ...(manyLine ?? (value ? listedLine('', trait.field, value, shownValue) : { text: shownValue })), why: nothingLeftToPick(trait.id, lists, traits, values) ? undefined : putOff(trait.id) }, ...(roll ? [{ text: roll.text, strong: roll.strong }] : [])],
          onChange: open(trait.id),
        });
        const left = askedList.rolls - made.length;
        if (!putOffs.includes(trait.id)) checks.push({ step, problem: !value ? `Pick ${many ? trait.list.rolls : 'one'} from ${trait.list.name}.` : left > 0 ? `Pick ${left} more from ${trait.list.name}.` : (roll?.problem ?? traitChoicesProblem(trait.list, picks)) });
      } else if (step === 'details' && kindredNow) {
        // Details (cs-1): optional, so never a check; what's filled in, or that it was left blank.
        const lines = detailLines(detailsOf(c.fields), kindredTablesNow, physicalOf(kindredNow), kindredNow.name);
        parts.push({ id: 'details', title: guideTitle(rs, 'details', STEP_TITLES.details), lines: lines.length > 0 ? lines.map((l) => ({ text: `${l.label}: ${l.value}` })) : [{ text: 'Left blank (optional)' }], onChange: open('details') });
      }
    }
    // Languages given with nothing to pick (cr-15): on the sheet, nothing to change here.
    if (languagesField && !laterPlanned.includes('languages') && text(values[languagesField.key])) {
      parts.push({ id: 'languages', title: guideTitle(rs, 'languages', 'Languages'), note: 'given', lines: [listedLine('', languagesField, values[languagesField.key], text(values[languagesField.key]))] });
    }
    // Every exception called out before sending (final drafts D): first, above the step cards, with the sign (clo-1, 22-G2).
    const exceptions = exceptionsPart(creationShown(setting, creation));
    if (exceptions) parts.unshift(exceptions);
    const back = sentBack
      ? sentBackReview({
          parts,
          checks,
          ticked: c.reviewSections,
          changed: data.sentBack ? changedSections(data.sentBack.changes, campaignFields) : new Set(),
          hpAsked: hpAsk && c.hpMax === null,
          whoHoldsFields: alignmentValue !== '' || shown.length > 0,
        })
      : null;
    return {
      parts: back?.parts ?? parts,
      ...(back ? { sentBack: back } : {}),
      toFinish: putOffs.filter((id) => !nothingLeftToPick(id, lists, traits, values)).map((id) => ({ id, name: lists.find((l) => l.id === id)?.name ?? (id === 'spells' && spellPlan ? spellsTitle(rs, spellPlan) : id === 'expertise' && planned.expertise ? planned.expertise.rule.name : toFinishName(id)) })),
      problem: back ? back.problem : firstProblem(checks),
    };
  };
  const sendReviewed = async (data: ReviewData): Promise<boolean> => {
    // What the Gear step still owed the pack goes in first (#1986): what can't is said once, and the next tap sends.
    const owed = setting ? await settleGear(gearOf(db, user, refOf(data.character), setting), data.character.creation) : null;
    if (owed && owed !== gearTold.current) {
      gearTold.current = owed;
      stepFailed(owed);
      return false;
    }
    if (sentBack) {
      const now = asReviewed(data.character);
      const values = now === data.character ? null : readFieldInputs(fieldDefs, fieldInputsFrom(fieldDefs, now.fields));
      if (values?.ok) {
        const filled = await runCommand(registry, db, user, editCharacter, { character: refOf(data.character), changes: { fields: { ...keptValues(data.character.fields, fieldsOffNow), ...values.values } } });
        if (!filled.ok) {
          stepFailed(filled.message);
          return false;
        }
      }
    }
    const sent = await runCommand(registry, db, user, sentBack ? resubmitCharacter : sendCharacter, { character: refOf(data.character) });
    if (!sent.ok) {
      stepFailed(sent.message);
      return false;
    }
    // The player lands on the campaign after sending (A6).
    toast(sent.value.approval === 'approved' ? await joinedToast(db, user, campaign.id, data.character, toast) : { text: `Sent ${data.character.name} to your GM${sentBack ? ' again' : ''}.` });
    onDone();
    return true;
  };
  const reviewScreen = () =>
    draftRef && drafted ? (
      <CreationReview
        key={drafted}
        db={db}
        user={user}
        campaignId={campaign.id}
        characterId={drafted}
        version={reviewVersion}
        counter={draft && !sentBack ? undefined : { at: totalSteps, of: totalSteps }}
        // The draft's level as read now: another device, or the GM, may have changed it (#2102).
        onRead={(data) => {
          setDraftLevel(data.character.level);
          if (sentBack) onSentBack(data.character, data.sentBack?.by ?? null);
        }}
        build={buildReview}
        onOpen={openFromReview}
        // Back (cs-39a): the last step walked, opened as an ordinary step of the walk, not as Change › opens it: its Back
        // goes on to the step before it, and its Next returns here. With none after Who they are, Who they are, walked
        // back to in the same way. Change › (onOpen) still opens a step that returns to the review.
        // Sent back, it goes to Your characters, and what was changed stays (sb-6).
        onBack={(data) => {
          if (sentBack) return onLeave();
          const last = laterPlanned.at(-1);
          openFromReview(last?.replace(/^trait:/, '') ?? 'who', data);
          if (last) setLater({ character: refOf(data.character), creation: asRecord(data.character.creation), steps: laterPlanned, at: laterPlanned.length - 1 });
          else {
            // Walked back to, with no steps after it: Who they are's Next clears both and returns to the review (#750 review).
            setAfterWho({ character: refOf(data.character), creation: asRecord(data.character.creation), steps: [] });
            setWalkBack(true);
          }
        }}
        onSend={sendReviewed}
        onLeave={() => {
          toast({ text: `${name.trim() || 'Your character'} is saved. Carry on from Your characters.` });
          // Through the host's Leave, so a leave to an item of the app's menu goes there instead (final draft 9).
          (hostLeave ?? onLeave)();
        }}
        // Start over (final drafts D): a draft never sent is deleted by its owner (hard rule 4's first exception), the
        // picks kept on this device are forgotten, and creation opens again at step 1.
        onStartOver={async (data) => {
          const gone = await runCommand(registry, db, user, deleteCharacter, { character: refOf(data.character) });
          if (!gone.ok) {
            stepFailed(gone.message);
            return false;
          }
          forgetKept(user.id, campaign.id);
          // Step 1 opens again: no toast (table 92-T, a result the screen shows).
          onStartOver();
          return true;
        }}
        // No approval needed (cs-24): "Add to the party".
        sendLabel={atOnce ? 'Add to the party' : 'Send to the GM'}
        sendHint={atOnce ? 'Joins the party at once' : 'Goes to the GM for approval'}
        sentBack={sentBack}
        barActions={sentBack ? <SentBackBar /> : undefined}
      />
    ) : null;

  // Guided: the review comes last, with Send to the GM; then the player lands on the campaign (A6).
  if (reviewShown) return reviewScreen();
  if (drafted && !whoChange && !later && !redo) {
    // Without the class in the setting (a pack taken off), the older review still opens the draft.
    return (
      <DraftReview
        db={db}
        user={user}
        campaign={campaign}
        characterId={drafted}
        fieldDefs={fieldDefs}
        off={fieldsOffNow}
        onSent={(sent) => {
          toast(sent);
          onDone();
        }}
        onBack={sentBack ? onLeave : undefined}
      />
    );
  }

  // The draft and its record while the steps after Who they are are walked, or while Back has gone before them.
  const walk = later ?? afterWho;
  // Saves a trait list's picks on its field and fills the gear they grant (cr-17), with Undo; an earlier pick's gear goes
  // back out. Next saves all N; Decide later and Save and leave save the ones made so far (pf-16, #2653). Gives the
  // fields as saved, or null when it failed (said).
  const saveTrait = (...save: Parameters<typeof saveTraitNow>): Promise<FieldInputs | null> => {
    const turn = traitSaveRef.current.then(() => saveTraitNow(...save));
    traitSaveRef.current = turn.catch(() => null);
    return turn;
  };
  const saveTraitNow = async (trait: (typeof traits)[number], picks: readonly TraitPick[], rolled: RolledSpell | null, inputs: FieldInputs, say = stepFailed): Promise<FieldInputs | null> => {
    if (!walk || !setting) return null;
    const { inputs: next, keep } = afterPicks({ ...inputs, [trait.field.key]: traitValues(trait, picks) }, inputs);
    const fields = readFieldInputs(fieldDefs, next, { creating: true });
    if (!fields.ok) {
      say(fields.message);
      return null;
    }
    const saved = await runCommand(registry, db, user, editCharacter, { character: walk.character, changes: { fields: fields.values } });
    if (!saved.ok) {
      say(saved.message);
      return null;
    }
    keep();
    if (traitGearStands(trait, traitPicksOf(trait, inputs[trait.field.key]), picks, walk.creation, rolled)) return next;
    const gear = await grantTraitGear(db, user, setting, walk.character, trait.id, pickedGearEntry(trait.list, picks), rolled);
    if (gear.ok) gearOwedRef.current.delete(trait.id);
    else gearOwedRef.current.add(trait.id);
    if (!gear.ok) {
      say(gear.message);
      // Save and leave stays once, so this is read; a step's Next goes on under it.
      if (say !== stepFailed) return null;
    } else if (grantedWords(gear))
      toast({
        text: grantedWords(gear),
        ...(gear.added.length > 0 ? { onUndo: () => void undoTraitGear(db, user, walk.character, trait.id).then((undone) => !undone.ok && toast({ text: undone.message, error: true })) } : {}),
      });
    return next;
  };
  // Save and leave (#2653): every pick made and not saved yet is saved as Decide later saves it, on this step and on
  // the ones Back passed, from Who they are and the guided steps too. To finish stays as it is; the review's own checks still ask for what is missing.
  const keepUnsaved = async (): Promise<boolean> => {
    if (!walk) return true;
    const unkept = (message: string) => stepFailed(`Your last picks weren't saved. ${message}`);
    let inputs = fieldInputs;
    const edit = async (changes: Parameters<typeof editCharacter.run>[2]['changes']) => {
      const saved = await runCommand(registry, db, user, editCharacter, { character: walk.character, changes });
      if (!saved.ok) unkept(saved.message);
      return saved.ok;
    };
    const record = async (also: (record: Record<string, unknown>) => Record<string, unknown>) => {
      const saved = await changeCreation({ db, user, character: walk.character }, (now) => {
        const next = also(now);
        return JSON.stringify(next) === JSON.stringify(now) ? null : next;
      });
      if (!saved.ok) unkept(saved.message);
      return saved.ok;
    };
    const keepStep = async (id: string): Promise<boolean> => {
      if (id === 'spells' && spellPlan) {
        const character = { ...walk.character, toFinish: toFinishOf(walk.creation) };
        const saved = await runCommand(registry, db, user, setSpellBook, { character, spellIds: bookOf(spellPlan, cleanPicks(spellPlan, spellPicks)) });
        if (!saved.ok) unkept(saved.message);
        return saved.ok && (spellPlan.lists.length === 0 || (await record((now) => withSpellList(now, spellPlan.listPicked))));
      }
      if (id === 'languages' && languagesField && languagePlan && stepPicks.languages) {
        const picks = stepPicks.languages;
        const next = { ...inputs, [languagesField.key]: languageText(languagesOfPlan(languagePlan, picks)) };
        const fields = readFieldInputs(fieldDefs, next, { creating: true });
        if (!fields.ok) {
          unkept(fields.message);
          return false;
        }
        if (!(await edit({ fields: fields.values }))) return false;
        inputs = next;
        setFieldInputs(next);
        return record((now) => withStepApprovals(now, 'languages', languageApprovals(languagePlan, picks)));
      }
      if (id === 'weaponSkills' && weapons) {
        const picks = stepPicks.weaponSkills ?? [];
        return (await edit({ weaponSkills: picks })) && record((now) => withStepApprovals(now, 'weaponSkills', setupApprovals(weapons, picks)));
      }
      if (id === 'expertise' && planned.expertise) return edit({ expertise: stepPicks.expertise ?? {} });
      if (id === 'details' && stepPicks.details) return edit({ details: stepPicks.details });
      const trait = id.startsWith('trait:') ? traits.find((t) => t.id === id.slice('trait:'.length)) : undefined;
      const made = trait && stepPicks.traits?.[trait.id];
      if (!trait || !made || (trait.list.levels && made.length > trait.list.rolls)) return true;
      // What the field can't hold ("wolves; boars", one typed twice) is refused, as Decide later refuses it (#2107).
      const problem = traitChoicesProblem(trait.list, made, { later: true });
      if (problem) {
        unkept(problem);
        return false;
      }
      const picks = picksToKeep(trait.list, made);
      const rolled = stepPicks.traitSpells?.[trait.id] ?? null;
      if (!gearOwedRef.current.has(trait.id) && traitUnchanged(trait, traitPicksOf(trait, inputs[trait.field.key]), picks, walk.creation, rolled)) return true;
      const next = await saveTrait(trait, picks, rolled, inputs, unkept);
      if (next) inputs = next;
      return next !== null;
    };
    for (const id of unsaved) {
      if (!(await keepStep(id))) return false;
      settled(id);
    }
    return true;
  };
  const leaveKeeps = walk && unsaved.length > 0 ? <LeaveKeeps keep={keepUnsaved} /> : null;

  if (later && chosen && setting) {
    const step = later.steps[later.at];
    // `written`: the step's picks are saved now. Put off without them, they still wait for Save and leave (#2653).
    const advance = (creation = later.creation, written = true) => {
      if (step && written) settled(step);
      if (later.at + 1 < later.steps.length) setLater({ ...later, creation, at: later.at + 1, back: false });
      else {
        // The last step walked, or a step opened from the review (cr-18): the review, read again.
        setLater(null);
        setDrafted(later.character.id);
        setReviewVersion((v) => v + 1);
      }
    };
    // Back from a step after "Who are they?": the step before it; from the first, Who they are again on the draft
    // (ct3-5), its Next coming back to these steps. A step opened from the review goes back there, as saved. A step that
    // saved the record (Gear) passes it: Who they are's Next walks on with it, so the given gear isn't given again.
    const back = (creation: Record<string, unknown> = later.creation) => {
      if (later.review) return setLater(null);
      if (later.at > 0) return setLater({ ...later, at: later.at - 1, back: true });
      setDrafted(later.character.id);
      setDraftRef(later.character);
      setAfterWho({ character: later.character, creation, steps: later.steps });
      setWalkBack(true);
      setWho({ level });
      setLater(null);
    };
    // No counter on a step opened from the review (its Next comes back).
    const shellAt = later.review ? undefined : { at: ownSteps + 2 + later.at, of: ownSteps + 2 + later.steps.length };
    const held = (screen: ReactNode) => (
      <>
        {leaveKeeps}
        {screen}
        {/* A save the server refused, said from the tapped button (`stepFailed`). */}
        {refusalTip}
      </>
    );
    if (step === 'spells' && spellPlan) {
      const guide = stepGuide(setting.rulesSets, 'spells');
      const character = { ...later.character, toFinish: toFinishOf(later.creation) };
      const keepList = spellPlan.lists.length > 0 ? (record: Record<string, unknown>) => withSpellList(record, spellPlan.listPicked) : undefined;
      return held(
        <FirstSpellsStep
          key="spells"
          plan={spellPlan}
          tables={setting.all}
          picks={cleanPicks(spellPlan, spellPicks)}
          onPicks={(picks) => {
            setSpellPicks(picks);
            touch('spells');
          }}
          title={spellsTitle(setting.rulesSets, spellPlan)}
          counter={shellAt}
          why={guide.why === APP_WHY.spells ? spellsStepWhy(spellPlan, guide.why) : guide.why}
          help={guide.help ?? APP_HELP.spells ?? null}
          level={level}
          onBack={() => back()}
          // The Undo of a rolled book's Pick that moved on (ct-1): this step again (the book is written again at its Next).
          onReturn={() => setLater(later)}
          onSave={async (book) => {
            const saved = await runCommand(registry, db, user, setSpellBook, { character, spellIds: book });
            if (!saved.ok) {
              stepFailed(saved.message);
              return false;
            }
            // The picked list goes with the step's picks (cl-4), through the creation command; fixed once approved (saveToFinish).
            const done = await saveToFinish(db, user, later.character, 'spells', false, keepList);
            advance(done.ok ? done.creation : later.creation);
            return true;
          }}
          onLater={
            required.has('spells')
              ? undefined
              : async (book) => {
                  // What's picked so far goes in the book; First spells goes on the To finish card.
                  const saved = await runCommand(registry, db, user, setSpellBook, { character, spellIds: book });
                  if (!saved.ok) return stepFailed(saved.message);
                  const listed = await saveToFinish(db, user, later.character, 'spells', true, keepList);
                  if (!listed.ok) return stepFailed(listed.message);
                  advance(listed.creation);
                }
          }
        />
      );
    }
    if (step === 'gear') {
      // Gear (cr-14, m5b-0c slice 5): the money roll, kits, the shop and the load, on the shell.
      const guide = stepGuide(setting.rulesSets, 'gear');
      return held(
        <StartingGear
          key="gear"
          db={db}
          user={user}
          setting={setting}
          character={later.character}
          name={name.trim()}
          classRef={chosen.klass.packEntryId}
          raceRef={chosen.race?.packEntryId ?? null}
          patronGarb={patronGarbFor(setting, later.creation, { level, classRef: chosen.klass.packEntryId, raceRef: chosen.race?.packEntryId ?? null }, fieldDefs)}
          moneyRoll={moneyRoll}
          money={money}
          onMoney={setMoney}
          creation={later.creation}
          title={guideTitle(setting.rulesSets, 'gear', GEAR_TITLE)}
          counter={shellAt}
          why={guide.why}
          help={guide.help ?? null}
          onBack={(creation) => (later.at > 0 ? setLater({ ...later, creation, at: later.at - 1, back: true }) : back(creation))}
          onDone={(creation) => advance(creation)}
          // Next's take undone after the walk went on (cs-42): keep the record it saved, and read the review again.
          onUndone={(creation) => {
            setLater((l) => (l ? { ...l, creation } : l));
            setReviewVersion((v) => v + 1);
          }}
          onLater={
            required.has('gear')
              ? undefined
              : async () => {
                  const listed = await saveToFinish(db, user, later.character, 'gear', true);
                  if (!listed.ok) return stepFailed(listed.message);
                  advance(listed.creation);
                }
          }
        />
      );
    }
    // Languages, weapon skills and trait lists on the creation step shell (m5b-0c slice 6, cr-15 … cr-17).
    if (step === 'languages' && languagesField && languagePlan) {
      const guide = stepGuide(setting.rulesSets, 'languages');
      return held(
        <LanguagesStep
          key="languages"
          plan={languagePlan}
          initial={stepPicks.languages ?? picksFromSaved(languagePlan, fieldInputs[languagesField.key])}
          onPicks={(picks) => {
            setStepPicks((was) => ({ ...was, languages: picks }));
            touch('languages');
          }}
          title={guideTitle(setting.rulesSets, 'languages', 'Languages')}
          // The app's line, then the score's extra tongues as a fact (cs-2); a pack's own line stands as written.
          why={guide.why === APP_WHY.languages ? languagesLine(guide.why, languagePlan, abilityNames(setting.rulesSets, fieldDefs)(languagePlan.ability).long) : guide.why}
          help={guide.help ?? APP_HELP.languages ?? null}
          counter={shellAt}
          derived={languageDerived(fieldDefs, derivedRows(derivedDefs, derivedFills, derivedNotes), languagePlan.ability, chosen && classLiteracyAt(chosen.klass.data, level) !== null ? chosen.klass.name : null)}
          onBack={() => back()}
          onSave={async (list, picks) => {
            const next = { ...fieldInputs, [languagesField.key]: languageText(list) };
            const fields = readFieldInputs(fieldDefs, next, { creating: true });
            if (!fields.ok) {
              stepFailed(fields.message);
              return false;
            }
            const saved = await runCommand(registry, db, user, editCharacter, { character: later.character, changes: { fields: fields.values } });
            if (!saved.ok) {
              stepFailed(saved.message);
              return false;
            }
            setFieldInputs(next);
            // Done now: off the To finish list, if it was put there before; a language learnt with the GM's leave
            // (cs-6) is flagged for the GM beside the race's and class's.
            const done = await saveToFinish(db, user, later.character, 'languages', false, (record) => withStepApprovals(record, 'languages', languageApprovals(languagePlan, picks)));
            advance(done.ok ? done.creation : later.creation);
            return true;
          }}
          onLater={
            required.has('languages')
              ? undefined
              : () =>
                  void saveToFinish(db, user, later.character, 'languages', true).then((saved) => {
                    if (!saved.ok) return stepFailed(saved.message);
                    advance(saved.creation, false);
                  })
          }
        />
      );
    }
    if (step === 'weaponSkills' && weapons) {
      return held(
        <WeaponSkillsStep
          key="weaponSkills"
          groups={weapons.groups}
          restricted={weapons.restricted}
          raceRefused={weapons.raceRefused}
          exceptions={weapons.exceptions}
          proficiency={weapons.proficiency}
          allowed={weapons.allowed}
          damageRule={weapons.damage}
          rulesSets={setting.rulesSets}
          chosen={stepPicks.weaponSkills ?? []}
          onPicks={(picks) => {
            setStepPicks((was) => ({ ...was, weaponSkills: picks }));
            touch('weaponSkills');
          }}
          carried={[]}
          title={guideTitle(setting.rulesSets, 'weaponSkills', 'Weapon skills')}
          why={weaponSkillsWhy(packWhy(setting.rulesSets, 'weaponSkills'), weapons.proficiency)}
          help={stepGuide(setting.rulesSets, 'weaponSkills').help ?? APP_HELP.weaponSkills ?? null}
          counter={shellAt}
          onBack={() => back()}
          onSave={async (picks) => {
            const saved = await runCommand(registry, db, user, editCharacter, { character: later.character, changes: { weaponSkills: picks } });
            if (!saved.ok) {
              stepFailed(saved.message);
              return false;
            }
            // A weapon the class or the race forbids (R3-5, #2666) is flagged for the GM, as a closed class is.
            const done = await saveToFinish(db, user, later.character, 'weaponSkills', false, (record) => withStepApprovals(record, 'weaponSkills', setupApprovals(weapons, picks)));
            advance(done.ok ? done.creation : later.creation);
            return true;
          }}
          onLater={
            required.has('weaponSkills')
              ? undefined
              : () =>
                  void saveToFinish(db, user, later.character, 'weaponSkills', true).then((saved) => {
                    if (!saved.ok) return stepFailed(saved.message);
                    advance(saved.creation, false);
                  })
          }
        />
      );
    }
    if (step === 'expertise' && planned.expertise) {
      const setup = planned.expertise;
      // The skills' pack and page under a skill's words (X4): the class's.
      const klassPack = setting.packs.find((p) => p.packId === chosen.klass.packId);
      const classPage = packAndPage(klassPack?.shortName ?? klassPack?.name ?? '', typeof chosen.klass.data.source === 'string' ? chosen.klass.data.source.trim() : '', klassPack?.sourceTitles);
      return held(
        <ExpertiseStep
          key="expertise"
          setup={setup}
          level={level}
          saved={{}}
          chosen={stepPicks.expertise ?? {}}
          who={{ gm: false, approved: false }}
          onPicks={(points) => {
            setStepPicks((was) => ({ ...was, expertise: points }));
            touch('expertise');
          }}
          title={guideTitle(setting.rulesSets, 'expertise', setup.rule.name)}
          why={stepGuide(setting.rulesSets, 'expertise').why}
          help={stepGuide(setting.rulesSets, 'expertise').help}
          source={classPage || undefined}
          counter={shellAt}
          onBack={() => back()}
          onSave={async (points) => {
            const saved = await runCommand(registry, db, user, editCharacter, { character: later.character, changes: { expertise: points } });
            if (!saved.ok) {
              stepFailed(saved.message);
              return false;
            }
            const done = await saveToFinish(db, user, later.character, 'expertise', false);
            advance(done.ok ? done.creation : later.creation);
            return true;
          }}
          onLater={
            required.has('expertise')
              ? undefined
              : () =>
                  void (async () => {
                    // The points spent so far are kept (as a trait list's picks are, pf-16); the rest wait on To finish.
                    // Written whenever they differ from what's saved, a full take-back too (#1093 review, 2).
                    const points = stepPicks.expertise ?? {};
                    const before = await loadSavedExpertise(db, later.character.id);
                    if (!before || !sameExpertise(points, readExpertise(before.expertise))) {
                      const kept = await runCommand(registry, db, user, editCharacter, { character: later.character, changes: { expertise: points } });
                      if (!kept.ok) return stepFailed(kept.message);
                    }
                    const listed = await saveToFinish(db, user, later.character, 'expertise', true);
                    if (!listed.ok) return stepFailed(listed.message);
                    advance(listed.creation);
                  })()
          }
        />
      );
    }
    const trait = step?.startsWith('trait:') ? traits.find((t) => t.id === step.slice('trait:'.length)) : undefined;
    if (trait) {
      const kept = stepPicks.traits?.[trait.id];
      // Picks ticked and not saved before the level went down may be more than it gives now: picked again (#2102).
      const pickNow = kept !== undefined && (!trait.list.levels || kept.length <= trait.list.rolls) ? kept : traitPicksOf(trait, fieldInputs[trait.field.key]);
      const keptRoll = stepPicks.traitSpells?.[trait.id];
      const savePicks = async (picks: readonly TraitPick[], rolled: RolledSpell | null) => (await saveTrait(trait, picks, rolled, fieldInputs)) !== null;
      return held(
        <TraitListStep
          key={step}
          list={trait.list}
          tables={setting.all}
          chosen={pickNow}
          rollPlan={(entry) => entryRollPlan(entry.spellRoll, setting.all)}
          powerSpell={(spellId) => powerSpell(spellId, setting.all)}
          rolled={keptRoll !== undefined ? keptRoll : rolledSpellOf(later.creation, trait.id, pickNow.flatMap((p) => ('entryId' in p ? [p.entryId] : [])).find((id) => trait.list.entries.find((e) => e.id === id)?.spellRoll) ?? null)}
          onPicks={(picks, rolled) => {
            setStepPicks((was) => ({ ...was, traits: { ...was.traits, [trait.id]: picks }, traitSpells: { ...was.traitSpells, [trait.id]: rolled } }));
            touch(step ?? '');
          }}
          {...traitLines(trait.list)}
          help={traitHelp(trait.list)}
          counter={shellAt}
          itemName={(itemId) => resolveReplaced(setting.items, 'item', itemId)?.name}
          onBack={() => back()}
          onSave={async (picks, rolled) => {
            if (!(await savePicks(picks, rolled))) return false;
            const done = await saveToFinish(db, user, later.character, trait.id, false);
            advance(done.ok ? done.creation : later.creation);
            return true;
          }}
          onLater={
            traitRequired(required, trait.id)
              ? undefined
              : async (picks, rolled) => {
                  // Some picked (pf-16), or a second choice still to make (#2107): kept with the spell rolled under one, and the step goes on To finish for
                  // the rest. Nothing changed since the last save (look-back review of #663): nothing is written
                  // beyond putting it on To finish.
                  const saved = traitPicksOf(trait, fieldInputs[trait.field.key]);
                  const unchanged = traitUnchanged(trait, saved, picks, later.creation, rolled);
                  if (unchanged && toFinishOf(later.creation).includes(trait.id)) return advance(later.creation);
                  if (laterKeepsPicks(trait.list, picks) && !unchanged && !(await savePicks(picks, rolled))) return;
                  const done = await saveToFinish(db, user, later.character, trait.id, true);
                  if (!done.ok) return stepFailed(done.message);
                  advance(done.creation, unchanged || laterKeepsPicks(trait.list, picks));
                }
          }
        />
      );
    }
    // Details (cs-1; mockup creation/11): optional, skipped in one tap, never blocking Send; saved on the fields.
    if (step === 'details' && kindredNow) {
      const guide = stepGuide(setting.rulesSets, 'details');
      return held(
        <DetailsStep
          key="details"
          tables={kindredTablesNow}
          kindred={kindredNow.name}
          physical={physicalOf(kindredNow)}
          details={stepPicks.details ?? detailsOf(null)}
          onDraft={(details) => {
            setStepPicks((was) => ({ ...was, details }));
            touch('details');
          }}
          title={guideTitle(setting.rulesSets, 'details', STEP_TITLES.details)}
          why={guide.why}
          help={guide.help ?? APP_HELP.details ?? null}
          counter={shellAt}
          onBack={() => back()}
          onSave={async (details) => {
            const saved = await runCommand(registry, db, user, editCharacter, { character: later.character, changes: { details } });
            // A failed save stays on the step, said on the foot's ▲ line (after-test A11); offline in its own words.
            if (!saved.ok) return typeof navigator !== 'undefined' && navigator.onLine === false ? SEND_OFFLINE : saved.message;
            advance();
            return null;
          }}
        />
      );
    }
    // A step with nothing to show now (the steps were set when the draft was made; a level changed on Who they are since
    // can leave the class nothing there): straight on; reached by Back, its line says why (clo-5, final drafts F).
    if (later.back) {
      return held(
        <SkippedStep
          key={`${later.at}-${step ?? ''}`}
          title={guideTitle(setting.rulesSets, (step ?? 'details') as GuideStep, toFinishName(step ?? ''))}
          counter={shellAt}
          why={skippedWhy(step ?? '', chosen?.klass.name ?? '')}
          onBack={() => back()}
          onNext={() => advance()}
        />
      );
    }
    return <SkipStep key={`${later.at}-${step ?? ''}`} onSkip={() => advance()} />;
  }

  if (sent) {
    return (
      <section className="auth auth--centred">
        <h1 className="auth__title">{sent} is ready</h1>
        <p className="auth__meta">{joined ? 'They’ve joined the party.' : 'Sent to the GM for approval.'}</p>
        <button type="button" className="button-quiet" onClick={onDone}>
          Back to {campaign.name}
        </button>
      </section>
    );
  }

  if (path === null) return <CreationLoading line="Loading your setting's rules…" />;

  // The first page (106-6b, #2402): Guided or Freeform. Coming back after Leave (cw-13; final drafts F, mockup
  // creation/final/08), Continue where you left off is a sheet over it, naming what was kept, where and when; Continue
  // carries the accent. ✕ leaves the picks kept.
  if (path === 'start') {
    const when = keptPicks ? keptWhen(keptPicks.savedAt) : '';
    return (
      <section className="creation-step" aria-labelledby="new-character-way">
        {/* Back on the first page leaves (N9: no Later button). */}
        <CreationBar title="New character" titleId="new-character-way" onBack={onDone} />
        <GuidedInstruction>How do you want to make them?</GuidedInstruction>
        <div className="guided__choices">
          <ChoiceCard title="Guided" summary="Step by step, from your setting." onChoose={() => setPath('guided')} />
          <ChoiceCard title="Freeform" summary="Type in what you rolled." onChoose={() => setPath('form')} />
        </div>
        {keptPicks && !continueKept && !keptAside && (
          <Dialog label="Continue where you left off?" onClose={() => setKeptAside(true)}>
            <p className="reading">{`You left a character on this device${when ? ` ${when}` : ''}: ${keptWords(keptPicks) || 'your first steps'}.`}</p>
            {/* The quiet line keeps its first sentence (dec-10 B, cs-6). */}
            <p className="auth__meta">Kept on this device only.</p>
            <div className="dialog__actions">
              <button
                type="button"
                className="button-secondary"
                onClick={() => {
                  forgetKept(user.id, campaign.id);
                  setKeptPicks(null);
                }}
              >
                Start again
              </button>
              <button
                type="button"
                className="button-primary"
                onClick={() => {
                  setContinueKept(true);
                  setPath('guided');
                }}
              >
                Continue
              </button>
            </div>
          </Dialog>
        )}
      </section>
    );
  }

  /** Back off a redo (its first step's Back): the review again, nothing written. */
  const cancelRedo = () => {
    setRedo(null);
    setResumeAt(null);
    setPath('form');
  };
  /**
   * The re-walk's end (cf-7): the choice goes onto the draft through creation.redo. The fields that hold the scores
   * and the race follow, and the rules' fills with them (as at the first walk). A changed race or class clears the
   * later steps' picks: here each trait field and the languages the old race or class gave (the player's own picks
   * stay, re-counted when the step is walked again); the command clears the book, the gear and the weapon skills. A
   * toast says so, with Undo (the log's, as one change); then those steps are walked again, to the review.
   */
  async function finishRedo(choice: GuidedChoice) {
    if (!redo || !setting || busy) return;
    const c = redo.character;
    const was = chosen;
    const changed = raceOrClassChanged({ classRef: c.classRef, raceRef: c.raceRef }, { classRef: choice.klass.packEntryId, raceRef: choice.race?.packEntryId ?? null });
    const highest = classLevelCap(choice.klass, raceAsPlayed(choice.race ?? null, choice.klass));
    const atLevel = highest !== null && c.level > highest ? highest : c.level;
    const next = plannedFor(choice, atLevel);
    // Every field's saved value, those the new class or kindred hides too (cs-3: kept, shown again on a change back).
    const base = fieldInputsFrom(campaignFields, c.fields);
    const filled: FieldInputs = {};
    for (const def of fieldDefs) {
      const ability = Object.keys(choice.scores).find((k) => holdsAbility(def.key, k));
      if (ability) filled[def.key] = String(choice.scores[ability]);
      if (def.key.toLowerCase() === 'race') filled[def.key] = choice.race?.name ?? classRace(choice.klass.data, setting.all.filter((e) => e.kind === 'race'))?.name ?? '';
    }
    if (changed) {
      for (const t of [...everyTraitStep(), ...next.traits]) filled[t.field.key] = '';
      if (languagesField && next.languagePlan) {
        const picks = languagePlan ? picksFromSaved(languagePlan, base[languagesField.key]) : { chosen: [], others: [] };
        const kept = picks.chosen.filter((id) => next.languagePlan!.offered.some((o) => o.id === id));
        filled[languagesField.key] = languageText(languagesOfPlan(next.languagePlan, { chosen: kept, others: picks.others }));
      }
    }
    // The patron changed on its step (pt-10): the alignment and affiliation it sets follow, written with the redo.
    const savedPatron = patronChoiceOf(c.creation);
    const patronChanged = (savedPatron.patron?.id ?? null) !== (choice.patron?.id ?? null) || !!savedPatron.patronLater !== !!choice.patronLater;
    const byPatron = patronChanged ? patronFills(choice, base, savedPatron.patron?.name ?? '') : null;
    if (byPatron) Object.assign(filled, byPatron.fields);
    const updated = refill(choice, atLevel, { ...base, ...filled }, was ? savedFills(setting, was, c, fieldDefs) : undefined);
    // Only what this changes goes to the command: the fields above and the rules' fills; a field given as '' is cleared.
    const keys = new Set([...Object.keys(filled), ...fieldDefs.filter((def) => def.fill).map((def) => def.key)]);
    const fields = Object.fromEntries([...keys].map((key) => [key, typeof updated[key] === 'boolean' ? updated[key] : String(updated[key] ?? '')]));
    setBusy(true);
    await settleGear(gearOf(db, user, redo.ref, setting), c.creation);
    const done = await runCommand(registry, db, user, redoCreation, {
      character: redo.ref,
      choice: { classRef: choice.klass.packEntryId, raceRef: choice.race?.packEntryId ?? null, method: choice.method, rolled: choice.rolled, scores: choice.scores, ...(choice.special?.length ? { specialApprovals: choice.special } : {}), ...(choice.scoresAverage?.length ? { scoresAverage: choice.scoresAverage } : {}), patron: choice.patron ?? null, patronLater: !!choice.patronLater },
      level: atLevel,
      fields,
    });
    if (done.ok) gearSavedAs({ db, user, character: redo.ref }, asRecord(done.value.creation));
    // The patron changed alone (pt-6, pt-11; Francis's report, 2026-11-12): its garb follows it in the pack now, not
    // only when the Gear step next opens, which a change from the review never reaches. Change patron and Next with
    // the same patron runs it too: that is how a swap that failed is tried again (gs-5); with the garb already right
    // it does nothing.
    const garbSwap = done.ok && !done.value.changed && (patronChanged || resumeAt === 'patron') ? await swapPatronGarb(db, user, setting, done.value.character, { level: atLevel, classRef: choice.klass.packEntryId, raceRef: choice.race?.packEntryId ?? null }, fieldDefs, next.gearHere) : null;
    const garbFailed = !!garbSwap && !garbSwap.ok;
    setBusy(false);
    if (!done.ok) return stepFailed(done.message);
    // The record as the swap left it, failed or not, so Gear on a walk back never takes the old garb out twice.
    const redone = garbSwap?.creation ?? done.value.creation;
    setRedo(null);
    setResumeAt(null);
    setChosen(choice);
    setDraftLevel(atLevel);
    setDraftRef(done.value.character);
    setFieldInputs(updated);
    setPath('form');
    if (!done.value.changed) {
      // Walking back (ct3-5): forward again to Who they are, then the same steps, every pick kept.
      if (walkBack) {
        setAfterWho({ character: done.value.character, creation: redone, steps: next.walked });
        setWho({ level: atLevel });
        if (garbFailed) toast({ text: garbSwapFailed(patronWordsIn(setting, redone).said), error: true });
        return;
      }
      // A patron changed (pt-10) says what it changed, as its pick did on Who they are (pt-7). Garb that couldn't
      // follow it is the ruled error alone (tr-20, tr-23: under the word limit, tr-19); the patron line is not joined
      // on, since the screen shows the patron and the leaning. A try of the garb again (the patron unchanged, the swap run) names the patron, never "Scores
      // saved.", which nothing here saved (#727 review).
      // Table 92-T: only a patron that changed the alignment or another field keeps its toast (a change elsewhere); the
      // patron alone, put off, taken off, tried again or "Scores saved." show on the review (a result the screen shows).
      const alignment = byPatron?.change && 'set' in byPatron.change ? { word: (alignmentField?.label ?? 'alignment').toLowerCase(), name: byPatron.change.set } : null;
      const cleared = byPatron?.change && 'clear' in byPatron.change ? { word: (alignmentField?.label ?? 'alignment').toLowerCase(), name: byPatron.wasAlignment } : null;
      const also = byPatron?.also?.label ?? null;
      if (garbFailed) toast({ text: garbSwapFailed(patronWordsIn(setting, redone).said), error: true });
      else if (byPatron?.patron && (alignment || cleared || also)) toast({ text: patronPickToast({ tile: patronWordsOf(setting, byPatron.patron).tile, name: byPatron.patron.name, alignment, cleared, also }) });
      setReviewVersion((v) => v + 1);
      return;
    }
    setSpellPicks(NO_PICKS);
    setUnsaved([]);
    // A class change clears the expertise points (redo.ts); a changed kindred alone keeps them.
    setStepPicks((was) => ({ weaponSkills: [], ...(!done.value.classChanged && was.expertise ? { expertise: was.expertise } : {}) }));
    const raceWord = guideTitle(setting.rulesSets, 'race', STEP_TITLES.race);
    const classWord = guideTitle(setting.rulesSets, 'class', STEP_TITLES.class);
    const what = c.classRef !== choice.klass.packEntryId ? (c.raceRef !== (choice.race?.packEntryId ?? null) ? `${raceWord} and ${classWord.toLowerCase()}` : classWord) : raceWord;
    toast({
      text: `${what} changed: ${done.value.classChanged ? CLASS_CLEARED_WORDS : CLEARED_WORDS}.`,
      onUndo: () => {
        void (async () => {
          // On the row the command answers (FX3-15, #941).
          const undone = done.target ? await undoLatest(registry, db, user, campaign.id, 'creation.redo', done.target) : ({ kind: 'nothing' } as const);
          if (undone.kind !== 'undone') return toast({ text: "Couldn't undo that. Check your connection and try again.", error: true });
          if (!undone.result.ok) return toast({ text: undone.result.message, error: true });
          // Back to the draft as it was: the old choice, the review read again.
          if (was) setChosen(was);
          setLater(null);
          setAfterWho(null);
          setWho(null);
          setKeptHp(c.hpMax);
          showSaved(c, was);
          // The review shows it as it was: no toast (table 92-T, a result the screen shows).
          setReviewVersion((v) => v + 1);
        })();
      },
    });
    // On a class change the hit points went with the old die (ruled B, amended: not on a race change alone): Who they
    // are first for the new roll when the campaign asks one (the name, alignment and the rest kept), then the cleared
    // steps; otherwise straight to those.
    if (hpAsk && done.value.classChanged) {
      setName(c.name);
      setBackstory(c.backstory);
      setKeptHp(null);
      resetHp();
      setKeptRoll(null);
      setSavedPortrait(c.portraitAssetId);
      setPortraitChoice(null);
      setError(null);
      setAfterWho({ character: done.value.character, creation: done.value.creation, steps: next.walked });
      setWho({ level: atLevel });
    } else if (next.walked.length > 0) setLater({ character: done.value.character, creation: done.value.creation, steps: next.walked, at: 0 });
    else setReviewVersion((v) => v + 1);
  }

  if (path === 'guided' && setting) {
    return (
      <>
        <GuidedCreation
          key={`${resumeAt ?? 'start'}${resumeUnpick ? ':unpick' : ''}`}
          setting={setting}
          // An ability's name: the GM's own field label, else the setting's, else the key (ruled 2026-10-29, B6).
          labels={(key) => abilityNames(setting.rulesSets, fieldDefs)(key).short}
          // The full name on the Scores step (cw-11).
          names={(key) => abilityNames(setting.rulesSets, fieldDefs)(key).long}
          onBack={() => (redo ? cancelRedo() : setPath('start'))}
          // A redo from the review (cr-18): Back on its first step returns to the review (the top row has Leave, cw-11).
          backOnFirst={!!redo}
          // Leave keeps the picks on this device (cw-13); Continue brings them back. Not on a redo: the draft holds them.
          keep={redo ? undefined : { userId: user.id, campaignId: campaign.id }}
          kept={continueKept && !redo ? keptPicks : null}
          // Back from the step Change opened, with nothing changed, returns to the review too (cw-11); not on a walk back (ct3-5).
          reviewBack={!!redo && !walkBack}
          resume={chosen && resumeAt ? { choice: chosen, step: resumeAt, unpick: resumeUnpick } : undefined}
          stepsAfter={1 + laterPlanned.length + 1}
          // The counter's total once the class is picked (ruled B 2026-11-05): Who they are, the later steps for that class, the review.
          stepsAfterFor={(choice) => 1 + plannedFor(choice, level).steps.length + 1}
          alignmentNames={alignmentNames}
          // A redo's end writes the change (cf-7): there the class's Pick waits for Next.
          finishOnPick={!redo}
          onDone={(choice, picked) => {
            if (redo) return void finishRedo(choice);
            // The draft takes over from the kept picks (cw-13; GuidedCreation forgot them on the device).
            setKeptPicks(null);
            setContinueKept(false);
            setResumeAt(null);
            setResumeUnpick(false);
            setChosen(choice);
            // The class's Pick moved on (ct-1): say so, with Undo back to the class step as that Pick found it: the class
            // held before is picked again (#683; one its method hides has no other way back), else nothing is.
            if (picked)
              toast({
                text: `${choice.klass.name} picked${choice.special?.some((s) => s.step === 'class') ? ': needs the GM’s special approval' : ''}`,
                onUndo: () => {
                  if (picked.before) setChosen(picked.before);
                  setResumeAt('class');
                  setResumeUnpick(!picked.before);
                  setPath('guided');
                },
              });
            // The scores fill the campaign's fields that have their names (a sheet layout's STR, say).
            const filled: FieldInputs = {};
            for (const def of fieldDefs) {
              const ability = Object.keys(choice.scores).find((k) => holdsAbility(def.key, k));
              if (ability) filled[def.key] = String(choice.scores[ability]);
              if (def.key === 'languages' && !fieldInputs[def.key]) filled[def.key] = languagesOf(choice, fieldDefs, fieldInputs, setting.rulesSets);
              // A campaign field for the race (an older sheet layout added one) shows the race chosen (M4b re-test).
              // With no race picked (the class is the race), the race the class names, else none (ruled 2026-10-29, B10).
              if (def.key.toLowerCase() === 'race')
                filled[def.key] = choice.race?.name ?? classRace(choice.klass.data, setting.all.filter((e) => e.kind === 'race'))?.name ?? '';
            }
            const highest = classLevelCap(choice.klass, raceAsPlayed(choice.race ?? null, choice.klass));
            const atLevel = highest !== null && level > highest ? highest : level;
            // The patron picked on its step (pt-10) sets or narrows the alignment and fills the affiliation (pt-3, pt-7);
            // Who they are's alignment line says why.
            const base = { ...fieldInputs, ...filled };
            refill(choice, atLevel, { ...base, ...patronFills(choice, base, chosen?.patron?.name ?? '').fields });
            setPath('form');
          }}
        />
        {leaveKeeps}
        {leaveKeeps && refusalTip}
      </>
    );
  }

  // A field change; a language named after a field (an "Alignment" tongue) follows it until the player changes the list (N7).
  const setField = (key: string, value: string | boolean) =>
    setFieldInputs((inputs) => {
      const next = { ...inputs, [key]: value };
      if (chosen && key !== 'languages' && typeof inputs.languages === 'string' && inputs.languages === languagesOf(chosen, fieldDefs, inputs, setting?.rulesSets ?? [])) {
        next.languages = languagesOf(chosen, fieldDefs, next, setting?.rulesSets ?? []);
      }
      return next;
    });

  // Who they are (cr-12; mockup creation/04), on the creation step shell: only what nothing else fills (the name, the
  // hit points rolled, the alignment, a portrait, the layout's free fields), then the Derived fields, read-only.
  if (chosen && setting) {
    const guide = stepGuide(setting.rulesSets, 'who');
    const alignmentKey = alignmentField?.key ?? '';
    // A reopened draft keeps its saved hit points while nothing new is entered (m5b-0c slice 7).
    const hpKept = hpKeptNow;
    const hpState = hpRule ? (hpKept ? { typed: true, problem: null } : { typed: hpText.trim() !== '', problem: hpRule.dice ? hpProblem(hpText, hpRule) : parseHpMax(hpText) ? null : hpText.trim() ? HP_ERROR : 'Type the hit points your GM gives you.' }) : null;
    const alignmentWord = (alignmentField?.label ?? 'alignment').toLowerCase();
    // Fields fed by a table (the knight's liege, cs-3, G-89): the table opens, the row tapped is saved; a row carrying
    // an alignment sets the character's, and the alignment group then offers only it, with a line saying why.
    const fromTables = tableFields(fieldDefs, new Map([...layout].map(([key, hint]) => [key, hint.from])), entriesInPlay(setting.all).filter((e) => e.kind === 'table'));
    const tableKeys = new Set(fromTables.map((f) => f.key));
    const setBy = alignmentSetBy(fromTables, fieldInputs);
    // A patron picked leaves only the alignments its followers may have (pt-3), after the liege's.
    const offered = patronAlignmentOffer(alignmentOfferSet(alignmentOffered, alignments.length > 0 ? setBy : null, klassWord, alignmentWord), alignments.length > 0 ? patron : null, alignmentWord, patronWordsOf(setting, patron).said);
    // A pick from a table (cw-5, cw-12; Design's answers 2026-11-06): the field gets the row's plain name (else its
    // words); a row carrying an alignment sets the character's; the layout's `alsoFills` field (the knight's
    // affiliation) gets the same name while it's empty or still holds what the previous pick wrote. The toast says what
    // changed, and its Undo puts all three back.
    const alsoFills = tableAlsoFills(setting.all);
    const pickFromTable = (key: string, words: string | null) => {
      const field = fromTables.find((f) => f.key === key);
      if (!field) return;
      const str = (k: string) => (typeof fieldInputs[k] === 'string' ? String(fieldInputs[k]) : '');
      const previous = str(key);
      const previousAt = rowOf(field.table, previous);
      const previousWords = previousAt >= 0 ? rowWords(field.table.rows[previousAt]!) : previous;
      const at = words === null ? -1 : rowOf(field.table, words);
      const row = at >= 0 ? field.table.rows[at] : undefined;
      const value = row ? rowWords(row) : (words ?? '');
      const also = alsoFillsField(fieldDefs, alsoFills.get(key));
      const was = { value: previous, alignment: str(alignmentKey), also: also ? str(also.key) : '' };
      const writeAlso = !!also && was.also !== value && mayAlsoFill(was.also, previousWords);
      const sets = row?.alignment && alignmentField ? alignmentNamed(alignments, row.alignment) : undefined;
      setField(key, value);
      if (writeAlso) setField(also.key, value);
      if (sets) setField(alignmentKey, sets.name);
      const alignmentChanged = !!sets && was.alignment !== sets.name;
      const undo = () => {
        setField(key, was.value);
        if (writeAlso) setField(also.key, was.also);
        if (alignmentChanged) setField(alignmentKey, was.alignment);
      };
      // Table 92-T: the pick shows in its row, so a toast only when it changed another field too (a change elsewhere).
      if (value && (alignmentChanged || writeAlso))
        toast({
          text: tablePickToast({ label: field.label, picked: value, alignment: alignmentChanged ? { word: alignmentWord, name: sets.name } : null, also: writeAlso ? also.label : null }),
          onUndo: undo,
        });
      // Taken off: the alsoFills field it wrote goes with it, and the toast says so.
      else if (writeAlso) toast({ text: `${field.label} taken off, and your ${also.label.toLowerCase()} with it.`, onUndo: undo });
    };
    const whoCheck = whoHint({
      name,
      hp: hpState,
      alignment:
        alignments.length > 0
          ? {
              set: typeof fieldInputs[alignmentKey] === 'string' && fieldInputs[alignmentKey] !== '',
              required: !!alignmentField?.required,
              label: alignmentField?.label ?? 'alignment',
              problem: (alignmentAskedFor(alignmentPicked(fieldInputs)) ? null : alignmentProblem(alignmentLimit, alignmentPicked(fieldInputs), klassWord, alignmentWord)) ?? alignmentSetProblem(setBy, alignmentPicked(fieldInputs), alignments, klassWord, alignmentWord) ?? patronAlignmentProblem(patron, alignmentPicked(fieldInputs), alignments, alignmentWord, patronWordsOf(setting, patron).said),
            }
          : null,
    });
    const check = whoCheck;
    // A table row's entry (cw-5): the house's name, its alignment and source, its note; Pick at its foot. A sheet on a
    // phone, beside the step from 700 px (final drafts C).
    // What a table row's entry holds (its row's ⓘ reads the same, cef-9): its note or words, and its alignment's line.
    const tableRowContent = (row: (typeof fromTables)[number]['table']['rows'][number]) => ({
      lead: row.note ?? (row.name && row.name !== row.text ? row.text : undefined),
      headings: row.alignment ? [{ label: alignmentField?.label ?? 'Alignment', text: row.alignment }] : [],
    });
    // The book's own chapter on alignment, where the pack marks its words for this step (#2500): its heading and opening line,
    // what it says of each alignment behind the alignment's tile, and its other rules as tiles. No marks: null, and the
    // group as before.
    const page = alignments.length > 0 ? stepPage(stepWords(setting, 'who'), alignments.map((a) => a.name), packSaying(setting, 'alignmentNotes')) : null;
    const general = page?.intro ? '' : alignmentLine(setting.rulesSets);
    // A chapter with a rule beside the alignments says itself who may know one: every free block of it is on the page (07).
    const ownerOnly = alignmentVisibility(setting.rulesSets) === 'owner' && !page?.rules.length;
    /** What the chapter says of one alignment, for its pop-up. */
    const wordsOfAlignment = (name: string) => {
      const text = choiceWords(page?.of(name) ?? [], name);
      return text && <StepWords text={text} tableOf={tablesOf(setting.all, page?.of(name)[0]?.packId)} />;
    };
    // An alignment's entry, for its pop-up and its row's ⓘ (cef-9): with a chapter, the book's words on it.
    const alignmentEntryOf = (name: string) => {
      const entry = alignmentField ? alignmentEntry({ all: setting.all, rulesSets: setting.rulesSets, packName: () => '', scores: {}, label: (k) => k, raceRef: null, classRef: null }, alignmentField, name) : null;
      const part = wordsOfAlignment(name);
      // The opening line stands on the page: the pop-up does not repeat it.
      return entry && page ? { ...entry, headings: [], ...(part ? { lead: undefined, part } : {}) } : entry;
    };
    const rowEntry = (asSheet: boolean) => {
      const field = tableRowOpen ? fromTables.find((f) => f.key === tableRowOpen.key) : undefined;
      const row = field && tableRowOpen ? field.table.rows[tableRowOpen.at] : undefined;
      if (!field || !row || !tableRowOpen) return null;
      const picked = rowOf(field.table, typeof fieldInputs[field.key] === 'string' ? String(fieldInputs[field.key]) : '') === tableRowOpen.at;
      return (
        <EntryPanel
          name={rowWords(row)}
          meta={field.table.source || undefined}
          // The book format (dec-10 S3): the book alone is the last line; the alignment its own line, in the pack's word.
          source={field.table.source ?? ''}
          {...tableRowContent(row)}
          picked={picked}
          onPick={() => {
            pickFromTable(field.key, picked ? null : row.text);
            setTableRowOpen(null);
          }}
          onClose={() => setTableRowOpen(null)}
          asSheet={asSheet}
        />
      );
    };
    const derived = derivedRows(derivedDefs, derivedFills, derivedNotes);
    const derivedValues = (
      <DerivedFields
        rows={derived}
        open={derivedOpen ?? false}
        onToggle={setDerivedOpen}
        onExplain={(row) => setBreakdown(derivedBreakdown(row.key, row.label) ?? { title: row.label, lines: [`${row.label} is worked out by your setting's rules from your picks. It changes when they do.`] })}
      />
    );
    const worked = hpKept ? `Now ${keptHp} hit points. Enter a new roll to change it.` : hpRule?.dice ? hpWorkedLine(hpText, hpRule) : '';
    // The setting's re-roll (cf-1): offered, never forced, when its option is on and the die showed its number or less.
    const reroll = hpReroll(setting.rulesSets);
    // Only for a roll entered: the untouched average is no roll.
    const offerReroll = !!hpRule && !hpKept && hpTouched && keptRoll !== hp.trim() && rerollOffered(hp, hpRule, reroll, (optionId) => optionOn(setting, optionId));
    return (
      <CreationStep
        title={guideTitle(setting.rulesSets, 'who', STEP_TITLES.who)}
        counter={whoChange && !walkBack ? undefined : { at: ownSteps + 1, of: totalSteps }}
        why={guide.why}
        help={guide.help ?? APP_HELP.who ?? null}
        onBack={() => {
          // Walking back (ct3-5): the draft is made, so the guided steps open as a redo of it, every value kept.
          if (walkBack && draftRef) {
            const ref = draftRef;
            const button = tappedButton();
            return void loadMyCharacters(db, campaign.id, user.id).then((mine) => {
              const c = mine?.find((x) => x.id === ref.id);
              if (!c) return refusedBack("Couldn't open the earlier steps. Check your connection and try again.", button);
              setRedo({ ref, character: c });
              setResumeAt('adjust');
              setResumeUnpick(false);
              setWho(null);
              showSaved(c);
              setKeptHp(c.hpMax);
              resetHp();
              setError(null);
              setPath('guided');
            });
          }
          // Changed from the review (cr-18): back to it, as saved.
          if (whoChange) return void (setWho(null), setAfterWho(null), setError(null));
          // Back to the adjustments (or the class, without them), with everything here kept.
          setResumeAt('adjust');
          setResumeUnpick(false);
          setPath('guided');
        }}
        hint={sendFailed ?? check.hint}
        stop={!!sendFailed}
        busy={busy}
        // Still a toast, not the pop-up from Next (page 92 part 2): a class's Pick opens this step at once (ct-1), so a Next
        // tapped straight after it lands here, and a pop-up would take the tap after that (the Name field's). It is a tap
        // of its own, not the class step's Next run twice (#1392).
        onNext={() => (check.problem ? toast({ text: check.problem }) : void send())}
      >
        <div className="who-step">
        <NameTile
          name={name}
          onName={setName}
          // The kindred's name tables (cs-1; R3-1): Roll for a name beside or under the field, where the name came from under it.
          placeholder={nameRoll.has ? 'Type a name, or roll for one' : undefined}
          roll={nameRoll.button}
          from={nameRoll.fromLine}
          portraitAdded={portrait !== 'remove' && (portrait !== null || (whoChange && savedPortrait !== null))}
          portrait={<PortraitPicker db={db} campaignId={campaign.id} name={name} currentAssetId={whoChange ? savedPortrait : null} choice={portrait} onChoice={setPortraitChoice} asButton />}
        />
        <div className="who-pair">
          <WhoTile label="Starting level">
            <StartingLevel level={level} onLevel={changeLevel} levels={levels} />
          </WhoTile>
          {hpRule && (
            // Hit points (final drafts C, mockup creation/final/03): the Roll row with the class's die, then the average
            // stepper holding the die roll (the average prefilled; no word says so, std-25); the app adds the score's bonus and shows the sum,
            // never below 1. Without dice (the GM gives them) a plain stepper.
            <WhoTile label="Hit points">
              {hpRule.dice ? <HpRollRow rule={hpRule} /> : <p className="creation-group__line">Enter the hit points your GM gives you.</p>}
              {/* The tile's small name names it: the stepper sits under the Roll row with no second label. */}
              <div className="hp-roll">
                <AverageStepper
                  id="character-hp"
                  label="Hit points"
                  text={hpKept ? '' : hpText}
                  touched={!hpLeftAverage}
                  caption={worked}
                  untouchedLine={hpAverage !== null ? hpAverageLine(hpAverage, hpRule) : ''}
                  onChange={(text) => {
                    setHpTouched(true);
                    setHp(text);
                  }}
                  onStep={(by) => {
                    const range = (hpRule.dice ? diceRange(hpRule.dice) : null) ?? { min: 1, max: 999 };
                    const now = /^\s*\d+\s*$/.test(hpText) ? Number(hpText.trim()) : null;
                    const next = now === null ? (hpAverage ?? range.min) : now + by;
                    setHpTouched(true);
                    if (next < range.min || next > range.max)
                      return refuse(hpRule.dice ? `${hpRule.dice} gives ${range.min}–${range.max}.` : `Hit points run from ${range.min} to ${range.max}.`);
                    setHp(String(next));
                  }}
                />
              </div>
              {hpState?.typed && hpState.problem && <ErrorLine>{hpState.problem}</ErrorLine>}
            </WhoTile>
          )}
        </div>
        {offerReroll && reroll && (
          <StartOverCallout
            text={reroll.note || 'By this setting’s rule you may roll the hit points again.'}
            startOverLabel="Roll again"
            keepLabel="Keep it"
            onStartOver={() => {
              const was = hp;
              resetHp();
              toast({
                text: 'Roll again at the table and type the new number.',
                onUndo: () => {
                  setHpTouched(true);
                  setHp(was);
                },
              });
            }}
            onKeep={() => setKeptRoll(hp.trim())}
          />
        )}
        {fromTables.map((field) => {
          const value = typeof fieldInputs[field.key] === 'string' ? String(fieldInputs[field.key]) : '';
          const help = layoutHelp(setting.all).get(field.key);
          const setsAlignment = alignments.length > 0 && field.table.rows.some((r) => r.alignment);
          const pickedAt = rowOf(field.table, value);
          return (
            <PickGroup key={field.key} title={field.label}>
              {/* Every table's roll in a Roll row above its rows (creation follow-up; retest 2's audit: the long table and a
                  table without a die had none). No die in the pack: the row without a glyph, "Roll on the table". A row
                  that sets the alignment says so in the Roll row, not the heading (Design, gallery review of #555):
                  "Roll d8 for your liege, then tap the row; it sets your alignment.", the die, the field and the
                  alignment's word all the pack's. The pack's help line stays under it. */}
              <RollRow die={dieOf(field.table.die)}>
                {setsAlignment
                  ? help
                    ? // The pack's own line says what the pick is: the Roll row is cut to the act and its consequence (cs-8, dec-10 D).
                      `${rollWords(field.table)}, then tap the row. It sets your ${alignmentWord}.`
                    : `${rollWords(field.table)} for your ${field.label.toLowerCase()}, then tap the row; it sets your ${alignmentWord}.`
                  : isLong(field.table)
                    ? `${rollWords(field.table)}, then tap the row.`
                    : `${rollWords(field.table)}, or choose.`}
              </RollRow>
              {help && (
                <p className="creation-group__line">
                  <StyledWords>{help}</StyledWords>
                </p>
              )}
              {isLong(field.table) ? (
                // A long table (a d100) keeps its one row and the table sheet (its rows under tens headings; the row is the tap).
                <DetailRow label={field.label} value={value} roll={rollWords(field.table)} onOpen={() => setTableOpen(field.key)} />
              ) : (
                // A short one is pick rows like any other (cw-5): the name opens the row's entry, Pick picks; the
                // second line carries the alignment and the roll that lands on it. Folded under one row (R3-4: every
                // describing table starts collapsed), open from the start only with the pick inside.
                <TableFold count={field.table.rows.length} picked={pickedAt >= 0 ? rowWords(field.table.rows[pickedAt]!) : null}>
                  {field.table.rows.map((row, at) => (
                    <PickRow
                      key={at}
                      name={rowWords(row)}
                      blurb={[row.alignment, `${rangeOf(row)} on the ${field.table.die || 'die'}`].filter(Boolean).join(', ')}
                      picked={at === pickedAt}
                      onPick={() => pickFromTable(field.key, at === pickedAt ? null : row.text)}
                      onOpen={() => setTableRowOpen({ key: field.key, at })}
                      entry={tableRowContent(row)}
                    />
                  ))}
                </TableFold>
              )}
            </PickGroup>
          );
        })}
        {rowEntry(true)}
        {(() => {
          const field = fromTables.find((f) => f.key === tableOpen);
          if (!field) return null;
          const value = typeof fieldInputs[field.key] === 'string' ? String(fieldInputs[field.key]) : undefined;
          return (
            <OneTableSheet
              table={field.table}
              // A long table's sheet says what is picked (cs-15): the field's own name.
              title={field.label}
              picked={value}
              onPick={(words) => {
                pickFromTable(field.key, words);
                if (words && !isLong(field.table)) setTableOpen(null);
              }}
              onClose={() => setTableOpen(null)}
            />
          );
        })()}
        {alignments.length > 0 && alignmentField && (
          <PickGroup title={page?.intro?.title || alignmentField.label} book={!!page} three={offered.rows.filter((row) => !row.closed && !row.special).length === 3}>
            {page?.intro && (
              <div className="pick-group__words">
                <StepWords text={sectionWords(page.intro)} tableOf={tablesOf(setting.all, page.intro.packId)} />
              </div>
            )}
            {(general || ownerOnly) && (
              <p className="creation-group__line">
                <span>
                  <StyledWords>{general}</StyledWords>
                </span>{' '}
                {ownerOnly && <span>Only you and your GM see it.</span>}
              </p>
            )}
            {offered.line && <p className="creation-group__line">{offered.line}</p>}
            {(() => {
              // Open rows first; those needing the GM's approval fold after them (Francis, retest 2, 2026-11-07).
              const needsGm = (row: (typeof offered.rows)[number]) => !!row.closed || !!row.special;
              const free = offered.rows.filter((row) => !needsGm(row));
              const gm = offered.rows.filter(needsGm);
              const alignmentRow = (row: (typeof offered.rows)[number]) => {
                const picked = fieldInputs[alignmentKey] === row.name;
                // Asked for (final drafts C): flagged for the GM, and Picked ✓ shows so it can be taken off.
                const asked = !!row.closed && picked;
                return (
                  // The row's text opens its entry (ct3-11), as every pack-list row does; Pick at its foot. Outside a soft
                  // limit, the row says it needs the GM's special approval (cs-3).
                  <PickRow
                    key={row.name}
                    name={row.name}
                    // With the book's words the tile holds the name and Pick; a tap on the name opens them (std-40, #2500).
                    {...(page ? { tile: true } : { blurb: row.blurb })}
                    {...(row.special || asked ? { fit: [{ text: SPECIAL_NOTE, warn: true }] } : {})}
                    {...(row.closed && !asked ? { fit: [{ text: `Not open to ${klassWord}`, warn: true }], closed: true } : {})}
                    picked={picked}
                    onPick={() => setField(alignmentKey, picked ? '' : row.name)}
                    // A closed row (cw-8) has no Pick: the row's text explains why in a sheet, which offers Ask the GM to allow it.
                    onOpen={() => (row.closed && !asked ? setAlignmentClosed(row.name) : setAlignmentOpen(row.name))}
                    entry={alignmentEntryOf(row.name) ?? undefined}
                  />
                );
              };
              return (
                <>
                  {free.map(alignmentRow)}
                  <ApprovalFold count={gm.length} more={free.length > 0} holdsPick={gm.some((row) => fieldInputs[alignmentKey] === row.name)}>
                    {gm.map(alignmentRow)}
                  </ApprovalFold>
                  <StepRules setting={setting} rules={page?.rules ?? []} />
                </>
              );
            })()}
          </PickGroup>
        )}
        {alignmentClosed && (
          <EntryPanel
            name={alignmentClosed}
            headings={[]}
            // The book's words on it stand under the reason: a closed alignment is still read (#2500).
            extra={wordsOfAlignment(alignmentClosed)}
            closed={{
              why: `Not open to ${klassWord}`,
              note: `${alignmentClosedReason(klassWord, alignmentClosed)} ${ASK_GM_NOTE}`,
              onAsk: () => {
                const was = alignmentPicked(fieldInputs);
                const name = alignmentClosed;
                setAlignmentAsked(name);
                setField(alignmentKey, name);
                setAlignmentClosed(null);
                toast({ text: `${name} picked: needs the GM’s special approval`, onUndo: () => setField(alignmentKey, was) });
              },
            }}
            onClose={() => setAlignmentClosed(null)}
            asSheet
          />
        )}
        {(() => {
          const opened = alignmentOpen ? alignmentEntryOf(alignmentOpen) : null;
          return opened ? (
            <EntryPanel
              name={opened.name}
              meta={opened.meta}
              lead={opened.lead}
              headings={opened.headings}
              extra={wordsOfAlignment(opened.name)}
              picked={fieldInputs[alignmentKey] === opened.name}
              onPick={() => {
                setField(alignmentKey, fieldInputs[alignmentKey] === opened.name ? '' : opened.name);
                setAlignmentOpen(null);
              }}
              onClose={() => setAlignmentOpen(null)}
              asSheet
            />
          ) : null;
        })()}
        <CampaignFields
          fields={fieldDefs}
          inputs={fieldInputs}
          onField={setField}
          help={guidedHelp}
          // A field fed by a table has its own group above (cs-3).
          hide={(def) => hideFilled(def) || tableKeys.has(def.key)}
          traitLists={lists}
          tiles={{ step: guideTitle(setting.rulesSets, 'who', STEP_TITLES.who), second: <BackstoryTile value={backstory} onChange={setBackstory} /> }}
        />
        {/* What the rules work out sits under the fields the player fills, at the end of the step, never beside them
            (Francis, retest 2, 2026-11-07). The open name table is a sheet. */}
        {derivedValues}
        </div>
        {nameRoll.sheet(true)}
        {breakdown && (
          <Dialog label={breakdown.title} onClose={() => setBreakdown(null)}>
            <Breakdown lines={breakdown.lines} />
          </Dialog>
        )}
        {leaveKeeps}
        {refusalTip}
      </CreationStep>
    );
  }

  // Freeform (or a setting without classes): one page, sent to the GM (or made at once).
  const offered = setting ? entriesInPlay(setting.all) : [];
  const fromOf = namesakeSource(offered, (packId) => {
    const pack = setting?.packs.find((p) => p.packId === packId);
    return pack?.shortName ?? pack?.name ?? '';
  }, setting?.packs);
  const optionsOf = (kind: 'race' | 'class') =>
    offered.filter((e) => e.kind === kind).map((e) => ({ id: e.packEntryId, name: [e.name, fromOf(e)].filter(Boolean).join(', ') }));
  return (
    <>
      <FreeformPage
        name={name}
        onName={setName}
        kindred={{ label: guideTitle(setting?.rulesSets ?? [], 'race', STEP_TITLES.race), options: optionsOf('race'), value: typedKindred, onChange: setTypedKindred }}
        klass={{ label: guideTitle(setting?.rulesSets ?? [], 'class', STEP_TITLES.class), options: optionsOf('class'), value: typedClass, onChange: setTypedClass }}
        level={level}
        onLevel={changeLevel}
        levels={levels}
        hp={hpAsk ? { value: hp, onChange: setHp } : null}
        backstory={backstory}
        onBackstory={setBackstory}
        fields={typedFields()}
        inputs={fieldInputs}
        onField={setField}
        traitLists={lists}
        abilities={abilityKeys(setting?.rulesSets ?? [])}
        portrait={<PortraitPicker db={db} campaignId={campaign.id} name={name} currentAssetId={null} choice={portrait} onChoice={setPortraitChoice} asButton />}
        sendWords={atOnce ? 'Add to the party' : 'Send to the GM'}
        sending={busy}
        onSend={(event) => void send(event)}
        // To "How do you want to make them?" when the setting offers Guided; else out, as there is no step before.
        onBack={() => (freeformOnly ? (hostLeave ?? onDone)() : setPath('start'))}
      />
      {refusalTip}
    </>
  );
}

/** No characters (a refused store read), the same list each render. */
const NO_CHARACTERS: MyCharacter[] = [];

// A player's page for one campaign: the active character's Player screen, or (with none, or from
// ⋯ → Your characters) the list of their characters: switch, make another, portraits, archived.
export function PlayerCampaign({
  db,
  user,
  campaign,
  onCreate,
  onBack,
  opening,
}: {
  db: Db;
  user: CurrentUser;
  campaign: OpenCampaign;
  onCreate: () => void;
  onBack: () => void;
  /** Opens on Your characters or Setting rules (an item of creation's ⋯, final draft 9). */
  opening?: 'list' | 'rules';
}) {
  const [ownCharacters, setCharacters] = useState<MyCharacter[] | null | 'error'>(null);
  const [version, setVersion] = useState(0);
  // An undo from the log reloads this in place.
  const logVersion = useLogVersion();
  // The host of a player's own screen, on every tab, reads the campaign store (perf P3d, #738): the player's characters
  // (and so the Player screen's character and its vitals' hit points), the campaign's character fields and companies,
  // and the cards' statuses; one read serves every tab. Outside, each on its own path (pa-9): the campaign's settings
  // and the setting rules (read again with each answer of the store, not with the log) and the "From your GM" line's
  // hand-overs (the log, read only while the list of characters shows). This page is a player's only: the GM's own
  // character and his view as a player are hosted elsewhere and keep their own reads (⚑ 17).
  const onStore = !isGm(user, campaign.id);
  const fromStore = usePlayersScene(db, onStore ? user.id : null, campaign.id);
  // The store keeps a slice's last content while nothing shows it (making a character, the campaigns list) and reads
  // again when it is next shown: an answer kept from before when this page opens makes the page wait for the next one
  // ("Opening…", as its own read did) rather than open on characters that may have changed. An answer another part of
  // the app got while it listened (the messages, which subscribe while this page's piece still loads) is current: the
  // page opens on it, as no next answer may come (#736).
  const [openedOn] = useState(() => (onStore && playersSceneFromBefore(db, user.id, campaign.id) ? fromStore.value : null));
  const fresh = fromStore.value !== openedOn || openedOn === null;
  const shared = onStore && fresh ? (fromStore.value?.shared ?? null) : null;
  const storeTime = onStore ? (fromStore.value?.time ?? null) : null;
  const storeRetry = fromStore.retry;
  const host = shared?.host ?? null;
  // The store's rows turned once per answer, so the Player screen's character is the same object until the next one.
  const storeCharacters = useMemo(() => (host ? myCharactersOf(host.characters as unknown as MyCharacterRow[], host.activeId, host.alignments) : null), [host]);
  const storeCompanies = useMemo(() => (host ? companiesOf(host.companies) : null), [host]);
  // No answer before the first: the host reads its own, as before the store, so the Player screen opens on its one
  // error with Try again (C11), which reads the store again. Refused (no longer in the campaign, ⚑ 6): emptied, no
  // characters, as its own read gave someone outside (pst-5's words are P8's).
  const hostOnStore = onStore && !(fromStore.failed && !host);
  const characters: MyCharacter[] | null | 'error' = hostOnStore ? (fromStore.status === 'refused' ? NO_CHARACTERS : storeCharacters) : ownCharacters;
  // Each answer of the store reads again what stays outside it (its time stands for it: the whole answer after a small one
  // of the same tick keeps it, #2318); off the store, each log version.
  const readAgain: unknown = hostOnStore ? storeTime : logVersion;
  const [showList, setShowList] = useState(opening === 'list');
  const [sheetOpen, setSheetOpen] = useState(false);
  const [rulesOpen, setRulesOpen] = useState(opening === 'rules');
  // HP changes on the Player screen refresh the sheet it hosts.
  const wide = useWide();
  const [sheetRefresh, setSheetRefresh] = useState(0);
  const [givenAt, setGivenAt] = useState<ReadonlyMap<string, string>>(new Map());

  useEffect(() => {
    if (hostOnStore) return;
    let current = true;
    loadMyCharacters(db, campaign.id, user.id).then(
      (found) => {
        if (!current) return;
        setCharacters(found ?? 'error');
        // Page 13, G4: a character the GM gave this player says so ("From your GM, today").
        void givenToMe(db, user.id, (found ?? []).map((c) => c.id)).then((given) => current && setGivenAt(given));
      },
      () => current && setCharacters('error'),
    );
    return () => {
      current = false;
    };
  }, [db, campaign.id, user.id, version, logVersion, hostOnStore]);
  // On the store, the hand-overs (the log, pa-9) are read only while the list of characters shows, the one place their
  // line is drawn, and again when the characters there change.
  const listShown = showList || (Array.isArray(characters) && !characters.some((c) => c.active && !c.archived));
  const storeIds = Array.isArray(characters) ? characters.map((c) => c.id).join(',') : null;
  useEffect(() => {
    if (!hostOnStore || !listShown || storeIds === null) return;
    let current = true;
    void givenToMe(db, user.id, storeIds ? storeIds.split(',') : []).then((given) => current && setGivenAt(given));
    return () => {
      current = false;
    };
  }, [db, user.id, hostOnStore, listShown, storeIds, version]);
  const fromGm = (id: string) => {
    const at = givenAt.get(id);
    return at ? <span className="auth__meta character-card__line">{fromGmWords(at)}</span> : null;
  };

  // Your characters, the pop-up of ⋯ (#1847), and the request it shows waiting on an expedition.
  const [picking, setPicking] = useState(false);
  const ownSwitch = useOwnSwitch({ db, user, campaignId: campaign.id, on: onStore, characters: Array.isArray(characters) ? characters : null });
  const waitsFor = ownSwitch.waiting?.actorId ?? null;

  const [notice, setNotice] = useState<string | null>(null);
  const { tip, failed } = useRefusal();
  const [ownFields, setFieldDefs] = useState<FieldDefinition[]>([]);
  const campaignFields = hostOnStore ? (host?.fields ?? []) : ownFields;
  // A field whose option is off isn't on the cards (of-9), nor one not for the character's class or kindred (cs-3).
  const [gates, setGates] = useState<{ fieldsOff?: ReadonlySet<string>; fieldsFor?: ReadonlyMap<string, FieldFor> } | null>(null);
  const fieldDefs = fieldsInPlay(campaignFields, gates?.fieldsOff);
  const offFor = (character: MyCharacter) => fieldsOffFor(gates, character);
  const fieldDefsFor = (character: MyCharacter) => fieldsInPlay(campaignFields, offFor(character));
  const [ownCompanies, setCompanies] = useState<Company[]>([]);
  const companies = hostOnStore ? (storeCompanies ?? []) : ownCompanies;
  // A sent-back character open full screen on its review (B18).
  const [reviewing, setReviewing] = useState<string | null>(null);
  // A character open on its sheet's form from Edit on its card (tfr-4).
  const [editingId, setEditingId] = useState<string | null>(null);
  // The Company page (ruled 2026-10-24): from ⋯ until M5's party sigil on Scene; not offered with companies off.
  const [companyOpen, setCompanyOpen] = useState(false);
  const [withCompanies, setWithCompanies] = useState(false);
  // The setting's trait lists, so a card's trait field shows the entry's name, not its id (M5b step 0b).
  const [lists, setLists] = useState<TraitList[]>([]);
  const [setting, setSetting] = useState<CampaignSetting | null>(null);
  const entries = setting?.all ?? [];
  const lookup = traitLookup(lists);
  const toast = useToast();
  // Statuses on the cards (M5 step 9): the symbols, read only (tap the character to see them in play). On the store
  // they come from it, and only while the list shows (null: nothing read); the Player screen reads its own book.
  const { book: statusBook } = useStatusBook(db, user, campaign.id, hostOnStore ? version : logVersion + version, hostOnStore ? (listShown ? storeTime : null) : undefined);

  useEffect(() => {
    let current = true;
    void loadCampaignSettings(db, campaign.id).then((found) => current && setWithCompanies(found !== null && companiesOn(found)));
    void loadCampaignSetting(db, user.id, campaign.id).then((found) => {
      if (!current) return;
      setLists(found ? traitListsOf(found.all) : []);
      setSetting(found);
      setGates(found ? { fieldsOff: found.fieldsOff, fieldsFor: found.fieldsFor } : null);
    });
    return () => {
      current = false;
    };
  }, [db, user.id, campaign.id, readAgain]);

  useEffect(() => {
    if (hostOnStore) return;
    let current = true;
    loadFieldDefinitions(db, campaign.id).then(
      (found) => current && found && setFieldDefs(found),
      () => undefined,
    );
    loadCompanies(db, campaign.id).then(
      (found) => current && found && setCompanies(found),
      () => undefined,
    );
    return () => {
      current = false;
    };
  }, [db, campaign.id, version, logVersion, hostOnStore]);
  const companyOf = (character: MyCharacter) => companies.find((c) => c.id === character.companyId)?.name ?? null;

  const onCard = (character: MyCharacter) => {
    const defs = fieldDefsFor(character);
    const summary = fieldSummary(defs, cardValues(setting, character, defs), { onlyCard: true, lookup });
    return summary ? <p className="auth__meta">{summary}</p> : null;
  };

  /**
   * After a change: the list read again. On the store, a change made here reads the store again at once; one made on
   * the Player screen (`read: false`) does not, as the Player screen reads its own slices after its own changes (a
   * second read of the Scene's slice after a move on the Pack was #736's double read).
   */
  const reload = (message?: string, { read = true }: { read?: boolean } = {}) => {
    setNotice(message ?? null);
    setVersion((v) => v + 1);
    if (onStore && read) storeRetry();
  };

  const list = Array.isArray(characters) ? characters : [];
  const current = list.filter((c) => !c.archived);
  const archived = list.filter((c) => c.archived);
  const active = current.find((c) => c.active);
  const others = current.filter((c) => !c.active);

  /**
   * Play, from the pop-up, a card or the phone's drawer: the switch, or on an expedition the request to the GM (#1827),
   * which the pop-up then shows waiting. Answers why it was refused, or null.
   */
  async function play(character: MyCharacter): Promise<string | null> {
    const result = await runCommand(registry, db, user, setActiveCharacter, { campaignId: campaign.id, character });
    if (!result.ok) return result.message;
    if (result.value.waiting) ownSwitch.read();
    else {
      // Making one active goes straight to its Player screen (A8, ruled 2026-10-25), which shows it: no toast (table
      // 92-T, a result the screen shows).
      reload();
      setShowList(false);
    }
    setPicking(result.value.waiting);
    return null;
  }

  async function makeActive(character: MyCharacter) {
    const button = tappedButton();
    // A refusal is the pop-up from the tapped button while it is on screen.
    const refused = await play(character);
    if (refused !== null) failed(refused, button);
  }

  /** A card's foot: Remove (or Delete), and at its right Edit, where the character has it (`editOn`). */
  const foot = (character: MyCharacter, edit?: ReactNode) => (
    <div className="character-card__actions">
      <RemoveCharacter db={db} user={user} character={character} campaignName={campaign.name} onDone={reload} beside={edit} />
    </div>
  );

  // One ⋯ menu everywhere in the campaign (N17, ruled 2026-10-28): the campaign's items on every screen here, the
  // sheet, Setting rules and the list included, below each screen's own actions. Most used first (ruled 2026-10-25
  // and 2026-10-26). Each goes straight to its screen from wherever you are.
  const go = (to: 'list' | 'sheet' | 'company' | 'rules' | null) => {
    setReviewing(null);
    setEditingId(null);
    setNotice(null);
    setPicking(false);
    setShowList(to === 'list');
    setSheetOpen(to === 'sheet');
    setCompanyOpen(to === 'company');
    setRulesOpen(to === 'rules');
  };
  const yourCharacters = (
    <MenuItem icon="characters" onClick={() => go('list')}>
      Your characters
    </MenuItem>
  );
  // The phone's drawer lists the characters themselves (slice E): the active one marked, opening its Player screen;
  // another approved one made active as its card in the list does; any other opens the list, where it can be seen.
  const characterRows = current.map((character) => (
    <MenuItem
      key={character.id}
      avatar={character.name.trim().charAt(0).toUpperCase() || '?'}
      current={character.active}
      sub={{ approved: character.id === waitsFor ? WAITS_FOR_GM : undefined, pending: 'Waiting for the GM', rejected: 'Sent back', draft: 'Not sent yet' }[character.approval]}
      onClick={() => (character.active ? go(null) : character.approval === 'approved' ? void makeActive(character) : go('list'))}
    >
      {character.name}
    </MenuItem>
  ));
  const campaignItems = (
    <>
      {active && (
        <MenuItem icon="sheet" onClick={() => go('sheet')}>
          Full character sheet
        </MenuItem>
      )}
      {active && withCompanies && active.approval === 'approved' && (
        // "Party", not "Company", in the menu (mpd-5; Francis's standing rule, 11 Dec 2026).
        <MenuItem icon="company" onClick={() => go('company')}>
          Party
        </MenuItem>
      )}
      <MenuItem icon="scales" onClick={() => go('rules')}>
        Setting rules
      </MenuItem>
    </>
  );
  const wrap = (screen: ReactNode) => (
    <CampaignMenuProvider items={campaignItems} characters={yourCharacters} characterRows={characterRows}>
      {screen}
      {picking && (
        <YourCharactersSheet
          db={db}
          characters={current.filter((c) => c.approval === 'approved')}
          entries={entries}
          waitsFor={waitsFor}
          onPlay={play}
          onTakeBack={ownSwitch.takeBack}
          onClose={() => setPicking(false)}
        />
      )}
    </CampaignMenuProvider>
  );

  // Refused (no longer in the campaign, ⚑ 6): the emptied screen, on every tab and the list alike (pst-5, pst-11; page
  // 71, E2 and P6), with nothing that named the campaign or a character (perf P8).
  if (onStore && fromStore.status === 'refused') return <CampaignGone onGo={onBack} />;

  // A sent-back character, or a draft not sent yet, opens on its review (B18; ruled 2026-10-26).
  const sentBack = current.find((c) => c.id === reviewing && (c.approval === 'rejected' || c.approval === 'draft'));
  // A guided one reopens on the creation review, every step as saved: a draft (cr-18, m5b-0c slice 7), or sent back (#672).
  if (sentBack && sentBack.classRef && (sentBack.approval === 'draft' || !madeFreeform(sentBack.creation))) {
    const leave = () => {
      setReviewing(null);
      reload();
    };
    return wrap(
      <>
        <TopRow back="Your characters" onBack={leave} />
        <CreateCharacter key={sentBack.id} db={db} user={user} campaign={campaign} draft={sentBack} onLeave={leave} onDone={() => (leave(), setShowList(false))} />
      </>,
    );
  }
  if (sentBack) {
    const page = (
      <>
        <TopRow back="Your characters" onBack={() => setReviewing(null)} />
        <CharacterReview
          key={sentBack.id}
          db={db}
          user={user}
          character={sentBack}
          fieldDefs={fieldDefsFor(sentBack)}
          off={offFor(sentBack)}
          onBack={() => setReviewing(null)}
          onChanged={() => reload()}
          onSent={(sent) => {
            // The player lands on the campaign (their active character's screen, if any) with the toast (A6).
            setReviewing(null);
            setShowList(false);
            reload();
            toast(sent);
          }}
        />
      </>
    );
    // Sent back, it is as wide as creation's own review (#2501); a draft without a class keeps the narrow column.
    return wrap(sentBack.approval === 'draft' ? <section className="auth">{page}</section> : page);
  }

  // Edit on a card (tfr-4): the sheet's form straight from the card, for a character the GM has approved or one waiting
  // for approval (M1's second frame, approved 2026-11-19); Save or Cancel comes back to the list with its line.
  const editing = current.find((c) => c.id === editingId && (c.approval === 'approved' || c.approval === 'pending'));
  if (editing) {
    // Back on the list, which shows the change: no toast (table 92-T, a confirmation).
    const done = () => {
      setEditingId(null);
      reload();
    };
    return wrap(
      <CharacterSheet key={editing.id} db={db} user={user} characterId={editing.id} backLabel={showList || !active ? 'Your characters' : active.name} onBack={done} onEdited={done} />,
    );
  }
  // Edit, with the quill, in the foot of an approved or waiting character's card, at the right of Remove (tfr-4; #2518).
  // The rest of the card still opens the character; the picture still changes it.
  const editOn = (character: MyCharacter) => (
    <StackedButton icon="quill-ink" label="Edit" aria-label={`Edit ${character.name}`} onClick={() => setEditingId(character.id)} />
  );

  if (rulesOpen) {
    return wrap(
      <CampaignRules
        db={db}
        campaign={campaign}
        level={active?.level}
        backLabel={active && !showList ? active.name : 'Your characters'}
        onBack={() => setRulesOpen(false)}
      />,
    );
  }

  if (active && !showList && sheetOpen) {
    return wrap(
      <CharacterSheet
        db={db}
        user={user}
        characterId={active.id}
        backLabel={active.name}
        onBack={() => {
          setSheetOpen(false);
          reload();
        }}
      />,
    );
  }

  if (active && !showList) {
    return wrap(
      <PlayerScreen
        key={active.id}
        db={db}
        user={user}
        campaign={campaign}
        character={active}
        fieldDefs={fieldDefs}
        onHpChange={() => setSheetRefresh((n) => n + 1)}
        onDataChange={() => {
          reload(undefined, { read: false });
          setSheetRefresh((n) => n + 1);
        }}
        // On a landscape tablet the two columns (dec-13 C1): the full sheet's parts sit in them, read once.
        wide={wide}
        sheetRefresh={sheetRefresh}
        // The full sheet's saves on the Player screen read the store's slices there (the hosted sheet, the sheet beside
        // Magic), so here only what stays outside the store is read again (off the store, the list too), never the store
        // (#810).
        onSheetSaved={() => reload(undefined, { read: false })}
        companyOpen={companyOpen}
        onCompanyDone={() => setCompanyOpen(false)}
        onBack={onBack}
        own={{ onYourCharacters: () => setPicking(true), onForm: () => setEditingId(active.id) }}
      />,
    );
  }

  const page = (
    <section className="auth characters-page">
      {active ? (
        <TopRow back={`Back to ${active.name}`} onBack={() => setShowList(false)} />
      ) : (
        <TopRow campaign={{ db, campaign }} onBack={onBack} />
      )}
      <CampaignHeading db={db} user={user} campaign={campaign} editable={false} titleClassName="auth__title" />
      <RetiredBanner db={db} user={user} campaign={campaign} />
      <NoticeToast message={notice} />
      {tip}
      {characters === null && <p role="status">Opening…</p>}
      {characters === 'error' && (
        <>
          <ErrorLine>Couldn't load your characters. Check your connection and try again.</ErrorLine>
          <button type="button" className="button-secondary" onClick={() => reload()}>
            Try again
          </button>
        </>
      )}
      {Array.isArray(characters) && current.length === 0 && (
        <>
          <p className="auth__meta">No one is in the ledger yet. Make your first character.</p>
          {!campaign.retiredAt && (
            <button type="button" className="button-primary" onClick={onCreate}>
              Create your character
            </button>
          )}
        </>
      )}
      {active && (
        <div className="character-card tile-surface" {...opensOnTap(() => setShowList(false))}>
          <CardHeading db={db} user={user} character={active} company={companyOf(active)} onOpen={() => setShowList(false)} onPortrait={() => reload()}>
            <span className="auth__meta character-card__line">
              Playing, level {active.level}
              {active.hpMax !== null && `, ${active.hpMax} HP`}
            </span>
            {fromGm(active.id)}
          </CardHeading>
          <CastingStatus db={db} userId={user.id} campaignId={active.campaignId} actorId={active.id} />
          <StatusMarks book={statusBook} actorId={active.id} viewer="player" limit={6} />
          {onCard(active)}
          {foot(active, editOn(active))}
        </div>
      )}
      {others.map((character) =>
        character.approval === 'rejected' || character.approval === 'draft' ? (
          <div key={character.id} className={`character-card tile-surface${character.approval === 'rejected' ? ' character-card--sent-back' : ''}`} {...opensOnTap(() => setReviewing(character.id))}>
            <CardHeading db={db} user={user} character={character} company={companyOf(character)} onOpen={() => setReviewing(character.id)} onPortrait={() => reload()}>
              <span className="auth__meta character-card__line">
                {character.approval === 'draft' ? 'Not sent yet, tap to continue' : 'Your GM sent them back, tap to open'}
              </span>
            </CardHeading>
            {foot(character)}
          </div>
        ) : (
          <div key={character.id} className="character-card tile-surface" {...opensOnTap(character.approval === 'approved' ? () => void makeActive(character) : undefined)}>
            <CardHeading
              db={db}
              user={user}
              character={character}
              company={companyOf(character)}
              onOpen={character.approval === 'approved' ? () => void makeActive(character) : undefined}
              onPortrait={() => reload()}
            >
              <span className="auth__meta character-card__line">
                {character.approval === 'pending'
                  ? `Level ${character.level}, waiting for your GM's approval.`
                  : character.id === waitsFor
                    ? `${WAITS_FOR_GM}, level ${character.level}`
                    : `Not active, level ${character.level}, tap to play`}
              </span>
              {fromGm(character.id)}
            </CardHeading>
            <CastingStatus db={db} userId={user.id} campaignId={character.campaignId} actorId={character.id} />
            <StatusMarks book={statusBook} actorId={character.id} viewer="player" limit={6} />
            {onCard(character)}
            {foot(character, editOn(character))}
          </div>
        ),
      )}
      {current.length > 0 && !campaign.retiredAt && (
        <button type="button" className="button-secondary characters-page__button" onClick={onCreate}>
          + Make another character
        </button>
      )}
      {Array.isArray(characters) && <PartyList db={db} user={user} campaignId={campaign.id} />}
      <button type="button" className="button-secondary characters-page__button" onClick={() => setRulesOpen(true)}>
        Setting rules
      </button>
      {archived.length > 0 && (
        <details className="characters-page__archived">
          <summary className="characters-page__summary">
            <SectionHeading level={2}>Archived characters ({archived.length})</SectionHeading>
            <Icon name="chevron-down" size={24} />
          </summary>
          <p className="auth__meta">Kept but not in play. Ask your GM if you want one back, or delete it for good.</p>
          {archived.map((character) => (
            <div key={character.id} className="character-card tile-surface">
              <CardHeading db={db} character={character} company={companyOf(character)}>
                <p className="auth__meta">
                  Archived, level {character.level}
                  {character.hpMax !== null && `, ${character.hpMax} HP`}
                </p>
              </CardHeading>
              {character.backstory && <p className="character-card__backstory">{character.backstory}</p>}
              <div className="character-card__actions">
                <DownloadCopyButton db={db} character={character} campaignName={campaign.name} />
                <RemoveCharacter db={db} user={user} character={character} campaignName={campaign.name} onDone={reload} />
              </div>
            </div>
          ))}
        </details>
      )}
    </section>
  );
  return wrap(<BookFaces>{page}</BookFaces>);
}

/**
 * A character on its review screen (B18, ruled 2026-10-25): a draft not sent yet, or one the GM sent back. The
 * sections come in reading order, each opening its step; gear and starting money reopen the shopping with what was
 * bought (ruled 2026-10-26). Sent back, the GM's note is pinned until it's resent and the sections the GM ticked are
 * marked. Send stays tappable; while something is still to do (HP entered again, a ticked section changed, money
 * gone over) it explains in a pop-up and can send anyway (words batch 1, §8).
 */
function CharacterReview({
  db,
  user,
  character,
  fieldDefs,
  off,
  onChanged,
  onSent,
  onBack,
}: {
  db: Db;
  user: CurrentUser;
  character: MyCharacter;
  fieldDefs: FieldDefinition[];
  /** Sent back, the foot's Back (clo-2, 22-G5): as the top row's back, to Your characters. */
  onBack?: () => void;
  /** The fields left out of `fieldDefs` for this character (an option off, of-9; not for their class, cs-3): their values are kept. */
  off?: ReadonlySet<string>;
  /** The character changed in place (the shopping): load it again. */
  onChanged: () => void;
  /** What the toast says once it went (with Play as when a second character joined at once). */
  onSent: (sent: ToastRequest) => void;
}) {
  const draft = character.approval === 'draft';
  const [name, setName] = useState(character.name);
  const [level, setLevel] = useState(character.level);
  const startHp = character.hpMax === null ? '' : String(character.hpMax);
  const [hp, setHp] = useState(startHp);
  const [backstory, setBackstory] = useState(character.backstory);
  const startInputs = fieldInputsFrom(fieldDefs, character.fields);
  const [fieldInputs, setFieldInputs] = useState<FieldInputs>(() => fieldInputsFrom(fieldDefs, character.fields));
  const [portrait, setPortraitChoice] = useState<PortraitChoice>(null);
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState<ReviewStep | null>(null);
  const [asking, setAsking] = useState<StillToDo[] | null>(null);
  // Null until the player chooses: a draft that hasn't been through the shopping yet opens on it (below).
  const [shopChoice, setShopping] = useState<boolean | null>(null);
  const [shopped, setShopped] = useState(false);
  // Sent back: who sent it and when, for the note's author line (22-G5); null until read, or when the log has none.
  const [sentBy, setSentBy] = useState<SentBackBy | null>(null);
  useEffect(() => {
    if (draft) return;
    let current = true;
    void loadSentBackBy(db, character.id).then((found) => current && setSentBy(found));
    return () => {
      current = false;
    };
  }, [db, character.id, draft]);
  const toast = useToast();
  const { tip, refuse, failed } = useRefusal();
  // Fill in inputs for fields that arrive after the screen first opened.
  const inputs = { ...startInputs, ...fieldInputs };
  // A guided character sent back (or asked for a different level, ruled 2026-10-25): the setting's filled values
  // follow the level in the fields the player didn't edit, and HP is asked when a sheet layout requires it.
  const [setting, setSetting] = useState<CampaignSetting | null>(null);
  const [rules, setRules] = useState<{ settings: Record<string, unknown>; lowest: number } | null>(null);
  const [gear, setGear] = useState<InventoryLine[]>([]);
  const [gearVersion, setGearVersion] = useState(0);
  // What the fill gave the fields as the screen opened: a speed typed over it is marked on Send (mv-2).
  const [filledNow, setFilledNow] = useState<FieldInputs>({});
  const refillAt = (found: CampaignSetting, atLevel: number, current: FieldInputs) => {
    // A Freeform character's numbers are the player's own (#2403), with a class or without.
    if (!character.classRef || madeFreeform(character.creation)) return;
    const gave = linkedFills(found, character, atLevel, current, fieldDefs);
    const next = { ...current, ...gave };
    setFilledNow(gave);
    setFieldInputs(next);
  };
  useEffect(() => {
    let current = true;
    void Promise.all([loadCampaignSetting(db, user.id, character.campaignId), loadNewCharacterRules(db, character.campaignId)]).then(([found, newRules]) => {
      if (!current) return;
      setSetting(found);
      setRules(newRules);
      if (found) refillAt(found, character.level, { ...fieldInputsFrom(fieldDefs, character.fields) });
    });
    return () => {
      current = false;
    };
    // Once per character and campaign; refillAt reads the latest fields as it runs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [db, user.id, character.id, character.campaignId]);
  useEffect(() => {
    let current = true;
    void loadInventoryAsShown(db, character.campaignId).then((inventory) => current && setGear(inventory?.lines ?? []));
    return () => {
      current = false;
    };
  }, [db, character.campaignId, gearVersion]);
  const hpRequired = !!rules && hpRequiredOf(rules.settings);
  const klass = character.classRef ? entryByRef(setting?.all, 'class', character.classRef) : undefined;
  const hitDie = klass?.data.hitDie;
  // The class's highest level (#2635; the kindred may lower it): the level changed here stops there too.
  const classTop = klass ? highestFor(klass, (character.raceRef ? entryByRef(setting?.all, 'race', character.raceRef) : null) ?? null) : null;
  const hpAsk = hpRequired ? { hint: typeof hitDie === 'string' ? `Roll for level ${level} (${hitDie} each) at the table and type the total.` : 'Roll them at the table and type the total.' } : undefined;

  // The shopping reopens for a guided character with starting money, with what was bought and spent.
  const creation = character.creation && typeof character.creation === 'object' && !Array.isArray(character.creation) ? (character.creation as Record<string, unknown>) : {};
  const moneyRoll = setting ? startingMoneyOf(setting.rulesSets) : '';
  // A guided character can shop again while unapproved; it opens as soon as the setting is read (a tap before that
  // used to say "can't be changed here", M4b re-test). The money is typed on the Gear step (m5b-0c slice 5), so a
  // draft left before it reopens there too.
  const canShop = !!character.classRef && !madeFreeform(creation) && (typeof creation.startingMoney === 'number' || !!moneyRoll);
  const [moneyTyped, setMoneyTyped] = useState(() => {
    const was = (character.creation as Record<string, unknown> | null)?.startingMoney;
    return typeof was === 'number' ? String(was) : '';
  });
  // A draft that hasn't been through the shopping yet (the app closed there) opens on it.
  const shopping = shopChoice ?? (draft && canShop && creation.gearDone !== true);

  const made = reviewDetails(setting, character, gear);
  const hpNow = parseHpMax(hp);
  const changed = new Set<string>();
  if (name.trim() !== character.name || level !== character.level || portrait !== null) changed.add('who');
  if (hp.trim() !== startHp) changed.add('hp');
  if (fieldDefs.some((f) => String(inputs[f.key] ?? '') !== String(startInputs[f.key] ?? ''))) changed.add('details');
  if (backstory.trim() !== character.backstory.trim()) changed.add('story');
  if (shopped) {
    changed.add('gear');
    changed.add('money');
  }
  const todo = stillToDo({ flagged: character.reviewSections, changed, hpAsked: hpRequired && character.hpMax === null, hpEntered: typeof hpNow === 'number', over: made.over, canShop });
  const typed = readFieldInputs(fieldDefs, inputs);
  const sections = reviewSections({
    name: name.trim() || character.name,
    level,
    hpMax: typeof hpNow === 'number' ? hpNow : null,
    backstory,
    fields: typed.ok ? typed.values : character.fields,
    fieldDefs: attackNamed(setting, fieldDefs),
    editedFields: character.editedFields,
    // A patron switched off by its option is hidden here, kept on the record (pt-9).
    creation: creationShown(setting, character.creation),
    patronTile: patronWordsIn(setting, character.creation).tile,
    made,
    flagged: character.reviewSections,
    abilityName: (key) => abilityNames(setting?.rulesSets ?? [], fieldDefs)(key).long,
    traitLists: traitListsOf(setting?.all ?? []),
    coins: coinsOf(setting?.rulesSets ?? []),
    armourClass: creationAcOf(setting, { ...character, level, fields: typed.ok ? typed.values : character.fields }, fieldDefs),
    magic: creationMagicOf(setting, { ...character, level }),
  });
  const atOnce = draft && !!rules && joinsAtOnce(rules.settings, level, rules.lowest);
  // The sent-back screen's words (cs-53, 22-G5): "Send to the GM" whether sent before or not; "Add to the party" (cs-24).
  const actionWords = atOnce && draft ? 'Add to the party' : 'Send to the GM';

  // What Send said last of what can't go in the pack (#1986): said once, and the next tap sends.
  const gearTold = useRef('');

  // Table 92-T: a name, HP or field to fix opens its step (the tapped Send is covered), so its toast stays; the patron
  // held and a refusal back from the server are the pop-up from the tapped Send while it is on screen.
  async function send() {
    if (busy) return;
    const button = tappedButton();
    setAsking(null);
    if (!name.trim()) return (setEditing('who'), toast({ text: 'Give your character a name.' }));
    if (hpNow === null) return (setEditing('hp'), toast({ text: HP_ERROR }));
    // No patron yet (the lead's ruling, 2026-11-11), or a closed one kept from before: never sent so.
    const patronHeld = patronProblemIn(setting?.all ?? [], character.classRef, creation, alignmentNamesOf(fieldDefs, setting?.rulesSets ?? []), setting?.rulesSets ?? [], atOnce);
    if (patronHeld) return refuse(patronHeld, button);
    const fields = readFieldInputs(fieldDefs, inputs);
    if (!fields.ok) return (setEditing('details'), toast({ text: fields.message }));
    setBusy(true);
    // What the Gear step still owed the pack goes in first (#1986): what can't is said once, and the next tap sends.
    const owed = setting ? await settleGear(gearOf(db, user, character, setting), character.creation) : null;
    if (owed && owed !== gearTold.current) {
      gearTold.current = owed;
      setBusy(false);
      return failed(owed, button);
    }
    const edited = await runCommand(registry, db, user, editCharacter, {
      character,
      changes: {
        name,
        level,
        hpMax: hpNow ?? null,
        hpCurrent: hpNow ?? null,
        backstory: backstory.trim(),
        // The values of fields not on the form for this character are sent back as they are, so they stay saved.
        fields: { ...keptValues(character.fields, off), ...fields.values },
        // A speed typed here is marked as typed by hand; one left as the fill gave it stays unmarked (mv-2).
        editedFields: handMarks(fieldDefs, character.editedFields, inputs, { ...fieldInputsFrom(fieldDefs, character.fields), ...filledNow }),
      },
    });
    const pictureProblem = edited.ok ? await applyPortrait(db, user, character, portrait) : null;
    if (pictureProblem) {
      setBusy(false);
      return failed(pictureProblem, button);
    }
    const sent = edited.ok ? await runCommand(registry, db, user, draft ? sendCharacter : resubmitCharacter, { character }) : edited;
    setBusy(false);
    // The player lands on the campaign after sending (A6).
    if (!sent.ok) return failed(sent.message, button);
    if (!draft) onSent({ text: `Sent ${name.trim()} to your GM again.` });
    else if (sent.value.approval === 'approved') onSent(await joinedToast(db, user, character.campaignId, { id: character.id, name: name.trim() }, toast));
    else onSent({ text: `Sent ${name.trim()} to your GM.` });
  }

  const openStep = (id: string) => {
    if (!isReviewStep(id)) return;
    if (FIXABLE.has(id)) setEditing(id);
    else if (SHOPPING.has(id) && canShop) setShopping(true);
    else refuse(`${stepTitle(id)} can't be changed here. Ask your GM if it needs to.`);
  };
  const firstFix = asking?.find((item) => item.fixable);
  const fix = (step: ReviewStep) => (SHOPPING.has(step) ? setShopping(true) : setEditing(step));

  if (shopping && setting && character.classRef && canShop) {
    const ref: CharacterRef = { id: character.id, campaignId: character.campaignId, ownerType: character.ownerType, ownerUserId: character.ownerUserId, approval: character.approval, archived: character.archived };
    return (
      <StartingGear
        db={db}
        user={user}
        setting={setting}
        character={ref}
        name={name.trim() || character.name}
        classRef={character.classRef}
        raceRef={character.raceRef}
        patronGarb={patronGarbFor(setting, creation, { level: character.level, classRef: character.classRef, raceRef: character.raceRef }, fieldDefs)}
        moneyRoll={moneyRoll}
        money={moneyTyped}
        onMoney={setMoneyTyped}
        creation={creation}
        title={guideTitle(setting.rulesSets, 'gear', GEAR_TITLE)}
        why={stepGuide(setting.rulesSets, 'gear').why}
        help={stepGuide(setting.rulesSets, 'gear').help ?? null}
        onBack={() => {
          setShopping(false);
          setGearVersion((v) => v + 1);
          onChanged();
        }}
        onDone={() => {
          setShopping(false);
          setShopped(true);
          setGearVersion((v) => v + 1);
          onChanged();
        }}
        onUndone={() => {
          setGearVersion((v) => v + 1);
          onChanged();
        }}
      />
    );
  }

  const sentBackNote = <SentBackNote note={character.reviewNote} by={sentBy} />;

  return (
    <>
      {tip}
      {draft || !onBack ? (
        // In the book's type (cs-53), as the review is.
        <BookType>
          <ReviewScreen
            heading={name.trim() || character.name}
            note={draft ? <p className="guided-instruction">Check each part, then send them to your GM.</p> : sentBackNote}
            sections={sections}
            action={busy ? 'Sending…' : actionWords}
            stillNeeded={todo.map((item) => item.text)}
            onOpenStep={openStep}
            onAction={() => void send()}
            onExplain={() => setAsking(todo)}
          />
        </BookType>
      ) : (
        // Sent back (clo-2, 22-G5), as creation's own review looks (#2501; 106-5): no Start over here. Creation's ⋯ holds
        // no Messages and no Log, so both keep their icons in the bar.
        <SentBackReview
          heading={name.trim() || character.name}
          note={sentBackNote}
          sections={sections}
          action={actionWords}
          waitWords={busy ? 'Sending…' : undefined}
          stillNeeded={todo.map((item) => item.text)}
          onOpenStep={openStep}
          onAction={() => void send()}
          onExplain={() => setAsking(todo)}
          onBack={onBack}
          menu={<ShellMenuItems />}
          barActions={<SentBackBar />}
        />
      )}
      {editing && (
        <Dialog label={stepTitle(editing)} onClose={() => setEditing(null)}>
          {editing === 'who' && (
            <p className="auth__meta">{made.kinds.length > 0 ? `${made.kinds.join(', ')}. ` : ''}Ask your GM to change the {guideTitle(setting?.rulesSets ?? [], 'race', STEP_TITLES.race).toLowerCase()} or {guideTitle(setting?.rulesSets ?? [], 'class', STEP_TITLES.class).toLowerCase()}.</p>
          )}
          <CharacterFields
            levels={{ max: null, highest: classTop, hint: levelHint(undefined) }}
            only={editing === 'who' || editing === 'hp' || editing === 'details' || editing === 'story' ? editing : undefined}
            name={name}
            level={level}
            hp={hp}
            backstory={backstory}
            onName={setName}
            onLevel={(value) => {
              setLevel(value);
              if (setting) refillAt(setting, value, inputs);
            }}
            hpAsk={hpAsk}
            onHp={setHp}
            onBackstory={setBackstory}
            fieldDefs={fieldDefs}
            fieldInputs={inputs}
            onField={(key, value) => setFieldInputs((current) => ({ ...current, [key]: value }))}
            afterName={
              <PortraitPicker
                db={db}
                campaignId={character.campaignId}
                name={name}
                currentAssetId={character.portraitAssetId}
                choice={portrait}
                onChoice={setPortraitChoice}
              />
            }
          />
          <div className="dialog__actions">
            <button type="button" className="button-primary" onClick={() => setEditing(null)}>
              Done
            </button>
          </div>
        </Dialog>
      )}
      {asking && (
        <StillToDoPopUp
          items={asking.map((item) => item.text)}
          line={draft ? 'You can send now; the GM will see these marked.' : 'You can resend now; the GM will see these marked.'}
          sendWords={draft ? 'Send anyway' : 'Resend anyway'}
          onSend={() => void send()}
          fix={firstFix ? { words: `Fix ${stepTitle(firstFix.step).toLowerCase()}`, onFix: () => (setAsking(null), fix(firstFix.step)) } : null}
          onClose={() => setAsking(null)}
        />
      )}
    </>
  );
}

/** A step with nothing to show: moves straight on once drawn (a state change can't happen while drawing). */
function SkipStep({ onSkip }: { onSkip: () => void }) {
  useEffect(() => {
    onSkip();
    // Once, when drawn.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return <p role="status">Opening…</p>;
}

/** A draft just made in guided creation, on its review (ruled 2026-10-26): loads it, then hands over. */
function DraftReview({
  db,
  user,
  campaign,
  characterId,
  fieldDefs,
  off,
  onSent,
  onBack,
}: {
  db: Db;
  user: CurrentUser;
  campaign: OpenCampaign;
  characterId: string;
  fieldDefs: FieldDefinition[];
  /** The fields left out of `fieldDefs` for this character: their values are kept. */
  off?: ReadonlySet<string>;
  /** What the toast says once it went (with Play as when a second character joined at once). */
  onSent: (sent: ToastRequest) => void;
  /** Sent back: the foot's Back, to Your characters. */
  onBack?: () => void;
}) {
  const [character, setCharacter] = useState<MyCharacter | null | 'error'>(null);
  const [version, setVersion] = useState(0);
  useEffect(() => {
    let current = true;
    loadMyCharacters(db, campaign.id, user.id).then(
      (found) => current && setCharacter(found?.find((c) => c.id === characterId) ?? 'error'),
      () => current && setCharacter('error'),
    );
    return () => {
      current = false;
    };
  }, [db, campaign.id, user.id, characterId, version]);
  if (character === 'error') {
    return (
      <section className="auth">
        <p className="form-error" role="alert">
          Couldn't open the review. They're saved: find them in Your characters.
        </p>
        <button type="button" className="button-secondary" onClick={() => setVersion((v) => v + 1)}>
          Try again
        </button>
      </section>
    );
  }
  if (!character) return <p role="status">Opening…</p>;
  const review = <CharacterReview key={character.id} db={db} user={user} character={character} fieldDefs={fieldDefs} off={off} onChanged={() => setVersion((v) => v + 1)} onSent={onSent} onBack={onBack} />;
  // Sent back, it is as wide as creation's own review (#2501).
  return onBack ? review : <section className="auth">{review}</section>;
}

/**
 * A character card's top: picture, name, a line under it, and its company. A8 (ruled 2026-10-25): tapping the
 * picture changes it (when `user` and `onPortrait` are given), and tapping the rest opens the character (`onOpen`).
 */
function CardHeading({
  db,
  user,
  character,
  company,
  children,
  onOpen,
  onPortrait,
}: {
  db: Db;
  user?: CurrentUser;
  character: MyCharacter;
  /** The name of the company it's in, if any. */
  company: string | null;
  children: ReactNode;
  onOpen?: () => void;
  onPortrait?: () => void;
}) {
  const picture = <Portrait db={db} campaignId={character.campaignId} assetId={character.portraitAssetId} name={character.name} />;
  const text = (
    <>
      <span className="character-card__name">{character.name}</span>
      {children}
      {company && <span className="auth__meta">{company}</span>}
    </>
  );
  return (
    <div className="character-card__heading">
      {user && onPortrait ? (
        <QuickPortrait db={db} user={user} character={character} onDone={onPortrait}>
          {picture}
        </QuickPortrait>
      ) : (
        picture
      )}
      {onOpen ? (
        <button type="button" className="character-card__open" aria-label={`Open ${character.name}`} onClick={onOpen}>
          {text}
        </button>
      ) : (
        <div className="character-card__heading-text">{text}</div>
      )}
    </div>
  );
}

/** The card's picture as the way to add or change it (A8): choose a photo and it's uploaded straight away. */
function QuickPortrait({
  db,
  user,
  character,
  onDone,
  children,
}: {
  db: Db;
  user: CurrentUser;
  character: MyCharacter;
  onDone: () => void;
  /** The picture itself, which is what's tapped. */
  children: ReactNode;
}) {
  const id = `quick-portrait-${character.id}`;
  const PICTURE_WAITS = `${possessive(character.name)} last picture is still saving. Pick this one again in a moment.`;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const blocked = useBlockedSheet();

  async function choose(file: File | undefined) {
    if (!file) return;
    // The busy guard covers buttons only: a picture picked while the last one saves waits, and says so (review, #561).
    if (busy) return blocked.explain('Still saving', PICTURE_WAITS);
    setBusy(true);
    setError(null);
    try {
      const { image, large } = await shrinkPortrait(file);
      const problem = await applyPortrait(db, user, character, { blob: image, large, previewUrl: '' });
      if (problem) setError(problem);
      // The card shows the new picture: no toast (table 92-T, a result the screen shows).
      else onDone();
    } catch (thrown) {
      setError(thrown instanceof PhotoError ? thrown.message : "Couldn't read that picture. Try a JPEG or PNG.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <span className="quick-portrait">
      <label htmlFor={id} className="quick-portrait__label" title={busy ? 'Uploading…' : undefined}>
        {children}
        <span className="visually-hidden">{busy ? 'Uploading…' : character.portraitAssetId ? `Change ${possessive(character.name)} portrait` : `Add a portrait for ${character.name}`}</span>
      </label>
      <input
        id={id}
        className="portrait-picker__file"
        type="file"
        accept="image/*"
        aria-label={`${character.portraitAssetId ? 'Change' : 'Add a'} portrait for ${character.name}`}
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = '';
          void choose(file);
        }}
      />
      {blocked.sheet}
      {error && (
        <span className="form-error" role="alert">
          {error}
        </span>
      )}
    </span>
  );
}

/**
 * A skipped step's why-line (clo-5, clo-17; 23-H3): made by the app from the class's name as the pack gives it, in the
 * singular; no pack field of its own. Only First spells has one (the plan's and clo-17's form); any other step, or no
 * class name, keeps an empty line (L5 ⚑ 2, Francis 2026-11-27: no sentence for Languages, Details or traits until after
 * 5 December).
 */
function skippedWhy(step: string, className: string): string {
  return step === 'spells' && className.trim() ? `${aClass(className)} has no spells to pick.` : '';
}

/**
 * A step skipped (it had nothing to show), reached by Back (final drafts F): its line says why (`skippedWhy`, clo-5) and
 * "Nothing to choose here" is said once, in the foot, as 23-H3 draws it (no "Skipped" row: L5 ⚑ 1, Francis 2026-11-27);
 * the shell's `skipped` sets the line in ink at body size and the hint beside Back and Next (L5's two fixes, 2026-11-27).
 */
export function SkippedStep({ title, counter, why, onBack, onNext }: { title: string; counter?: { at: number; of: number | null }; why: string; onBack: () => void; onNext: () => void }) {
  return (
    <CreationStep title={title} counter={counter} why={why} help={null} onBack={onBack} hint="Nothing to choose here" onNext={onNext} skipped>
      {null}
    </CreationStep>
  );
}
