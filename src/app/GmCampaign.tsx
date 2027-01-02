import { RulesForCampaign } from './RulesForCampaign.tsx';
import { companiesOn } from '../core/companies.ts';
import { countWaiting, PlayersWaitingSource, WaitingForYou } from './WaitingForYou.tsx';
import { AT_RISK_TITLE, RELOAD_WORDS, useHeldReload } from './AppUpdate.tsx';
import { APP_KEY } from './waitingPopUpState.ts';
import { GmNoticesDoor, GmUrgentDoor, WaitingPopUps } from './WaitingPopUps.tsx';
import { SheetChangeCard, type WaitingChange } from './SheetChangeCards.tsx';
import { loadSheetChanges, type SheetChange } from '../modules/characters/sheetChanges.ts';
import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { useBlockedSheet } from '../ui/BlockedSheet.tsx';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import {
  characterLabel,
  loadGmCharacters,
  loadPlayers,
  loadPreparedIds,
  loadWaitingInvites,
  whoseIs,
  type GmCharacter,
  type Player,
  type PlayerCharacter,
  type WaitingInvite,
} from '../core/gmCampaign.ts';
import type { Db } from '../core/supabase.ts';
import { restoreCharacter, reviewCharacter } from '../modules/characters/commands.ts';
import { languageList, languageText } from '../modules/characters/creationGuide.ts';
import { changeCreation } from './creationRecord.ts';
import { exceptionsOf, withoutException } from './creationReview.ts';
import { creationShown, patronWordsIn } from './patronGarb.ts';
import { patronFirstForGm, patronNeededIn, patronSaidFor } from '../modules/characters/patrons.ts';
import { alignmentNamesOf } from '../modules/characters/whoTheyAre.ts';
import { loadFieldDefinitions, type FieldDefinition } from '../modules/characters/fields.ts';
import { CampaignHeading, EditCampaignDialog, useCampaignHeading } from './CampaignHeading.tsx';
import type { OpenCampaign } from './Campaigns.tsx';
import { CharacterSheet } from './CharacterSheet.tsx';
import { CompaniesEditor } from './CompaniesEditor.tsx';
import { GmNotesList } from './GmNotes.tsx';
import { WhosePack } from './packPage/WhosePack.tsx';
import { Portrait } from './Portrait.tsx';
import { RemoveCharacter } from './RemoveCharacter.tsx';
import { RemovePlayer } from './RemovePlayer.tsx';
import { GiveCharacter } from './GiveCharacter.tsx';
import { RetireCampaign, RetiredBanner, RetiredRailMark } from './Retired.tsx';
import { SettingRules } from './SettingRules.tsx';
import { registry } from './services.ts';
import { BelowTopRowProvider, TopRow } from './TopRow.tsx';
import { CampaignMenuProvider, DrawerSections, type CampaignMenu } from './shellMenu.tsx';
import './GmCampaign.css';
import { useInPopUp } from './inPopUp.ts';
import './GmPlayersPage.css';
import { NewInvite, OpenInvites, shortDate } from './PlayersInvites.tsx';
import { LogSheet, useLogVersion, useVersionOf } from './campaignLog.tsx';
import { useGmSettings } from './gmSettings.tsx';
import { useMedia, usePhone, useWide } from './useWide.ts';
import { noteTab, tabRestored, tabToRestore } from './placeOnReload.ts';
import { gmPhoneTabs, gmTabs, waitingTotal, type GmWaiting } from './navTabs.ts';
import { MenuItem, MenuItems, MoreMenu } from '../ui/MoreMenu.tsx';
import { SectionNav } from '../ui/SectionNav.tsx';
import { SectionHeading } from '../ui/SectionHeading.tsx';
import { LimitStepper } from '../ui/LimitStepper.tsx';
import { SmallName } from '../ui/SmallName.tsx';
import { BookFaces } from '../ui/BookFaces.tsx';
import { ButtonGroup } from '../ui/ButtonGroup.tsx';
import { Icon } from '../ui/icons.tsx';
import { loadCampaignSetting } from './campaignSetting.ts';
import { useFieldsFromPacks } from './packFields.ts';
import { settledChoices, type CampaignSetting } from '../modules/library/settingInPlay.ts';
import { printedSheetOf } from './printedCharacter.ts';
import { PrintSheet } from './PrintSheet.tsx';
import { traitListsOf } from '../modules/characters/traitLists.ts';
import { loadInventory, type InventoryLine } from '../modules/inventory/inventory.ts';
import { pickedSpellListName, reviewDetails } from './reviewDetails.ts';
import { campaignChoices } from './weaponSetup.ts';
import { penaltyWords, proficiencyFor, weaponSkillsOf } from '../modules/characters/weaponSkills.ts';
import { coinsOf } from '../modules/characters/startingGear.ts';
import { addTypedToHomebrew, typedOnCharacter } from './homebrewAdds.ts';
import { CastingStatus } from './EquipWarning.tsx';
import { ReviewScreen } from '../ui/organisms.tsx';
import { Chip, StackedButton, Switch } from '../ui/parts.tsx';
import { GmException } from './GmException.tsx';
import { creationAcOf, creationMagicOf } from './reviewMagic.ts';
import { reviewSections } from './reviewSections.ts';
import { abilityNames } from '../modules/characters/creation.ts';
import { NoticeToast, useToast } from '../ui/ToastHost.tsx';
import { tappedButton, useRefusal } from '../ui/refusal.tsx';
import { SkeletonRows } from '../ui/parts.tsx';
import { ViewBand } from '../ui/ViewBand.tsx';
import { loadCharacter, type MyCharacter } from '../core/myCharacters.ts';
import { fieldsInPlay, fieldsOffFor } from '../modules/library/optionGate.ts';
import { attackNamed } from './attackNamed.ts';
import { characterFigures } from './fromSetting.ts';
import { kindredGives, runesHeld } from './listLevelGroup.ts';
import { hasSpells } from './MagicTab.tsx';
import type { PlayerTab } from './navTabs.ts';
import { PlayerScreen } from './PlayerScreen.tsx';
import { PlayerViewContext, type PlayerView, type WaitingTarget } from './playerView.ts';
import { PartyGroups } from './PartyGroups.tsx';
import { ScenePopUpScope } from '../ui/Dialog.tsx';
import { SceneCardProvider } from './sceneCard.tsx';
import { useWayToScene } from './arrivalEnd.tsx';
import { SceneMoveProvider } from './sceneMove.tsx';
import { Exploration } from './Exploration.tsx';
import { GmScenePageProvider } from './gmScenePageNow.tsx';
import { CardHost, SceneWaitingProvider, useWaitingPopUps, useWaitingSource, useWaitingState, WithoutWaiting, type SceneStub, type WaitingSourceItem } from './sceneWaiting.tsx';
import { SceneTime } from './SceneTime.tsx';
import { PlayerPageHeader, type HeaderData } from './playerPage/PlayerPageHeader.tsx';
import { QuietGuard, TabGuard } from './TabGuard.tsx';
import { SceneHeaderProvider, useSceneHeaderHost } from './sceneHeader.tsx';
import { GmNoticesProvider } from './gmNotices.tsx';
import { GmTimers } from './gmTimers.tsx';
import { GmAddedNotes } from './GmAddedNotes.tsx';
import { GmStoredCoins } from './GmStoredCoins.tsx';
import { GmSceneInnNotices } from './InnNotices.tsx';
import { GmServiceAskNotices } from './GmServiceAskNotices.tsx';
import { GmShopAskNotices } from './GmShopAskNotices.tsx';
import { GmSwitchNotes } from './GmSwitchNotes.tsx';
import { foldParts, HeaderFoldAlerts, HeaderFoldProvider, useHeaderFold } from './headerFold.tsx';
import { useIdleFold } from './idleFold.ts';
import { useGmSceneStates } from './gmSceneStates.tsx';
import { CatchingUpSay, PlayerStateLine } from './player/PlayerStates.tsx';
import { BookType } from '../ui/creation.tsx';
import { possessive } from '../core/nameWords.ts';
import { campaignUnits } from '../modules/expedition/play.ts';
import { entryByRef } from '../modules/library/stack.ts';
import { SwitchedOffLines, useSwitchedOffFlags, type SwitchedOffFlags } from './SwitchedOffFlag.tsx';

/** A tab of the GM's view as the player (page 32): what a row's View sheet, Pack, Magic or Scene opens. */
type ViewTab = Exclude<PlayerTab, 'log'>;

/** A window this short and under 1024 px wide (and not a phone) is a phone on its side: no Menu bar there (#1168). */
const SHORT = '(max-height: 500px)';

// The GM's Campaign screen: Players and characters, Companies, the Party stash, Setting rules (character fields) and
// the Log. More sections arrive later.
/**
 * The app menu inside a campaign, for the GM: the campaign's own items, then GM notes (scene-build SB6; #1677), whose
 * list opens over whichever screen the menu was opened from.
 */
function GmMenu({ db, user, campaignId, gm, children, ...menu }: { db: Db; user: CurrentUser; campaignId: string; children: ReactNode } & CampaignMenu) {
  const [notes, setNotes] = useState(false);
  return (
    <CampaignMenuProvider
      {...menu}
      gm={
        <>
          {gm}
          <MenuItem icon="quill-ink" onClick={() => setNotes(true)}>
            GM notes
          </MenuItem>
        </>
      }
    >
      {children}
      {notes && <GmNotesList db={db} user={user} campaignId={campaignId} onClose={() => setNotes(false)} />}
    </CampaignMenuProvider>
  );
}

