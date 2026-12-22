// The time strip on Scene (M5 step 5; docs/05 "Expeditions, time and light"; docs/06 "GM — Adventure console";
// ruled 2026-10-29: D18–D23, D32, afternoon ruling 1). Everyone sees the time: the expedition's mode and step
// ("Delve · turn 3") or Downtime, and the day and time of day; changes on another device show within seconds (the
// log's live updates reload it). The GM also gets:
//   * Start session (one tap) while none is running; End session in the strip's ⋯.
//   * Between expeditions: a mode and Start expedition (one tap plus a mode, D21); Downtime's +1 day, +1 week and
//     To day… (D32: only the GM moves game time).
//   * During one: the mode's main advance ("Next turn", or the mode's own step), which runs the procedure; a long
//     press asks how many and runs it for each; Undo; and in ⋯ Advance by… (not a correction), Set time… (a
//     correction, nothing runs) and End expedition (no confirm: its summary shows with Undo and Full rest, D22).
// What came due goes on the reminder card (M5 step 6): checks with Hit / Miss and what a hit rolls, the GM's own
// reminders, the setting's remind hooks and timed recharges, merged with counts. With an expedition under way the GM
// also sees the hour track (turn modes) or the procedure strip (day modes), the checklist (Procedure, in the top
// row), and the current encounter table; players see the hour track's public events, the public reminders and the
// player-facing procedure (the check results revealed in Downtime are in the log; the Scene card went at the M5 gate,
// B17).
// M5 step 10 (ruled 2026-10-30, DG1–DG3, S2-7): Start expedition asks the mode and an optional Where? (recent places as
// chips, picking the mode they started in, or a typed name; the place is the GM's alone); Check now (⋯, or the check
// marker on the hour track) puts an ad-hoc wandering check on the card, per group after a split, and the schedule
// carries on; in day modes ⋯ has Travelling in darkness (players' screens dim without a light) and the strip says
// "Sunset around now" from the pack's daylight. `compact` is the Compact time strip (DG2): the mode and step, the
// pips and the main advance, on every other GM screen during an adventure; it shares the reminder card with Scene
// (useSticky) and links there when something is on it.
import { partyMembersOf } from './partyMembers.ts';
import { STORED_SEPARATOR } from '../core/storedWords.ts';
import { possessive } from '../core/nameWords.ts';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode, type SetStateAction } from 'react';
import { isGm, runCommand, type Command, type CurrentUser } from '../core/commands.ts';
import { onOwnWrite, runAnswered } from '../core/ownWrites.ts';
import { loadCampaignSettings, updateCampaign } from '../core/campaignCommands.ts';
import type { Json } from '../core/database.types.ts';
import type { Db } from '../core/supabase.ts';
import { encounterKey, hitKey, revealKey, shownWordsKey } from '../modules/expedition/encounterTaps.ts';
import { undoChange, undoLatest, type ChangeTarget } from '../core/undo.ts';
import { showUndo, whenQueueEmpty, type StoreChange } from '../core/commandQueue.ts';
import { dropUndo, undoGone } from '../core/tapUndo.ts';
import { undoAnswered, whyNotUndone } from './undoWords.ts';
import { bonusHpNow, setHp, splitHpChange } from '../modules/characters/hp.ts';
import { addToPartyXp } from '../modules/characters/partyXp.ts';
import { itemPowersOf } from '../modules/characters/itemPowers.ts';
import { loadHeldItems, type HeldItem } from '../modules/characters/restLoad.ts';
import { useTapState, WAITING_AFTER, wentBackWords } from './tapShown.tsx';
import { addHandModifier, allDone, cardFrom, addCheckNow, checkAgain, checkNowLines, groupOfCheckName, mergeCard, perGroup, takeOne, withoutLines, type CardLine } from '../modules/expedition/card.ts';
import { daylightOf, daylightOn, isNight } from '../modules/expedition/daylight.ts';
import { lightNow } from '../modules/expedition/light.ts';
import { ringFraction } from '../modules/expedition/statusLook.ts';
import { DEPTH_LABEL, depthModifier, depthWords, hasRoll, readDungeonExit, type DungeonExit, type RolledExit } from '../modules/expedition/dungeonExit.ts';
import { askRequests, escapePromptOf } from '../modules/requests/requests.ts';
import { useSceneCardListener, type CardChange } from './sceneCard.tsx';
import { moveToastLine, NEXT_TURN_HELD, useSceneMoverListener, type MoveRequest, type SceneMover } from './sceneMove.tsx';
import { SceneLightOffer } from './sceneLight.tsx';
import { METHOD_WORDS } from '../core/moveWords.ts';
import { chainAreaOf } from '../modules/expedition/areas.ts';
import type { MethodChange, MethodNow } from '../modules/expedition/moveOnRows.ts';
import { moveOn as placeMoveOn } from '../modules/expedition/placeMove.ts';
import { useSticky } from './stickyState.ts';
import { groupName, groupsOf, type GroupOf } from '../core/partyGroups.ts';
import { loadGroupMembers } from '../modules/expedition/groupPlay.ts';
import { loadMarchers } from '../modules/expedition/marchingPlay.ts';
import { checkPrompt, isEncounterCheck, type TableCandidate } from '../modules/expedition/checks.ts';
import { calendarStartOf, dateAfter, dueStep, elapsedSteps, dateOnClock, isPartOfDay, partOfDay, monthsOf, seasonsOf, showDate, startForToday, startIndex, unitName, type CalendarStart, type TimeUnits } from '../modules/expedition/clock.ts';
import { FALLBACK_MODES, isPointToPoint, methodsOf, modeById, optionOn, pointToPoint, readExploration, terrainOf, type Icon, type Mode } from '../modules/expedition/modes.ts';
import { hookSchedules, rechargeSchedules, reminderSchedules } from '../modules/expedition/reminders.ts';
import {
  addReminder,
  editReminder,
  loadCheckResults,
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
import { campaignDay, expeditionDay, minuteOfDay, sceneReading, stepsLeft } from '../modules/expedition/sceneReading.ts';
import { readTable, type ReadTable, type TableRow } from '../modules/expedition/tables.ts';
import { pinTable, readTableByHand, unpinTable, type TablePin } from '../modules/expedition/tablePins.ts';
import { hitQueuesEncounter, setEncounterWatch, queueEncounter, startEncounter, type EncounterCard, type MetCard, type WaitingCard } from '../modules/expedition/encounterPlay.ts';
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
  clockWords,
  answerSafePlace,
  endExpedition,
  endSession,
  expeditionLine,
  stepOfLine,
  fullRest,
  leaveBySafePaths,
  latestClockMove,
  clockKey,
  dayStartsAfter,
  loadScene,
  loadWhoWent,
  noteLine,
  PLACE_NAME_MAX,
  passDowntime,
  restRefills,
  whoWentOf,
  resumedMidDungeon,
  seasonNotNow,
  setTime,
  startExpedition,
  startSession,
  setSessionNumber,
  shownAgainWords,
  stepUnit,
  stepsFromOf,
  changeMethod,
  timeWords,
  type Expedition,
  type ProcedureSummary,
  type SceneState,
  type StartPlace,
  type WentCharacter,
} from '../modules/expedition/play.ts';
import { linkDetailsOf } from './placeLinesAtHand.ts';
import { lightDueIn, lightItemTitle, loadPartyLightRows, type CharacterLight, type PartyLight } from '../modules/expedition/lightPlay.ts';
import { engineStatuses, loadRests, REST_ANSWER_WORDS, restNow, restRuleWords, statusEffects, type CharacterRest } from '../modules/expedition/statusPlay.ts';
import { answerOf, answerRest, callRest, flipped, forcedRestGroups, pushedOn, restArg, restAwaitsAnswers, restFlows, type RestFlow } from '../modules/expedition/restFlow.ts';
import type { Marcher } from '../modules/expedition/marchingPlay.ts';
import { RestPanel, RestPrompt, RestRule, type RestLine } from './RestPrompt.tsx';
import { PromptSlot } from './PromptSlot.tsx';
import { PlayersSceneFactsContext, stepFigure } from './PlayersScenePage.tsx';
import { CallsInPromptSlot, RevealedCard } from './CallCard.tsx';
import { useRevealedWords } from './useRevealedWords.ts';
import { usePlayerCalls } from './usePlayerCalls.ts';
import { useSceneFinds } from './SceneFinds.tsx';
import { darkMode, inDarkness } from '../modules/expedition/darkness.ts';
import { loadTownSwitches, setActiveNight, setOutDay } from '../modules/expedition/townPlay.ts';
import { ACTIVE_NIGHT, afterFlip, OUT_DAY, runsNow, switchesLine, SWITCHES_OFF, type TownSwitches } from '../modules/expedition/townSwitches.ts';
import { statusWordsOf } from './Statuses.tsx';
import { useStatusBook } from './Statuses.tsx';
import { gmSceneReads, useGmClock, useGmScene, usePlayersScene } from './useCampaignStore.ts';
import { clockMovedOf, type GmCard, type GmPlace } from '../modules/expedition/sceneForGm.ts';
import { advanceBy, checkNow, encounterCheckOf, hourTrackNow, needsSeason, nextStep, ranOutLine, setTime as correctTime, stepSeconds, type Expedition as Running } from '../modules/expedition/procedure.ts';
import { Dialog, SheetScope } from '../ui/Dialog.tsx';
import { BookFaces } from '../ui/BookFaces.tsx';
import { createPortal } from 'react-dom';
import { useHeaderFoldSlots } from './headerFold.tsx';
import { shortTurn } from './headerFoldRules.ts';
import { usePhone } from './useWide.ts';
import { DiceWords } from '../ui/dice.tsx';
import { bandHeading, checkFact, checkSheetLines, checkRule, dateWords, DEPART_LABEL, departAreaMethod, departAreaName, departMethodOf, departModeOf, departSetByLine, departSourceLine, lightFact, lightLeftWords, lightRuleLines, lightSheetLines, NO_LIGHT_WORDS, noneCheckFact, noneSheetLines, partOfDayFact, partOfDayWords, placeMethodOf, regionOfChain, restEveryWords, restFact, restSheetLines, seasonIconOf, settingRule, sessionLine, sessionLineParts, sessionStateOf, showsDowntimeTop, showsTownTop, TOWN_STEP_LABEL, unlitWhy, weatherFact, type Fact } from '../modules/expedition/sceneTop.ts';
import { ENCOUNTER_MARK } from './encounterMark.ts';
import { BandTool, BandTools, DepartButton, FactSheet, FactsRow, NextTurnButton, SceneBand, SessionButton, type DateLine } from './SceneBand.tsx';
import { useSceneTopOpen } from './sceneTopOpen.ts';
import { SceneBandTopLine, SendSceneTop, type BarDate, type BarSession, type SceneTopWords } from './SceneBarWords.tsx';
import { loadWayOut } from '../modules/expedition/dungeonWayOut.ts';
import { applyNightRest, loadRestCharacters, NightRestSheet, REST_READ_FAILED, restListed, type Rester } from './NightRest.tsx';
import { endCardFor, endCardRows, healingWithSource, restLeftOut, restLine } from '../modules/expedition/endCard.ts';
import { MenuItem, MenuItems, MoreMenu } from '../ui/MoreMenu.tsx';
import { GiveXp } from './GiveXp.tsx';
import { campInfo } from './campView.ts';
import { loadOpenCamps, openCamp, openCamps as openCampsIn, whyNoCamp } from '../modules/expedition/campPlay.ts';
import { loadTravelGroups } from '../modules/expedition/travelPlay.ts';
import { dayStartWords, loadTravelView, travelDayStarts } from './travelView.ts';
import { ordinal, watchesOf } from '../modules/expedition/camp.ts';
import type { NightAsked } from '../modules/expedition/nightCheck.ts';
import { readsNightResults, stepPlan, type AdvanceStep, type StepScene } from '../modules/expedition/stepPlan.ts';
import { LimitStepper } from '../ui/LimitStepper.tsx';
import { ActionBar, ButtonRow, CloseButton, DamagePad, SkeletonRows, StackedButton, StackedGroup, Switch, SyncTag } from '../ui/parts.tsx';
import { Icon as UiIcon, StepIcon } from '../ui/icons.tsx';
import { PlacePicker, placeWords, type PickedPlace } from './PlacePicker.tsx';
import { loadLastShownPlaces, loadPackPlaces, loadReadablePlaceEntry, type Place } from '../modules/expedition/placePlay.ts';
import { blocksOfRead, chainAfterRead, loadPlayersCheck, loadPlaceChain, noCampHere, placeCheckOf, readPlaceRulesNow, type ChainEntry, type PlaceCheck, type PlayersCheck, type RuleSwitch } from '../modules/expedition/placeRules.ts';
import { procedureInForce, type StripStep } from '../modules/expedition/stripSteps.ts';
import { RuleSheet } from './PlaceRules.tsx';
import { placeFromPack, regionalTablesOfRulesSets } from '../modules/expedition/placeFromPack.ts';
import { loadMoveOn, moveTime, stepUnitHere } from '../modules/expedition/moveOnWays.ts';
import { loadRecharging } from '../modules/expedition/recharging.ts';
import type { MoveOnFrom } from '../modules/expedition/wayStates.ts';
import type { MoveCheck } from '../modules/expedition/moveOn.ts';
import { keyedName, wordsFor, type PackPlace } from '../modules/expedition/placeTree.ts';
import { RollPrompt } from '../ui/RollPrompt.tsx';
import { useToast, useToastSwap, type ToastRequest } from '../ui/ToastHost.tsx';
import { useTapGlow } from './tapGlow.ts';
import { usePartRefusal } from './refusal.tsx';
import { useTabRef } from '../ui/tabShown.ts';
import { SessionNumberSheet } from './SessionNumber.tsx';
import { useLogChanged, useLogVersion } from './campaignLog.tsx';
import { loadCampaignSetting } from './campaignSetting.ts';
import { type CampaignSetting, settledChoices } from '../modules/library/settingInPlay.ts';
import { withRowLinks } from '../modules/expedition/rowLinks.ts';
import { sourceLine } from '../modules/library/describe.ts';
import { layOutStatBlock } from '../modules/library/statBlockLayout.ts';
import { entriesInPlay } from '../modules/library/optionGate.ts';
import type { OpenCampaign } from './Campaigns.tsx';
import { SetDateSheet, startWords, WhichSeason } from './CalendarStart.tsx';
import { EncounterTables, TableRoll, TablesLibrary, tapToast, type TableTap } from './EncounterTables.tsx';
import { EncounterLoop } from './EncounterCardRun.tsx';
import { metCardParts } from './placeMeet.ts';
import { shortNameOf } from '../modules/expedition/encounterSequence.ts';
import { weatherIconOf } from '../modules/expedition/weatherPlay.ts';
import { EncounterWaitingSource } from './EncounterWaiting.tsx';
import { REVEAL_BUSY, REVEAL_FAILED } from './RevealToPlayers.tsx';
import { accentOwner, useAccentHeld, useStripPaused, useWaitingAccentItem, useWaitingPanelOn, useWaitingState, WaitingSource, type WaitingSourceItem } from './sceneWaiting.tsx';
import { firstAnswer, HitPanel, hitTitle, ReminderCard, rollsTable, rollTitle, type CardRoll } from './ReminderCard.tsx';
import { HourTrack, ProcedureList, ProcedureStrip } from './SceneProcedure.tsx';
import { GmReminders, PlayerReference } from './SceneReminders.tsx';
import { registry } from './services.ts';
import { countTreasureOnArrival } from './partyXpFeed.ts';
import { useMessaging } from './Messages.tsx';
import { useWeather, useWeatherFold, WeatherCard } from './WeatherCard.tsx';
import { WeatherSheet } from './WeatherSheet.tsx';
import { LightFactSheet, type CharacterLightView } from './LightSection.tsx';
import './SceneTime.css';
import { EndCard, RestLines } from './EndCard.tsx';
import { SafePlaceQuestion, StayingAWhile } from './EndSafety.tsx';
import { ShareXpRow, type RunCommand } from './ShareXp.tsx';
import { entryByRef, ofKindByRef } from '../modules/library/stack.ts';

// How long a press on the main advance must last to ask "how many" (ms).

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
const STEP_UNREAD = "This mode's step can't be read. Check its setting rules.";
const PLACE_GONE = "That place isn't in an attached pack any more.";
const STILL_SAVING = 'Still saving…';

