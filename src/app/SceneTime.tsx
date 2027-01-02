// The time strip on Scene (docs/05 "Expeditions, time and light"). Everyone sees the time, within seconds; only the GM
// moves it (D32): Depart, the mode's main advance with its procedure, Undo, the ⋯ (D22). What is due: the reminder card.
// While the GM's page stands (gmScenePageNow.tsx, #1669), its tiles hold the advance, the encounter check and the
// weather, and a town's part of the day, its strip and its step go under the page's card.
// `compact` is the Compact time strip (DG2), on the GM's other screens; it shares the card with Scene (useSticky).
import { partyMembersOf } from './partyMembers.ts';
import { STORED_SEPARATOR } from '../core/storedWords.ts';
import { plainLinks } from '../modules/library/linkMarks.ts';
import { possessive } from '../core/nameWords.ts';
import { useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode, type SetStateAction } from 'react';
import { isGm, runCommand, type Command, type CurrentUser } from '../core/commands.ts';
import { onOwnWrite, runAnswered } from '../core/ownWrites.ts';
import { loadCampaignSettings, updateCampaign } from '../core/campaignCommands.ts';
import { SETTINGS_UNREAD_WORDS } from '../core/campaignSettingsChange.ts';
import type { Json } from '../core/database.types.ts';
import type { Db } from '../core/supabase.ts';
import { encounterKey, hitKey, revealKey, shownWordsKey } from '../modules/expedition/encounterTaps.ts';
import { undoChange, undoLatest, type ChangeTarget } from '../core/undo.ts';
import { whenQueueEmpty } from '../core/commandQueue.ts';
import { undoAnswered, whyNotUndone } from './undoWords.ts';
import { bonusHpNow, setHp, splitHpChange } from '../modules/characters/hp.ts';
import { addToPartyXp, ENCOUNTER_FROM, loadEncounterXp } from '../modules/characters/partyXp.ts';
import { itemPowersOf } from '../modules/characters/itemPowers.ts';
import { loadHeldItems, type HeldItem } from '../modules/characters/restLoad.ts';
import { useTapState, WAITING_AFTER, wentBackWords } from './tapShown.tsx';
import { addHandModifier, allDone, addCheckNow, checkAgain, checkNowLines, groupOfCheckName, mergeCard, perGroup, stepOnCard, stepsOffCard, takeOne, withoutLines, type CardLine } from '../modules/expedition/card.ts';
import { dawnAndDusk, timesOfDayAfter, type TimeOfDay } from '../modules/expedition/dawnAndDusk.ts';
import { readBetweenAdventures } from '../modules/expedition/betweenAdventures.ts';
import { daylightOf, daylightOn, isNight } from '../modules/expedition/daylight.ts';
import { useSceneCardListener, type CardChange } from './sceneCard.tsx';
import { CHOICE_NAMES, choiceNow } from '../modules/expedition/exploringChoice.ts';
import { checkDueFor, GmSceneNowOffer, useGmScenePage, useOpenDueCheck, type EncounterNow, type TownNow } from './gmScenePageNow.tsx';
import { OfferArrivalEnd } from './arrivalEnd.tsx';
import { CHECK_HELD, moveToastLine, NEXT_TURN_HELD, useSceneMoverListener, type MoveRequest, type SceneMover, type Standing } from './sceneMove.tsx';
import { chainAreaOf } from '../modules/expedition/areas.ts';
import type { MethodNow } from '../modules/expedition/moveOnRows.ts';
import { useSticky } from './stickyState.ts';
import { groupName, groupsOf, type GroupOf } from '../core/partyGroups.ts';
import { loadGroupMembers } from '../modules/expedition/groupPlay.ts';
import { loadMarchers } from '../modules/expedition/marchingPlay.ts';
import { checkPrompt, isEncounterCheck, withAlsoRegions, type HitPlan, type TableCandidate } from '../modules/expedition/checks.ts';
import { calendarStartOf, dateAfter, dueStep, elapsedSteps, dateOnClock, isPartOfDay, partOfDay, monthsOf, seasonsOf, showDate, startForToday, startIndex, type CalendarStart } from '../modules/expedition/clock.ts';
import { FALLBACK_MODES, isPointToPoint, methodsOf, modeById, optionOn, pointToPoint, readExploration, terrainOf, type Chance, type Icon, type Mode } from '../modules/expedition/modes.ts';
import { hookSchedules, rechargeSchedules, reminderSchedules } from '../modules/expedition/reminders.ts';
import {
  loadCheckReveals,
  loadReminders,
  recordCheck,
  recordCheckAgain,
  recordCheckNow,
  revealCheck,
  setCheckRoll,
  showCheckWords,
  takeBackCheckWords,
  type CheckResult,
  type CheckReveal,
  type Reminder,
} from '../modules/expedition/reminderPlay.ts';
import { withPackTable } from '../modules/expedition/tableRef.ts';
import { undoClockMove } from '../modules/expedition/clockUndo.ts';
import { timeWords as amountWords, type MoveCheck } from '../modules/expedition/moveOn.ts';
import { loadClockMoves, rollBack, rollBackPlan, rolledBackWords, ROLL_BACK_WORDS } from '../modules/expedition/rollBack.ts';
import { advanceStep, type MoveOnStep, type StepAsked, type StepUndoChain } from '../modules/expedition/stepAdvance.ts';
import { TRAVEL_UNREAD } from '../modules/expedition/stepSaid.ts';
import { campaignDay, expeditionDay, minuteOfDay, sceneReading } from '../modules/expedition/sceneReading.ts';
import { readTable, type ReadTable, type TableRow } from '../modules/expedition/tables.ts';
import { pinTable, readTableByHand, unpinTable, type TablePin } from '../modules/expedition/tablePins.ts';
import { hitQueuesEncounter, loadResolvedRows, setEncounterWatch, queueEncounter, startEncounter, type EncounterCard, type MetCard, type WaitingCard } from '../modules/expedition/encounterPlay.ts';
import { dismissCheck as dismissEncounterCheck, loadUndoneDismissals } from '../modules/expedition/encounterSteps.ts';
import { sceneCandidatesOf, whichTables } from '../modules/expedition/tableList.ts';
import { recharge } from '../modules/inventory/charges.ts';
import {
  advanceTime,
  advanceTimeBy,
  advanceLabel,
  betweenLine,
  endDowntime,
  loadParty,
  nextPartOfDay,
  startDowntime,
  campaignUnits,
  DEFAULT_START_TIME,
  setStartTime,
  startTimeOf,
  type StartTime,
  answerSafePlace,
  endExpedition,
  endExpeditionAt,
  endSession,
  expeditionLine,
  stepOfLine,
  fullRest,
  clockKey,
  loadScene,
  loadWhoWent,
  PLACE_NAME_MAX,
  passDowntime,
  restRefills,
  whoWentOf,
  seasonNotNow,
  startExpedition,
  fastTravel,
  startSession,
  setSessionNumber,
  shownAgainWords,
  stepUnit,
  stepsFromOf,
  timeWords,
  type Expedition,
  type ProcedureSummary,
  type SceneState,
  type StartPlace,
  type WentCharacter,
} from '../modules/expedition/play.ts';
import { linkDetailsOf } from './placeLinesAtHand.ts';
import { lightDueIn, lightItemTitle, loadClockNow, loadPartyLights, type PartyLight } from '../modules/expedition/lightPlay.ts';
import { durationChoices, loadRests, restNow, statusEffects, type CharacterRest } from '../modules/expedition/statusPlay.ts';
import { answerGroupRest, answerRest, callerIn, callRest, restAsksOf, restAwaitsAnswer, restFlowsNow, type GroupAnswer, type RestFlow } from '../modules/expedition/restFlow.ts';
import type { Marcher } from '../modules/expedition/marchingPlay.ts';
import { answeringCaller } from './partyCircles.ts';
import { breakNight, endNight, loadGroupNights, NIGHT_REFUSALS, putNightAway, startNight, type GroupNight, type NightResult } from '../modules/expedition/groupNights.ts';
import { nightEffects } from '../modules/expedition/nightEffects.ts';
import { nightCheckWords, nightEnd, untilWords } from '../modules/expedition/nightRules.ts';
import type { RestLength } from '../modules/expedition/sceneSuggestions.ts';
import { GmNight } from './GmNight.tsx';
import { nightRuleFor, restRuleText, restSheetChoices, studyMinutes, wakingHourOf, type RestSheetFacts } from './nightView.ts';
import { RestLengthSheet } from './RestLengthSheet.tsx';
import { useGroupNights } from './useGroupNights.tsx';
import { GmNoticeSource } from './gmNotices.tsx';
import { GmRestAnswers, GmRestFirstLine, restNotices, restWaitsForWords } from './GmRest.tsx';
import { OwnCharacterContext } from './ownChances.ts';
import { PlayersRestContext, type PlayersRestView } from './PlayersRestTile.tsx';
import { NIGHT_WORDS, restAnswerWords, type Sleeping } from './restWords.ts';
import { PromptSlot } from './PromptSlot.tsx';
import { PlayersSceneFactsContext } from './PlayersScenePage.tsx';
import { FindInPromptSlot, RevealedCard } from './CallCard.tsx';
import { useRevealedWords } from './useRevealedWords.ts';
import { useSceneFinds } from './SceneFinds.tsx';
import { groupInDark } from '../modules/expedition/darkness.ts';
import { loadTownSwitches, setActiveNight, setOutDay } from '../modules/expedition/townPlay.ts';
import { ACTIVE_NIGHT, afterFlip, OUT_DAY, runsNow, switchesLine, SWITCHES_OFF, type TownSwitches } from '../modules/expedition/townSwitches.ts';
import { useStatusBook } from './Statuses.tsx';
import { gmSceneReads, useGmClock, useGmScene, usePlayersScene } from './useCampaignStore.ts';
import { clockMovedOf, type GmCard, type GmPlace } from '../modules/expedition/sceneForGm.ts';
import { advanceBy, advanceSeconds, checkNow, encounterCheckOf, enteringHex, hasWeatherRules, hourTrackNow, needsSeason, nextStep, stepSeconds, type Expedition as Running, type Situation } from '../modules/expedition/procedure.ts';
import { AdvanceTimeSheet, type AdvanceUnit } from '../ui/AdvanceTimeSheet.tsx';
import { Dialog, SheetScope } from '../ui/Dialog.tsx';
import { BookFaces } from '../ui/BookFaces.tsx';
import { createPortal } from 'react-dom';
import { useHeaderFoldSlots } from './headerFold.tsx';
import { shortTurn } from './headerFoldRules.ts';
import { usePhone } from './useWide.ts';
import { DiceWords } from '../ui/dice.tsx';
import { bandHeading, checkFact, dateWords, DEPART_LABEL, departModeOf, lightFact, lightRuleLines, lightSheetLines, neverSetOut, NO_LIGHT_WORDS, NO_WEATHER, noneCheckFact, partOfDayFact, playersTopFacts, restEveryWords, restFact, restSheetLines, sessionStateOf, showsDowntimeTop, showsTownTop, TOWN_STEP_LABEL, weatherFact, type Fact } from '../modules/expedition/sceneTop.ts';
import { ENCOUNTER_MARK } from './encounterMark.ts';
import { BandTool, FactsRow, NextTurnButton, SessionButton } from './SceneBand.tsx';
import { SceneHeaderParts } from './SceneBarWords.tsx';
import { TimeDiagram } from '../ui/TimeDiagram.tsx';
import { applyNightRest, loadRestCharacters, NightRestSheet, REST_READ_FAILED, restListed, type Rester } from './NightRest.tsx';
import { endCardFor, endCardRows, healingWithSource, restLeftOut, restLine } from '../modules/expedition/endCard.ts';
import { MenuItems, MoreMenu } from '../ui/MoreMenu.tsx';
import { GmSceneMenu, type GmSceneMenuRows } from './GmSceneMenu.tsx';
import { useTimersDoor } from './gmTimers.tsx';
import { GiveXp } from './GiveXp.tsx';
import { HooksAndRumours } from './HooksAndRumours.tsx';
import { campMorning } from './campMorning.ts';
import { campInfo } from './campView.ts';
import { loadOpenCamps, openCamp, openCamps as openCampsIn, whyNoCamp } from '../modules/expedition/campPlay.ts';
import { loadTravelGroups } from '../modules/expedition/travelPlay.ts';
import { loadTravelMorning } from './travelView.ts';
import { ordinal, watchesOf } from '../modules/expedition/camp.ts';
import { nightChecksOf, type NightAsked } from '../modules/expedition/nightCheck.ts';
import { stepPlan, type StepScene } from '../modules/expedition/stepPlan.ts';
import { ButtonRow, CloseButton, DamagePad, SkeletonRows, StackedButton, StackedGroup } from '../ui/parts.tsx';
import { Icon as UiIcon } from '../ui/icons.tsx';
import { StartExpedition, type StartPick } from './StartExpedition.tsx';
import { GmSuggestions } from './GmSuggestions.tsx';
import { TownStart, type TownStartPick } from './TownStart.tsx';
import { firstPlaceOf, keepFirstPlace } from './firstPlace.ts';
import { FirstScene, type FirstStart } from './FirstScene.tsx';
import { PLACE_GONE } from '../modules/expedition/placeMove.ts';
import { readableEntryAtHand, type Place } from '../modules/expedition/placePlay.ts';
import { placeByLink } from '../modules/expedition/placeTaps.ts';
import { blocksOfRead, chainAfterRead, checkChanceWords, checkWhenWords, loadPlaceChain, noCampHere, placeCheckOf, readPlaceRulesNow, regionAllows, type ChainEntry, type PlaceCheck, type RuleSwitch } from '../modules/expedition/placeRules.ts';
import { procedureInForce, type StripStep } from '../modules/expedition/stripSteps.ts';
import { RuleSheet } from './PlaceRules.tsx';
import { EndExpedition, type EndPlace } from './EndExpedition.tsx';
import { alsoTablesOf, hexTablesOf, regionOfPlace, regionalTablesOfRulesSets } from '../modules/expedition/placeFromPack.ts';
import { loadMoveOn, moveTime, stepUnitHere } from '../modules/expedition/moveOnWays.ts';
import { loadRecharging } from '../modules/expedition/recharging.ts';
import type { MoveOnFrom } from '../modules/expedition/wayStates.ts';
import { RollPrompt } from '../ui/RollPrompt.tsx';
import { useToast, useToastSwap, type ToastRequest } from '../ui/ToastHost.tsx';
import { useTapGlow } from './tapGlow.ts';
import { usePartRefusal } from './refusal.tsx';
import { useTabRef } from '../ui/tabShown.ts';
import { SessionNumberSheet } from './SessionNumber.tsx';
import { useLogChanged, useLogVersion } from './campaignLog.tsx';
import { useGmSettings } from './gmSettings.tsx';
import { loadCampaignSetting } from './campaignSetting.ts';
import { type CampaignSetting, settledChoices } from '../modules/library/settingInPlay.ts';
import { groupOfEncounter, whoIsInEncounter } from '../modules/expedition/encounterWho.ts';
import { townOfCheckKey } from '../modules/expedition/townChecks.ts';
import { withRowLinks } from '../modules/expedition/rowLinks.ts';
import { sourceLine } from '../modules/library/describe.ts';
import { layOutStatBlock } from '../modules/library/statBlockLayout.ts';
import { entriesInPlay } from '../modules/library/optionGate.ts';
import type { OpenCampaign } from './Campaigns.tsx';
import { startWords, WhichSeason } from './CalendarStart.tsx';
import { SetDateSheet } from './SetDateSheet.tsx';
import { EncounterTables, TableRoll, TablesLibrary, tapToast, type TableTap } from './EncounterTables.tsx';
import { EncounterLoop } from './EncounterCardRun.tsx';
import type { XpToAdd } from './ResolveEncounter.tsx';
import { metCardParts } from './placeMeet.ts';
import { exploredAs, shortNameOf } from '../modules/expedition/encounterSequence.ts';
import { firstWay, loadTravelWay, wayOfGroup } from '../modules/expedition/exploration.ts';
import { skyOf, wayInTheOpen, wayOfExploring, wayOfMethod } from '../modules/expedition/wayOfExploring.ts';
import { weatherIconOf } from '../modules/expedition/weatherPlay.ts';
import { EncounterWaitingSource } from './EncounterWaiting.tsx';
import { isShownRevealId } from './predictions/encounters.ts';
import { REVEAL_BUSY, REVEAL_FAILED } from './RevealToPlayers.tsx';
import { AccentTurns } from './accentTurn.tsx';
import { accentOwner, useAccentHeld, useStripPaused, useWaitingAccentItem, useWaitingPanelOn, useWaitingState, WaitingSource, type WaitingSourceItem } from './sceneWaiting.tsx';
import { firstAnswer, HitPanel, hitTitle, ReminderCard, rollsTable, rollTitle } from './ReminderCard.tsx';
import type { CardRoll } from './cardRoll.ts';
import { HourTrack, ProcedureStrip } from './SceneProcedure.tsx';
import { StillShownItem, StillShownSheet, type StillShown } from './StillShown.tsx';
import { registry } from './services.ts';
import { countTreasureOnArrival } from './partyXpFeed.ts';
import { useMessaging } from './Messages.tsx';
import { useWeather, useWeatherFold, WeatherCard, type WeatherInTown } from './WeatherCard.tsx';
import { WeatherSheet } from './WeatherSheet.tsx';
import { LightFactSheet, type CharacterLightView } from './LightSection.tsx';
import './SceneTime.css';
import { EndCard, RestLines } from './EndCard.tsx';
import { SafePlaceQuestion, StayingAWhile } from './EndSafety.tsx';
import { ShareXpRow, type RunCommand } from './ShareXp.tsx';
import { entryByRef, ofKindByRef } from '../modules/library/stack.ts';

// How long a press on the main advance must last to ask "how many" (ms).

/** Where `expedition.endAt` ends it, and the seconds on the way there. */
type EndAt = Pick<Parameters<typeof endExpeditionAt.run>[2], 'placeId' | 'packEntry' | 'regionalTables' | 'place' | 'transitSeconds'>;
/** An item line that recharges on a timer, as the GM's device read it. */
type RechargeItem = Awaited<ReturnType<typeof loadRecharging>>[number];

/** The GM's facts the main advance changes, worked out by the database: they wait for the Scene's read (DC4, #887). */
const MOVE_BRINGS: ReadonlySet<Fact['id']> = new Set<Fact['id']>(['light', 'rest']);
/** The keys a waiting card's taps shown at once name its values by (#1204's encounterTaps.ts): page 71's fade. */
const encounterTapKeys = (card: EncounterCard, reveal: CheckReveal | null): string[] => [
  encounterKey(card.encounter.id), hitKey(card.hit.id), shownWordsKey(card.hit.id), ...(reveal ? [revealKey(reveal.id)] : []),
];

/**
 * The GM's taps shown at once on his Scene (ST4: #1204's encounter taps, #1237's Hit, Miss and reminders): refused,
 * each says so in page 71's words (`wentBackWords`, pst-1, pst-9), as every tap shown at once does. A tap that words
 * its own refusal (`act`'s `failed`, as Show players' N5) keeps its words.
 */
const AT_ONCE_ON_SCENE: ReadonlySet<string> = new Set([
  'check.showWords', 'check.takeBackWords', 'encounter.start', 'encounter.dismiss', 'encounter.watch', 'check.setRoll', 'check.reveal',
  'check.record', 'check.again', 'check.now', 'reminder.add', 'reminder.edit',
]);

/** Start downtime's words when the characters or what they carry can't be read (one sentence for each read that fails). */
const CHARACTERS_UNREAD = "Couldn't read the characters. Check your connection and try again.";
// Refusals said in the pop-up from the tapped button (92-8; #1342), in the words the toasts used.
/** One step this device took: the time it came to and the lines it brought. */
interface CardStep {
  at: number;
  lines: CardLine[];
}
/** The most steps whose lines are kept for a clock that goes back. */
const STEPS_KEPT = 100;
/** Next day, when who slept in camp can't be read: nothing happened. */
const CAMP_UNREAD = "Couldn't read who slept. Check your connection and try again.";
const STEP_UNREAD = "This mode's step can't be read. Check its setting rules.";
const STILL_SAVING = 'Still saving…';

/** The Scene's time, its pop-ups with it, in the standard look's typeface (#2455); the older pages' strip keeps theirs. */
export function SceneTime(props: Parameters<typeof SceneTimeNow>[0]) {
  if (props.compact) return <SceneTimeNow {...props} />;
  return (
    <BookFaces>
      <AccentTurns>
        <SceneTimeNow {...props} />
      </AccentTurns>
    </BookFaces>
  );
}