export function GmCampaign({
  db,
  user,
  campaign,
  startInviting = false,
  onBack,
  onRetiredChange,
}: {
  db: Db;
  user: CurrentUser;
  campaign: OpenCampaign;
  /** Just made: opens on Players with "Invite a player" open, not on the Scene (#2374). */
  startInviting?: boolean;
  onBack: () => void;
  /** After retiring or bringing back the campaign: when it was retired, or null. */
  onRetiredChange?: (retiredAt: string | null) => void;
}) {
  const retired = !!campaign.retiredAt;
  const [invites, setInvites] = useState<WaitingInvite[] | null | 'error'>(null);
  const [players, setPlayers] = useState<Player[] | null | 'error'>(null);
  // The GM's own characters (the lead's ruling on #768): after the players' rows, "Yours".
  const [gmCharacters, setGmCharacters] = useState<GmCharacter[]>([]);
  // Whether the last read of them worked: until it does, the view can't tell a character has gone.
  const [gmRead, setGmRead] = useState(false);
  const [version, setVersion] = useState(0);
  // An undo from the log reloads this in place.
  const logVersion = useLogVersion();
  // "Companies: On / Off" (ruled 2026-10-24): off hides the Companies section (nothing is deleted).
  // The setting: its classes, so a row offers Magic only to a character with a Magic tab (tfg-2, pg32-1).
  const [setting, setSetting] = useState<CampaignSetting | null>(null);
  const [settingFailed, setSettingFailed] = useState(false);
  const [settingTries, setSettingTries] = useState(0);
  // Bumped when the GM's flag turns a piece back on (or that is undone): the setting and the flags read again (#329).
  const [flagsVersion, setFlagsVersion] = useState(0);
  const settings = useGmSettings(db, campaign.id, true, flagsVersion)?.value ?? null;
  const withCompanies = settings === null || companiesOn(settings);
  useEffect(() => {
    let current = true;
    // A read that fails keeps the last good one.
    const answer = (found: CampaignSetting | null) => {
      if (!current) return;
      setSettingFailed(found === null);
      if (found) setSetting(found);
    };
    void loadCampaignSetting(db, user.id, campaign.id).then(answer, () => answer(null));
    return () => {
      current = false;
    };
  }, [db, user.id, campaign.id, logVersion, flagsVersion, settingTries]);
  const settingUnread = settingFailed
    ? () => {
        setSettingFailed(false);
        setSettingTries((n) => n + 1);
      }
    : null;
  const [inviting, setInviting] = useState(startInviting);
  // The link shown in the open invite panel: its own row waits until the panel goes (#2378).
  const [shownInvite, setShownInvite] = useState<string | null>(null);
  // The next panel starts with no link, so no row waits for it.
  const closeInvite = () => {
    setInviting(false);
    setShownInvite(null);
  };
  const openInvites = Array.isArray(invites) ? invites.filter((invite) => !(inviting && invite.id === shownInvite)) : [];
  // Setting rules' "Change rules for this campaign" opens the Optional rules group (ruled 2026-10-26).
  const [rulesFocus, setRulesFocus] = useState(0);
  // The ⋯'s Companies: the Players tab, scrolled to its Companies section.
  const [toCompanies, setToCompanies] = useState(0);
  useEffect(() => {
    if (toCompanies > 0) document.getElementById('gm-companies')?.scrollIntoView?.({ block: 'start' });
  }, [toCompanies]);
  const [reviewed, setReviewed] = useState<string | null>(null);
  // The GM's sections, the same on every device (ruled 2026-10-23): Scene · Players · Rules. The campaign opens on
  // Scene, the GM console (ruled 2026-10-29); Players is one tap away. Players' devices are unchanged. One just made
  // opens on Players, where its players are invited (#2374).
  // After a reload into a new version, the section the GM was on (placeOnReload.ts).
  const [section, setSection] = useState<'scene' | 'players' | 'rules'>(
    () => tabToRestore<'scene' | 'players' | 'rules'>(campaign.id, ['scene', 'players', 'rules']) ?? (startInviting ? 'players' : 'scene'),
  );
  useEffect(() => tabRestored(campaign.id), [campaign.id]);
  useEffect(() => noteTab(campaign.id, section), [campaign.id, section]);
  // The phone's tab bar (Design on #549): Scene, Players, Rules and Log, the waiting count a badge on Players; Log opens
  // the full-screen log, closing it comes back here with focus on Log.
  const phone = usePhone();
  const [logOpen, setLogOpen] = useState(false);
  const logOpener = useRef<HTMLElement | null>(null);
  // The Scene's header (scene-build SB2, #1670): the top row leaves its places while Scene is open, and SceneTime fills them.
  const sceneHeader = useSceneHeaderHost();
  const scene = section === 'scene' ? sceneHeader : undefined;
  // What the top row says while the Scene is broken (#2694): the Scene fills it otherwise.
  const faultHeader: HeaderData = { db, campaignId: campaign.id, header: sceneHeader, stored: undefined, setting, units: campaignUnits(settings, setting?.rulesSets ?? []), settings, inMore: null };
  // Players → Party stash, opened like a character's pack.
  const [stashOpen, setStashOpen] = useState(false);
  // Bumped when setting rules add character fields, so the list below shows them.
  const [fieldsVersion, setFieldsVersion] = useState(0);
  // Bumped by the homebrew's "Edit character fields", which opens them in Rules for this campaign (N20).
  const [fieldsFocus, setFieldsFocus] = useState(0);
  // The full sheet: View sheet on a character with no Player tab yet (waiting, sent back, a draft; d5-22).
  const [sheetFor, setSheetFor] = useState<string | null>(null);
  // The GM's view as the player (tfg-1; page 32): a row's View sheet, Pack, Magic or Scene opens it on that tab,
  // and a circle of the Scene's marching order on the Player tab (gms-2); its way back leads `from` where it opened.
  const [viewing, setViewing] = useState<{ id: string; name: string; tab: ViewTab; from: NonNullable<PlayerView['back']> } | null>(null);
  // "Go to Waiting for you" from the view's player-only pop-ups (pg32-5, pg32-6): where it opens, counted so a second
  // tap at the same request opens it again.
  const [waitingAt, setWaitingAt] = useState<{ at: WaitingTarget; n: number } | null>(null);
  // Edit in a row's ⋯ (pg32-1): the same Edit screen the player's Edit opens (⚑ 44, the driver's call).
  const [editFor, setEditFor] = useState<string | null>(null);
  // Give to a player or Remove character chosen in a row's ⋯ (pg32-1): their own sheet and panel, as before.
  const [rowAct, setRowAct] = useState<{ id: string; act: 'give' | 'remove' } | null>(null);
  // Remove player in a row's ⋯ (#2453): its pop-up, over the page.
  const [removing, setRemoving] = useState<Player | null>(null);
  // Print in the ⋯ of a character's row (#1980; Francis, 30 Dec): only where the campaign has a sheet to print on.
  const [printing, setPrinting] = useState<{ character: PlayerCharacter | GmCharacter; player: string | null } | null>(null);
  const prints = useMemo(() => setting !== null && printedSheetOf(setting) !== null, [setting]);
  // Who has a spell prepared: with the class's casting, what gives a Magic tab (tfg-2).
  const [prepared, setPrepared] = useState<ReadonlySet<string>>(new Set());
  // A screen over Players (a sheet, a view, the stash) closes an open "Invite a player", as leaving Players does: the
  // panel goes with its link, so the link's own row has to come back (review of PR 2480, 10).
  const overPlayers = stashOpen || viewing !== null || editFor !== null || sheetFor !== null;
  if (overPlayers && inviting) closeInvite();
  const wide = useWide();
  // A tablet and a PC (mpd-1): the Menu bar, ≡ with the drawer's Sections, in place of the menu column and the tab row.
  // A phone on its side (short and under 1024 px) keeps its tab row at the foot and its heading, as the phone does; asked
  // as two queries, as the Player screen asks them (#1168), so a test's window that reads widths only is never one.
  const sideways = useMedia(SHORT) && !wide;
  const bar = !phone && !sideways;
  // The header folds on Scene as the page scrolls (FB-6, #1372; ff-4, ff-5; 94-3 to 94-6, 94-P2): the phone's row (no
  // Menu bar) shows the strip only.
  // Folding when idle (FB-14, ff-6): the GM's switch in This device, off unless turned on; shown with the Menu bar only,
  // as a phone shows the strip and never the band back (ff-5), so there it would change nothing.
  const [idleFold, setIdleFold] = useIdleFold();
  // The Scene folds its own way (FB-6); everywhere else the top row slides away on a scroll down (#1461, TopRow).
  const sceneFold = section === 'scene' && !stashOpen && !viewing && !sheetFor && !editFor;
  const fold = useHeaderFold(sceneFold, !bar, idleFold);
  const deviceRows = bar ? <Switch label="Fold the header when idle" on={idleFold} onChange={setIdleFold} /> : undefined;
  // The campaign's name and sigil for the Menu bar (mpd-7), read again after a save from its pop-up. Read only with the
  // bar: a phone's `CampaignHeading` reads its own (PR 1182 review, nit).
  const [headingVersion, setHeadingVersion] = useState(0);
  const heading = useCampaignHeading(db, campaign, headingVersion, bar);
  const [renaming, setRenaming] = useState(false);
  // The Scene's items as they were when Scene was last open (nfg-b4): Notices and the "!" keep counting them on Players
  // and Rules, and across a sub-screen (the stash, a player's view), where the provider is not drawn.
  const [sceneStub, setSceneStub] = useState<SceneStub>({ state: 'unknown', items: [] });
  // Waiting for you (2026-10-23; M5 step 12; bq3-8): players' one-offs to approve, requests to answer, bases to pick.
  const [waitingList, setWaitingList] = useState({ oneOffs: 0, bases: 0, requests: 0, asks: 0, read: false });
  // Whether the waiting sheet changes were read (#1257): until they have (and the counts, `waitingList.read`), or after
  // either failed, "nothing waits" is unknown.
  const [changesRead, setChangesRead] = useState(false);
  const waitingItems = waitingList.oneOffs + waitingList.bases + waitingList.requests;
  // Players' sheet changes waiting for the GM (plan m5b-sheet-revised B6): a score or Max HP on an approved character.
  const [sheetChanges, setSheetChanges] = useState<SheetChange[]>([]);
  const [fieldDefs, setFieldDefs] = useState<FieldDefinition[]>([]);
  // Whether the field list has loaded (review of #665, nit 4): until it has, no patron reads as closed, so Approve holds
  // (the Conductor's ruling, 2026-11-13: Approve never skips a check).
  const [fieldsLoaded, setFieldsLoaded] = useState(false);
  const reload = () => setVersion((v) => v + 1);
  // The fields a new or updated pack brings, taken with no step for the GM (#2572).
  useFieldsFromPacks(db, user, campaign, { setting, fields: fieldsLoaded ? fieldDefs : null, settings }, () => {
    reload();
    setFieldsVersion((v) => v + 1);
  });
  // The GM's flag (#329; sp-15, 56-4): the switched-off pieces the characters use, read with a supplement attached.
  const flags = useSwitchedOffFlags(db, campaign.id, setting, version + flagsVersion);
  const flagged = () => setFlagsVersion((n) => n + 1);
  const waiting = Array.isArray(players)
    ? players.flatMap((player) =>
        player.characters.filter((c) => c.approval === 'pending').map((character) => ({ player, character })),
      )
    : [];
  // Each waiting sheet change with its character's and player's names (from the Players list).
  const waitingChanges: WaitingChange[] = Array.isArray(players)
    ? sheetChanges.flatMap((change) => {
        const owner = players.find((p) => p.characters.some((c) => c.id === change.actorId));
        const character = owner?.characters.find((c) => c.id === change.actorId);
        return owner && character ? [{ change, character: character.name, player: owner.name }] : [];
      })
    : [];
  // What lights the Players tab (plan m5b-sheet-revised PR 2): worked out from what waits, whichever tab is open, so the
  // glow goes out when the lists empty and never on a visit.
  const gmWaiting: GmWaiting = {
    toApprove: waiting.length + waitingChanges.length + waitingList.oneOffs,
    toAnswer: waitingList.requests,
    toPick: waitingList.bases,
  };
  // What Notices knows of the players' side (#1257; notices-for-the-gm, "Notices"): their count, and whether every read
  // of it (the players, the waiting counts, the sheet changes) is in; while one loads or after one failed, "nothing
  // waits" is unknown and Notices's pop-up says "Still reading what waits." (review of PR 1262 and its automatic review).
  const playersCount = { total: waitingTotal(gmWaiting), read: Array.isArray(players) && waitingList.read && changesRead, asks: waitingList.asks };
  // The GM's own too: a removed player's archived characters are the GM's (#2453), and can be restored only here.
  const archived: { whose: string; character: PlayerCharacter | GmCharacter }[] = Array.isArray(players)
    ? [
        ...players.flatMap((player) => player.characters.filter((c) => c.archived).map((character) => ({ whose: player.name, character }))),
        ...gmCharacters.filter((c) => c.archived).map((character) => ({ whose: 'Yours', character })),
      ]
    : [];
  const done = (message: string | null) => {
    if (message) setReviewed(message);
    reload();
  };

  /** Whether a character has a Magic tab (tfg-2), as its Player screen decides it (`hasSpells`). */
  const hasMagicTab = (character: PlayerCharacter | GmCharacter) => {
    if (!setting) return false;
    if (prepared.has(character.id)) return true;
    const figures = characterFigures(setting, character, fieldsInPlay(fieldDefs, fieldsOffFor(setting, character)));
    return hasSpells(figures, null, character.level, settledChoices(setting), runesHeld(setting, figures, character), kindredGives(setting, figures, character));
  };

  /** "Remove player" in the ⋯ of each of a player's rows (#2453); not in a retired campaign. */
  const removeItem = (player: Player | null) =>
    player && !retired ? (
      <MenuItem icon="exit-door" onClick={() => setRemoving(player)}>
        Remove player
      </MenuItem>
    ) : null;
  /** The ⋯ of a row with nothing else in it: no character yet, or one that is sent back. */
  const playerMenu = (player: Player | null, name: string) =>
    removeItem(player) && (
      <span className="gm__last-door">
        <MoreMenu label={`More for ${name}`}>
          <MenuItems>{removeItem(player)}</MenuItems>
        </MoreMenu>
      </span>
    );

  /**
   * One character's row on the Players page: a player's ("Sam, joined 12 Oct") or the GM's own ("Yours"). An approved
   * one (page 32, M3a, M3b; pg32-1): View sheet, Pack, Magic (only with a Magic tab) and Scene, each opening the GM's
   * view as the player on that tab, then ⋯ with Edit, Print (#1980), Give to a player, Remove character and, on a player's, Remove player
   * (#2453), ⋯ beside the last door. One with no Player tab yet keeps today's row: View sheet opens the full sheet (d5-22),
   * and Remove… (⚑ 43, not answered), then ⋯ with Remove player.
   */
  const characterRow = (character: PlayerCharacter | GmCharacter, meta: string, everyone: readonly Player[], player: Player | null = null) => {
    const open = character.approval === 'approved' && !character.archived;
    const acting = open && rowAct?.id === character.id ? rowAct.act : null;
    const door = (tab: ViewTab, words: string, label: string) => (
      <button
        type="button"
        className="button-secondary button-secondary--small"
        aria-label={label}
        onClick={() => {
          setWaitingAt(null);
          setViewing({ id: character.id, name: character.name, tab, from: 'Players' });
        }}
      >
        {words}
      </button>
    );
    return (
      <li key={character.id} className="gm__row gm__character-row">
        <Portrait db={db} campaignId={character.campaignId} assetId={character.portraitAssetId} name={character.name} size="small" />
        <span className="gm__row-main">
          {/* "Wren, level 3" over the player's name and when they joined (M3a, M3b; pg32-match): a sent-back one says so. */}
          <span>
            <span className="gm__row-name">{character.approval === 'approved' ? character.name : characterLabel(character)}</span>
            <span className="gm__meta">, level {character.level}</span>
          </span>
          <span className="gm__meta">{meta}</span>
        </span>
        {open ? (
          <span className="gm__character-actions">
            {door('player', 'View sheet', `View ${possessive(character.name)} sheet`)}
            {door('pack', 'Pack', `Open ${possessive(character.name)} pack`)}
            {hasMagicTab(character) && door('magic', 'Magic', `Open ${possessive(character.name)} magic`)}
            {/* At 375 px ⋯ never sits alone on a line: it stays beside the last door (pg32-1). */}
            <span className="gm__last-door">
              {door('scene', 'Scene', `Open ${possessive(character.name)} scene`)}
              <MoreMenu label={`More for ${character.name}`}>
                <MenuItems>
                  <MenuItem icon="quill-ink" onClick={() => setEditFor(character.id)}>
                    Edit
                  </MenuItem>
                  {prints && (
                    <MenuItem icon="print" onClick={() => setPrinting({ character, player: player?.name ?? null })}>
                      Print
                    </MenuItem>
                  )}
                  <MenuItem icon="open-palm" onClick={() => setRowAct({ id: character.id, act: 'give' })}>
                    Give to a player
                  </MenuItem>
                  <MenuItem icon="cancel" onClick={() => setRowAct({ id: character.id, act: 'remove' })}>
                    Remove character
                  </MenuItem>
                  {removeItem(player)}
                </MenuItems>
              </MoreMenu>
            </span>
          </span>
        ) : (
          <span className="gm__character-actions">
            <button type="button" className="button-secondary button-secondary--small" aria-label={`View ${possessive(character.name)} sheet`} onClick={() => setSheetFor(character.id)}>
              View sheet
            </button>
            {character.approval !== 'pending' && <RemoveCharacter db={db} user={user} character={character} campaignName={campaign.name} onDone={done} />}
            {playerMenu(player, character.name)}
          </span>
        )}
        {/* The GM's flag (#329; 56-4): "Uses Ash-kin, off in this campaign", its own row under a dotted rule. */}
        <SwitchedOffLines db={db} user={user} campaign={campaign} characterId={character.id} flags={flags} onChanged={flagged} />
        {acting === 'give' && (
          <GiveCharacter db={db} user={user} character={character} players={everyone} onChanged={reload} onInvite={() => setInviting(true)} open onClose={() => setRowAct(null)} />
        )}
        {acting === 'remove' && (
          <div className="gm__row-panel">
            <RemoveCharacter
              db={db}
              user={user}
              character={character}
              campaignName={campaign.name}
              onDone={(message) => {
                // Put away as Cancel does, so a later Restore doesn't bring the panel back.
                setRowAct(null);
                done(message);
              }}
              open
              onClose={() => setRowAct(null)}
            />
          </div>
        )}
      </li>
    );
  };

  useEffect(() => {
    let current = true;
    void countWaiting(db, campaign.id).then((found) => current && setWaitingList(found));
    return () => {
      current = false;
    };
  }, [db, campaign.id, version, section, logVersion]);

  // The players, their invites and characters, and what waits on a sheet: read again after a line that can change them
  // (`peopleHeard`, #2342), and with the next line while a read of them has failed.
  const peopleLines = useVersionOf('people');
  const [peopleFailed, setPeopleFailed] = useState(false);
  const retryPeople = peopleFailed ? logVersion : 0;
  useEffect(() => {
    let current = true;
    const changes = loadSheetChanges(db, campaign.id, { waiting: true }).then((found) => {
      if (!current) return true;
      setSheetChanges(found ?? []);
      setChangesRead(found !== null);
      return found !== null;
    });
    void loadPreparedIds(db, campaign.id).then((found) => current && setPrepared(found));
    const people = Promise.all([loadWaitingInvites(db, campaign.id), loadPlayers(db, campaign.id), loadFieldDefinitions(db, campaign.id), loadGmCharacters(db, campaign.id)]).then(
      ([foundInvites, foundPlayers, foundFields, foundGm]) => {
        if (!current) return true;
        setInvites(foundInvites ?? 'error');
        setPlayers(foundPlayers ?? 'error');
        setGmCharacters(foundGm ?? []);
        setGmRead(foundGm !== null);
        setFieldDefs(foundFields ?? []);
        setFieldsLoaded(foundFields !== null);
        return [foundInvites, foundPlayers, foundFields, foundGm].every((found) => found !== null);
      },
      () => {
        if (!current) return true;
        setInvites('error');
        setPlayers('error');
        return false;
      },
    );
    void Promise.all([changes, people]).then((read) => current && setPeopleFailed(read.includes(false)));
    return () => {
      current = false;
    };
  }, [db, campaign.id, version, section, peopleLines, retryPeople]);

  // "Go to Waiting for you" at a sheet change (pg32-6): Players at Waiting for approval, where its card is, once it shows.
  const changeAt = waitingAt?.at && 'change' in waitingAt.at ? waitingAt : null;
  const atChange = changeAt !== null && section === 'players' && !viewing && waitingChanges.length > 0;
  // Once landed it never scrolls again (the review of #36); leaving Players (a door, a section) puts it away.
  const landedChange = useRef(0);
  useEffect(() => {
    if (!atChange || !changeAt || landedChange.current === changeAt.n) return;
    landedChange.current = changeAt.n;
    document.getElementById('gm-waiting-approval')?.scrollIntoView?.({ block: 'start' });
  }, [atChange, changeAt]);

  // The GM's campaign items in every ⋯ inside the campaign (N17, ruled 2026-10-28): only what isn't a tab (ruled
  // 2026-10-26): Parties (the drawer's word, mpd-5; the section is headed Parties too), GM notes (`GmMenu`, #1677), then This device. Handouts (M5) joins it when it's built, if it isn't a tab. From a
  // sub-screen (the stash, a pack, a sheet) Companies goes back to Players first.
  const campaignItems = withCompanies && (
    <MenuItem
      icon="company"
      onClick={() => {
        setStashOpen(false);
        setSheetFor(null);
        setViewing(null);
        setEditFor(null);
        setSection('players');
        setToCompanies((n) => n + 1);
      }}
    >
      Parties
    </MenuItem>
  );

  // The Compact time strip (DG2): under the top row on every GM screen but Scene (which has the whole strip), shown
  // only while an expedition is under way. Its "Scene ›" comes back to Scene.
  const onScene = section === 'scene' && !stashOpen && !sheetFor && !editFor;
  // Page 71's pill and Error line on the GM's Scene, from his Scene's slice (ST3a, #1200), as on a player's.
  const sceneStates = useGmSceneStates(db, onScene && !viewing ? user.id : null, campaign.id);
  const toScene = () => {
    setStashOpen(false);
    setSheetFor(null);
    setEditFor(null);
    setViewing(null);
    setSection('scene');
  };
  // End expedition on the arrival in a town, from any tab (#2252): the end is the Scene's.
  useWayToScene(toScene);
  // Outside the provider of what waits, as it always was: its cards stand where it draws them.
  const compactStrip = onScene ? null : (
    // A broken Scene leaves this strip out, and never takes the other sections with it (#2694); each section tries it.
    <QuietGuard key={section}>
    <WithoutWaiting>
    <SceneTime
      db={db}
      user={user}
      campaign={campaign}
      compact
      onOpenScene={toScene}
    />
    </WithoutWaiting>
    </QuietGuard>
  );

  if (stashOpen) {
    return (
      <GmMenu db={db} user={user} campaignId={campaign.id} gm={campaignItems} device={deviceRows}>
      <BelowTopRowProvider below={compactStrip}>
        <section className="gm gm--sub">
          <TopRow back="Players" onBack={() => setStashOpen(false)} />
          {/* The GM's way to the Party stash (2026-10-23): see it, and add loot straight into it. */}
          <WhosePack
            db={db}
            user={user}
            campaign={campaign}
            onChanged={reload}
            onPlayer={(id, name) => {
              setStashOpen(false);
              setViewing({ id, name, tab: 'player', from: 'Players' });
            }}
          />
        </section>
            </BelowTopRowProvider>
    </GmMenu>
    );
  }

  if (viewing) {
    // The GM's view as the player (tfg-1; page 32): the character's Player screen, the band under its top row.
    return (
      <GmMenu db={db} user={user} campaignId={campaign.id} gm={campaignItems} device={deviceRows}>
        <CharacterView
          db={db}
          user={user}
          campaign={campaign}
          characterId={viewing.id}
          name={viewing.name}
          startTab={viewing.tab}
          back={viewing.from}
          fieldDefs={fieldDefs}
          wide={wide}
          bar={bar}
          who={Array.isArray(players) && gmRead ? whoseIs(viewing.id, players, gmCharacters) : null}
          flags={flags}
          onFlagChanged={flagged}
          onBack={() => {
            setViewing(null);
            reload();
          }}
          onYourCampaigns={onBack}
          onGoToWaiting={(at) => {
            setViewing(null);
            setSection('players');
            setWaitingAt((was) => ({ at, n: (was?.n ?? 0) + 1 }));
            reload();
          }}
        />
      </GmMenu>
    );
  }

  if (editFor) {
    // Edit from a row's ⋯ (pg32-1; ⚑ 44, the driver's call): the sheet's form straight away, as the player's Edit on
    // Your characters opens it; Save or Cancel comes back to Players, which shows the change: no toast (table 92-T, a
    // confirmation).
    const back = () => {
      setEditFor(null);
      reload();
    };
    return (
      <GmMenu db={db} user={user} campaignId={campaign.id} gm={campaignItems} device={deviceRows}>
        <BelowTopRowProvider below={compactStrip}>
          <CharacterSheet key={editFor} db={db} user={user} characterId={editFor} backLabel="Players" onBack={back} onEdited={back} />
        </BelowTopRowProvider>
      </GmMenu>
    );
  }

  if (sheetFor) {
    return (
      <GmMenu db={db} user={user} campaignId={campaign.id} gm={campaignItems} device={deviceRows}>
      <BelowTopRowProvider below={compactStrip}>
        <CharacterSheet
          db={db}
          user={user}
          characterId={sheetFor}
          flag={<SwitchedOffLines db={db} user={user} campaign={campaign} characterId={sheetFor} flags={flags} onChanged={flagged} top />}
          backLabel="Players"
          onBack={() => {
            setSheetFor(null);
            reload();
          }}
        />
            </BelowTopRowProvider>
    </GmMenu>
    );
  }

  // Changing section: the tab row's, the phone's tab bar's (with its Log) and the drawer's Sections rows (mpd-2).
  const select = (next: 'scene' | 'players' | 'rules' | 'log') => {
    if (next === 'log') {
      logOpener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      setLogOpen(true);
      return;
    }
    // Leaving Players closes an open "Invite a player" (M4b re-test, 2026-10-26), and puts away where "Go to
    // Waiting for you" was taking it (the review of #36).
    if (next !== section) {
      closeInvite();
      setWaitingAt(null);
    }
    setSection(next);
  };

  // A tablet and a PC (mpd-1, mpd-2, mpd-3, mpd-7; frames 89-D5, 89-D6): ≡ with the drawer's Sections (Players with what
  // waits in its words), then Notices, counting every slow item and opening its pop-up (notices-for-the-gm; 92-2), then
  // a retired campaign's mark; the campaign's name in the middle, its sigil before it, the tap that renames it; the
  // urgent "!" and Messages at the right (92-1). The drawer's Log and Reference are the Menu bar's own (MenuBarStart).
  // Page 71's pill on the GM's Scene (ST3a, #1200), on either top row.
  const pill = section === 'scene' ? sceneStates.pill : undefined;
  // The sections in the standard look: the top row and the phone's tab bar take their typeface too (#2461, #2509).
  const newLook = section === 'players' || section === 'rules';
  const top = bar ? (
    <TopRow
      newLook={newLook}
      onBack={onBack}
      drawer={heading.name}
      menuBar={{
        sections: <DrawerSections tabs={gmTabs(gmWaiting)} current={section} onSelect={select} />,
        notices: <GmNoticesDoor players={playersCount} onScene={section === 'scene'} toScene={() => select('scene')} />,
        urgent: <GmUrgentDoor onScene={section === 'scene'} toScene={() => select('scene')} />,
        mark: <RetiredRailMark db={db} user={user} campaign={campaign} onChanged={onRetiredChange} />,
        ...(heading.sigilAssetId ? { sigil: <Portrait db={db} campaignId={campaign.id} assetId={heading.sigilAssetId} name={heading.name} size="small" /> } : {}),
        ...(retired ? {} : { titleTap: { label: `Rename ${heading.name} and change its sigil`, onOpen: () => setRenaming(true) } }),
      }}
      scene={scene}
      catchingUp={pill}
      fold={foldParts(fold, heading.name)}
      scrollAway={!sceneFold}
    />
  ) : (
    // A phone and a phone on its side (#1336; 92-P5, 92-P5s): ≡, Notices, the name, the "!" and ✉; Reference in the drawer.
    <TopRow
      newLook={newLook}
      back="Your campaigns"
      backShort="Campaigns"
      onBack={onBack}
      drawer={campaign.name}
      logTab
      catchingUp={pill}
      scene={scene}
      fold={foldParts(fold, campaign.name)}
      scrollAway={!sceneFold}
      phoneRow={{
        notices: <GmNoticesDoor players={playersCount} onScene={section === 'scene'} toScene={() => select('scene')} />,
        urgent: <GmUrgentDoor onScene={section === 'scene'} toScene={() => select('scene')} />,
      }}
    />
  );

  return (
    // What waits for the GM, above the top row and every tab (notices-for-the-gm, "The provider"): the players' items
    // and the Waiting for approval cards are fed here, on every tab; the Scene's sources register while Scene is open.
    <SceneWaitingProvider sceneOpen={section === 'scene'} stub={sceneStub} onStub={setSceneStub} playersFed>
    <PlayersWaitingSource db={db} user={user} campaign={campaign} onChanged={reload} />
    {/* "A new version is ready", with Reload: an item in Notices, no toast (table 92-T). */}
    <AppUpdateWaiting />
    <ApprovalWaitingSource
      changes={waitingChanges}
      characters={waiting}
      card={(item) =>
        'change' in item ? (
          <BookType>
            <SheetChangeCard db={db} user={user} waiting={item} onAnswered={reload} />
          </BookType>
        ) : (
          // The GM's approval card in the book's type (cs-47), its buttons both plain (cs-25).
          <BookType>
            <ApprovalRow db={db} user={user} player={item.player} character={item.character} campaignName={campaign.name} fieldDefs={fieldDefs} fieldsLoaded={fieldsLoaded} first={!inviting && item.character.id === waiting[0]?.character.id} onReviewed={done} switchedOff={(onChanged) => <SwitchedOffLines db={db} user={user} campaign={campaign} characterId={item.character.id} flags={flags} onChanged={() => (flagged(), onChanged())} top />} />
          </BookType>
        )
      }
    />
    <WaitingPopUps playersRead={playersCount.read} />
    <HeaderFoldAlerts fold={fold} />
    {/* The drawer's gear opens the campaign's settings, Rules for this campaign (Design on #549). */}
    <GmMenu db={db} user={user} campaignId={campaign.id} gm={campaignItems} device={deviceRows} settings={() => setSection('rules')}>
      <HeaderFoldProvider fold={fold}>
      <SceneHeaderProvider header={sceneHeader}>
      <GmNoticesProvider>
      <GmTimers db={db} user={user} campaignId={campaign.id} active={onScene && !viewing}>
      {/* What a player added, whatever group the Scene shows (#1843). */}
      <GmAddedNotes db={db} user={user} campaignId={campaign.id} active={onScene && !viewing} players={Array.isArray(players) ? players : null} setting={setting} />
      {/* A player who takes out stored coins while a fee is due (#2268). */}
      <GmStoredCoins db={db} user={user} campaignId={campaign.id} active={onScene && !viewing} players={Array.isArray(players) ? players : null} rulesSets={setting?.rulesSets ?? null} />
      {/* A player who asks to play another character, whatever group the Scene shows (#1847). */}
      <GmSwitchNotes db={db} user={user} campaignId={campaign.id} active={onScene && !viewing} players={Array.isArray(players) ? players : null} />
      {/* What a player asks at a town's shop, whatever group the Scene shows (#2261 to #2263). */}
      <GmShopAskNotices db={db} user={user} campaign={campaign} active={onScene && !viewing} setting={setting} unread={settingUnread} />
      {/* What a player asks at a town's services (#2680). */}
      <GmServiceAskNotices db={db} user={user} campaignId={campaign.id} active={onScene && !viewing} setting={setting} unread={settingUnread} />
      {/* A room at an inn or a day of living that waits, whatever group the Scene shows (#2271, #2272, #2275). */}
      <GmSceneInnNotices db={db} user={user} campaignId={campaign.id} active={onScene && !viewing} setting={setting} />
      <BelowTopRowProvider below={compactStrip}>
    <section className={`gm${bar ? ' gm--bar' : ''}${newLook ? ' book-faces' : ''}`}>
      {top}
      {renaming && (
        <EditCampaignDialog
          db={db}
          user={user}
          campaign={campaign}
          heading={heading}
          onClose={() => setRenaming(false)}
          onSaved={() => {
            setRenaming(false);
            // Its heading shows the change: no toast (table 92-T, a confirmation).
            setHeadingVersion((v) => v + 1);
          }}
        />
      )}
      {!bar && (
        // A phone (and a phone on its side): the campaign's heading, the retired banner and the tab bar (Log among
        // its tabs). A tablet and a PC have none of them: the Menu bar holds the name, the mark and the drawer.
        <div className="gm__side">
          {/* The big heading carries the campaign's name and the way into editing it (2026-10-23). Not on the Scene, whose
              header names no campaign (scene-build SB2; #1670; 97-H1). */}
          {section !== 'scene' && <CampaignHeading db={db} user={user} campaign={campaign} editable={!retired} titleClassName="gm__title" />}
          <RetiredBanner db={db} user={user} campaign={campaign} onChanged={onRetiredChange} />
          {/* Players carries a quiet count of what waits for the GM: one-off items and characters to approve. */}
          <SectionNav label="Campaign sections" tabs={phone ? gmPhoneTabs(gmWaiting) : gmTabs(gmWaiting)} current={section} onSelect={select} />
          {logOpen && (
            <LogSheet
              onClose={() => {
                setLogOpen(false);
                logOpener.current?.focus({ preventScroll: true });
              }}
            />
          )}
        </div>
      )}
      <div className="gm__main">
        {/* A fault in a section stays in it (#2694); leaving it lets the fault go. */}
        <TabGuard key={section} header={section === 'scene' ? <PlayerPageHeader data={faultHeader} /> : undefined}>
        {section === 'scene' ? (
          <>
            {/* The pill's sentence on a phone, the page's first line (pst-12); the Error line over the last content (pst-4). */}
            {phone && sceneStates.sayShown && <CatchingUpSay />}
            {sceneStates.noAnswer && <PlayerStateLine state={{ kind: 'no-answer', onTryAgain: sceneStates.retry }} />}
            {/* The GM console's Explore, as far as M5 step 8 goes: the time strip with the reminder card, the
                encounter table and the reminders, the party's groups and marching order, then a few recent log
                lines. */}
            {/* The time strip leads the party's groups: in a wilderness day on a landscape tablet it heads the day
                controls on the left, beside the location view (M5b step 1 follow-up, build order 7). */}
            {/* A Move…'s checks (alsoWhen) go from the travel card to the time strip's card (build order 8). */}
            {/* Move on (5b-0) runs its moves through the time strip's advance; the GM's place page (5b) mounts it, and
                its "Waiting for you" holds the strip's encounter cards (sceneWaiting.tsx). */}
            <ScenePopUpScope.Provider value>
            <SceneCardProvider>
              <SceneMoveProvider>
                <GmScenePageProvider>
                <PartyGroups
                  db={db}
                  user={user}
                  campaign={campaign}
                  lead={<SceneTime db={db} user={user} campaign={campaign} />}
                  // A hireling has no Player tab, and the view has none to show for a character on no one's list (it would
                  // close at once, pg32-7b): their tap keeps the details, with + Status.
                  openTab={(marcher) => {
                    const listed = !Array.isArray(players) || !gmRead || whoseIs(marcher.id, players, gmCharacters) !== 'gone';
                    return marcher.kind === 'pc' && listed ? () => setViewing({ id: marcher.id, name: marcher.name, tab: 'player', from: 'Scene' }) : null;
                  }}
                  onInvite={
                    retired
                      ? undefined
                      : () => {
                          select('players');
                          setInviting(true);
                        }
                  }
                />
                <Exploration db={db} user={user} campaignId={campaign.id} />
                </GmScenePageProvider>
              </SceneMoveProvider>
            </SceneCardProvider>
            </ScenePopUpScope.Provider>
          </>
        ) : section === 'rules' ? (
          <>
            {/* Rules for this campaign comes first in the Rules tab (B15, ruled 2026-10-25). */}
            {/* Character fields are a group inside it (N20, ruled 2026-10-28). */}
            {/* Retire campaign… sits at its foot (lr-8, ruled 2026-11-02; before: the foot of Setting rules). */}
            <RulesForCampaign
              db={db}
              user={user}
              campaign={campaign}
              focus={rulesFocus}
              fieldsVersion={fieldsVersion}
              fieldsFocus={fieldsFocus}
              foot={!retired && onRetiredChange && <RetireCampaign db={db} user={user} campaign={campaign} onRetired={onRetiredChange} />}
            />
            <SettingRules
              db={db}
              user={user}
              campaign={campaign}
              onFieldsChanged={() => setFieldsVersion((v) => v + 1)}
              onChangeOptions={() => setRulesFocus((n) => n + 1)}
              onEditFields={() => setFieldsFocus((n) => n + 1)}
            />
          </>
        ) : (
          <BookFaces>
          <div className="gm-players">
            {/* Players holds what waits for the GM (only when something does, first), players and characters,
                Companies, and the Party stash (2026-10-23). */}
            {waitingItems > 0 && (
              <>
                <WaitingForYou db={db} user={user} campaign={campaign} onChanged={reload} raised />
                <OpenWaitingAt target={waitingAt} onLanded={() => setWaitingAt(null)} />
              </>
            )}
            <div className="gm__section-head">
              <h2 className="gm__section-title">Players and characters</h2>
              {!inviting && !retired && (
                <button type="button" className={waiting.length > 0 ? 'button-secondary' : 'button-primary'} onClick={() => setInviting(true)}>
                  <Icon name="plus" size={20} />
                  Invite a player
                </button>
              )}
            </div>

            {inviting && (
              <NewInvite
                db={db}
                user={user}
                campaign={campaign}
                onMade={(inviteId) => {
                  setShownInvite(inviteId);
                  reload();
                }}
                onDone={() => {
                  closeInvite();
                  reload();
                }}
                onChange={reload}
              />
            )}

            {(invites === 'error' || players === 'error') && (
              <>
                <p className="form-error" role="alert">
                  Couldn't load the players and invites. Check your connection and try again.
                </p>
                <button type="button" className="button-secondary" onClick={reload}>
                  Try again
                </button>
              </>
            )}
            {invites === null && players === null && <p role="status">Opening…</p>}

            <NoticeToast message={reviewed} />
            {/* What lit the Players tab leads it (plan m5b-sheet-revised PR 2, step 10): Waiting for you above, then
                Waiting for approval, before the invites not used yet. */}
            {(waiting.length > 0 || waitingChanges.length > 0) && (
              <WhileCardsHere>
                <SectionHeading level={3} id="gm-waiting-approval">
                  Waiting for approval
                </SectionHeading>
                <div className="gm-players__cards">
                {/* The cards are fed to the provider (ApprovalWaitingSource): drawn here, unless the open Notices takes them. */}
                {waitingChanges.map((w) => (
                  <CardHost key={w.change.id} id={`change:${w.change.id}`} />
                ))}
                {waiting.map(({ character }) => (
                  <CardHost key={character.id} id={`character:${character.id}`} />
                ))}
                </div>
              </WhileCardsHere>
            )}

            {openInvites.length > 0 && (
              <OpenInvites db={db} user={user} campaign={campaign} invites={openInvites} onChange={reload} />
            )}

            {Array.isArray(players) && (
              <>
                <SectionHeading level={3}>Players</SectionHeading>
                {players.length === 0 && (
                  <>
                    <p className="gm__meta">No players yet. Invite someone to get started.</p>
                    <button type="button" className="button-quiet gm__to-scene" onClick={() => select('scene')}>
                      Go to the Scene ›
                    </button>
                  </>
                )}
                {(players.length > 0 || gmCharacters.some((c) => !c.archived)) && (
                  <ul className="gm__list tile-surface">
                    {/* One line per character, naming its player; no player column (ruled 2026-10-26). A player
                        without a character still gets a line, so the GM sees who has joined. */}
                    {players.map((player) => {
                      // A character waiting for approval is not a row: it shows only in Waiting for approval (M3a).
                      const shown = player.characters.filter((c) => !c.archived && c.approval !== 'pending');
                      const joined = `${player.name}, joined ${shortDate(player.joinedAt)}`;
                      if (shown.length === 0)
                        return (
                          <li key={player.userId} className="gm__row gm__character-row">
                            <span className="gm__row-main">
                              <span>
                                <span className="gm__row-name">No character yet</span>
                              </span>
                              <span className="gm__meta">{joined}</span>
                            </span>
                            {!retired && <span className="gm__character-actions">{playerMenu(player, player.name)}</span>}
                          </li>
                        );
                      return shown.map((character) => characterRow(character, joined, players, player));
                    })}
                    {/* The GM's own characters, after the players' rows (the lead's ruling on #768): "Yours". */}
                    {gmCharacters.filter((c) => !c.archived && c.approval !== 'pending').map((character) => characterRow(character, 'Yours', players))}
                  </ul>
                )}
              </>
            )}

            {archived.length > 0 && (
              <>
                <SectionHeading level={3}>Archived characters</SectionHeading>
                <ul className="gm__list tile-surface">
                  {archived.map(({ whose, character }) => (
                    <li key={character.id} className="gm__row gm-players__line">
                      <span className="gm__row-main">
                        <span className="gm__row-name">{character.name}</span>
                        <span className="gm__meta">
                          {whose}, level {character.level}
                        </span>
                      </span>
                      <span className="gm__actions gm-players__uneven">
                        <RestoreButton db={db} user={user} character={character} onDone={done} />
                        <RemoveCharacter db={db} user={user} character={character} campaignName={campaign.name} onDone={done} />
                      </span>
                    </li>
                  ))}
                </ul>
              </>
            )}
            {removing && (
              <RemovePlayer
                db={db}
                user={user}
                campaignId={campaign.id}
                player={removing}
                linkOpen={!Array.isArray(invites) || invites.length > 0}
                onChanged={reload}
                onClose={() => setRemoving(null)}
              />
            )}
            {printing && (
              <PrintSheet db={db} userId={user.id} character={printing.character} {...(printing.player ? { shownTo: printing.player } : {})} onClose={() => setPrinting(null)} />
            )}
            {withCompanies && (
              <div id="gm-companies">
                <CompaniesEditor db={db} user={user} campaign={campaign} />
              </div>
            )}
            {/* "Inventory" (renamed from "Party stash", ruled 2026-10-24): the Party stash first, then Whose pack. */}
            <button type="button" className="gm-players__inventory tile-surface" onClick={() => setStashOpen(true)}>
              Inventory
              <Icon name="chevron" size={24} />
            </button>
          </div>
          </BookFaces>
        )}
        </TabGuard>
      </div>
    </section>
          </BelowTopRowProvider>
      </GmTimers>
      </GmNoticesProvider>
      </SceneHeaderProvider>
      </HeaderFoldProvider>
    </GmMenu>
    </SceneWaitingProvider>
  );
}

