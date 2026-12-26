import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ComponentProps, type ReactNode } from 'react';
import { isGm, type CurrentUser } from '../core/commands.ts';
import type { MyCharacter } from '../core/myCharacters.ts';
import type { Db } from '../core/supabase.ts';
import { attackFigures, nextLevelXp } from '../modules/characters/sheetCombat.ts';
import { cardLine, shortLabel, type FieldDefinition } from '../modules/characters/fields.ts';
import { downAtOf } from '../modules/characters/hp.ts';
import { useShownHp } from './HpInPlace.tsx';
import { combatFields, skillsOf } from '../modules/characters/play.ts';
import { BookFacesScope, SheetScope } from '../ui/Dialog.tsx';
import { limitedAbilities, loadCharacterPlay, noPlayRow, powersWithUses, readPlay, type CharacterPlay, type LimitedAbility } from '../modules/characters/playState.ts';
import { itemPowersOf } from '../modules/characters/itemPowers.ts';
import { SectionNav } from '../ui/SectionNav.tsx';
import { useToast } from '../ui/ToastHost.tsx';
import { CompanyPage } from './CompanyPage.tsx';
import type { OpenCampaign } from './Campaigns.tsx';
import { LogSheet, useLevelVersion, useLogVersion, usePartyXpVersion, useSceneLevelVersion } from './campaignLog.tsx';
import { useMedia, usePhone, useWide } from './useWide.ts';
import { phoneTabs, playerTabs, type PlayerTab } from './navTabs.ts';
import { noteTab, tabRestored, tabToRestore } from './placeOnReload.ts';
import { hasSpells, MagicTab } from './MagicTab.tsx';
import { forgetCampaignSetting, loadCampaignSetting, useRulesEpoch } from './campaignSetting.ts';
import { type CampaignSetting, settledChoices } from '../modules/library/settingInPlay.ts';
import { weaponDamageRule } from '../modules/characters/weaponDamage.ts';
import { layoutHints, pickedTraitAbilities, traitListsOf, traitLookup, traitSteps } from '../modules/characters/traitLists.ts';
import { campaignChoices } from './weaponSetup.ts';
import { acStyleOf, attackStyleOption, characterFigures, titleOf } from './fromSetting.ts';
import { LogView } from './LogView.tsx';
import { newPageOn } from './newPage.ts';
import { PackScreen, type StoredPack } from './PackScreen.tsx';
import { SpendSheetHost, useSpendSheetState } from './spendSheet.tsx';
import { PartyGroups } from './PartyGroups.tsx';
import { loadCarriedLines, type HeldItem } from '../modules/characters/restLoad.ts';
import { carriesUnreadWords } from '../modules/expedition/personHolds.ts';
import { possessive } from '../modules/inventory/packView.ts';
import { SceneHeaderProvider, useSceneHeaderHost } from './sceneHeader.tsx';
import { SceneTime } from './SceneTime.tsx';
import { RetiredBanner } from './Retired.tsx';
import { TopRow } from './TopRow.tsx';
import { NoticesButton } from './NoticesButton.tsx';
import { DrawerMessages, DrawerSections } from './shellMenu.tsx';
import { noLightNotice, type NoticesInBar } from './player/PlayerNotices.tsx';
import './PlayerScreen.css';
import { useCastingStatus, useWornGear } from './EquipWarning.tsx';
import { useCharacterLight, type StoredLight } from './LightSection.tsx';
import { LightRingWithCasts } from './player/LightCasts.tsx';
import { LightPopUp } from './player/SceneLightSheet.tsx';
import { Darkness, useNoLight, type StoredDark } from './Darkness.tsx';
import { PlayerUrgentDoor, playerUrgentItems, stepOf } from './player/PlayerUrgent.tsx';
import { restAskOf } from './player/underWay.ts';
import { NotificationsPopUps, type NotificationsAt } from './PlayersNotices.tsx';
import { OwnCharacterContext, type OwnCharacter } from './ownChances.ts';
import { circleInitials } from './partyCircles.ts';
import { PlayersNoticesContext } from './playersNotices.ts';
import { PlayersPicturesContext } from './playersPictures.ts';
import { usePlayersNotices } from './usePlayersNotices.tsx';
import { usePlayersPictures } from './usePlayersPictures.tsx';
import { PLAYERS_VOTE_WORDS, PlayersVoteContext } from './playersVote.ts';
import { usePlayersVote } from './usePlayersVote.tsx';
import { PlayersTimerContext } from './PlayersTimerTile.tsx';
import { useClosedHere } from './closedHere.ts';
import { useTableTimer } from './useTableTimer.tsx';
import { useWeatherNotice, type HeldRoll } from './WeatherCard.tsx';
import { useStatusBook, useStatusEndToast } from './Statuses.tsx';
import { MessageCard, useMessaging } from './Messages.tsx';
import { AskedRollForm, askedRollTitle, PlayerRequests, rollsAskedNow } from './RequestCard.tsx';
import { fieldsInPlay, fieldsOffFor } from '../modules/library/optionGate.ts';
import type { StoredSheet } from './CharacterSheet.tsx';
import { BookType, useOnline } from '../ui/creation.tsx';
import { ScenePopUpScope } from '../ui/Dialog.tsx';
import { kindredAndTitle, nameKindredTitle, PlayerHead } from './player/PlayerHead.tsx';
import { PlayerVitals } from './player/PlayerVitals.tsx';
import { PlayerAtHand } from './player/PlayerAtHand.tsx';
import { PlayerSheetTiles, PlayerTiles } from './player/PlayerTiles.tsx';
import { EntryPinStar, PlayerTraits, traitsWithUses } from './player/PlayerTraits.tsx';
import { sheetPinsOf } from './player/sheetPins.tsx';
import { turningFor } from './turnUndead.tsx';
import { PlayerSheetParts } from './player/PlayerSheetParts.tsx';
import { KeptTab, ShownOnly } from './player/KeptTab.tsx';
import { playerFigures } from './player/playerFigures.ts';
import { CampaignGone, CatchingUpSay, PlayerStateLine, useCatchingUpSay } from './player/PlayerStates.tsx';
import { BookUses } from './playerPage/abilityUses.tsx';
import { ExperienceSheet } from './playerPage/ExperienceSheet.tsx';
import { PackPage } from './packPage/PackPage.tsx';
import { PlayerPage, type PlayerPageData } from './playerPage/PlayerPage.tsx';
import { MessagesItem, PlayerPageHeader } from './playerPage/PlayerPageHeader.tsx';
import { usePlayerView } from './playerView.ts';
import { usePackFinds } from './packFinds.ts';
import { useTabFindCard } from './FindCardHost.tsx';
import { useCatchingUp, useNoAnswerAt, usePack, usePackSlicePurse, usePlayersScene, usePlayerTab } from './useCampaignStore.ts';
import { useStashToast } from './stashToast.ts';
import { useTakenBackToast } from './takenBackToast.tsx';
import { findsCount } from '../modules/characters/findsSeen.ts';
import { usePartyXp } from './usePartyXp.ts';
import { useLastShare } from './useLastShare.ts';
import { useLevelNotice } from './LevelNotice.tsx';
import { useXpGivenToast } from './ShareXp.tsx';
import { packAndPage } from '../modules/library/sourceTitles.ts';
import { entryByRef, idsOfRef } from '../modules/library/stack.ts';

type Tab = Exclude<PlayerTab, 'log'>;

/**
 * A window this short and under 1024 px wide (and not a phone) is a phone on its side (the tab row at the foot,
 * PlayerScreen.css): no Menu bar there.
 */
const SHORT = '(max-height: 500px)';

// How many log lines Scene shows; the whole log opens from the top row.
const RECENT_LINES = 5;

/** The campaign's GMs from its members' rows (the stash's history names "Your GM" by them). Pure. */
const gmUserIdsOf = (members: readonly { user_id: unknown; base_role: unknown }[]): Set<string> =>
  new Set(members.flatMap((m) => (m.base_role === 'gm' && typeof m.user_id === 'string' ? [m.user_id] : [])));

// The Player screen (dec-13 C1: ps-2, ps-2a, ps-4): what a player glances at between turns, in two columns on a
// landscape tablet. The left, for now: the head and statuses, the vitals (HP with its bar, AC and attack), Light and
// At hand, the level block, Details. The right, for reference: Scores, Saves, Movement and load, Traits (with uses),
// Skills, Languages, then the rest of the full sheet's rows, with no heading and no Edit (tfr-4, tfr-5). One column
// below 1024 px, the saves under the vitals and the same rows last. The sheet's parts are hosted (player/PlayerSheetParts.tsx); each part shows only when the
// character has it. No party list and no marching order (ps-4). A character with spells has a Magic tab, and the
// Player screen no Spells section (mp-20; dec-8 B).
/**
 * The Player tab's pop-ups, in both columns: the book's (tfb-1, row C8: the red heading over their own buttons) and, on
 * a tablet either way up, centred on the screen and fitted to their content (fb7-1 to fb7-6; page 31, approved
 * 2026-11-20). Every pop-up opened from the tab, or from inside one of its pop-ups, takes both.
 */
function TabPopUps({ children }: { children: ReactNode }) {
  return <BookType popUps>{children}</BookType>;
}