function SceneTimeNow({
  db,
  user,
  campaign,
  compact = false,
  onOpenScene,
  tableView,
  player,
  onOpenPack,
}: {
  db: Db;
  user: CurrentUser;
  campaign: OpenCampaign;
  /** The Compact time strip (DG2), for every GM screen but Scene: shown only during an expedition. */
  compact?: boolean;
  /** The compact strip's way to Scene, when something waits on the reminder card. */
  onOpenScene?: () => void;
  /** The find card's "and N more" on the players' Scene (K18d): the host opens the Pack at the new rows. */
  onOpenPack?: () => void;
  /**
   * The players' live table view (B18, M5 gate): `prompts` join the prompt slot under the time band (the weather card is
   * the strip's own); `body` is the marching order and the place.
   */
  /**
   * The GM's view as the player (C15f, pg32-5; page 32, M3i): whose Scene this is. The strip is then the player's, their
   * characters' group and Rest; what the GM does here still runs as his, through `can()`.
   */
  player?: string;
  tableView?: { /** The slot's other prompts, one keyed element each (the slot orders them, newest on top). */ prompts: ReactNode; /** The player's own light, for the Light pop-up's "Light" (PL8). */ light?: CharacterLightView; body: (dark?: (group: number) => boolean) => ReactNode };
}) {
  const gm = isGm(user, campaign.id) && player === undefined;
  // Whose characters are "mine": the player's in the GM's view, else the reader's.
  const me = player ?? user.id;
  const logVersion = useLogVersion();
  // A player's own Scene reads the time part's player path from the campaign store (perf P3a, #726): the same slice as
  // the party groups part, so one read serves both. The GM's Scene and his view as a player keep their own reads (⚑ 17).
  const onStore = !isGm(user, campaign.id) && player === undefined;
  const fromStore = usePlayersScene(db, onStore ? user.id : null, campaign.id);
  const storeTime = onStore ? (fromStore.value?.time ?? null) : null;
  // The GM's own Scene reads its clock from the campaign store too (DC4, #887; dc-3): the heading shows the main
  // advance's new time at the tap, and the fade if it goes back (80-C1, C4). The rest of his Scene keeps its own reads.
  const clockOnStore = gm && !compact;
  const gmClock = useGmClock(db, clockOnStore ? user.id : null, campaign.id);
  const clockTap = useTapState(clockOnStore ? db : null, campaign.id, [clockKey(campaign.id)]);
  // The GM's own Scene reads its band and clock from his Scene's slice (ST3a, #1200): one read after a change settles.
  const gmOnStore = clockOnStore;
  const fromGm = useGmScene(db, gmOnStore ? user.id : null, campaign.id);
  const gmValue = gmOnStore ? fromGm.value : null;
  // A command of this Scene's own that answered (each raise of `version`, below) reads the slice at once, as the
  // Scene's own reads did; the tick that follows reads nothing more once this read holds it (campaignStore.ts, request).
  const retryGmScene = fromGm.retry;
  // The card, the checks and the encounter read from the same slice (ST3b, #1202); null until its first answer.
  const gmCard = gmValue?.card ?? null;
  // The place, the travel, the rest and the camp read from the same slice too (ST3c, #1203); null until its first
  // answer. The parts both Scenes read come turned as the players' store turns them (`sliceTime`, below).
  const gmPlace = gmValue?.place ?? null;
  const gmTime = gmPlace?.time ?? null;
  // The players' store's time part on a player's own Scene, the GM's slice's on his own (each null until read).
  const sliceTime = storeTime ?? gmTime;
  // The GM's place page holds the screen's accent (Move on): the main advance is then plain (5b).
  const accentHeld = useAccentHeld();
  const waitingAccent = useWaitingAccentItem();
  // Opens a "Waiting for you" item from its row's button (a roll's Enter roll… opens its table in the card).
  const openWaitingRow = useWaitingState()?.openRow;
  const openDueCheck = useOpenDueCheck();
  const page = useGmScenePage();
  // What the strip changes, the rest of Scene shows at once on this device (the place card, the day's travel; gate
  // walk 2026-11-06), not only when the live connection's echo arrives (a tablet can miss it).
  const logChanged = useLogChanged();
  const show = useToast();
  const toasts = useToastSwap();
  // A refusal known at once, or an error back while the tapped button stands: the pop-up from that button (92-8; #1342).
  const refusal = usePartRefusal();
  // The town switches' line glows once when a switch is flipped (92-6): no toast.
  const { glow, glowClass } = useTapGlow();
  // End's toast (6 s, with Undo): taken down when downtime starts, so its Undo can't un-end an expedition mid-downtime.
  const endToast = useRef<number | null>(null);
  const [ownScene, setOwnScene] = useState<SceneState | null | 'error'>(null);
  // ST3a (#1200): on the GM's Scene's slice, what a tap here sets shows at once over the slice, until an answer of a
  // read sent after it (the store's marks): a read already out when the tap ended can't take it back.
  const gmAnswered = gmOnStore ? gmSceneReads(db, user.id, campaign.id).answered : 0;
  const [sceneHeld, setSceneHeld] = useState<{ after: number; scene: SceneState } | null>(null);
  const [switchesHeld, setSwitchesHeld] = useState<{ after: number; switches: TownSwitches | null } | null>(null);
  const gmScene = gmValue && sceneHeld && gmAnswered <= sceneHeld.after ? sceneHeld.scene : (gmValue?.scene ?? null);
  // On the store: its scene; while its first read is out, loading; refused, or no answer with nothing read, the error.
  const scene: SceneState | null | 'error' = gmOnStore ? (gmScene ? gmScene : fromGm.status === 'refused' || fromGm.failed ? 'error' : null) : !onStore ? ownScene : storeTime ? storeTime.scene : fromStore.status === 'refused' || fromStore.failed || fromStore.value ? 'error' : null;
  // st-11: how many scene reads had begun, and which of them the shown `scene` is (for the band's hold below).
  const readsBegun = useRef(0);
  const [sceneBegun, setSceneBegun] = useState(0);
  const [settings, setSettings] = useState<Record<string, unknown> | null>(null);
  // The town switches (M5b step 6.0, sw-1 … sw-4): kept with the campaign, read again with the log.
  const [ownSwitches, setOwnSwitches] = useState<TownSwitches | null>(null);
  const gmSwitches = gmValue && switchesHeld && gmAnswered <= switchesHeld.after ? switchesHeld.switches : (gmValue?.switches ?? null);
  const switches = storeTime ? storeTime.switches : gmValue ? gmSwitches : ownSwitches;
  /** The scene and the switches as a tap here sets them: the GM's held over his slice (ST3a), else the own read's. */
  const setScene = (next: SetStateAction<SceneState | null | 'error'>) => {
    if (!gmOnStore) return setOwnScene(next);
    const now = typeof next === 'function' ? next(scene) : next;
    if (now && now !== 'error') setSceneHeld({ after: gmSceneReads(db, user.id, campaign.id).sent, scene: now });
  };
  const setSwitches = (next: SetStateAction<TownSwitches | null>) => {
    if (!gmOnStore) return setOwnSwitches(next);
    setSwitchesHeld({ after: gmSceneReads(db, user.id, campaign.id).sent, switches: typeof next === 'function' ? next(switches) : next });
  };
  const [setting, setSetting] = useState<CampaignSetting | null>(null);
  const [version, setVersion] = useState(0);
  const [ended, setEnded] = useState<Expedition | null>(null);
  // The row End expedition answered it changed (FX3-15): the end card's Undo takes back that end.
  const endRow = useRef<ChangeTarget | null>(null);
  // Which command ended it, for its Undo: at once in a town, or at a place the GM picked (#2251).
  const endedBy = useRef<'expedition.end' | 'expedition.endAt'>('expedition.end');
  // Start downtime's full rest (M5b step 6a): who rested, shown with Undo until closed; null when none to show.
  const [downtimeBegan, setDowntimeBegan] = useState<WentCharacter[] | null | 'none'>('none');
  // The row Start downtime answered it changed (FX3-15): the panel's Undo takes back that change.
  const downtimeRow = useRef<ChangeTarget | null>(null);
  // In a safe place? (m8b-0 delivery 5, ruled 2026-11-06): the answer is kept with the expedition's end (`ended`);
  // after Yes the summary offers Start downtime · Not yet, and Not yet puts that offer away on this screen.
  const [notYet, setNotYet] = useState(false);
  /** The first card's pick, which the first Start takes (#2381). */
  const firstStart = useRef<FirstStart | null>(null);
  const beginning = useRef(false);
  const [asking, setAsking] = useState<'by' | 'part' | 'day' | 'date' | 'season' | 'no-check' | 'light' | 'check' | 'camp' | 'why' | 'depart' | 'end' | 'giveXp' | 'hooks' | null>(null);
  /** The place a player suggested, which Start expedition opens on in a town (#2255); null: opened from the menu. */
  const [suggestedPlace, setSuggestedPlace] = useState<string | null>(null);
  // The list "Players still see" (#2083), as its line in the ⋯ read it.
  const [stillShown, setStillShown] = useState<readonly StillShown[] | null>(null);
  // FX2-14 (72-G2): the session number's pop-up, opened from "Session 4." in the GM's head.
  const [numberOpen, setNumberOpen] = useState(false);
  // Once a player lights their light from the Light pop-up, focus goes back to the Light fact, which then names the
  // light (the audit of #86, pick 1). The fact stands in the band's row or in the players' page's tiles (la-7): both are
  // the group "Scene facts". The band's class alone missed the page's tiles, so focus came back only through the
  // pop-up's opener, which a tap Safari never focused can lack (nfg-review-fixes-4).
  const refocusLight = useRef(false);
  useEffect(() => {
    if (asking === 'light' || !refocusLight.current) return;
    refocusLight.current = false;
    document.querySelector<HTMLElement>('[role="group"][aria-label="Scene facts"] .scene-fact--light')?.focus({ preventScroll: true });
  }, [asking]);
  // A blocked band button's reason (S2: it stays tappable and says why), shown in the 'why' pop-up.
  const [whyBlocked, setWhyBlocked] = useState<{ title: string; words: string } | null>(null);
  // st-11 (the lead, on #807): from Start expedition until the reload lands, the band's buttons hold (a tap is
  // ignored), so a hurried tap can't land on the town's step the reload is about to replace. Never disabled. The hold
  // is the count of scene reads begun when Start's command ended (Infinity while it runs): only a read that shows the
  // expedition, or one begun after that, releases it; a town read begun earlier that lands late does not (fix-bandhold).
  const [heldUntil, setHeldUntil] = useState<number | null>(null);
  // Where the expedition under way started (DG1), with the expedition it belongs to: Start sets it from the Where?
  // picked, so the heading names the place from the first frame the expedition shows; the read below confirms it.
  const [startPlaceOf, setStartPlaceOf] = useState<{ trip: string; place: StartPlace | null } | null>(null);
  // The campaign's places, newest first, for Start expedition's picker; and, under way, the region the party is in (⚑ 7).
  const [recentRows, setRecentRows] = useState<Place[]>([]);
  const [regionNow, setRegionNow] = useState<string | null>(null);
  // December dec-7 piece 3 (rg-4, pf-12b, rg-5): the check of the place the party is in, when it stands in for the
  // mode's scheduled encounter checks (the GM's; null: none, or the setting's is in force there). Read here as the
  // place's chain and switches; the check itself is worked out once the setting's tables are known, for its name (B9).
  /** Resting switched off where the party is (SB8): the GM's read alone knows it, and nothing falls due on it. */
  const [restingOff, setRestingOff] = useState(false);
  const [placeCheckRead, setPlaceCheckRead] = useState<{ chain: ChainEntry[]; switches: RuleSwitch[] } | null>(null);
  // The party's place and the places it sits in, as the pack gives them (the GM's): the strip's procedure, where a
  // place carries one (S7, mc-54). Empty: none read.
  const [placeChain, setPlaceChain] = useState<readonly ChainEntry[]>([]);
  // Whether the two reads Make camp leans on have answered for this expedition (B18; the review of #1020): the place's
  // chain above, and the waiting encounters. "Not read yet" and "couldn't read" are kept apart from "none": null until
  // a read answers, then the expedition it answered for and whether it could be read.
  const [placeRead, setPlaceRead] = useState<{ expedition: string; ok: boolean } | null>(null);
  const [waitingRead, setWaitingRead] = useState<{ expedition: string; ok: boolean } | null>(null);
  // The players' page took the band's facts as its tiles (la-7; #902): the band then shows no row of them.
  const [factsInPage, setFactsInPage] = useState(false);
  // The strip's step whose text is open (S7, mc-55).
  const [stepOpen, setStepOpen] = useState<StripStep | null>(null);
  // The GM's header folds as the Scene scrolls (FB-6; 94-4, 94-P2): this Scene draws the strip's turn and Next
  // turn into the top row's slots (headerFold.tsx).
  const headerFold = useHeaderFoldSlots();
  const folding = gm && !compact ? headerFold : null;
  const phoneNow = usePhone();
  // What survives going to another GM screen and back (DG2: the compact strip and Scene share one card).
  const sticky = (name: string) => `${user.id}:${campaign.id}:time:${name}`;
  // "Which season?" (ruled 2026-10-29): the advance waiting for the answer, and the clock time it lands on (the
  // landing day becomes the season's first day, ruled 2026-10-30). "Not now" is kept with the campaign for the
  // session (ruled 2026-10-30: scene.seasonNotNow, the same on every GM device).
  const waitingForSeason = useRef<{ go: (season: string | null) => void; landsAt: number } | null>(null);
  // The words of a calendar start "Which season?" has just saved for the step that waited for it (its toast's Undo
  // must survive the step's toast).
  const seasonSaved = useRef<{ words: string; on: ChangeTarget | null } | null>(null);
  const [modeId, setModeId] = useState<string | null>(null);
  // The reminder card (this device's, the GM's): what came due, merged with counts, and what the last advance added.
  const [card, setCard] = useSticky<CardLine[]>(sticky('card'), []);
  // The due encounter checks this device dismissed (check.dismiss, EN6), by the dismissal's id: an Undo of one, from the
  // toast or the log (one Undo), puts its line back on this card. Another device has none, so its card is never rebuilt
  // (SB-2).
  const [dismissedHere, setDismissedHere] = useSticky<Record<string, CardLine>>(sticky('dismissed'), {});
  // The light items the GM answered with Got it (review Important 1): `light id:lit at:this|next`, so the same light's
  // next stage, or the light relit, is an item again.
  const [lightsAnswered, setLightsAnswered] = useSticky<string[]>(sticky('lightsAnswered'), []);
  // A dismissal undone (the toast's Undo or the log's, SB-2): its line comes back on this device's card, once.
  // On the GM's Scene's slice (ST3b, #1202), its undone dismissals; else their own read.
  const undoneOnSlice = gmOnStore ? (gmCard?.undoneDismissals ?? null) : undefined;
  useEffect(() => {
    const ids = Object.keys(dismissedHere);
    if (ids.length === 0 || undoneOnSlice === null) return;
    let live = true;
    void (undoneOnSlice ? Promise.resolve(undoneOnSlice.filter((id) => ids.includes(id))) : loadUndoneDismissals(db, ids)).then((undone) => {
      if (!live || !undone || undone.length === 0) return;
      const back = undone.map((id) => dismissedHere[id]).filter((l): l is CardLine => !!l);
      setDismissedHere((was) => Object.fromEntries(Object.entries(was).filter(([id]) => !undone.includes(id))));
      setCard((c) => mergeCard(c, back.map((l) => ({ ...l, count: 1 }))));
    });
    return () => {
      live = false;
    };
  }, [db, dismissedHere, setDismissedHere, setCard, undoneOnSlice, version, logVersion]);

  const [cardTitle, setCardTitle] = useSticky<string | null>(sticky('cardTitle'), null);
  // This device's steps, oldest first: the time each came to and the lines it brought. A clock put back before a step (its
  // Undo in the log, #1681; a roll back over several, #1682) takes that step's lines off.
  const [steps, setSteps] = useSticky<CardStep[]>(sticky('steps'), []);
  // The same steps, read by a toast's Undo: the toast is made during its advance, before this render's steps hold that
  // advance's lines, so it reads them here (fix-toast-undo-stale-lines).
  const stepsNow = useRef(steps);
  const keepSteps = useCallback(
    (next: CardStep[]) => {
      stepsNow.current = next.slice(-STEPS_KEPT);
      setSteps(stepsNow.current);
    },
    [setSteps],
  );
  const cameTo = steps.at(-1)?.at ?? null;
  // The ended expedition and its last advance's lines as End expedition found them, given back when any expedition is
  // in play again (that one's end undone, from the summary or the log, or a new one, from any GM device): the screen
  // then reads as on main, where those lines were still held.
  const [endedLines, setEndedLines] = useSticky<{ id: string; lines: CardLine[] } | null>(sticky('endedLines'), null);
  // A Move…'s checks (alsoWhen, M5b step 1 follow-up, build order 8): the travel card sends their Hit / Miss lines here
  // (a line already on the card isn't added twice), and the move's Undo takes them off.
  const takeMoveChecks = useCallback(
    (change: CardChange) => {
      if ('remove' in change) return setCard((c) => withoutLines(c, change.remove));
      setCard((c) => addCheckNow(c, change.add).card);
      setCardTitle((t) => t ?? 'Checks from the move');
    },
    [setCard, setCardTitle],
  );
  useSceneCardListener(gm ? takeMoveChecks : null);
  const [notes, setNotes] = useSticky(sticky('notes'), '');
  // Since End expedition, until the next advance: the card says nothing about the expedition's last turn (ap-11).
  const [endedQuiet, setEndedQuiet] = useSticky(sticky('endedQuiet'), false);
  /** What the last step brought comes off the card again (its toast's Undo), or every step's after the time the clock went back to. */
  const takeStepOff = useCallback((backTo?: number) => {
    // Read now: the card's update runs after the ref is changed.
    const were = stepsNow.current;
    const left = backTo === undefined ? were.slice(0, -1) : were.filter((step) => step.at <= backTo);
    const taking = were.filter((step) => !left.includes(step)).flatMap((step) => step.lines);
    setCard((c) => stepsOffCard(c, taking));
    keepSteps(left);
    // Set-aside lines (an ended expedition) are none now too, as main's last lines are: none come back later.
    setEndedLines((e) => (e ? { ...e, lines: [] } : e));
    setNotes('');
  }, [setCard, keepSteps, setEndedLines, setNotes]);
  const [hit, setHit] = useSticky<{ line: CardLine; result: CheckResult } | null>(sticky('hit'), null);
  // A check that is a roll on its table (p2p-19, B9; page 24, WY1b): the card line whose table is open in its card.
  const [rollingKey, setRollingKey] = useState<string | null>(null);
  const rollingRow = useRef(false);
  // A line's key is the same each period (`check:<source>:<checkId>`): once its line has left the card unanswered (the
  // move undone, All done, the expedition ended), the open table goes with it, so the check's next card opens on its
  // Enter roll… again (WY1b's first state; #1086's review, finding 1). Set while rendering, as React's docs adjust state
  // when other state changes (no effect).
  if (rollingKey !== null && !card.some((l) => l.key === rollingKey)) setRollingKey(null);
  // SC-5-1 (ruled B, 2026-11-03): the night check a move into a new day already put on the card before the camp.
  const [nightAsked, setNightAsked] = useSticky<NightAsked | null>(sticky('nightAsked'), null);
  // Message… from a hit (M5 gate B3): the result's words go into a new message, editable.
  const messaging = useMessaging();
  const [recorded, setRecorded] = useSticky<Map<string, string>>(sticky('recorded'), new Map());
  const [rollFor, setRollFor] = useState<CardLine | null>(null);
  const [recharging, setRecharging] = useState<{ line: CardLine; item: RechargeItem } | null>(null);
  const [ownReminders, setReminders] = useState<Reminder[] | null>([]);
  const readReminders = sliceTime ? sliceTime.reminders : ownReminders;
  const reminders = useMemo(() => readReminders?.map((r) => withPackTable(r, setting)) ?? null, [readReminders, setting]);
  const [rechargeItems, setRechargeItems] = useState<RechargeItem[]>([]);
  // Encounter tables, full screen (M5b step g3, B2): which opened them (a hit, or Explore's row), and the GM's pins
  // for this session (null until read).
  const openTimers = useTimersDoor();
  const [tablesOpen, setTablesOpen] = useState(false);
  const [pins, setPins] = useState<TablePin[] | null>(null);
  // Everyone's lit lights (M5 step 7), named with their characters: they burn on the clock (the database burns them
  // out as it moves); the engine says which warn or burn out on an advance.
  const [ownLights, setLights] = useState<PartyLight[] | null>([]);
  const lights = sliceTime ? sliceTime.lights : ownLights;
  // The party's groups in play (DG14): with a split, each group gets its own wandering checks on the same schedule.
  const [groupNumbers, setGroupNumbers] = useState<number[]>([1]);
  // Statuses and rest (M5 step 9): the statuses on now (their timers on the hour track), who
  // is in play (names, and a player's own characters for Rest this turn), and everyone's rest choices.
  // On the store (perf P3a) it reads again with each answer, not with the log.
  // The GM's own Scene (ST3c, #1203): from his Scene's slice, with the secret timers; null until its first answer.
  const statusStored = onStore ? storeTime : gmOnStore ? (gmTime && gmPlace ? { ...gmTime, secrets: gmPlace.statusSecrets } : null) : undefined;
  // On it, a command of the Scene's own reads the slice again (`version`, below), and the book reads with its answer;
  // the campaign's settings it reads with the log (#1692).
  const { book: statusBook } = useStatusBook(db, user, campaign.id, onStore ? version : gmOnStore ? 0 : logVersion + version, statusStored);
  const [ownMarchers, setMarchers] = useState<Marcher[]>([]);
  const marchers = sliceTime ? sliceTime.marchers : ownMarchers;
  const [ownRests, setRests] = useState<CharacterRest[]>([]);
  const rests = sliceTime ? sliceTime.rests : ownRests;
  // The rest (SB11): which group each character is in (one flow per group).
  const [ownMembers, setMembers] = useState<GroupOf | null>(null);
  const members = sliceTime ? sliceTime.members : ownMembers;
  // The GM's answer to a rest as a sheet: the "!" item's Answer (S8b) and ⋯ Rest open it.
  const [restSheet, setRestSheet] = useState(false);
  /** The GM's Rest sheet (97-G98; #1805): how long, before anything starts. `start`: the length a suggestion asks for. */
  const [restLengths, setRestLengths] = useState<{ start: RestLength | null } | null>(null);
  // The GM's rest notices closed on this device (97-G39).
  const [restNoticesClosed, setRestNoticesClosed] = useSticky<string[]>(sticky('restNoticesClosed'), []);
  // Whether "Waiting for you" holds what waits (the GM's place page, or one loading).
  const panelOn = useWaitingPanelOn();
  const busy = useRef(false);
  /** The reveals an encounter's end took back, by the encounter: the Undo that brings it back shows them again. */
  const takenAtEnd = useRef(new Map<string, readonly CheckReveal[]>());
  /** How many Undos that show words again are on their way (`whileShowing`). */
  const showingAgain = useRef(0);
  /** End expedition is under way, from its tap to its last take-back (`endNow`): no Undo shows words again meanwhile. */
  const ending = useRef(false);
  // Today's weather (M5b; ruled 2026-10-30, D1, S2-1, A8–A12): the players' card, folding away (the Weather fact keeps it, S15);
  // the GM's is the Weather fact and its sheet (S10, T6), opened by the fact or by "Weather: to roll" in Waiting for you.
  // The GM's own Scene (ST3c, #1203): the scene, the weather and its people from his Scene's slice, once per answer.
  const gmWeather = useMemo(() => (gmTime && gmPlace ? { scene: gmTime.scene, weather: gmTime.weather, people: gmPlace.weatherPeople, skies: gmTime.skies } : null), [gmTime, gmPlace]);
  // The GM's page stands in a town, on an expedition too (#2276): no turn, no step of the clock and no downtime there. The
  // page says it; while it is still being read, the GM's Scene's slice does.
  const townsHere = gmValue?.town?.here;
  const onTownPage = !!page && (page.exploring?.settlement ?? (page.stands && !!townsHere && (page.group === null ? townsHere.size > 0 : townsHere.has(page.group))));
  // A town's page has the day's weather there (#2421, #2246). A player enters it whose character of now is in a town (not
  // another of theirs who stayed in one); one whose group stands in one on an expedition reads it. The town's page says it
  // too (`claimTown`): for the GM's view as a player, and where the page is another of the player's characters'.
  const [townInPage, setTownInPage] = useState<WeatherInTown>(false);
  const playsNow = useContext(OwnCharacterContext)?.id;
  const ownTown: WeatherInTown = playsNow !== undefined && fromStore.value?.town.here.has(playsNow) ? true : storeTime?.scene.expedition && fromStore.value?.townsHere.size ? 'reads' : false;
  const weather = useWeather(db, user, campaign.id, gmOnStore ? 0 : version, onStore ? storeTime : gmOnStore ? gmWeather : undefined, gm ? onTownPage : ownTown === true || townInPage === true || ownTown || townInPage);
  const weatherFold = useWeatherFold(weather.view);
  const [weatherOpen, setWeatherOpen] = useState(false);
  // K18d: the find card for the player's own active character, last in the slot (p45-3, p45-23). None in the GM's
  // view of a player's Scene (⚑ F5's lean, as on the Pack).
  const findsFor = gm || compact || !tableView || player !== undefined ? null : (marchers.find((m) => m.kind === 'pc' && m.ownerUserId === user.id)?.id ?? null);
  const findCard = useSceneFinds({ db, user, campaignId: campaign.id, characterId: findsFor, onOpenPack });
  // The encounter results the GM revealed (sf-7b; EN5): the words alone, a card each in the slot until "Got it" puts it
  // away on this device (sf-23); read only while the players' slot is drawn.
  const revealed = useRevealedWords(db, campaign.id, !gm && !compact && !!tableView && scene !== null && scene !== 'error', logVersion + version, storeTime?.revealed);
  const revealedGotIt = (id: string) => {
    revealed.gotIt(id);
    // The button goes with its card: focus moves to the next revealed card's "Got it", if one stands and the player
    // hasn't moved on elsewhere meanwhile.
    setTimeout(() => {
      const active = document.activeElement;
      if (active && active !== document.body) return;
      document.querySelector<HTMLElement>('.prompt-slot [data-prompt-id^="reveal-"] .call-card__got-it')?.focus();
    }, 0);
  };

  const underWay = scene !== null && scene !== 'error' && scene.expedition !== null;
  // The groups' open nights (SB26, #1805): on the compact strip too, whose Next turn waits for them.
  const { nights, put: putNight } = useGroupNights(db, campaign.id, gm && underWay);
  const expeditionId = scene !== null && scene !== 'error' ? (scene.expedition?.id ?? null) : null;
  const startPlace = startPlaceOf && startPlaceOf.trip === expeditionId ? startPlaceOf.place : null;
  // Starts empty on each mount (no expedition shown yet) and as a kept tab shows (useTabRef), so one already in play when
  // the strip is drawn or shown again counts.
  const shownExpeditionRef = useTabRef<string | null>(null);
  useEffect(() => {
    const before = shownExpeditionRef.current;
    shownExpeditionRef.current = expeditionId;
    // An expedition in play after none was shown, not merely still shown as End expedition is sent.
    if (!endedLines || before !== null || expeditionId === null) return;
    const last = stepsNow.current.at(-1);
    if (last) keepSteps([...stepsNow.current.slice(0, -1), { ...last, lines: endedLines.lines }]);
    setEndedQuiet(false);
    setEndedLines(null);
  }, [expeditionId, endedLines, keepSteps, setEndedQuiet, setEndedLines, shownExpeditionRef]);
  // Set start time › (B13, ruled 2026-11-01, A): whether the clock has moved, for the GM's quiet Set start time ›. The
  // GM's full strip reads the log's facts from his Scene's slice (ST3a, #1200); null until both are read.
  const sceneClock = scene && scene !== 'error' ? scene.clock : null;
  const clockWentBack = gm && !compact && cameTo !== null && sceneClock !== null && sceneClock.seconds < cameTo;
  useEffect(() => {
    if (!clockWentBack) return;
    let live = true;
    // Read as it stands: a slice still answering from before the step never takes the step's lines.
    void loadClockNow(db, campaign.id).then((at) => {
      if (!live || at === null || at >= cameTo) return;
      takeStepOff(at);
    });
    return () => {
      live = false;
    };
  }, [db, campaign.id, clockWentBack, cameTo, takeStepOff, logVersion]);
  const clockMoved = gm && !compact && sceneClock && settings && gmValue ? clockMovedOf(sceneClock.seconds, campaignUnits(settings, setting?.rulesSets ?? []), gmValue.clockMoves) : null;
  // The place's own check standing in (dec-7 piece 3), the GM's: on the Scene and in the compact strip alike, so an
  // advance from either sets the mode's encounter checks aside there (review of a5e54923).
  const placeReadAnswered = useCallback((read: { chain: ChainEntry[]; switches: RuleSwitch[] } | null | 'unread', trip: string | null) => {
    // A failed read keeps the strip's last good chain (S7), so a blip doesn't swap the place's steps for the mode's.
    setPlaceChain((last) => chainAfterRead(last, read));
    setPlaceRead(trip ? { expedition: trip, ok: read !== 'unread' } : null);
    const found = read === 'unread' ? null : read;
    setPlaceCheckRead(found ? { chain: found.chain, switches: found.switches } : null);
    // Resting off stays off through a failed read, so no rest falls due by a blip (#1684).
    if (read !== 'unread') setRestingOff(found !== null && !regionAllows(found.chain, found.switches, 'resting').on);
  }, []);
  // The compact strip keeps its own read.
  useEffect(() => {
    if (!gm || gmOnStore) return;
    let current = true;
    void (expeditionId ? readPlaceRulesNow(db, campaign.id, expeditionId) : Promise.resolve(null)).then((read) => current && placeReadAnswered(read, expeditionId));
    return () => {
      current = false;
    };
  }, [db, gm, gmOnStore, campaign.id, expeditionId, placeReadAnswered, logVersion, version]);
  // On the GM's Scene's slice (ST3b, #1202): where the first group stands and the switches come from the slice; the
  // place's chain stays a read of the setting rules (pa-9), made again only when the place changes or the setting rules
  // are read afresh (a pack's change), not on every change.
  const placeHere = gmCard?.placeHere ?? null;
  const placeEntry = expeditionId && placeHere?.expeditionId === expeditionId ? placeHere.entry : null;
  const placePack = placeEntry?.packId ?? null;
  const placePackEntry = placeEntry?.entryId ?? null;
  const placeKey = placePack && placePackEntry ? `${placePack}/${placePackEntry}` : null;
  const [gmChain, setGmChain] = useState<{ key: string; chain: ChainEntry[] | null } | null>(null);
  // A chain that could not be read is read again on this Scene's next command or tap that asks (Make camp's, B18).
  const chainRetry = gmChain?.key === placeKey && gmChain.chain === null ? version : 0;
  useEffect(() => {
    if (!gmOnStore || !placePack || !placePackEntry) return;
    let current = true;
    void loadPlaceChain(db, placePack, placePackEntry).then((chain) => current && setGmChain({ key: `${placePack}/${placePackEntry}`, chain }));
    return () => {
      current = false;
    };
  }, [db, gmOnStore, placePack, placePackEntry, setting, chainRetry]);
  const gmChainNow = gmChain && gmChain.key === placeKey ? gmChain.chain : undefined;
  // Set while rendering, as React's docs adjust state when other state changes (no effect): each new answer, expedition
  // or chain is applied once. The chain of this place not read yet: the last answer stands until it is.
  const ruleSwitchesNow = gmCard?.ruleSwitches ?? null;
  const [placeSeen, setPlaceSeen] = useState<{ switches: RuleSwitch[]; trip: string | null; key: string | null; chain: ChainEntry[] | null | undefined } | null>(null);
  if (gmOnStore && ruleSwitchesNow && (placeSeen?.switches !== ruleSwitchesNow || placeSeen.trip !== expeditionId || placeSeen.key !== placeKey || placeSeen.chain !== gmChainNow)) {
    setPlaceSeen({ switches: ruleSwitchesNow, trip: expeditionId, key: placeKey, chain: gmChainNow });
    if (!expeditionId || !placeKey) placeReadAnswered(null, expeditionId);
    else if (gmChainNow !== undefined) placeReadAnswered(gmChainNow ? { chain: gmChainNow, switches: ruleSwitchesNow } : 'unread', expeditionId);
  }
  // Where? (DG1), the GM's alone: recent places between expeditions, and where the one under way started; and fno-1,
  // whether the party stands in a settlement between expeditions (the town's last places; unreadable reads as not in
  // one). From the GM's Scene's slice (ST3c, #1203), with the recharging items and the groups in play: set while
  // rendering, as React's docs adjust state when other state changes (no effect). Each answer, and each change of
  // expedition, is applied once; Start's tap sets where it started at once meanwhile. Where it started and the region
  // are taken only from an answer that read this expedition as under way (an older answer would read none).
  const [placeSliceSeen, setPlaceSliceSeen] = useState<{ place: GmPlace; trip: string | null } | null>(null);
  if (gmOnStore && gmPlace && (placeSliceSeen?.place !== gmPlace || placeSliceSeen.trip !== expeditionId)) {
    setPlaceSliceSeen({ place: gmPlace, trip: expeditionId });
    const thisTrip = expeditionId !== null && gmPlace.trip === expeditionId;
    if (thisTrip) setStartPlaceOf({ trip: expeditionId, place: gmPlace.startPlace });
    if (!expeditionId) {
      setRecentRows(gmPlace.recentRows);
    }
    setRegionNow(thisTrip ? gmPlace.regionNow : null);
    setRechargeItems(gmPlace.recharging);
    if (gmPlace.time) setGroupNumbers(groupsOf(gmPlace.time.members, gmPlace.time.marchers.map((m) => m.id)).map((g) => g.number));
  }
  // Point to point (p2p-6; plan scene-point-to-point B8's Departures 3 and 5, brought to the screen by B7): one step is
  // one unit of the ways leaving the party's place (`stepUnitHere`), read with the GM's Move on read; a turn until it
  // lands, where the ways give none or disagree, and on a player's device (which reads no route).
  const pointToPointNow = scene !== null && scene !== 'error' && isPointToPoint(scene.expedition?.mode);
  // From the GM's Scene's slice (ST3c, #1203): Move on's campaign rows (the visits, their places, the way states) come
  // with each answer; the read runs again only when they change (or the setting rules are read afresh), its pack reads
  // its own (pa-9). Each read is stamped with the expedition and the rows it answers: until the newest has landed (on
  // start, after a Move on) the band's step holds, as st-11's hold does, so no tap steps by an old unit. After a command
  // of this Scene's own (each raise of `version`), it holds too until the slice has answered a read sent after it.
  const moveOnFrom = gmPlace?.moveOnFrom ?? null;
  const moveOnKey = useMemo(() => (moveOnFrom ? JSON.stringify([moveOnFrom.visits.map((v) => [v.id, v.place_id]), moveOnFrom.wayStates]) : null), [moveOnFrom]);
  const [moveOnRows, setMoveOnRows] = useState<{ key: string; from: MoveOnFrom } | null>(null);
  if (moveOnFrom && moveOnKey !== null && moveOnRows?.key !== moveOnKey) setMoveOnRows({ key: moveOnKey, from: moveOnFrom });
  const [unitRead, setUnitRead] = useState<{ expeditionId: string; unit: string | undefined; key: string } | null>(null);
  useEffect(() => {
    if (!gmOnStore || !expeditionId || !pointToPointNow || !moveOnRows) return;
    let current = true;
    const { key, from } = moveOnRows;
    void loadMoveOn(db, campaign.id, expeditionId, from).then((read) => current && setUnitRead({ expeditionId, unit: read ? stepUnitHere(read) : undefined, key }));
    return () => {
      current = false;
    };
  }, [db, gmOnStore, campaign.id, expeditionId, pointToPointNow, moveOnRows, setting]);
  const [stepMark, setStepMark] = useState<{ version: number; after: number }>({ version: 0, after: 0 });
  if (gmOnStore && stepMark.version !== version) setStepMark({ version, after: gmSceneReads(db, user.id, campaign.id).sent });
  const unitHeld = gmOnStore && pointToPointNow && (!(unitRead?.expeditionId === expeditionId && unitRead.key === moveOnRows?.key) || gmAnswered <= stepMark.after);
  // C5's "N waiting, Players ›" line went with the band (st-1, plan dec-9-the-whole-scene S1): the Players tab says it.
  // The top-row Procedure button went at the M5 gate (B5, B14): the procedure opens from the strip's mode and turn.
  // The compact strip between expeditions shows nothing, so it reads nothing more than the scene.
  const idle = compact && !underWay;
  // On the players' store or the GM's Scene's slice (ST3c, #1203), these come with each answer: no read of their own.
  const ownReads = !idle && !onStore && !gmOnStore;
  useEffect(() => {
    if (!ownReads) return;
    let current = true;
    void loadReminders(db, campaign.id).then((found) => current && setReminders(found));
    return () => {
      current = false;
    };
  }, [db, ownReads, campaign.id, logVersion, version]);
  useEffect(() => {
    if (!ownReads) return;
    let current = true;
    void loadPartyLights(db, campaign.id).then((found) => current && setLights(found));
    return () => {
      current = false;
    };
  }, [db, ownReads, campaign.id, logVersion, version]);
  useEffect(() => {
    if (!ownReads) return;
    let current = true;
    void Promise.all([loadGroupMembers(db, campaign.id), loadMarchers(db, campaign.id)]).then(([members, marchers]) => {
      if (!current || !members || !marchers) return;
      setMembers(members);
      if (gm) setGroupNumbers(groupsOf(members, marchers.map((m) => m.id)).map((g) => g.number));
    });
    return () => {
      current = false;
    };
  }, [db, gm, ownReads, campaign.id, logVersion, version]);
  useEffect(() => {
    if (!ownReads) return;
    let current = true;
    void Promise.all([loadMarchers(db, campaign.id), loadRests(db, campaign.id)]).then(([found, chosen]) => {
      if (!current) return;
      if (found) setMarchers(found);
      if (chosen) setRests(chosen);
    });
    return () => {
      current = false;
    };
  }, [db, ownReads, campaign.id, logVersion, version]);
  useEffect(() => {
    if (!gm || idle || gmOnStore) return;
    let current = true;
    void loadRecharging(db, campaign.id).then((found) => current && setRechargeItems(found));
    return () => {
      current = false;
    };
  }, [db, gm, idle, gmOnStore, campaign.id, logVersion, version]);
  // The pins: from the GM's Scene's slice (ST3b, #1202), below.
  // Encounter waiting (M5b step 2, D11): the cards queued by hits on this expedition, newest first (the GM's alone).
  const [readWaiting, setWaiting] = useState<EncounterCard[] | null>([]);
  const waiting = useMemo(() => readWaiting?.map((card) => ({ ...card, hit: withPackTable(card.hit, setting) })) ?? null, [readWaiting, setting]);
  // The cards made at a place (EN5, encounter.meet), drawn after the hits' cards.
  const [metCards, setMetCards] = useState<MetCard[] | null>([]);
  // The cards: from the GM's Scene's slice (ST3b, #1202), below.
  // The reveals that stand (sf-4, A1's check_reveals, the GM's alone): which encounter card's "Reveal…" is the pressed
  // "Revealed", and the words its line quotes. Matched to a card by its hit, so a reveal from another expedition is
  // never one of this expedition's cards.
  const [reveals, setReveals] = useState<CheckReveal[]>([]);
  // The card's parts from the GM's Scene's slice (ST3b, #1202): the pins, and during an expedition the
  // cards waiting on it (the expedition under way, the one the band shows) and the reveals that stand. Set
  // while rendering, as React's docs adjust state when other state changes (no effect): each answer, and each change of
  // expedition, is applied once; a tap here sets them at once meanwhile, as before.
  const [cardSeen, setCardSeen] = useState<{ card: GmCard; trip: string | null } | null>(null);
  if (gm && !compact && gmCard && (cardSeen?.card !== gmCard || cardSeen.trip !== expeditionId)) {
    setCardSeen({ card: gmCard, trip: expeditionId });
    setPins(gmCard.tablePins);
    // One with characters picked (a town's, #2278) waits until the GM ends it, between expeditions and on one.
    const waitsNow = (c: WaitingCard) => !!c.encounter.who || (expeditionId !== null && c.encounter.expeditionId === expeditionId);
    setWaiting(gmCard.waiting.filter(waitsNow));
    setMetCards(gmCard.met.filter(waitsNow));
    setReveals(gmCard.checkReveals);
    if (expeditionId) {
      setWaitingRead({ expedition: expeditionId, ok: true });
    }
  }
  const revealOf = (card: EncounterCard): CheckReveal | null => reveals.find((r) => r.checkResultId === card.hit.id && !r.takenBack) ?? null;
  // Camp (M5b step 4, D20): the camps Next day hasn't applied yet; it applies them with the move (the GM's). With the
  // travel rows they also say which groups forced the march today and are in camp tonight: their rest is due in camp's
  // Sleep step (ruled 2026-11-03, SC-4-3 A). Everyone reads them (a player: their own group's, row-level security).
  const [ownOpenCamps, setOpenCamps] = useState<Awaited<ReturnType<typeof loadOpenCamps>>>([]);
  const [ownTravelRows, setTravelRows] = useState<Awaited<ReturnType<typeof loadTravelGroups>>>(null);
  // On the store (perf P3a): the expedition's camps not applied yet, picked once per answer.
  // The GM's own Scene: the same from his Scene's slice (ST3c, #1203).
  const storeCamps = sliceTime?.camps;
  const storeOpenCamps = useMemo(() => (storeCamps ? openCampsIn(storeCamps) : null), [storeCamps]);
  const openCamps = storeOpenCamps ?? ownOpenCamps;
  const travelRows = sliceTime ? sliceTime.travel : ownTravelRows;
  useEffect(() => {
    if (!expeditionId || onStore || gmOnStore) return;
    let current = true;
    void Promise.all([loadOpenCamps(db, campaign.id, expeditionId), loadTravelGroups(db, campaign.id, expeditionId)]).then(([camps, rows]) => {
      if (!current) return;
      setOpenCamps(camps);
      setTravelRows(rows);
    });
    return () => {
      current = false;
    };
  }, [db, campaign.id, expeditionId, onStore, gmOnStore, logVersion, version]);
  // A row's one-line description at every level (B2): its note, or the stat block's description it names.
  // A block's description may be another pack's than the table's: its links are labels here (#2071).
  const statBlockLines = useMemo(() => {
    const map = new Map<string, string>();
    for (const e of setting?.all ?? []) {
      const said = e.kind === 'statBlock' ? (e.data as Record<string, unknown>).description : undefined;
      if (typeof said === 'string' && said.trim()) map.set(e.packEntryId, plainLinks(said.trim()));
    }
    return map;
  }, [setting]);
  const describeRow = (row: TableRow) => row.note ?? (row.statBlockId ? (statBlockLines.get(row.statBlockId) ?? null) : null);
  // The rows whose encounter is resolved (#2368), read by a table's pop-up as it opens, never by the page.
  const loadResolved = async () => (await loadResolvedRows(db, campaign.id))?.map((row) => withPackTable(row, setting)) ?? null;
  // Start's stat block references (read-only): the stat block's name and one-line description, and the whole block
  // laid out as its pack says (pf-13), with its source line (December 5c; the GM's alone: this console is the GM's).
  const statBlockRef = (id: string) => {
    const entry = entryByRef(setting?.all, 'statBlock', id);
    if (!entry) return null;
    // A name by id of any kind (a source's class), a renamed entry by its old id (arch2-7; KG-8): its own kind word
    // ('any'), as placeLinesAtHand.ts names one.
    const entryName = (ref: string) => ofKindByRef(setting?.all, 'any', ref)?.name;
    const pack = setting?.packs.find((p) => p.packId === entry.packId);
    return {
      name: entry.name,
      description: statBlockLines.get(id) ?? null,
      // The pack's short name (G-293): the other side's name on the encounter's answers (enc-16).
      shortName: shortNameOf(entry.data),
      full: { shown: layOutStatBlock(entry.data, pack?.statBlockLayout ?? null, entryName), source: sourceLine(entry.data.source, pack?.shortName ?? '', entryName, undefined, pack?.sourceTitles ?? {}) },
    };
  };
  // A card made at a place (EN5): each piece met as its Detail row, and as the other side's name reads it.
  const atHandRead = useMemo(() => (setting ? { packs: setting.packs, entries: setting.all, ownEntries: setting.ownEntries } : null), [setting]);
  const metPartsOf = (card: MetCard) => (atHandRead ? metCardParts(card.encounter.pieces ?? [], atHandRead) : { details: [], others: [] });
  const tables = useMemo(() => {
    const map = new Map<string, ReadTable>();
    // Only the tables in play: one an option or the campaign's allowed state switches off is offered nowhere (US 24, #322).
    for (const e of entriesInPlay(setting?.all ?? [])) {
      if (e.kind !== 'table') continue;
      const read = readTable(e.packEntryId, e.name, e.data, e.packId);
      if (read) map.set(e.packEntryId, read);
    }
    // A row's stat block and next table may be in another attached pack (December 5a): resolved once, here.
    return withRowLinks(map, { packs: setting?.packs ?? [], entries: setting?.all ?? [] });
  }, [setting]);
  // The reader of a link's book entry over this person's setting (pw-5), for the Light pop-up's rule (pp-15): the
  // setting already read here, so no second load.
  const settingLinks = useMemo(() => (setting ? linkDetailsOf({ packs: setting.packs, entries: setting.all, ownEntries: setting.ownEntries, gm: isGm(user, campaign.id) }) : null), [setting, user, campaign.id]);
  // The place's check, named by p2p-18 (B9): its own name, else its table's, else "Encounter check"; never its id.
  const placeCheck: PlaceCheck | null = useMemo(
    () => (placeCheckRead ? placeCheckOf(placeCheckRead.chain, placeCheckRead.switches, (id) => tables.get(id)?.name ?? null) : null),
    [placeCheckRead, tables],
  );
  // A place whose "none" is in force (G-27, dg-2): nothing comes due here (a move INTO such a place asks for no check,
  // dg-4: Move on reads that from the far end, `intoNoneOf`).
  const noneHere = placeCheck?.inForce === true && placeCheck.none;

  useEffect(() => {
    if (onStore || gmOnStore) return;
    let current = true;
    const begun = (readsBegun.current += 1);
    const land = (found: SceneState | 'error') => {
      if (!current) return;
      setOwnScene(found);
      setSceneBegun(begun);
    };
    loadScene(db, campaign.id).then(
      (found) => land(found ?? 'error'),
      () => land('error'),
    );
    return () => {
      current = false;
    };
  }, [db, campaign.id, onStore, gmOnStore, logVersion, version]);
  // A command of this device made outside the Scene's own taps (the travel card's Move…, a light, a status) reads the
  // slice at once too (ST3c, #1203), as the Scene's own reads did on its answer, not only at the tick's settle. One of
  // the Scene's own raises `version` in the same draw (runAnswered), so the two make one read.
  const [ownWrites, setOwnWrites] = useState(0);
  useEffect(() => (gmOnStore ? onOwnWrite(() => setOwnWrites((n) => n + 1)) : undefined), [gmOnStore]);
  useEffect(() => {
    if (gmOnStore && version + ownWrites > 0) retryGmScene();
  }, [gmOnStore, version, ownWrites, retryGmScene]);
  // The campaign's settings stay outside the store (pa-9); on it they read again with each of its answers, not the log.
  // On the GM's own Scene, only when they change (#2304), taken once per read: a tap here sets them at once meanwhile.
  const gmSettings = useGmSettings(db, campaign.id, gmOnStore);
  const [settingsSeen, setSettingsSeen] = useState<typeof gmSettings>(null);
  if (gmSettings && settingsSeen !== gmSettings) {
    setSettingsSeen(gmSettings);
    setSettings(gmSettings.value);
  }
  const settingsKey = onStore ? storeTime : logVersion;
  useEffect(() => {
    if (gmOnStore || settingsKey === null) return;
    let current = true;
    void loadCampaignSettings(db, campaign.id).then((found) => current && setSettings(found));
    return () => {
      current = false;
    };
  }, [db, campaign.id, gmOnStore, settingsKey]);
  useEffect(() => {
    if (onStore || gmOnStore) return;
    let current = true;
    void loadTownSwitches(db, campaign.id).then((found) => current && setOwnSwitches(found));
    return () => {
      current = false;
    };
  }, [db, campaign.id, onStore, gmOnStore, logVersion, version]);
  const [rulesAsked, setRulesAsked] = useState(0);
  useEffect(() => {
    let current = true;
    void loadCampaignSetting(db, user.id, campaign.id).then((found) => current && setSetting(found));
    return () => {
      current = false;
    };
  }, [db, user.id, campaign.id, logVersion, rulesAsked]);

  // The GM's place page reads whether a session runs (Start or Resume session is the accent while none does, st-2);
  // said before the early returns below.
  const sceneRead = scene !== null && scene !== 'error' ? scene : null;
  // The band's taps are ignored while it holds (each tap checks it): st-11, until a read shows the expedition or began
  // after Start's command.
  // On the GM's Scene's slice (ST3a), the reads are the store's: the newest of his Scene's that answered.
  const shownBegun = gmOnStore ? gmSceneReads(db, user.id, campaign.id).answered : sceneBegun;
  const bandHeld = heldUntil !== null && sceneRead !== null && !sceneRead.expedition && shownBegun <= heldUntil;
  useStripPaused(gm && !compact && !!sceneRead && !sceneRead.session);
  // DC4 (#887; pst-2, 80-C2): the time the heading shows (the GM's clock slice, the advance shown at once) and the time
  // the rest of the Scene was read at. While they differ, what the move brings (the light, the rest) waits for the
  // Scene's own read after the answer: after a second its facts get the waiting tag, until that read lands (or the
  // time goes back).
  const sliceClock = clockOnStore && gmClock.status === 'read' ? (gmClock.value?.clock ?? null) : null;
  const sceneClockNow = sceneRead?.clock ?? null;
  const shownSeconds = sliceClock?.seconds ?? null;
  const sceneSeconds = sceneClockNow?.seconds ?? null;
  // A Scene read of a newer clock than the slice's (a move the slice has not heard of yet: a refusal's "the latest", a
  // tick still settling) reads the slice again, once for each such version; a tap shown at once stays on it meanwhile.
  const sliceBehind = sliceClock !== null && sceneClockNow !== null && sceneClockNow.version > sliceClock.version ? sceneClockNow.version : null;
  const retryClock = gmClock.retry;
  useEffect(() => {
    if (sliceBehind !== null) retryClock();
  }, [sliceBehind, retryClock]);
  const following = shownSeconds !== null && sceneSeconds !== null && shownSeconds !== sceneSeconds;
  // Which pair of times has waited a second (a new pair starts its own second).
  const followingPair = following ? `${shownSeconds}|${sceneSeconds}` : null;
  const [latePair, setLatePair] = useState<string | null>(null);
  useEffect(() => {
    if (followingPair === null) return;
    const timer = setTimeout(() => setLatePair(followingPair), WAITING_AFTER);
    return () => clearTimeout(timer);
  }, [followingPair]);
  const followingLate = followingPair !== null && latePair === followingPair;

  // The compact strip stays out of the way until there's an expedition to show (and quietly, if the time can't load:
  // Scene says so).
  if (compact && (scene === null || scene === 'error' || !scene.expedition || !gm)) return null;
  if (scene === null)
    return (
      <>
        <section className="time-strip" aria-label="Time">
          <SkeletonRows rows={2} label="Loading the time" />
        </section>
        {tableView?.body()}
      </>
    );
  if (scene === 'error') {
    return (
      <section className="time-strip" aria-label="Time">
        <p className="form-error" role="alert">
          Couldn't load the time. Check your connection and try again.
        </p>
        {/* On the store (perf P3a), Try again reads the store again. */}
        <button
          type="button"
          className="button-secondary"
          onClick={() => {
            setVersion((v) => v + 1);
            fromStore.retry();
          }}
        >
          Try again
        </button>
        {/* B18: the marching order and the place still show when only the time can't load. */}
        {tableView?.body()}
      </section>
    );
  }

  const rulesSets = setting?.rulesSets ?? [];
  const units = campaignUnits(settings, rulesSets);
  const exploration = readExploration(rulesSets);
  const choices = setting ? settledChoices(setting) : {};
  const dawnAt = dawnAndDusk(settings, readBetweenAdventures(rulesSets, choices).time, units);
  // Only a campaign with weather rules has a Weather tile (#2357).
  const weatherRules = hasWeatherRules(rulesSets, choices);
  const { clock, session, expedition, seasonNotNow: seasonDeclined, played = false, campaignMode = 'downtime', lastMode = null } = scene;
  const firstScene = gm && neverSetOut({ expedition, campaignMode, lastMode });
  // Between expeditions (dt-2, M5b step 6a): in Adventure ("in town": End expedition leaves the party there, and End
  // downtime comes back to it), or in Downtime (Start downtime).
  // The town's top (S5, T4) and downtime's (T5): decided in one place each (sceneTop.ts).
  const inTown = showsTownTop({ expedition, campaignMode });
  const inDowntime = showsDowntimeTop({ expedition, campaignMode });
  // B7's fold (M5 gate) is gone: st-2 (page 16, T3b, T9b) keeps a paused Scene as it was left, for the GM (S9) and
  // for players (S15).
  const sessionNow = sessionStateOf({ session, played });
  const now = clock?.seconds ?? 0;
  // The calendar (ruled 2026-10-29): the campaign's Calendar start, else the pack's defaultStart (months from 1);
  // until one is known the strip reads "Day N", and the GM gets a quiet Set date ›.
  const months = monthsOf(setting?.calendar ?? null);
  const startSaid = calendarStartOf(settings?.calendarStart) ?? calendarStartOf(setting?.calendar?.defaultStart);
  const start = startIndex(months, startSaid);
  const date = start ? dateOnClock(months, start, now, 0, units) : null;
  const seasonName = (season: string) => exploration.seasons.find((s) => s.id === season)?.name ?? season;
  const unitHere = expedition && unitRead?.expeditionId === expedition.id ? unitRead.unit : undefined;
  const method: Mode | null = expedition ? (modeById(exploration.modes, expedition.mode) ?? modeById(FALLBACK_MODES, expedition.mode) ?? FALLBACK_MODES[0]!) : null;
  // How the party explores its place (SB1, #1655): the first group's, as the clock, the rest and the weather are one for
  // everyone. The database's word for it comes with the Scene's slice; else the place's own chain (the GM's), else the
  // method. The rest and camp rules are that way's (`exploredAs`); the step stays the method's.
  const way = method && wayOfExploring({ chain: placeChain, known: firstWay(sliceTime?.exploring), method });
  // The weather, the dark and the players' tiles ask too whether the place is outdoors (#2438).
  const sky = way && skyOf({ chain: placeChain, known: firstWay(sliceTime?.skies), way });
  const mode: Mode | null = method && way && (isPointToPoint(method) ? pointToPoint(exploration.modes, unitHere, way) : exploredAs(method, way, chainAreaOf(placeChain), exploration.modes));
  // In town the current mode (its step is the main advance): the mode the last expedition ended in (dt-2: after End
  // expedition the party stays in that mode, a town's parts of the day). Start expedition stores its own (`startModeOf`).
  const pickedMode = departModeOf(exploration.modes, modeId, lastMode)!;
  const methods = methodsOf(exploration.modes);
  const weatherIn = weather.view.kind === 'in';
  // For the checks' weather modifiers: of the expedition's own weather. A town's changes no check here.
  const todayTags = weather.view.kind === 'in' && weather.view.expeditionId !== null ? (weather.view.weather?.tags ?? []) : undefined;
  /** The GM's "Which season?" from the weather card: outside an advance, today becomes the season's first day. */
  const askSeason = () => {
    waitingForSeason.current = { go: () => undefined, landsAt: now };
    setAsking('season');
  };

  /**
   * Runs a command once at a time (a second tap while one is saving does nothing); reloads after. `failed` words the
   * error toast from the command's own message (a tap that closed its pop-up names what wasn't saved).
   */
  async function act<I, T, O>(command: Command<I, T, O>, input: I, failed?: (message: string) => string): Promise<O | null> {
    const done = await actOn(command, input, failed);
    return done ? done.value : null;
  }

  /** `act`, with the row the command answers it changed (FX3-15): its toast's Undo takes back that change, on that row. */
  async function actOn<I, T, O>(command: Command<I, T, O>, input: I, failed?: (message: string) => string, context: { reason?: string } = {}): Promise<{ value: O; on: ChangeTarget | null } | null> {
    if (busy.current) return null;
    busy.current = true;
    return send(command, input, failed, context, () => {
      busy.current = false;
    });
  }

  /**
   * The save itself, whatever else is saving: `actOn` holds the taps while it runs (`landed` lets them go), and
   * `showAgain`, which no tap makes again, neither waits for a tap's save nor takes its turn from one of two saves.
   */
  async function send<I, T, O>(command: Command<I, T, O>, input: I, failed?: (message: string) => string, context: { reason?: string } = {}, landed?: () => void): Promise<{ value: O; on: ChangeTarget | null } | null> {
    // The answer reloads the screens and this Scene in one draw (#1194); only a command that never answered (refused
    // before it was sent, not logged, or a tap the queue gave up on at its limit) raises the counts here. `context`: a
    // GM ruling's reason (Give XP's Why, LU6), on the log line.
    const { value: result, answered } = await runAnswered((requestId) => runCommand(registry, db, user, command, input, { ...context, requestId }), () => setVersion((v) => v + 1));
    landed?.();
    if (!answered) {
      setVersion((v) => v + 1);
      logChanged();
    }
    if (!result.ok) {
      refusal.failed(failed ? failed(result.message) : AT_ONCE_ON_SCENE.has(command.name) ? wentBackWords(result) : result.message);
      return null;
    }
    return { value: result.value, on: result.target ?? null };
  }

  /**
   * Undoes this person's newest change of a kind on the row its command answered (#711, FX3-15; the same Undo as the
   * log): no row answered is nothing to undo, never a search of every row.
   */
  async function undoNewest(type: string, on: ChangeTarget | null, then?: () => void) {
    const notUndone = whyNotUndone(await undoAnswered((row) => undoLatest(registry, db, user, campaign.id, type, row), on));
    setVersion((v) => v + 1);
    logChanged();
    if (notUndone) show({ text: notUndone, error: true });
    else then?.();
  }

  // What runs on the clock besides the mode's procedure: the GM's reminders (a player reads only the public ones),
  // and for the GM the setting's remind hooks and the items that recharge on a timer.
  const perStep = mode ? stepSeconds(mode, units) : null;
  const hooks = gm
    ? hookSchedules(
        entriesInPlay(setting?.all ?? []).filter((e) => e.kind === 'hook').map((e) => e.data),
        { units, stepSeconds: perStep, startedAt: expedition?.startedAt ?? null, mode: expedition?.mode ?? null },
      )
    : { schedules: [], skipped: [] };
  const schedules = [...reminderSchedules(reminders ?? [], units), ...hooks.schedules, ...(gm ? rechargeSchedules(rechargeItems, units) : [])];
  const scheduleInfo = new Map(schedules.map((s) => [s.id, s.info]));

  // The engine's view of the expedition under way: the procedure runs from it, and nothing is written.
  // The table a hit rolls (engine ruling 3): the GM's pick, then the place's default (none until the current
  // location is built later in M5), then the terrain's, then the check's own. The season is the date's (or the
  // answer to "Which season?" just given).
  // Timed statuses (M5 step 9): on the hour track as effects ending (a secret one only on the GM's) and in a move's
  // "ran out" line. The database ends them as the clock moves.
  const nameOf = (id: string) => marchers.find((m) => m.id === id)?.name ?? 'someone';
  const liveStatuses = statusBook && statusBook !== 'error' ? statusBook.statuses : [];

  // Rest (SB11): the rule now of the way the place is explored (SB1), the pack's condition for Push on, the rule in the
  // pack's words, and one flow per group in play: due when its countdown runs out, or called from the GM's ⋯.
  const rest = expedition && mode ? restNow(mode, units, expedition.startedAt, now, perStep, way) : null;
  const restConditionFound = rest?.condition && statusBook && statusBook !== 'error' ? statusBook.conditions.find((c) => c.id === rest.condition) : undefined;
  const restCondition = (() => {
    const id = rest?.condition ?? null;
    if (!id) return null;
    return restConditionFound ?? { id, name: id.charAt(0).toUpperCase() + id.slice(1).replace(/-/g, ' '), icon: null, stacks: false, levels: null, defaultRounds: null, note: null };
  })();
  // A condition this person's setting lacks may be the GM's secret: a player's words leave it out, its id too.
  const restConditionName = (gm ? restCondition : restConditionFound)?.name ?? null;
  const restDay = way !== null && way !== 'dungeon';
  const groupsInPlay = members ? groupsOf(members, marchers.map((m) => m.id)) : [{ number: 1, ids: marchers.map((m) => m.id) }];
  // A group whose night is open sleeps through what the other groups do (SB26): no rest, no check and no plan of its own.
  const asleep: ReadonlySet<number> = new Set(nights.keys());
  const flows: RestFlow[] = expedition
    ? restFlowsNow({ mode, way, units, startedAt: expedition.startedAt, now, groups: groupsInPlay, rests, travel: travelRows?.values() ?? [], camps: (openCamps ?? []).map((c) => c.camp), restingOff, asleep })
    : [];
  const mineIds = marchers.filter((m) => m.ownerUserId === me).map((m) => m.id);
  const myFlows = gm ? flows : flows.filter((f) => f.members.some((id) => mineIds.includes(id)));
  const splitFlows = flows.length > 1;
  // The group whose page shows, and its open night (SB26, #1805). While it sleeps nothing moves it, and the tap says why.
  const nightGroup = page?.group ?? groupsInPlay[0]?.number ?? 1;
  const nightHere = expedition ? nights.get(nightGroup) : undefined;
  /** When a group's night ends, in words; null while none is known here. */
  const nightUntil = (group: number): string | null => {
    const night = nights.get(group);
    return night ? untilWords(night.endsAt, units) : null;
  };
  const sleepingAs = (g: { number: number }): Sleeping => ({ name: groupName(g.number), until: nightUntil(g.number) });
  /** Why the night holds what would move this page's group; none while it is awake. One condition for the inactive look and the refusal (#2466). */
  const nightHolds = nightHere ? NIGHT_WORDS.open : undefined;
  const sleepers = expedition ? groupsInPlay.filter((g) => nights.has(g.number)) : [];
  /** The end of the expedition is every group's: a night open on another page holds it too, or that group gets no morning. */
  const nightHoldsEnd = nightHolds ?? (sleepers.length > 0 ? NIGHT_WORDS.others(sleepers.map(sleepingAs)) : undefined);
  const refusedFor = (why: string | undefined): boolean => {
    if (why !== undefined) refusal.refuse(why);
    return why !== undefined;
  };
  const heldByNight = () => refusedFor(nightHolds);
  const endHeldByNight = () => refusedFor(nightHoldsEnd);
  /** A change still on its way holds what would act on what it brings; the tap says so. `saving`: any command, for a tap that sends one. */
  const heldBySave = (saving = false): boolean => {
    const held = bandHeld || (saving && (busy.current || showingAgain.current > 0));
    if (held) refusal.refuse(STILL_SAVING);
    return held;
  };
  const statusSecrets = statusBook && statusBook !== 'error' ? statusBook.secrets : new Map();
  // Where the party is (the first group's travel row, as ga-2's groundNow reads it): its terrain feeds the checks the
  // way the travel card's Move… does (gate walk, the night encounter, 2026-11-10). No row: no terrain. The route
  // waits on a ruling (⚑ 1 of the status file, 2026-11-10-fix-night-check-terrain-and-answered).
  const firstTravelRow = travelRows ? [...travelRows.values()].sort((a, b) => a.group - b.group)[0] : undefined;
  // The other regions' tables of the party's place (#2434): null while its pack entry is unread; none where it has no entry.
  const alsoRegionsNow = gmOnStore ? (placeKey === null ? [] : gmChainNow ? alsoTablesOf(gmChainNow[0]?.data) : null) : alsoTablesOf(placeCheckRead?.chain[0]?.data);
  /** A hit's tables, with the other regions' of a hit planned before the place was read; `regions`: what is still unknown. */
  const regionsOfHit = (plan: HitPlan): { candidates: TableCandidate[]; regions: EncounterNow['regions'] } => {
    if (!plan.regionsUnread) return { candidates: plan.candidates, regions: null };
    if (alsoRegionsNow) return { candidates: withAlsoRegions(plan.candidates, plan.regionTable, alsoRegionsNow), regions: null };
    return { candidates: plan.candidates, regions: gmChainNow === null ? 'unread' : 'reading' };
  };
  const running = (season: string | null = date?.season ?? null): Running | null =>
    expedition && mode
      ? {
          rules: exploration,
          mode,
          way: sky ?? undefined,
          units,
          hours: dawnAt,
          startedAt: expedition.startedAt,
          // B5: the hour track's rest mark counts from the last rest applied (the party's group, or the first).
          restFrom: flows[0]?.from,
          now,
          lights: lights ?? [],
          effects: statusEffects(liveStatuses, statusSecrets, nameOf),
          reminders: schedules,
          // Today's weather tags feed the checks' weather modifiers (07 checks' weatherTag).
          // Who is in play feeds the checks' modifiers keyed to the party (ex-2, ga-3).
          // The party's terrain feeds the checks' terrain odds, their terrain modifiers and the terrain's table (#619);
          // ⚑ 7 (#532): the region of the party's place, so its own encounter tables come first after a hit;
          // a place in two regions names the others' in the pack (#2434), read from it at each check.
          situation: {
            choices,
            season,
            placeTableId: null,
            region: regionNow ?? undefined,
            alsoRegionTables: alsoRegionsNow,
            terrainId: firstTravelRow?.terrainId ?? null,
            weatherTags: todayTags,
            switches: switches ?? SWITCHES_OFF,
            party: partyMembersOf(setting, marchers),
            // A place's own check standing in (pf-12b; off with the GM's toggle, rg-5); one rolled on each move is
            // never raised by the clock (Encounter check in ⋯ still rolls it by hand).
            // A place's "none" in force (G-27, dg-2) stands in too, and never comes due.
            locationCheck: placeCheck?.inForce && !placeCheck.none ? placeCheck.check : null,
            locationCheckOnMove: placeCheck?.inForce && !placeCheck.none ? placeCheck.eachMove : false,
            locationNone: noneHere,
            restingOff,
          },
        }
      : null;

  /**
   * Runs an advance that runs the procedure. The first one that needs the season while the calendar has no start
   * asks "Which season?" first (ruled 2026-10-29); Not now goes on without it, and isn't asked again on any GM device
   * until the next session (ruled 2026-10-30). The day the advance lands on (the day whose steps run) becomes the
   * chosen season's first day (ruled 2026-10-30).
   */
  function withSeason(plan: (engine: Running) => ProcedureSummary | null, title: string, step: StepAsked, sending?: () => void, after?: MoveRequest['after']): Promise<boolean> {
    // Resolves when the advance is done: true once the clock moved (Move on closes its sheet only then), false when it
    // was refused or held. While "Which season?" waits, it waits with it.
    return new Promise((resolve) => {
      const go = (season: string | null) => void advance(plan(running(season)!), title, step, sending, after).then(resolve);
      const engine = running();
      if (engine && months.length > 0 && !start && !seasonDeclined && seasonsOf(months).length > 0 && needsSeason(engine)) {
        waitingForSeason.current = { go, landsAt: plan(engine)?.to ?? now };
        setAsking('season');
        return;
      }
      go(date?.season ?? null);
    });
  }

  /**
   * One of the campaign's settings saved, the others kept (#1984): on a fresh read of them, as `changeCampaignSettings`
   * does, for this screen's own copy can be old, or a failed read. Through `actOn`, for the row its Undo takes back.
   */
  async function saveSetting(change: Record<string, Json>): Promise<{ on: ChangeTarget | null } | null> {
    if (busy.current) return null;
    busy.current = true;
    const kept = await loadCampaignSettings(db, campaign.id);
    busy.current = false;
    if (!kept) {
      refusal.failed(SETTINGS_UNREAD_WORDS);
      return null;
    }
    return actOn(updateCampaign, { campaignId: campaign.id, settings: { ...kept, ...change } as Json });
  }

  /** Calendar start, saved with the campaign's settings (logged; no toast: the date line shows it, Undo in the log, 92-7). */
  async function saveStart(next: CalendarStart): Promise<{ on: ChangeTarget | null } | null> {
    const saved = await saveSetting({ calendarStart: { month: next.month, day: next.day } });
    if (saved === null) return null;
    setSettings((s) => ({ ...(s ?? {}), calendarStart: { month: next.month, day: next.day } }));
    return { on: saved.on };
  }

  /** The first day's start time (B13): the setting and the unmoved clock in one logged change (no toast; Undo in the log). */
  async function saveStartTime(next: StartTime): Promise<{ on: ChangeTarget | null } | null> {
    if (!clock) return null;
    const saved = await actOn(setStartTime, { campaignId: campaign.id, start: next, clock, units });
    if (saved === null) return null;
    setSettings((s) => ({ ...(s ?? {}), startTime: { hour: next.hour, minute: next.minute } }));
    return { on: saved.on };
  }

  /**
   * Set the date's save (S10, T6): the date and the hour play starts, each saved as today (logged); the hour only when
   * it changed, or when none is saved yet (the sheet shows the default, 06:00, while the clock still stands at 00:00,
   * #873's review). No toast: the date line shows them, each with its Undo in the log (92-7; #1342).
   */
  async function saveDateSheet(next: { date: CalendarStart | null; time: StartTime | null }): Promise<boolean> {
    const was = startTimeOf(settings?.startTime);
    const time = next.time && (!was || next.time.hour !== was.hour || next.time.minute !== was.minute) ? next.time : null;
    // A date already said, by the campaign or its pack, comes back from a new campaign's card unchanged: it is not saved again (#2381).
    const date = next.date && (next.date.month !== startSaid?.month || next.date.day !== startSaid.day) ? next.date : null;
    if (date && time) {
      const dated = await saveStart(date);
      if (!dated) return false;
      return (await saveStartTime(time)) !== null;
    }
    if (date) return (await saveStart(date)) !== null;
    if (time) return (await saveStartTime(time)) !== null;
    return true;
  }

  /** A step's fresh lines (it came to `at`) join the card (a line already there counts up; a note that can't be checked shows once). */
  function addToCard(unsplit: CardLine[], title: string, at: number, split = true) {
    const fresh = withLightNames(split ? perGroup(unsplit, groupNumbers) : unsplit, lights ?? []);
    setCard((c) => stepOnCard(c, fresh.filter((l) => l.decision !== 'info' || !c.some((x) => x.key === l.key))));
    keepSteps([...stepsNow.current, { at, lines: fresh }]);
    setEndedQuiet(false);
    // These are the last lines now (a Downtime day, say): an expedition starting later doesn't bring the old ones back.
    setEndedLines(null);
    setCardTitle(title);
    setHit(null);
  }

  /** The scene's state at the tap, as the step plan reads it (CS1). */
  function stepScene(): Omit<StepScene, 'nightResults'> {
    return {
      units,
      mode,
      morningMode: mode ?? (inTown ? pickedMode : null),
      rest,
      restCondition,
      flows,
      rests,
      names: nameOf,
      groups: groupsInPlay,
      openCamps: openCamps ?? [],
      travelRows: [...(travelRows?.values() ?? [])],
      camp: { eating: !!campRule?.steps.some((s) => s.part === 'eat'), sleeping: !!campRule?.steps.some((s) => s.part === 'sleep') },
      nightChecks,
      nightAsked,
      switches,
    };
  }

  /**
   * How the party explores its place, for the day's budget (SB1). The compact strip has no slice that says it, and `way`
   * there knows nothing of the GM's own choice: it asks the database.
   */
  const wayForBudget = async () => (sliceTime || method?.pace !== 'day' ? null : await loadTravelWay(db, campaign.id)) ?? (way && wayInTheOpen(way, sky!));
  /** The travel days a move to `at` starts; null while what they are read from is not loaded. */
  const travelMorning =
    setting && settings && members && clock
      ? async (at: number) => loadTravelMorning(db, campaign.id, { clock: { ...clock, seconds: at }, session, expedition, seasonNotNow: seasonDeclined }, setting, settings as Record<string, Json | undefined>, members, marchers, { userId: me, gm, way: await wayForBudget() })
      : null;

  /**
   * One step of the expedition's clock (Next turn, the compact strip, Advance time, Move on): the module works it out and
   * sends it (`advanceStep`); here the time shows at the tap, the command is queued, and what came back is drawn. True
   * once the clock moved.
   */
  async function advance(summary: ProcedureSummary | null, title: string, step: StepAsked, sending?: () => void, after?: MoveRequest['after']): Promise<boolean> {
    const season = seasonSaved.current;
    /** The step's one Undo: what the move did after it (`after`), the clock, then the season set for it. */
    const takeBack = async (undo: StepUndoChain, marked: ReturnType<NonNullable<typeof after>> | undefined) => {
      const mark = await marked;
      if (mark?.target) {
        let undone = false;
        await undoNewest(mark.name, mark.target, () => {
          undone = true;
        });
        if (!undone) return;
      }
      const undid = await undoClock(undo.clock);
      if (undid && undo.thenSeason && season) await undoNewest('campaign.update', season.on);
    };
    const got = await advanceStep({
      registry,
      db,
      user,
      campaignId: campaign.id,
      run: act,
      clock,
      expedition,
      scene: stepScene(),
      step,
      title,
      summary,
      scheduleInfo,
      skippedHooks: hooks.skipped,
      groupNumbers,
      asleep,
      modes: exploration.modes,
      checkEngine: (at) => checkEngine(running(), at),
      card,
      lights: lights ?? [],
      compact,
      popUps: gm && !compact && panelOn,
      season: season?.words ?? null,
      handedIn: {
        travelMorning,
        count: countTreasureOnArrival,
        campMorning: async (camps) => (setting ? campMorning(db, campaign.id, { setting, info: campRule, rule: nightRuleFor({ setting, mode, modes: exploration.modes, choices }), now }, camps) : null),
        campUnread: CAMP_UNREAD,
        stepUnread: STEP_UNREAD,
      },
      sending: () => {
        seasonSaved.current = null;
        sending?.();
      },
    });
    if (got.result === 'refused') {
      seasonSaved.current = season;
      if (got.words) refusal.refuse(got.words);
      return false;
    }
    if (got.result === 'stopped') {
      setNightAsked(got.asked);
      const { added } = addCheckNow(card, got.lines);
      setCard((c) => addCheckNow(c, got.lines).card);
      setHit(null);
      setCardTitle('The night');
      show({
        text: got.toast,
        onUndo: () => {
          setCard((c) => withoutLines(c, added));
          setNightAsked(null);
        },
      });
      return false;
    }
    const marked = after?.();
    if (got.townOff) setSwitches({ ...SWITCHES_OFF });
    addToCard(got.lines, title, got.at, false);
    setRecorded(new Map());
    setNotes(settings?.hideProcedureNotes === true ? '' : got.notes);
    const onUndo = () => void takeBack(got.undo, marked);
    got.toasts.map(({ undo, ...toast }): ToastRequest => (undo ? { ...toast, onUndo } : toast)).forEach(show);
    return true;
  }

  /**
   * Puts back the clock's newest move (the toast's Undo) by the module's rules: `putBack`, the step's own.
   * Gives back whether the clock went back, so the season's Undo after it reaches no earlier change (review B9).
   */
  async function undoClock(putBack: StepUndoChain['clock']): Promise<boolean> {
    // The Undo is answered like `actOn`'s commands: the Scene reloads in the answer's draw (#1194). No draw comes
    // between the travel days' answers and the counts raised below.
    let raise = false;
    const back = await putBack(async ({ part, input }) => {
      if (part === 'day') {
        raise = true;
        return runCommand(registry, db, user, undoChange, input);
      }
      const { value: undone, answered } = await runAnswered(
        (requestId) => runCommand(registry, db, user, undoChange, input, { requestId }),
        () => setVersion((v) => v + 1),
      );
      raise = !answered;
      return undone;
    });
    if (raise) {
      setVersion((v) => v + 1);
      logChanged();
    }
    if (back.result === 'nothing') {
      show({ text: back.words });
      return false;
    }
    if (back.result === 'refused') {
      show({ text: back.words, error: true });
      return false;
    }
    takeStepOff();
    // The clock going back says itself on the band (92-T); only a travel day that stays is said.
    if (back.words) show({ text: back.words, error: true });
    return true;
  }

  async function downtime(seconds: number, words: string, command: typeof passDowntime | typeof advanceTimeBy = passDowntime) {
    if (!clock) return;
    // The step plan (CS1): the jump, the reminders that fell due in the gap (one card with counts) and its words. A jump
    // past a morning turns the town switches off with it, in its request (ap5-6, sw-3; CS2): its Undo puts them back.
    const plan = stepPlan({ ...stepScene(), nightResults: [] }, { kind: 'downtime', from: now, seconds, words, schedules, info: scheduleInfo });
    if (!plan) return;
    const moved = await actOn(command, { campaignId: campaign.id, clock, seconds: plan.seconds, resetTown: plan.town !== null });
    if (!moved) return;
    townOff(plan.town);
    if (gm && plan.lines.length > 0) addToCard(plan.lines, plan.title, plan.to);
    // Kept: the step's toast carries the band's Undo, as Next turn's does (mc-57, st-1; #1342).
    show({ text: plan.toast, onUndo: () => void undoNewest(command.name, moved.on) });
  }

  /**
   * Advance time, above zero: a normal advance during an expedition; else the plain jump, with the reminders it passed.
   * False where a night holds it.
   */
  function advanceFor(value: number, unit: AdvanceUnit): boolean {
    // Held, the sheet stays: the reason stands at its button, and would go with it.
    if (heldByNight()) return false;
    setAsking(null);
    const words = amountWords(value, unit);
    if (expedition && mode) void withSeason((engine) => advanceBy(engine, { value, unit }), words, 'advanceBy');
    else void downtime(value * units[unit]!, words, inDowntime ? passDowntime : advanceTimeBy);
    return true;
  }

  /** When Midday, Dusk, Midnight and Dawn come next after `at` (#2276), the first to come first. */
  const timesAfter = (at: number) => timesOfDayAfter(at, dawnAt, units);

  /** Advance time in a town, to a time of day: the same advance, by the seconds up to it. */
  function advanceTo(what: TimeOfDay): boolean {
    if (heldByNight()) return false;
    // The GM's own hours stand in the settings: not read yet, dusk could be the wrong one.
    if (!settings) {
      refusal.failed(SETTINGS_UNREAD_WORDS);
      return false;
    }
    setAsking(null);
    const seconds = timesAfter(now).find((t) => t.what === what)!.at - now;
    if (expedition && mode) void withSeason((engine) => advanceSeconds(engine, seconds), `To ${what}`, 'advanceBy');
    else void downtime(seconds, `to ${what}`, inDowntime ? passDowntime : advanceTimeBy);
    return true;
  }

  /**
   * Advance time, below zero (SB10; #1682): whole moves of the clock go back, newest first, each its own Undo
   * (rollBack.ts). Answers why none can; else the sheet closes and a toast, with no Undo, says how far it went.
   */
  async function rollTimeBack(value: number, unit: AdvanceUnit): Promise<string | null> {
    // A tap still on its way may be a move of the clock.
    await whenQueueEmpty(db, campaign.id);
    if (busy.current) return ROLL_BACK_WORDS.saving;
    busy.current = true;
    try {
      const asked = value * units[unit]!;
      const moves = await loadClockMoves(db, campaign.id, asked);
      if (!moves) return ROLL_BACK_WORDS.unread;
      const plan = rollBackPlan(moves, { value, unit, units });
      if ('refused' in plan) return plan.refused;
      setAsking(null);
      const done = await rollBack({ moves: plan.moves, db, campaignId: campaign.id, userId: user.id, expeditionId, split: groupsInPlay.length > 1, run: ({ input }) => runCommand(registry, db, user, undoChange, input) });
      const at = done.seconds > 0 ? await loadClockNow(db, campaign.id) : null;
      if (at !== null) takeStepOff(at);
      setVersion((v) => v + 1);
      logChanged();
      show({ text: rolledBackWords(done, plan.seconds, { unit, units }), error: done.stopped !== null });
      return null;
    } finally {
      busy.current = false;
    }
  }

  // The card's buttons --------------------------------------------------------------------------------------------

  const stepWord = mode ? stepUnit(mode, units) : 'turn';
  const nextWords = (line: CardLine) =>
    line.nextAt !== null && perStep && expedition ? `next at ${stepWord} ${dueStep(line.nextAt, stepsFromOf(expedition), perStep)}` : null;

  async function record(line: CardLine, outcome: 'hit' | 'miss') {
    if (!line.check || busy.current) return;
    // "Check again" (a check already run this period) is logged as checking again, in the Verbose log; Check now (DG3)
    // as checking now.
    const command = line.check.now ? recordCheckNow : line.check.again ? recordCheckAgain : recordCheck;
    // Shown at once (ST4, #1237; spd-3): the line leaves the card and "Hit" or "Miss" shows at the tap; a refusal puts
    // both back, with the error toast in page 71's words (`actOn`).
    const said = recorded.get(line.key);
    setCard((c) => takeOne(c, line.key));
    setRecorded((m) => new Map(m).set(line.key, outcome === 'hit' ? 'Hit' : 'Miss'));
    const made = await actOn(command, {
      campaignId: campaign.id,
      record: { checkKey: line.key, name: line.name, source: line.check.source, outcome, modifiers: line.check.modifiers, note: null, secret: line.check.secret },
    });
    if (!made) {
      setCard((c) => mergeCard(c, [{ ...line, count: 1 }]));
      setRecorded((m) => {
        const back = new Map(m);
        if (said === undefined) back.delete(line.key);
        else back.set(line.key, said);
        return back;
      });
      return;
    }
    const result = made.value;
    // D11 (M5b step 2): an encounter check's hit queues its Encounter waiting card on the console (no extra tap).
    if (outcome === 'hit' && hitQueuesEncounter(line.check, reminders)) await act(queueEncounter, { campaignId: campaign.id, result });
    setHit(outcome === 'hit' ? { line, result } : null);
    // B2: a hit opens Which table? full screen (a check with only a note shows its note on the hit card instead).
    if (outcome === 'hit' && (line.check.hit.candidates.length > 0 || line.check.encounter) && tables.size > 0) setTablesOpen(true);
    const next = nextWords(line);
    show({
      text: `${line.name}: ${outcome === 'miss' ? 'a miss' : rollsTable(line) ? 'to roll on its table' : 'a hit'}${next ? `, ${next}` : ''}${result.revealed ? ', players see it' : ''}`,
      onUndo: () =>
        void undoNewest(command.name, made.on, () => {
          setCard((c) => mergeCard(c, [{ ...line, count: 1 }]));
          setHit(null);
          setTablesOpen(false);
        }),
    });
  }

  /**
   * B2: the GM tapped the rolled row. With a hit open it's the check's result (check.setRoll, Simple); from Explore's
   * row without one, a row "rolled by hand" (tables.readByHand, Simple). Undo from the toast takes it back.
   */
  async function tapRow(tap: TableTap, unlight: () => void) {
    if (tablesOpen && hit) {
      const before = hit.result;
      const set = await actOn(setCheckRoll, { campaignId: campaign.id, result: before, tableId: tap.table.id, roll: tap.roll, rowText: tap.rowText });
      if (!set) return unlight();
      const saved = set.value;
      setHit({ line: hit.line, result: saved });
      setRecorded((m) => new Map(m).set(hit.line.key, `Hit: ${tap.rowText}`));
      show({
        text: tapToast(tap),
        onUndo: () =>
          void undoNewest('check.setRoll', set.on, () => {
            unlight();
            setHit((h) => (h ? { ...h, result: { ...before, version: saved.version + 1 } } : h));
            setRecorded((m) => new Map(m).set(hit.line.key, before.rowText ? `Hit: ${before.rowText}` : 'Hit'));
          }),
      });
      return;
    }
    await readByHand(tap, unlight);
  }

  /** A row "rolled by hand" (tables.readByHand, Simple); Undo on the toast. */
  async function readByHand(tap: TableTap, unlight: () => void = () => undefined) {
    const read = await actOn(readTableByHand, { campaignId: campaign.id, tableId: tap.table.id, roll: tap.roll, rowText: tap.rowText });
    if (!read) return unlight();
    show({ text: tapToast(tap), onUndo: () => void undoNewest('tables.readByHand', read.on, unlight) });
  }

  /** B2: a pin in the Table library › (prep), for this session, or the next between sessions; Undo in the log. */
  async function pinNow(tableId: string, on: boolean) {
    if (on) {
      await actOn(pinTable, { campaignId: campaign.id, tableId });
      // An on/off control (92-6): the pin shows it, no toast; a second tap unpins, and the log keeps the Undo.
      return;
    }
    const pin = pins?.find((p) => p.tableId === tableId);
    if (!pin) return;
    await actOn(unpinTable, { campaignId: campaign.id, pin });
  }

  /** Reveal (ruled 2026-10-29): the GM shows one secret result to the players now; logged, with Undo. */
  async function reveal() {
    if (!hit) return;
    const shown = await actOn(revealCheck, { campaignId: campaign.id, result: hit.result });
    if (!shown) return;
    setHit({ line: hit.line, result: shown.value });
    show({ text: `Showed the players ${hit.line.name}`, onUndo: () => void undoNewest('check.reveal', shown.on, () => setHit((h) => (h ? { ...h, result: { ...h.result, revealed: false, version: h.result.version + 1 } } : h))) });
  }

  /**
   * Done on the encounter's one card (sf-4; ⚑ 2, ruled 26 Nov: no Start until fights are built, Done closes the card):
   * the card is marked played (encounter.start, the command M6 turns into a fight), so it leaves the queue. Logged; Undo
   * from the toast puts it back. A reveal that stands for the card is taken back too, by the same take-back as the
   * "Revealed" tap ("GM's Done ends it", Scene sitting, 27 Nov), so none is left that the GM can no longer reach; the
   * toast's Undo brings back both the card and the reveal, with the same words. False when the card still waits.
   */
  async function doneWaiting(card: WaitingCard, { xp, said }: { xp?: XpToAdd; said?: true } = {}): Promise<boolean> {
    // A card made at a place (EN5) has no hit, and so no reveal.
    const shown = card.hit ? revealOf(card) : null;
    if (revealHeld(shown)) return false;
    const done = await actOn(startEncounter, { campaignId: campaign.id, encounter: card.encounter });
    if (!done) return false;
    if (card.hit && hit?.result.id === card.hit.id) setHit(null);
    const taken = shown && (await takeBackNow(shown)) ? [shown] : [];
    takenAtEnd.current.set(card.encounter.id, taken);
    // Resolve's XP as the last thing done (#1679; lu-35): the card closed as Done closes it, then one line of party XP;
    // its toast's Undo takes the line out, and the card's own log line brings the card back. A line that can't be
    // written falls through to the card's own toast, so its Undo stays on screen (review of #1049, nit 2); that toast
    // takes the place of the failure's, so it says that no XP went in. After the last
    // treasure (`said`), the give's own toast stays, with its Undo.
    if (said || (xp && (await addEncounterXp(card, xp)))) return true;
    show({
      text: taken.length > 0 ? 'Encounter closed. Taken back from the players.' : 'Encounter closed.',
      ...(xp ? { warning: 'No XP was added.' } : {}),
      onUndo: () => void (taken.length > 0 ? whileShowing(() => undoNewest('encounter.start', done.on, () => void showAgain(taken))) : undoNewest('encounter.start', done.on)),
    });
    return true;
  }

  /** One line of an encounter's XP into party XP (source foes), with its toast; whether it is in. Never twice: another device may have added it. */
  async function addEncounterXp(card: WaitingCard, xp: XpToAdd): Promise<boolean> {
    const already = await loadEncounterXp(db, campaign.id, card.encounter.id);
    if (typeof already === 'number') {
      show({ text: `This encounter already gave ${already.toLocaleString('en')} XP to party XP. Nothing was added.` });
      return true;
    }
    if (already === 'unread') {
      refusal.failed("Couldn't load the XP this encounter gave. Nothing was added.");
      return false;
    }
    const added = await actOn(addToPartyXp, { campaignId: campaign.id, source: 'foes', amount: xp.amount, what: xp.what, from: { kind: ENCOUNTER_FROM, ref: card.encounter.id } });
    if (added) show({ text: `Added ${xp.amount.toLocaleString('en')} XP to party XP.`, onUndo: () => void undoNewest('xp.addToParty', added.on) });
    return added !== null;
  }

  /** Where an encounter's treasure is given: the place it was met at, the town of its check, else the one its group is at now. */
  function encounterPlaceOf(card: WaitingCard): string | null {
    const visits = moveOnFrom?.visits ?? [];
    if (card.encounter.placeId) return card.encounter.placeId;
    if (card.encounter.who) return card.hit && townOfCheckKey(card.hit.checkKey);
    const at = visits.find((v) => Number(v.group_number) === groupOfEncounter(card)) ?? (groupsInPlay.length > 1 ? undefined : visits[0]);
    return at ? String(at.place_id) : null;
  }

  /**
   * "Change…" on the encounter's card (sf-4, sf-5; page 44, EN2 B): another row tapped in the table's pop-up. Only the
   * row read changes (check.setRoll alone, #111's review); the toast names the row's range, with Undo. A reveal that
   * stands is left as it is (the players' screens change only by the GM's tap), and the toast says so (#126's review, 9).
   */
  async function changeRoll(card: EncounterCard, tap: TableTap) {
    const shown = revealOf(card);
    const set = await actOn(setCheckRoll, { campaignId: campaign.id, result: card.hit, tableId: tap.table.id, roll: tap.roll, rowText: tap.rowText });
    if (!set) return;
    const saved = set.value;
    const before = card.hit;
    setHit((h) => (h && h.result.id === saved.id ? { ...h, result: saved } : h));
    show({
      text: `${tap.roll}: ${tap.words}${shown ? '. Players still see the earlier words.' : ''}`,
      onUndo: () => void undoNewest('check.setRoll', set.on, () => setHit((h) => (h && h.result.id === before.id ? { ...h, result: { ...before, version: saved.version + 1 } } : h))),
    });
  }

  /**
   * "Show players" in "Reveal to players" (sf-4; page 44, EN6 C): the words the GM confirmed, and nothing of the check,
   * go to the players (check.showWords, sf-7a); the card's "Reveal…" becomes the pressed "Revealed". Undo from the toast
   * takes the reveal back. A send that fails has sent nothing: N5's toast, no Undo, the card as before. Tapped while
   * another change is saving, it says so (the pop-up has closed, so never silently).
   */
  async function showWaiting(card: EncounterCard, words: string): Promise<boolean> {
    if (busy.current) {
      show({ text: REVEAL_BUSY, error: true });
      return false;
    }
    const made = await act(showCheckWords, { campaignId: campaign.id, resultId: card.hit.id, words }, () => REVEAL_FAILED);
    if (!made) return false;
    setReveals((was) => [made, ...was.filter((r) => r.id !== made.id)]);
    show({ text: 'Shown to the players.', onUndo: () => void takeBack(made, false) });
    return true;
  }

  /**
   * A tap on the pressed "Revealed" (sf-4; EN1 C), or the toast's Undo after "Show players": the reveal is taken back
   * (check.takeBackWords); players stop reading its words. From "Revealed", the toast's Undo shows the same words again.
   */
  async function takeBack(reveal: CheckReveal, offerUndo = true) {
    if (revealHeld(reveal)) return;
    if (!(await takeBackNow(reveal)) || !offerUndo) return;
    show({ text: 'Taken back from the players.', onUndo: () => void showAgain([reveal]) });
  }

  /**
   * What would take `reveal` back waits, and the tap says so: while a change saves, while words are being shown again, and
   * while the reveal is the device's stand-in, which a read sent before the answer can bring back after it.
   */
  function revealHeld(reveal: CheckReveal | null): boolean {
    const held = busy.current || showingAgain.current > 0 || (reveal !== null && isShownRevealId(reveal.id));
    if (held) refusal.refuse(STILL_SAVING);
    // Nothing else may be on its way then (that read failed): this asks for the one that has the words' own id.
    if (reveal && isShownRevealId(reveal.id)) retryGmScene();
    return held;
  }

  /**
   * An Undo that shows words again, from its tap until they are back: Done, the eye and End expedition wait meanwhile, or
   * words shown after one of them would stay with the players. While End expedition runs, the Undo does nothing and says so.
   */
  async function whileShowing(undo: () => Promise<unknown>) {
    if (ending.current) return refusal.refuse(STILL_SAVING);
    showingAgain.current += 1;
    try {
      await undo();
    } finally {
      showingAgain.current -= 1;
    }
  }

  /** One reveal taken back (check.takeBackWords), with no toast of its own; true when it was. `run`: `actOn`, or `send` where the caller holds the taps itself. */
  async function takeBackNow(reveal: CheckReveal, run: typeof actOn = actOn): Promise<boolean> {
    const done = await run(takeBackCheckWords, { campaignId: campaign.id, revealId: reveal.id });
    if (done) setReveals((was) => was.filter((r) => r.id !== reveal.id));
    return !!done;
  }

  /**
   * The Undo of a take-back: each reveal's words shown again (check.showWords), one after the other. A tap's save may be
   * running by then (Next turn or Hit, tapped while the encounter came back), so it goes beside that one (`send`).
   */
  async function showAgain(taken: readonly CheckReveal[]) {
    await whileShowing(async () => {
      for (const reveal of taken) {
        const made = (await send(showCheckWords, { campaignId: campaign.id, resultId: reveal.checkResultId, words: reveal.words }, () => REVEAL_FAILED))?.value;
        if (made) setReveals((was) => [made, ...was.filter((r) => r.id !== made.id)]);
      }
    });
  }

  /**
   * "Dismiss" on a due check that is a roll on its table (sf-4; page 44, EN1 A and F): the line leaves the card at once,
   * as a card line's Done does; Undo brings it back.
   */
  function dismissCheck(line: CardLine) {
    setCard((c) => takeOne(c, line.key));
    const encounter = line.check ? hitQueuesEncounter(line.check, reminders) : false;
    if (!encounter) {
      show({ text: `${line.name}: dismissed.`, onUndo: () => setCard((c) => mergeCard(c, [{ ...line, count: 1 }])) });
      return;
    }
    void dismissEncounterCheckNow(line);
  }

  /**
   * EN6 (G-225; 65-9): an encounter check's Dismiss is check.dismiss, the GM's line by the check's shown name. The toast's
   * Undo is the log's Undo (event.undo of the newest check.dismiss); either way the line comes back on this card when
   * the undone dismissal is read back (below). Refused, the line comes back at once with the reason.
   */
  async function dismissEncounterCheckNow(line: CardLine) {
    const made = await actOn(dismissEncounterCheck, { campaignId: campaign.id, checkKey: line.key, name: line.name });
    if (!made) {
      setCard((c) => mergeCard(c, [{ ...line, count: 1 }]));
      return;
    }
    setDismissedHere((was) => ({ ...was, [made.value.id]: line }));
    show({ text: 'Encounter check dismissed.', onUndo: () => void undoNewest('check.dismiss', made.on) });
  }

  async function rechargeNow(line: CardLine, item: RechargeItem, amount: number, roll?: string) {
    const row = item.line;
    const done = await actOn(recharge, {
      line: {
        id: item.lineId,
        carrier: { campaignId: campaign.id, actorId: (row.actor_id as string | null) ?? null, locationId: (row.location_id as string | null) ?? null, ownerUserId: null, archived: false },
      },
      amount,
      hidden: row.charges_hidden === true,
      roll,
    });
    if (done === null) return;
    setCard((c) => takeOne(c, line.key));
    // Hidden charges are counted on the line's secret row (same id): the command answers which row holds its change.
    show({ text: `Recharged ${item.name} by ${amount}`, onUndo: () => void undoNewest('inventory.recharge', done.on) });
  }

  const party = marchers.map((m) => ({ id: m.id, campaignId: m.campaignId, ownerUserId: m.ownerUserId }));

  // The caller, whose player answers a rest for their group (SB11); null: none, or the settings are not read yet.
  const caller = answeringCaller(settings, marchers);
  /** Rest or Push on for a whole group, with its Undo: the caller's player's, or the GM's. */
  async function answerRestFor(flow: RestFlow, answer: GroupAnswer) {
    const theirs = marchers.find((m) => m.id === callerIn(flow, caller));
    const ref = theirs && { id: theirs.id, campaignId: campaign.id, ownerType: 'user' as const, ownerUserId: theirs.ownerUserId, approval: 'approved' as const, archived: false };
    const done = await actOn(answerGroupRest, { target: { campaignId: campaign.id, group: flow.group, caller: ref ?? null, members: flow.members }, answer });
    if (done) show({ text: restAnswerWords(splitFlows ? groupName(flow.group) : 'The party', answer), onUndo: () => void undoNewest('rest.answerGroup', done.on) });
  }
  /**
   * The Rest sheet's shorter rest (SB26), for every group in play (SB11: who rests is always everyone). It opens the rest
   * and asks for the answer; the clock stays. With a rest open for everyone it opens that answer.
   */
  async function openRest() {
    const closed = flows.filter((f) => !f.open && !f.asleep);
    if (closed.length === 0) return setRestSheet(true);
    // The database answers Rest for the character a rest is called on, so that answer is taken back: nobody has answered.
    const made: { type: string; on: ChangeTarget | null }[] = [];
    for (const flow of closed) {
      const character = party.find((p) => flow.members.includes(p.id));
      const called = character && (await actOn(callRest, { character }));
      if (!called) break;
      made.unshift({ type: 'rest.call', on: called.on });
      const waits = await actOn(answerRest, { target: { campaignId: campaign.id, characters: [character] }, answer: 'wait' });
      if (!waits) break;
      made.unshift({ type: 'rest.answer', on: waits.on });
    }
    const undoInTurn = ([next, ...others]: typeof made): void => {
      if (next) void undoNewest(next.type, next.on, () => undoInTurn(others));
    };
    if (made.length > 0) show({ text: 'You called a rest', onUndo: () => undoInTurn(made) });
  }

  /** What the Rest sheet and the night read of the setting, for a group. */
  const restFacts = (group: number): RestSheetFacts & { group: Marcher[] } => ({ setting, mode, modes: exploration.modes, choices, units, now, group: marchers.filter((m) => groupsInPlay.find((g) => g.number === group)?.ids.includes(m.id)), links: settingLinks });
  /**
   * "Sleep" (SB26, #1805): the group's night opens, its end fixed now, at the hour the GM set (#2424), else at the one
   * the app fills in; the clock stays. The camp has a night of its own, so with one open for the group this explains that.
   */
  async function startTheNight(group: number, endsAt = nightEnd(now, units, studyMinutes(setting, restFacts(group).group))) {
    if (nights.has(group)) return refusal.refuse(NIGHT_WORDS.open);
    if ((openCamps ?? []).some((c) => c.camp.group === group)) return refusal.refuse(NIGHT_WORDS.camp.title, NIGHT_WORDS.camp.why);
    const started = await act(startNight, { campaignId: campaign.id, group, endsAt }, (message) => (message === NIGHT_REFUSALS.again ? NIGHT_WORDS.already : message));
    if (started) putNight(group, started);
  }
  /** An encounter broke the night: the tile stays for the morning, and the Encounter tile's own tap follows. */
  async function encounterAtNight(night: GroupNight) {
    const broken = await act(breakNight, { campaignId: campaign.id, nightId: night.id });
    if (!broken) return;
    putNight(night.group, broken);
    page?.openEncounter();
  }
  async function putTheNightAway(night: GroupNight) {
    if (await act(putNightAway, { campaignId: campaign.id, nightId: night.id })) putNight(night.group, null);
  }
  /**
   * The morning (SB26): the clock to the night's end with what each one gets, one change with one Undo. No toast (pts-14):
   * the band shows the morning. What fell due on the way joins the card.
   */
  async function endTheNight(night: GroupNight, results: NightResult[]) {
    if (!clock || !expedition) return;
    const to = Math.max(now, night.endsAt);
    const engine = running();
    const summary = engine && advanceSeconds(engine, to - now);
    const plan = stepPlan({ ...stepScene(), nightResults: [] }, { kind: 'night', expedition, from: now, to, schedules, info: scheduleInfo, groups: groupNumbers, asleep, summary });
    let travelUnread = false;
    const days = plan.readsTravelDays
      ? travelMorning?.(plan.to).then(
          (found) => found?.starts() ?? [],
          () => {
            travelUnread = true;
            return [];
          },
        )
      : undefined;
    const ended = await act(endNight, { campaignId: campaign.id, nightId: night.id, clock, results, nextDue: plan.nextDue, resetTown: plan.town !== null, ...(days ? { days } : {}) });
    if (!ended) return;
    putNight(night.group, null);
    const lines = [...plan.lines, ...townOff(plan.town)];
    if (lines.length > 0) addToCard(lines, 'Morning', plan.to, false);
    else if (plan.seconds > 0) keepSteps([...stepsNow.current, { at: plan.to, lines: [] }]);
    if (travelUnread) show({ text: TRAVEL_UNREAD, error: true });
  }
  /** The Rest sheet's button. */
  const goToRest = (length: RestLength, endsAt?: number) => {
    setRestLengths(null);
    if (length === 'due') void openRest();
    else void startTheNight(nightGroup, endsAt);
  };

  const openFlows = flows.filter((f) => f.open);
  // A rest applied or taken back closes its sheet, so the next one does not open it by itself.
  if (restSheet && openFlows.length === 0) setRestSheet(false);
  const waitingFlows = flows.filter(restAwaitsAnswer);
  const restWaitsWords = (flow: RestFlow) => restWaitsForWords(flow, caller, nameOf, splitFlows);
  /** The rest rule as the pack writes it, its marks and its page; without a note, the app's plain line. */
  const restRule = restRuleText(setting, mode, settingLinks, restConditionName);
  const restAnswerParts = { rule: restRule, waitsFor: restWaitsWords, split: splitFlows, step: mode ? advanceLabel(mode, units) : 'Next turn' };
  /** The rest on the players' Scene: what it asks of this player (97-P19, 97-P20). */
  const playersRest: PlayersRestView | null = gm
    ? null
    : {
        asks: settings === null ? [] : restAsksOf(flows, caller, mineIds),
        rule: restRule,
        answer: (answer) => {
          const flow = waitingFlows.find((f) => callerIn(f, caller) !== null);
          if (flow) void answerRestFor(flow, answer);
        },
      };
  // The time band's light (B18): the player's own lit light and its time left; "◑ No light" when their group (the
  // GM: any group) has none lit in a dark mode (05: the "in darkness" symbol; the screen never dims).
  // The scene reading at now (CS3): the lit lights with their steps left, the minute of day, the campaign's day.
  const sceneNow = sceneReading({ at: now, lights: lights ?? [], units, perStep, startedAt: expedition?.startedAt ?? null, daySeconds: mode?.pace === 'day' ? perStep : null });
  const litNow = sceneNow.lights.map((r) => r.light);
  // Each group's own way: a split party can stand in a dungeon and in the woods at once. With none read, the first
  // group's is the page's.
  const wayOf = (g: { number: number }) => method && way && wayOfGroup(sliceTime?.exploring, g.number, method, g === groupsInPlay[0] ? way : wayOfMethod(method));
  const skyAt = (g: { number: number }) => method && sky && wayOfGroup(sliceTime?.skies, g.number, method, g === groupsInPlay[0] ? sky : wayOfMethod(method));
  const darkGroups = expedition
    ? groupsInPlay.filter((g) =>
        groupInDark({
          underWay: true,
          way: wayInTheOpen(wayOf(g), skyAt(g)),
          group: g.ids,
          litBy: litNow.map((l) => l.id),
        }),
      )
    : [];
  // SC-g6-2 (ruled B, 2026-11-03): the same "◑ No light" on each marching-order tile of a group in darkness.
  const darkGroup = (group: number) => darkGroups.some((g) => g.number === group);
  const myGroups = groupsInPlay.filter((g) => g.ids.some((id) => mineIds.includes(id)));
  const myLight = !gm ? sceneNow.lights.find((r) => mineIds.includes(r.light.id)) : undefined;
  const lightMarks: { key: string; words: string; dark: boolean }[] = !expedition
    ? []
    : gm
      ? darkGroups.map((g) => ({ key: `dark-${g.number}`, words: groupsInPlay.length > 1 ? `◑ ${groupName(g.number)}: No light` : '◑ No light', dark: true }))
      : myGroups.some((g) => darkGroups.includes(g))
        ? [{ key: 'dark', words: '◑ No light', dark: true }]
        : myLight
          ? [{ key: 'light', words: `🔥 ${myLight.light.name.replace(/^.*?['’]s? /, 'Your ')}${myLight.stepsLeft !== null ? `, ${myLight.stepsLeft} ${stepWord}${myLight.stepsLeft === 1 ? '' : 's'}` : ''}`, dark: false }]
          : [];
  const [lightAbout, setLightAbout] = [asking === 'light', (on: boolean) => setAsking(on ? 'light' : null)] as const;

  /**
   * The engine as Encounter check reads it at `at` (now, or where a move lands): nc-1 and nc-3 (ruled 2026-11-11),
   * Encounter check respects the hour. Night runs from the setting's sunset to its sunrise, else 22:00 to 06:00 by the
   * clock; the night stop (a camp made, or the move held for the night check) always counts as night.
   */
  function checkEngine(base: Running | null, at = now): Running | null {
    return base ? { ...base, now: at, situation: { ...base.situation, night: nightAt(at) } } : null;
  }
  function nightAt(at: number): boolean {
    const nightStop = nightAsked !== null || (openCamps ?? []).length > 0;
    const sun = daylightOn(daylightOf(rulesSets), { date, season: date?.season ?? null });
    return isNight(sun, minuteOfDay(at, units), nightStop, (perStep ?? 0) >= (units.day ?? Infinity));
  }

  // Move on (5b-0, pt-f2): the sheet beside the strip runs its moves through this strip's advance. OfferMover offers
  // this render's mover and check on the GM's full strip (not the compact one); `move` resolves true only once the
  // clock has moved.
  const moveCheckEngine = gm && !compact ? checkEngine(running()) : null;
  const moveCheckOf = (engine: Running | null): MoveCheck | null => {
    // Check now's read: at a "none" place the setting's check, so a move out of it asks for that (dg-2, dg-4).
    const first = engine ? checkNow(engine).prompts.find((p) => p.kind === 'check') : undefined;
    if (first?.kind !== 'check') return null;
    // A check with a table and no chance is a roll on that table (p2p-19, B9): the sheet's Then line names the table.
    const rolled = first.always ? first.hit.tables[0] : undefined;
    const roll = rolled ? (tables.get(rolled)?.name ?? null) : null;
    return { name: first.name, chance: first.chance, ...(roll ? { roll } : {}) };
  };
  const moveCheck = moveCheckOf(moveCheckEngine);
  /** What the place a group of a split party stands at gives its encounter check (#2692): `running` reads the first group's. */
  function standingOf(group: number, { hereChain, switches: placeSwitches }: Standing): Partial<Situation> {
    const own = placeCheckOf(hereChain, placeSwitches, (id) => tables.get(id)?.name ?? null);
    const asks = own?.inForce === true && !own.none;
    const here = hereChain[0];
    return {
      locationCheck: asks ? own.check : null,
      locationCheckOnMove: asks && own.eachMove,
      locationNone: own?.inForce === true && own.none,
      region: (here && regionOfPlace(here.data, regionalTablesOfRulesSets(setting), here.packId)) || undefined,
      alsoRegionTables: alsoTablesOf(here?.data),
      terrainId: travelRows?.get(group)?.terrainId ?? null,
    };
  }
  const canDepart = sessionNow === 'running' && (inTown || inDowntime) && !ended;
  /** Start expedition's sheet, from the ⋯ menu and from a town's page. */
  function departTap() {
    if (heldBySave()) return;
    setSuggestedPlace(null);
    setAsking('depart');
  }
  const mover: SceneMover = {
    checkOf: (group, from) => {
      const first = checkEngine(running());
      return moveCheckOf(first && { ...first, situation: { ...first.situation, ...standingOf(group, from) } });
    },
    move: async (request, shown) => {
      if (busy.current || heldByNight()) return false;
      const time = moveTime(request.time, request.extraTurns, units);
      if ('refusal' in time) {
        refusal.refuse(time.refusal);
        return false;
      }
      if (!running()) {
        refusal.refuse(STEP_UNREAD);
        return false;
      }
      // A far end the campaign hasn't made yet is made from the pack by the move itself, first (place.fromPack, its own
      // line), so the page shows it at the tap (#2302).
      const { placeId } = request.to;
      let makes: MoveOnStep['makes'] = null;
      if (!placeId) {
        const entry = request.to.entry ?? (await readableEntryAtHand(db, { userId: user.id, campaignId: campaign.id }, request.to.packId, request.to.entryId));
        if (!entry) {
          refusal.failed(PLACE_GONE);
          return false;
        }
        makes = { entry, regionalTables: regionalTablesOfRulesSets(setting) };
      }
      const place = placeId ? placeByLink(campaign.id, placeId, request.to) : null;
      // The checks of a move into another hex use the entered hex's tables and chance (#2805), one that falls due on the way too.
      const hexTables = request.hex ? hexTablesOf(request.hex, regionalTablesOfRulesSets(setting)) : null;
      const group = request.group ?? 1;
      const moveOn: MoveOnStep = { group, standing: request.from ? standingOf(group, request.from) : null, placeId, makes, place, turns: time.turns, way: request.way, throughCheck: request.throughCheck ?? null, intoNone: request.intoNone === true, hexTables, method: request.method ?? null, opens: request.opens ?? null, ask: request.ask ?? null, line: moveToastLine(request) };
      return withSeason((engine) => advanceBy(enteringHex(engine, hexTables), { value: time.turns, unit: 'turn' }), request.from ? `${groupName(group)} moved to ${request.to.name}` : `Moved to ${request.to.name}`, { moveOn }, shown, request.after);
    },
    // Move on's "End expedition" at a Location the pack marks a way out (B10, p2p-22): it ends the expedition as the
    // menu's End expedition does (`endExpeditionTap`), with no escape rolls: the pack says the party is at a way out. While the last change is still saving, it says so
    // rather than nothing (the sheet stays open; #1086's review, finding 5), in the words the place's rules use.
    leave: async () => {
      if (busy.current || showingAgain.current > 0) {
        refusal.refuse(STILL_SAVING);
        return false;
      }
      return endHeldByNight() ? false : endExpeditionTap();
    },
    // Next turn from the place page (DT2, DT6; #952): only while a session runs and nothing holds the band; else it says why.
    next: (button) => {
      refusal.from(button);
      if (sessionNow !== 'running' || !expedition || !mode) {
        refusal.refuse(NEXT_TURN_HELD);
        return false;
      }
      if (bandHeld || unitHeld || busy.current) {
        refusal.refuse(STILL_SAVING);
        return false;
      }
      if (heldByNight()) return false;
      advanceNow();
      return true;
    },
    encounterTables: () => ({ tables, describe: describeRow, loadResolved }),
    openCheckWithNoTable: (group) => encounterNow().tables.length === 0 && openDueCheck(checksDue, group),
    rollEncounter: (group, tap, from, row) => {
      refusal.from(row);
      if (sessionNow !== 'running' || !expedition || !mode) {
        refusal.refuse(CHECK_HELD);
        return false;
      }
      if (bandHeld || busy.current || rollingRow.current) {
        refusal.refuse(STILL_SAVING);
        return false;
      }
      const due = dueLine(group);
      const now = due ?? checkNowOf(group, from);
      if (now) void rollRow(now, tap, due !== null);
      else void readByHand(tap);
      return true;
    },
    beginSession: () => {
      if (!heldBySave(true)) void beginSession();
    },
    depart: departTap,
    weather: () => setWeatherOpen(true),
    rest: (group, length) => {
      if (heldByNight()) return;
      if (length === 'morning') void startTheNight(group);
      else setRestLengths({ start: length });
    },
  };

  /** What the page of a town works its encounter checks out from (#2277). */
  function townNow(): TownNow | null {
    const town = gmValue?.town;
    if (!town || town.here.size === 0 || !units.day) return null;
    const { checks, time } = readBetweenAdventures(rulesSets, choices);
    return { here: [...town.here], checks, time, rolls: town.encounters, switches: gmCard?.ruleSwitches ?? [], now: headingNow, hours: dawnAndDusk(settings, time, units), units };
  }

  /** The encounter check due that the Encounter tile's sheet shows and a tapped row answers: one with a table first. `group` null: whichever group's. */
  function dueLine(group: number | null): CardLine | null {
    const lines = cardShown.filter((l) => checksDue.includes(l.key) && (group === null || checkDueFor([l.key], group) !== null));
    return lines.find((l) => l.check?.hit.candidates.some((c) => tables.has(c.tableId))) ?? lines[0] ?? null;
  }

  /** With no check due, the wandering check a tapped row answers for the group: the one that rolls the table opened, else the first; null with none. */
  function checkNowOf(group: number, tableId: string): CardLine | null {
    const engine = checkEngine(running());
    if (!engine) return null;
    const found = checkNowLines(checkNow(engine), { info: scheduleInfo, mode, units, startedAt: expedition?.startedAt }).filter((l) => l.check?.encounter && !l.check.lost);
    const own = found.find((l) => l.check?.hit.candidates.some((c) => c.tableId === tableId)) ?? found[0];
    if (!own) return null;
    const lines = perGroup([own], groupNumbers);
    return lines.find((l) => l.key.endsWith(`@group${group}`)) ?? lines[0] ?? null;
  }

  /**
   * Encounter check (DG3; "Check now" until the M5 gate, B12): the wandering checks in play now go on the card (one per group after a split), each logged when
   * the GM taps Hit or Miss; the regular schedule carries on. With no wandering check at all, a pop-up says why.
   */
  function checkNowNow() {
    const engine = checkEngine(running());
    const found = engine ? checkNowLines(checkNow(engine), { info: scheduleInfo, mode, units, startedAt: expedition?.startedAt }) : [];
    if (found.length === 0) return setAsking('no-check');
    // A check already on the card isn't added again (M5 gate fix): one tap, one line, with Undo.
    const { card: next, added } = addCheckNow(card, perGroup(found, groupNumbers));
    if (added.length === 0) return refusal.refuse(found.length > 1 || groupNumbers.length > 1 ? 'The wandering checks are already on the card.' : 'The wandering check is already on the card.');
    setCard(next);
    setHit(null);
    setCardTitle((t) => t ?? 'Encounter check');
    show({ text: added.length > 1 ? `${added.length} wandering checks on the card` : 'Wandering check on the card', onUndo: () => setCard((c) => withoutLines(c, added)) });
  }

  /**
   * In town (dt-2): the current mode's step ("Next part of day") moves the clock; no expedition is under way, so
   * nothing in the procedure runs. The town switches turn off at the morning, as in an expedition.
   */
  async function stepInTown() {
    if (!clock) return;
    const plan = stepPlan({ ...stepScene(), nightResults: [] }, { kind: 'town', from: now, mode: pickedMode });
    if (!plan) return refusal.refuse(STEP_UNREAD);
    const moved = await act(plan.command === 'partOfDay' ? nextPartOfDay : advanceTime, { campaignId: campaign.id, clock, seconds: plan.seconds, resetTown: plan.town !== null });
    if (!moved) return;
    const town = townOff(plan.town);
    const reset = town.length ? `, ${town[0]!.name}` : '';
    // The step put nothing on the card, so its Undo takes nothing off it.
    keepSteps([...stepsNow.current, { at: plan.to, lines: [] }]);
    setEndedLines((e) => (e ? { ...e, lines: [] } : e));
    show({ text: `${plan.words}${reset}`, onUndo: () => void undoClock((run) => undoClockMove({ db, campaignId: campaign.id, userId: user.id, expeditionId: expedition?.id ?? null, split: groupsInPlay.length > 1, run })) });
  }

  /**
   * Start downtime (ST10, split by dt-2): a full rest for every character in play, then Downtime; one request, so the
   * toast's and the panel's Undo put it all back (the rest, the mode and the town switches).
   */
  async function beginDowntime() {
    if (busy.current) return;
    // What they carry, for their items' powers (RC-10, #988): a full rest gives those uses back too. Read beside the party,
    // for every approved character the scene knows (review fixes B, nit 2), so the chain gets no longer; one in play the
    // scene does not know yet is read after.
    const known = marchers.map((m) => m.id);
    const [party, heldKnown] = await Promise.all([loadParty(db, campaign.id), loadHeldItems(db, known)]);
    if (party === null || heldKnown === null) return refusal.failed(CHARACTERS_UNREAD);
    const unknown = party.map((w) => w.ref.id).filter((id) => !known.includes(id));
    const heldMore = unknown.length > 0 ? await loadHeldItems(db, unknown) : new Map<string, HeldItem[]>();
    if (heldMore === null) return refusal.failed(CHARACTERS_UNREAD);
    const held = new Map([...heldKnown, ...heldMore]);
    const entry = (kind: string, id: string | null) => (id ? (entryByRef(setting?.all, kind, id)?.data ?? null) : null);
    const refills = restRefills(
      party.map((w) => ({ id: w.ref.id, level: w.level, klass: entry('class', w.classRef), race: entry('race', w.raceRef), items: itemPowersOf(held.get(w.ref.id) ?? [], w.level) })),
    );
    const done = await actOn(startDowntime, { campaignId: campaign.id, refills });
    if (!done) return;
    downtimeRow.current = done.on;
    if (endToast.current !== null) toasts.take(endToast.current);
    endToast.current = null;
    setEnded(null);
    setSwitches({ ...SWITCHES_OFF });
    setDowntimeBegan(party);
  }

  async function finishDowntime() {
    const done = await actOn(endDowntime, { campaignId: campaign.id });
    if (!done) return;
    // No toast: the band is back to adventure time (92-7); the Undo is in the log.
    setDowntimeBegan('none');
  }

  /**
   * The morning's reset (sw-3), when the step plan said the move reached it: the move's own request turned both town
   * switches off (CS2, #1097), so they show off here at once. Gives the card's line.
   */
  function townOff(line: CardLine | null): CardLine[] {
    if (!line) return [];
    setSwitches({ ...SWITCHES_OFF });
    return [line];
  }

  /** Out and about today, Active tonight (sw-1, sw-2): the GM's, kept with the campaign; one Simple log line each, with Undo. */
  async function flipSwitch(which: keyof TownSwitches, on: boolean) {
    const command = which === 'outDay' ? setOutDay : setActiveNight;
    const saved = await actOn(command, { campaignId: campaign.id, on });
    if (saved === null) return;
    // One or the other (sm-1): a turn-on puts the other half out too, at once (the command did the same in the database).
    // An on/off control (92-6): no toast; the strip's switches line changes and glows once. Undo in the log.
    setSwitches((s) => afterFlip(s, which, on));
    glow('switches');
  }

  function confirmRecharge(line: CardLine) {
    const item = rechargeItems.find((i) => i.lineId === line.recharge?.lineId);
    if (!item || !line.recharge) return refusal.refuse('That item is no longer in the campaign.');
    const amount = line.recharge.amount;
    if (/^\d+$/.test(amount)) return void rechargeNow(line, item, Number(amount));
    setRecharging({ line, item });
  }

  // B2 (M5 gate): the scene's encounter tables, for Explore's row and the rest of a hit's list: each encounter check's
  // candidates in D12's order (the first check's first is the likely one), then the GM's own encounter checks' tables.
  // At a place whose own check stands in (pf-12b) and names a table, that table is this place's (`sceneCandidatesOf`):
  // `whichTables` leads with it, so the row names it and not the mode's (the tables-row fault, 2026-11-18).
  const sceneCandidates = (() => {
    const found: TableCandidate[] = [];
    if (!gm || !mode) return found;
    const icons = new Map<string, Icon>(mode.procedure.filter((s) => s.kind === 'check' && s.checkId).map((s) => [s.checkId!, s.icon]));
    for (const check of mode.checks) {
      if (!optionOn(check.onlyWithOption ?? null, choices) || !runsNow(check.onlyWhen, switches)) continue;
      const icon = icons.get(check.id) ?? 'dot';
      if (!isEncounterCheck(check, icon)) continue;
      for (const c of checkPrompt(check, icon, exploration, {}).hit.candidates) if (!found.some((f) => f.tableId === c.tableId)) found.push(c);
    }
    const own = (reminders ?? []).flatMap((r) => (r.active && r.kind === 'check' && r.encounterCheck && r.tableId ? [r.tableId] : []));
    return sceneCandidatesOf({ mode: found, own, place: placeCheck, rules: exploration });
  })();
  // A hit's column: the terrain's, else the first its check names (05: the party's route pre-picks it).
  const hitColumn = hit?.line.check?.hit.column ?? hit?.line.check?.hit.columns[0] ?? null;
  const sceneColumn = (() => {
    if (!mode) return null;
    for (const check of mode.checks) {
      const plan = checkPrompt(check, 'dot', exploration, {}).hit;
      const col = plan.column ?? plan.columns[0] ?? null;
      if (col) return col;
    }
    return null;
  })();
  // ga-2: where the party is (the first group's ground), for a table row that opens a table by terrain.
  const groundNow = (() => {
    const terrain = mode ? terrainOf(mode, firstTravelRow?.terrainId) : null;
    return terrain ? { id: terrain.id, classId: terrain.classId } : null;
  })();
  const pinIds = (pins ?? []).map((p) => p.tableId);
  const knownTable = (id: string) => tables.has(id);
  const exploreList = whichTables({ pins: pinIds, candidates: sceneCandidates, known: knownTable, seasonName });
  const hitOffer = hit?.line.check ? regionsOfHit(hit.line.check.hit) : null;
  const hitList = hitOffer
    ? whichTables({ pins: pinIds, candidates: hitOffer.candidates, rest: sceneCandidates.map((c) => c.tableId), known: knownTable, seasonName, unread: hitOffer.regions !== null })
    : exploreList;
  const engine = running();
  const pips = engine ? hourTrackNow(engine, gm ? 'gm' : 'player') : null;
  // The strip: the procedure in force (S7, mc-54): the place's, else the mode's (not the app's plain fallback modes),
  // else the rules set's, else the app's own five.
  const strip = procedureInForce({ chain: placeChain, modeId: mode && !mode.fallback ? mode.id : null, rulesSets });

  const titleAt = (at: number) => (expedition && mode ? expeditionLine(mode, expedition, at, units) : inTown ? betweenLine(pickedMode, at, units) : 'Downtime');
  const title = titleAt(now);
  // The GM's heading: the time his clock slice shows (DC4, #887), the advance's new time from the tap.
  // A Scene read newer than the slice's (a move not shown at once: Move on, Set the date, the log's Undo) leads (B2).
  const headingNow = sliceBehind !== null ? now : (shownSeconds ?? now);
  const headingTitle = headingNow === now ? title : titleAt(headingNow);

  /**
   * End expedition tapped (⋯, or Travel's last row at a way out; #2251, TWN6): in a town it ends there, at once;
   * anywhere else, and while where the group stands isn't read, the sheet asks where the party is.
   */
  async function endExpeditionTap(): Promise<boolean> {
    const at = page?.exploring;
    if (at?.settlement && at.expeditionId === expeditionId) return endWithToast();
    setAsking('end');
    return true;
  }

  /** The sheet's End expedition: at the picked place, after the days on the way. The sheet stays when it is refused. */
  async function endAtPicked(picked: EndPlace, days: number) {
    if (picked.kind === 'other' && picked.name.trim().length > PLACE_NAME_MAX) return refusal.refuse(`A place's name is at most ${PLACE_NAME_MAX} characters.`);
    if (endHeldByNight() || heldBySave(true)) return;
    const packEntry = picked.kind === 'pack' ? await readableEntryAtHand(db, { userId: user.id, campaignId: campaign.id }, picked.place.packId, picked.place.entryId) : null;
    if (picked.kind === 'pack' && !packEntry) return refusal.failed(PLACE_GONE);
    const place = picked.kind === 'place' ? { placeId: picked.place.id } : picked.kind === 'pack' ? { packEntry, regionalTables: regionalTablesOfRulesSets(setting) } : { place: picked.name };
    if (await endWithToast({ ...place, transitSeconds: days * (units.day ?? 86_400) })) setAsking(null);
  }

  /** End expedition on the arrival in a town (#2252): at that town, with no days on the way, wherever another group stands. */
  async function endInTown(placeId: string, button: Element | null): Promise<boolean> {
    refusal.from(button);
    if (endHeldByNight() || heldBySave(true)) return false;
    // The strip may have opened just for this tap (another tab): it has not read the open nights yet, nor the groups.
    const open = await loadGroupNights(db, campaign.id);
    if (!open) {
      refusal.failed(NIGHT_WORDS.unread);
      return false;
    }
    const sleeping = [...open.keys()].filter((g) => !members || groupsInPlay.some((group) => group.number === g));
    if (sleeping.length > 0) refusal.refuse(NIGHT_WORDS.others(sleeping.map((g) => ({ name: groupName(g), until: untilWords(open.get(g)!.endsAt, units) }))));
    return sleeping.length === 0 && endWithToast({ placeId, transitSeconds: 0 });
  }

  /** End expedition itself: the end, and its toast with Undo (S19, T11). `at`: at a place picked for it. */
  async function endWithToast(at?: EndAt): Promise<boolean> {
    const ending = await endNow(at);
    const by = endedBy.current;
    if (ending) endToast.current = toasts.show({ text: `Expedition ended. ${tookWords(ending.done)}`, onUndo: () => void whileShowing(() => undoNewest(by, ending.on, unEnd(ending.taken))) });
    return !!ending;
  }

  /** What End's Undo does once the end is undone: the summary goes, and the reveals End took back are shown again. */
  const unEnd = (taken: readonly CheckReveal[]) => () => {
    setEnded(null);
    if (taken.length > 0) void showAgain(taken);
  };

  /**
   * The expedition ends; then every reveal still standing is taken back, each by the take-back command ("End expedition
   * ends it", Scene sitting, 27 Nov), so nothing carries into the next expedition. Read afresh, so a reveal from another
   * GM device counts too. Gives back the ended expedition and the reveals taken back (for End's Undo). The taps are held
   * from the end to the last take-back: a save between them would leave words with the players.
   */
  async function endNow(at?: EndAt): Promise<{ done: Expedition; taken: CheckReveal[]; on: ChangeTarget | null } | null> {
    if (!expedition || busy.current) return null;
    const taken: CheckReveal[] = [];
    let ended: { value: Expedition; on: ChangeTarget | null } | null;
    busy.current = true;
    ending.current = true;
    try {
      ended = at ? await send(endExpeditionAt, { campaignId: campaign.id, expedition, ...at }) : await send(endExpedition, { campaignId: campaign.id, expedition });
      if (!ended) return null;
      endedBy.current = at ? 'expedition.endAt' : 'expedition.end';
      endRow.current = ended.on;
      const standing = (await loadCheckReveals(db, campaign.id)) ?? reveals;
      for (const reveal of standing) if (await takeBackNow(reveal, send)) taken.push(reveal);
    } finally {
      busy.current = false;
      ending.current = false;
    }
    const done = ended.value;
    setEnded(done);
    // In a safe place? is the summary's first line, unanswered: no downtime offer until a Yes.
    setNotYet(false);
    // The party stays in Adventure, in this mode (dt-2): its step is the strip's main advance in town.
    setModeId(done.mode);
    // Start downtime turns the town switches off (sw-3; the database does it with the move into Downtime).
    setSwitches({ ...SWITCHES_OFF });
    // The expedition's own lines leave the card; the GM's reminders stay.
    setCard((c) => c.filter((l) => l.group === 'gm'));
    // So are the encounter checks dismissed on it: an Undo of one now rebuilds no line (SB-2).
    setDismissedHere({});
    // Those lines are gone, so an Undo after this takes nothing off the card (the GM's lines stay).
    setEndedLines({ id: expedition.id, lines: stepsNow.current.at(-1)?.lines ?? [] });
    keepSteps(stepsNow.current.map((step) => ({ ...step, lines: [] })));
    setEndedQuiet(true);
    setHit(null);
    setNotes('');
    return { done, taken, on: ended.on };
  }

  /** The tent (S2): Make camp's sheet where the setting has Quick camp; else it makes camp at once, with Undo. */
  function campTap() {
    if (heldByNight()) return;
    if (!perStep) {
      setWhyBlocked({ title: 'Make camp', words: "This mode's step can't be read, so the camp's night can't be placed. Check its setting rules." });
      return setAsking('why');
    }
    // Never while an encounter waits, never at a Location the pack marks "no camp here" (B18, p2p-23): the tap
    // explains in the pop-up and makes no camp, before the two-ways sheet too. The database refuses nothing (⚑ 7).
    // What hasn't been read is not "none" (the review of #1020): until both reads have answered for this expedition,
    // or after one failed, the tap says so and makes no camp. A failed read is asked for again by the tap.
    const reads = [waitingRead, placeRead].map((r) => (r?.expedition !== expeditionId ? 'reading' : r.ok ? 'read' : 'failed'));
    const unread = reads.includes('failed') ? 'failed' : reads.includes('reading') ? 'reading' : null;
    const blocked = whyNoCamp({
      encountersWaiting: reads[0] === 'read' ? (waiting?.length ?? 0) : 0,
      noCampAt: reads[1] === 'read' ? (noCampHere(placeChain)?.name ?? null) : null,
      unread,
    });
    if (blocked) {
      if (unread === 'failed') setVersion((v) => v + 1);
      setWhyBlocked(blocked);
      return setAsking('why');
    }
    if (campRule?.quick) return setAsking('camp');
    void makeCamp(false);
  }

  // The strip's marker (sw-2) and the players' quiet line (sw-4): the same words, never anything about the checks.
  const switchesNow = expedition || inTown ? switchesLine(switches) : null;
  // "Sunset around now" (S2-7) went with the band (S1): its date line says what is left of the light.
  // Camp (M5b step 4, D13): the GM makes camp for the evening, for every group in play but those asleep (SB26: a
  // group's own night gives its morning, so a camp beside it would give a second); Quick camp is one tap when the pack's
  // quick camping rule is on. The groups' camp cards show the steps.
  const campRule = expedition && mode && setting ? campInfo({ setting, mode, modes: exploration.modes, units, choices, gm, season: date?.season ?? null }) : null;
  async function makeCamp(quick: boolean) {
    if (!expedition || !perStep || !campRule || heldBySave(true)) return;
    const day = expeditionDay(now, expedition.startedAt, perStep) ?? 0;
    const fire = campRule.fire ? { typeId: campRule.fire.typeId, name: campRule.fire.name, fuelItem: campRule.fire.fuelItem } : null;
    const sleepers = groupsInPlay.filter((g) => asleep.has(g.number));
    let made = false;
    for (const g of groupsInPlay.filter((each) => !asleep.has(each.number))) {
      // Another device may have begun this group's night a moment ago: on another group's page the refusal names it.
      const named = (message: string) => (message !== NIGHT_REFUSALS.camp ? message : g.number === nightGroup ? NIGHT_WORDS.open : NIGHT_WORDS.others([{ name: groupName(g.number), until: null }]));
      if (await actOn(openCamp, { target: { campaignId: campaign.id, group: g.number, mine: false }, day, quick, fire }, named)) made = true;
    }
    // Said once the camps are sent: Make camp's own sheet has closed by then, so the reason does not go with it.
    if (made && sleepers.length > 0) refusal.refuse(NIGHT_WORDS.noCamp(sleepers.map(sleepingAs)));
    // No toast: each group's camp card shows the camp (92-7); each camp's Undo is in the log.
  }
  // Which watch? (D18): a hit of the camp's night check while the group camps asks which watch was awake.
  const nightChecks = nightChecksOf(campRule?.steps ?? []);
  const watchChoicesFor = (card: EncounterCard): string[] | null => {
    // An Encounter check during camp keys its line "now:check:mode:<id>" and names it "<check>, now" (card.ts; " · now"
    // on lines kept from before the sweep).
    // A split party's line ends "@group<N>" (perGroup), which isn't part of the check's id.
    const checkId = /^(?:now:)?(?:check|again):mode:([^:@]+)/.exec(card.hit.checkKey)?.[1];
    if (!checkId || !nightChecks.has(checkId)) return null;
    const group = groupOfCheckName(card.hit.name);
    const camp = (openCamps ?? []).find((c) => c.camp.group === group);
    return camp ? watchesOf(camp.entries).map((w, i) => `${ordinal(i + 1)} watch${STORED_SEPARATOR}${w.map(nameOf).join(', ')}`) : null;
  };
  async function setWatch(card: EncounterCard, watch: string) {
    // No toast: the card says "Awake: …" (92-7); the Undo is in the log.
    await actOn(setEncounterWatch, { campaignId: campaign.id, encounter: card.encounter, watch });
  }
  // The heading at a time, with the place's name: the over-line of the sheets the band opens (T6b).
  // The band's own heading names no place (la-15): `bandTitleNow`.
  const headingAt = (at: number, line = titleAt(at), place = startPlace?.name ?? null) => bandHeading({ state: sessionNow, place, modeName: expedition && mode ? mode.name : null, step: expedition && mode ? stepOfLine(line, mode.name) : null, fallback: line });
  const bandHeadingNow = headingAt(headingNow, headingTitle);
  const bandTitleNow = headingAt(headingNow, headingTitle, null);

  // The dialog both strips use: "Which season?" before a step that needs it. (The long press's "How many?" went
  // at the M5 gate, A6: tapping Next turn again is how several turns pass.)
  const seasonDialog = asking === 'season' && (
    <WhichSeason
      seasons={seasonsOf(months)}
      nameOf={seasonName}
      onPick={async (season) => {
        const waiting = waitingForSeason.current;
        waitingForSeason.current = null;
        setAsking(null);
        // The day the advance lands on becomes the season's first day (ruled 2026-10-30): the start is worked
        // back from it. Outside an advance it would be today.
        const daysOn = Math.floor((waiting?.landsAt ?? now) / units.day!);
        const next = startForToday(months, season, daysOn);
        const today = next ? dateAfter(months, startIndex(months, next)!, daysOn) : null;
        const words = today ? `Today is ${showDate(today)}` : next ? `The calendar starts on ${startWords(months, next)}` : null;
        // The step that waited says the start in its own toast, with one Undo for both (the advance's toast block).
        const dated = next && words ? await saveStart(next) : null;
        if (dated && words && waiting) seasonSaved.current = { words, on: dated.on };
        waiting?.go(season);
      }}
      onNotNow={async () => {
        const go = waitingForSeason.current?.go;
        waitingForSeason.current = null;
        setAsking(null);
        // Kept with the campaign until the next session, for every GM device (ruled 2026-10-30). Nothing blocks:
        // the step runs without a season even if this can't be saved.
        setScene((s) => (s && s !== 'error' ? { ...s, seasonNotNow: true } : s));
        await act(seasonNotNow, { campaignId: campaign.id });
        // On the GM's slice (ST3a), held again from the command's end: a read sent before it can't take it back.
        if (gmOnStore) setScene((s) => (s && s !== 'error' ? { ...s, seasonNotNow: true } : s));
        go?.(null);
      }}
      onCancel={() => {
        waitingForSeason.current = null;
        setAsking(null);
      }}
    />
  );
  // Make camp's sheet (S2, T6b): only where the setting has two ways to camp (its quick-camp rule). No title (#1745). The
  // main one is last (Claude's order, 28 Dec 2026, #2321).
  const campDialog = asking === 'camp' && campRule?.quick && (
    <SheetScope.Provider value>
      <Dialog
        label="Make camp"
        over={bandHeadingNow}
        onClose={() => setAsking(null)}
        firstRow={
          <StackedGroup>
            <StackedButton
              icon="sleeping-bag"
              label="Quick camp"
              onClick={() => {
                setAsking(null);
                void makeCamp(true);
              }}
            />
            <StackedButton
              icon="camping-tent"
              label="Make camp"
              variant="primary"
              onClick={() => {
                setAsking(null);
                void makeCamp(false);
              }}
            />
          </StackedGroup>
        }
      >
        {null}
      </Dialog>
    </SheetScope.Provider>
  );
  // A blocked band button says why (S2: never disabled).
  const whyDialog = asking === 'why' && whyBlocked && (
    <Dialog label={whyBlocked.title} onClose={() => setAsking(null)}>
      <p className="time-strip__notes">{whyBlocked.words}</p>
    </Dialog>
  );
  // Encounter check with no wandering check (DG3): said in a pop-up, never a button that does nothing.
  const noCheckDialog = asking === 'no-check' && (
    <Dialog label="Encounter check" onClose={() => setAsking(null)}>
      <p className="time-strip__notes">This mode has no wandering check, and none of your reminders is marked Encounter check.</p>
    </Dialog>
  );

  /**
   * Set the session number (FX2-14; 72-G2, G3): the running session's, else the latest's. No toast: the band shows the
   * number (92-7), and the Undo is the log's. The same number again changes nothing and says nothing.
   */
  async function setNumber(from: number, to: number) {
    setNumberOpen(false);
    if (from === to) return;
    await actOn(setSessionNumber, { campaignId: campaign.id, number: to });
  }

  /** Start session, or Resume session after a pause (B7): one tap; no toast, the band shows it (92-7), Undo in the log. */
  async function beginSession() {
    // A new campaign's first Start puts the party at the place picked on its card (#2381); with none it starts the session alone.
    // A second tap while the first is on its way (the place's own read included) does nothing.
    if (beginning.current) return;
    const first = firstStart.current?.pick() ?? null;
    if (first && 'why' in first) return refusal.refuse(first.why);
    beginning.current = true;
    try {
      const started = await actOn(startSession, { campaignId: campaign.id });
      if (started && first) await depart(first);
    } finally {
      beginning.current = false;
    }
  }

  // The Compact time strip (DG2): the mode and step, the pips and the main advance, on the GM's other screens. Its
  // advance runs the same procedure onto the same card (a toast says what came due, with Undo); "N on the card ·
  // Scene ›" goes to Scene to deal with it. The screen's own accent button stays the screen's: this one is secondary.
  if (compact) {
    if (!expedition || !mode) return null;
    const waiting = (weatherIn ? card.filter((l) => !l.key.startsWith('weather:')) : card).length;
    return (
      <section className="time-strip time-strip--compact" aria-label="Time" onClickCapture={refusal.heard}>
        <p className="time-strip__compact-title">{title}</p>
        <MainAdvance
          label={advanceLabel(mode, units)}
          quiet
          onTap={() => !heldByNight() && void withSeason((engine) => nextStep(engine), advanceLabel(mode, units), 'advance')}
        />
        {pips && <HourTrack pips={pips} stepWord={stepWord.charAt(0).toUpperCase() + stepWord.slice(1)} />}
        {waiting > 0 && onOpenScene && (
          <button type="button" className="button-quiet time-strip__to-scene" onClick={onOpenScene}>
            {`${waiting} on the card, Scene ›`}
          </button>
        )}
        {seasonDialog}
        {refusal.sheet}
      </section>
    );
  }

  // The GM's band, facts and session states (plan dec-9-the-whole-scene S1, S4, S9; page 16): they replace the strip's
  // head for the GM. Players keep today's head until their top is built (S15).
  // Depart is the accent in town only; downtime has none (page 16, T4 and T5).
  // What waits never takes it where the place page shows: its items are behind Notices and the "!", and Move on keeps
  // the accent (notices-for-the-gm, "Move on"; mc-27 as changed). Where the strip draws its own boxes (a town), the open
  // item holds it while it has an answer (S8); without the provider, while an encounter waits.
  const owner = accentOwner({ running: sessionNow === 'running', page: accentHeld, waiting: panelOn ? false : waitingAccent === undefined ? (waiting?.length ?? 0) > 0 : waitingAccent !== null, between: inTown });
  // The season in the date line as the old strip and the day's toast word it (lower case; small capitals draw it).
  const seasonWords = date?.season ? seasonName(date.season).toLowerCase() : null;
  // The part of the day in town (T4), where the town's mode steps by it.
  const townPart = inTown && isPartOfDay(pickedMode.step.unit) && units.day ? partOfDay(now, units) : null;
  // Weather as a fact: an expedition's, and on a town's page the town's. One that nothing asks for yet (a town with no
  // session running) is absent.
  const weatherNow = () =>
    weatherFact(
      weather.view.kind === 'in'
        ? { kind: 'in', result: weather.view.weather?.result ?? null, line: weather.view.lines[0] ?? null, icon: weather.view.weather ? weatherIconOf(weather.view.weather, weather.view.now.tags) : null }
        : (weather.view.kind === 'due' || weather.view.kind === 'waiting' || weather.view.kind === 'unset') && weather.view.asks
          ? // A player never gets the weather's table, not even its name (wr-1, S15).
            // His own Scene reads the dice from the table; a player's device has only the dice (`weather_die`).
            { kind: 'due', table: gm && weather.view.now.tableId ? (tables.get(weather.view.now.tableId)?.name ?? null) : null, die: weather.view.die ?? (gm && weather.view.now.tableId ? (tables.get(weather.view.now.tableId)?.die ?? null) : null) }
          : { kind: 'none' },
    );
  // A player's town weather stands on the town's page alone: another page of theirs has the road's (`pageFacts.townWeather`).
  const bandWeather = () => (!gm && 'expeditionId' in weather.view && weather.view.expeditionId === null ? null : weatherNow());
  const tileWeather = () => (sessionNow === 'none' ? null : weatherNow()) ?? (weatherRules ? NO_WEATHER : null);
  // What Set the date asks (mc-24): the date while it's unset; the hour play starts while the clock hasn't moved.
  // A new campaign's card (#2381) asks both until the clock moves, a date already set or the pack's own included.
  const asksTime = clockMoved === false && !expedition && !!units.day && !!units.hour;
  const asksDate = months.length > 0 && (!start || (firstScene && asksTime));
  const bandDate = {
    // The GM's: at the time his heading shows (DC4, #887).
    words: dateWords({ date: headingNow === now || !start ? date : dateOnClock(months, start, headingNow, 0, units), season: null, dayNumber: campaignDay(headingNow, units) }),
    season: date ? seasonWords : null,
    // While the date is unset the line is the tap (st-2): the calendar's start, or (no calendar) the hour play starts.
    // Set the date (S10, T6): one sheet for the day, the month and the hour play starts, asking only what's unknown.
    onSet: asksDate || asksTime ? () => setAsking('date') : null,
  };
  // The groups a viewer's facts speak of: every group for the GM (T7); a player's own group (page 18, PL6), or every
  // group for a player with nobody in the marching order.
  const factGroups = gm || myGroups.length === 0 ? groupsInPlay : myGroups;
  const factFlows = gm || myFlows.length === 0 ? flows : myFlows;
  // The light by group, for the Light fact and a player's Light pop-up (PL8).
  const lightGroups = factGroups.map((g) => ({
    group: g.number,
    name: groupName(g.number),
    dark: darkGroups.includes(g),
    lights: sceneNow.lights
      .filter((r) => g.ids.includes(r.light.id))
      .map((r) => ({ name: r.light.name, stepsLeft: r.stepsLeft, typeId: r.light.typeId })),
  }));
  const bandFacts: Fact[] =
    sessionNow === 'none'
      ? []
      : !expedition || !mode
        ? // The town's facts (T4): Weather and the part of the day; no Light (mc-69), no safety fact (the sun and moon
          // tile takes its place, S6), Lodging's place left free until it is tracked. Downtime's (T5): Weather alone.
          [bandWeather(), townPart ? partOfDayFact(townPart, partOfDay(now + units.partOfDay!, units), { advance: gm }) : null].filter((f): f is Fact => f !== null)
        : [
          bandWeather(),
          // A town's mode has no light fact (mc-69).
          isPartOfDay(mode.step.unit)
            ? null
            : lightFact({ stepWord, groups: lightGroups }),
          // A player's facts are the weather and the light alone (scene-build SB14, reading 9; #2178): a rest that is due
          // has its own tile (SB11), and an open encounter rule stands in the place's card.
          gm && rest ? restFact({ stepWord, day: restDay, off: restingOff, ruleWords: restEveryWords(mode.rest), groups: factFlows.map((f) => ({ group: f.group, name: groupName(f.group), open: f.open, stepsLeft: f.stepsLeft })) }) : null,
          (() => {
            if (!gm) return null;
            if (noneHere) return noneCheckFact(placeCheck?.switchedOff);
            const inForce = engine ? encounterCheckOf(engine) : null;
            if (!inForce) return null;
            return checkFact({ name: inForce.source === 'location' ? (placeCheck?.name ?? null) : null, eachMove: inForce.eachMove, every: inForce.check.every, chance: inForce.check.chance, fallbackUnit: stepWord });
          })(),
        ].filter((f): f is Fact => f !== null);
  // The table library ("Table library ›", the only place a pin is set): between expeditions only, since the ⋯ menu lost
  // its "Encounter tables" row (scene-build SB2; #1670).
  const tablesLibrary = <TablesLibrary tables={tables} pinned={pins ? new Set(pinIds) : null} onPin={(id, on) => void pinNow(id, on)} describe={describeRow} terrain={groundNow} links={settingLinks} />;
  const bandCheck = bandFacts.find((f) => f.id === 'check') ?? null;
  const bandPart = bandFacts.find((f) => f.id === 'part') ?? null;
  // The Rest fact's whole words head its sheet (tv-1: the tile may cut them).
  const bandRest = bandFacts.find((f) => f.id === 'rest') ?? null;
  const openFact = (id: Fact['id']) => {
    // The Weather fact opens its sheet (S10, T6): today's weather in plain words, and the roll when it is due.
    if (id === 'weather') setWeatherOpen(true);
    else if (id === 'light') setLightAbout(true);
    // The part of the day opens Advance time (the lead, 2026-11-15; its words in sceneTop.ts, PART_FACT_TAP).
    // A player's opens its words to read (S15: players don't move the clock).
    else if (id === 'part') setAsking(gm ? 'by' : 'part');
    else setAsking('check');
  };
  // gpp-12: Rest's waiting tag, on its item in the ⋯, while the rest the move brings waits for the Scene's read (DC4, MOVE_BRINGS).
  const restWaiting = followingLate && bandRest !== null && MOVE_BRINGS.has('rest');
  const lightRules = lightRuleLines(lightGroups, (id) => {
    const entry = entryByRef(setting?.all, 'lightType', id);
    return entry ? { name: entry.name, notes: entry.data.notes, packId: entry.packId } : undefined;
  });
  // Whether the current mode has a check that reads this town switch (onlyWhen), for the ⋯ items (sw-2).
  const usesSwitch = (which: keyof TownSwitches) => !!mode?.checks.some((c) => c.onlyWhen === which);
  const switchOffered = (which: keyof TownSwitches) => (expedition || inTown) && !page?.switches && (switches?.[which] || (!onTownPage && usesSwitch(which)));
  // The ⋯ menu (scene-build SB2; #1670; 97-G2), in the spec's order; a row stands only while it works, and a later
  // ticket's row goes under the line that names it. Camp is the band's Make camp, kept until the wilderness is designed.
  // Last, downtime's own rows, until its loop: Start and End downtime, +1 week, To day, none of them in a town (#2276; the
  // way out of Downtime there is Start expedition), and a town
  // switch the page doesn't draw.
  const menuRows: GmSceneMenuRows = [
    !!expedition && { id: 'end', icon: 'flag-objective', tone: 'land', words: 'End expedition', unavailable: nightHoldsEnd, onTap: () => !endHeldByNight() && !heldBySave(true) && void endExpeditionTap() },
    // Only while a session runs (p2p-4), and not over the end's own card.
    canDepart && { id: 'depart', icon: 'journey', tone: 'land', words: DEPART_LABEL, onTap: departTap },
    session
      ? // No toast: the Move on tile offers Resume (92-7); the Undo is in the log.
        { id: 'session', icon: 'power-button', tone: 'muted', words: 'End session', onTap: () => !heldBySave(true) && void actOn(endSession, { campaignId: campaign.id, session }) }
      : { id: 'session', icon: 'campfire', tone: 'muted', words: sessionNow === 'none' ? 'Start session' : 'Resume session', onTap: () => !heldBySave(true) && void beginSession() },
    // Rest: on an expedition only; its sheet asks how long (SB26, #1805). It waits while the move's read is out (DC4).
    !!expedition && { id: 'rest', icon: 'night-sleep', tone: 'time', words: 'Rest', unavailable: nightHolds, onTap: () => !heldByNight() && setRestLengths({ start: null }), waiting: restWaiting },
    sessionNow === 'running' && !!campRule && { id: 'camp', icon: 'camping-tent', tone: 'time', words: 'Camp', unavailable: nightHolds, onTap: () => !heldBySave() && campTap() },
    // The GM's exception (lu-28, LU6).
    { id: 'xp', icon: 'crown', tone: 'people', words: 'Grant XP', onTap: () => setAsking('giveXp') },
    // Forward by an amount, or back by whole moves of the clock (#1682); the time diagram's tap opens the same.
    { id: 'advance', icon: 'hourglass', tone: 'time', words: 'Advance time', onTap: () => setAsking('by') },
    // Timers (SB19; #1687).
    openTimers && { id: 'timers', icon: 'stopwatch', tone: 'time', words: 'Timers', onTap: openTimers },
    !!page?.split && { id: 'split', icon: 'marching', tone: 'people', words: 'Split party', unavailable: nightHolds, onTap: () => !heldByNight() && page.split?.() },
    // Hooks and rumours (SB13).
    { id: 'hooks', icon: 'stabbed-note', tone: 'people', words: 'Hooks and rumours', onTap: () => setAsking('hooks') },
    // The way of exploring (SB1), the last of the spec's rows: always there (scn-12; 97-G46, #1680).
    { id: 'exploration', icon: 'leather-boot', tone: 'land', words: 'Exploration', ...(page?.exploring?.way ? { now: CHOICE_NAMES[choiceNow(page.exploring.way, page.exploring.groupLabel, expedition && { current: expedition.mode, modes: exploration.modes })] } : {}), onTap: () => page?.setExploringOpen(true) },
    inTown && !onTownPage && { id: 'downtime', icon: 'scene', tone: 'time', words: 'Start downtime', onTap: () => void beginDowntime() },
    inDowntime && !onTownPage && { id: 'downtime', icon: 'flag-objective', tone: 'time', words: 'End downtime', onTap: () => void finishDowntime() },
    // Downtime's other moves (page 16, T5). Downtime's top is provisional (dw-1).
    inDowntime && !onTownPage && { id: 'week', icon: 'fast-forward-button', tone: 'time', words: '+1 week', onTap: () => void downtime(units.week!, '1 week') },
    inDowntime && !onTownPage && { id: 'day', icon: 'calendar', tone: 'time', words: 'To day', onTap: () => setAsking('day') },
    // The town switches (sw-2) where the page draws no Safety and encounters: one left on is never stuck.
    switchOffered('outDay') && { id: 'outDay', icon: 'scene', tone: 'muted', words: `${OUT_DAY}: ${switches?.outDay ? 'On' : 'Off'}`, onTap: () => void flipSwitch('outDay', !switches?.outDay) },
    switchOffered('activeNight') && { id: 'activeNight', icon: 'darkness', tone: 'muted', words: `${ACTIVE_NIGHT}: ${switches?.activeNight ? 'On' : 'Off'}`, onTap: () => void flipSwitch('activeNight', !switches?.activeNight) },
  ];
  const menu = gm && (
    <MoreMenu label="Time options">
      <MenuItems>
        <GmSceneMenu rows={menuRows} />
        {/* What players still see of a pack that lost it (#2083): there only when there is something to hide. */}
        <StillShownItem db={db} user={user} campaignId={campaign.id} onOpen={setStillShown} />
      </MenuItems>
    </MoreMenu>
  );
  const advanceNow = () => void withSeason((engine) => nextStep(engine), advanceLabel(mode!, units), isPartOfDay(mode!.step.unit) ? 'partOfDay' : 'advance');
  // The one step: the folded strip's (FB-6; 94-4); on the GM's page Move on's, or under the card in a town (#1669).
  const stepButton = (
    <>
      {sessionNow === 'running' && expedition && mode && <NextTurnButton label={advanceLabel(mode, units)} accent={false} onTap={() => !bandHeld && !unitHeld && !heldByNight() && advanceNow()} />}
      {/* In town (T4) the step reads "Advance time" whatever its length (ic-5); the mode's own words stay for the log. */}
      {sessionNow === 'running' && inTown && !ended && <NextTurnButton label={TOWN_STEP_LABEL} accent={false} onTap={() => !bandHeld && void stepInTown()} />}
      {/* Downtime (page 16, T5): "Next day", no accent; +1 week and To day… are in ⋯. Downtime's top is a placeholder
          (dw-1) and will be redesigned with lodging and activities. */}
      {sessionNow === 'running' && inDowntime && !ended && <NextTurnButton label="Next day" accent={false} onTap={() => !bandHeld && void downtime(units.day!, '1 day')} />}
    </>
  );
  // The strip's own row where the page doesn't stand (its groups can't be read, or the strip stands alone): what the page's
  // tiles hold, so the clock and the session are never out of reach.
  const stripRow = !page?.stands && (
    <div ref={folding?.setFirst} className="time-strip__controls">
      {sessionNow === 'running' && expedition && mode && <BandTool label="Encounter check" icon={<UiIcon name={ENCOUNTER_MARK} size={24} />} onTap={() => !bandHeld && checkNowNow()} />}
      {sessionNow !== 'running' && <SessionButton resume={sessionNow !== 'none'} accent={owner === 'session'} onTap={() => !bandHeld && void beginSession()} />}
      {stepButton}
    </div>
  );
  // What waits (S8b; st-1, wy-1; notices-for-the-gm): where the GM's place page shows, the reminder card's lines, the
  // rest, the hit and the lights are items behind Notices and the "!", and their boxes leave the page; elsewhere (a
  // town) the strip draws today's boxes.
  const waitingOn = gm && !compact && panelOn;
  /**
   * A check that is a roll on its table (p2p-19, B9; page 24, WY1b): the GM tapped the rolled row in its card. Today's two
   * commands, as a hit and its tapped row are recorded from the tables full screen: the check's result (check.record,
   * a hit: with no chance the table is always rolled) and the row read (check.setRoll). No new command. The toast never
   * says "a hit" (p2p-19: there is no hit or miss): "14–15: A seal, curious", as a tapped row says it. Its Undo
   * takes back both, the row first. `fromCard` false: the check was not on the card (the Encounter tile's table with none
   * due, #1678), so its Undo puts none there.
   */
  async function rollRow(line: CardLine, tap: TableTap, fromCard = true) {
    if (!line.check || rollingRow.current) return;
    rollingRow.current = true;
    // The pop-up closes on the tap, before the commands are saved (sf-5: the tap is the answer, at once). So a tap that
    // isn't saved says which row it was, and the check stays on its card for Roll… again.
    setRollingKey(null);
    const unsaved = (why: string) => `${tap.roll}: ${tap.words} wasn't saved. ${why}`;
    if (busy.current) {
      rollingRow.current = false;
      show({ text: unsaved('Another change was still saving. Tap Roll to try again.'), error: true });
      return;
    }
    try {
      const command = line.check.now ? recordCheckNow : line.check.again ? recordCheckAgain : recordCheck;
      const recorded = await actOn(
        command,
        {
          campaignId: campaign.id,
          record: { checkKey: line.key, name: line.name, source: line.check.source, outcome: 'hit', modifiers: line.check.modifiers, note: null, secret: line.check.secret },
        },
        unsaved,
      );
      if (!recorded) return;
      const result = recorded.value;
      if (hitQueuesEncounter(line.check, reminders)) await act(queueEncounter, { campaignId: campaign.id, result });
      const set = await actOn(setCheckRoll, { campaignId: campaign.id, result, tableId: tap.table.id, roll: tap.roll, rowText: tap.rowText });
      const saved = set?.value ?? null;
      setCard((c) => takeOne(c, line.key));
      setRecorded((m) => new Map(m).set(line.key, saved ? `Rolled: ${tap.rowText}` : 'Rolled'));
      setHit({ line, result: saved ?? result });
      const restore = () => {
        if (fromCard) setCard((c) => mergeCard(c, [{ ...line, count: 1 }]));
        setHit(null);
        setTablesOpen(false);
      };
      show({
        text: `${saved ? `${tap.roll}: ${tap.words}` : `${line.name}: the row wasn't saved`}${(saved ?? result).revealed ? ', players see it' : ''}`,
        onUndo: () => void (set ? undoNewest('check.setRoll', set.on, () => void undoNewest(command.name, recorded.on, restore)) : undoNewest(command.name, recorded.on, restore)),
      });
    } finally {
      rollingRow.current = false;
    }
  }

  const cardShown = weatherIn ? card.filter((l) => !l.key.startsWith('weather:')) : card;
  const cardRoll: CardRoll = { openKey: rollingKey, onClose: () => setRollingKey(null), tables, describe: describeRow, loadResolved };
  const cardActions = {
    onHit: (line: CardLine) => void record(line, 'hit'),
    onMiss: (line: CardLine) => void record(line, 'miss'),
    onDone: (line: CardLine) => setCard((c) => takeOne(c, line.key)),
    onAllDone: () => setCard((c) => allDone(c)),
    onModifier: (line: CardLine, label: string, add: number) => setCard((c) => c.map((l) => (l.key === line.key ? addHandModifier(l, label, add) : l))),
    onRecharge: confirmRecharge,
    // The weather line opens the Weather sheet (S10), whose table's row the GM taps to enter today's weather.
    onRoll: (line: CardLine) => (line.key.startsWith('weather:') ? setWeatherOpen(true) : setRollFor(line)),
    onCheckAgain: (line: CardLine) => setCard((c) => checkAgain(c, line.key)),
    // A roll on its table (B9; sf-5, page 44 EN2): Roll… opens the table's pop-up; a tap on its row is the answer.
    onRollCheck: (line: CardLine) => setRollingKey(line.key),
    onRollRow: (line: CardLine, tap: TableTap) => void rollRow(line, tap),
    onDismissCheck: dismissCheck,
  };
  /**
   * What the Encounter tile's Table tab opens on (97-G11): the check that is due, else the one a tapped row would make now
   * (the hour's; `checkNow`), with its odds, when it is rolled, and its tables by the ground, the likely one first. A
   * place's own tables stand alone.
   */
  function encounterNow(): EncounterNow {
    const line = dueLine(null);
    const base = gm ? checkEngine(running()) : null;
    const prompts = base ? checkNow(base).prompts.flatMap((p) => (p.kind === 'check' ? [p] : [])) : [];
    const due = line?.check?.hit.candidates.length ? line.check.hit : null;
    const modeHits = prompts.flatMap((p) => (p.source === 'mode' ? [p.hit] : []));
    const offers = (due ? [due] : modeHits).map(regionsOfHit);
    const candidates = [...offers.flatMap((o) => o.candidates), ...(due ? [] : sceneCandidates)];
    const list = whichTables({ pins: [], candidates, known: knownTable, seasonName });
    const first = due ?? modeHits[0];
    const regional = [...new Set(candidates.flatMap((c) => (c.why === 'region' ? [c.tableId] : [])))];
    // A place's own tables stand alone: the mode's, kept in the list with no tag (d5-13), are not this place's.
    const rows = list.rows.some((row) => row.why !== null) ? list.rows.filter((row) => row.why !== null) : list.rows;
    return {
      tables: rows.map((row) => row.tableId),
      missing: list.missing,
      tie: list.tie,
      missingRegion: regional.length > 1 ? regional.filter((id) => list.missing.includes(id)) : [],
      regions: offers.find((o) => o.regions)?.regions ?? null,
      column: first ? (first.column ?? first.columns[0] ?? null) : sceneColumn,
      ground: groundNow,
      check: base && !noneHere ? checkWords(base, line?.check ?? prompts[0] ?? null) : null,
    };
  }

  /**
   * "2 in 6, every day." and the die, of the check asked (its odds are the ground's); of the check in force where none is
   * asked, or where it is a reminder of the GM's own.
   */
  function checkWords(base: Running, asked: { checkId: string; source: 'mode' | 'location' | 'gm'; chance: Chance | null } | null): EncounterNow['check'] {
    const inForce = encounterCheckOf(base);
    const own = asked?.source === 'mode' ? mode?.checks.find((c) => c.id === asked.checkId) : undefined;
    const every = own ? own.every : inForce?.check.every;
    if (every === undefined) return null;
    const when = checkWhenWords({ eachMove: !own && inForce?.eachMove === true, every }, stepWord);
    if (!when) return null;
    const odds = asked && (own || asked.source === 'location') ? asked.chance : (inForce?.check.chance ?? null);
    const chance = checkChanceWords(odds);
    return { words: chance ? `${chance}, ${when.charAt(0).toLowerCase()}${when.slice(1)}.` : `${when}.`, die: odds?.die ?? null };
  }

  /**
   * The place's check for a whole night (nrs-3): the one its hours roll, with the odds the Encounter tile has. Null with
   * encounters off where the party is, with no check by night, or with one that has no odds.
   */
  function nightCheck(): string | null {
    const base = noneHere ? null : running();
    const asked = base && checkNow({ ...base, situation: { ...base.situation, night: true } }).prompts.find((p) => p.kind === 'check');
    return nightCheckWords(asked?.kind === 'check' ? asked.chance : null);
  }
  // One glow: while the group has an encounter open, its night's tile waits (SB26).
  const nightWaits = nightHere !== undefined && [...(waiting ?? []), ...(metCards ?? [])].some((card) => whoIsInEncounter(groupsInPlay, card).some((id) => groupsInPlay.find((g) => g.number === nightGroup)?.ids.includes(id)));

  const cardItemsShown = cardShown;
  // The Encounter tile's glow (SB7, #1678): the encounter checks due. The narrowest rule decides: with encounters off where
  // the party is, a line that came due before the switch glows no more; it stays on the card.
  const checksDue = noneHere ? [] : cardShown.filter((l) => l.decision === 'check' && l.check?.encounter && !l.check.lost).map((l) => l.key);
  const stepsByPart = !expedition || isPartOfDay(mode?.step.unit ?? '');
  const cardClearable = cardItemsShown.some((l) => l.decision !== 'check' && l.decision !== 'recharge');
  const accentOn = (id: string) => owner === 'waiting' && waitingAccent === id;
  // The lights' lines are the light's items (below), not reminders.
  const isLightLine = (line: CardLine) => line.key.startsWith('light-low:') || line.key.startsWith('light-out:');
  const lineItems: WaitingSourceItem[] = waitingOn
    ? cardItemsShown
        .filter((line) => !isLightLine(line))
        .map((line): WaitingSourceItem => {
          const id = `card:${line.key}`;
          const weatherLine = line.key.startsWith('weather:');
          const first = firstAnswer(line);
          // The weather's Enter… always opens today's entry, never a silent Done (#859's review).
          const answer = {
            onAction: () =>
              weatherLine
                ? cardActions.onRoll(line)
                : first.id === 'hit'
                  ? cardActions.onHit(line)
                  : first.id === 'rollCheck'
                    ? // A roll on its table (B9; WY1b): its card opens, with the table in it; a table the setting
                      // lacks takes the hit's way, as the card's own button does.
                      tables.has(line.check?.hit.tables[0] ?? '')
                      ? (cardActions.onRollCheck(line), openWaitingRow?.(id))
                      : cardActions.onHit(line)
                  : first.id === 'again'
                    ? cardActions.onCheckAgain(line)
                    : first.id === 'recharge'
                      ? void cardActions.onRecharge(line)
                      : first.id === 'roll'
                        ? cardActions.onRoll(line)
                        : cardActions.onDone(line),
          };
          return {
            id,
            // The weather's roll, named as T2 draws it; its Enter… opens the Weather sheet (S10, T6). A check that rolls its
            // table is one encounter's card (sf-4; page 44, EN1 A): the crossed swords, named by its table.
            kind: weatherLine ? 'weather' : rollsTable(line) ? 'encounter' : 'reminder',
            title: weatherLine ? 'Weather: to roll' : rollsTable(line) ? rollTitle(line, tables) : `${line.name}${line.count > 1 ? ` ×${line.count}` : ''}`,
            // Every answer with its icon (S17): Enter… and Enter roll… the rolling dice, Done the tick (page 16, T2); Hit,
            // Check again and Recharge ic-6's (page 21, SI2).
            actions: [weatherLine ? { id: 'roll', label: 'Enter', icon: 'rolling-dices' } : { id: first.id, label: first.label, icon: first.icon }],
            ...answer,
            card: (
              <ReminderCard
                title={cardTitle}
                card={[line]}
                stepSeconds={perStep}
                startedAt={expedition ? stepsFromOf(expedition) : null}
                stepWord={stepWord}
                pace={mode?.pace ?? 'turn'}
                single={{ accent: accentOn(id), clearable: cardClearable }}
                roll={cardRoll}
                {...cardActions}
              />
            ),
          };
        })
    : [];
  // The light's item (notices-for-the-gm, "The light's item"; 92-5, 92-P2; review Important 1, ⚑ 1): one for each lit
  // light that goes out this turn or next, from its time left (as the player's "!" reads it, whatever its pack's
  // warning), and one for each light that burnt out with the step (its `light-out:` line). "Got it" sets the item aside
  // until the light's next stage (this turn after next, or relit), and clears the light's running-low line with it.
  const lightAnswer = (light: PartyLight, due: 'this' | 'next') => `${light.id}:${light.litAt}:${due}`;
  const lightItems: WaitingSourceItem[] = waitingOn
    ? [
        ...sceneNow.lights.flatMap(({ light, stepsLeft: left }) => {
          const due = lightDueIn(left);
          if (due === null || lightsAnswered.includes(lightAnswer(light, due))) return [];
          const low = cardItemsShown.find((line) => line.key === `light-low:${light.id}`);
          return [{ id: `light:${light.id}`, title: lightItemTitle(light.who, light.lightName, due, light.spell), answer: lightAnswer(light, due), prefix: `${light.id}:`, line: low ?? null }];
        }),
        ...cardItemsShown
          .filter((line) => line.key.startsWith('light-out:'))
          .map((line) => ({ id: `light:${line.key}`, title: line.light ? lightItemTitle(line.light.who, line.light.lightName, 'out', line.light.spell) : line.name, answer: null, prefix: '', line })),
      ].map(({ id, title, answer, prefix, line }): WaitingSourceItem => {
        const gotIt = () => {
          if (answer) setLightsAnswered((seen) => [...seen.filter((key) => !key.startsWith(prefix)), answer]);
          if (line) setCard((c) => takeOne(c, line.key));
        };
        return {
          id,
          kind: 'light',
          title,
          actions: [{ id: 'done', label: 'Got it', icon: 'check-mark' }],
          onAction: gotIt,
          card: (
            <section className="waiting-rest" aria-label={title}>
              <h3 className="waiting-rest__title">{title}</h3>
              <StackedButton icon="check-mark" label="Got it" aria-label={`Got it, ${title}`} variant="secondary" onClick={gotIt} />
            </section>
          ),
        };
      })
    : [];
  // A rest that has its answer waits for no one (#1505): its item leaves; an open sheet stays.
  const restItems: WaitingSourceItem[] = waitingOn
    ? waitingFlows.map((flow): WaitingSourceItem => {
        const id = `rest:${flow.group}`;
        const title = `${splitFlows ? `${groupName(flow.group)}: ` : ''}Rest is due`;
        const words = restWaitsWords(flow);
        return {
          id,
          kind: 'rest',
          title,
          words,
          // ic-4 (2026-11-14): "Answer…" with the scroll and quill (it was night-sleep), its words unchanged.
          actions: [{ id: 'answer', label: 'Answer', icon: 'scroll-quill' }],
          onAction: () => setRestSheet(true),
          card: (
            <section className="waiting-rest" aria-label={title}>
              <h3 className="waiting-rest__title">{title}</h3>
              <p className="waiting-rest__words">{words}</p>
              <StackedButton icon="scroll-quill" label="Answer" aria-label={`Answer, ${title}`} variant={accentOn(id) ? 'primary' : 'secondary'} onClick={() => setRestSheet(true)} />
            </section>
          ),
        };
      })
    : [];
  // A split party's notices are those of the group on the page (SB2).
  const restNoticesAll = gm && !compact ? restNotices(flows, rests) : [];
  // The hit: today's hit panel, whole, as the first encounter item (it is what the check just brought). One encounter,
  // one card (sf-4; page 44, F5 a): a hit that queued an encounter has that encounter's card alone, which carries
  // "Reveal…" and "Message…"; the hit's own item (and, where no panel shows, its card) stands only for a hit that queues
  // none.
  const hitAlone = gm && hit !== null && !(hit.line.check && hitQueuesEncounter(hit.line.check, reminders));
  const hitItems: WaitingSourceItem[] =
    hitAlone && hit
      ? [
          {
            id: `hit:${hit.result.id}`,
            kind: 'encounter',
            title: hitTitle(hit.line),
            ...(hit.result.rowText ? { words: hit.result.rowText } : {}),
            actions: [{ id: 'done', label: 'Done', icon: 'check-mark' }],
            onAction: () => {
              setHit(null);
              setTablesOpen(false);
            },
            card: (
              <HitPanel
                line={hit.line}
                rowText={hit.result.rowText}
                onTables={tables.size > 0 ? () => setTablesOpen(true) : undefined}
                onClose={() => {
                  setHit(null);
                  setTablesOpen(false);
                }}
                hidden={!hit.result.revealed}
                onReveal={() => void reveal()}
                onSend={messaging ? (words) => messaging.open({ kind: 'new', text: words }) : undefined}
                accent={accentOn(`hit:${hit.result.id}`)}
              />
            ),
          },
        ]
      : [];

  // The card after an expedition ends (S19; ap-11, page 16 T11 to T11d): the GM's alone, an item of "Waiting for you"
  // (first of everything), registered whether or not a panel shows, so it holds the accent there or, while none shows
  // (a town, until 5t), where the strip stands. Its answer is Done; its Undo, in its head, is the end's alone.
  const endShown = endCardFor(gm, ended);
  const endId = endShown ? `end:${endShown.id}` : null;
  const endItems: WaitingSourceItem[] =
    endShown && endId
      ? [
          {
            id: endId,
            kind: 'expeditionEnd',
            title: 'Expedition ended',
            words: tookWords(endShown),
            actions: [{ id: 'done', label: 'Done', icon: 'check-mark' }],
            onAction: () => setEnded(null),
            card: (
              <EndSummary
                db={db}
                user={user}
                campaign={campaign}
                expedition={endShown}
                setting={setting}
                clockNow={clock?.seconds ?? null}
                // The day the share-out is given, kept on each record for the player's Last share-out (LU13, lu-37).
                shareWhen={bandDate.words}
                whoWentRows={gmOnStore ? (gmPlace?.whoWent ?? null) : undefined}
                act={act}
                actOn={actOn}
                undoNewest={(type, on) => void undoNewest(type, on)}
                // Without a provider (no panel anywhere) nothing else claims the accent while the card is up.
                accent={waitingAccent === undefined ? owner !== 'session' : accentOn(endId)}
                onUndo={() => void undoNewest(endedBy.current, endRow.current, () => setEnded(null))}
                onAnswer={async (safe) => {
                  const done = await act(answerSafePlace, { campaignId: campaign.id, expedition: endShown, safe });
                  if (done) setEnded(done);
                }}
                onDone={() => setEnded(null)}
                staying={endShown.endedSafe === true && !notYet && inTown && !onTownPage ? <StayingAWhile onStart={() => void beginDowntime()} onNotYet={() => setNotYet(true)} /> : null}
              />
            ),
          },
        ]
      : [];

  // Depart (S5; SB2, #1695; page 97, 97-G55): Start expedition's sheet asks Where, and the way of exploring where no mark covers
  // the place (`StartExpedition`); it hands back the place, the mode to store and the GM's way. The hour is known between
  // expeditions, so it is not asked (mc-24). In town and in downtime.
  // From a town (#2254, #2255) it says also who goes, and with Fast travel how many days the road takes.
  async function depart({ place: picked, words: where, mode: startMode, exploration: way, who = null, days = null }: StartPick & Partial<TownStartPick>) {
    if (picked.kind === 'other' && picked.name.trim().length > PLACE_NAME_MAX) return refusal.refuse(`A place's name is at most ${PLACE_NAME_MAX} characters.`);
    const entry = picked.kind === 'pack' ? await readableEntryAtHand(db, { userId: user.id, campaignId: campaign.id }, picked.place.packId, picked.place.entryId) : null;
    if (picked.kind === 'pack' && !entry) return refusal.failed(PLACE_GONE);
    // A second tap while a command runs (act would answer null, busy) leaves the hold to the call that set it.
    if (busy.current) return;
    // st-11: the band holds from here until the reload lands.
    setHeldUntil(Infinity);
    const input = {
      campaignId: campaign.id,
      mode: startMode.id,
      placeId: picked.kind === 'place' ? picked.place.id : null,
      packEntry: entry,
      regionalTables: regionalTablesOfRulesSets(setting),
      ...(way ? { exploration: way } : {}),
      ...(who ? { who } : {}),
    };
    const start = days === null ? startExpedition : fastTravel;
    const started =
      days === null
        ? await actOn(startExpedition, { ...input, place: picked.kind === 'other' ? picked.name : null })
        : await actOn(fastTravel, { ...input, travelSeconds: days * (units.day ?? 86_400) });
    if (!started) {
      setHeldUntil(null);
      return;
    }
    // The party is there: the place picked on a new campaign's first Scene is forgotten (#2381).
    keepFirstPlace(campaign.id, null);
    // The place picked, for the heading at once (st-1); the start place's read confirms it.
    const named = picked.kind === 'other' ? picked.name.trim() : picked.place.name;
    setStartPlaceOf({ trip: started.value.id, place: named ? { name: named, mode: startMode.id } : null });
    // Every read begun until now (the command's own included) releases it only by showing the expedition (st-11).
    setHeldUntil(gmOnStore ? gmSceneReads(db, user.id, campaign.id).sent : readsBegun.current);
    setAsking(null);
    // The band shows the expedition (92-7): no toast, Undo in the log. Where it started is out of sight (the band never
    // names the place, st-1, la-15), and so are pieces a return visit shows the players again: either keeps the toast,
    // with Undo (92-9).
    if (where || started.value.backShown > 0)
      show({ text: `Started an expedition: ${startMode.name}${where ? `, ${where}` : ''}${shownAgainWords(started.value.backShown)}`, onUndo: () => void undoNewest(start.name, started.on) });
  }
  // Give XP or a level (LU6, #829; 75-G1, G2, P5, P6): the GM's XP to characters at once, or into party XP.
  const giveXpDialog = asking === 'giveXp' && gm && (
    <SheetScope.Provider value>
      <GiveXp
        db={db}
        campaignId={campaign.id}
        setting={setting}
        run={(command, input, reason) => actOn(command, input, undefined, { reason })}
        undo={(type, on) => void undoNewest(type, on)}
        onClose={() => setAsking(null)}
      />
    </SheetScope.Provider>
  );
  const hooksDialog = asking === 'hooks' && gm && <HooksAndRumours db={db} user={user} campaignId={campaign.id} units={units} at={placeHere?.entry} onClose={() => setAsking(null)} />;
  // Started after all (the GM's other device, or a way of exploring that couldn't be kept): the sheet goes for good.
  if (asking === 'depart' && expedition) setAsking(null);
  const townHeld = gmValue?.town;
  const departDialog = asking === 'depart' && gm && !expedition && (onTownPage ? (
    <TownStart
      db={db}
      campaignId={campaign.id}
      modes={setting ? exploration.modes : null}
      recent={gmPlace?.recentRows ?? recentRows}
      townId={(page?.group == null ? undefined : townsHere?.get(page.group)) ?? null}
      people={marchers.filter((m) => m.kind === 'pc' && !m.archived).map((m) => ({ id: m.id, name: m.name, portraitAssetId: m.portraitAssetId ?? null, inTown: !townHeld || townHeld.where.has(m.id) }))}
      firstId={suggestedPlace}
      onReadRules={() => setRulesAsked((n) => n + 1)}
      onStart={depart}
      onClose={() => setAsking(null)}
    />
  ) : (
    <StartExpedition db={db} campaignId={campaign.id} modes={setting ? exploration.modes : null} recent={recentRows} first={firstScene ? firstPlaceOf(campaign.id) : null} onReadRules={() => setRulesAsked((n) => n + 1)} onStart={(pick) => void depart(pick)} onClose={() => setAsking(null)} />
  ));
  // Between expeditions no page of the GM's shows what players suggest: in a town they suggest a place to go to (#2255).
  const townSuggestions = gm && onTownPage && !expedition && sessionNow === 'running' && page?.group != null && (
    <GmSuggestions
      db={db}
      user={user}
      campaignId={campaign.id}
      group={page.group}
      night={false}
      onTravel={(place) => {
        if (heldBySave()) return;
        setSuggestedPlace(place?.id ?? null);
        setAsking('depart');
      }}
    />
  );
  if (asking === 'end' && !expedition) setAsking(null);
  const endDialog = asking === 'end' && gm && expedition && (
    <EndExpedition
      db={db}
      campaignId={campaign.id}
      recent={gmPlace?.recentRows ?? recentRows}
      current={[...(gmPlace?.groupPlaces?.values() ?? [])].find((g) => g.placeId === page?.exploring?.placeId)?.place ?? null}
      units={units}
      onEnd={(place, days) => void endAtPicked(place, days)}
      onClose={() => setAsking(null)}
    />
  );
  // The Weather sheet (S10, T6): the GM's, from the Weather fact or Waiting for you's "Weather: to roll".
  const weatherSheet = weatherOpen && gm && (
    <WeatherSheet
      db={db}
      user={user}
      view={weather.view}
      tables={tables}
      onChanged={weather.reload}
      onClose={() => setWeatherOpen(false)}
      onWhichSeason={
        months.length > 0 && seasonsOf(months).length > 0
          ? () => {
              setWeatherOpen(false);
              askSeason();
            }
          : undefined
      }
    />
  );
  // Set the date (S10, T6): the band's date line while the date is unset, or while the clock hasn't moved.
  const dateSheet = asking === 'date' && gm && (asksDate || asksTime) && (
    <SetDateSheet
      months={months}
      start={asksDate ? { ask: true, from: startSaid } : { ask: false }}
      time={asksTime ? (startTimeOf(settings?.startTime) ?? DEFAULT_START_TIME) : null}
      hoursInDay={units.day && units.hour ? Math.floor(units.day / units.hour) : 24}
      minutesInHour={units.hour ? Math.floor(units.hour / 60) : 60}
      onSave={saveDateSheet}
      onClose={() => setAsking(null)}
    />
  );
  // The session's number, the GM's tap to change it (FX2-14; 72-G2).
  const shownNumber = session?.number ?? scene.lastSession ?? null;
  const numberSheet = numberOpen && gm && shownNumber !== null && (
    <SessionNumberSheet db={db} campaignId={campaign.id} sessionId={session?.id ?? null} number={shownNumber} onSet={(to) => void setNumber(shownNumber, to)} onClose={() => setNumberOpen(false)} />
  );
  // The header (scene-build SB2; #1670; 97-G2, 97-G40, 97-P3), the GM's and the players': "Session 12, turn 148", the time
  // diagram, "Day 14, 14 Thawmonth", and the GM's ⋯. At the time his heading shows (DC4). The turn only while a session
  // runs on an expedition; a method that counts days has none here, as the day stands at the right.
  const turnNow = sessionNow === 'running' && expedition && mode ? stepOfLine(headingTitle, mode.name) : null;
  const header = (
    <SceneHeaderParts
      session={{
        session: sessionNow !== 'none' && shownNumber !== null ? `Session ${shownNumber}` : null,
        turn: onTownPage || turnNow === headingTitle || mode?.step.unit === 'day' ? null : turnNow,
        onNumber: gm ? () => setNumberOpen(true) : null,
        returnedAt: clockTap.returnedAt,
      }}
      date={{ day: `Day ${campaignDay(headingNow, units)}`, date: date ? bandDate.words : null, season: bandDate.season, onSet: gm && !firstScene ? bandDate.onSet : null, returnedAt: clockTap.returnedAt }}
      diagram={units.day ? <TimeDiagram seconds={headingNow} units={units} hours={units.hour !== undefined} onAdvance={gm && clock ? () => setAsking('by') : undefined} /> : null}
      menu={menu}
    />
  );
  // The Scene's name for a screen reader: what is played and its turn. The header shows it in three places.
  const pageHeading = <h2 className="visually-hidden">{bandTitleNow}</h2>;
  // The folded header's parts (FB-6): the turn ("Turn 1" on a phone, ff-5) and the step. In a town, the session alone in
  // the header's own face, and no step (#2276; twn-2, twn-8).
  const foldedTurn = phoneNow ? shortTurn(turnNow, bandTitleNow) : bandTitleNow;
  const foldedHeader = folding && (
    <>
      {folding.turnSlot && createPortal(onTownPage ? <span className="scene-bar__session">{sessionNow !== 'none' && shownNumber !== null ? `Session ${shownNumber}` : 'No session yet'}</span> : foldedTurn, folding.turnSlot)}
      {folding.nextSlot && !onTownPage && createPortal(<BookFaces>{stepButton}</BookFaces>, folding.nextSlot)}
    </>
  );
  // Between expeditions the few facts stand centred (ap-8; T4, T5), then the strip (S7, mc-53). Weather is the page's tile.
  // Before the party has set out once, the first card stands there alone (#2381).
  const startsAt = startTimeOf(settings?.startTime);
  const clockWords = startsAt && `${String(startsAt.hour).padStart(2, '0')}:${String(startsAt.minute).padStart(2, '0')}`;
  const dateOwed = asksDate && !start;
  const timeHint = clockWords ? `Starts at ${clockWords}${dateOwed ? '. Set the date' : ''}` : asksDate ? 'Set the date and the time of day' : 'Set the time of day';
  const whenHint = asksTime ? timeHint : dateOwed ? 'Set the date' : 'Move the time on';
  const betweenParts = firstScene ? (
    <FirstScene
      db={db}
      campaignId={campaign.id}
      modes={setting ? exploration.modes : null}
      recent={recentRows}
      onReadRules={() => setRulesAsked((n) => n + 1)}
      when={{ name: [`Day ${campaignDay(headingNow, units)}`, date ? bandDate.words : null].filter(Boolean).join(', '), hint: whenHint, onSet: bandDate.onSet ?? (() => setAsking('by')) }}
      onSetOut={sessionNow === 'running' ? () => !heldBySave() && setAsking('depart') : null}
      start={firstStart}
    />
  ) : !expedition && (
    <>
      <FactsRow facts={page?.stands ? bandFacts.filter((f) => f.id !== 'weather') : bandFacts} onOpen={openFact} centred waiting={followingLate ? MOVE_BRINGS : undefined} />
      <ProcedureStrip steps={strip.steps} onOpen={setStepOpen} />
    </>
  );
  const gmPart = (
    <BookFaces>
      <GmSceneNowOffer
        now={{
          weather: tileWeather(),
          dark: darkGroups.map((g) => g.number),
          lightsWait: expedition && followingLate ? groupsInPlay.filter((g) => lights?.some((l) => g.ids.includes(l.id))).map((g) => g.number) : [],
          step: mode && !stepsByPart ? advanceLabel(mode, units) : null,
          checks: checksDue,
          session: sessionNow === 'running' ? null : sessionNow === 'none' ? 'start' : 'resume',
          encounter: encounterNow(),
          nights: expedition ? [...nights.keys()] : [],
          depart: canDepart,
          town: townNow(),
        }}
      />
      {stripRow}
      {!page?.stands && betweenParts}
      {page?.timeSlot && stepsByPart && createPortal(<BookFaces>{betweenParts}{stepButton}</BookFaces>, page.timeSlot)}
      {stepOpen && <RuleSheet placeName="" name={stepOpen.name} blocks={blocksOfRead(stepOpen.text)} onClose={() => setStepOpen(null)} />}
      {/* The header's own sheets, inside the book's faces with it (bs-1). */}
      {campDialog}
      {noCheckDialog}
      {whyDialog}
      {departDialog}
      {townSuggestions}
      {endDialog}
      {giveXpDialog}
      {hooksDialog}
      {weatherSheet}
      {dateSheet}
      {numberSheet}
    </BookFaces>
  );

  // The players' part (scene-build SB2, SB14; #1670; 97-P1, 97-P3): the header holds the session, the turn and the day, so
  // the band, its fold (sf-11) and the procedure went. Paused, today's words stay ("Session paused, waiting for the GM").
  // The players' page (la-7; LA6; 79-12; the driver's ruling on #902): its left column takes the facts as tiles, and
  // says so (`claim`), so no row of them shows here. They are given whatever the party does (#1683's hand-off); with no page to
  // take them (its groups can't be read) the row stands here.
  const pageFacts = !gm && tableView
    ? {
        // A town's facts stay as they come.
        facts: sessionNow === 'none' || !expedition || !mode || isPartOfDay(mode.step.unit) ? bandFacts : playersTopFacts(bandFacts, { dungeon: factGroups.some((g) => skyAt(g) === 'dungeon'), weatherRules }),
        onOpen: openFact,
        claim: setFactsInPage,
        townWeather: tileWeather(),
        claimTown: setTownInPage,
      }
    : null;
  const playersPart = (
    <BookFaces>
      {sessionNow === 'paused' && <p className="time-strip__paused">Session paused, waiting for the GM</p>}
      {!(pageFacts && factsInPage) && <FactsRow facts={bandFacts} onOpen={openFact} centred={!expedition} />}
      {!expedition && <ProcedureStrip steps={strip.steps} onOpen={setStepOpen} />}
      {stepOpen && <RuleSheet placeName="" name={stepOpen.name} blocks={blocksOfRead(stepOpen.text)} onClose={() => setStepOpen(null)} />}
      {weatherOpen && <WeatherSheet db={db} user={user} view={weather.view} onChanged={weather.reload} onClose={() => setWeatherOpen(false)} />}
      {/* A player's tap on Light (P10; page 18, PL8): the state, then the rule where the player's copy of the setting has
          its words. */}
      {lightAbout && (
        <LightFactSheet
          lines={lightSheetLines(lightGroups, stepWord)}
          // pp-15: "The rule." a lit light type with `notes`, its link marks read over this person's setting.
          rules={lightRules}
          links={settingLinks}
          // PL8: the player's one act here, lighting their own light as At hand does; none with nothing to light.
          view={tableView?.light ?? null}
          onClose={() => setLightAbout(false)}
          onLit={() => {
            refocusLight.current = true;
            setLightAbout(false);
          }}
        />
      )}
    </BookFaces>
  );

  return (
    <section className="time-strip" aria-label="Time" onClickCapture={refusal.heard}>
      {refusal.sheet}
      {gm && !compact && <OfferArrivalEnd end={expedition ? endInTown : null} />}
      {gm && !compact && <OfferMover mover={mover} check={moveCheck} method={expedition ? { current: expedition.mode, modes: exploration.modes, methods, ...(setting ? {} : { rulesUnread: true }) } : null} />}
      {pageHeading}
      {header}
      {gm && gmPart}
      {foldedHeader}
      {!gm && playersPart}
      {/* The town switches' line stays until the sun and moon tile replaces it (plan S6). */}
      {switchesNow && <p className={glowClass('time-strip__notes time-strip__switches', 'switches')}>{switchesNow}</p>}
      {/* B7's fold went for players too (S15; st-2, T9b): a paused Scene stays as it was left, for everyone. */}
      {(
        <>
          {/* Set date, Set start time, Start and Resume session, Next turn and its Undo are the band's now (S1, S9);
              "+ Reminder" is the menu's Reminders (S3). */}
          {/* Start expedition's mode, Where? and button went into Start expedition's sheet (S5, T6). The GM's weather
              card went into the Weather fact's sheet (S10, T6). */}

          {!gm && (
            <>
              {/* B18: the prompt slot, between the time band and the marching order (space reserved), newest on top
                  (SC-g6-4): the screen's prompts (a request, a message, No light), the weather;
                  what is there when the screen opens keeps that order. A find card comes last, always (K18d, p45-23); a call to
                  adventure is a tile over the place's card (#1689). */}
              <PromptSlot after={<FindInPromptSlot find={findCard} />}>
                {tableView?.prompts}
                {/* sf-7b (EN5): a revealed encounter result, under the top; the slot's own order puts a new one on top. */}
                {revealed.cards.map((reveal) => (
                  <RevealedCard key={`reveal-${reveal.id}`} reveal={reveal} onGotIt={() => revealedGotIt(reveal.id)} />
                ))}
                {/* The players' weather card stays in their slot (the page under the top is page 18's plan); folded, its
                    icon by the date went with the old head (S15): the Weather fact says the weather and opens its sheet. */}
                <WeatherCard
                  key="weather"
                  db={db}
                  user={user}
                  view={weather.view}
                  onChanged={weather.reload}
                  folded={weatherFold.folded}
                  onFold={weatherFold.fold}
                />
              </PromptSlot>
              <PlayersSceneFactsContext.Provider value={pageFacts}>
                <PlayersRestContext.Provider value={playersRest}>{tableView?.body(darkGroup)}</PlayersRestContext.Provider>
              </PlayersSceneFactsContext.Provider>
            </>
          )}

          {/* The hour track went with the strip (S7, S15, S18: page 16 draws no pips, for the GM or for players). */}
          {gm && notes && <p className="time-strip__notes">{notes}</p>}

          {/* With "Waiting for you" on the page its lines are items there (S8b). Without it (a town), today's card.
              During an expedition the strip's quiet "<title>, nothing due" is gone (sf-3, ⚑ 4: page 44, PS2 C): the
              step's toast says it. Between expeditions it stays. */}
          {gm && (expedition ? !waitingOn && cardItemsShown.length > 0 : !waitingOn || cardItemsShown.length === 0) && (
            <ReminderCard
              // "nothing due" only when the last advance brought nothing; a card emptied by the GM just collapses.
              title={card.length === 0 && ((steps.at(-1)?.lines.length ?? 0) > 0 || endedQuiet) ? null : cardTitle}
              // Once today's weather is in (from anyone's device), its line leaves the card (A8).
              card={cardItemsShown}
              stepSeconds={perStep}
              startedAt={expedition ? stepsFromOf(expedition) : null}
              stepWord={stepWord}
              pace={mode?.pace ?? 'turn'}
              roll={cardRoll}
              {...cardActions}
            />
          )}
          {waitingOn && <WaitingSource sourceKey="strip" items={[...restItems, ...lightItems, ...lineItems]} />}
          <GmNoticeSource
            source="rest"
            notices={restNoticesAll
              .filter((n) => (page?.group == null || n.group === page.group) && !restNoticesClosed.includes(n.id))
              .map((n) => ({ ...n, onClose: () => setRestNoticesClosed((ids) => [...ids.filter((id) => restNoticesAll.some((now) => now.id === id)), n.id]) }))}
          />
          {gm && nightHere && !nightWaits && setting && (
            <GmNight
              key={nightHere.id}
              db={db}
              campaignId={campaign.id}
              setting={setting}
              now={{
                night: nightHere,
                until: untilWords(nightHere.endsAt, units),
                split: splitFlows,
                group: restFacts(nightGroup).group,
                rule: nightRuleFor(restFacts(nightGroup)),
                check: nightCheck(),
                effects: statusBook && statusBook !== 'error' ? nightEffects(restFacts(nightGroup).group, liveStatuses, now, { conditions: statusBook.conditions, spells: entriesInPlay(setting.all).flatMap((e) => (e.kind === 'spell' ? [{ ...e.data, name: e.name }] : [])), pressingOn: mode?.rest?.end ?? null }) : null,
                onEncounter: () => void encounterAtNight(nightHere),
                onPutAway: () => void putTheNightAway(nightHere),
                onMorning: (results) => void endTheNight(nightHere, results),
                onUnread: () => refusal.failed(NIGHT_WORDS.unread),
                onUnanswered: () => refusal.refuse(NIGHT_WORDS.unanswered),
              }}
            />
          )}
          {gm && restLengths && expedition && (
            <RestLengthSheet
              choices={restSheetChoices(restFacts(nightGroup))}
              waking={(more) => wakingHourOf(restFacts(nightGroup), more)}
              start={restLengths.start}
              button="Rest"
              countdown={bandRest && restSheetLines(bandRest, mode?.rest ? restEveryWords(mode.rest) : null).map((l) => `${l.label} ${l.words}`).join(' ')}
              onGo={goToRest}
              onClose={() => setRestLengths(null)}
            />
          )}
          {gm && restSheet && openFlows.length > 0 && (
            <Dialog label="Rest is due" firstRow={<GmRestFirstLine flow={openFlows[0]!} {...restAnswerParts} />} onClose={() => setRestSheet(false)}>
              <GmRestAnswers inSheet flows={openFlows} {...restAnswerParts} onAnswer={(flow, answer) => void answerRestFor(flow, answer)} />
            </Dialog>
          )}
          {gm && !waitingOn && waitingFlows.length > 0 && <GmRestAnswers flows={waitingFlows} {...restAnswerParts} onAnswer={(flow, answer) => void answerRestFor(flow, answer)} />}
          {stillShown && <StillShownSheet db={db} user={user} shows={stillShown} onClose={() => setStillShown(null)} />}
          {lightAbout && gm && (
            <Dialog label="Light" onClose={() => setLightAbout(false)}>
              <p className="time-strip__notes">
                {lightMarks.some((m) => m.dark)
                  ? `No light. ${NO_LIGHT_WORDS}`
                  : gm
                    ? 'The lights lit and the time each has left. They burn down as the clock moves on.'
                    : 'Your light and the time it has left. It burns down as the GM moves the clock on.'}
              </p>
              {/* A tap on the Light fact lists every group (T7); a player's, their own group (S15, PL6): the value whole
                  (tv-1: the tile may cut it). */}
              {expedition && (
                <ul className="time-strip__went">
                  {factGroups.map((g) => {
                    const lit = sceneNow.lights.filter((r) => g.ids.includes(r.light.id));
                    const words = darkGroups.includes(g)
                      ? 'No light'
                      : lit.length === 0
                        ? 'Nothing lit'
                        : lit
                            .map(({ light: l, stepsLeft: n }) => (n === null ? l.name : `${l.name}, ${n} ${stepWord}${n === 1 ? '' : 's'}`))
                            .join('; ');
                    return <li key={g.number}>{factGroups.length > 1 ? `${groupName(g.number)}: ${words}` : words}</li>;
                  })}
                </ul>
              )}
            </Dialog>
          )}
          {hitAlone && hit && !waitingOn && (
            <HitPanel
              line={hit.line}
              rowText={hit.result.rowText}
              onTables={tables.size > 0 ? () => setTablesOpen(true) : undefined}
              onClose={() => {
                setHit(null);
                setTablesOpen(false);
              }}
              hidden={!hit.result.revealed}
              onReveal={() => void reveal()}
              onSend={messaging ? (words) => messaging.open({ kind: 'new', text: words }) : undefined}
            />
          )}
          {/* The cards are a source of "Waiting for you" (S8a, sceneWaiting.tsx): in its panel on the GM's place page;
              else here. */}
          {gm && (expedition || (waiting?.length ?? 0) + (metCards?.length ?? 0) > 0) && (
            <EncounterLoop
              db={db}
              user={user}
              campaignId={campaign.id}
              cards={[...(waiting ?? []), ...(metCards ?? [])]}
              tables={tables}
              statBlock={statBlockRef}
              setting={setting}
              mode={mode ?? pickedMode}
              settings={settings}
              partyOf={(card) => whoIsInEncounter(groupsInPlay, card)}
              metPieces={(card) => metPartsOf(card).others}
              placeOf={encounterPlaceOf}
              onAddXp={(card, xp) => addEncounterXp(card, xp)}
              onEnd={(card, last) => doneWaiting(card, last)}
              whileUndoing={whileShowing}
              onReopened={(card) => {
                const taken = takenAtEnd.current.get(card.encounter.id) ?? [];
                takenAtEnd.current.delete(card.encounter.id); // Once: a later end takes back its own.
                void showAgain(taken);
              }}
              refresh={`${logVersion}:${version}`}
            >
              {(parts) => (
              <EncounterWaitingSource
                {...parts}
                cards={waiting}
                met={metCards}
                metDetails={(card) => metPartsOf(card).details}
                tables={tables}
                statBlock={statBlockRef}
                describe={describeRow}
                loadResolved={loadResolved}
                onDone={(card) => void doneWaiting(card)}
                onChange={(card, tap) => void changeRoll(card, tap)}
                onShow={showWaiting}
                shownFor={(card) => revealOf(card)?.words ?? null}
                onTakeBack={(card) => {
                  const standing = revealOf(card);
                  if (standing) void takeBack(standing);
                }}
                // A hit with no row picked yet opens its tables again, as the hit's own card did (B2).
                rollFor={(card) => (hit?.result.id === card.hit.id && tables.size > 0 ? () => setTablesOpen(true) : null)}
                noteFor={(card) => (hit?.result.id === card.hit.id ? (hit.line.check?.hit.note ?? null) : null)}
                watchChoices={watchChoicesFor}
                onWatch={(card, watch) => void setWatch(card, watch)}
                // The first action of "Waiting for you" is the accent while a session runs (st-2, W1; accentOwner).
                accent={owner === 'waiting'}
                lead={waitingOn ? hitItems : []}
                // Page 71's fade on a card whose tap went back (ST4, #1237): its values, by the keys its taps name.
                taps={{ db, campaignId: campaign.id, keys: (card) => encounterTapKeys(card, revealOf(card)) }}
              />
              )}
            </EncounterLoop>
          )}
          {/* The tables full screen, from a hit; between expeditions the library itself. */}
          {gm && !expedition && !firstScene && tablesLibrary}
          {gm && tablesOpen && hit && (
            <EncounterTables
              key={hit.result.id}
              title={`${hit.line.name}, Hit`}
              meta={expedition && perStep ? `${stepWord.charAt(0).toUpperCase()}${stepWord.slice(1)} ${elapsedSteps(now, stepsFromOf(expedition), perStep)}` : undefined}
              context={`${hit.line.name}, Hit`}
              list={hitList.rows}
              missing={hitList.missing}
              regionsUnread={hitOffer?.regions === 'unread'}
              tables={tables}
              column={hitColumn}
              describe={describeRow}
              terrain={groundNow}
              loadResolved={loadResolved}
              onTap={(tap, unlight) => void tapRow(tap, unlight)}
              onClose={() => setTablesOpen(false)}
            />
          )}

          {gm && downtimeBegan !== 'none' && inDowntime && (
            <div className="time-strip__end" role="status">
              <div className="time-strip__end-head">
                <h3 className="label">Downtime began</h3>
                <CloseButton onClose={() => setDowntimeBegan('none')} />
              </div>
              <div className="time-strip__controls">
                <button type="button" className="button-secondary" onClick={() => void undoNewest('downtime.start', downtimeRow.current, () => setDowntimeBegan('none'))}>
                  Undo
                </button>
              </div>
              <FullRestPanel db={db} user={user} setting={setting} clockNow={clock?.seconds ?? null} who={downtimeBegan} none="No characters in play." />
            </div>
          )}
          {/* The card after an expedition ends (S19): an item of "Waiting for you", first of all; drawn here while no panel shows. */}
          {endItems.length > 0 && <WaitingSource sourceKey="end" items={endItems} />}

          {/* A player's tap on the part of the day: its words, nothing to do (S15). */}
          {asking === 'part' && bandPart && (
            <Dialog label={bandPart.label} onClose={() => setAsking(null)}>
              <p className="time-strip__notes">{`${bandPart.value}. ${bandPart.sub ?? ''}`.trim()}</p>
            </Dialog>
          )}
          {/* Advance time (#1682) moves the clock and carries out no plan: the GM's alone (S15). */}
          {asking === 'by' && gm && clock && (
            <AdvanceTimeSheet
              units={durationChoices(units).filter((u): u is typeof u & { value: AdvanceUnit } => u.counted)}
              {...(onTownPage && units.day ? { town: { times: timesAfter(headingNow).map((t) => t.what), onTo: advanceTo } } : {})}
              onForward={advanceFor}
              onBack={rollTimeBack}
              onClose={() => setAsking(null)}
            />
          )}
          {asking === 'day' && clock && (
            <ToDayDialog
              today={sceneNow.campaignDay}
              onClose={() => setAsking(null)}
              onConfirm={(day) => {
                setAsking(null);
                void downtime((day - sceneNow.campaignDay) * units.day!, `to day ${day}`);
              }}
            />
          )}
          {seasonDialog}
          {/* The Encounter check fact's tap (S4): the check in force, to read; checking now is the band's Encounter check (S2). */}
          {asking === 'check' && bandCheck && gm && (
            <Dialog label={bandCheck.label} onClose={() => setAsking(null)}>
              <p className="time-strip__notes">
                <DiceWords>{gm && noneHere && placeCheck ? `${bandCheck.value}. ${placeCheck.switchedOff ? bandCheck.sub : `${possessive(placeCheck.owner.name)} own rule.`}` : `${bandCheck.value}${bandCheck.sub ? `, ${bandCheck.sub}` : ''}.`}</DiceWords>
              </p>            </Dialog>
          )}
          {rollFor && (
            <Dialog label={rollFor.name} onClose={() => setRollFor(null)}>
              {!rollFor.tableId && (rollFor.tableChoices?.length ?? 0) > 0 ? (
                // No season yet (Not now on "Which season?", ruled 2026-10-30): the GM picks one of the weather tables.
                <WeatherPick tables={rollFor.tableChoices!.flatMap((id) => tables.get(id) ?? [])} missing={rollFor.tableChoices!.filter((id) => !tables.has(id))} />
              ) : rollFor.tableId && tables.get(rollFor.tableId) ? (
                <TableRoll table={tables.get(rollFor.tableId)!} column={null} onRead={() => undefined} />
              ) : (
                <p className="time-strip__notes">{`This step's table (${rollFor.tableId ?? 'none'}) isn't in your setting rules. Read it from your book.`}</p>
              )}
            </Dialog>
          )}
          {recharging && (
            <Dialog label={recharging.line.name} onClose={() => setRecharging(null)}>
              <RollPrompt
                label="Charges back"
                expression={recharging.line.recharge?.amount ?? '1'}
                onRolled={(result) => {
                  const { line, item } = recharging;
                  setRecharging(null);
                  void rechargeNow(line, item, result, `${line.recharge?.amount ?? ''} → ${result}`);
                }}
                onCancel={() => setRecharging(null)}
              />
            </Dialog>
          )}
        </>
      )}
    </section>
  );
}