type ApprovalItem = WaitingChange | { player: Player; character: PlayerCharacter };

/**
 * The GM's side (notices-for-the-gm, "Toasts (part 2)"): while a version is held, one item in the Notices pop-up, kind
 * "app" ("Scene, app"), with Reload; read on every tab. Draw it inside the GM's waiting provider.
 */
function AppUpdateWaiting() {
  const reload = useHeldReload();
  const items: WaitingSourceItem[] = reload
    ? [
        {
          id: 'app:new-version',
          kind: 'app',
          title: AT_RISK_TITLE,
          actions: [{ id: 'reload', label: RELOAD_WORDS, icon: 'refresh' }],
          onAction: reload,
          card: (
            <section className="waiting-rest" aria-label={AT_RISK_TITLE}>
              <h3 className="waiting-rest__title">{AT_RISK_TITLE}</h3>
              <StackedButton icon="refresh" label={RELOAD_WORDS} variant="secondary" onClick={reload} />
            </section>
          ),
        },
      ]
    : [];
  return <>{useWaitingSource(APP_KEY, items, { inPlace: false })}</>;
}

/** Waiting for approval, heading and cards: hidden while the open Notices holds the cards, so no heading stands alone (#2484). */
function WhileCardsHere({ children }: { children: ReactNode }) {
  return (
    <div className="gm-players__waiting" hidden={useWaitingPopUps()?.popup === 'notices'}>
      {children}
    </div>
  );
}