export function SceneTime({
  db,
  user,
  campaign,
  onTopActions,
  compact = false,
  onOpenScene,
  tableView,
  player,
  onOpenPack,
}: {
  db: Db;
  user: CurrentUser;
  campaign: OpenCampaign;
  /**
   * The Menu bar's share of the GM's Scene (gpp-3; 93-18C, 93-22): the session line and the date, drawn, or null when
   * the Scene goes. Given only where the Menu bar shows (a tablet, a PC); without it the GM's band keeps them as one
   * small line at its top (93-P8).
   */
  onTopActions?: (words: SceneTopWords | null) => void;
  /** The Compact time strip (DG2), for every GM screen but Scene: shown only during an expedition. */
  compact?: boolean;
  /** The compact strip's way to Scene, when something waits on the reminder card. */
  onOpenScene?: () => void;
  /** The find card's "and N more" on the players' Scene (K18d): the host opens the Pack at the new rows. */
  onOpenPack?: () => void;
  /**
   * The players' live table view (B18, M5 gate): `prompts` join the prompt slot under the time band (the rest prompt
   * and the weather card are the strip's own); `body` is the marching order and the place, given the Rest button
   * for a group (B5: calls a rest out of turn).
   */
  /**
   * The GM's view as the player (C15f, pg32-5; page 32, M3i): whose Scene this is. The strip is then the player's, their
   * characters' group and Rest; what the GM does here still runs as his, through `can()`.
   */
  player?: string;
  tableView?: { /** The slot's other prompts, one keyed element each (the slot orders them, newest on top). */ prompts: ReactNode; /** The player's own light, for the Light pop-up's "Light" (PL8). */ light?: CharacterLightView; body: (restButton: (group: number, tile?: boolean) => ReactNode, dark?: (group: number) => boolean) => ReactNode };
}) {
  const gm = isGm(user, campaign.id) && player === undefined;
  // Whose characters are "mine": the player's in the GM's view, else the reader's.
  const me = player ?? user.id;
  // The players' reads are made as the player only when that is someone else (the GM's own character reads as him).
  const readAs = player !== undefined && player !== user.id ? player : undefined;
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
  // The players' prompt slot holds an accent (one accent a screen; review of PR 1056, finding 2): the page's Move on
  // goes plain while it does.
  const [slotAccent, setSlotAccent] = useState(false);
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
  // Start downtime's full rest (M5b step 6a): who rested, shown with Undo until closed; null when none to show.
  const [downtimeBegan, setDowntimeBegan] = useState<WentCharacter[] | null | 'none'>('none');
  // The row Start downtime answered it changed (FX3-15): the panel's Undo takes back that change.
  const downtimeRow = useRef<ChangeTarget | null>(null);
  // In a safe place? (m8b-0 delivery 5, ruled 2026-11-06): the answer is kept with the expedition's end (`ended`);
  // after Yes the summary offers Start downtime · Not yet, and Not yet puts that offer away on this screen.
  const [notYet, setNotYet] = useState(false);
  const [asking, setAsking] = useState<'by' | 'part' | 'day' | 'checklist' | 'date' | 'season' | 'no-check' | 'leave' | 'light' | 'check' | 'camp' | 'reminders' | 'why' | 'depart' | 'method' | 'giveXp' | null>(null);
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
  // Leave the dungeon (M5 step 12, DG17): opened from its quick button, or from End expedition while the pack's
  // dungeon-exit rule is on and no escape rolls were asked for yet; and whether rolls were asked for this expedition.
  const [leaveFor, setLeaveFor] = useState<'leave' | 'end'>('leave');
  // Leave the dungeon's sheet (st-4, S2; page 16, T6b): NOT at a way out (the two ways) or CAN'T TELL (a first row that
  // leaves at once); AT never opens it (the tap leaves).
  const [leaveCase, setLeaveCase] = useState<'not' | 'cantTell'>('cantTell');
  const readingWayOut = useRef(false);
  const [askedRolls, setAskedRolls] = useState(false);
  // Where? (DG1): the place typed or picked for the next Start expedition; recent places to pick from; and where the
  // expedition under way started. All the GM's alone (DG9).
  const [placeText, setPlaceText] = useState('');
  const [recent, setRecent] = useState<StartPlace[]>([]);
  // Where the expedition under way started (DG1), with the expedition it belongs to: Start sets it from the Where?
  // picked, so the heading names the place from the first frame the expedition shows; the read below confirms it.
  const [startPlaceOf, setStartPlaceOf] = useState<{ trip: string; place: StartPlace | null } | null>(null);
  // Where? through the picker (pull request 2): what was picked, the campaign's recent places, the packs' places
  // (for the picked place's words) and, under way, the region the party is in (⚑ 7).
  const [wherePicked, setWherePicked] = useState<PickedPlace | null>(null);
  const [pickingWhere, setPickingWhere] = useState(false);
  // B7 (⚑ 4, DP1): Start tapped with no Where? picked: the pop-up "Pick a Location first".
  const [needPlace, setNeedPlace] = useState(false);
  const [recentRows, setRecentRows] = useState<Place[]>([]);
  // fno-1: whether the party stands in a settlement between expeditions (the GM's; the Depart sheet's start).
  const [inSettlement, setInSettlement] = useState(false);
  const [packPlaces, setPackPlaces] = useState<readonly PackPlace[] | null>(null);
  const [regionNow, setRegionNow] = useState<string | null>(null);
  // December dec-7 piece 3 (rg-4, pf-12b, rg-5): the check of the place the party is in, when it stands in for the
  // mode's scheduled encounter checks (the GM's; null: none, or the setting's is in force there). Read here as the
  // place's chain and switches; the check itself is worked out once the setting's tables are known, for its name (B9).
  const [placeCheckRead, setPlaceCheckRead] = useState<{ chain: ChainEntry[]; switches: RuleSwitch[] } | null>(null);
  // The region the party is in, by the place's pack chain (the band's session line, S1); the GM's.
  const [regionName, setRegionName] = useState<string | null>(null);
  // The party's place and the places it sits in, as the pack gives them (the GM's): the strip's procedure, where a
  // place carries one (S7, mc-54). Empty: none read.
  const [placeChain, setPlaceChain] = useState<readonly ChainEntry[]>([]);
  // Whether the two reads Make camp leans on have answered for this expedition (B18; the review of #1020): the place's
  // chain above, and the waiting encounters. "Not read yet" and "couldn't read" are kept apart from "none": null until
  // a read answers, then the expedition it answered for and whether it could be read.
  const [placeRead, setPlaceRead] = useState<{ expedition: string; ok: boolean } | null>(null);
  const [waitingRead, setWaitingRead] = useState<{ expedition: string; ok: boolean } | null>(null);
  // The players' top (S15; st-7, mc-39b, mc-50): the last place shown to each of the reader's groups, and the shown
  // place's own check where it stands in (public.encounter_check_for_players: when it's rolled and its chance, never
  // its table). Players only; read again with the log. The last good read stays through a failed one, but only for the
  // expedition it was read on: a new expedition starts with nothing shown (#883's review).
  // The players' page took the band's facts as its tiles (la-7; #902): the band then shows no row of them.
  const [factsInPage, setFactsInPage] = useState(false);
  const [shownRead, setShownRead] = useState<{ trip: string | null; places: ReadonlyMap<number, string>; checks: readonly PlayersCheck[] }>({ trip: null, places: new Map(), checks: [] });
  // The strip's step whose text is open (S7, mc-55).
  const [stepOpen, setStepOpen] = useState<StripStep | null>(null);
  // The players' top's fold (sf-11; page 44, PS2 A), remembered on the device with its own memory. The GM's band has no
  // fold since gpp-5 (93-18C: nothing is left in it to fold), so the GM's Scene reads no fold.
  const [topOpen, setTopOpen] = useSceneTopOpen('players');
  // The GM's header folds as the Scene scrolls (FB-6; 94-4, 94-5, 94-P2): this Scene draws the strip's turn and Next
  // turn, and the band over the page, into the top row's slots (headerFold.tsx).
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
  // The Depart sheet's own pick of how the party explores (#864's review): kept to the sheet, cleared when it closes or
  // starts, so a pick never changes the town's step.
  const [departPick, setDepartPick] = useState<string | null>(null);
  // The method a pack's place gave the Depart sheet, with its line (FX2-13; 72-G1): shown while that method is still
  // the pick; a tap by hand, or a place that gives none, clears it.
  const [departFrom, setDepartFrom] = useState<{ method: string; line: string } | null>(null);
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
  const [lastFresh, setLastFresh] = useSticky<CardLine[]>(sticky('lastFresh'), []);
  // The same lines, read by a toast's Undo: the toast is made during its advance, before this render's lastFresh
  // holds that advance's lines, so it reads them here (fix-toast-undo-stale-lines).
  const lastFreshNow = useRef(lastFresh);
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
  // The session whose "Resumed: …" line this device has moved past (its first advance; DG16).
  const [resumedDone, setResumedDone] = useSticky<string | null>(sticky('resumedDone'), null);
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
  const reminders = sliceTime ? sliceTime.reminders : ownReminders;
  const [rechargeItems, setRechargeItems] = useState<RechargeItem[]>([]);
  // Encounter tables, full screen (M5b step g3, B2): which opened them (a hit, or Explore's row), and the GM's pins
  // for this session (null until read).
  const [tablesOpen, setTablesOpen] = useState<'hit' | 'explore' | null>(null);
  const [pins, setPins] = useState<TablePin[] | null>(null);
  // Everyone's lit lights (M5 step 7), named with their characters: they burn on the clock (the database burns them
  // out as it moves); the engine says which warn or burn out on an advance, and what Set time… runs out.
  const [ownLights, setLights] = useState<PartyLight[] | null>([]);
  const lights = sliceTime ? sliceTime.lights : ownLights;
  // Every light row as stored (GP5 #1389): the GM's Light tile lists those put out or burnt out too.
  const [ownLightRows, setLightRows] = useState<CharacterLight[]>([]);
  const lightRows = sliceTime ? (sliceTime.lightRows ?? []) : ownLightRows;
  // The party's groups in play (DG14): with a split, each group gets its own wandering checks on the same schedule.
  const [groupNumbers, setGroupNumbers] = useState<number[]>([1]);
  // Statuses and rest (M5 step 9): the statuses on now (their timers on the hour track and in Set time…'s line), who
  // is in play (names, and a player's own characters for Rest this turn), and everyone's rest choices.
  // On the store (perf P3a) it reads again with each answer, not with the log.
  // The GM's own Scene (ST3c, #1203): from his Scene's slice, with the secret timers; null until its first answer.
  const statusStored = onStore ? storeTime : gmOnStore ? (gmTime && gmPlace ? { ...gmTime, secrets: gmPlace.statusSecrets } : null) : undefined;
  // On it, a command of the Scene's own reads the slice again (`version`, below), and the book reads with its answer.
  const { book: statusBook } = useStatusBook(db, user, campaign.id, onStore ? version : gmOnStore ? 0 : logVersion + version, statusStored);
  const [ownMarchers, setMarchers] = useState<Marcher[]>([]);
  const marchers = sliceTime ? sliceTime.marchers : ownMarchers;
  const [ownRests, setRests] = useState<CharacterRest[]>([]);
  const rests = sliceTime ? sliceTime.rests : ownRests;
  const [restAbout, setRestAbout] = useState(false);
  // The rest flow (B5): which group each character is in (one flow per group), and the GM's Minimise on this device.
  const [ownMembers, setMembers] = useState<GroupOf | null>(null);
  const members = sliceTime ? sliceTime.members : ownMembers;
  const [restMinimised, setRestMinimised] = useSticky<boolean>(sticky('restMinimised'), false);
  // The rest panel as a sheet (S8b; T2: a row's Answer… opens it), by the group it answers for.
  const [restSheet, setRestSheet] = useState<number | null>(null);
  // Whether "Waiting for you" holds what waits (the GM's place page, or one loading).
  const panelOn = useWaitingPanelOn();
  const busy = useRef(false);
  // Today's weather (M5b; ruled 2026-10-30, D1, S2-1, A8–A12): the players' card, folding away (the Weather fact keeps it, S15);
  // the GM's is the Weather fact and its sheet (S10, T6), opened by the fact or by "Weather: to roll" in Waiting for you.
  // The GM's own Scene (ST3c, #1203): the scene, the weather and its people from his Scene's slice, once per answer.
  const gmWeather = useMemo(() => (gmTime && gmPlace ? { scene: gmTime.scene, weather: gmTime.weather, people: gmPlace.weatherPeople } : null), [gmTime, gmPlace]);
  const weather = useWeather(db, user, campaign.id, gmOnStore ? 0 : version, onStore ? storeTime : gmOnStore ? gmWeather : undefined);
  const weatherFold = useWeatherFold(weather.view);
  const [weatherOpen, setWeatherOpen] = useState(false);
  // The place's procedure strip in a pop-up, from the band's ⋯ during an expedition (gpp-12).
  const [procedureShown, setProcedureShown] = useState(false);
  // The calls to adventure and rumours sent to this player (P7; page 40): read again with the log, last in the slot;
  // read only while the players' slot is drawn (its table view, once the time has loaded).
  const playerCalls = usePlayerCalls(db, user, campaign.id, !gm && !compact && !!tableView && scene !== null && scene !== 'error', logVersion + version, storeTime?.calls);
  // K18d: the find card for the player's own active character, in the calls' place (p45-3, p45-23). None in the GM's
  // view of a player's Scene (⚑ F5's lean, as on the Pack).
  const findsFor = gm || compact || !tableView || player !== undefined ? null : (marchers.find((m) => m.kind === 'pc' && m.ownerUserId === user.id)?.id ?? null);
  const findCard = useSceneFinds({ db, user, campaignId: campaign.id, characterId: findsFor, onOpenPack });
  // The encounter results the GM revealed (sf-7b; EN5): the words alone, a card each in the slot until "Got it" puts it
  // away on this device (sf-23); read, like the calls, only while the players' slot is drawn.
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
  const expeditionId = scene !== null && scene !== 'error' ? (scene.expedition?.id ?? null) : null;
  const startPlace = startPlaceOf && startPlaceOf.trip === expeditionId ? startPlaceOf.place : null;
  // On the store (perf P3a): its last answer's, during an expedition only, as the players' own read below.
  const playersChecks = storeTime ? (expeditionId ? storeTime.checks : []) : shownRead.trip === expeditionId ? shownRead.checks : [];
  // Starts empty on each mount (no expedition shown yet) and as a kept tab shows (useTabRef), so one already in play when
  // the strip is drawn or shown again counts.
  const shownExpeditionRef = useTabRef<string | null>(null);
  useEffect(() => {
    const before = shownExpeditionRef.current;
    shownExpeditionRef.current = expeditionId;
    // An expedition in play after none was shown, not merely still shown as End expedition is sent.
    if (!endedLines || before !== null || expeditionId === null) return;
    setLastFresh(endedLines.lines);
    lastFreshNow.current = endedLines.lines;
    setEndedQuiet(false);
    setEndedLines(null);
  }, [expeditionId, endedLines, setLastFresh, setEndedQuiet, setEndedLines, shownExpeditionRef]);
  // Set start time › (B13, ruled 2026-11-01, A): whether the clock has moved, for the GM's quiet Set start time ›. The
  // GM's full strip reads the log's facts from his Scene's slice (ST3a, #1200); null until both are read.
  const sceneClock = scene && scene !== 'error' ? scene.clock : null;
  const clockMoved = gm && !compact && sceneClock && settings && gmValue ? clockMovedOf(sceneClock.seconds, campaignUnits(settings, setting?.rulesSets ?? []), gmValue.clockMoves) : null;
  // The place's own check standing in (dec-7 piece 3), the GM's: on the Scene and in the compact strip alike, so an
  // advance from either sets the mode's encounter checks aside there (review of a5e54923).
  const placeReadAnswered = useCallback((read: { chain: ChainEntry[]; switches: RuleSwitch[] } | null | 'unread', trip: string | null) => {
    // A failed read keeps the strip's last good chain (S7), so a blip doesn't swap the place's steps for the mode's.
    setPlaceChain((last) => chainAfterRead(last, read));
    setPlaceRead(trip ? { expedition: trip, ok: read !== 'unread' } : null);
    const found = read === 'unread' ? null : read;
    setPlaceCheckRead(found ? { chain: found.chain, switches: found.switches } : null);
    // The band's session line names the region the party is in, where the pack's places say it (S1).
    setRegionName(regionOfChain(found?.chain ?? null));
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
  useEffect(() => {
    if (gm || compact || !expeditionId || onStore) return;
    let current = true;
    void Promise.all([loadLastShownPlaces(db, campaign.id, readAs), loadPlayersCheck(db, campaign.id, readAs)]).then(([places, checks]) => {
      if (!current) return;
      setShownRead((last) => {
        const kept = last.trip === expeditionId ? last : { trip: expeditionId, places: new Map<number, string>(), checks: [] };
        return { trip: expeditionId, places: places ?? kept.places, checks: checks ?? kept.checks };
      });
    });
    return () => {
      current = false;
    };
  }, [db, gm, compact, campaign.id, expeditionId, logVersion, version, readAs, onStore]);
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
      setRecent(gmPlace.recentPlaces);
      setRecentRows(gmPlace.recentRows);
      setInSettlement(gmPlace.inSettlement);
    }
    setRegionNow(thisTrip ? gmPlace.regionNow : null);
    setRechargeItems(gmPlace.recharging);
    if (gmPlace.time) setGroupNumbers(groupsOf(gmPlace.time.members, gmPlace.time.marchers.map((m) => m.id)).map((g) => g.number));
  }
  useEffect(() => {
    if (!gm || compact || !wherePicked || packPlaces) return;
    let current = true;
    void loadPackPlaces(db, campaign.id).then((found) => current && setPackPlaces(found));
    return () => {
      current = false;
    };
  }, [db, gm, compact, campaign.id, wherePicked, packPlaces]);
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
  // Whether an escape roll is asked: from the GM's Scene's slice (ST3b, #1202), below.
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
    void loadPartyLightRows(db, campaign.id).then((found) => {
      if (!current) return;
      setLights(found?.party ?? null);
      setLightRows(found?.rows ?? []);
    });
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
  const [waiting, setWaiting] = useState<EncounterCard[] | null>([]);
  // The cards made at a place (EN5, encounter.meet), drawn after the hits' cards.
  const [metCards, setMetCards] = useState<MetCard[] | null>([]);
  // The cards: from the GM's Scene's slice (ST3b, #1202), below.
  // The reveals that stand (sf-4, A1's check_reveals, the GM's alone): which encounter card's "Reveal…" is the pressed
  // "Revealed", and the words its line quotes. Matched to a card by its hit, so a reveal from another expedition is
  // never one of this expedition's cards.
  const [reveals, setReveals] = useState<CheckReveal[]>([]);
  // The card's parts from the GM's Scene's slice (ST3b, #1202): the pins, and during an expedition whether an escape roll
  // is asked, the cards waiting on it (the expedition under way, the one the band shows) and the reveals that stand. Set
  // while rendering, as React's docs adjust state when other state changes (no effect): each answer, and each change of
  // expedition, is applied once; a tap here sets them at once meanwhile, as before.
  const [cardSeen, setCardSeen] = useState<{ card: GmCard; trip: string | null } | null>(null);
  if (gm && !compact && gmCard && (cardSeen?.card !== gmCard || cardSeen.trip !== expeditionId)) {
    setCardSeen({ card: gmCard, trip: expeditionId });
    setPins(gmCard.tablePins);
    if (expeditionId) {
      setAskedRolls(gmCard.requests.some((r) => r.kind === 'escapeRoll' && r.expeditionId === expeditionId));
      setWaiting(gmCard.waiting.filter((c) => c.encounter.expeditionId === expeditionId));
      setMetCards(gmCard.met.filter((c) => c.encounter.expeditionId === expeditionId));
      setWaitingRead({ expedition: expeditionId, ok: true });
      setReveals(gmCard.checkReveals);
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
  const statBlockLines = useMemo(() => {
    const map = new Map<string, string>();
    for (const e of setting?.all ?? []) {
      const said = e.kind === 'statBlock' ? (e.data as Record<string, unknown>).description : undefined;
      if (typeof said === 'string' && said.trim()) map.set(e.packEntryId, said.trim());
    }
    return map;
  }, [setting]);
  const describeRow = (row: TableRow) => row.note ?? (row.statBlockId ? (statBlockLines.get(row.statBlockId) ?? null) : null);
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
  const atHandRead = useMemo(() => (setting ? { packs: setting.packs, entries: setting.all } : null), [setting]);
  const metPartsOf = (card: MetCard) => (atHandRead ? metCardParts(card.encounter.pieces ?? [], atHandRead) : { details: [], others: [] });
  const tables = useMemo(() => {
    const map = new Map<string, ReadTable>();
    // Only the tables in play: one an option or the campaign's allowed state switches off is offered nowhere (US 24, #322).
    for (const e of entriesInPlay(setting?.all ?? [])) {
      if (e.kind !== 'table') continue;
      const read = readTable(e.packEntryId, e.name, e.data);
      if (read) map.set(e.packEntryId, read);
    }
    // A row's stat block and next table may be in another attached pack (December 5a): resolved once, here.
    return withRowLinks(map, { packs: setting?.packs ?? [], entries: setting?.all ?? [] });
  }, [setting]);
  // The reader of a link's book entry over this person's setting (pw-5), for the Light pop-up's rule (pp-15): the
  // setting already read here, so no second load.
  const settingLinks = useMemo(() => (setting ? linkDetailsOf({ packs: setting.packs, entries: setting.all }) : null), [setting]);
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
  const settingsKey = onStore ? storeTime : logVersion;
  useEffect(() => {
    if (settingsKey === null) return;
    let current = true;
    void loadCampaignSettings(db, campaign.id).then((found) => current && setSettings(found));
    return () => {
      current = false;
    };
  }, [db, campaign.id, settingsKey]);
  useEffect(() => {
    if (onStore || gmOnStore) return;
    let current = true;
    void loadTownSwitches(db, campaign.id).then((found) => current && setOwnSwitches(found));
    return () => {
      current = false;
    };
  }, [db, campaign.id, onStore, gmOnStore, logVersion, version]);
  useEffect(() => {
    let current = true;
    void loadCampaignSetting(db, user.id, campaign.id).then((found) => current && setSetting(found));
    return () => {
      current = false;
    };
  }, [db, user.id, campaign.id, logVersion]);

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
        {tableView?.body(() => null)}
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
        {tableView?.body(() => null)}
      </section>
    );
  }

  const rulesSets = setting?.rulesSets ?? [];
  const units = campaignUnits(settings, rulesSets);
  const exploration = readExploration(rulesSets);
  const choices = setting ? settledChoices(setting) : {};
  const { clock, session, expedition, seasonNotNow: seasonDeclined, played = false, campaignMode = 'downtime', lastMode = null } = scene;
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
  const mode: Mode | null = expedition
    ? isPointToPoint(expedition.mode)
      ? pointToPoint(exploration.modes, unitHere)
      : (modeById(exploration.modes, expedition.mode) ?? modeById(FALLBACK_MODES, expedition.mode) ?? FALLBACK_MODES[0]!)
    : null;
  // In town the current mode (its step is the main advance): the mode the last expedition ended in (dt-2: after End
  // expedition the party stays in that mode, a town's parts of the day). The Depart sheet starts on it, except (fno-1)
  // on the town way when no expedition was ever started or the party is in a settlement (`departSheetModeOf`); the
  // sheet's own pick (`departPick`) wins and changes only the expedition it starts. The town's own mode is unchanged.
  // B7 (p2p-5; page 24, DP1): the sheet offers the campaign's modes and Point to point (`methodsOf`); its method is unset
  // until Where? is picked, then filled in from the place (`placeMethodOf`) and open to the GM's tap (`departMethodOf`).
  const pickedMode = departModeOf(exploration.modes, modeId, lastMode)!;
  const methods = methodsOf(exploration.modes);
  const departMode = departMethodOf(methods, { picked: departPick, placed: wherePicked !== null, last: modeId ?? lastMode, inSettlement });
  const todayTags = weather.view.kind === 'in' ? (weather.view.weather?.tags ?? []) : undefined;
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
    // The answer reloads the screens and this Scene in one draw (#1194); only a command that never answered (refused
    // before it was sent, not logged, or a tap the queue gave up on at its limit) raises the counts here. `context`: a
    // GM ruling's reason (Give XP's Why, LU6), on the log line.
    const { value: result, answered } = await runAnswered((requestId) => runCommand(registry, db, user, command, input, { ...context, requestId }), () => setVersion((v) => v + 1));
    busy.current = false;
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
  // Timed statuses (M5 step 9): on the hour track as effects ending (a secret one only on the GM's), and in Set time…'s
  // "ran out" line. The database ends them as the clock moves.
  const nameOf = (id: string) => marchers.find((m) => m.id === id)?.name ?? 'someone';
  const liveStatuses = statusBook && statusBook !== 'error' ? statusBook.statuses : [];

  // Rest (B5, the shared flow): the mode's rule now, the pack's condition for Push on, the rule in the pack's words
  // for ⓘ, and one flow per group in play: due when its countdown runs out, or called with the Rest button.
  const rest = expedition && mode ? restNow(mode, units, expedition.startedAt, now, perStep) : null;
  const restCondition = (() => {
    const id = rest?.condition ?? null;
    if (!id) return null;
    const found = statusBook && statusBook !== 'error' ? statusBook.conditions.find((c) => c.id === id) : undefined;
    return found ?? { id, name: id.charAt(0).toUpperCase() + id.slice(1).replace(/-/g, ' '), icon: null, stacks: false, levels: null, defaultRounds: null, note: null };
  })();
  const restWords = mode ? restRuleWords(mode, restCondition?.name ?? null) : [];
  const restDay = mode?.pace === 'day';
  const groupsInPlay = members ? groupsOf(members, marchers.map((m) => m.id)) : [{ number: 1, ids: marchers.map((m) => m.id) }];
  const flows: RestFlow[] =
    rest && expedition
      ? restFlows({
          groups: groupsInPlay.map((g) => ({ number: g.number, members: g.ids })),
          rests,
          startedAt: expedition.startedAt,
          now,
          every: rest.every,
          step: perStep ?? rest.every,
          forcedGroups: forcedRestGroups(travelRows?.values() ?? [], (openCamps ?? []).map((c) => c.camp)),
        })
      : [];
  const mineIds = marchers.filter((m) => m.ownerUserId === me).map((m) => m.id);
  const myFlows = gm ? flows : flows.filter((f) => f.members.some((id) => mineIds.includes(id)));
  const splitFlows = flows.length > 1;
  const restOf = (id: string) => rests.find((r) => r.actorId === id);
  const statusSecrets = statusBook && statusBook !== 'error' ? statusBook.secrets : new Map();
  // Where the party is (the first group's travel row, as ga-2's groundNow reads it): its terrain feeds the checks the
  // way the travel card's Move… does (gate walk, the night encounter, 2026-11-10). No row: no terrain. The route
  // waits on a ruling (⚑ 1 of the status file, 2026-11-10-fix-night-check-terrain-and-answered).
  const firstTravelRow = travelRows ? [...travelRows.values()].sort((a, b) => a.group - b.group)[0] : undefined;
  const running = (season: string | null = date?.season ?? null): Running | null =>
    expedition && mode
      ? {
          rules: exploration,
          mode,
          units,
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
          // ⚑ 7 (#532): the region of the party's place, so its own encounter tables come first after a hit.
          situation: {
            choices,
            season,
            placeTableId: null,
            region: regionNow ?? undefined,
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
          },
        }
      : null;

  /**
   * Runs an advance that runs the procedure. The first one that needs the season while the calendar has no start
   * asks "Which season?" first (ruled 2026-10-29); Not now goes on without it, and isn't asked again on any GM device
   * until the next session (ruled 2026-10-30). The day the advance lands on (the day whose steps run) becomes the
   * chosen season's first day (ruled 2026-10-30).
   */
  function withSeason(plan: (engine: Running) => ProcedureSummary | null, title: string, command: ClockCommand | MoveCommand): Promise<boolean> {
    // Resolves when the advance is done: true once the clock moved (Move on closes its sheet only then), false when it
    // was refused or held. While "Which season?" waits, it waits with it.
    return new Promise((resolve) => {
      const go = (season: string | null) => void advance(plan(running(season)!), title, command).then(resolve);
      const engine = running();
      if (engine && months.length > 0 && !start && !seasonDeclined && seasonsOf(months).length > 0 && needsSeason(engine)) {
        waitingForSeason.current = { go, landsAt: plan(engine)?.to ?? now };
        setAsking('season');
        return;
      }
      go(date?.season ?? null);
    });
  }

  /** Calendar start, saved with the campaign's settings (logged; no toast: the date line shows it, Undo in the log, 92-7). */
  async function saveStart(next: CalendarStart): Promise<{ on: ChangeTarget | null } | null> {
    const saved = await actOn(updateCampaign, { campaignId: campaign.id, settings: { ...(settings ?? {}), calendarStart: { month: next.month, day: next.day } } as Json });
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
    if (next.date && time) {
      const dated = await saveStart(next.date);
      if (!dated) return false;
      return (await saveStartTime(time)) !== null;
    }
    if (next.date) return (await saveStart(next.date)) !== null;
    if (time) return (await saveStartTime(time)) !== null;
    return true;
  }

  /** Fresh lines join the card (a line already there counts up; a note that can't be checked shows once). */
  function addToCard(unsplit: CardLine[], title: string, split = true) {
    const fresh = withLightNames(split ? perGroup(unsplit, groupNumbers) : unsplit, lights ?? []);
    setCard((c) => mergeCard(c, fresh.filter((l) => l.decision !== 'info' || !c.some((x) => x.key === l.key))));
    setLastFresh(fresh);
    lastFreshNow.current = fresh;
    setEndedQuiet(false);
    // These are the last lines now (a Downtime day, say): an expedition starting later doesn't bring the old ones back.
    setEndedLines(null);
    setCardTitle(title);
    setHit(null);
  }

  /** The scene's state at the tap, as the step plan reads it (CS1); `nightResults` once `readsNightResults` asks. */
  function stepScene(nightResults: readonly CheckResult[] = []): StepScene {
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
      nightResults,
      switches,
    };
  }

  async function advance(result: ProcedureSummary | null, title: string, command: ClockCommand | MoveCommand): Promise<boolean> {
    // Move on (5b-0, pt-f2): the same advance, sent as place.moveOn; the clock's camps and travel days are a day-scale
    // thing a move between linked places doesn't apply (dec-4: Move on is a turn-scale mode's).
    const moving = 'moveOn' in command ? command.moveOn : null;
    if (!clock || !result || !expedition) {
      refusal.refuse(STEP_UNREAD);
      return false;
    }
    // The step plan (CS1) works out the rest, the camps, the night check, the travel days and the morning's reset; the
    // advance reads, sends and draws what it says. A crossing (EB7) brings the new method's mode.
    const step: AdvanceStep = {
      kind: 'advance',
      expedition,
      from: result.from,
      to: result.to,
      command: moving ? 'moveOn' : command === advanceTimeBy ? 'advanceBy' : command === nextPartOfDay ? 'partOfDay' : 'advance',
      title,
      lines: perGroup(cardFrom(result, { info: scheduleInfo, mode, units, startedAt: expedition.startedAt, skippedHooks: hooks.skipped }), groupNumbers),
      method: moving?.method ? (modeById(exploration.modes, moving.method.id) ?? modeById(FALLBACK_MODES, moving.method.id) ?? null) : null,
    };
    // A night check recorded at this time (on any GM device, or before a reload) counts as answered.
    const results: CheckResult[] = readsNightResults(stepScene(), step) ? ((await loadCheckResults(db, campaign.id, 24)) ?? []) : [];
    const planned = stepPlan(stepScene(results), step);
    if ('stop' in planned) {
      setNightAsked(planned.asked);
      const { added } = addCheckNow(card, planned.stop);
      setCard((c) => addCheckNow(c, planned.stop).card);
      setHit(null);
      setCardTitle('The night');
      show({
        text: planned.toast,
        onUndo: () => {
          setCard((c) => withoutLines(c, added));
          setNightAsked(null);
        },
      });
      return false;
    }
    const { plan } = planned;
    // A move into a new day starts each group's travel day with it (fix F86/F87): the day's budget is worked out here,
    // from the travel view read at the time the move reaches (that day's weather, the travellers' speeds now), and
    // the database starts the days with the clock, so the day's record never waits for a travel card to be open.
    // DC4 (#887): read, not waited for: the command waits for the days at its send, so the time shows at the tap.
    let travelUnread = false;
    const morningRead =
      plan.readsTravelDays && setting && settings && members
        ? loadTravelView(db, campaign.id, { clock: { ...clock, seconds: result.to }, session, expedition, seasonNotNow: seasonDeclined }, setting, settings as Record<string, Json | undefined>, members, marchers, { userId: me, gm }).catch(() => {
            // The day still moves; its toast says the travel days did not start (cs-22; review B7).
            travelUnread = true;
            return null;
          })
        : null;
    const daysRead = morningRead?.then((found) => (found ? travelDayStarts(found) : []));
    // When "Which season?" has just set the calendar's start for this step, its toast ("Today is …") would be replaced
    // at once: the step's toast says it first and its one Undo takes back both, the step then the start.
    const season = seasonSaved.current;
    seasonSaved.current = null;
    // dc-3 (DC4, #887; 80-C1): the main advance shows the new time at the tap, in the heading (the command's change on
    // the GM's clock slice) and in its toast, with Undo; the step's own toast takes its place once the move has answered.
    // Its Undo shows the time back at once too, and runs once this advance has finished, so it takes back what came.
    let undoTapped = false;
    let finish = () => {};
    const finished = new Promise<void>((resolve) => (finish = resolve));
    const undoAtOnce = () => {
      undoTapped = true;
      const shown = showUndo(db, user.id, campaign.id, advanceTime.name, { value: clockKey(campaign.id) });
      void finished.then(() => undoClock(shown)).then((undid) => (season && undid ? undoNewest('campaign.update', season.on) : undefined));
    };
    // Its words are the heading's new time ("Dungeon, turn 2."), as page 80 draws (review ⚑ 3, Francis, 9 Dec).
    const atOnce = command === advanceTime && !compact && !busy.current && !moving && mode ? headingAt(result.to) : null;
    const shownAt = atOnce === null ? null : toasts.show({ text: `${season ? `${season.words}. ` : ''}${atOnce}.`, onUndo: undoAtOnce });
    // However it ends, a read that throws included, an Undo tapped at once then runs (review B3).
    try {
      const moved = moving
        ? await act(placeMoveOn, { campaignId: campaign.id, placeId: moving.placeId, turns: moving.turns, seconds: plan.seconds, clock, way: moving.way, rest: plan.rest ? restArg(plan.rest) : null, method: moving.method?.id ?? null, opens: moving.opens ? { route: moving.opens.route, label: moving.opens.label } : null, ask: moving.ask, resetTown: plan.town !== null })
        : await act(command as ClockCommand, {
            campaignId: campaign.id,
            clock,
            seconds: plan.seconds,
            rest: plan.rest ? restArg(plan.rest) : null,
            ...(plan.camps.length ? { camps: plan.camps } : {}),
            ...(daysRead ? { days: daysRead } : {}),
            resetTown: plan.town !== null,
          });
      if (!moved) {
        seasonSaved.current = season;
        return false;
      }
      // Arrived at a settlement: the treasure the party carries counts for party XP, once each (LU3, lu-3), in its own
      // logged lines after the move; the move's toast and Undo are its own. Move on moves the party's own group alone:
      // public.move_between_places refuses a split party and moves group 1 (review of #1049, nit 11).
      if (moving) void countTreasureOnArrival(registry, db, user, { campaignId: campaign.id, placeId: moving.placeId, group: MOVE_ON_GROUP });
      const morning = (await morningRead) ?? null;
      const days = (await daysRead) ?? [];
      // What the morning brought each group: not a new toast, but the one the travel card's own start showed until now
      // (the same words, at the same moment, on Scene only): the day's points, what went unused, an arrival or what's owed.
      const startedRows = morning && days.length ? await loadTravelGroups(db, campaign.id, expedition.id) : null;
      const dayWords = days.flatMap((d) => {
        const before = morning?.rows.get(d.group);
        const after = startedRows?.get(d.group);
        return morning && before && after && after.day === d.day ? [dayStartWords(morning.travel, groupsInPlay.length > 1 ? groupName(d.group) : 'the party', d.day, before, after)] : [];
      });
      // The town switches turned off at the next morning with the move (sw-3, CS2): its own Simple log line in the move's
      // request, and a line on the card.
      const townLines = townOff(plan.town);
      if (session) setResumedDone(session.id);
      if (plan.rest) setRestMinimised(false);
      // dec-4 piece d: after a move, its encounter check goes on the card as Encounter check (⋯) puts it there, at the
      // time the move lands; a crossing that passes a place with its own check uses that place's (frame 13).
      const moveCheck = moving ? moveCheckLines(command as MoveCommand, result.to) : [];
      const fresh = [...plan.lines.due, ...plan.lines.rest, ...plan.lines.camps, ...townLines, ...moveCheck];
      addToCard(fresh, title, false);
      setRecorded(new Map());
      setNotes(settings?.hideProcedureNotes === true ? '' : noteLine(result));
      const undo = shownAt !== null ? undoAtOnce : season ? () => void undoClock().then((undid) => (undid ? undoNewest('campaign.update', season.on) : undefined)) : () => void undoClock();
      // A light that burnt out with the move is an urgent item behind the "!" (notices-for-the-gm, "The light's item"):
      // the step's toast no longer names it (st-1's words go). Without the pop-ups (a town) it is a line on the card.
      const said = (text: string) => [season ? `${season.words}. ${text}` : text, ...(travelUnread ? ["The day's travel didn't start: the travel couldn't be read."] : [])].join(' ');
      // sf-3, ⚑ 4 (page 44, PS2 C): no "<title>, nothing due" line stands on the Scene during an expedition, so the
      // step's toast says it, where the step brought nothing and nothing else waits on the card (the line's own rule).
      // With the pop-ups, a light's running-low line is no item (its time left makes the item, review Important 1): it
      // counts only once the light goes out this turn or next.
      const withPopUps = gm && !compact && panelOn;
      const counted = (lines: CardLine[]) => (withPopUps ? lines.filter((l) => !l.key.startsWith('light-low:')) : lines);
      const lightDue = withPopUps && (lights ?? []).some((l) => lightDueIn(stepsLeft(l, result.to, perStep)) !== null);
      const nothingDue = counted(fresh).length === 0 && counted(card).length === 0 && !lightDue;
      const quiet = (text: string) => (nothingDue ? `${text.replace(/\.$/, '')}, nothing due.` : text);
      // The compact strip (DG2) has no card of its own: a toast says what came due, with Undo for the move.
      if (compact) {
        const due = fresh.filter((l) => l.decision !== 'info').length;
        show({ text: said(`${title}, ${due === 0 ? 'nothing due' : due === 1 ? '1 thing on the card' : `${due} things on the card`}`), onUndo: undo });
      } else {
        // One toast a group, as when each group's travel card started its own day (the last one stays up).
        // Next turn's Undo is in the toast (mc-57; the band has no Undo button, st-1): on the last day's toast, else on
        // one that names the step reached; a Move on's names where the party moved ("Moved to The jetty.").
        const finals: ToastRequest[] = dayWords.map((text, i) => (i === dayWords.length - 1 ? { text: said(quiet(text)), onUndo: undo } : { text }));
        // A crossing (EB7; 69-17, 69-18 B): "Moved to 0. Arrival. Now exploring by Wilderness."; the move's one Undo puts the method back too.
        // A lock's Yes (EB8; 69-11 D): "Moved to 7. The Strongroom. The strongroom door is open."; its Undo locks it again.
        // Under it, the way, its time and what follows (SL2b, #1055; 81-4 T): "Rowing, 1 turn. Then Lurkers, 1 in 6."
        if (dayWords.length === 0 && moving) finals.push({ text: said(`${quiet(`${title}.`)}${moving.opens ? ` ${moving.opens.words}` : ''}${moving.method ? ` ${METHOD_WORDS.now(moving.method.name)}` : ''}`), detail: moving.line, onUndo: undo });
        else if (dayWords.length === 0 && mode) {
          const reached = stepOfLine(expeditionLine(mode, expedition, result.to, units), mode.name);
          // Shown at the tap, the answer keeps the heading's time in its words (⚑ 3) and adds what the step brought.
          const words = shownAt !== null ? headingAt(result.to) : `${reached.charAt(0).toUpperCase()}${reached.slice(1)}`;
          finals.push({ text: said(quiet(`${words}.`)), onUndo: undo });
        }
        // Shown at the tap (DC4): the last of them takes the tap's toast's place, unless its Undo was tapped already.
        const last = finals[finals.length - 1];
        if (shownAt === null) finals.forEach(show);
        // `turn`, not `replace`: another toast that took the place does not drop the step's last words and Undo (B8).
        else if (last && !undoTapped) toasts.turn(shownAt, last);
      }
      return true;
    } finally {
      finish();
    }
  }

  /**
   * Puts back the clock's newest move (the toast's Undo). `shown`: the advance's Undo shown at once (DC4, #887; DC1's
   * `showUndo`), run as its `event.undo` once the queue is empty; its tap went back, nothing is undone. Gives back
   * whether the clock went back, so the season's Undo after it reaches no earlier change (review B9).
   */
  async function undoClock(shown: StoreChange | null = null): Promise<boolean> {
    if (shown) {
      await whenQueueEmpty(db, campaign.id);
      if (undoGone(shown)) {
        dropUndo(shown, null);
        return false;
      }
    }
    const eventId = await latestClockMove(db, campaign.id, user.id);
    if (!eventId) {
      const nothing = "Nothing to undo: the clock hasn't moved since it was last put back.";
      dropUndo(shown, nothing);
      show({ text: nothing });
      return false;
    }
    // The travel days the move itself started go back with it (the same request, fix F86/F87). Those the card started
    // after this move (its fallback, each in its own request) go back with it too, newest first, so
    // the day before comes back as it was (its forced march too; gate walk, finding 1a). The clock goes back first, so
    // the card never sees its day behind the clock and starts it again.
    // Only the days the groups were moved on to; a first day (a new expedition, a group split off since) stays.
    const starts = expedition ? await dayStartsAfter(db, campaign.id, expedition.id, eventId) : [];
    // Shown at once, the Undo is answered like `actOn`'s commands: the Scene reloads in the answer's draw (#1194).
    const { value: undone, answered } = await runAnswered(
      (requestId) => runCommand(registry, db, user, undoChange, { campaignId: campaign.id, eventId, authorUserId: user.id, ...(shown ? { shown } : {}) }, { requestId }),
      () => setVersion((v) => v + 1),
    );
    dropUndo(shown, undone.ok ? null : undone.message);
    const whose = (group: number) => (groupsInPlay.length > 1 ? `Group ${group}'s` : "the party's");
    let travelRefused: string | null = starts === null ? "the day's travel stays: the travel days couldn't be read" : null;
    // The travel days' Undos show nothing at once: no draw comes between their answers and the counts raised below.
    const travelBack = undone.ok && (starts?.length ?? 0) > 0;
    if (undone.ok) {
      for (const start of starts ?? []) {
        const back = await runCommand(registry, db, user, undoChange, { campaignId: campaign.id, eventId: start.eventId, authorUserId: null });
        if (!back.ok) {
          travelRefused = `${whose(start.group)} travel stays: ${back.message}`;
          break;
        }
      }
    }
    if (!answered || travelBack) {
      setVersion((v) => v + 1);
      logChanged();
    }
    if (!undone.ok) {
      show({ text: undone.message, error: true });
      return false;
    }
    // What that move brought comes off the card again (read now: the card's update runs after the ref is cleared).
    const taking = lastFreshNow.current;
    setCard((c) => {
      let left = c;
      for (const line of taking) for (let i = 0; i < line.count; i += 1) left = takeOne(left, line.key);
      return left;
    });
    setLastFresh([]);
    lastFreshNow.current = [];
    // Set-aside lines (an ended expedition) are none now too, as main's last lines are: none come back later.
    setEndedLines((e) => (e ? { ...e, lines: [] } : e));
    setNotes('');
    // The clock going back says itself on the band (92-T); only a travel day that stays is said.
    if (travelRefused) show({ text: `Put the clock back, but ${travelRefused}`, error: true });
    return true;
  }

  async function downtime(seconds: number, words: string) {
    if (!clock) return;
    // The step plan (CS1): the jump, the reminders that fell due in the gap (one card with counts) and its words. A jump
    // past a morning turns the town switches off with it, in its request (ap5-6, sw-3; CS2): its Undo puts them back.
    const plan = stepPlan(stepScene(), { kind: 'downtime', from: now, seconds, words, schedules, info: scheduleInfo });
    if (!plan) return;
    const moved = await actOn(passDowntime, { campaignId: campaign.id, clock, seconds: plan.seconds, resetTown: plan.town !== null });
    if (!moved) return;
    townOff(plan.town);
    if (gm && plan.lines.length > 0) addToCard(plan.lines, plan.title);
    // Kept: the step's toast carries the band's Undo, as Next turn's does (mc-57, st-1; #1342).
    show({ text: plan.toast, onUndo: () => void undoNewest('time.downtime', moved.on) });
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
    if (outcome === 'hit' && (line.check.hit.candidates.length > 0 || line.check.encounter) && tables.size > 0) setTablesOpen('hit');
    const next = nextWords(line);
    show({
      text: `${line.name}: ${outcome === 'miss' ? 'a miss' : rollsTable(line) ? 'to roll on its table' : 'a hit'}${next ? `, ${next}` : ''}${result.revealed ? ', players see it' : ''}`,
      onUndo: () =>
        void undoNewest(command.name, made.on, () => {
          setCard((c) => mergeCard(c, [{ ...line, count: 1 }]));
          setHit(null);
          setTablesOpen(null);
        }),
    });
  }

  /**
   * B2: the GM tapped the rolled row. With a hit open it's the check's result (check.setRoll, Simple); from Explore's
   * row without one, a row "rolled by hand" (tables.readByHand, Simple). Undo from the toast takes it back.
   */
  async function tapRow(tap: TableTap, unlight: () => void) {
    if (tablesOpen === 'hit' && hit) {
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
   * toast's Undo brings back both the card and the reveal, with the same words.
   */
  async function doneWaiting(card: WaitingCard, foes?: { amount: number; what: string }) {
    // A card made at a place (EN5) has no hit, and so no reveal.
    const shown = card.hit ? revealOf(card) : null;
    const done = await actOn(startEncounter, { campaignId: campaign.id, encounter: card.encounter });
    if (!done) return;
    if (card.hit && hit?.result.id === card.hit.id) setHit(null);
    const taken = shown && (await takeBackNow(shown)) ? [shown] : [];
    // Add N XP in Foes' XP (LU13, lu-35): the card closed as Done closes it, then one line of party XP, source foes; its
    // toast's Undo takes the line out, and the card's own log line brings the card back. A line that can't be written
    // falls through to the card's own toast, so its Undo stays on screen (review of #1049, nit 2).
    if (foes) {
      const added = await actOn(addToPartyXp, { campaignId: campaign.id, source: 'foes', amount: foes.amount, what: foes.what, from: { kind: 'encounter', ref: card.encounter.id } });
      if (added) {
        show({ text: `Added ${foes.amount.toLocaleString('en')} XP to party XP.`, onUndo: () => void undoNewest('xp.addToParty', added.on) });
        return;
      }
    }
    show({
      text: taken.length > 0 ? 'Encounter closed. Taken back from the players.' : 'Encounter closed.',
      onUndo: () => void undoNewest('encounter.start', done.on, taken.length > 0 ? () => void showAgain(taken) : undefined),
    });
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
    if (!(await takeBackNow(reveal)) || !offerUndo) return;
    show({ text: 'Taken back from the players.', onUndo: () => void showAgain([reveal]) });
  }

  /** One reveal taken back (check.takeBackWords), with no toast of its own; true when it was. */
  async function takeBackNow(reveal: CheckReveal): Promise<boolean> {
    const done = await act(takeBackCheckWords, { campaignId: campaign.id, revealId: reveal.id });
    if (done) setReveals((was) => was.filter((r) => r.id !== reveal.id));
    return !!done;
  }

  /** The Undo of a take-back: each reveal's words shown again (check.showWords), one after the other. */
  async function showAgain(taken: readonly CheckReveal[]) {
    for (const reveal of taken) {
      const made = await act(showCheckWords, { campaignId: campaign.id, resultId: reveal.checkResultId, words: reveal.words }, () => REVEAL_FAILED);
      if (made) setReveals((was) => [made, ...was.filter((r) => r.id !== made.id)]);
    }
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

  /** An answer for the rest under way (a player's own characters; the GM's flip, Everyone rests, No one rests). */
  async function answerFor(ids: string[], answer: 'rest' | 'push') {
    const characters = party.filter((p) => ids.includes(p.id));
    if (characters.length === 0) return;
    await act(answerRest, { target: { campaignId: campaign.id, characters }, answer });
  }

  /** The Rest button (B5): calls a rest for the group (or, with one open, answers Rest for the player's own). */
  async function restCalled(group: number) {
    const flow = flows.find((f) => f.group === group);
    const own = party.filter((p) => p.ownerUserId === me && (flow?.members.includes(p.id) ?? true));
    if (!flow || own.length === 0) return refusal.refuse('None of your characters is in this group.');
    // The answer shows in the rest's own rows (92-T): no toast.
    if (flow.open) return void (await act(answerRest, { target: { campaignId: campaign.id, characters: own }, answer: 'rest' }));
    const done = await actOn(callRest, { character: own[0]! });
    if (done) show({ text: 'You called a rest for the group. Everyone answers Rest or Push on.', onUndo: () => void undoNewest('rest.call', done.on) });
  }

  /** "Wren called a rest." for a flow called out of turn. */
  const calledWords = (flow: RestFlow) =>
    flow.called && !flow.due ? `${flow.called.by ? nameOf(flow.called.by) : 'Someone'} called a rest.` : flow.forced && !flow.due ? 'Rest due (forced march)' : null;
  /** A flow's rows: each character with their answer and statuses in words. */
  const restLines = (flow: RestFlow): RestLine[] =>
    flow.members.map((id) => ({ id, name: nameOf(id), answer: answerOf(restOf(id)), statuses: statusWordsOf(statusBook, id) || undefined }));
  /** The rest prompt and the GM's panel for the flows this person sees. */
  const restViews = myFlows.filter((f) => f.open);
  const restSummary = restWords[0] ?? null;
  /**
   * The Rest button under a group's marching order (B5, B18): for a player with a character in it, while the mode has a
   * rest rule. `tile`: the players' turn tile's Rest while due (sl-2; 81-1 R), small, the tent beside its word.
   */
  const restButton = (group: number, tile = false) => {
    const flow = flows.find((f) => f.group === group);
    if (gm || !flow || !flow.members.some((id) => mineIds.includes(id))) return null;
    return tile ? (
      <button type="button" className="button-secondary button-secondary--small players-facts__rest-button" onClick={() => void restCalled(group)}>
        <UiIcon name="camping-tent" size={20} />
        <span>Rest</span>
      </button>
    ) : (
      <button type="button" className="button-secondary rest-call" onClick={() => void restCalled(group)}>
        Rest
      </button>
    );
  };
  // The time band's light (B18): the player's own lit light and its time left; "◑ No light" when their group (the
  // GM: any group) has none lit in a dark mode (05: the "in darkness" symbol; the screen never dims).
  // The scene reading at now (CS3): the lit lights with their steps left, the minute of day, the campaign's day.
  const sceneNow = sceneReading({ at: now, lights: lights ?? [], units, perStep, startedAt: expedition?.startedAt ?? null, daySeconds: mode?.pace === 'day' ? perStep : null });
  const litNow = sceneNow.lights.map((r) => r.light);
  const darkGroups = expedition
    ? groupsInPlay.filter((g) => inDarkness({ underWay: true, pace: mode?.pace ?? null, travellingInDarkness: settings?.travellingInDarkness === true, group: g.ids, litBy: litNow.map((l) => l.id) }))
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
    const nightStop = nightAsked !== null || (openCamps ?? []).length > 0;
    const sun = daylightOn(daylightOf(rulesSets), { date, season: date?.season ?? null });
    const minute = minuteOfDay(at, units);
    return base ? { ...base, now: at, situation: { ...base.situation, night: isNight(sun, minute, nightStop, (perStep ?? 0) >= (units.day ?? Infinity)) } } : null;
  }

  /** The lines of a move's encounter check (dec-4 piece d), one per group, at the time the move lands. */
  function moveCheckLines(command: MoveCommand, at: number): CardLine[] {
    const through = command.moveOn.throughCheck ?? null;
    // Into a place whose "none" is in force the move asks for no check (dg-4); a crossing's own check still rolls.
    if (command.moveOn.intoNone && !through) return [];
    const base = running();
    // The move's own check by name, with the passing place's chance and table (frame 13: "Encounter check, with the
    // breakwater’s chance").
    const own = base ? checkNow(checkEngine(base, at)!).prompts.find((p) => p.kind === 'check') : undefined;
    const passingCheck = through ? { ...through, name: own?.name ?? through.name } : null;
    const passing = base && passingCheck ? { ...base, situation: { ...base.situation, locationCheck: passingCheck, locationCheckOnMove: false } } : base;
    const engine = checkEngine(passing, at);
    return engine ? perGroup(checkNowLines(checkNow(engine), { info: scheduleInfo, mode, units, startedAt: expedition?.startedAt }), groupNumbers) : [];
  }

  // Move on (5b-0, pt-f2): the sheet beside the strip runs its moves through this strip's advance. OfferMover offers
  // this render's mover and check on the GM's full strip (not the compact one); `move` resolves true only once the
  // clock has moved.
  const moveCheckEngine = gm && !compact ? checkEngine(running()) : null;
  // Check now's read: at a "none" place the setting's check, so a move out of it asks for that (dg-2, dg-4).
  const moveCheckFirst = moveCheckEngine ? checkNow(moveCheckEngine).prompts.find((p) => p.kind === 'check') : undefined;
  // A check with a table and no chance is a roll on that table (p2p-19, B9): the sheet's Then line names the table.
  const moveRollTable = moveCheckFirst && moveCheckFirst.kind === 'check' && moveCheckFirst.always ? moveCheckFirst.hit.tables[0] : undefined;
  const moveRoll = moveRollTable ? (tables.get(moveRollTable)?.name ?? null) : null;
  const moveCheck: MoveCheck | null = moveCheckFirst && moveCheckFirst.kind === 'check' ? { name: moveCheckFirst.name, chance: moveCheckFirst.chance, ...(moveRoll ? { roll: moveRoll } : {}) } : null;
  const mover: SceneMover = {
    move: async (request) => {
      if (busy.current) return false;
      const time = moveTime(request.time, request.extraTurns, units);
      if ('refusal' in time) {
        refusal.refuse(time.refusal);
        return false;
      }
      if (!running()) {
        refusal.refuse(STEP_UNREAD);
        return false;
      }
      // A far end the campaign hasn't made yet is made from the pack first (place.fromPack, its own line).
      let placeId = request.to.placeId;
      if (!placeId) {
        const entry = request.to.entry ?? (await loadReadablePlaceEntry(db, request.to.packId, request.to.entryId));
        if (!entry) {
          refusal.failed(PLACE_GONE);
          return false;
        }
        const made = await act(placeFromPack, { campaignId: campaign.id, entry, regionalTables: regionalTablesOfRulesSets(setting?.rulesSets ?? []) });
        if (!made) return false;
        placeId = made.id;
      }
      const moveOn = { placeId, turns: time.turns, way: request.way, throughCheck: request.throughCheck ?? null, intoNone: request.intoNone === true, method: request.method ?? null, opens: request.opens ?? null, ask: request.ask ?? null, line: moveToastLine(request) };
      return withSeason((engine) => advanceBy(engine, { value: time.turns, unit: 'turn' }), `Moved to ${request.to.name}`, { moveOn });
    },
    // Move on's "End expedition" at a Location the pack marks a way out (B10, p2p-22): it ends the expedition as the
    // menu's End expedition does at once (its command, its toast "Expedition ended. …" with Undo, the summary card),
    // with no escape rolls: the pack says the party is at a way out. While the last change is still saving, it says so
    // rather than nothing (the sheet stays open; #1086's review, finding 5), in the words the place's rules use.
    leave: async () => {
      if (busy.current) {
        refusal.refuse(STILL_SAVING);
        return false;
      }
      return endWithToast();
    },
    // The band's Next turn, from the GM's Player Actions sheet on the place page in a dungeon (DT2, DT6; #952): as the
    // band's own button, only while a session runs and nothing holds the band; otherwise it says why.
    next: () => {
      if (sessionNow !== 'running' || !expedition || !mode) {
        refusal.refuse(NEXT_TURN_HELD);
        return false;
      }
      if (bandHeld || unitHeld || busy.current) {
        refusal.refuse(STILL_SAVING);
        return false;
      }
      advanceNow();
      return true;
    },
  };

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
    const plan = stepPlan(stepScene(), { kind: 'town', from: now, mode: pickedMode });
    if (!plan) return refusal.refuse(STEP_UNREAD);
    const moved = await act(plan.command === 'partOfDay' ? nextPartOfDay : advanceTime, { campaignId: campaign.id, clock, seconds: plan.seconds, resetTown: plan.town !== null });
    if (!moved) return;
    const town = townOff(plan.town);
    const reset = town.length ? `, ${town[0]!.name}` : '';
    // The step put nothing on the card, so its Undo takes nothing off it.
    setLastFresh([]);
    lastFreshNow.current = [];
    setEndedLines((e) => (e ? { ...e, lines: [] } : e));
    show({ text: `${plan.words}${reset}`, onUndo: () => void undoClock() });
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

  /** Travelling in darkness (S2-7): kept with the campaign's settings, so players' screens follow it; logged, with Undo. */
  async function travelInDarkness(on: boolean) {
    const saved = await actOn(updateCampaign, { campaignId: campaign.id, settings: { ...(settings ?? {}), travellingInDarkness: on } as Json });
    if (saved === null) return;
    setSettings((s) => ({ ...(s ?? {}), travellingInDarkness: on }));
    show({ text: on ? 'Travelling in darkness: players without a light see the dark' : 'Travelling in daylight again', onUndo: () => void undoNewest('campaign.update', saved.on) });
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
  const hitList = hit?.line.check
    ? whichTables({ pins: pinIds, candidates: hit.line.check.hit.candidates, rest: sceneCandidates.map((c) => c.tableId), known: knownTable, seasonName })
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
  // Leave the dungeon (DG17): the pack's dungeon-exit rule, on, in a turn-by-turn mode; absent otherwise (leaving is
  // narrative then). Resumed mid-dungeon (DG16): the session started after the expedition under way did; said until
  // the first advance of this session on this device.
  const exitRule: DungeonExit | null = gm && expedition && mode?.pace === 'turn' ? readDungeonExit(rulesSets, choices) : null;
  const resumed = expedition && mode && session && resumedDone !== session.id && resumedMidDungeon(session, expedition) ? `Resumed: ${startPlace?.name ? `${startPlace.name}, ` : ''}${stepOfLine(title, mode.name)}` : null;

  /** End expedition, from ⋯: the dungeon-exit rule's escape rolls first when on (05). */
  function askEnd() {
    // Without an escape roll (of-5: safe paths only) there's nothing to ask first: End expedition ends.
    if (exitRule && hasRoll(exitRule) && !askedRolls) {
      setLeaveFor('end');
      setAsking('leave');
      return;
    }
    void endWithToast();
  }

  /** End expedition itself (⋯, or the leave sheet's End without rolls): the end, and its toast with Undo (S19, T11). */
  async function endWithToast(): Promise<boolean> {
    const ending = await endNow();
    if (ending) endToast.current = toasts.show({ text: `Expedition ended. ${tookWords(ending.done)}`, onUndo: () => void undoNewest('expedition.end', ending.on, unEnd(ending.taken)) });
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
   * GM device counts too. Gives back the ended expedition and the reveals taken back (for End's Undo).
   */
  async function endNow(): Promise<{ done: Expedition; taken: CheckReveal[]; on: ChangeTarget | null } | null> {
    if (!expedition) return null;
    const ended = await actOn(endExpedition, { campaignId: campaign.id, expedition });
    if (!ended) return null;
    const done = ended.value;
    endRow.current = ended.on;
    const standing = (await loadCheckReveals(db, campaign.id)) ?? reveals;
    const taken: CheckReveal[] = [];
    for (const reveal of standing) if (await takeBackNow(reveal)) taken.push(reveal);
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
    setEndedLines({ id: expedition.id, lines: lastFreshNow.current });
    setLastFresh([]);
    lastFreshNow.current = [];
    setEndedQuiet(true);
    setHit(null);
    setNotes('');
    return { done, taken, on: ended.on };
  }

  /** Use safe paths (of-5, sq-2): logged once per expedition, with Undo; the pack's note shows either way. */
  async function safePathsUsed() {
    if (!expedition || expedition.safePaths) return;
    const done = await actOn(leaveBySafePaths, { campaignId: campaign.id, expedition });
    if (done) show({ text: 'Left by safe paths', onUndo: () => void undoNewest('expedition.safePaths', done.on) });
  }

  /**
   * Leave the dungeon, the band's door (st-4, st-9; S2): AT a way out the party leaves at once, with Undo; NOT at one,
   * the sheet with the two ways; where the app CAN'T TELL (or can't read it), the same sheet with a first row that
   * leaves at once. Only ways shown to the players count (dungeonWayOut.ts).
   */
  async function leaveTap() {
    if (!expedition || readingWayOut.current) return;
    readingWayOut.current = true;
    let found: Awaited<ReturnType<typeof loadWayOut>>;
    try {
      found = await loadWayOut(db, campaign.id, expedition.id);
    } catch {
      // A read that fails is "can't tell" (the sheet with its first row), and never leaves the door deaf.
      found = null;
    } finally {
      readingWayOut.current = false;
    }
    if (found?.kind === 'at') return void leaveNow();
    setLeaveFor('leave');
    setLeaveCase(found?.kind === 'not' ? 'not' : 'cantTell');
    setAsking('leave');
  }

  /** The party leaves: the expedition ends (as End expedition does), its toast with Undo (T6b, case a). */
  async function leaveNow() {
    const where = startPlace?.name ?? null;
    const ending = await endNow();
    if (!ending) return;
    // Tracked like End's toast: Start downtime takes it down, so its Undo can't un-end the expedition during downtime.
    endToast.current = toasts.show({ text: where ? `The party left ${where}.` : 'The party left the dungeon.', onUndo: () => void undoNewest('expedition.end', ending.on, unEnd(ending.taken)) });
  }

  /** The tent (S2): Make camp's sheet where the setting has Quick camp; else it makes camp at once, with Undo. */
  function campTap() {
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

  /** Leave the dungeon: one escape roll request per character (or one for the party), with the depth worked out. */
  async function askForRolls(rule: RolledExit, levelsDown: number) {
    // Only what players need goes in the prompt; the doom table stays with the rule on the GM's side.
    const askedFor = await actOn(askRequests, { campaignId: campaign.id, kind: 'escapeRoll', who: rule.who, prompt: escapePromptOf(rule, levelsDown) as unknown as Record<string, unknown> });
    if (!askedFor) return;
    const asked = askedFor.value;
    setAsking(null);
    setAskedRolls(true);
    show({ text: asked.length === 1 ? 'Asked for the escape roll, answer it under Players' : `Asked for ${asked.length} escape rolls, answer them under Players`, onUndo: () => void undoNewest('request.ask', askedFor.on, () => setAskedRolls(false)) });
  }
  // Travelling in darkness (S2-7): a switch in day-by-day modes (turn modes are dark without a light anyway).
  const travellingInDarkness = settings?.travellingInDarkness === true;
  // Whether the current mode has a check that reads this town switch (onlyWhen), for the ⋯ items (sw-2).
  const usesSwitch = (which: keyof TownSwitches) => !!mode?.checks.some((c) => c.onlyWhen === which);
  // The strip's marker (sw-2) and the players' quiet line (sw-4): the same words, never anything about the checks.
  const switchesNow = expedition || inTown ? switchesLine(switches) : null;
  // "Sunset around now" (S2-7) went with the band (S1): its date line says what is left of the light.
  // Camp (M5b step 4, D13): the GM makes camp for the evening, for every group in play; Quick camp is one tap when
  // the pack's quick camping rule is on. The groups' camp cards show the steps.
  const campRule = expedition && mode && setting ? campInfo({ setting, mode, modes: exploration.modes, units, choices, gm }) : null;
  async function makeCamp(quick: boolean) {
    if (!expedition || !perStep || !campRule) return;
    const day = expeditionDay(now, expedition.startedAt, perStep) ?? 0;
    const fire = campRule.fire ? { typeId: campRule.fire.typeId, name: campRule.fire.name, fuelItem: campRule.fire.fuelItem } : null;
    for (const g of groupsInPlay) await actOn(openCamp, { target: { campaignId: campaign.id, group: g.number, mine: false }, day, quick, fire });
    // No toast: each group's camp card shows the camp (92-7); each camp's Undo is in the log.
  }
  // Which watch? (D18): a hit of the camp's night check while the group camps asks which watch was awake.
  const nightChecks = new Set((campRule?.steps ?? []).flatMap((s) => (s.part === 'night' && s.step?.checkId ? [s.step.checkId] : [])));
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
  // The heading at a time, with the place's name: the over-line of the sheets the band opens (T6b), and the main
  // advance's toast at the tap (review ⚑ 3). The band's own heading names no place (la-15): `bandTitleNow`.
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
  const leaveDialog = asking === 'leave' && exitRule && (
    <LeaveDialog
      rule={exitRule}
      over={bandHeadingNow}
      ending={leaveFor === 'end'}
      atWayOutRow={leaveFor === 'leave' && leaveCase === 'cantTell'}
      onLeave={() => {
        setAsking(null);
        void leaveNow();
      }}
      onAsk={(levels) => {
        if (hasRoll(exitRule)) void askForRolls(exitRule, levels);
      }}
      onEnd={() => {
        setAsking(null);
        void endWithToast();
      }}
      onSafePaths={() => {
        setAsking(null);
        void safePathsUsed();
      }}
      onClose={() => setAsking(null)}
    />
  );
  // Make camp's sheet (S2, T6b): only where the setting has two ways to camp (its quick-camp rule).
  const campDialog = asking === 'camp' && campRule?.quick && (
    <SheetScope.Provider value>
      <Dialog label="Make camp" over={bandHeadingNow} onClose={() => setAsking(null)}>
        <StackedGroup>
          <StackedButton
            icon="camping-tent"
            label="Make camp"
            variant="primary"
            onClick={() => {
              setAsking(null);
              void makeCamp(false);
            }}
          />
          <StackedButton
            icon="sleeping-bag"
            label="Quick camp"
            onClick={() => {
              setAsking(null);
              void makeCamp(true);
            }}
          />
        </StackedGroup>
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
      <p className="time-strip__notes">This mode has no wandering check, and none of your reminders is marked Encounter check. Add one under Reminders to check by hand.</p>
    </Dialog>
  );

  // The Reminders sheet (S10; st-3; page 16, T6), from the menu's Reminders (S3): what is to come, each with when it
  // next falls due, and + Reminder.
  const gmReminders = gm && (
    <GmReminders
      reminders={reminders}
      tables={[...tables.values()].map((t) => ({ id: t.id, name: t.name }))}
      units={units}
      now={now}
      // Shown at once (ST4, #1237; spd-3): the reminder's own sheet closes at the tap and the list reads the change (the
      // GM's slice, src/app/predictions/reminders.ts); the toast and its Undo follow the answer; a refusal puts the list
      // back, with the error toast in page 71's words (`actOn`). Tapped while another change is saving, the sheet stays.
      onSave={async (fields, reminder) => {
        if (busy.current) return false;
        // No toast: the list shows the reminder (92-7); its Undo is in the log.
        void (reminder ? actOn(editReminder, { campaignId: campaign.id, reminder, changes: fields }) : actOn(addReminder, { campaignId: campaign.id, fields }));
        return true;
      }}
      onStop={async (reminder, active) => {
        if (busy.current) return false;
        // An on/off control (92-6): the row's words change, no toast; Undo in the log.
        void actOn(editReminder, { campaignId: campaign.id, reminder, changes: { active } });
        return true;
      }}
    />
  );
  const remindersDialog = asking === 'reminders' && gmReminders && (
    <SheetScope.Provider value>
      <Dialog label="Reminders" over={bandHeadingNow} onClose={() => setAsking(null)}>
        {gmReminders}
      </Dialog>
    </SheetScope.Provider>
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
    await actOn(startSession, { campaignId: campaign.id });
  }

  // Who may open the procedure from the strip's title (B5): the GM during an expedition; players when the setting's
  // procedure is player-readable (or the app's fallback).
  const procedureOpen = !!(expedition && mode && (gm || exploration.playerReadable || mode.fallback));

  // The Compact time strip (DG2): the mode and step, the pips and the main advance, on the GM's other screens. Its
  // advance runs the same procedure onto the same card (a toast says what came due, with Undo); "N on the card ·
  // Scene ›" goes to Scene to deal with it. The screen's own accent button stays the screen's: this one is secondary.
  if (compact) {
    if (!expedition || !mode) return null;
    const waiting = (todayTags ? card.filter((l) => !l.key.startsWith('weather:')) : card).length;
    return (
      <section className="time-strip time-strip--compact" aria-label="Time" onClickCapture={refusal.heard}>
        <p className="time-strip__compact-title">{title}</p>
        <MainAdvance
          label={advanceLabel(mode, units)}
          quiet
          onTap={() => void withSeason((engine) => nextStep(engine), advanceLabel(mode, units), advanceTime)}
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
  // Weather as a fact; between expeditions the weather has no view today (it is kept per expedition), so it is absent.
  const bandWeather = () =>
    weatherFact(
      weather.view.kind === 'in'
        ? { kind: 'in', result: weather.view.weather?.result ?? null, line: weather.view.lines[0] ?? null, icon: weatherIconOf(weather.view.weather?.tags ?? [], weather.view.now.tags) }
        : weather.view.kind === 'due' || weather.view.kind === 'waiting' || weather.view.kind === 'unset'
          ? // A player never gets the weather's table, not even its name (wr-1, S15).
            { kind: 'due', table: gm && weather.view.now.tableId ? (tables.get(weather.view.now.tableId)?.name ?? null) : null }
          : { kind: 'none' },
    );
  // What Set the date asks (mc-24): the date while it's unset; the hour play starts while the clock hasn't moved.
  const asksDate = months.length > 0 && !start;
  const asksTime = clockMoved === false && !expedition && !!units.day && !!units.hour;
  const bandDate: DateLine = {
    icon: seasonIconOf(seasonWords),
    // The season said apart from the date, so a phone can leave it to the icon (T8a).
    // The GM's: at the time his heading shows (DC4, #887); the light and the season follow with the Scene's read.
    words: dateWords({ date: headingNow === now || !start ? date : dateOnClock(months, start, headingNow, 0, units), season: null, dayNumber: campaignDay(headingNow, units) }),
    season: date ? seasonWords : null,
    // Between expeditions no light (mc-69; T5 draws none): in town the part of the day in its place (T4).
    // In a dark mode (a dungeon) the sun's line is hidden; Light is the only light fact (⚑ 1 on #958, "yes, b").
    light: townPart
      ? partOfDayWords(townPart)
      : inTown || inDowntime || (expedition && darkMode(mode?.pace ?? null, settings?.travellingInDarkness === true))
        ? null
        : lightLeftWords(daylightOn(daylightOf(rulesSets), { date, season: date?.season ?? null }), sceneNow.minuteOfDay),
    // While the date is unset the line is the tap (st-2): the calendar's start, or (no calendar) the hour play starts.
    // Set the date (S10, T6): one sheet for the day, the month and the hour play starts, asking only what's unknown.
    onSet: asksDate || asksTime ? () => setAsking('date') : undefined,
  };
  // The groups a viewer's facts speak of: every group for the GM (T7); a player's own group (page 18, PL6), or every
  // group for a player with nobody in the marching order.
  const factGroups = gm || myGroups.length === 0 ? groupsInPlay : myGroups;
  const factFlows = gm || myFlows.length === 0 ? flows : myFlows;
  const myGroupNumber = myGroups[0]?.number ?? 1;
  // The light by group, for the Light fact and a player's Light pop-up (PL8); for the GM's Light tile (GP5 #1389) each
  // light's own name, its carrier and the share of its burn left, and the group's lights not lit now.
  const rowOf = (actorId: string) => lightRows.find((l) => l.actorId === actorId);
  const lightGroups = factGroups.map((g) => ({
    group: g.number,
    name: groupName(g.number),
    dark: darkGroups.includes(g),
    lights: sceneNow.lights
      .filter((r) => g.ids.includes(r.light.id))
      .map((r) => {
        const row = rowOf(r.light.id);
        return { name: r.light.name, stepsLeft: r.stepsLeft, typeId: r.light.typeId, light: r.light.lightName, carrier: r.light.who, fraction: ringFraction(lightNow(r.light, now).left, row?.fullSeconds ?? row?.burnSeconds) };
      }),
    unlit: g.ids.flatMap((id) => {
      const row = rowOf(id);
      if (!row || sceneNow.lights.some((r) => r.light.id === id)) return [];
      // Burnt out, ended, put out, or no light to list (unlitWhy, sceneTop.ts).
      const why = unlitWhy(row);
      return why ? [{ light: row.name, carrier: nameOf(id), why }] : [];
    }),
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
          rest ? restFact({ stepWord, day: restDay, ruleWords: restEveryWords(mode.rest), pushedOn: !gm && factFlows.some((f) => !f.open && f.members.some((id) => mineIds.includes(id) && pushedOn(restOf(id), expedition.startedAt))), groups: factFlows.map((f) => ({ group: f.group, name: groupName(f.group), open: f.open, stepsLeft: f.stepsLeft })) }) : null,
          (() => {
            // A player's: the last shown place's own check where it stands in (mc-39b, mc-50; the database sends when
            // it's rolled and its chance only), else the setting's from the rules set as the player's copy has it.
            const shownCheck = gm ? undefined : playersChecks.find((c) => c.group === myGroupNumber);
            // A "none" in force at the shown place (G-27 piece B, dg-3): "None here", as the GM's tile.
            if (shownCheck?.none) return noneCheckFact();
            if (shownCheck) return checkFact({ name: null, eachMove: shownCheck.eachMove, every: shownCheck.every, chance: shownCheck.chance, fallbackUnit: stepWord });
            if (gm && noneHere) return noneCheckFact();
            const inForce = engine ? encounterCheckOf(engine) : null;
            if (!inForce) return null;
            return checkFact({ name: inForce.source === 'location' ? (placeCheck?.name ?? null) : null, eachMove: inForce.eachMove, every: inForce.check.every, chance: inForce.check.chance, fallbackUnit: stepWord });
          })(),
        ].filter((f): f is Fact => f !== null);
  // The table library ("Table library ›", the only place a pin is set): in the band without an expedition, else at the foot of
  // the Encounter tables screen the band's row opens (the approval's fix 3, 2026-11-18).
  const tablesLibrary = <TablesLibrary tables={tables} pinned={pins ? new Set(pinIds) : null} onPin={(id, on) => void pinNow(id, on)} describe={describeRow} terrain={groundNow} />;
  const bandCheck = bandFacts.find((f) => f.id === 'check') ?? null;
  const bandPart = bandFacts.find((f) => f.id === 'part') ?? null;
  // The Rest fact's whole words head its sheet (tv-1: the tile may cut them).
  const bandRest = bandFacts.find((f) => f.id === 'rest') ?? null;
  // A player's Encounter check pop-up (PL8): the setting's check's words where the player's copy opens them; none for
  // the shown place's own check, whose read sends when and chance only (⚑ on P10: its words would widen that read).
  // A player's shown place whose "none" is in force (G-27 piece B): its pop-up says whose rule it is.
  const playersNone = gm ? undefined : playersChecks.find((c) => c.group === myGroupNumber && c.none);
  const playersCheckRule = (() => {
    if (gm || !mode || !engine || playersChecks.some((c) => c.group === myGroupNumber)) return [];
    const inForce = encounterCheckOf(engine);
    return inForce?.source === 'mode' ? checkRule(mode, inForce.check.id, exploration.playerReadable) : [];
  })();
  const openFact = (id: Fact['id']) => {
    // The Weather fact opens its sheet (S10, T6): today's weather in plain words, and the roll when it is due.
    if (id === 'weather') setWeatherOpen(true);
    else if (id === 'light') setLightAbout(true);
    else if (id === 'rest') setRestAbout(true);
    // The part of the day opens Advance by… (the lead, 2026-11-15; its words in sceneTop.ts, PART_FACT_TAP).
    // A player's opens its words to read (S15: players don't move the clock).
    else if (id === 'part') setAsking(gm ? 'by' : 'part');
    else setAsking('check');
  };
  // gpp-12: the ⋯'s Weather stands where the setting has weather; Rest's waiting tag, on its item and on ⋯, while the
  // rest the move brings waits for the Scene's read (DC4, MOVE_BRINGS).
  const menuWeather = gm && expedition ? bandWeather() !== null : false;
  const restWaiting = followingLate && bandRest !== null && MOVE_BRINGS.has('rest');
  // gpp-12 (GP5 #1389): the GM's light goes to the place page's Light tile, where the Light fact stood (a town's mode
  // has none, mc-69): each group's lights, the waiting tag while the move's read is out, the light types' rules.
  const lightRules = lightRuleLines(lightGroups, (id) => {
    const entry = entryByRef(setting?.all, 'lightType', id);
    return entry ? { name: entry.name, notes: entry.data.notes, packId: entry.packId } : undefined;
  });
  const lightOffer =
    gm && !compact && expedition && mode && sessionNow !== 'none' && !isPartOfDay(mode.step.unit)
      ? { groups: lightGroups, stepWord, waiting: followingLate && MOVE_BRINGS.has('light'), rules: lightRules, links: settingLinks }
      : null;
  // The band's menu (S3, st-4; page 16, T6b and T5): what the band's icon buttons don't hold, each with its icon. Make
  // camp, Quick camp and Encounter check went to the band (S2). The town's two switches and Start downtime stay until
  // their own rows (S6's tile; the town's top) give them a home.
  const menu = gm && (
    <MoreMenu label="Time options">
      <MenuItems>
        {/* sf-3, ⚑ 4 (page 44, EN7 A): during an expedition the way to the tables is the menu's first item; no row for
            them stands on the Scene. The screen says so where the setting has none. */}
        {expedition && (
          <MenuItem icon={ENCOUNTER_MARK} onClick={() => setTablesOpen('explore')}>
            Encounter tables
          </MenuItem>
        )}
        {/* gpp-12 (Francis, sitting C, 19 Dec): during an expedition the band has no facts (gpp-5), so what the GM's
            Weather and Rest facts opened, and the place's procedure strip, open from here. Weather: the setting's
            Weather sheet (roll, change, season), where the setting has weather. Rest: the Rest pop-up, where the mode
            has a rest rule, with the waiting tag while the move's read is out (DC4). Procedure: the strip in a pop-up. */}
        {expedition && menuWeather && (
          <MenuItem icon="fluffy-cloud" onClick={() => setWeatherOpen(true)}>
            Weather
          </MenuItem>
        )}
        {expedition && bandRest && (
          <MenuItem icon="night-sleep" onClick={() => setRestAbout(true)}>
            Rest
            <SyncTag waiting={restWaiting} />
          </MenuItem>
        )}
        {expedition && strip.steps.length > 0 && (
          <MenuItem icon="trail" onClick={() => setProcedureShown(true)}>
            Procedure
          </MenuItem>
        )}
        {expedition && mode?.pace === 'day' && (
          <Switch
            label={
              <span className="scene-menu__switch">
                <span className="more-menu__symbol">
                  <UiIcon name="night-vision" />
                </span>
                Travelling in darkness
              </span>
            }
            on={travellingInDarkness}
            onChange={(on) => void travelInDarkness(on)}
          />
        )}
        {/* The town switches (sw-2): while the mode has a check that reads one, or while it's on (so it can be turned off). Interim until S6's tile. */}
        {(expedition || inTown) && (switches?.outDay || usesSwitch('outDay')) && (
          <MenuItem icon="scene" onClick={() => void flipSwitch('outDay', !switches?.outDay)}>
            {switches?.outDay ? `${OUT_DAY}: On` : `${OUT_DAY}: Off`}
          </MenuItem>
        )}
        {(expedition || inTown) && (switches?.activeNight || usesSwitch('activeNight')) && (
          <MenuItem icon="darkness" onClick={() => void flipSwitch('activeNight', !switches?.activeNight)}>
            {switches?.activeNight ? `${ACTIVE_NIGHT}: On` : `${ACTIVE_NIGHT}: Off`}
          </MenuItem>
        )}
        {/* The method by hand (EB7, elb-13 A; 69-18 E, 69-19 D): its own pop-up, a pick acts at once with Undo. */}
        {expedition && (
          <MenuItem icon="journey" onClick={() => setAsking('method')}>
            Exploration method
          </MenuItem>
        )}
        {/* Set time… folded into Advance by… (B12): forward by an amount, or a chosen time as a correction. */}
        <MenuItem icon="fast-forward-button" onClick={() => setAsking('by')}>
          Advance by
        </MenuItem>
        {/* Downtime's other moves (page 16, T5: with Advance by…). Downtime's top is provisional (dw-1). */}
        {inDowntime && (
          <MenuItem icon="fast-forward-button" onClick={() => void downtime(units.week!, '1 week')}>
            +1 week
          </MenuItem>
        )}
        {inDowntime && (
          <MenuItem icon="calendar" onClick={() => setAsking('day')}>
            To day
          </MenuItem>
        )}
        {/* Reminders (st-3): the Reminders sheet (S10, T6). */}
        {sessionNow === 'running' && (
          <MenuItem icon="ringing-bell" onClick={() => setAsking('reminders')}>
            Reminders
          </MenuItem>
        )}
        {expedition && (
          <MenuItem icon="flag-objective" sub="You'll be asked whether the party is somewhere safe" onClick={askEnd}>
            End expedition
          </MenuItem>
        )}
        {inTown && (
          <MenuItem icon="scene" sub="A full rest for everyone, then time passes by the day" onClick={() => void beginDowntime()}>
            Start downtime
          </MenuItem>
        )}
        {inDowntime && (
          <MenuItem icon="flag-objective" sub="Back to adventure time; the party stays where it is" onClick={() => void finishDowntime()}>
            End downtime
          </MenuItem>
        )}
        {session && (
          <MenuItem
            icon="power-button"
            sub="Stop playing for today; the clock keeps its place"
            onClick={async () => {
              // No toast: the band offers Resume session (92-7); the Undo is in the log.
              await actOn(endSession, { campaignId: campaign.id, session });
            }}
          >
            End session
          </MenuItem>
        )}
        {/* The GM's exception (lu-28, LU6; page 75, 75-G1): rare, so last and out of the way. */}
        <MenuItem icon="crown" onClick={() => setAsking('giveXp')}>
          Give XP or a level
        </MenuItem>
      </MenuItems>
    </MoreMenu>
  );
  const advanceNow = () => void withSeason((engine) => nextStep(engine), advanceLabel(mode!, units), isPartOfDay(mode!.step.unit) ? nextPartOfDay : advanceTime);
  // The band's one step (Next turn, Advance time, Next day), also the folded strip's (FB-6; 94-4).
  const stepButton = (
    <>
      {sessionNow === 'running' && expedition && mode && <NextTurnButton label={advanceLabel(mode, units)} accent={false} onTap={() => !bandHeld && !unitHeld && advanceNow()} />}
      {/* In town (T4) the step reads "Advance time" whatever its length (ic-5); the mode's own words stay for the log. */}
      {sessionNow === 'running' && inTown && !ended && <NextTurnButton label={TOWN_STEP_LABEL} accent={false} onTap={() => !bandHeld && void stepInTown()} />}
      {/* Downtime (page 16, T5): "Next day", no accent; +1 week and To day… are in ⋯. Downtime's top is a placeholder
          (dw-1) and will be redesigned with lodging and activities. */}
      {sessionNow === 'running' && inDowntime && !ended && <NextTurnButton label="Next day" accent={false} onTap={() => !bandHeld && void downtime(units.day!, '1 day')} />}
    </>
  );
  const bandActions = (
    <>
      {/* S2 (st-4, T6b): the icon buttons, by mode and by rule, only while a session runs on an expedition: the tent
          where the setting has a camp rule, the check on every expedition, the door where it has the leaving rule. */}
      {sessionNow === 'running' && expedition && mode && (
        <BandTools>
          {campRule && <BandTool mark="camp" icon={<UiIcon name="camping-tent" size={24} />} onTap={() => !bandHeld && campTap()} />}
          <BandTool mark="encounter" icon={<UiIcon name={ENCOUNTER_MARK} size={24} />} onTap={() => !bandHeld && checkNowNow()} />
          {/* No Leave in point to point (p2p-22, B10): leaving is Move on's "End expedition" at a way out. */}
          {exitRule && !isPointToPoint(mode) && <BandTool mark="leave" icon={<UiIcon name="exit-door" size={24} />} onTap={() => !bandHeld && void leaveTap()} />}
        </BandTools>
      )}
      {sessionNow !== 'running' && <SessionButton resume={sessionNow !== 'none'} accent={owner === 'session'} onTap={() => !bandHeld && void beginSession()} />}
      {stepButton}
      {/* Depart (ic-5, T4): opens the Depart sheet; the accent in town, plain in downtime (the lead, 2026-11-15: downtime
          keeps a way to start an expedition). Only while a session runs (p2p-4; page 24, DP2; B6): with no session, or a
          paused one, Start or Resume stands alone. */}
      {sessionNow === 'running' && (inTown || inDowntime) && !ended && <DepartButton label={DEPART_LABEL} accent={owner === 'expedition'} onTap={() => !bandHeld && setAsking('depart')} />}
    </>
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
   * takes back both, the row first.
   */
  async function rollRow(line: CardLine, tap: TableTap) {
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
        setCard((c) => mergeCard(c, [{ ...line, count: 1 }]));
        setHit(null);
        setTablesOpen(null);
      };
      show({
        text: `${saved ? `${tap.roll}: ${tap.words}` : `${line.name}: the row wasn't saved`}${(saved ?? result).revealed ? ', players see it' : ''}`,
        onUndo: () => void (set ? undoNewest('check.setRoll', set.on, () => void undoNewest(command.name, recorded.on, restore)) : undoNewest(command.name, recorded.on, restore)),
      });
    } finally {
      rollingRow.current = false;
    }
  }

  const cardShown = todayTags ? card.filter((l) => !l.key.startsWith('weather:')) : card;
  const cardRoll: CardRoll = { openKey: rollingKey, onClose: () => setRollingKey(null), tables, describe: describeRow };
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
  const cardItemsShown = cardShown;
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
  // A rest everyone has answered waits for no one (#1505): its item leaves; an open sheet stays (restSheetFlow).
  const restItems: WaitingSourceItem[] = waitingOn
    ? restViews.filter(restAwaitsAnswers).map((flow): WaitingSourceItem => {
        const id = `rest:${flow.group}`;
        const title = `${splitFlows ? `${groupName(flow.group)}: ` : ''}Rest is due`;
        const words = `${restDay ? 'A rest day. ' : ''}${flow.answered} of ${flow.members.length} answered.`;
        return {
          id,
          kind: 'rest',
          title,
          words,
          // ic-4 (2026-11-14): "Answer…" with the scroll and quill (it was night-sleep), its words unchanged.
          actions: [{ id: 'answer', label: 'Answer', icon: 'scroll-quill' }],
          onAction: () => setRestSheet(flow.group),
          card: (
            <section className="waiting-rest" aria-label={title}>
              <h3 className="waiting-rest__title">{title}</h3>
              <p className="waiting-rest__words">{words}</p>
              {calledWords(flow) && <p className="waiting-rest__words">{calledWords(flow)}</p>}
              <StackedButton icon="scroll-quill" label="Answer" aria-label={`Answer, ${title}`} variant={accentOn(id) ? 'primary' : 'secondary'} onClick={() => setRestSheet(flow.group)} />
            </section>
          ),
        };
      })
    : [];
  const restSheetFlow = waitingOn && restSheet !== null ? (restViews.find((f) => f.group === restSheet) ?? null) : null;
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
              setTablesOpen(null);
            },
            card: (
              <HitPanel
                line={hit.line}
                rowText={hit.result.rowText}
                onTables={tables.size > 0 ? () => setTablesOpen('hit') : undefined}
                onClose={() => {
                  setHit(null);
                  setTablesOpen(null);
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
                onUndo={() => void undoNewest('expedition.end', endRow.current, () => setEnded(null))}
                onAnswer={async (safe) => {
                  const done = await act(answerSafePlace, { campaignId: campaign.id, expedition: endShown, safe });
                  if (done) setEnded(done);
                }}
                onDone={() => setEnded(null)}
                staying={endShown.endedSafe === true && !notYet && inTown ? <StayingAWhile onStart={() => void beginDowntime()} onNotYet={() => setNotYet(true)} /> : null}
              />
            ),
          },
        ]
      : [];

  // Depart (S5; page 16, T6's Start session sheet, from town "Depart"; the lead, 2026-11-15), in the order of p2p-5
  // (B7; page 24, DP1 and DP1b, approved 2026-11-18): Where? first and required (⚑ 4), then "Exploration method", then
  // Start with the campfire as the sheet's accent. The hour is known between expeditions, so it is not asked (mc-24).
  // Opened by the band's Depart, in town and in downtime. With nothing picked, Start stays a button and says why.
  async function depart() {
    const picked = wherePicked;
    if (!picked || !departMode) return setNeedPlace(true);
    const where = placeText.trim();
    if (picked.kind === 'other' && picked.name.trim().length > PLACE_NAME_MAX) return refusal.refuse(`A place's name is at most ${PLACE_NAME_MAX} characters.`);
    const entry = picked.kind === 'pack' ? await loadReadablePlaceEntry(db, picked.place.packId, picked.place.entryId) : null;
    if (picked.kind === 'pack' && !entry) return refusal.failed(PLACE_GONE);
    // A second tap while a command runs (act would answer null, busy) leaves the hold to the call that set it.
    if (busy.current) return;
    // st-11: the band holds from here until the reload lands.
    setHeldUntil(Infinity);
    const started = await actOn(startExpedition, {
      campaignId: campaign.id,
      mode: departMode.id,
      place: picked.kind === 'other' ? picked.name : null,
      placeId: picked.kind === 'place' ? picked.place.id : null,
      packEntry: entry,
      regionalTables: regionalTablesOfRulesSets(setting?.rulesSets ?? []),
    });
    if (!started) {
      setHeldUntil(null);
      return;
    }
    // The place picked, for the heading at once (st-1); the start place's read confirms it.
    const named = picked.kind === 'other' ? picked.name.trim() : picked.kind === 'unnamed' ? '' : picked.place.name;
    setStartPlaceOf({ trip: started.value.id, place: named ? { name: named, mode: departMode.id } : null });
    // Every read begun until now (the command's own included) releases it only by showing the expedition (st-11).
    setHeldUntil(gmOnStore ? gmSceneReads(db, user.id, campaign.id).sent : readsBegun.current);
    setAsking(null);
    setDepartPick(null);
    setDepartFrom(null);
    setPlaceText('');
    setWherePicked(null);
    // The band shows the expedition (92-7): no toast, Undo in the log. Where it started is out of sight (the band never
    // names the place, st-1, la-15), and so are pieces a return visit shows the players again: either keeps the toast,
    // with Undo (92-9).
    if (where || started.value.backShown > 0)
      show({ text: `Started an expedition: ${departMode.name}${where ? `, ${where}` : ''}${shownAgainWords(started.value.backShown)}`, onUndo: () => void undoNewest('expedition.start', started.on) });
  }
  // The method by hand (EB7, elb-13 A; 69-18 E, 69-19 D): "Exploration method…" in the band's ⋯ opens Depart's own
  // switch (the grid, fx2-24) in a pop-up, a sheet from the foot on a phone, over the name of the Area the party is in
  // (else the band's heading). A pick acts at once: one line, a toast "Now exploring by Dungeon." with Undo; the step
  // count starts again at 1. The method in force again closes it and changes nothing. It holds until the next crossing.
  const methodNow = mode ? (methods.find((m) => m.id === mode.id) ?? null) : null;
  async function changeMethodTo(id: string) {
    setAsking(null);
    const picked = methods.find((m) => m.id === id);
    if (!expedition || !picked || picked.id === methodNow?.id) return;
    // No toast: the band's heading names the method (92-7); the Undo is in the log.
    await actOn(changeMethod, { campaignId: campaign.id, expedition, mode: picked.id });
  }
  const methodDialog = asking === 'method' && gm && expedition && (
    <SheetScope.Provider value>
      <Dialog label="Exploration method" over={chainAreaOf(placeChain)?.name ?? bandHeadingNow} onClose={() => setAsking(null)}>
        <ButtonRow label="Exploration method" grid options={methods.map((m) => ({ value: m.id, label: m.name }))} value={methodNow?.id ?? null} onChange={(id) => void changeMethodTo(id)} />
      </Dialog>
    </SheetScope.Provider>
  );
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
  // The picked place on the sheet (DP1): its name, a Location's with its key ("1. The Jetty") and its Area under it.
  const whereShown = !wherePicked ? null : wherePicked.kind === 'pack' ? { name: keyedName(wherePicked.place.key, wherePicked.place.name), area: packPlaces ? departAreaName(packPlaces, wherePicked.place) : null } : { name: placeText, area: null };
  const departDialog = asking === 'depart' && gm && !expedition && (
    <SheetScope.Provider value>
      <Dialog
        label={DEPART_LABEL}
        over={bandHeadingNow}
        onClose={() => {
          setAsking(null);
          setDepartPick(null);
          setDepartFrom(null);
          setNeedPlace(false);
        }}
      >
        <div className="depart-sheet">
          {/* Where? first and required (p2p-5, ⚑ 4): only Locations, grouped under their Area, where packs give any. */}
          <div className="depart-sheet__field">
            <span className="label" aria-hidden="true">
              Where?
            </span>
            <button type="button" className="button-secondary depart-sheet__where" aria-label={`Where?: ${whereShown ? [whereShown.name, whereShown.area].filter(Boolean).join(', ') : 'Pick a Location'}`} onClick={() => setPickingWhere(true)}>
              <StepIcon name="travel" size={24} />
              <span className="depart-sheet__where-words">
                <span className="depart-sheet__where-name">{whereShown?.name || 'Pick a Location'}</span>
                {whereShown?.area && <span className="depart-sheet__where-area">{whereShown.area}</span>}
              </span>
              <UiIcon name="chevron" size={20} />
            </button>
          </div>
          {/* "Exploration method" (p2p-5): the campaign's modes and Point to point, a grid of two equal columns (fx2-24;
              72-G1, P5); unset until Where? or a tap, a tap shown at once; a place picked after fills it in again (DG1's
              rule, latest wins). Under it, one quiet line when a pack's place gave the method (FX2-13), none by hand. */}
          <div className="depart-sheet__field">
            <span className="label" aria-hidden="true">
              Exploration method
            </span>
            <ButtonRow
              label="Exploration method"
              grid
              options={methods.map((m) => ({ value: m.id, label: m.name }))}
              value={departMode?.id ?? null}
              onChange={(id) => {
                setDepartPick(id);
                setDepartFrom(null);
              }}
            />
            {departFrom && departMode?.id === departFrom.method && <p className="depart-sheet__source">{departFrom.line}</p>}
          </div>
          {pickingWhere && (
            // The picker keeps its own Wide pop-up (docs/06, Place picker), not the sheet it opens from (#864's review).
            <SheetScope.Provider value={false}>
              <PlacePicker
                db={db}
                campaignId={campaign.id}
                title="Where?"
                over={DEPART_LABEL}
                locations
                picked={wherePicked?.kind === 'pack' ? wherePicked.place : null}
                recent={recentRows}
                current={null}
                onClose={() => setPickingWhere(false)}
                onPick={(picked, read) => {
                  setPickingWhere(false);
                  if (picked.kind === 'unnamed') return;
                  setWherePicked(picked);
                  const words = picked.kind === 'other' ? picked.name : picked.kind === 'place' ? placeWords(picked.place, packPlaces) : wordsFor(packPlaces ?? [picked.place], picked.place);
                  setPlaceText(words);
                  // The Area's `mode` fills in the method, "Set by <the Area>." under it (EB2, elb-2; 69-16), by EB1's one
                  // function; the line goes once the GM picks another. An Area with no `mode`, or none: as built, below.
                  const byArea = picked.kind === 'pack' ? departAreaMethod(read, picked.place, exploration.modes) : null;
                  const areaGiven = byArea ? methods.find((m) => m.id === byArea.method) : undefined;
                  if (byArea && areaGiven) {
                    setDepartFrom({ method: areaGiven.id, line: departSetByLine(byArea.area) });
                    return setDepartPick(areaGiven.id);
                  }
                  // The place fills in the method (p2p-5): a Location is point to point (`placeMethodOf`).
                  const fromPlace = picked.kind === 'pack' ? placeMethodOf(picked.place) : null;
                  const given = fromPlace ? methods.find((m) => m.id === fromPlace) : undefined;
                  setDepartFrom(given && picked.kind === 'pack' ? { method: given.id, line: departSourceLine(given.name, picked.place) } : null);
                  if (given) return setDepartPick(given.id);
                  // Else a place started in a mode before picks that mode again (DG1: a dungeon place picks Dungeon mode).
                  const name = picked.kind === 'other' ? picked.name : picked.place.name;
                  const before = recent.find((p) => p.name.toLowerCase() === name.trim().toLowerCase());
                  if (before && methods.some((m) => m.id === before.mode)) setDepartPick(before.mode);
                }}
              />
            </SheetScope.Provider>
          )}
          {needPlace && (
            // Start with nothing picked stays a button and says why (DP1, with Francis's fix: one sentence).
            <SheetScope.Provider value={false}>
              <Dialog label="Pick a Location first" onClose={() => setNeedPlace(false)}>
                <p className="reading">An expedition starts at a Location.</p>
                <div className="dialog__actions">
                  <StackedButton icon="check-mark" label="Got it" onClick={() => setNeedPlace(false)} />
                </div>
              </Dialog>
            </SheetScope.Provider>
          )}
          <div className="depart-sheet__foot">
            <StackedButton icon="campfire" label="Start" variant="primary" onClick={() => void depart()} />
          </div>
        </div>
      </Dialog>
    </SheetScope.Provider>
  );
  // The Weather sheet (S10, T6): the GM's, from the Weather fact or Waiting for you's "Weather: to roll".
  const weatherSheet = weatherOpen && gm && (
    <WeatherSheet
      db={db}
      user={user}
      view={weather.view}
      tables={tables}
      over={[bandDate.words, bandDate.season].filter(Boolean).join(', ')}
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
      over={campaign.name}
      onSave={saveDateSheet}
      onClose={() => setAsking(null)}
    />
  );
  // Whether the top shows whole (p2p-20; the players' too since sf-11): always between expeditions, where there is no
  // fold mark.
  const topShown = !expedition || topOpen;
  // The session line (S1), its "Session 4." the GM's link to the number (FX2-14; 72-G2).
  const shownNumber = session?.number ?? scene.lastSession ?? null;
  const gmLine = sessionLineParts({ state: sessionNow, campaignName: campaign.name, sessionNumber: shownNumber, region: regionName });
  const numberSheet = numberOpen && gm && shownNumber !== null && (
    <SessionNumberSheet db={db} campaignId={campaign.id} sessionId={session?.id ?? null} number={shownNumber} onSet={(to) => void setNumber(shownNumber, to)} onClose={() => setNumberOpen(false)} />
  );
  // The session line and the date leave the GM's band (pp93-1, gpp-3; 93-18C): to the Menu bar where it shows, else one
  // small line at the band's top (93-P8). No "No light" with them: the place page's Light tile carries it.
  const barSession: BarSession = { session: gmLine.session, rest: gmLine.rest, onNumber: gmLine.session ? () => setNumberOpen(true) : null };
  const barDate: BarDate = {
    icon: bandDate.icon,
    day: `Day ${campaignDay(headingNow, units)}`,
    date: date ? bandDate.words : null,
    season: bandDate.season ?? null,
    light: bandDate.light,
    onSet: bandDate.onSet ?? null,
    returnedAt: clockTap.returnedAt,
  };
  // The GM's one-row band (pp93-1; 93-18C), in the page and, folded, back over it (FB-6; 94-5): the turn title and its
  // buttons, with Rest's waiting tag beside ⋯ (gpp-12); one box always, so an open menu never closes as it comes.
  const gmBandProps = {
    heading: bandTitleNow,
    onHeading: procedureOpen && sessionNow !== 'none' ? () => setAsking('checklist') : undefined,
    returnedAt: clockTap.returnedAt,
    under: resumed ? `${resumed}.` : null,
    actions: bandActions,
    menu: menu && (
      <span className="scene-band__menu-waiting">
        {menu}
        <SyncTag waiting={restWaiting} />
      </span>
    ),
  };
  // The folded header's parts (FB-6): the turn ("Turn 1" on a phone, ff-5), the step, and the band back over the page
  // (94-5). The band has no fold mark since gpp-5, so it gives no "Show the top": scrolling up reaches the top.
  const turnShort = shortTurn(sessionNow === 'running' && expedition && mode ? stepOfLine(headingTitle, mode.name) : null, bandTitleNow);
  const foldedHeader = folding && (
    <>
      {folding.turnSlot && createPortal(phoneNow ? turnShort : bandTitleNow, folding.turnSlot)}
      {folding.nextSlot && createPortal(<BookFaces>{stepButton}</BookFaces>, folding.nextSlot)}
      {folding.bandSlot &&
        createPortal(
          <BookFaces>
            <div className="scene-fold-band">
              <SceneBand {...gmBandProps} />
            </div>
          </BookFaces>,
          folding.bandSlot,
        )}
    </>
  );
  const gmBand = (
    <BookFaces>
      <SceneLightOffer light={lightOffer} />
      {onTopActions ? <SendSceneTop to={onTopActions} session={barSession} date={barDate} /> : <SceneBandTopLine session={barSession} date={barDate} />}
      {/* One row (pp93-1; 93-18C): the turn title and its buttons. During an expedition no facts, no strip and no fold
          mark (gpp-5); in town and downtime the facts stay under it, with the tap that moves the day on (gpp-4). */}
      <SceneBand
        {...gmBandProps}
        rootRef={folding?.setBand}
      />
      {/* Between expeditions the few facts stand centred (ap-8; T4, T5), never stretched. */}
      {!expedition && <FactsRow facts={bandFacts} onOpen={openFact} centred waiting={followingLate ? MOVE_BRINGS : undefined} />}
      {/* The strip between expeditions (S7, mc-53; page 16, T4, T5); during one it left the band (pp93-1). */}
      {!expedition && <ProcedureStrip steps={strip.steps} onOpen={setStepOpen} />}
      {/* During one, the ⋯'s Procedure opens it in a pop-up (gpp-12); a step's text opens over it. */}
      {procedureShown && expedition && (
        <Dialog label="Procedure" onClose={() => setProcedureShown(false)}>
          <ProcedureStrip steps={strip.steps} onOpen={setStepOpen} />
        </Dialog>
      )}
      {stepOpen && <RuleSheet placeName="" name={stepOpen.name} blocks={blocksOfRead(stepOpen.text)} onClose={() => setStepOpen(null)} />}
      {/* The band's own sheets, inside the book's faces with it (bs-1). */}
      {campDialog}
      {leaveDialog}
      {noCheckDialog}
      {whyDialog}
      {remindersDialog}
      {departDialog}
      {methodDialog}
      {giveXpDialog}
      {weatherSheet}
      {dateSheet}
      {numberSheet}
    </BookFaces>
  );

  // The players' top (S15, st-7; page 16, T9a to T9e): the GM's band without its buttons or menu (players don't move
  // the clock), naming only what has been shown to them: the session line without the region (it waits for a player
  // read of the place's chain, as the strip's place steps do), the heading with the mode's name and its count, never
  // the place's name (la-14: the place's card carries it). Paused (T9b, T9e): today's words where the GM's button
  // stands, and the page as it was left. The same facts, the weather as its word; the strip as the mode or the rules set gives it. sf-11 (page
  // 44, PS2 A, PS3 B): during an expedition it folds as the GM's does, with the same mark, remembered on the device
  // with its own memory (`useSceneTopOpen('players')`) and sending nothing; folded, the facts and the strip go ("None
  // here" with them, dg-3) and a due fact keeps one small line in the band.
  // The players' page (la-7; LA6; 79-12; the driver's ruling on #902): its left column takes the facts as tiles, and
  // says so (`claim`), so the band shows no row of them there. Where no players' page takes them (a wilderness day,
  // between expeditions), the band keeps its row. Folded (sf-11), the facts' tiles go with the band's fold.
  // Rest on the turn tile (sl-2; 81-1 R): only while the rules say the player's group must rest (the Rest fact due);
  // the page draws `restButton(group, true)` there, never under the marching order.
  const restDue = !gm && myFlows.length > 0 && bandRest?.state === 'due';
  const pageFacts = !gm && tableView && expedition && mode && topShown
    ? {
        time: sessionNow === 'none' ? null : { label: mode.name, figure: stepFigure(stepOfLine(title, mode.name), mode.name) },
        facts: bandFacts,
        onOpen: openFact,
        claim: setFactsInPage,
        restDue,
        slotAccent,
      }
    : null;
  const playersBand = (
    <BookFaces>
      <SceneBand
        over={sessionLine({ state: sessionNow, campaignName: campaign.name, sessionNumber: session?.number ?? scene.lastSession ?? null, region: null })}
        heading={bandHeading({ state: sessionNow, place: null, modeName: expedition && mode ? mode.name : null, step: expedition && mode ? stepOfLine(title, mode.name) : null, fallback: title })}
        onHeading={procedureOpen && sessionNow !== 'none' ? () => setAsking('checklist') : undefined}
        date={{ ...bandDate, onSet: undefined }}
        under={resumed ? `${resumed}.` : null}
        actions={sessionNow === 'paused' ? <p className="scene-band__paused">Session paused, waiting for the GM</p> : null}
        fold={expedition ? { open: topOpen, onToggle: () => setTopOpen(!topOpen), due: bandFacts } : null}
      />
      {topShown && !(pageFacts && factsInPage) && <FactsRow facts={bandFacts} onOpen={openFact} centred={!expedition} />}
      {topShown && <ProcedureStrip steps={strip.steps} onOpen={setStepOpen} />}
      {stepOpen && <RuleSheet placeName="" name={stepOpen.name} blocks={blocksOfRead(stepOpen.text)} onClose={() => setStepOpen(null)} />}
      {weatherOpen && <WeatherSheet db={db} user={user} view={weather.view} over={[bandDate.words, bandDate.season].filter(Boolean).join(', ')} onChanged={weather.reload} onClose={() => setWeatherOpen(false)} />}
      {/* A player's tap on Light, Rest or the Encounter check (P10; page 18, PL8): the state, then the rule where the
          player's copy of the setting has its words. The Rest prompt's ⓘ opens the same Rest pop-up. */}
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
      {restAbout && bandRest && (
        <FactSheet title="Rest" lines={restSheetLines(bandRest, mode?.rest ? restEveryWords(mode.rest) : null)} rule={settingRule(restWords.filter((w) => w !== REST_ANSWER_WORDS), mode?.rest?.source)} onClose={() => setRestAbout(false)} />
      )}
      {asking === 'check' && bandCheck && <FactSheet title={bandCheck.label} lines={playersNone ? noneSheetLines(playersNone.placeName) : checkSheetLines(bandCheck)} rule={playersCheckRule} onClose={() => setAsking(null)} />}
    </BookFaces>
  );

  return (
    <section className="time-strip" aria-label="Time" onClickCapture={refusal.heard}>
      {refusal.sheet}
      {gm && !compact && <OfferMover mover={mover} check={moveCheck} method={expedition ? { current: expedition.mode, modes: exploration.modes, methods } : null} />}
      {gm && gmBand}
      {foldedHeader}
      {!gm && playersBand}
      {/* The town switches' line stays until the sun and moon tile replaces it (plan S6). */}
      {switchesNow && <p className={glowClass('time-strip__notes time-strip__switches', 'switches')}>{switchesNow}</p>}
      {/* B7's fold went for players too (S15; st-2, T9b): a paused Scene stays as it was left, for everyone. */}
      {(
        <>
          {/* Set date, Set start time, Start and Resume session, Next turn and its Undo are the band's now (S1, S9);
              "+ Reminder" is the menu's Reminders (S3) and Leave the dungeon the band's door (S2). */}
          {/* Start expedition's mode, Where? and button went into the band's Depart sheet (S5, T6). The GM's weather
              card went into the Weather fact's sheet (S10, T6). */}

          {!gm && (
            <>
              {/* B18: the prompt slot, between the time band and the marching order (space reserved), newest on top
                  (SC-g6-4): the rest prompt, the screen's other prompts (a request, a message, No light), the weather;
                  what is there when the screen opens keeps that order. The calls to adventure come last, always (p7-9); a
                  find card takes their one place, one of the two at a time (K18d, p45-23). */}
              <PromptSlot after={<CallsInPromptSlot calls={playerCalls.calls} onGotIt={playerCalls.gotIt} find={findCard} />} onAccent={setSlotAccent}>
                {restViews.map((flow) => (
                  <RestPrompt
                    key={`rest-${flow.group}`}
                    promptId={`rest-${flow.group}-${flow.from}-${flow.called?.at ?? 'due'}`}
                    lines={restLines(flow).filter((l) => mineIds.includes(l.id))}
                    day={restDay}
                    summary={restSummary}
                    called={calledWords(flow)}
                    onAnswer={(id, answer) => void answerFor([id], answer)}
                    onRule={() => setRestAbout(true)}
                  />
                ))}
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
              <PlayersSceneFactsContext.Provider value={pageFacts}>{tableView?.body(restButton, darkGroup)}</PlayersSceneFactsContext.Provider>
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
              title={card.length === 0 && (lastFresh.length > 0 || endedQuiet) ? null : cardTitle}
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
          {restSheetFlow && (
            <Dialog label={`${splitFlows ? `${groupName(restSheetFlow.group)}: ` : ''}Rest is due`} onClose={() => setRestSheet(null)}>
              <RestPanel
                flow={restSheetFlow}
                lines={restLines(restSheetFlow)}
                group={splitFlows ? groupName(restSheetFlow.group) : null}
                day={restDay}
                called={calledWords(restSheetFlow)}
                onFlip={(line) => void answerFor([line.id], flipped(line.answer))}
                onAll={(answer) => void answerFor(restSheetFlow.members, answer)}
                onRule={() => setRestAbout(true)}
              />
            </Dialog>
          )}
          {gm &&
            !waitingOn &&
            !restMinimised &&
            restViews.map((flow) => (
              <RestPanel
                key={flow.group}
                flow={flow}
                lines={restLines(flow)}
                group={splitFlows ? groupName(flow.group) : null}
                day={restDay}
                called={calledWords(flow)}
                onFlip={(line) => void answerFor([line.id], flipped(line.answer))}
                onAll={(answer) => void answerFor(flow.members, answer)}
                onMinimise={() => setRestMinimised(true)}
                onRule={() => setRestAbout(true)}
              />
            ))}
          {restAbout && (gm || !bandRest) && <RestRule head={bandRest ? `${bandRest.value}.${bandRest.sub && bandRest.sub !== restWords[0] ? ` ${bandRest.sub}` : ''}` : null} words={restWords} onClose={() => setRestAbout(false)} />}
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
              onTables={tables.size > 0 ? () => setTablesOpen('hit') : undefined}
              onClose={() => {
                setHit(null);
                setTablesOpen(null);
              }}
              hidden={!hit.result.revealed}
              onReveal={() => void reveal()}
              onSend={messaging ? (words) => messaging.open({ kind: 'new', text: words }) : undefined}
            />
          )}
          {/* The cards are a source of "Waiting for you" (S8a, sceneWaiting.tsx): in its panel on the GM's place page;
              else here. */}
          {gm && expedition && (
            <EncounterLoop
              db={db}
              user={user}
              campaignId={campaign.id}
              cards={[...(waiting ?? []), ...(metCards ?? [])]}
              tables={tables}
              statBlock={statBlockRef}
              setting={setting}
              mode={mode}
              settings={settings}
              // The encounter's group's characters (a split party), else the whole party's (SB-6). A card that names no
              // group (made before a split, or the party's own check) is group 1's, as the database sends its lines.
              partyOf={(card) => (groupsInPlay.length > 1 ? (groupsInPlay.find((g) => g.number === (card.encounter.groupNumber ?? (card.hit ? groupOfCheckName(card.hit.name) : null) ?? 1))?.ids ?? []) : groupsInPlay.flatMap((g) => g.ids))}
              metPieces={(card) => metPartsOf(card).others}
              refresh={`${logVersion}:${version}`}
            >
              {(loopFor) => (
              <EncounterWaitingSource
                loopFor={loopFor}
                cards={waiting}
                met={metCards}
                metDetails={(card) => metPartsOf(card).details}
                tables={tables}
                statBlock={statBlockRef}
                describe={describeRow}
                onDone={(card) => void doneWaiting(card)}
                onAddFoesXp={(card, amount, what) => void doneWaiting(card, { amount, what })}
                onChange={(card, tap) => void changeRoll(card, tap)}
                onShow={showWaiting}
                shownFor={(card) => revealOf(card)?.words ?? null}
                onTakeBack={(card) => {
                  const standing = revealOf(card);
                  if (standing) void takeBack(standing);
                }}
                // A hit with no row picked yet opens its tables again, as the hit's own card did (B2).
                rollFor={(card) => (hit?.result.id === card.hit.id && tables.size > 0 ? () => setTablesOpen('hit') : null)}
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
          {/* One way to the tables (the approval's fix 3, 2026-11-18; sf-3, ⚑ 4): during an expedition the ⋯ menu's
              "Encounter tables", with the library ("Table library ›", the pins) at the foot of its screen; without one,
              the library. */}
          {gm && !expedition && tablesLibrary}
          {gm && tablesOpen && (
            <EncounterTables
              key={tablesOpen === 'hit' && hit ? hit.result.id : 'explore'}
              title={tablesOpen === 'hit' && hit ? `${hit.line.name}, Hit` : 'Encounter tables'}
              meta={expedition && perStep ? `${stepWord.charAt(0).toUpperCase()}${stepWord.slice(1)} ${elapsedSteps(now, stepsFromOf(expedition), perStep)}` : undefined}
              context={tablesOpen === 'hit' && hit ? `${hit.line.name}, Hit` : 'Rolled by hand'}
              list={(tablesOpen === 'hit' ? hitList : exploreList).rows}
              missing={(tablesOpen === 'hit' ? hitList : exploreList).missing}
              tables={tables}
              column={tablesOpen === 'hit' ? hitColumn : sceneColumn}
              describe={describeRow}
              terrain={groundNow}
              onTap={(tap, unlight) => void tapRow(tap, unlight)}
              onClose={() => setTablesOpen(null)}
              library={tablesOpen === 'explore' ? tablesLibrary : undefined}
            />
          )}

          {!gm && <PlayerReference reminders={reminders ?? []} />}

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
          {/* Advance by… moves the clock: the GM's alone (S15). */}
          {asking === 'by' && gm && clock && (
            <AdvanceByDialog
              units={units}
              now={now}
              forward={!!(expedition && mode)}
              onClose={() => setAsking(null)}
              onConfirm={(value, unit) => {
                setAsking(null);
                void withSeason((engine) => advanceBy(engine, { value, unit }), `${value} ${unit}${value === 1 ? '' : 's'}`, advanceTimeBy);
              }}
              onSetTime={async (to) => {
                setAsking(null);
                // A correction (05, Set time…, folded into Advance by… at the M5 gate, B12): nothing in the procedure
                // runs; timers and lights move with the clock, and what runs out ends quietly with one line (the database
                // burns the lights out in the same request, so the log line says it too), and so are status timers.
                const correction = correctTime({ now, lights: lights ?? [], effects: [], statuses: engineStatuses(liveStatuses, statusSecrets, now, nameOf) }, to);
                const moved = await actOn(setTime, { campaignId: campaign.id, clock, to });
                const ranOut = correction ? ranOutLine(correction) : null;
                // The band shows the time (92-7): a toast only when something ran out with it, out of sight (92-9).
                if (moved && ranOut) show({ text: `Set the time to ${clockWords(to, units)}, ${ranOut}`, onUndo: () => void undoNewest('time.set', moved.on) });
              }}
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
                <DiceWords>{gm && noneHere && placeCheck ? `${bandCheck.value}. ${possessive(placeCheck.owner.name)} own rule.` : `${bandCheck.value}${bandCheck.sub ? `, ${bandCheck.sub}` : ''}.`}</DiceWords>
              </p>            </Dialog>
          )}
          {asking === 'checklist' && mode && <ProcedureList mode={mode} card={card} recorded={recorded} gm={gm} onClose={() => setAsking(null)} />}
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

/**
 * Leave the dungeon (DG17, DG18; redrawn on page 16, T6b, st-4, st-8): a sheet with the two ways as stacked buttons,
 * each with its line beside it, in today's words: Ask for escape rolls (the roll, and how many levels below the first
 * when the rule counts depth; T3) and Use safe paths (the pack's note; logged once per expedition, sq-2). Where the
 * app can't tell whether the party is at a way out, a first row leaves at once (`atWayOutRow`). Opened from End
 * expedition it also offers to end without rolls. A rule with no escape roll (of-5, G-104) offers Use safe paths only.
 */
function LeaveDialog({
  rule,
  over,
  ending,
  atWayOutRow,
  onLeave,
  onAsk,
  onEnd,
  onSafePaths,
  onClose,
}: {
  rule: DungeonExit;
  /** The band's heading, over the title (T6b). */
  over: string;
  ending: boolean;
  /** CAN'T TELL (st-4, case c): "The party is at a way out" first, which leaves at once. */
  atWayOutRow: boolean;
  onLeave: () => void;
  onAsk: (levelsDown: number) => void;
  onEnd: () => void;
  /** Use safe paths was tapped (sq-2: logged once per expedition, with Undo). */
  onSafePaths: () => void;
  onClose: () => void;
}) {
  // The first level is 0 below it (sq-1): 1 is the second level, and the modifier reads from there.
  const [levels, setLevels] = useState(0);
  const depth = depthModifier(rule, levels);
  const who = rule.who === 'party' ? 'one roll for the party' : 'one roll each';
  const roll = rule.roll;
  return (
    <SheetScope.Provider value>
      <Dialog label="Leave the dungeon" over={over} onClose={onClose}>
        {atWayOutRow && (
          <button type="button" className="button-secondary leave-ways__out" onClick={onLeave}>
            <span>The party is at a way out</span>
            <span aria-hidden="true">›</span>
          </button>
        )}
        {!roll && <p className="time-strip__notes">Your rules have no escape roll: the party leaves by safe paths.</p>}
        <ul className="leave-ways">
          {roll && (
            <li className="leave-ways__row">
              <StackedButton icon="run" label="Ask for escape rolls" onClick={() => onAsk(levels)} />
              <div className="leave-ways__line">
                <p className="time-strip__notes">{`${'save' in roll ? `Save: ${roll.save}` : `Check: ${roll.check}`}, ${who}. Players enter their rolls; you send each outcome from Players.`}</p>
                {rule.depth && (
                  <LimitStepper
                    label={DEPTH_LABEL}
                    value={levels}
                    min={0}
                    max={99}
                    onChange={setLevels}
                    atLeast={{ title: '0 is the first level.', why: 'Tap + for each level below it.' }}
                    atMost={{ title: '99 at most.' }}
                  />
                )}
                {rule.depth && <p className="time-strip__notes">{`${depthWords(levels)}: ${depth === 0 ? 'no change' : depth > 0 ? `+${depth}` : `−${-depth}`}`}</p>}
              </div>
            </li>
          )}
          {rule.safePaths && (
            <li className="leave-ways__row">
              <StackedButton icon="trail" label="Use safe paths" onClick={onSafePaths} />
              <p className="time-strip__notes leave-ways__line">{rule.safePaths}</p>
            </li>
          )}
        </ul>
        {ending && roll && (
          <ActionBar>
            <button type="button" className="button-secondary button-secondary--small" onClick={onEnd}>
              End without rolls
            </button>
          </ActionBar>
        )}
      </Dialog>
    </SheetScope.Provider>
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

/**
 * Advance by… (05; Set time… folded in at the M5 gate, B12): one sheet. **Forward by** an amount runs the procedure
 * for each step that passes (a normal advance, during an expedition); **To a time** is the logged correction, for
 * genuine mistakes (ruled 2026-10-29): timers and lights move with the clock; moving back, burnt-out lights and ended
 * statuses stay gone, and Undo reverses a move exactly. Outside an expedition only To a time is offered.
 */
function AdvanceByDialog({
  units,
  now,
  forward,
  onClose,
  onConfirm,
  onSetTime,
}: {
  units: TimeUnits;
  now: number;
  /** Forward by an amount is offered (an expedition is under way). */
  forward: boolean;
  onClose: () => void;
  onConfirm: (value: number, unit: string) => void;
  onSetTime: (to: number) => void;
}) {
  const [how, setHow] = useState<'forward' | 'to'>(forward ? 'forward' : 'to');
  return (
    <Dialog label="Advance by…" onClose={onClose}>
      {forward && (
        <ButtonRow
          label="How"
          options={[
            { value: 'forward', label: 'Forward by' },
            { value: 'to', label: 'To a time' },
          ]}
          value={how}
          onChange={setHow}
        />
      )}
      {how === 'forward' ? <ForwardBy units={units} onConfirm={onConfirm} /> : <ToATime units={units} now={now} onConfirm={onSetTime} />}
    </Dialog>
  );
}

/** Forward by an amount and a unit ("40 minutes"): the procedure runs for each step that passes. */
function ForwardBy({ units, onConfirm }: { units: TimeUnits; onConfirm: (value: number, unit: string) => void }) {
  const [amount, setAmount] = useState('');
  const [unit, setUnit] = useState('minute');
  const [problem, setProblem] = useState<string | null>(null);
  const choices = ['minute', 'turn', 'hour', 'day'].filter((u) => units[u] !== undefined);
  return (
    <>
      <NumberField label="How much" value={amount} onChange={setAmount} />
      <ButtonRow label="Unit" options={choices.map((u) => ({ value: u, label: `${u}s` }))} value={unit} onChange={setUnit} />
      {problem && (
        <p className="form-error" role="alert">
          {problem}
        </p>
      )}
      <ActionBar>
        <button
          type="button"
          className="button-primary"
          onClick={() => {
            const value = wholeOf(amount);
            if (!value) return setProblem('Type a whole number above 0, like 40.');
            onConfirm(value, unitName(unit, units));
          }}
        >
          {wholeOf(amount) ? `Advance ${wholeOf(amount)} ${unit}${wholeOf(amount) === 1 ? '' : 's'}` : 'Advance'}
        </button>
      </ActionBar>
    </>
  );
}

/** To a time: a correction (the old Set time…): the day, hour and minute; nothing in the procedure runs. */
function ToATime({ units, now, onConfirm }: { units: TimeUnits; now: number; onConfirm: (to: number) => void }) {
  const day = units.day!;
  const hour = units.hour!;
  const [days, setDays] = useState(String(Math.floor(now / day) + 1));
  const [hours, setHours] = useState(String(Math.floor((now % day) / hour)));
  const [minutes, setMinutes] = useState(String(Math.floor((now % hour) / 60)));
  const [problem, setProblem] = useState<string | null>(null);
  const d = wholeOf(days);
  const h = wholeOf(hours);
  const m = wholeOf(minutes);
  // The time typed so far, when it reads (for the backwards line); null while it doesn't.
  const typed = d && d >= 1 && h !== null && h * 3600 < day && m !== null && m * 60 < hour ? (d - 1) * day + h * hour + m * 60 : null;
  return (
    <>
      <p className="time-strip__notes">A correction, for mistakes: nothing in the procedure runs. Timers and lights move with the clock.</p>
      <NumberField label="Day" value={days} onChange={setDays} />
      <NumberField label="Hour" value={hours} onChange={setHours} />
      <NumberField label="Minute" value={minutes} onChange={setMinutes} />
      {typed !== null && typed < now && <p className="time-strip__notes">Burnt-out lights and ended statuses stay gone. Use Undo to reverse a move exactly.</p>}
      {problem && (
        <p className="form-error" role="alert">
          {problem}
        </p>
      )}
      <ActionBar>
        <button
          type="button"
          className="button-primary"
          onClick={() => {
            if (!d || d < 1) return setProblem('The day starts at 1.');
            if (h === null || h * 3600 >= day) return setProblem(`The hour is a whole number from 0 to ${Math.floor(day / 3600) - 1}.`);
            if (m === null || m * 60 >= hour) return setProblem(`The minute is a whole number from 0 to ${Math.floor(hour / 60) - 1}.`);
            onConfirm((d - 1) * day + h * hour + m * 60);
          }}
        >
          Set the time
        </button>
      </ActionBar>
    </>
  );
}

function ToDayDialog({ today, onClose, onConfirm }: { today: number; onClose: () => void; onConfirm: (day: number) => void }) {
  const [day, setDay] = useState(String(today + 1));
  const [problem, setProblem] = useState<string | null>(null);
  return (
    <Dialog label="To day…" onClose={onClose}>
      <NumberField label="Day" value={day} onChange={setDay} />
      {problem && (
        <p className="form-error" role="alert">
          {problem}
        </p>
      )}
      <ActionBar>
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
      </ActionBar>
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

/** The clock's moves that run the procedure: the main advance (or Next part of day) and Advance by…. */
type ClockCommand = typeof advanceTime | typeof advanceTimeBy | typeof nextPartOfDay;

/** The group Move on moves: the party's own, as public.move_between_places has it (no split party in that cut). */
const MOVE_ON_GROUP = 1;

/** Move on (5b-0): a move between linked places, run as the clock's advance by its turns (pt-f2). */
type MoveCommand = { moveOn: { placeId: string; turns: number; way: MoveRequest['way']; throughCheck: MoveRequest['throughCheck']; intoNone: boolean; method: MethodChange | null; opens: MoveRequest['opens']; ask: string | null; line: string } };