/**
 * The weather with no season known (ruled 2026-10-30): the GM picks one of the setting's weather tables (the
 * Encounter table panel's table pick, titled for the weather), then types the roll.
 */
function WeatherPick({ tables, missing }: { tables: ReadTable[]; missing: string[] }) {
  if (tables.length === 0) {
    return <p className="time-strip__notes">{`The weather tables (${missing.join(', ')}) aren't in your setting rules. Read it from your book.`}</p>;
  }
  return (
    <>
      <p className="time-strip__notes">No season yet: pick the weather table for today.</p>
      <WeatherTablePick tables={tables} />
    </>
  );
}

/** The weather table variant (2026-10-30): the GM picks one of the weather tables, then types the roll to read its row. */
function WeatherTablePick({ tables }: { tables: ReadTable[] }) {
  const [picked, setPicked] = useState<string | null>(tables.length === 1 ? tables[0]!.id : null);
  const table = tables.find((t) => t.id === picked) ?? null;
  return (
    <>
      {tables.length > 1 && <ButtonRow label="Weather table" options={tables.map((t) => ({ value: t.id, label: t.name }))} value={picked} onChange={setPicked} />}
      {table && <TableRoll key={table.id} table={table} column={null} onRead={() => undefined} />}
    </>
  );
}

/** The mode's main advance: a tap runs it once; a long press asks how many. `quiet`: secondary (the compact strip). */
/** The mode's main advance (Next turn). One tap is one step; several turns pass by tapping again (A6: no +N). */
function MainAdvance({ label, quiet = false, plain = false, onTap }: { label: string; quiet?: boolean; plain?: boolean; onTap: () => void }) {
  // `plain`: full size but not the accent, while the GM's place page holds it with Move on (5b, page 11).
  return (
    <button type="button" className={quiet ? 'button-secondary time-strip__next time-strip__next--compact' : plain ? 'button-secondary time-strip__next' : 'button-primary time-strip__next'} onClick={onTap}>
      {label}
    </button>
  );
}