/**
 * The Players tab's Waiting for approval (each waiting sheet change, each character waiting for approval), fed to the
 * provider as the source `approval` (notices-for-the-gm, "The provider"; nfg-b1): the Players tab draws each card where
 * it always stood, and the open Notices pop-up takes it meanwhile ("Players, ‹name›").
 */
function ApprovalWaitingSource({ changes, characters, card }: { changes: WaitingChange[]; characters: { player: Player; character: PlayerCharacter }[]; card: (item: ApprovalItem) => ReactNode }) {
  const items: WaitingSourceItem[] = [
    ...changes.map((w): WaitingSourceItem => ({ id: `change:${w.change.id}`, kind: 'playerItem', title: `Sheet change waiting: ${w.character}`, player: w.character, actions: [], card: card(w) })),
    ...characters.map((c): WaitingSourceItem => ({ id: `character:${c.character.id}`, kind: 'playerItem', title: `New character waiting: ${c.character.name}`, player: c.character.name, actions: [], card: card(c) })),
  ];
  return <>{useWaitingSource('approval', items, { inPlace: false })}</>;
}

/**
 * "Go to Waiting for you" at a request (pg32-5, pg32-6): inside the panel's provider, opens it at the request once its
 * list holds it, and brings the panel into view; with no request (nothing sent yet), the panel's top.
 */