export function PlayerScreen({
  db,
  user,
  campaign,
  character,
  fieldDefs: campaignFields,
  companyOpen = false,
  onCompanyDone = () => undefined,
  onBack,
  onHpChange,
  onDataChange,
  wide = false,
  sheetRefresh = 0,
  onSheetSaved,
  startTab,
  onYourCampaigns,
  own,
}: {
  db: Db;
  user: CurrentUser;
  campaign: OpenCampaign;
  character: MyCharacter;
  fieldDefs: FieldDefinition[];
  /** The Company page (ruled 2026-10-24): from ⋯ until M5's party sigil on Scene; not offered with companies off. */
  companyOpen?: boolean;
  onCompanyDone?: () => void;
  onBack: () => void;
  /** Saved HP changed (so the sheet beside it can refresh). */
  onHpChange?: () => void;
  /** Something changed elsewhere (an undo in the log), so the character should be reloaded. */
  onDataChange?: () => void;
  /** A landscape tablet (dec-13 C1, ps-2): two columns, the left for now and the right for reference. */
  wide?: boolean;
  /** Changes when the hit points were saved here, so the sheet's parts read again. */
  sheetRefresh?: number;
  /** The sheet beside saved something (its Edit). */
  onSheetSaved?: () => void;
  /** The GM's view as the player (page 32): the tab its door opens (View sheet, Pack, Magic, Scene; tfg-1). */
  startTab?: Tab;
  /**
   * The drawer's Your campaigns in the GM's view as the player (the Menu bar, mpd-2): its host's own; without it the
   * view's way back. A player's own screen goes back with `onBack`.
   */
  onYourCampaigns?: () => void;
  /** A player's own screen: what the new Player tab's ⋯ opens (#1844), Your characters and today's Edit form. */
  own?: PlayerPageData['own'];
}) {
  // The GM's view as the player (page 32): whose view this is, or null on the player's own screen.
  const view = usePlayerView();
  // After a reload into a new version, the tab the player was on (placeOnReload.ts). The GM's view neither restores
  // nor notes one, so it never changes the tab the GM's own sections or a player's device come back to (C15b).
  const [tab, setTab] = useState<Tab>(() => (view ? (startTab ?? 'player') : (tabToRestore<Tab>(campaign.id, ['player', 'scene', 'pack', 'magic']) ?? 'player')));
  useEffect(() => {
    if (!view) tabRestored(campaign.id);
  }, [view, campaign.id]);
  useEffect(() => {
    if (!view) noteTab(campaign.id, tab);
  }, [view, campaign.id, tab]);
  const newPage = newPageOn('player'); // The new Player tab (#1833), until #1850.
  const newPack = newPageOn('pack'); // The new Pack tab (#1873), until #1887.
  const phone = usePhone();
  // A player's own screen reads what every tab shares from the campaign store (perf P3b, #727): the play row, the lines
  // (carried, worn, the light's, the casting status's), the light and the dark, the statuses, what is new on the pack
  // and the top row's heading; one read serves every tab. The GM's own character and his view as the player keep their
  // own reads (⚑ 17). The setting rules, the campaign's settings and the log stay outside the store (pa-9).
  const onStore = !view && !isGm(user, campaign.id);
  const fromStore = usePlayersScene(db, onStore ? user.id : null, campaign.id);
  const storeValue = onStore ? fromStore.value : null;
  const shared = storeValue?.shared ?? null;
  const storeTime = storeValue?.time ?? null;
  const storeRetry = fromStore.retry;
  // The campaign's lines from the store (null until its first read); undefined off the store, where each reads its own.
  const storeLines = useMemo(() => (onStore ? (shared ? (shared.inventory?.lines ?? []) : null) : undefined), [onStore, shared]);
  const storedLight = useMemo((): StoredLight | null | undefined => {
    if (!onStore) return undefined;
    return shared && storeTime ? { lights: shared.lights, now: storeTime.scene.clock?.seconds ?? 0, lines: shared.inventory?.lines ?? [], retry: storeRetry } : null;
  }, [onStore, shared, storeTime, storeRetry]);
  const storedDark = useMemo((): StoredDark | null | undefined => {
    if (!onStore) return undefined;
    return shared && storeTime ? { scene: storeTime.scene, lights: shared.lights, members: storeTime.members, exploring: storeTime.exploring } : null;
  }, [onStore, shared, storeTime]);
  // The Player tab's own parts (perf P4, #728): its character's sheet, the campaign's fields and companies, the sheet
  // changes and the Carrying treasure switches, in one read beside the Scene's, while the Player tab (or Magic, whose
  // casting status reads the sheet too) is shown. What the Scene's read holds (the play row, the lines, the carriers) is
  // not read again.
  const onTab = onStore && (tab === 'player' || tab === 'magic');
  const fromTab = usePlayerTab(db, onTab ? user.id : null, campaign.id);
  const playerTab = onTab ? fromTab.value : null;
  const tabRetry = fromTab.retry;
  // Refused, or no answer before the first: the tab's error with Try again (C11), as the Scene's read.
  const tabFailed = onTab && (fromTab.status === 'refused' || (fromTab.failed && !playerTab));
  // The Pack tab's own parts (perf P5, #729): the Carrying treasure switches and the coin, in one read beside the Scene's,
  // while the Pack tab is shown. The lines, the carriers, the play row, what is new, the people and the clock come from
  // the Scene's read; the setting rules, the campaign's settings and the log stay outside (pa-9).
  const onPack = onStore && tab === 'pack';
  const fromPack = usePack(db, onPack ? user.id : null, campaign.id);
  const packTab = onPack ? fromPack.value : null;
  const packRetry = fromPack.retry;
  // Refused, or no answer before the first (either read): the Pack's error, as its own read's.
  const packFailed = onPack && (fromPack.status === 'refused' || (fromPack.failed && !packTab) || fromStore.status === 'refused' || (fromStore.failed && !shared));
  // Page 71's states of the store's reads, on a player's own three tabs (perf P8; pst-3 to pst-7, pst-10 to pst-12).
  // Refused (pst-5): the campaign can no longer be read, so the screen empties; every read function refuses only
  // someone outside the campaign (⚑ 6), so it is the campaign that is gone (frames E2, P6). The host shows the same when
  // the Scene's read is refused; here, the Player tab's or the Pack's.
  const gone = onStore && (fromStore.status === 'refused' || (onTab && fromTab.status === 'refused') || (onPack && fromPack.status === 'refused'));
  // No answer, online (pst-4): the Error line at the top, over the last content or alone; offline, each tab's own words
  // as built ("Check your connection", D3). A read that failed while the device was offline does not count once it is
  // back: only one that got no answer after it came back online, so the line never flashes while the wake's read is out.
  const online = useOnline();
  const unanswered = onStore && !gone && (fromStore.failed || (onTab && fromTab.failed) || (onPack && fromPack.failed));
  const sceneNoAnswerAt = useNoAnswerAt(db, onStore ? user.id : null, campaign.id, 'scene_for_players');
  const tabNoAnswerAt = useNoAnswerAt(db, onTab ? user.id : null, campaign.id, 'player_tab_for_players');
  const packNoAnswerAt = useNoAnswerAt(db, onPack ? user.id : null, campaign.id, 'pack_for_players');
  const [backOnlineAt, setBackOnlineAt] = useState(0);
  useEffect(() => {
    const back = () => setBackOnlineAt(Date.now());
    window.addEventListener('online', back);
    return () => window.removeEventListener('online', back);
  }, []);
  const newestNoAnswer = Math.max(fromStore.failed ? sceneNoAnswerAt : 0, onTab && fromTab.failed ? tabNoAnswerAt : 0, onPack && fromPack.failed ? packNoAnswerAt : 0);
  const noAnswer = unanswered && online && newestNoAnswer > backOnlineAt;
  // A read out for a second over the last content (pst-3): the "Catching up…" pill, which gives way to the Error line.
  const sceneSlow = useCatchingUp(db, onStore ? user.id : null, campaign.id, 'scene_for_players');
  const tabSlow = useCatchingUp(db, onTab ? user.id : null, campaign.id, 'player_tab_for_players');
  const packSlow = useCatchingUp(db, onPack ? user.id : null, campaign.id, 'pack_for_players');
  const catchingUp = onStore && !gone && !unanswered && (sceneSlow || (onTab && tabSlow) || (onPack && packSlow));
  // Its sentence (pst-6), open from a tap on the pill.
  const { pill, sayShown } = useCatchingUpSay(catchingUp);
  // Try again on the Error line: the store's reads that are shown, again; what is on the screen stays.
  const retryReads = () => {
    storeRetry();
    if (onTab) tabRetry();
    if (onPack) packRetry();
  };
  // The top row's heading (P3b): emptied with the rest when the read is refused (⚑ 18).
  const heading = !onStore ? undefined : fromStore.status === 'refused' ? { name: '', sigilAssetId: null } : (storeValue?.heading ?? null);
  // What is new for the character (K19b, K18c): the screen's one read, its own player's only; none in the GM's view (#158 ⚑ 4).
  const storedFinds = useMemo(() => (!onStore ? undefined : shared && storeTime ? { shared, now: storeTime.scene.clock?.seconds ?? 0 } : null), [onStore, shared, storeTime]);
  const [finds, findsSeen] = usePackFinds(db, user, campaign.id, view ? null : character, storedFinds);
  const packNew = finds ? findsCount(finds.entries) : 0;
  // The GM's sends to the party stash, told by a toast on any tab (K18e): a player's own screen only, never the GM's.
  useStashToast(db, user, campaign.id, !view && user.roles[campaign.id] !== 'gm', tab === 'pack');
  // The GM's Undo on what this player added (#1843), the same way.
  useTakenBackToast(db, user, campaign.id, !view && user.roles[campaign.id] !== 'gm', tab === 'pack');
  // A purchase toast's Spend (Buy it on the Scene, Add item on the Pack): the sheet is hosted here, above the tabs, so
  // it opens wherever the player is when they tap Spend (TC13 piece C, sb5-5; spendSheet.tsx).
  const spendSheet = useSpendSheetState(db, user);
  const messaging = useMessaging();
  const waiting = messaging && messaging.user.roles[campaign.id] !== 'gm' ? messaging.unread : 0;
  // Log in a phone's tab bar (slice E) opens the whole log full screen, as the top row's Log does elsewhere (06: full
  // screen on every device); closing it comes back to the tab you were on, focus on Log.
  const [logOpen, setLogOpen] = useState(false);
  const logOpener = useRef<HTMLElement | null>(null);
  const select = (next: PlayerTab) => {
    // The Pack tab, tapped on the stash's screen, returns to the pack (K11).
    if (next === 'pack') setStashOpen(false);
    if (next !== 'log') return setTab(next);
    logOpener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setLogOpen(true);
  };
  // "and N more" on any tab, the Scene's too (K18c, K18d, p45-16): the Pack, at its new rows.
  const [packToNew, setPackToNew] = useState(false);
  // (The stash's own screen is already shut: it closes whenever another tab shows.)
  const openPackAtNew = () => {
    setLogOpen(false);
    setTab('pack');
    setPackToNew(true);
  };
  // The find card on every tab but the Scene and the Pack (K18c): one node, placed below by the tab and the width.
  const findCard = useTabFindCard({ db, user, finds, onSeen: findsSeen, onOpenPack: openPackAtNew });
  // While the log is open over the tab, the card is in the log only: one status region at a time. In the shown tab
  // only: a tab kept drawn while hidden (SB-5) holds no copy of it.
  const tabCard = logOpen ? null : <ShownOnly>{findCard}</ShownOnly>;
  // A tablet and a PC (mpd-1): the Menu bar, ≡ with the drawer's Sections, in place of the tab column and the tab row.
  // A phone on its side keeps its tab row at the foot and its top row, as the phone does (PlayerScreen.css).
  // Asked as two queries, height alone and width alone, so a test's pretend window that reads widths only never takes a
  // tablet for a phone on its side.
  const short = useMedia(SHORT);
  const wideWindow = useWide();
  const sideways = short && !wideWindow;
  const bar = !phone && !sideways;
  // The bar's Notices (mpd-3), the screen's own on every tab: the Notices sheet's open state is held here, and a tap
  // opens the Player tab with it open. The list is read on the Player tab (its sheet's notices, the weather, No light),
  // which reports its count up (`noticesCount`); that tab keeps its last draw while hidden (SB-5), so the count is the
  // one it last drew, and 0 before the Player tab was first drawn.
  const [noticesOpen, setNoticesOpen] = useState(false);
  const [noticesCount, setNoticesCount] = useState(0);
  // The same without the level's, which the Scene has as a tile of its own (#1689).
  const [otherNotices, setOtherNotices] = useState(0);
  const onNoticesCount = useCallback((count: number, besideLevel: number) => {
    setNoticesCount(count);
    setOtherNotices(besideLevel);
  }, []);
  const [stripPlace, setStripPlace] = useState<HTMLElement | null>(null);
  // The new page has neither the box nor the strip: all its notices stand behind the banner, on a phone too.
  const noticesInBar = useMemo((): NoticesInBar | undefined => (bar || newPage ? { strip: newPage ? null : stripPlace, onCount: onNoticesCount } : undefined), [bar, newPage, stripPlace, onNoticesCount]);
  const [setting, setSetting] = useState<CampaignSetting | null>(null);
  // A field whose option is off, or not for this class or kindred (cs-3), is hidden here too; its value stays saved (of-9).
  const fieldDefs = fieldsInPlay(campaignFields, fieldsOffFor(setting, character));
  // What's ready and cast (the Magic tab) and which limited uses are spent (Traits).
  const [ownPlay, setPlay] = useState<CharacterPlay | null>(null);
  // One object per answer of the store (a character with no row reads as `readPlay(null)`), so the parts it feeds keep it.
  const storePlay = useMemo(() => (shared ? (shared.play.get(character.id) ?? readPlay(null)) : null), [shared, character.id]);
  const play = onStore ? storePlay : ownPlay;
  const [playVersion, setPlayVersion] = useState(0);
  // A change of the portrait or the maximum hit points: the host reads its list again, and on the store the Scene's slice
  // (which holds the character) is read again here, as every change made on this screen reads its own slices (#736);
  // on the Player tab its own slice too (it holds the sheet). The hosted sheet reads neither itself (#810).
  const sheetChanged = useCallback(() => {
    onDataChange?.();
    if (onStore) storeRetry();
    if (onTab) tabRetry();
  }, [onDataChange, onStore, storeRetry, onTab, tabRetry]);
  // A save on a full sheet off the store (beside Magic, or the hosted sheet when `storedSheet` is undefined), which reads
  // none of the store's slices itself: the host reads its list, and on the store the Scene's slice is read here, once
  // (the host does not read it, #810).
  const asideSaved = useCallback(() => {
    onSheetSaved?.();
    if (onStore) storeRetry();
  }, [onSheetSaved, onStore, storeRetry]);
  // After a change of the play row here: read it again (on the store, the store reads again at once).
  const playChanged = useCallback(() => {
    setPlayVersion((v) => v + 1);
    if (onStore) storeRetry();
  }, [onStore, storeRetry]);
  // The pack items the character carries (M5b step 3: an activity's `requires.item`).
  const [ownCarried, setCarried] = useState<Set<string>>(new Set());
  const carried = useMemo(
    () => (storeLines === undefined ? ownCarried : new Set((storeLines ?? []).flatMap((l) => (l.actorId === character.id && typeof l.sourceEntryId === 'string' ? [l.sourceEntryId] : [])))),
    [storeLines, ownCarried, character.id],
  );
  // An undo from the log (open over this screen) shows the saved hit points again.
  const logVersion = useLogVersion();
  // The lines the character carries, for their items' powers (RC-10, #988): the store's, else read here. A one-off still
  // waiting for the GM gives none.
  const [ownHeld, setOwnHeld] = useState<HeldItem[]>([]);
  const [linesFailed, setLinesFailed] = useState(false);
  const held = useMemo(
    (): HeldItem[] =>
      storeLines === undefined ? ownHeld : (storeLines ?? []).flatMap((l) => (l.actorId === character.id && l.approval !== 'pending' ? [{ name: l.name, details: l.details }] : [])),
    [storeLines, ownHeld, character.id],
  );
  // On a landscape tablet the Pack tab uses the right-hand column too (Add item opens there).
  const [packSide, setPackSide] = useState<HTMLElement | null>(null);
  // The party stash's own screen on the Pack tab (K11, pk-4): the bar names it and its way back returns to the pack. Held
  // for the character it was opened from, so a change of character shows that character's pack (review of #66, nit 2).
  const [stashFor, setStashFor] = useState<string | null>(null);
  const stashOpen = stashFor === character.id;
  const setStashOpen = useCallback((open: boolean) => setStashFor(open ? character.id : null), [character.id]);
  useEffect(() => {
    if (tab !== 'pack') setStashOpen(false);
  }, [tab, setStashOpen]);
  // Where the full sheet's parts go in the two columns (dec-13 C1; player/PlayerSheetParts.tsx).
  const [savesSlot, setSavesSlot] = useState<HTMLElement | null>(null);
  const [levelSlot, setLevelSlot] = useState<HTMLElement | null>(null);
  const [detailsSlot, setDetailsSlot] = useState<HTMLElement | null>(null);
  const [topSlot, setTopSlot] = useState<HTMLElement | null>(null);
  const [moreSlot, setMoreSlot] = useState<HTMLElement | null>(null);
  const [traitsSlot, setTraitsSlot] = useState<HTMLElement | null>(null);
  // The weapon in hand's and the light's tiles (la-5, 79-11): At hand draws them there, above itself.
  const [inHandPlace, setInHandPlace] = useState<HTMLElement | null>(null);
  const [lightPlace, setLightPlace] = useState<HTMLElement | null>(null);
  const toastMove = useToast();
  // The notices box's place: on a phone its own row under the head (row C1; 72-P1); on a phone on its side under the
  // head's line. A tablet and a PC have none (mpd-3).
  const [noticesSlot, setNoticesSlot] = useState<HTMLElement | null>(null);
  // The screen's one loading state (dec-13 C11): where each read the Player tab is drawn from stands. Until the first
  // open, the tab shows one "Opening…" and none of its parts, so nothing jumps under a finger as each arrives; after it,
  // a read again (a refresh, the way back to the tab) never blanks the screen.
  const [settingRead, setSettingRead] = useState<'reading' | 'failed' | 'read'>('reading');
  const [ownPlayFailed, setPlayFailed] = useState(false);
  // On the store: a refused read, or no answer before the first (C11's error with Try again).
  const playFailed = onStore ? fromStore.status === 'refused' || (fromStore.failed && !shared) || (tab === 'player' && tabFailed) : ownPlayFailed;
  const [sheetPhase, setSheetPhase] = useState<'opening' | 'error' | 'ready'>('opening');
  const [packRead, setPackRead] = useState(false);
  const [opened, setOpened] = useState(false);
  // The tabs drawn so far (SB-5, #883): each stays drawn while the campaign is open, hidden while another shows.
  const [drawn, setDrawn] = useState<ReadonlySet<Tab>>(() => new Set());
  const [readAgain, setReadAgain] = useState(0);
  const onPackRead = useCallback(() => setPackRead(true), []);
  // A tab shown again opens at its top on a landscape tablet, as when it was drawn afresh (SB-5): since the play column
  // scrolls with the page (ps-scroll-1), the page itself. Skipped on the first draw, which keeps the browser's own place.
  const shownTab = useRef(tab);
  useLayoutEffect(() => {
    if (shownTab.current === tab) return;
    shownTab.current = tab;
    // (jsdom has no page scroll; it would log one that is not built.)
    if (wide && !navigator.userAgent.includes('jsdom')) window.scrollTo({ top: 0 });
  }, [tab, wide]);

  // Read again when the kept rules are forgotten (review of PR 1208, finding 2), not only on open.
  const rulesEpoch = useRulesEpoch(campaign.id);
  useEffect(() => {
    let current = true;
    // A read that throws counts as one that failed (C11's review): the error with Try again, never Opening… for ever.
    void loadCampaignSetting(db, user.id, campaign.id).then(
      (found) => {
        if (!current) return;
        // Once opened, a read again that fails keeps the last good rules (delta review of PR 1208): the error line is
        // for the first read only, so dropping them here would leave the tab without its rules until the next read.
        if (found || !opened) setSetting(found);
        setSettingRead(found ? 'read' : 'failed');
      },
      () => current && setSettingRead('failed'),
    );
    return () => {
      current = false;
    };
    // `opened` is read, not watched: it turning true asks for no read.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [db, user.id, campaign.id, readAgain, rulesEpoch]);

  useEffect(() => {
    if (onStore) return;
    let current = true;
    void loadCharacterPlay(db, character.id).then(
      (found) => {
        if (!current) return;
        setPlay(found);
        setPlayFailed(found === null);
      },
      () => current && setPlayFailed(true),
    );
    return () => {
      current = false;
    };
  }, [db, character.id, logVersion, playVersion, readAgain, onStore]);
  // Party XP for the level block's row (LU3, 75-A1): the campaign's lines, read again with the log, only while the Player tab shows.
  const partyXpVersion = usePartyXpVersion();
  const partyXp = usePartyXp(db, tab === 'player' ? campaign.id : null, setting, storeLines, { xpVersion: partyXpVersion, logVersion, readAgain });
  // Last share-out (LU13, lu-37; 86-C1): this character's last share, read again with a log line about party XP.
  const lastShare = useLastShare(db, tab === 'player' ? character.id : null, character.name, setting, { xpVersion: partyXpVersion, readAgain });
  const failed = !opened && (settingRead === 'failed' || playFailed || linesFailed);
  const opening = !opened && !failed && (settingRead === 'reading' || play === null || sheetPhase === 'opening' || !packRead);
  // Opened once every read is in: kept from then on (set while rendering, React's way to adjust state to what changed).
  if (!opened && !failed && !opening) setOpened(true);
  /**
   * Try again (C11): every read the tab waits for, afresh, past the device's kept copy of the rules: the rules and the
   * play state here, and At hand's pack and the hosted sheet, which read the rules too (mounted again by `readAgain`).
   */
  const tryAgain = () => {
    forgetCampaignSetting(campaign.id);
    setSettingRead('reading');
    setPlayFailed(false);
    setLinesFailed(false);
    setPackRead(false);
    setSheetPhase('opening');
    setReadAgain((n) => n + 1);
    if (onStore) storeRetry();
    if (onTab) tabRetry();
  };
  // Off the store, one read of the lines gives both (review fixes B, nit 2). A failed read says so (cs-22): before the
  // screen opens, as the other reads' error with Try again; once open, in a toast, keeping what was read before. Whether
  // it has opened is read at the answer, through a ref (delta review 1, nit 1): the first read starts before it opens.
  const openedNow = useRef(opened);
  useEffect(() => {
    openedNow.current = opened;
  }, [opened]);
  useEffect(() => {
    if (onStore) return;
    let current = true;
    const failedRead = () => {
      if (!current) return;
      setLinesFailed(true);
      if (openedNow.current) toastMove({ text: carriesUnreadWords(character.name), error: true });
    };
    void loadCarriedLines(db, character.id).then((found) => {
      if (!current) return;
      if (found === null) return failedRead();
      setLinesFailed(false);
      setCarried(found.ids);
      setOwnHeld(found.held);
    }, failedRead);
    return () => {
      current = false;
    };
    // The name and the toast are read at the answer; a change of either is no reason to read again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [db, character.id, logVersion, onStore, readAgain]);
  // The armour and shields worn: AC is worked out from them (ruled 2026-10-29, B9); read again on the way back here.
  const worn = useWornGear(db, campaign.id, character.id, `${logVersion}:${tab}`, setting, storeLines);
  // A rule that sets every weapon's die (of-8): At hand names it after the damage ("d6 · All weapons d6").
  const damageReason = setting ? (weaponDamageRule(setting.rulesSets, setting.all, settledChoices(setting))?.reason ?? null) : null;
  // The character's light (M5 step 7): read for the whole screen, so the player's "!" (its light going out or burnt out) reads it on any tab.
  const lightView = useCharacterLight({
    db,
    user,
    carrier: { id: character.id, campaignId: character.campaignId, ownerUserId: character.ownerUserId, archived: character.archived, level: character.level },
    setting,
    // A cast that starts a light (MG6) changes the light: read again when the play row does, as when the log moves.
    refresh: logVersion + playVersion,
    stored: storedLight,
  });

  // No light (DG7): read here on every tab for the player's "!" (notices-for-the-gm, the player's "!"; it left the
  // Player tab's notices); the Scene keeps its own, in the prompt slot.
  const noLight = useNoLight({ db, campaignId: character.campaignId, characterId: character.id, setting, light: lightView, refresh: onStore ? 0 : logVersion, stored: storedDark });
  // The player's "!" (92-11, 92-P4): their light going out this turn or next, No light, the roll the GM asks for now
  // (the weather due), read on every tab. The typed roll is held here, so closing the pop-up keeps it.
  const [urgentRoll, setUrgentRoll] = useState<HeldRoll | null>(null);
  const weatherAsk = useWeatherNotice(db, user, campaign.id, { roll: urgentRoll, onRoll: setUrgentRoll }, { urgent: true });
  // The checks the GM sends (review Important 2, ⚑ 2): the escape rolls asked of this player, from the store's requests.
  const asks = !view && shared
    ? rollsAskedNow(shared.requests, user.id).map((request) => ({
        key: request.id,
        title: askedRollTitle(request),
        action: <AskedRollForm db={db} user={user} request={request} onSent={storeRetry} />,
      }))
    : [];
  // The Scene's notices (#1689): the player's own, and in the GM's view that player's. None for the GM's own character:
  // the GM sent the hooks, and can put none away.
  const onScene = tab === 'scene' && (view ? view.player !== null : !isGm(user, campaign.id));
  // The new Player tab and the new Pack tab hold them too, behind the banner: they draw no tile of one.
  // Today's screen of the stash has its own top row; the new Pack page opens the stash over itself (#1881).
  const stashScreen = tab === 'pack' && stashOpen && !newPack;
  const onPage = tab === 'player' ? newPage : tab === 'pack' && newPack;
  const noticing = onScene || (onPage && (view ? view.player !== null : !isGm(user, campaign.id)));
  // The vote (#1686): a player's own on every tab, for the "!"; in the GM's view of a player, on the Scene.
  const party = useMemo(() => (storeTime ? { members: storeTime.members, marchers: storeTime.marchers } : null), [storeTime]);
  const playersVote = usePlayersVote({
    db,
    user,
    campaignId: campaign.id,
    playerId: view ? (character.ownerUserId ?? user.id) : user.id,
    characterId: character.id,
    active: onStore || noticing,
    party: onStore ? party : undefined,
    beat: onStore ? storeValue : logVersion,
  });
  const openVote = playersVote.vote;
  // The GM's timer (#1687), the same for every group. In the GM's view "Time is up!" closes for the GM.
  const table = useTableTimer(db, campaign.id, onStore || onScene).value;
  const closedHere = useClosedHere(user.id, campaign.id);
  const playersTimer = useMemo(() => {
    const timer = table?.timer;
    if (!timer) return null;
    const about = `timer ${timer.endsAt}`;
    return { timer, minutes: table.minutes, closed: closedHere.closed(about), close: () => closedHere.close(about) };
  }, [table, closedHere]);
  const goToScene = () => {
    setLogOpen(false);
    setTab('scene');
  };
  // Not for the GM's own character: the GM answers from their own Scene.
  const restAsk = isGm(user, campaign.id) ? null : restAskOf(user.id, storeTime, setting, lightView.units, lightView.settings);
  const urgentItems = playerUrgentItems({
    view: lightView,
    noLight,
    roll: weatherAsk?.act ? weatherAsk : null,
    asks,
    vote: !view && openVote && openVote.choice === null ? { title: PLAYERS_VOTE_WORDS.calls(openVote.caller), goTo: goToScene } : null,
    rest: restAsk && { ask: restAsk, goTo: goToScene },
    step: stepOf(storeTime?.scene ?? null, setting, lightView.units),
  });
  // The player's own screen only: the GM's view of a player keeps the GM's bar words (page 32).
  const urgent = !view && <PlayerUrgentDoor items={urgentItems} />;
  // The Scene tab's header, the GM's without the taps (97-P1, 97-P3; #1670): SceneTime fills its places, the marching order its ⋯.
  const sceneHeader = useSceneHeaderHost();
  const pageHeader = useSceneHeaderHost();
  const packHeader = useSceneHeaderHost();
  // What brings the top row back when it has slid away (#1461): a new urgent item, or one more notice (one id each).
  const alerts = [...urgentItems.map((item) => `urgent:${item.key}`), ...Array.from({ length: Math.min(noticesCount, 100) }, (_, i) => `notice:${i + 1}`)];
  // Ready to level (LU9, #831; 75-C1 to C3, G4): the notice and its pop-up, read only while the XP is there.
  // The class's XP table, as the sheet reads it (the figures are worked out again only when the setting or the character changes).
  const levelXpTable = useMemo(() => characterFigures(setting, character, fieldDefs).explaining.xpTable, [setting, character, fieldDefs]);
  // Read again after a line about levels, trainings, requests or time, not every log move (review of #1049, nit 3).
  // On the Scene, where it is a tile (#1689), a move of the clock alone reads nothing.
  const levelVersion = useLevelVersion();
  const sceneLevelVersion = useSceneLevelVersion();
  // The new page's Experience pop-up (#1842; 99-P34), from its level tile and from the needs of a level that waits; none
  // where there is nothing to show.
  // A setting with no XP table and no experience recorded keeps none.
  const ownXp = levelXpTable || character.xp ? (character.xp ?? 0) : null;
  const nextXp = nextLevelXp(character.level, levelXpTable);
  const hasExperience = ownXp !== null || lastShare !== null || (partyXp !== null && (partyXp.view.total > 0 || partyXp.view.notCounted.length > 0));
  const experience =
    newPage && hasExperience
      ? (onClose: () => void) => <ExperienceSheet xp={ownXp} nextXp={nextXp} partyXp={partyXp} lastShare={lastShare} onClose={onClose} />
      : undefined;
  const level = useLevelNotice({
    db,
    user,
    character,
    setting,
    xpTable: levelXpTable,
    weekSeconds: lightView.units.week ?? null,
    active: tab === 'player' || onScene,
    readKey: onScene ? `scene:${sceneLevelVersion}:${readAgain}` : `${levelVersion}:${readAgain}`,
    fieldDefs,
    experience,
  });
  const readNotices = usePlayersNotices({
    db,
    user,
    campaignId: campaign.id,
    playerId: view ? (character.ownerUserId ?? user.id) : user.id,
    active: noticing,
    stored: onStore ? storeTime : undefined,
    names: storeTime?.names,
    vote: playersVote.result,
    level: level.tile,
    units: lightView.units,
  });
  const sceneNotices = onPage ? { ...readNotices, open: [], closed: [...readNotices.open, ...readNotices.closed] } : readNotices;
  // The pictures shown to the player's group (#1673): the same player's.
  const scenePictures = usePlayersPictures({ db, user, campaignId: campaign.id, playerId: view ? (character.ownerUserId ?? user.id) : user.id, active: onScene });
  const [notificationsAt, setNotificationsAt] = useState<NotificationsAt>(null);
  // The Player tab, its Notices sheet open.
  const openPlayerNotices = () => {
    setLogOpen(false);
    setTab('player');
    setNoticesOpen(true);
  };

  // The new Player tab's banner: the list where something stands in it, else the tab's own Notices sheet.
  const pageBanner = sceneNotices.closed.length > 0 ? { count: sceneNotices.closed.length + otherNotices, onOpen: () => setNotificationsAt('menu') } : { count: noticesCount, onOpen: openPlayerNotices };

  // The character's statuses (M5 step 9): symbols beside the name, each with its details; + Status for its player.
  const statuses = useStatusBook(db, user, campaign.id, onStore ? 0 : logVersion, onStore ? storeTime : undefined, true);
  // A status that ends on its own (pp-16, 64-C3): one toast, with no Undo, on any tab.
  // pp-17: and an effect "Which ward ends?" ended, for the wearer's player (the GM, who chose it, has the choice's toast).
  useStatusEndToast(db, statuses.book, character, { replaced: !isGm(user, campaign.id) });
  // Party XP given out (LU4, story 32): the player's quiet "+77 XP", on any tab; not on the GM's view of a character.
  useXpGivenToast(isGm(user, campaign.id) ? null : character.id);
  // The derived casting status (B25) joins the Statuses row as a ring (plan m5b-creation-retest-3 F).
  // On the Player and Magic tabs its sheet is the store's too (P4): until that read is in, it waits. On the Scene and
  // the Pack it is the screen's character (from the store's host, P3d), which carries what the check reads (P3f).
  const storedCasting = useMemo(() => {
    if (storeLines === undefined) return undefined;
    if (!storeLines || !play) return null;
    if (!onTab) return { lines: storeLines, play, sheet: character };
    if (tabFailed) return { lines: storeLines, play, sheet: null };
    return playerTab ? { lines: storeLines, play, sheet: playerTab.sheets.get(character.id) ?? null } : null;
  }, [storeLines, play, onTab, tabFailed, playerTab, character]);
  // Movement's coin (FB-11), watched: drawn again when the Pack tab's slice answers, though nothing reads it here.
  const slicePurse = usePackSlicePurse(db, onTab ? user.id : null, campaign.id, character.id);
  // The hosted sheet's reads from the store (P4): its own parts and the Scene's; a refused read is the sheet's error.
  const storedSheet = useMemo((): StoredSheet | null | undefined => {
    if (!onTab || tab !== 'player') return undefined;
    const retry = () => {
      tabRetry();
      storeRetry();
    };
    if (tabFailed) return { sheet: null, fields: [], companies: [], changes: [], play: readPlay(null), lines: [], treasureSwitch: null, retry };
    if (!playerTab || !shared || !storePlay) return null;
    return {
      sheet: playerTab.sheets.get(character.id) ?? null,
      fields: playerTab.fields,
      companies: playerTab.companies,
      changes: playerTab.changes(character.id),
      play: storePlay,
      lines: shared.inventory?.lines ?? [],
      treasureSwitch: playerTab.treasure.get(character.id) ?? null,
      // Their coin for Movement's load (FB-11): the Pack tab's slice, watched with no read of its own.
      purse: slicePurse,
      retry,
    };
  }, [onTab, tab, tabFailed, playerTab, shared, storePlay, character.id, tabRetry, storeRetry, slicePurse]);
  // At hand's reads from the store (P4): the Scene's lines and carriers, the tab's switches. The Pack tab's (P5): the
  // Scene's lines, carriers, what is new, the clock and the GMs, the Pack's switches and coin; the screen's character as
  // the equip checks' sheet (as the casting status's, P3f).
  const storedPack = useMemo((): StoredPack | null | undefined => {
    if (onPack) {
      const retry = () => {
        packRetry();
        storeRetry();
      };
      if (packFailed) return { lines: [], carriers: [], treasure: new Map(), equip: { play: readPlay(null), sheet: null }, retry, failed: true };
      if (!packTab || !shared || !storeTime || !storePlay) return null;
      return {
        lines: shared.inventory?.lines ?? [],
        carriers: shared.carriers,
        treasure: packTab.treasure,
        equip: { play: storePlay, sheet: character },
        retry,
        pack: {
          purses: packTab.purses,
          stashCoins: packTab.stashCoins,
          finds,
          findsSeen,
          stash: { now: storeTime.scene.clock?.seconds ?? 0, gmUserIds: gmUserIdsOf(shared.finds(character.id).members) },
        },
      };
    }
    if (!onTab || tab !== 'player') return undefined;
    if (tabFailed) return { lines: [], carriers: [], treasure: new Map(), equip: { play: readPlay(null), sheet: null }, retry: tabRetry, failed: true };
    if (!playerTab || !shared || !storePlay) return null;
    return {
      lines: shared.inventory?.lines ?? [],
      carriers: shared.carriers,
      treasure: playerTab.treasure,
      equip: { play: storePlay, sheet: playerTab.sheets.get(character.id) ?? null },
      retry: storeRetry,
    };
  }, [onTab, tab, tabFailed, playerTab, shared, storePlay, character, storeRetry, tabRetry, onPack, packFailed, packTab, storeTime, finds, findsSeen, packRetry]);
  const casting = useCastingStatus(db, user.id, character.campaignId, character.id, onStore ? 0 : logVersion, storedCasting);

  // The single top row: the campaign's sigil and name back to Your campaigns; the ⋯ holds the campaign's items
  // (Your characters, Full character sheet, Company, Setting rules), the same on every screen in the campaign (N17).
  // On a phone the campaign's name sits beside ≡, which opens the drawer, and Log is a tab (slice E).
  // Beside ≡ the character's name on Player, "<name>’s pack" on Pack, the campaign's on Scene (Design on #549, mockup 17).
  // On Player, in two columns, the bar reads the name, "the" kindred and the title (dec-13 C2, frame P1).
  const topRow = (playerTitle: string, sections?: ReactNode) => {
    // On the Scene the bar's Notices holds what was put away there (#1689; 97-P23), beside the Player tab's own; with
    // only those, it goes to them, as on every other tab. A phone's Scene has it beside ≡, and no name (97-Q4).
    const sceneRow = onScene && !companyOpen;
    const closed = sceneNotices.closed.length;
    const notices = onPage ? (
      <NoticesButton {...pageBanner} />
    ) : sceneRow && (closed > 0 || otherNotices === 0) ? (
      <NoticesButton count={closed + otherNotices} countWord="waiting" onOpen={() => setNotificationsAt('menu')} />
    ) : (
      <NoticesButton count={sceneRow ? otherNotices : noticesCount} onOpen={openPlayerNotices} />
    );
    const scene = companyOpen ? undefined : tab === 'scene' ? sceneHeader : onPage ? (tab === 'pack' ? packHeader : pageHeader) : undefined;
    const title = tab === 'scene' ? (phone && !sceneRow ? undefined : '') : tab === 'pack' ? `${possessive(character.name)} pack` : playerTitle;
    // A tablet and a PC at the campaign's top level (mpd-1, mpd-2; frames 89-D1, 89-D3): the Menu bar. ≡ opens the
    // drawer, its Sections the tabs, then Log; Notices beside ≡; the name, the kindred and the title in the middle on
    // every tab, so the bar never changes between them; Messages at the right. A sub-screen keeps its own (mpd-6).
    if (bar && sections && !stashScreen) {
      // Notices beside ≡ (mpd-3). In the GM's view (page 32) its way back in words, "‹ Players", comes first (the
      // driver's ruling on #1168, citing mpd-6); Notices stays, as the view's notices hold the player-only actions
      // the GM is told about (pg32-6).
      const start = view ? (
        <>
          <button type="button" className="button-quiet top-row__back" onClick={onBack}>
            ‹ {view.back ?? 'Players'}
          </button>
          {notices}
        </>
      ) : (
        notices
      );
      return <TopRow onBack={view ? (onYourCampaigns ?? onBack) : onBack} named={Boolean(view)} drawer={heading ? heading.name : campaign.name} title={playerTitle} catchingUp={pill} menuBar={{ sections, notices: start, urgent }} scene={scene} alerts={alerts} />;
    }
    // On the stash's screen (K11, PK4): the bar reads "Party Stash"; its way back, in words, returns to the pack:
    // "‹ Wren’s pack", on a phone too, in ≡'s place (fx3-8, frame 77-F1); in the GM's view too (ff-10), before its bar.
    if (stashScreen) {
      return <TopRow back={`${possessive(character.name)} pack`} worded onBack={() => setStashOpen(false)} menuLabel="Character options" drawer={campaign.name} title="Party Stash" logTab standard catchingUp={pill} />;
    }
    // The GM's view (page 32, M3c, M3j): "‹ Players" at the left (in ≡'s place on a phone), the same title, and the
    // GM's own Log, ✉ and Reference; the band sits under the row (its host's BelowTopRowProvider).
    if (view) return <TopRow back={view.back ?? 'Players'} named onBack={onBack} menuLabel="Character options" title={scene ? character.name : (title ?? '')} logTab standard scene={scene} />;
    // Creation's standard (plan m5b-players-screens-standard A1): the title centred, ⋯ a sheet; the same bar on every tab
    // so it never jumps between them.
    // The phone's top row (and a phone on its side): the "!" before ✉, no Notices there (notices-for-the-gm, The phone).
    return <TopRow campaign={{ db, campaign, heading }} onBack={onBack} menuLabel="Character options" drawer={campaign.name} title={title} logTab standard catchingUp={pill} {...(scene ? { scene, phoneRow: { notices, urgent } } : { actions: urgent })} alerts={alerts} />;
  };
  // The figure the hit points box shows, as it moves (a tap counts at once, before the burst is sent): one copy, kept
  // here and handed to the box (PlayerVitals), so the head's Down ring follows it (pss-7).
  const hpShown = useShownHp(character);

  // The light ring's pop-up (lsc-b1): opened by the tile's ring or the "!"'s Light another, on every tab and on
  // the Company page, in the Player tab's form wherever it opens (91-R1 to 91-R4; 91-RP on a phone). One element for
  // both returns, so the "!" tapped on the Company page opens it there too. Drawn only while open: the form's wrapper is
  // no part of the screen's grid. The character's figures are worked out once, above the early returns, for the pop-up's
  // casts and the tabs alike.
  const figures = characterFigures(setting, character, fieldDefs);
  const lightPopUp = !lightView.ring?.open ? null : play && setting ? (
    <LightRingWithCasts
      db={db}
      user={user}
      spells={{ setting, figures, character, play, onChanged: () => playChanged(), lightUnits: lightView.units }}
      view={lightView}
    />
  ) : (
    <LightPopUp view={lightView} />
  );
  const lightRing = lightPopUp && (
    <SheetScope.Provider value>
      {/* Asked from the Scene (#1692), it is that page's sheet, in that page's faces. */}
      {lightView.ring?.from === 'scene' ? (
        <BookFacesScope.Provider value>
          <ScenePopUpScope.Provider value>{lightPopUp}</ScenePopUpScope.Provider>
        </BookFacesScope.Provider>
      ) : (
        <TabPopUps>{lightPopUp}</TabPopUps>
      )}
    </SheetScope.Provider>
  );

  // pst-5, pst-11: nothing that named the campaign stays (the title, the head and its avatar, the tabs).
  // Silent here: the host shows it, and moves the focus, when the Scene's read (read with the same tick) is refused too,
  // so the line is announced once (pst-11).
  if (gone) return <CampaignGone onGo={onBack} announce={false} />;

  if (companyOpen) {
    return (
      <section className="player">
        {topRow(character.name)}
        <CompanyPage db={db} user={user} campaign={campaign} character={character} onDone={onCompanyDone} />
        {lightRing}
      </section>
    );
  }

  // The Magic tab (mp-20, mm-2; dec-8 B): for a character with spells. Should they go (a level lost), Player shows.
  const magic = !!setting && !!play && hasSpells(figures, play, character.level);
  const current: Tab = tab === 'magic' && !magic ? 'player' : tab;
  // The picked trait-list entries' powers with uses (07 entries[].abilities, G-213; retest 4 T9): Traits rows with dots.
  // The same reading as the full sheet's foot (`powersWithUses`).
  const traitPowers: LimitedAbility[] = setting
    ? powersWithUses(
        pickedTraitAbilities(
          traitSteps(fieldDefs, traitListsOf(setting.all), { layout: layoutHints(setting.all), raceId: idsOfRef(setting.all, 'race', character.raceRef), choices: campaignChoices(setting) }),
          character.fields && typeof character.fields === 'object' && !Array.isArray(character.fields) ? (character.fields as Record<string, unknown>) : {},
          new Set(limitedAbilities(figures.klass, figures.race, character.level).map((a) => a.name)),
        ),
      )
    : [];
  // The carried items' powers with uses (RC-10, #988; 84-I1): a row with Use and a pin star in Abilities and traits, and
  // At hand once pinned. Only the holder's lines are read, so only the holder (and the GM) sees them.
  const itemPowers = itemPowersOf(held, character.level);
  // The pack's names and notation, everyone's skills first (sr-2).
  const skills = skillsOf(figures.filled, figures.klass, figures.notes, setting?.rulesSets ?? [], { race: figures.race, raceRef: figures.chanceRaceRef, bests: figures.bests, typed: figures.typed });
  // The attack figure in the campaign's AC style (A4, bq3-13), with the sheet's breakdown (sr-8).
  const attackField = combatFields(fieldDefs).attack;
  const typedFields = character.fields && typeof character.fields === 'object' && !Array.isArray(character.fields) ? (character.fields as Record<string, unknown>) : {};
  const typedAttack = attackField ? typedFields[attackField.key] : undefined;
  const attack = attackFigures({
    filled: figures.filled,
    direction: figures.acDirectionStated,
    rulesSets: setting?.rulesSets ?? [],
    chosenStyle: setting ? acStyleOf(setting) : null,
    fieldLabel: attackField ? shortLabel(attackField.label) : null,
    typed: typeof typedAttack === 'string' || typeof typedAttack === 'number' ? String(typedAttack) : null,
    shortName: (k) => figures.abilityName(k).short,
    klassName: figures.className,
    level: character.level,
    styleOption: setting ? attackStyleOption(setting) : null,
  });
  // At hand's weapon figures and what the activity buttons need (moved to player/playerFigures.ts, dec-13 C1).
  const { weaponLine, weaponParts, weaponRolls: weaponRollsOf, actorFacts } = playerFigures({ setting, character, figures, targetLabel: attack.label, damageReason, skills, carried });
  const sourceOf = (kind: string, ref: string | null, page: string) => {
    const entry = ref ? entryByRef(setting?.all, kind, ref) : undefined;
    const pack = entry && setting?.packs.find((p) => p.packId === entry.packId);
    return packAndPage(pack?.shortName ?? '', page, pack?.sourceTitles) || null;
  };
  // The head's words (dec-13 C2, ps-3, ps-5): the name, "the" kindred, the title. For race-as-class the kindred is the
  // one the class names (ruled 2026-10-29). The class and level are the level block's (C3). Without a class, the card
  // line the GM's fields make, as before. In two columns the bar reads them all (frame P1); in one, the bar keeps the
  // name and the head's first line gives the rest (frame P2).
  const title = titleOf(figures);
  const kindred = kindredAndTitle(figures.shownRace, title);
  const cardWords = figures.className ? '' : cardLine(fieldDefs, character.fields, character.level, traitLookup(traitListsOf(setting?.all ?? [])));
  // The bar carries the name, the kindred and the title on a tablet and a PC (mpd-4): there the head holds the portrait
  // and the statuses only, so no line at all, not even a card line. The phone keeps its line.
  const headLine = bar ? '' : kindred || cardWords;
  // The HP at which the rules set marks a character Down (07 `death.at`): the vitals' toast and the head's ring (pss-7).
  const downAt = downAtOf(setting?.rulesSets ?? []);
  // In the GM's view the Scene is its player's (C15f, pg32-5): whose group, requests and Rest it shows.
  const scenePlayer = view ? (character.ownerUserId ?? user.id) : undefined;
  // Whose chances stand over a rule in their Adventure (97-P35, #1691): these figures, so the Player tab's own.
  const ownCharacter: OwnCharacter = {
    id: character.id,
    name: character.name,
    initials: circleInitials([character]).get(character.id) ?? '?',
    portraitAssetId: character.portraitAssetId,
    figures: { level: character.level, classRef: character.classRef, raceRef: figures.chanceRaceRef, klass: figures.klass, race: figures.race, filled: figures.filled, typed: figures.typed, bests: figures.bests },
    abilityName: (key) => figures.abilityName(key).long,
  };
  // The drawer's Sections (mpd-2; frame 89-D2): the tabs, the open one marked, the Pack's count in its words.
  const sections = <DrawerSections tabs={playerTabs(magic, packNew)} current={current} onSelect={select} />;
  const top = topRow(bar || (wide && current === 'player') ? nameKindredTitle(character.name, figures.shownRace, title) : character.name, sections);
  // No answer (pst-4): the Error line tops a tab that shows its last content; a Scene or a Pack with nothing read yet
  // shows the line alone (D2), and the Player tab's own first-open error says the same words (C11, online).
  const noContent = (tab === 'scene' && !storeValue) || (tab === 'pack' && !(packTab && shared));
  const lineAlone = noAnswer && current !== 'player' && current !== 'magic' && noContent;
  // The tabs drawn so far (SB-5): a Scene or a Pack showing the Error line alone (D2) is not drawn until it shows.
  const showing = current === 'player' || current === 'magic' || !lineAlone ? current : null;
  if (showing && !drawn.has(showing)) setDrawn(new Set([...drawn, showing]));
  const lineOnTop = noAnswer && !lineAlone && !(current === 'player' && !opened);
  const noAnswerLine = <PlayerStateLine state={{ kind: 'no-answer', onTryAgain: retryReads }} />;
  // The tab's Error line: the store's (pst-4), or the Player tab's own first-open error with Try again (dec-13 C11). The
  // store's read got no answer, online: page 71's words (pst-4); so does the setting rules' read that failed online (P8
  // #731 ⚑3). Offline, or another read outside the store, as built ("Check your connection"). On a landscape tablet
  // the line stands across the content's full width, over both columns, on every tab that shows it (#807; frames 71-D1
  // to D3 draw the Player tab). In one column each stays where it was: the store's above the Retired banner, the Player
  // tab's own under it and the GM's flag.
  const readLine = (lineOnTop || lineAlone) && noAnswerLine;
  const openLine = current === 'player' && failed && (
    <PlayerStateLine state={{ kind: (settingRead === 'failed' ? online : noAnswer) ? 'no-answer' : 'failed', onTryAgain: tryAgain }} />
  );

  // The right column's list, Abilities and traits (row P3; page 28): the pinned ones first, in the player's order, then
  // the unpinned traits with uses. Nothing pinned joins At hand any more (euf-3).
  const traitsProps = play && {
    db,
    user,
    character,
    figures,
    play,
    onChanged: () => playChanged(),
    source: (from: 'class' | 'race', page: string) => (from === 'class' ? sourceOf('class', character.classRef, page) : sourceOf('race', character.raceRef, page)),
    packOf: (from: 'class' | 'race') => entryByRef(setting?.all, from, from === 'class' ? character.classRef : character.raceRef)?.packId ?? null,
    tables: setting?.all ?? [],
    more: [...traitPowers, ...itemPowers],
  };

  // Turning, where the class has it, is an act with its own button (ptb-24): the new page's left.
  const turning = newPage && setting ? turningFor(setting, figures, character.level) : null;
  const pinsRow = play && { db, user, character, play, onChanged: () => playChanged(), withUses: traitsWithUses(figures, character.level, traitPowers).map((a) => a.name), onRefused: (words: string) => toastMove({ text: words, error: true }) };
  const sheetPins = pinsRow ? sheetPinsOf(pinsRow) : undefined;

  // The head (dec-13 C2, ps-5): in one column it tops the left; on a landscape tablet it heads the band above both
  // columns, the notices box opposite it (la-12, 79-11).
  // What each built part is given, the same on today's page and on the new one (`PlayerPage`).
  const headProps: PlayerPageData['head'] = { db, user, character, book: statuses.book, onStatusesChanged: statuses.reload, casting, onPortraitSaved: sheetChanged, onOpenLog: () => select('log'), hp: hpShown[0], downAt };
  const head = (
      <PlayerHead
        {...headProps}
        line={headLine}
        fixed={bar}
        // In one column the head keeps its layout (the rings on their own row); the box sits under its line on an
        // upright tablet, and on a phone under the hit points (72-P1, finding 17), so the head holds none there.
        // On a phone the box has its own row under the head (72-P1, finding 17). On a tablet and a PC no box: the bar's
        // Notices, and the one-tap strip beside the rings (mpd-3, mpd-8).
        notices={bar || wide ? undefined : phone ? null : <div className="player-head__notices" ref={setNoticesSlot} />}
        strip={bar ? <div className="player-head__strip" ref={setStripPlace} /> : undefined}
      />
  );

  const vitalsProps: PlayerPageData['vitals'] = {
    db,
    user,
    character,
    fieldDefs,
    figures,
    attack,
    worn,
    acOverride: play?.acOverride ?? null,
    downAt,
    hpShown,
    // The clock as the status book keeps it (read again as it moves): bonus hit points past their end go (pp-33).
    ...(statuses.book && statuses.book !== 'error' ? { clockNow: statuses.book.now } : {}),
    ...(onHpChange ? { onSaved: onHpChange } : {}),
    onMaxSaved: sheetChanged,
    onAcSaved: () => playChanged(),
    units: lightView.units,
  };
  const atHandProps: ComponentProps<typeof PlayerAtHand> = {
    db,
    user,
    campaign,
    carrierId: character.id,
    light: lightView,
    onChanged: onDataChange,
    weaponLine,
    weaponBreakdown: weaponParts,
    weaponRolls: weaponRollsOf,
    spells: play && setting ? { setting, figures, character, play, onChanged: () => playChanged(), lightUnits: lightView.units } : null,
    itemPowers,
    onRead: onPackRead,
    stored: storedPack,
  };
  const sheetProps: PlayerPageData['sheet'] = {
    db,
    user,
    characterId: character.id,
    campaignId: character.campaignId,
    refreshKey: sheetRefresh,
    // Off the store (`storedSheet` undefined: off the store, or Magic left open for a character with no spells) the
    // sheet reads none of the store's slices, so its save asks for them as the sheet beside Magic does.
    onSaved: storedSheet === undefined ? asideSaved : onSheetSaved,
    onPhase: setSheetPhase,
    noticesOpen: { open: noticesOpen, setOpen: setNoticesOpen },
    traits: traitsProps ? (pinnable) => <PlayerTraits {...traitsProps} pinnable={pinnable} /> : undefined,
    pins: sheetPins,
    stored: storedSheet,
    partyXp,
    lastShare,
    // The GM's view of a player has no "!": "No light" stays in the box there (review ⚑ 6). The level notice (LU9) stays
    // in the box on both.
    notices: [...(view && noLight ? [noLightNotice(noLight)] : []), ...(level.notice ? [level.notice] : [])],
  };

  // The right column (dec-13 C1, ps-2): the sheet's scores, saves (beside only), movement and load; the traits with
  // uses; the sheet's skills and languages; then the rest of the sheet's rows, on a phone too (tfr-5).
  const rightColumn = (
    <>
      {/* Beside, the find card first (l4-5, 51-2 A), over Scores; the notices box is the band's (la-12, 79-11). */}
      {wide && tabCard}
      {/* Scores, Saves (beside), Movement and load as tiles (la-11, 79-9 E); the first level with hit points. */}
      <PlayerSheetTiles place={setTopSlot} />
      <div className="player__slot" ref={setTraitsSlot} />
      <div className="player__slot" ref={setMoreSlot} />
    </>
  );

  // The new pages' header: the Scene's own, in each page's places (99-P1, 100-P1).
  const headerData = { db, campaignId: campaign.id, stored: onStore ? (storeTime?.scene ?? null) : undefined, setting, units: lightView.units, settings: lightView.settings, inMore: view && phone ? pageBanner : null };

  return (
    <SpendSheetHost value={spendSheet.open}>
    <section className={wide ? (tab === 'scene' || current === 'magic' || (newPage && current === 'player') || (newPack && current === 'pack') ? 'player player--wide player--solo' : current === 'player' ? 'player player--wide player--play' : current === 'pack' ? 'player player--wide player--pack' : 'player player--wide') : 'player'}>
      {/* The new Pack tab's ⋯ holds Messages itself. */}
      <DrawerMessages.Provider value={onPage && tab === 'player' && own && messaging ? <MessagesItem /> : null}>{top}</DrawerMessages.Provider>
      {/* The phone's tab bar (and a phone on its side's tab row); a tablet and a PC change tab from the drawer (mpd-1, mpd-2). */}
      {/* Log is a tab on a phone on its side too: its bar has no Log since the Scene's header (#1670). */}
      {!bar && <SectionNav label="Main" tabs={phoneTabs(waiting, magic, packNew)} current={current} onSelect={select} />}
      {logOpen && (
        <LogSheet
          // The phone's Log is one of its tabs: the card heads it as it heads the others (K18c).
          above={findCard}
          onClose={() => {
            setLogOpen(false);
            logOpener.current?.focus({ preventScroll: true });
          }}
        />
      )}
      {/* Every pop-up on Player and Pack is a Sheet (plan m5b-players-screens-standard A4); Scene keeps its own until
          the sweep. */}
      <SheetScope.Provider value={tab !== 'scene'}>
      {/* In the tab's own form: a Sheet on Player and Pack, the Scene's pop-up on Scene. */}
      {spendSheet.sheet}
      {lightRing}
      {/* The Scene's notices (#1689): the menu under the bar's Notices, what a row or a tile opens, and a blocked tap's
          words, in the Player tab's form wherever they open, as the light ring. */}
      {noticing && (
        <SheetScope.Provider value>
          <ScenePopUpScope.Provider value>
          <TabPopUps>
            <NotificationsPopUps view={sceneNotices} at={notificationsAt} setAt={setNotificationsAt} others={otherNotices} onOthers={openPlayerNotices} {...(onPage ? { othersTitle: 'More notices' } : {})} />
            {level.popUp}
            {sceneNotices.sheet}
            {scenePictures.sheet}
          </TabPopUps>
          </ScenePopUpScope.Provider>
        </SheetScope.Provider>
      )}
      {wide && (readLine || openLine) && (
        <div className="player__error-top">
          {readLine}
          {openLine}
        </div>
      )}
      {/* The head band across both columns (la-12, 79-11): the head at the left, the notices box opposite. Hidden with
          the columns until the first open (C11). The GM's flag is its first row, across both, above the name (#329;
          56-4's third pair). */}
      {/* Kept drawn with the Player tab (SB-5), outside its pane: its own kept part, as the right column is. */}
      {wide && !newPage && drawn.has('player') && (
        <KeptTab shown={current === 'player'} className="player__band">
          {view?.flag && <div className="player__flag">{view.flag}</div>}
          <div className="player__opened" hidden={!opened}>
            <TabPopUps>{head}</TabPopUps>
          </div>
        </KeptTab>
      )}
      <div
        className={current === 'player' ? 'player__pane player__pane--play' : 'player__pane'}
      >
        {/* The pill's sentence on a phone, the page's first line (pst-12); on a tablet it opens under the pill. */}
        {phone && sayShown && <CatchingUpSay />}
        {!wide && readLine}
        <RetiredBanner db={db} user={user} campaign={campaign} />
        {/* Each tab stays drawn after its first draw, hidden while another shows (SB-5). */}
        {drawn.has('player') && (
          // A turn while hidden lets its kept draw go (#1187): its slots move to the band and the right column, or back.
          <KeptTab shown={current === 'player'} drawAgainOn={wide}>
          {/* The GM's flag tops the sheet in his view only (#329; 56-4's third pair); on a landscape tablet, the band's. */}
          {(!wide || newPage) && view?.flag}
          {/* The left column (dec-13 C1, ps-2): the head, hit points, armour class and attack, At hand (the weapon in
              hand first), the level block, Details. In one column (a phone, a portrait tablet) the saves sit directly
              under hit points and armour class (ps-2a), and the right column follows. No party list here (ps-4). */}
          {/* The screen's one loading state, or its one error with Try again (dec-13 C11; on a landscape tablet the
              error tops the tab, above). */}
          {opening && <PlayerStateLine state={{ kind: 'opening' }} />}
          {!wide && openLine}
          {/* Every part stays mounted, so its read runs, and hidden until the first open. */}
          <div className="player__opened" hidden={!opened}>
          {/* In one column the find card stands above the head, even with a long name (l4-4, 51-1 A). */}
          {(!wide || newPage) && tabCard}
          {/* Offline on the device's stored copy of the rules (ruled 2026-11-07, ⚑ 4 B). */}
          {setting?.asOf && <PlayerStateLine state={{ kind: 'offline', asOf: setting.asOf }} />}
          {newPage && (
            <TabPopUps>
              <PlayerPage
                wide={wide}
                phone={phone}
                data={{
                  header: { ...headerData, header: pageHeader },
                  map: { db, campaignId: campaign.id, characterId: character.id, scene: storeValue },
                  head: headProps,
                  down: { setting, onCharacterChanged: sheetChanged },
                  vitals: vitalsProps,
                  left: { ...atHandProps, abilities: traitsProps },
                  level: { name: character.name, xp: ownXp, nextXp, waiting: level.waiting, experience },
                  right: {
                    db,
                    user,
                    campaignId: campaign.id,
                    character,
                    pins: play?.pins ?? [],
                    acts: [...traitsWithUses(figures, character.level, [...traitPowers, ...itemPowers]), ...(turning ? [{ name: turning.name, ownAct: true as const }] : [])],
                    setting,
                    star: (kind, key, name) => play && <EntryPinStar db={db} user={user} character={character} kind={kind} pinKey={key} name={name} pins={play.pins} noRow={noPlayRow(play)} onChanged={() => playChanged()} named />,
                    magic,
                    onOpenMagic: () => select('magic'),
                    gm: isGm(user, campaign.id),
                    asPlayer: !!view,
                    onCoinChanged: sheetChanged,
                  },
                  sheet: { ...sheetProps, usesOnPage: play ? (of) => <BookUses db={db} user={user} character={character} play={play} onChanged={() => playChanged()} {...of} /> : undefined, itemPowers, ...(noticesInBar ? { noticesBar: noticesInBar } : {}) },
                  readAgain,
                  onOpenScene: goToScene,
                  onOpenPack: () => select('pack'),
                  popUps: noticing ? null : level.popUp,
                  own,
                }}
              />
            </TabPopUps>
          )}
          {!newPage && <TabPopUps>
            {/* On a landscape tablet the head is the band's, across both columns (la-12, 79-11). */}
            {!wide && head}
            {/* On a phone the notices box comes right after the head (la-12, 79-11 phone): name and statuses, Notices,
                then the tiles. */}
            {!wide && phone && <div className="player__notices player__notices--phone" ref={setNoticesSlot} />}
            <PlayerVitals {...vitalsProps} />
            {!wide && <PlayerSheetTiles place={setSavesSlot} />}
            {/* The weapon in hand across, then the light and the level side by side (la-5, 79-11); At hand under them. */}
            <PlayerTiles inHand={setInHandPlace} light={setLightPlace} level={setLevelSlot} />
            <PlayerAtHand key={`at-hand-${readAgain}`} {...atHandProps} apart={{ inHand: inHandPlace, light: lightPlace }} />
            <div className="player__slot" ref={setDetailsSlot} />
            {!wide && rightColumn}
            <PlayerSheetParts
              key={`sheet-${readAgain}`}
              {...sheetProps}
              beside={wide}
              slots={{ saves: savesSlot, level: levelSlot, details: detailsSlot, top: topSlot, traits: traitsSlot, more: moreSlot, notices: noticesSlot, ...(noticesInBar ? { noticesBar: noticesInBar } : {}) }}
            />
            {level.popUp}
          </TabPopUps>}
          </div>
          </KeptTab>
        )}
        {drawn.has('magic') && (
          <KeptTab shown={current === 'magic'}>
            {/* The find card above the tab's own content (FD1c B); the tab takes the whole width (84-A1, RC-6). */}
            {tabCard}
            {setting && play && <MagicTab db={db} user={user} character={character} setting={setting} figures={figures} play={play} onChanged={() => playChanged()} lightUnits={lightView.units} light={lightView} />}
          </KeptTab>
        )}
        {drawn.has('scene') && (
          <KeptTab shown={current === 'scene' && !lineAlone}>
            <ScenePopUpScope.Provider value>
            {/* The players' live table view (B18, M5 gate): the time band, the prompt slot (a request, a message from the
                GM: the silent card, B3; No light; the weather), the marching order (their own group's after a split), then
                the place; then its few recent log lines. In the GM's view (C15f, pg32-5; M3i) it is the player's Scene:
                their group, their requests, their rest. */}
            <SceneHeaderProvider header={sceneHeader}>
            <PlayersVoteContext.Provider value={onScene ? playersVote : null}>
              <PlayersTimerContext.Provider value={onScene ? playersTimer : null}>
                <PlayersPicturesContext.Provider value={onScene ? scenePictures.view : null}>
                  <PlayersNoticesContext.Provider value={onScene ? sceneNotices : null}>
                    <OwnCharacterContext.Provider value={ownCharacter}>
                      <SceneTime
                        db={db}
                        user={user}
                        campaign={campaign}
                        player={scenePlayer}
                        onOpenPack={openPackAtNew}
                        tableView={{
                          prompts: [
                            <PlayerRequests key="requests" db={db} user={user} campaign={campaign} setting={setting} player={scenePlayer} />,
                            <MessageCard key="message" />,
                            <Darkness key="dark" db={db} campaignId={character.campaignId} characterId={character.id} setting={setting} light={lightView} refresh={onStore ? 0 : logVersion} stored={storedDark} />,
                          ],
                          light: lightView,
                          body: (dark) => <PartyGroups db={db} user={user} campaign={campaign} dark={dark} actor={actorFacts} player={scenePlayer} errorLine={noAnswer} openTab={(marcher) => (marcher.id === character.id ? () => setTab('player') : null)} menuPlace={sceneHeader.slots.menu} light={lightView} />,
                        }}
                      />
                    </OwnCharacterContext.Provider>
                  </PlayersNoticesContext.Provider>
                </PlayersPicturesContext.Provider>
              </PlayersTimerContext.Provider>
            </PlayersVoteContext.Provider>
            </SceneHeaderProvider>
            {/* In the GM's view of a player's Scene, no Recently lines: they would be his own log (⚑ 52, ruled 2026-11-24).
                The view of his own character keeps them, as his own Scene does. */}
            {!view?.player && <LogView db={db} user={user} campaignId={character.campaignId} recent={RECENT_LINES} />}
            </ScenePopUpScope.Provider>
          </KeptTab>
        )}
        {drawn.has('pack') && (
          <KeptTab shown={current === 'pack' && !lineAlone}>
          {newPack ? (
            <>
              <PlayerPageHeader data={{ ...headerData, header: packHeader }} />
              {/* The find card stands above the page, as on the other tabs. */}
              {tabCard}
              <PackPage
                db={db}
                user={user}
                campaign={campaign}
                carrierId={character.id}
                stored={storedPack}
                light={lightView}
                onPlayer={() => select('player')}
                stashOpen={stashOpen}
                onStash={setStashOpen}
                finds={finds?.entries ?? []}
                toNew={packToNew}
                onToNew={() => setPackToNew(false)}
                {...(onDataChange ? { onChanged: onDataChange } : {})}
                weaponLine={weaponLine}
                weaponRolls={weaponRollsOf}
              />
            </>
          ) : (
          <PackScreen
            db={db}
            user={user}
            campaign={campaign}
            carrierId={character.id}
            light={lightView}
            inBar
            stashOpen={stashOpen}
            onStash={setStashOpen}
            onChanged={onDataChange}
            toNew={packToNew}
            onToNew={() => setPackToNew(false)}
            side={wide ? packSide : null}
            weaponLine={weaponLine}
            weaponBreakdown={weaponParts}
            weaponRolls={weaponRollsOf}
            stored={storedPack}
            player={scenePlayer}
          />
          )}
          </KeptTab>
        )}
      </div>
      {/* The right column, for reference (dec-13 C1, ps-2); its pop-ups are Sheets too. */}
      {wide && !newPage && drawn.has('player') && (
        <KeptTab shown={current === 'player'} className="player__aside player__right">
          {/* Hidden with the left until the first open (C11). */}
          <div className="player__opened" hidden={!opened}>
            <TabPopUps>{rightColumn}</TabPopUps>
          </div>
        </KeptTab>
      )}
      </SheetScope.Provider>
      {wide && drawn.has('pack') && !newPack && <div className="player__aside" hidden={tab !== 'pack'} ref={setPackSide} />}
    </section>
    </SpendSheetHost>
  );
}