/** A whole number typed with the number pad; null when it isn't one. */
const wholeOf = (text: string) => (/^\d{1,6}$/.test(text.trim()) ? Number(text.trim()) : null);

/**
 * A light's lines (running low, burnt out) keep its owner's and its own name apart, read from the lights lit before the
 * step (a burnt-out light is read no more after it), for the light's item's title (`lightItemTitle`, 92-5).
 */
function withLightNames(lines: CardLine[], lights: readonly PartyLight[]): CardLine[] {
  return lines.map((line) => {
    if (!line.key.startsWith('light-low:') && !line.key.startsWith('light-out:')) return line;
    const lit = lights.find((l) => l.id === line.key.slice(line.key.indexOf(':') + 1));
    return lit ? { ...line, light: { who: lit.who, lightName: lit.lightName, spell: lit.spell } } : line;
  });
}

function NumberField({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  return (
    <label className="field">
      <span className="label">{label}</span>
      <input className="field__input" inputMode="numeric" pattern="[0-9]*" value={value} onChange={(e) => onChange(e.target.value)} />
    </label>
  );
}

function ToDayDialog({ today, onClose, onConfirm }: { today: number; onClose: () => void; onConfirm: (day: number) => void }) {
  const [day, setDay] = useState(String(today + 1));
  const [problem, setProblem] = useState<string | null>(null);
  return (
    <Dialog label="To day…" firstRow={<NumberField label="Day" value={day} onChange={setDay} />} onClose={onClose}>
      {problem && (
        <p className="form-error" role="alert">
          {problem}
        </p>
      )}
      <div className="dialog__actions">
        <button
          type="button"
          className="button-primary"
          onClick={() => {
            const d = wholeOf(day);
            if (!d || d <= today) return setProblem(`It's day ${today} now: pick a later day.`);
            onConfirm(d);
          }}
        >
          {wholeOf(day) ? `Go to day ${wholeOf(day)}` : 'Go to day'}
        </button>
      </div>
    </Dialog>
  );
}

/** "Took 3 hours." or "No time passed.": the end card's line and its toast's (S19). */
function tookWords(expedition: Expedition): string {
  const took = expedition.summary?.seconds ?? 0;
  return took > 0 ? `Took ${timeWords(took)}.` : 'No time passed.';
}

/**
 * The end of an expedition (D22), as the end card (S19, `EndCard`): how long it took, with Undo in its head; In a safe
 * place? (`safePlace`'s children); Full rest as one tap (D23; the rest prompt first where someone who went has magic or
 * a once-a-rest power, dec-8 piece D), then the full rest's lines with the setting's healing rule and Heal for each
 * character who went; Done. Escape rolls (a dungeon-exit rule, the pack's `dungeonExit`) come before it (M5 step 12).
 */
function EndSummary({
  db,
  user,
  campaign,
  expedition,
  setting,
  clockNow,
  shareWhen,
  whoWentRows,
  act,
  actOn,
  undoNewest,
  accent,
  onUndo,
  onAnswer,
  onDone,
  staying,
}: {
  db: Db;
  user: CurrentUser;
  campaign: OpenCampaign;
  expedition: Expedition;
  setting: CampaignSetting | null;
  /** The campaign clock, for the rows' bonus hit points (#716; `bonusHpNow`); null keeps a timed bonus. */
  clockNow: number | null;
  /** The day in words ("Day 14"), kept on each share-out record (LU13, lu-37). */
  shareWhen: string;
  /**
   * The GM's own Scene (ST3c, #1203): who went on the newest expedition, from his Scene's slice (null until its first
   * answer). Not given (the compact strip): its own read.
   */
  whoWentRows?: readonly Record<string, unknown>[] | null;
  act: <I, T, O>(command: Command<I, T, O>, input: I) => Promise<O | null>;
  /** `act` with the row the command changed, and its toast's Undo (Share party XP, LU4). */
  actOn: RunCommand;
  undoNewest: (type: string, on: ChangeTarget | null) => void;
  /** The item holds the page's accent (Full rest, then Done). */
  accent: boolean;
  onUndo: () => void;
  /** In a safe place? answered (or changed): Yes or No. */
  onAnswer: (safe: boolean) => void;
  onDone: () => void;
  /** After Yes to In a safe place?: Staying a while? · Start downtime · Not yet. */
  staying: ReactNode;
}) {
  const logVersion = useLogVersion();
  const [rested, setRested] = useState(expedition.summary?.fullRest === true);
  const [ownWent, setWent] = useState<WentCharacter[] | null>(null);
  const slicedWent = useMemo(() => (whoWentRows ? whoWentOf(expedition.whoWent, whoWentRows) : null), [whoWentRows, expedition.whoWent]);
  const went = whoWentRows === undefined ? ownWent : slicedWent;
  // The rest prompt's characters while it is open (dec-8 piece D).
  const [asking, setAsking] = useState<Rester[] | null>(null);
  // Who the rest prompt left out (on ✕), named in the full rest's line (mm-8).
  const [leftOut, setLeftOut] = useState<string[]>([]);
  // ✓ casters whose spells were refused after the full rest went through, named in the same line (#790 review).
  const [notBack, setNotBack] = useState<string[]>([]);
  const show = useToast();

  useEffect(() => {
    if (whoWentRows !== undefined) return;
    let current = true;
    void loadWhoWent(db, expedition.whoWent).then((found) => current && setWent(found ?? []));
    return () => {
      current = false;
    };
  }, [db, expedition.whoWent, whoWentRows, logVersion]);

  const entry = (kind: string, id: string | null) => (id ? (entryByRef(setting?.all, kind, id)?.data ?? null) : null);

  async function rest() {
    // The rest prompt (dec-8 piece D, mp-5) when someone who went has magic or a once-a-rest power; otherwise the
    // full rest at once, as before (D23).
    const resters = await loadRestCharacters(db, setting, expedition.whoWent);
    // Unread, nothing is applied: the old full rest would skip the prompt without saying why.
    if (!resters) return show({ text: REST_READ_FAILED, error: true });
    if (restListed(resters).length > 0) return setAsking(resters);
    // A carried item's day uses come back too (RC-10, #988), read with the rest's characters.
    const items = (id: string) => resters.find((r) => r.ref.id === id)?.items ?? [];
    const refills = restRefills((went ?? []).map((w) => ({ id: w.ref.id, level: w.level, klass: entry('class', w.classRef), race: entry('race', w.raceRef), items: items(w.ref.id) })));
    const done = await act(fullRest, { campaignId: campaign.id, expedition, refills });
    if (done) setRested(true);
  }

  return (
    <EndCard
      took={tookWords(expedition)}
      accent={accent}
      rested={rested}
      onRest={() => void rest()}
      onUndo={onUndo}
      onDone={onDone}
      safePlace={
        <>
          <SafePlaceQuestion answer={expedition.endedSafe} onAnswer={onAnswer} />
          {staying}
        </>
      }
      share={<ShareXpRow db={db} campaignId={campaign.id} setting={setting} safe={expedition.endedSafe} whoWent={expedition.whoWent} when={shareWhen} run={actOn} undo={undoNewest} />}
    >
      {asking && (
        <NightRestSheet
          rows={restListed(asking)}
          names={new Map(asking.map((r) => [r.rest.id, r.name]))}
          onClose={() => setAsking(null)}
          onApply={async (marks) => {
            setAsking(null);
            // Read again: a change made while the sheet was open (a player's Prepare, the GM's set) is kept (#790 review).
            const resters = await loadRestCharacters(db, setting, expedition.whoWent);
            if (!resters) return show({ text: REST_READ_FAILED, error: true });
            const result = await applyNightRest({
              resters,
              marks,
              act,
              fullRest: async (refills) => (await act(fullRest, { campaignId: campaign.id, expedition, refills })) !== null,
            });
            if (result.done) {
              setLeftOut(restLeftOut(restListed(resters), marks, new Map(resters.map((r) => [r.rest.id, r.name]))));
              setNotBack(result.notBack);
              setRested(true);
            }
          }}
        />
      )}
      {rested && <FullRestPanel db={db} user={user} setting={setting} clockNow={clockNow} who={went} none="No characters went." leftOut={leftOut} notBack={notBack} />}
    </EndCard>
  );
}

/**
 * A full rest's lines (D23, and Start downtime's, M5b step 6a), built once for both: `RestLines` (the rest's line, the
 * setting's healing rule with its source, a row a character, who went or everyone in play, with Heal; "Everyone is at
 * full hit points." when nobody is hurt; S19), and Heal's damage-or-heal pad.
 */
function FullRestPanel({
  db,
  user,
  setting,
  clockNow,
  who,
  none,
  leftOut = [],
  notBack = [],
}: {
  db: Db;
  user: CurrentUser;
  setting: CampaignSetting | null;
  /** The campaign clock, for the rows' bonus hit points (#716); null keeps a timed bonus. */
  clockNow: number | null;
  who: WentCharacter[] | null;
  none: string;
  /** Who the rest prompt left out (on ✕), named in the line (mm-8); none for Start downtime's. */
  leftOut?: readonly string[];
  /** ✓ casters whose spells were refused after the full rest, named in the line too. */
  notBack?: readonly string[];
}) {
  const show = useToast();
  const [healing, setHealing] = useState<WentCharacter | null>(null);
  const card = who === null ? null : endCardRows(who, clockNow);
  return (
    <>
      <RestLines
        line={restLine(leftOut, notBack)}
        healing={healingWithSource(setting)}
        rows={card?.rows ?? null}
        everyoneFull={card?.everyoneFull ?? false}
        none={none}
        onHeal={(id) => setHealing(who?.find((w) => w.ref.id === id) ?? null)}
      />
      {healing && (
        <Dialog label="Damage or heal" onClose={() => setHealing(null)}>
          <DamagePad
            target={healing.name}
            start={1}
            healing
            onConfirm={async (amount, heal) => {
              // The one rule (FX3-13): a heal stops at the most and never lowers; damage takes bonus hit points first.
              const held = bonusHpNow(healing.bonusHp, clockNow)?.amount ?? 0;
              const after = splitHpChange({ hp: healing.hpCurrent ?? healing.hpMax ?? 0, max: healing.hpMax, bonus: held, change: heal ? amount : -amount });
              const hp = after.hp;
              setHealing(null);
              const bonusLeft = after.fromBonus > 0 ? { bonusLeft: after.bonus } : {};
              const saved = await runCommand(registry, db, user, setHp, { character: healing.ref, hpCurrent: hp, ...bonusLeft });
              // Ruling 1's sentences, once the answer is in (P7b ⚑ 4).
              // Done, the row shows the hit points (92-7): no toast, Undo in the log. Refused, the pad has closed: a late error.
              if (!saved.ok) show({ text: wentBackWords(saved), error: true });
            }}
          />
        </Dialog>
      )}
    </>
  );
}

/**
 * Offers the GM's full strip's mover, the move's check and the expedition's method (EB7) to Move on (sceneMove.tsx),
 * anew each render; draws nothing.
 */
function OfferMover({ mover, check, method }: { mover: SceneMover; check: MoveCheck | null; method: MethodNow | null }) {
  useSceneMoverListener(mover, check, method);
  return null;
}