function OpenWaitingAt({ target, onLanded }: { target: { at: WaitingTarget; n: number } | null; onLanded: () => void }) {
  const panel = useWaitingState();
  const done = useRef(0);
  const id = target?.at && 'request' in target.at ? `request:${target.at.request}` : null;
  const ready = !!panel && !!target && (id === null || panel.items.some((i) => i.id === id));
  useEffect(() => {
    if (!ready || !panel || !target || done.current === target.n || (target.at && 'change' in target.at)) return;
    done.current = target.n;
    if (id) panel.open(id);
    document.querySelector('.gm__main .waiting-card')?.scrollIntoView?.({ block: 'start' });
    onLanded();
  }, [ready, panel, target, id, onLanded]);
  return null;
}

/**
 * The GM's view as the player (page 32, M3c to M3k; tfg-1, pg32-2, pg32-7, pg32-8): the character's own Player screen,
 * hosted here, with the View band under the top row on every tab. Whose view it is comes at once from the Players list
 * (so the band and the top row show while the character reads), and follows it: given to another player while open,
 * the band follows (no toast); removed, a toast and back to Players. A read that fails says so with Try again, and
 * "‹ Players" still goes back.
 */
function CharacterView({
  db,
  user,
  campaign,
  characterId,
  name,
  startTab,
  back,
  fieldDefs,
  wide,
  bar,
  who,
  flags,
  onFlagChanged,
  onBack,
  onYourCampaigns,
  onGoToWaiting,
}: {
  db: Db;
  user: CurrentUser;
  campaign: OpenCampaign;
  characterId: string;
  /** The character's name from its row, until the character has read. */
  name: string;
  startTab: ViewTab;
  /** Where its way back leads ("‹ Players", "‹ Scene"). */
  back: NonNullable<PlayerView['back']>;
  fieldDefs: FieldDefinition[];
  wide: boolean;
  /** A tablet or a PC: the Menu bar, while the sheet loads or can't be read too (mpd-1). */
  bar: boolean;
  /** Whose the character is now, from the Players list (null while it can't tell). */
  who: { player: string | null } | 'gone' | null;
  /** The GM's flag (#329): its line tops the Player tab (56-4's third pair). */
  flags: SwitchedOffFlags | null;
  onFlagChanged: () => void;
  onBack: () => void;
  /** The drawer's Your campaigns in the view's Menu bar (mpd-2): the campaign's own way back. */
  onYourCampaigns: () => void;
  /** "Go to Waiting for you" in a player-only pop-up (pg32-6). */
  onGoToWaiting: (at: WaitingTarget) => void;
}) {
  const logVersion = useLogVersion();
  const show = useToast();
  const [character, setCharacter] = useState<MyCharacter | null | 'error'>(null);
  const [version, setVersion] = useState(0);
  const [sheetRefresh, setSheetRefresh] = useState(0);
  useEffect(() => {
    let current = true;
    // A later read that fails keeps what was read (offline: the tab reads as last loaded, M3k).
    const failed = () => current && setCharacter((was) => (was && was !== 'error' ? was : 'error'));
    void loadCharacter(db, characterId).then((found) => (found ? current && setCharacter(found) : failed()), failed);
    return () => {
      current = false;
    };
  }, [db, characterId, logVersion, version]);
  const shownName = character && character !== 'error' ? character.name : name;

  // Whose view the band names: the Players list's answer, kept while it can't tell. Given away while open (pg32-7a), the
  // band names the new owner: no toast (table 92-T, a result the screen shows).
  const answer = who && who !== 'gone' ? who : null;
  const [owner, setOwner] = useState<{ player: string | null; known: boolean }>({ player: answer?.player ?? null, known: !!answer });
  if (answer && (!owner.known || answer.player !== owner.player)) setOwner({ player: answer.player, known: true });
  const gone = who === 'gone';
  useEffect(() => {
    if (!gone) return;
    // Removed while open (pg32-7b): a toast, and back to Players.
    show({ text: `${shownName} left the campaign.` });
    onBack();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gone]);

  return (
    <PlayerViewContext.Provider
      value={{
        player: owner.player,
        character: shownName,
        back,
        goToWaiting: onGoToWaiting,
        flag: <SwitchedOffLines db={db} user={user} campaign={campaign} characterId={characterId} flags={flags} onChanged={onFlagChanged} top />,
      }}
    >
      <BelowTopRowProvider below={<ViewBand player={owner.player} character={shownName} />}>
        {character && character !== 'error' ? (
          <PlayerScreen
            key={characterId}
            db={db}
            user={user}
            campaign={campaign}
            character={character}
            fieldDefs={fieldDefs}
            startTab={startTab}
            wide={wide}
            sheetRefresh={sheetRefresh}
            onHpChange={() => setSheetRefresh((n) => n + 1)}
            onDataChange={() => {
              setVersion((v) => v + 1);
              setSheetRefresh((n) => n + 1);
            }}
            onSheetSaved={() => setVersion((v) => v + 1)}
            onBack={onBack}
            onYourCampaigns={onYourCampaigns}
          />
        ) : (
          // Loading and couldn't load (M3k): the top row and the band at once, then still bars, or the warning.
          // On the Player and Pack tabs it has their width already (PlayerPage.css), so the bar stands still as the sheet comes.
          <section className={startTab === 'player' || startTab === 'pack' ? 'player player__tab--page' : 'player'}>
            {bar ? (
              // A tablet and a PC: the view's Menu bar as the sheet will draw it, "‹ Players" beside ≡ (PR 1182 review,
              // nit); its Sections come with the sheet.
              <TopRow
                onBack={onYourCampaigns}
                named
                drawer={campaign.name}
                title={shownName}
                menuBar={{
                  sections: null,
                  notices: (
                    <button type="button" className="button-quiet top-row__back" onClick={onBack}>
                      ‹ {back}
                    </button>
                  ),
                }}
              />
            ) : (
              <TopRow back={back} named onBack={onBack} menuLabel="Character options" title={shownName} logTab standard />
            )}
            {character === 'error' ? (
              <div className="gm__view-error">
                <p className="form-error" role="alert">
                  Couldn’t load {possessive(shownName)} sheet.
                </p>
                <button
                  type="button"
                  className="button-secondary"
                  onClick={() => {
                    setCharacter(null);
                    setVersion((v) => v + 1);
                  }}
                >
                  Try again
                </button>
              </div>
            ) : (
              <SkeletonRows rows={5} label={`Opening ${shownName}`} />
            )}
          </section>
        )}
      </BelowTopRowProvider>
    </PlayerViewContext.Provider>
  );
}

function RestoreButton({
  db,
  user,
  character,
  onDone,
}: {
  db: Db;
  user: CurrentUser;
  character: PlayerCharacter | GmCharacter;
  onDone: (message: string) => void;
}) {
  const [busy, setBusy] = useState(false);
  const { tip, failed } = useRefusal();

  async function restore() {
    const button = tappedButton();
    setBusy(true);
    const result = await runCommand(registry, db, user, restoreCharacter, { character });
    setBusy(false);
    if (result.ok) onDone(`${character.name} is back in the campaign${character.ownerType === 'gm' ? '' : ' (not active; their player can make them active)'}.`);
    else failed(result.message, button);
  }

  return (
    <>
      <button
        type="button"
        className="button-secondary button-secondary--small"
        aria-label={`Restore ${character.name}`}
        aria-busy={busy}
        onClick={() => void restore()}
      >
        Restore
      </button>
      {tip}
    </>
  );
}

// One character waiting for the GM: what it is and how it was made (guided creation: class, race, scores with
// what was rolled, starting gear, "Over by" when the shopping went over), then approve it at the level the player
// chose, send it back with a note, or ask for a different level (ruled 2026-10-25; HP is then entered again).
// HP isn't asked at approval (ruled 2026-10-24): it's asked at creation when a sheet layout requires it.
/** What Approve says while the rules it checks against are still loading (the Conductor's ruling, 2026-11-13). */
export const STILL_LOADING = 'Still loading the rules. Try again in a moment.';

function ApprovalRow({
  db,
  user,
  player,
  character,
  campaignName,
  fieldDefs,
  fieldsLoaded,
  first,
  onReviewed,
  switchedOff,
}: {
  db: Db;
  user: CurrentUser;
  player: Player;
  character: PlayerCharacter;
  campaignName: string;
  fieldDefs: FieldDefinition[];
  /** The field list has loaded: Approve holds until it has (nit 4 of #665; the Conductor, 2026-11-13). */
  fieldsLoaded: boolean;
  /** The page's one accent is this card's last button: the first one waiting, while no invite form is open (#2461). */
  first: boolean;
  /** The line the Players tab says (a toast), or null when the screen shows the change itself. */
  onReviewed: (message: string | null) => void;
  /** The rows of the switched-off pieces it uses (#537; 62-6); `onChanged` has the card read the campaign's rules again. */
  switchedOff: (onChanged: () => void) => ReactNode;
}) {
  const [sendingBack, setSendingBack] = useState(false);
  const [removing, setRemoving] = useState(false);
  // In the open Notices pop-up its buttons are plain, as every card's there.
  const inNotices = useInPopUp();
  const main = first && !inNotices;
  const blocked = useBlockedSheet();
  const [askingLevel, setAskingLevel] = useState<number | null>(null);
  const [setting, setSetting] = useState<CampaignSetting | null>(null);
  const [gear, setGear] = useState<InventoryLine[]>([]);
  // Read again after Add to homebrew (cf-6): the entry is then a pick, and the row below it goes.
  const [settingVersion, setSettingVersion] = useState(0);
  useEffect(() => {
    let current = true;
    void Promise.all([loadCampaignSetting(db, user.id, character.campaignId), loadInventory(db, character.campaignId)]).then(([found, inventory]) => {
      if (!current) return;
      setSetting(found);
      setGear(inventory?.lines ?? []);
    });
    return () => {
      current = false;
    };
  }, [db, user.id, character.campaignId, settingVersion]);
  const made = reviewDetails(setting, character, gear);
  // Other… typed at creation (cf-6, ruled 2026-11-02): each with Add to homebrew, the GM's one tap; players never write it.
  const typed = typedOnCharacter(setting, character, fieldDefs);
  const [added, setAdded] = useState<string[]>([]);
  const [adding, setAdding] = useState<string | null>(null);
  async function addToHomebrew(entry: (typeof typed)[number]) {
    if (!setting || adding) return;
    const button = tappedButton();
    setAdding(entry.name);
    const done = await addTypedToHomebrew(db, user, setting, { id: character.campaignId, name: campaignName }, entry);
    setAdding(null);
    if (!done.ok) return failed(done.message, button);
    setAdded((was) => [...was, entry.name]);
    setSettingVersion((v) => v + 1);
  }
  // A6 (ruled 2026-10-25): the same sections as the player's review, read in order; sections ticked last time
  // are still marked when it comes back.
  const sections = reviewSections({
    name: character.name,
    level: character.level,
    hpMax: character.hpMax,
    backstory: character.backstory,
    fields: character.fields,
    fieldDefs: attackNamed(setting, fieldDefs),
    editedFields: character.editedFields,
    // A patron switched off by its option is hidden here, kept on the record (pt-9).
    creation: creationShown(setting, character.creation),
    patronTile: patronWordsIn(setting, character.creation).tile,
    made,
    flagged: character.reviewSections,
    showHidden: true,
    // The exceptions block above has each reason and Allow it / Take it off; the rows only point at them.
    exceptionsAbove: true,
    abilityName: (key) => abilityNames(setting?.rulesSets ?? [], fieldDefs)(key).long,
    traitLists: traitListsOf(setting?.all ?? []),
    coins: coinsOf(setting?.rulesSets ?? []),
    // The list picked from the class's choice, a line Approve confirms (cl-18, a5-6).
    spellList: pickedSpellListName(setting, character),
    armourClass: creationAcOf(setting, character, fieldDefs),
    magic: creationMagicOf(setting, character),
  });
  // The name and the level stand on the card's first line: Who they are goes when it says no more (#2461).
  const shownSections = sections.filter((s) => s.id !== 'who' || s.flagged || s.lines.length > 2);
  // B18: the sections the GM ticks as needing work when sending it back.
  const [ticked, setTicked] = useState<string[]>([]);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const { tip, refuse, failed } = useRefusal();

  // The exceptions first (final drafts D, mockup creation/final/07): each with the pack's reason and Allow it / Take it
  // off. Allow it is the approval itself (Design, 2026-11-07): it settles the exception here, and Approve's log line
  // names what it allowed. Take it off uses the GM's edit (a language only, for now).
  const exceptions = exceptionsOf(creationShown(setting, character.creation));
  // A weapon outside the class carries the setting's penalty once allowed (R3-5): the card says the cost (as-8).
  // Worked out only when a weapon skill is among the exceptions, from the class's proficiency alone (so a class the
  // step offers no weapon still shows the cost; #618 review). The React Compiler memoizes it (a manual useMemo is refused).
  const weaponKlass = exceptions.some((e) => e.step === 'weaponSkills') && setting && character.classRef ? entryByRef(setting.all, 'class', character.classRef) : undefined;
  const weaponProficiency = setting && weaponKlass ? proficiencyFor(setting.rulesSets, weaponKlass.data, campaignChoices(setting)) : null;
  const weaponCost = weaponProficiency ? penaltyWords(weaponProficiency) : '';
  // A weapon skill exception that is a specialisation says so after the weapon's name (Design, 2026-11-10, #618's ⚑ 2).
  const specialised = weaponSkillsOf(character.weaponSkills).filter((pick) => pick.specialised);
  const specialising = (e: (typeof exceptions)[number]) => e.step === 'weaponSkills' && specialised.some((pick) => pick.itemId === e.entryId);
  const [allowed, setAllowed] = useState<string[]>([]);
  const keyOf = (e: (typeof exceptions)[number]) => `${e.step}:${e.entryId}`;
  const unsettled = exceptions.filter((e) => !allowed.includes(keyOf(e)));
  const languagesKey = fieldDefs.find((f) => f.key.toLowerCase() === 'languages')?.key ?? null;
  async function takeOff(e: (typeof exceptions)[number]) {
    if (busy || !languagesKey) return;
    const button = tappedButton();
    setBusy(true);
    // Taken off the record and the languages as saved now, not as this screen loaded them (#2163); gone already, nothing is saved.
    const result = await changeCreation(
      { db, user, character },
      (now) => (exceptionsOf(now).some((other) => keyOf(other) === keyOf(e)) ? withoutException(now, e) : null),
      (fields) => {
        const languages = languageList(fields[languagesKey]);
        return { field: { key: languagesKey, value: languageText(languages.filter((n) => n.toLowerCase() !== e.name.trim().toLowerCase())) } };
      },
    );
    setBusy(false);
    // The exception's row goes and the review shows the language gone: no toast (table 92-T, a result the screen shows).
    if (result.ok) onReviewed(null);
    else failed(result.message, button);
  }

  async function approve() {
    if (busy) return;
    // Never disabled: with an exception still open, Approve says what's left to settle.
    if (unsettled.length > 0) return refuse(`${unsettled.length} ${unsettled.length === 1 ? 'thing' : 'things'} to settle: Allow it or Take it off first.`);
    // Never approved on a check it couldn't make (the Conductor's ruling, 2026-11-13): until the field list and the
    // setting have loaded, the patron check can't tell which patrons are closed, so Approve says so and waits.
    if (!fieldsLoaded || !setting) return refuse(STILL_LOADING);
    // A character that somehow arrived without the patron its class needs is not approved (the lead's ruling, 2026-11-11).
    if (patronNeededIn(setting?.all ?? [], character.classRef, character.creation, alignmentNamesOf(fieldDefs, setting?.rulesSets ?? []))) return refuse(patronFirstForGm(character.name, entryByRef(setting?.all, 'class', character.classRef)?.name ?? '', patronSaidFor(setting.all, character.classRef, setting.rulesSets)));
    const button = tappedButton();
    setBusy(true);
    const result = await runCommand(registry, db, user, reviewCharacter, {
      character,
      decision: 'approved' as const,
      ...(allowed.length > 0 ? { allowed: exceptions.filter((e) => allowed.includes(keyOf(e))).map((e) => e.name) } : {}),
    });
    setBusy(false);
    if (result.ok) onReviewed(`${character.name} approved at level ${character.level}.`);
    else failed(result.message, button);
  }

  async function sendBack(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    const button = tappedButton();
    setBusy(true);
    const result = await runCommand(
      registry,
      db,
      user,
      reviewCharacter,
      askingLevel !== null ? { character, decision: 'level' as const, level: askingLevel, note, sections: ticked } : { character, decision: 'rejected' as const, note, sections: ticked },
    );
    setBusy(false);
    if (result.ok) onReviewed(`Sent back to ${player.name}${note.trim() ? ' with a note' : ''}. They can edit and send it again.`);
    else failed(result.message, button);
  }

  return (
    <div className="gm__approval tile-surface" role="group" aria-label={`New character waiting: ${character.name}`}>
      <div className="gm__approval-heading">
        <Portrait db={db} campaignId={character.campaignId} assetId={character.portraitAssetId} name={character.name} />
        <div className="gm__row-main">
          <p className="gm__row-name">
            {character.name}, level {character.level}
          </p>
          <p className="gm__meta">
            From {player.name}, {made.way}
          </p>
        </div>
      </div>
      {switchedOff(() => setSettingVersion((v) => v + 1))}
      <CastingStatus db={db} userId={user.id} campaignId={character.campaignId} actorId={character.id} />
      {exceptions.map((e) => (
        <GmException
          key={keyOf(e)}
          exception={e}
          settled={allowed.includes(keyOf(e))}
          onAllow={() => setAllowed((was) => [...was, keyOf(e)])}
          {...(e.step === 'languages' && languagesKey ? { takeOff: { busy, onTap: () => void takeOff(e) } } : {})}
          specialising={specialising(e)}
          cost={e.step === 'weaponSkills' ? weaponCost : ''}
        />
      ))}
      <ReviewScreen heading={`${character.name}, as made`} sections={shownSections} rows />
      {(typed.length > 0 || added.length > 0) && (
        <div className="gm__block" role="group" aria-labelledby={`typed-${character.id}`}>
          <p id={`typed-${character.id}`} className="gm__row-name">
            Typed by {player.name}
          </p>
          <p className="gm__meta">Not in the setting rules. Add to homebrew makes it a pick for the next player; it stays on {character.name} either way.</p>
          <ul className="gm__list">
            {typed.map((entry) => (
              <li key={`${entry.kind}:${entry.name}`} className="gm__row">
                <span className="gm__row-main">
                  <span className="gm__row-name">{entry.name}</span>
                  <span className="gm__meta">{entry.kind === 'language' ? 'Language' : entry.kind === 'weapon' ? 'Weapon skill' : `${entry.listName}${entry.note ? `, ${entry.note}` : ''}`}</span>
                </span>
                <button type="button" className="button-secondary" onClick={() => void addToHomebrew(entry)}>
                  {adding === entry.name ? 'Adding…' : 'Add to homebrew'}
                </button>
              </li>
            ))}
            {added.map((name) => (
              <li key={`added:${name}`} className="gm__row">
                <span className="gm__row-main">
                  <span className="gm__row-name">{name}</span>
                  <span className="gm__meta" role="status">
                    In the campaign’s homebrew now
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {sendingBack || askingLevel !== null ? (
        <form className="gm__approval-form" onSubmit={sendBack} noValidate>
          <div className="field" role="group" aria-labelledby={`needs-${character.id}`}>
            <SmallName id={`needs-${character.id}`}>What needs work (optional)</SmallName>
            <div className="gm__ticks">
              {sections.filter((s) => !s.readOnly).map((s) => (
                <Chip key={s.id} pressed={ticked.includes(s.id)} onClick={() => setTicked((was) => (was.includes(s.id) ? was.filter((t) => t !== s.id) : [...was, s.id]))}>
                  {ticked.includes(s.id) && <span aria-hidden="true">✓ </span>}
                  {s.title}
                </Chip>
              ))}
            </div>
          </div>
          {askingLevel !== null && (
            <div className="gm-players__count">
              <span className="gm-players__count-name">Ask for level</span>
              <LimitStepper label="level" value={askingLevel} min={1} max={20} onChange={setAskingLevel} atLeast={{ title: 'Level 1 is the lowest.' }} atMost={{ title: 'Level 20 is the highest.' }} />
            </div>
          )}
          <div className="field">
            <label htmlFor={`note-${character.id}`}>
              <SmallName>Note for {player.name} (optional)</SmallName>
            </label>
            <textarea
              id={`note-${character.id}`}
              className="field__input field__textarea"
              rows={3}
              maxLength={1000}
              value={note}
              onChange={(event) => setNote(event.target.value)}
            />
          </div>
          <ButtonGroup className="gm-players__foot">
            <button
              type="button"
              className="button-secondary"
              aria-busy={busy}
              onClick={() => {
                setSendingBack(false);
                setAskingLevel(null);
              }}
            >
              <Icon name="cancel" size={20} />
              Cancel
            </button>
            <button
              type="submit"
              className={main ? 'button-primary' : 'button-secondary'}
              aria-busy={busy}
              onClick={(event) => {
                if (askingLevel !== character.level) return;
                event.preventDefault();
                blocked.explain('Same level', `${character.name} is already level ${character.level}. Choose a different level to ask for.`, event.currentTarget);
              }}
            >
              <Icon name={askingLevel !== null ? 'edit' : 'anticlockwise-rotation'} size={20} />
              {busy ? 'Sending…' : askingLevel !== null ? `Ask for level ${askingLevel}` : 'Send back'}
            </button>
          </ButtonGroup>
          {blocked.sheet}
        </form>
      ) : removing ? (
        <RemoveCharacter db={db} user={user} character={character} campaignName={campaignName} onDone={onReviewed} open onClose={() => setRemoving(false)} />
      ) : (
        <ButtonGroup className="gm-players__foot">
          <button type="button" className="button-secondary" aria-label={`Delete ${character.name}`} aria-busy={busy} onClick={() => setRemoving(true)}>
            <Icon name="delete" size={20} />
            Delete
          </button>
          <button type="button" className="button-secondary" aria-busy={busy} onClick={() => setAskingLevel(character.level < 20 ? character.level + 1 : character.level - 1)}>
            <Icon name="edit" size={20} />
            Ask for a different level
          </button>
          <button type="button" className="button-secondary" aria-busy={busy} onClick={() => setSendingBack(true)}>
            <Icon name="anticlockwise-rotation" size={20} />
            Send back
          </button>
          <button type="button" className={main ? 'button-primary' : 'button-secondary'} aria-busy={busy} onClick={() => void approve()}>
            <Icon name="check-mark" size={20} />
            {busy ? 'Approving…' : 'Approve'}
          </button>
        </ButtonGroup>
      )}
      {tip}
    </div>
  );
}
