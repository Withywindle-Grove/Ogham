// The Pack tab (docs/05-features.md "Inventory and encumbrance"; 06 Navigation; M4 step 4, ruled 2026-10-23; on
// creation's standard from plan m5b-players-screens-standard C). One carrier's items, grouped by where they're carried
// (A–Z in each group), with the load and its bar first (creation's Gear piece, LoadSummary), the folding groups as
// fold rows, the Party stash as a row that opens its own screen (K11, StashScreen), the items waiting for the GM as a card with the warning sign, and the foot:
// Add item, the screen's one accent button. Tap an item for its sheet: its details and what you can do with it. After
// any action on an item, or adding one, the item closes and the screen goes back to the top (ruled 2026-10-24).
import { useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type ComponentProps, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import type { EncumbranceMode } from '../core/campaignSettings.ts';
import { isGm, runCommand, type ChangeTarget, type CurrentUser } from '../core/commands.ts';
import { undoLatest } from '../core/undo.ts';
import { answeredRow, undoAnswered, whyNotUndone } from './undoWords.ts';
import type { Db } from '../core/supabase.ts';
import type { CharacterPlay } from '../modules/characters/playState.ts';
import { chargesOf, loadHiddenCharges, type HiddenCharges } from '../modules/inventory/charges.ts';
import type { CarriedLoad } from '../modules/inventory/encumbrance.ts';
import { loadTreasureSwitches, nextTreasureSwitch, setCarryingTreasure, type TreasureSwitch } from '../modules/inventory/treasureSwitch.ts';
import {
  carrierKey,
  lineKey,
  loadCarriers,
  loadInventorySettings,
  mayChangeCarrier,
  moveItem,
  pinItem,
  setWeaponMode,
  type InventoryLine,
  type NamedCarrier,
} from '../modules/inventory/inventory.ts';
import { loadInventoryAsShown } from '../modules/expedition/magicItemRows.ts';
import { campaignLoad, readCarried } from '../modules/inventory/carriedReading.ts';
import { loadLimitScores, type LimitScores } from '../modules/inventory/limitScores.ts';
import { atHandAction, atHandLines, countWords, inWeaponBlock, isSeparate, lightCarriesUse, possessive, shownName } from '../modules/inventory/packView.ts';
import { PackAddItem } from './PackAddItem.tsx';
import type { OpenCampaign } from './Campaigns.tsx';
import { forgetCampaignSetting, loadCampaignSetting, useRulesEpoch } from './campaignSetting.ts';
import type { CampaignSetting } from '../modules/library/settingInPlay.ts';
// The Pack's parts, each in its own file so other screens can reuse them (M5 step 3).
import { CarrierItems, newFirst, type WeaponBreakdown, type WeaponLine, type WeaponRolls } from './CarrierItems.tsx';
import { ChargesDialog } from './ChargesDialog.tsx';
import { LoadSummary } from './LoadSummary.tsx';
import { tierWords } from './packHelpers.ts';
import { startsOpen, useFoldOpen, usePackSort } from './packOpen.ts';
import { packTabView } from '../modules/inventory/packTabView.ts';
import { PackTabList, type PackRows } from './PackTabList.tsx';
import { PackTabTiles } from './PackTabTiles.tsx';
import { EquipmentLists, EquipmentRules } from './EquipmentSheets.tsx';
import { PinStar } from '../ui/parts.tsx';
import { Icon } from '../ui/icons.tsx';
import './PackScreen.css';
import './RulesBrowser.css';
import { useLogVersion } from './campaignLog.tsx';
import { useWide } from './useWide.ts';
import { ErrorToast, useToast } from '../ui/ToastHost.tsx';
import { Dialog, SheetScope } from '../ui/Dialog.tsx';
import { useOnline } from '../ui/creation.tsx';
import { useTabRef, useTabShowings, useTabShown, useTabState } from '../ui/tabShown.ts';
import { itemCount } from './packHelpers.ts';
import { CoinLine, PackDress, PackFoot, StashRow, WaitingCard } from './PackParts.tsx';
import { StashScreen } from './StashScreen.tsx';
import { overLimitWords, takeToast } from '../modules/inventory/stashTake.ts';
import { OverLimitScope } from './GiveSheet.tsx';
import { thingCount } from './stashWords.ts';
import { PurseSheet } from './PurseSheet.tsx';
import { useSpendSheet } from './spendSheet.tsx';
import { coinLine, denominationsOf, readCost } from '../modules/inventory/coinWords.ts';
import { purchaseToast } from './purchaseToast.ts';
import { coinKey, loadPurse, loadStashCoin, type Coins } from '../modules/inventory/purse.ts';
import { AtOnce, useTapState, useTapToast } from './tapShown.tsx';
import { useTapGlow } from './tapGlow.ts';
import { useBlockedSheet } from '../ui/BlockedSheet.tsx';
import type { EquipSheet } from './EquipWarning.tsx';
import type { CharacterLightView } from './LightSection.tsx';
import { registry } from './services.ts';
import { usePlayerView, useViewer } from './playerView.ts';
import { asPlayerSees } from '../modules/inventory/playerFace.ts';
import { markFindsSeen, type FindEntry } from '../modules/characters/findsSeen.ts';
import { anchorIn, FINDS_NOT_MARKED, packFindsOf, readPackFinds, type PackFinds } from './packFinds.ts';
import { FindCard } from './FindCard.tsx';
import { entryByRef } from '../modules/library/stack.ts';
import { sayFailed, tappedButton } from '../ui/onScreen.ts';

// Kept here too, for the screens that already import it from the Pack (AddItem, WaitingForYou).
export { homebrewItem } from './packHelpers.ts';

interface Loaded {
  lines: InventoryLine[];
  /** The GM's hidden charge totals (empty for players: the database never sends them). */
  hidden: Map<string, HiddenCharges>;
  carriers: NamedCarrier[];
  setting: CampaignSetting;
  mode: EncumbranceMode;
  /** The campaign's "Charged items can be recharged" (when neither the item nor the setting rules say). */
  rechargeDefault: boolean;
  /** Each character's Carrying treasure switch (eq-3): null follows the pack. */
  treasure: Map<string, TreasureSwitch>;
  /** What is new on this Pack for the character's own player (K20b), read with the lines so the two never disagree; null for anyone else, or when it can't be read. */
  finds: PackFinds | null;
}

/** An entry as the scroll hold tells one card from the next: what it is, and whether it was taken back. */
const findKey = (e: FindEntry) => `${e.kind === 'thing' ? e.lineId : e.purseId}:${e.kind === 'thing' ? e.arrived : JSON.stringify(e.coins)}:${e.takenBack ? 1 : 0}`;

/** At hand's reads from the campaign store (perf P4), and the whole Pack tab's (perf P5): see PackTab's `stored`. */
export interface StoredPack {
  lines: readonly InventoryLine[];
  carriers: readonly NamedCarrier[];
  treasure: ReadonlyMap<string, TreasureSwitch>;
  /** The character's sheet (the Player tab's, or the screen's character, P3f) and play row, for the equip checks. */
  equip: { play: CharacterPlay; sheet: EquipSheet | null };
  /** Reads the store again (after a change made here). */
  retry: () => void;
  /** The store's read was refused, or has not answered yet: the pack's error. */
  failed?: true;
  /** The whole Pack tab only (perf P5, #729): its own parts and what the Scene's read holds for it. Left out on At hand. */
  pack?: StoredPackTab;
}

/** The whole Pack tab's reads from the campaign store (perf P5, #729), beside `StoredPack`'s. */
export interface StoredPackTab {
  /** loadPurse: each character's coin the reader may read. */
  purses: ReadonlyMap<string, Coins>;
  /** loadStashCoin: each stash's coin, by its place. */
  stashCoins: ReadonlyMap<string, Coins>;
  /** What is new on the character's Pack (the Player screen's one read of it, K19b); null when none is read. */
  finds: PackFinds | null;
  /** "Got it" was written: empties the entries at once (the Player screen's, so its count goes too). */
  findsSeen: () => void;
  /** The party stash's screen: the campaign's clock now and its GMs (its history's own read is the log's, pa-9). */
  stash: { now: number; gmUserIds: ReadonlySet<string> };
}

/** No tiny categories (a setting that marks none): only items marked `unencumbering` themselves are tiny. */
const NO_TINY: ReadonlySet<string> = new Set();

const sameCarrier = (line: InventoryLine, carrier: NamedCarrier) =>
  carrier.actorId !== null ? line.actorId === carrier.actorId : line.locationId === carrier.locationId;

/**
 * A part drawn where it stands (`place` undefined), or into a place another part gives (la-5, At hand's `apart`): only
 * once that place exists, so it is never drawn twice.
 */
function placed(place: HTMLElement | null | undefined, node: ReactNode): ReactNode {
  if (place === undefined) return node;
  return place ? createPortal(node, place) : null;
}

/**
 * The Pack tab (and At hand on the Player screen). The tab is drawn in its approved dress (K29, `PackDress`); At hand
 * keeps the Player tab's own book type, which it sits inside.
 */
export function PackScreen(props: ComponentProps<typeof PackTab>) {
  const tab = <PackTab {...props} />;
  // A player's own Pack tab on the campaign store shows a spend, a Take and a put-in at once (perf P7b, `AtOnce`).
  const onStore = props.stored !== undefined;
  const atOnce = useMemo(() => (onStore ? { db: props.db, campaignId: props.campaign.id } : null), [onStore, props.db, props.campaign.id]);
  return props.view === 'atHand' ? (
    tab
  ) : (
    <AtOnce.Provider value={atOnce}>
      <PackDress>{tab}</PackDress>
    </AtOnce.Provider>
  );
}

function PackTab({
  db,
  user,
  campaign,
  carrierId,
  onChanged,
  view = 'pack',
  side = null,
  weaponLine,
  weaponBreakdown,
  weaponRolls,
  light = null,
  litLight = null,
  onRead,
  inBar = false,
  extra = null,
  first = null,
  stashOpen,
  onStash,
  toNew = false,
  onToNew,
  stored,
  apart = null,
  player,
}: {
  /**
   * In the GM's view of a character (pg32-3), the user id of the character's player, passed by the host until the
   * view's context carries it (cs-41, ap5-10): whose characters the stash's screen takes for. Left out elsewhere.
   */
  player?: string;
  /**
   * At hand only (la-5; page 79, 79-11): places outside At hand for the weapon in hand and the light, given by the
   * Player tab, which draws them as tiles above At hand. `inHand` takes the weapon in hand's block; `light` the
   * light's rows with the lit line's sheet (and its row, should it draw one). Each is drawn once its place exists.
   * Left out (the Pack tab, the full sheet), both stay where they are today: the block above At hand, the light in it.
   */
  apart?: { inHand: HTMLElement | null; light: HTMLElement | null } | null;
  /**
   * At hand on a player's own Player tab (perf P4, #728), and the whole Pack tab on a player's own screen (perf P5,
   * #729): the campaign's lines, its carriers and the Carrying treasure switches from the campaign store, and on the
   * Pack tab the coin, what is new and the stash's clock and GMs (`pack`), null until its reads are in; left out
   * everywhere else (the GM's Pack, his view as a player), where the Pack reads its own. The setting rules and the
   * campaign's settings stay outside the store (pa-9) and are read here, once per answer. The hidden charge totals are
   * the GM's alone (their read rule), so a player's store holds none.
   */
  stored?: StoredPack | null;
  /**
   * Open at the new rows (K18c, p45-16: "and N more" on another tab): once what is new is read, the first new row is
   * brought into view, then `onToNew` says it is done.
   */
  toNew?: boolean;
  onToNew?: () => void;
  /**
   * The party stash's own screen is open (K11, pk-4): held by the screen around the Pack where its bar names the stash
   * (the Player screen); left out, the Pack keeps it itself.
   */
  stashOpen?: boolean;
  onStash?: (open: boolean) => void;
  /**
   * At hand on the Player screen (dec-13 C9, ps-9; lt-4, page 35): the light's rows, lit, not lit or burnt out, drawn
   * after At hand's items and before `extra`, with no heading of their own, and the pack line they stand for (null for
   * several lights), whose item row is then left out (each thing shows once). `rows` is given the way to open that
   * line's item sheet (the light's name opens it, frame P1), or null when the line isn't in the pack as loaded. With
   * nothing else at hand, the light alone makes the section. `lit`: the light burns now.
   */
  litLight?: { lineId: string | null; lit: boolean; rows: (onOpenItem: (() => void) | null) => ReactNode } | null;
  /**
   * At hand only (dec-13 C8): rows that join At hand's section (the Player screen's pinned traits), after the items and
   * the light; null or nothing when there are none. The section shows whenever there are items, the light or these.
   */
  extra?: ReactNode;
  /**
   * At hand only (Player sitting piece 2; pg28-2, frame M4g): what comes first inside At hand, before its items: the
   * Player screen's pinned spells' blocks. Null when there are none; with it, the section shows.
   */
  first?: ReactNode;
  /** Told once the pack's read has answered (read or failed): the Player screen's one loading state waits for it (C11). */
  onRead?: (() => void) | undefined;
  /**
   * The screen's bar already shows the title (the Player screen's standard bar, plan A1): the Pack's own heading is then
   * kept for screen readers only, as the Player screen keeps the name's (A+B), so the title isn't drawn twice.
   */
  inBar?: boolean;
  /** The character's light (the Player screen's `useCharacterLight`): a light's Light or Put out on its At hand row. */
  light?: CharacterLightView | null;
  /** At hand (M5 gate C3): a weapon's attack bonus and damage from its item data ("+2, 1d8"), or null. */
  weaponLine?: WeaponLine;
  /** At hand (sq-4): that figure's parts, for the breakdown and the Attack sheet (ah-1). */
  weaponBreakdown?: WeaponBreakdown;
  /** At hand (as-1): a weapon's rolls, for the Attack sheet. */
  weaponRolls?: WeaponRolls;
  db: Db;
  user: CurrentUser;
  campaign: OpenCampaign;
  /** The character whose pack this is, or null for the Party stash (the GM's view from the console). */
  carrierId: string | null;
  /** The whole Pack tab, or only the character's pinned items (At hand, on the Player screen). */
  view?: 'pack' | 'atHand';
  /** On a landscape tablet, the right-hand column: Add item opens there, beside the pack (M4 gate run). */
  side?: HTMLElement | null;
  /** Something was saved (so the log and sheet can refresh). */
  onChanged?: () => void;
}) {
  const [ownLoaded, setLoaded] = useState<Loaded | null | 'error'>(null);
  // Off the store, in a kept tab: the Pack reads again each time its tab shows, and notes which showing its last read
  // answered; the load tier is seeded only from that read, never from the pack kept while hidden (useTabShowings).
  const tabShown = useTabShown();
  const showings = useTabShowings();
  const [readFor, setReadFor] = useState(showings);
  // On the store: its lines, carriers and switches with each of its answers; the setting rules (kept on the device) and
  // the campaign's settings read beside them, on their own path (pa-9). What is new is the whole Pack tab's, never here.
  // The settings are read again with each of the Scene's answers (its lines), which a change of them ticks; the Player
  // tab's own answer (the switches) reads nothing more.
  const storedLines = stored && !stored.failed ? stored.lines : null;
  const [outside, setOutside] = useState<{ setting: CampaignSetting; mode: EncumbranceMode; rechargeDefault: boolean } | 'error' | null>(null);
  // Asked for at the tap, beside the store's reads, not after them (#815): the tab waits for one round, not two. The
  // store's first lines read nothing more (the read out is for them); each later answer, or one after a failed read,
  // reads them again (set while rendering, React's way to adjust state to what changed).
  const onStore = stored !== undefined;
  const [settingsFor, setSettingsFor] = useState<{ lines: readonly InventoryLine[] | null; hadLines: boolean; round: number }>({ lines: storedLines, hadLines: storedLines !== null, round: 0 });
  if (settingsFor.lines !== storedLines) {
    const again = storedLines !== null && (settingsFor.hadLines || outside === 'error');
    setSettingsFor({ lines: storedLines, hadLines: settingsFor.hadLines || storedLines !== null, round: settingsFor.round + (again ? 1 : 0) });
  }
  const settingsRound = settingsFor.round;
  // A forget of the kept rules that lands after the store's answer reads them again too (review of PR 1208, finding 2).
  const rulesEpoch = useRulesEpoch(campaign.id);
  useEffect(() => {
    if (!onStore) return;
    let current = true;
    Promise.all([loadCampaignSetting(db, user.id, campaign.id), loadInventorySettings(db, campaign.id)]).then(
      ([setting, settings]) => {
        if (current) setOutside(setting && settings ? { setting, mode: settings.mode, rechargeDefault: settings.rechargeDefault } : 'error');
      },
      () => current && setOutside('error'),
    );
    return () => {
      current = false;
    };
  }, [db, user.id, campaign.id, onStore, settingsRound, rulesEpoch]);
  const storeLoaded = useMemo((): Loaded | null | 'error' => {
    if (!stored) return null;
    if (stored.failed || outside === 'error') return 'error';
    if (!outside) return null;
    return { lines: [...stored.lines], carriers: [...stored.carriers], ...outside, hidden: new Map(), treasure: new Map(stored.treasure), finds: stored.pack?.finds ?? null };
  }, [stored, outside]);
  // The GM's view as the player shows the player's face of a hidden magic thing (third delta review of PR 1060, finding 3).
  const asPlayer = usePlayerView() !== null;
  const shownLoaded = stored !== undefined ? storeLoaded : ownLoaded;
  const loaded = useMemo(
    () => (asPlayer && shownLoaded && shownLoaded !== 'error' ? { ...shownLoaded, lines: shownLoaded.lines.map(asPlayerSees) } : shownLoaded),
    [asPlayer, shownLoaded],
  );
  const answered = loaded !== null;
  useEffect(() => {
    if (answered) onRead?.();
  }, [answered, onRead]);
  // What a person left open on the tab that is not a pop-up goes when the tab hides (useTabState), as when a tab change
  // unmounted the tab: Add item, the stash's taker, the notes and the error line (the review of PR 906, finding 1).
  const [open, setOpen] = useTabState<string | null>(null);
  // A thing's sheet opened from its container's sheet (LR-7b, #1263; 85-B2): the container's sheet stays under it, and
  // closing the thing's comes back to it. Holds only while `open` is that thing, so any other change of `open` ends it.
  const [openFrom, setOpenFrom] = useTabState<{ container: string; thing: string } | null>(null);
  // Add item's sheet (85-C1), and whether it opened on the make sheet from Make an item (85-A1, 85-D1).
  const [adding, setAdding] = useTabState<NamedCarrier | null>(null);
  const [making, setMaking] = useTabState(false);
  const openAdding = (carrier: NamedCarrier, make = false) => {
    setMaking(make);
    setAdding(carrier);
  };
  // Equipment rules or Equipment lists (85-G1, 85-G2), opened from the tab's button group.
  const [gearSheet, setGearSheet] = useTabState<'rules' | 'lists' | null>(null);
  // The column head chosen (F-021, B3): kept on this device, one choice for every character's pack.
  const [sort, setSort] = usePackSort();
  // How each folding group was left on this device (undefined until toggled here); until then they start as N19
  // says, from what's At hand (below, once the pack is loaded).
  const [gearSaved, setGearOpen] = useFoldOpen('gear');
  // The items waiting for the GM: a card that opens their list as a sheet (plan C).
  const [waitingShown, setWaitingShown] = useState(false);
  // The party stash's own screen (K11): open or not, and whom the player is taking for (PK9b).
  const [ownStash, setOwnStash] = useState(false);
  const stashShown = stashOpen ?? ownStash;
  const setStash = onStash ?? setOwnStash;
  const [takerId, setTakerId] = useTabState<string | null>(carrierId);
  // Bumped by a take or its Undo, so the stash's history is read again (K12).
  const [stashVersion, setStashVersion] = useState(0);
  const online = useOnline();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useTabState<string | null>(null);
  const [toast, setToast] = useTabState<{ text: string; warn: boolean } | null>(null);
  const [note, setNote] = useTabState<string | null>(null);
  // The charges prompt for the GM, popped up when a charged item is first handed out (ruled 2026-10-24).
  const [askCharges, setAskCharges] = useState<InventoryLine | null>(null);
  // The GM's console opens the stash, and can switch to any character's pack (to reveal or set charges).
  const [showing, setShowing] = useTabState<string | null>(carrierId);
  // The coin's sheets (K10), opened from the coin line.
  const [coinOpen, setCoinOpen] = useState(false);
  // Opened from a purchase's toast (K7): Spend with the cost filled in, hosted above the tabs where there is a host, so
  // it opens though the player has gone to another tab with the toast still up (spendSheet.tsx).
  const spendSheet = useSpendSheet(db, user);
  // The character's purse (K9, K15): read for its own player and for the GM; null until read, or when nothing came back.
  const [read, setRead] = useState<{ of: string; coins: Coins } | null>(null);
  const [purseVersion, setPurseVersion] = useState(0);
  // Starts again as the kept tab shows (useTabRef), so a tier changed on another tab shows no "is now" on return, as
  // when a tab change unmounted the Pack, and the next change on the Pack does (the reviews of PR 906's fix rounds).
  const lastTierRef = useTabRef<string | null>(null);
  const show = useToast();
  // A refusal At hand's rows say (an item that is off, no charges left): the pop-up (page 92 part 2, 92-T), not a toast.
  const blocked = useBlockedSheet();
  // The pin star's glow after its tap (92-6): no toast; the star changes and glows once.
  const { glow, glowClass } = useTapGlow();
  // Landscape tablet (ruled 2026-10-24): a list on the left, the load summary (or the chosen pack) on the right,
  // never an empty side; item details open as a centred card.
  const wide = useWide();
  // An undo from the log reloads the pack in place.
  const logVersion = useLogVersion();
  // The GM's view as the player (pg32-3): set inside the view, null outside it.
  const playerView = usePlayerView();
  // Who is looking (cs-41, ap5-10): the equipment sheets' GM reading reads the viewer value.
  const viewer = useViewer(user, campaign.id, player);
  // What is new is read on the whole Pack tab only, never At hand's, the GM's console or the GM's view (⚑ F5's lean).
  const findsOf = view === 'pack' && carrierId !== null && playerView === null ? carrierId : null;

  const load = useCallback(async (): Promise<Loaded | null> => {
    // On the store a change made here reads it again, and its answer comes back through `stored` (below).
    if (stored !== undefined) {
      stored?.retry();
      return null;
    }
    const [inventory, carriers, setting, settings, hidden, treasure, findsRead] = await Promise.all([
      loadInventoryAsShown(db, campaign.id),
      loadCarriers(db, campaign.id),
      loadCampaignSetting(db, user.id, campaign.id),
      loadInventorySettings(db, campaign.id),
      loadHiddenCharges(db, campaign.id),
      loadTreasureSwitches(db, campaign.id),
      // A failed read of what is new is no card, never a failed Pack.
      findsOf ? readPackFinds(db, user, campaign.id, findsOf).catch(() => null) : null,
    ]);
    if (!inventory || !carriers || !setting || !settings) return null;
    let finds: PackFinds | null;
    try {
      finds = findsRead && packFindsOf(findsRead, inventory.lines, setting.rulesSets);
    } catch {
      finds = null;
    }
    return { lines: inventory.lines, carriers, setting, mode: settings.mode, rechargeDefault: settings.rechargeDefault, hidden, treasure: treasure ?? new Map(), finds };
  }, [db, user, campaign.id, findsOf, stored]);

  useEffect(() => {
    if (stored !== undefined) return;
    let current = true;
    load().then(
      (found) => {
        if (!current) return;
        setLoaded(found ?? 'error');
        setReadFor(showings);
      },
      () => {
        if (!current) return;
        setLoaded('error');
        setReadFor(showings);
      },
    );
    return () => {
      current = false;
    };
  }, [load, logVersion, stored, showings]);


  const carriers = loaded && loaded !== 'error' ? loaded.carriers : [];
  const mine = showing === null ? null : (carriers.find((c) => c.actorId === showing) ?? null);
  const stash = carriers.find((c) => c.locationId !== null) ?? null;
  const main = mine ?? stash;
  const linesOf = (carrier: NamedCarrier | null, from = loaded) => (from && from !== 'error' && carrier ? from.lines.filter((l) => sameCarrier(l, carrier)) : []);
  const rules = loaded && loaded !== 'error' ? loaded.setting.encumbrance : null;
  const mode = loaded && loaded !== 'error' ? loaded.mode : 'none';
  // The GM's Carrying treasure switch (eq-3) rides along with the armour worn; null follows the pack.
  const treasureSwitch: TreasureSwitch = loaded && loaded !== 'error' && main?.actorId ? (loaded.treasure.get(main.actorId) ?? null) : null;
  /**
   * A character's load from what they carry (the pack's own, and a taker's room on the stash's screen, K11). A one-off
   * waiting for the GM counts for nothing until approved; what isn't carried ("Other") never counts.
   */
  // The carrier's own coin (FB-11), one weight a coin: as the store holds it, else this screen's own read; none when the
  // reader can't see it. Never the stash's coin: that is nobody's load.
  const coinOf = (actorId: string): Coins | null => (stored !== undefined ? (stored?.pack?.purses.get(actorId) ?? null) : read?.of === actorId ? read.coins : null);
  // What holds each character's scores, asked only where a score moves the limit (#1872), again with each answer of the
  // pack. The last read stays while the next is on its way or fails.
  const [scores, setScores] = useState<LimitScores | null>(null);
  const scoresAwaited = !!rules?.scoreLimit && scores === null;
  useEffect(() => {
    if (!rules?.scoreLimit) return;
    let current = true;
    loadLimitScores(db, campaign.id, rules).then(
      (found) => current && found && setScores(found),
      () => undefined,
    );
    return () => {
      current = false;
    };
  }, [db, campaign.id, rules, loaded]);
  const loadOf = (carrier: NamedCarrier | null, from = loaded): CarriedLoad => {
    if (!rules || !carrier?.actorId) return { mode: 'none' } as CarriedLoad;
    const campaign = campaignLoad(rules, mode, from && from !== 'error' ? from.treasure : undefined);
    return readCarried({ campaign, lines: linesOf(carrier, from), carrierId: carrier.actorId, purse: coinOf(carrier.actorId), scores: scores?.get(carrier.actorId) ?? null }).load;
  };
  const carried = loadOf(main);
  /** A give past the receiver's limit, in words (#1672): their load with the thing added, a container with what it holds. */
  const overLimit = (to: NamedCarrier, line: InventoryLine, qty: number): string | null => {
    if (!loaded || loaded === 'error') return null;
    const theirs = { actorId: to.actorId, locationId: to.locationId, equipped: false };
    const whole = qty === line.qty;
    const rest = loaded.lines.flatMap((l) => (l.id === line.id ? (whole ? [] : [{ ...l, qty: l.qty - qty }]) : whole && l.containerLineId === line.id ? [{ ...l, ...theirs }] : [l]));
    return overLimitWords(loadOf(to, { ...loaded, lines: [...rest, { ...line, ...theirs, id: whole ? line.id : `${line.id}:given`, qty, containerLineId: null }] }));
  };
  const treasureSuggested = carried.mode === 'armour' ? (carried.treasureSuggested ?? carried.carriesTreasure) : false;
  // N19 (ruled 2026-10-28): with something At hand the folding groups start collapsed; with nothing, Gear starts open.
  const atHand = loaded && loaded !== 'error' && mine ? atHandLines(linesOf(mine), loaded.setting.charges).length > 0 : false;
  const gearOpen = gearSaved ?? startsOpen('gear', atHand);

  // A brief note when the load crosses into another tier. The log line "<name> is now <tier>" is the database's:
  // it works the tier out and writes it once, whichever devices have the pack open (M5 step 4, health M4 item 11).
  const tier = tierWords(carried);
  const tierKey = `${main?.actorId ?? 'stash'}:${tier}`;
  // How slow the tier is (0 is the lightest; over the max is slowest): the banner is in the warning colour only
  // when it gets slower (ruled 2026-10-23), neutral when lighter.
  const ladder = carried.mode === 'coin' ? (rules?.coin?.tiers ?? []) : carried.mode === 'slot' ? (rules?.slot?.tiers ?? []) : [];
  const rank = carried.mode === 'armour' ? (carried.carriesTreasure ? 1 : 0) : carried.mode === 'none' ? 0 : carried.over ? ladder.length : ladder.findIndex((t) => t.label === tier);
  // Only the player whose pack it is sees the banner (the log line is for everyone).
  const own = main?.ownerUserId === user.id;
  // The stash's screen is drawn only on its own player's pack with the stash read (below). Read, and it can't be (a
  // failed read, the stash or the character gone), the screen that holds it open is told, so its bar stops saying
  // "Party stash" over the pack (review of #66, nit 2).
  // The GM's view of a character has the way too (ff-10, F-085; 94-10B): Move to has no stash since F-070.
  // Who is looking reads the viewer value (cs-41): the character's own player (or the GM in his view of it), or the GM.
  const ownsMain = !!main && main.ownerUserId === viewer.readsAs;
  const stashWay = ownsMain || (viewer.seesAsGm && !!main?.actorId);
  const stashDrawable = !!(mine && stash && stashWay);
  useEffect(() => {
    if (view === 'pack' && stashShown && loaded !== null && !stashDrawable) setStash(false);
  }, [view, stashShown, loaded, stashDrawable, setStash]);
  // The coin line is its own player's (K9; hard rule 5) and the GM's, who reads every purse (K15, PC7): a player's
  // Pack asks for no other purse, and the database's read rule sends nothing of another living character's.
  const coinAsGm = isGm(user, campaign.id) && mine?.ownerUserId !== user.id;
  // The GM's own tools on the Pack, not in the GM's view as the player (pg32-3, pg32-4): the charges prompt after
  // handing something out, and the treasure switch.
  const gmTools = isGm(user, campaign.id) && playerView === null;
  const purseOf = view === 'pack' && mine && mine.actorId && (mine.ownerUserId === user.id || coinAsGm) ? mine.actorId : null;
  // On the store (P5) the coin comes with its answers: nothing is read here.
  const storedTab = stored?.pack;
  const onPackStore = stored !== undefined;
  /** A coin changed here: read it again (on the store, the store reads again at once). */
  const purseChanged = () => {
    setPurseVersion((v) => v + 1);
    stored?.retry();
  };
  useEffect(() => {
    if (!purseOf || onPackStore) return;
    let current = true;
    loadPurse(db, campaign.id, purseOf).then(
      (found) => current && setRead({ of: purseOf, coins: found ?? {} }),
      () => current && setRead(null),
    );
    return () => {
      current = false;
    };
  }, [db, campaign.id, purseOf, logVersion, purseVersion, onPackStore]);
  // Only the purse read for the pack on screen (a switch of character never shows the last one's coin). On the store, as
  // its own read gave it: a purse the reader can't see (or none) is no coin.
  const purse = purseOf === null ? null : onPackStore ? (storedTab ? (storedTab.purses.get(purseOf) ?? {}) : null) : read?.of === purseOf ? read.coins : null;
  // A tap shown at once (perf P7b): the coin line and the stash's count carry the waiting tag after a second (pst-2;
  // none beside hit points, P7b ⚑ 2) and fade when a tap on them went back (pst-8).
  const atOnce = useContext(AtOnce);
  const coinTap = useTapState(atOnce?.db ?? null, campaign.id, purseOf ? [coinKey(purseOf)] : []);
  const stashTap = useTapState(atOnce?.db ?? null, campaign.id, stash?.locationId ? [carrierKey(stash.locationId)] : []);
  // The stash's coin row too (DC7, #892; review S15): a give or a take on it waits and fades as a purse's does.
  const stashCoinTap = useTapState(atOnce?.db ?? null, campaign.id, stash?.locationId ? [coinKey(stash.locationId)] : []);
  const tapToast = useTapToast();
  // The stash's coin (K13, pu-3): read while its own screen is open (every member may read it). Offline, the last read
  // stays, as the rest of the stash does.
  const stashCoinOf = stashShown && stash && stashWay ? stash.locationId : null;
  const [stashCoin, setStashCoin] = useState<{ of: string; coins: Coins } | null>(null);
  const [stashCoinOpen, setStashCoinOpen] = useState(false);
  useEffect(() => {
    if (!stashCoinOf || onPackStore) return;
    let current = true;
    loadStashCoin(db, campaign.id, stashCoinOf).then(
      (found) => current && found && setStashCoin({ of: stashCoinOf, coins: found }),
      () => undefined,
    );
    return () => {
      current = false;
    };
  }, [db, campaign.id, stashCoinOf, logVersion, purseVersion, onPackStore]);
  useEffect(() => {
    if (!loaded || loaded === 'error' || !main) return;
    // The limit isn't known before the score that moves it is read (#1872): no "is now" from the limit without it.
    if (scoresAwaited) return;
    // Off the store, hidden or before this showing's read lands: the pack is the one kept while hidden, so the tier
    // waits (a toast here would say "is now" for a change made on another tab, which main's remount never did).
    if (!onPackStore && (!tabShown || readFor !== showings)) return;
    const [was, wasRank, wasTier] = (lastTierRef.current ?? '').split('|');
    lastTierRef.current = `${main.actorId ?? 'stash'}|${rank}|${tier}`;
    if (was !== (main.actorId ?? 'stash') || wasTier === tier || !tier || !main.actorId) return;
    if (!own) return;
    setToast({ text: `${main.name} is now ${tier}`, warn: rank > Number(wasRank) });
    const timer = setTimeout(() => setToast(null), 6000);
    return () => clearTimeout(timer);
  }, [tierKey, tier, rank, own, loaded, main, lastTierRef, onPackStore, tabShown, readFor, showings, scoresAwaited]);

  // New until Got it (K20b). After a tap on "Got it" offline, FD9's box explains under the card until she is back
  // online (FD9b C), and nothing is written.
  const [boxAsked, setBoxAsked] = useTabState(false);
  const [wasOnline, setWasOnline] = useState(online);
  if (online !== wasOnline) {
    setWasOnline(online);
    if (online) setBoxAsked(false);
  }
  // One mark a tap: a second tap while the first is on its way writes nothing more.
  const marking = useRef(false);
  /** "Got it" (pk-13): the mark, once; no toast and no Undo. Offline, the box; a failure, the error toast and the card as it was. */
  async function gotIt(finds: PackFinds) {
    if (!online) return setBoxAsked(true);
    if (marking.current) return;
    marking.current = true;
    const button = tappedButton();
    const done = await runCommand(registry, db, user, markFindsSeen, { character: finds.character });
    marking.current = false;
    if (!done.ok) return sayFailed(blocked.explain, show, FINDS_NOT_MARKED, button);
    // On the store (P5) the card is the Player screen's: it empties there, and its count with it.
    if (storedTab) storedTab.findsSeen();
    else setLoaded((was) => (was && was !== 'error' && was.finds ? { ...was, finds: { ...was.finds, entries: [] } } : was));
    onChanged?.();
  }
  // A thing whose sheet is open and that leaves the pack (the GM's Undo of its find, p45-26) closes its sheet by
  // itself; a sheet about another thing stays.
  const openGone = open !== null && !!loaded && loaded !== 'error' && !loaded.lines.some((l) => l.id === open);
  if (openGone) setOpen(null);
  // The scroll position holds when the card arrives, grows or shrinks, and when a new row comes in or goes (p45-19):
  // the row under the reader's eye stays where it was, unless she is at the very top of the page. The browser's own anchoring (where it has it) may have done it
  // already; this moves only what is left.
  const listRef = useRef<HTMLDivElement | null>(null);
  const anchor = useRef<{ el: Element; top: number; atTop: boolean } | null>(null);
  const findsKey = loaded && loaded !== 'error' && loaded.finds ? loaded.finds.entries.map(findKey).join('|') : '';
  useLayoutEffect(() => {
    const was = anchor.current;
    // At the very top of the page the card comes in where she sees it, pushing the page down (FD10b B to C).
    if (!was || was.atTop || !was.el.isConnected) return;
    const moved = was.el.getBoundingClientRect().top - was.top;
    if (moved !== 0) window.scrollBy?.(0, moved);
  }, [findsKey]);
  useLayoutEffect(() => {
    anchor.current = anchorIn(listRef.current);
  });
  useEffect(() => {
    if (!toNew || !answered) return;
    const tag = listRef.current?.querySelector('.pack__new');
    (tag?.closest('li') ?? tag)?.scrollIntoView?.({ block: 'center' });
    onToNew?.();
  }, [toNew, answered, onToNew]);
  useEffect(() => {
    const note = () => {
      anchor.current = anchorIn(listRef.current);
    };
    window.addEventListener('scroll', note, { passive: true });
    return () => window.removeEventListener('scroll', note);
  }, []);

  /**
   * The GM flips Carrying treasure for this character (eq-3): one tap; an on/off control, so no toast (page 92 part 2,
   * 92-6): the switch's words change, a second tap flips it back, and the log keeps its Undo.
   */
  async function flipTreasure() {
    if (!main?.actorId || carried.mode !== 'armour') return;
    const on = nextTreasureSwitch(treasureSuggested, treasureSwitch);
    const button = tappedButton();
    const done = await runCommand(registry, db, user, setCarryingTreasure, { carrier: main, on });
    if (!done.ok) return sayFailed(blocked.explain, show, done.message, button);
    const fresh = await load();
    if (fresh) setLoaded(fresh);
    onChanged?.();
  }

  /** Undo from the toast after Add item (K7): the generic Undo of the add on the row it answered (#711, FX3-15), as the log's (a joined add today). */
  const undoAdd = (on: ChangeTarget | null) => undoOn('inventory.add', on);

  /**
   * A toast's Undo of this person's newest change of a kind on the row it answered (cs-40, ap5-13): the log's Undo, then
   * the pack read again; a refusal says why.
   */
  async function undoOn(type: string, on: ChangeTarget | null) {
    const notUndone = whyNotUndone(await undoAnswered((row) => undoLatest(registry, db, user, campaign.id, type, row), on));
    const again = await load();
    if (again) setLoaded(again);
    onChanged?.();
    if (notUndone) show({ text: notUndone, error: true });
  }

  /** Back to the top of the Pack: after an action on an item, or adding one (ruled 2026-10-24). */
  const toTop = () => window.scrollTo?.({ top: 0 });

  async function run<T>(write: () => Promise<{ ok: true; value: T } | { ok: false; message: string; reason?: string }>, close = false) {
    setBusy(true);
    setProblem(null);
    const result = await write();
    if (result.ok) {
      const fresh = await load();
      if (fresh) setLoaded(fresh);
      onChanged?.();
      if (close) {
        setOpen(null);
        toTop();
      }
    } else {
      // Saved from an old copy (someone changed it on another device): say so and show the latest, so the person
      // can try again on what's there now.
      if (result.reason === 'stale') {
        const fresh = await load();
        if (fresh) setLoaded(fresh);
      }
      setProblem(result.message);
    }
    setBusy(false);
    return result.ok;
  }

  if (view === 'atHand') {
    // At hand: what fills itself (in hand; worn or held with charges) and what's pinned, each once; nothing at all
    // when there's none (no hint). Ruled 2026-10-23.
    // Nothing while the pack opens, so nothing jumps under a finger when the items arrive (the light is read on its
    // own); if the pack can't be read, the light and the pinned traits still show.
    if (!loaded) return null;
    const ready = loaded !== 'error' && mine && rules ? { loaded, mine, rules } : null;
    // The light's pack line: its row is left out (the light's rows stand for it), but its sheet is kept, opened from the
    // light's name (dec-13 C9; frame P1; lt-4: lit or not).
    const litLine = ready && litLight?.lineId ? (linesOf(ready.mine).find((l) => l.id === litLight.lineId) ?? null) : null;
    // The lit line keeps its place in At hand's order (a row stays when it has Use a charge); when it isn't At hand
    // itself (not pinned, not in hand, or hidden) it's added last, for its sheet only, and never draws a row.
    const pins = ready ? atHandLines(linesOf(ready.mine), ready.loaded.setting.charges) : [];
    // The weapon in hand (dec-13 C14, frame P5b): each weapon in hand, no cap (pib-2), leaves At hand's rows for its own
    // block, above At hand; a weapon worn ready stays a row with Attack (pib-1).
    const inHand = ready ? pins.filter((l) => inWeaponBlock(l, ready.loaded.setting.charges, ready.loaded.rechargeDefault)) : [];
    const rest = pins.filter((l) => !inHand.includes(l));
    // Against every At hand line, the weapon in hand's too: a lit line drawn as the block already has its sheet there,
    // so At hand never adds a second one for it (dec-13 C6).
    const litAlone = !!litLine && !pins.some((l) => l.id === litLine.id);
    // A lit light whose line is At hand itself with Use a charge (piece 9; pss-17, C2): one row, the light's, where the
    // light goes, after the items (pss-16); the line keeps its sheet only. Its Use is in the light's own pop-up (lsc-4).
    const lightUse = !!ready && !!litLight?.lit && lightCarriesUse(litLine, true, rest, ready.loaded.setting.charges, ready.loaded.rechargeDefault);
    // With the light apart (la-5), the lit line goes with the light's rows, so At hand shows only for what is left.
    const restHere = apart && litLine ? rest.filter((l) => l !== litLine) : rest;
    const atHandShown = restHere.length > 0 || (!apart && !!litLight) || !!extra || !!first;
    const lightApart = !!apart && !!litLight;
    if (inHand.length === 0 && !atHandShown && !lightApart) return null;
    // The light's rows; its name opens its line's sheet.
    const lightPart = litLight && litLight.rows(litLine ? () => setOpen(litLine.id) : null);
    const items = (lines: InventoryLine[], only: { inHand?: boolean; sheetOnly?: string | null; sheetAlone?: boolean }) =>
      ready && (
        <CarrierItems
          carrier={ready.mine}
          lines={lines}
          {...only}
          equip={stored?.equip}
          // Everything the character carries: a weapon mode's stack (ah-3) needn't be At hand itself.
          allLines={linesOf(ready.mine).filter((l) => l.approval !== 'pending')}
          mode="none"
          rules={ready.rules}
          user={user}
          campaign={campaign}
          others={carriers.filter((c) => c !== ready.mine)}
          open={open}
          setOpen={setOpen}
          busy={busy}
          gearOpen
          setGearOpen={() => undefined}
          run={run}
          db={db}
          items={ready.loaded.setting.items}
          charges={ready.loaded.setting.charges}
          rechargeDefault={ready.loaded.rechargeDefault}
          // At hand has no notes line of its own (the Pack tab's is in its summary): a note is a toast with no Undo, as
          // frame 47-3 draws "Wisp lantern has no charges left." (Player sitting piece 9).
          onNote={(text) => blocked.explain(text, '', tappedButton())}
          hidden={ready.loaded.hidden}
          packs={ready.loaded.setting.packs}
          setting={ready.loaded.setting}
          flat
          atHand
          // The Player screen's buttons are stacked, with their icons (dec-13 C6, sb-2).
          stackedButtons
          // And its rows read as frame P1 draws them: die glyphs on a weapon not in hand, the star before the name.
          playerAtHand
          light={light}
          weaponLine={weaponLine}
          weaponBreakdown={weaponBreakdown}
          weaponRolls={weaponRolls}
        />
      );
    return (
      // Every pop-up here is a Sheet (plan m5b-players-screens-standard A4): the item's sheet slides up on a phone.
      <SheetScope.Provider value>
      <OverLimitScope.Provider value={overLimit}>
      <ErrorToast message={problem} />
      {blocked.sheet}
      {inHand.length > 0 && placed(
        apart ? apart.inHand : undefined,
        <section className="pack pack--in-hand" aria-label="Weapon in hand">
          {items(inHand, { inHand: true })}
        </section>,
      )}
      {atHandShown && (
        <section className="pack pack--at-hand" aria-label="At hand">
          <h2 className="pack__group-title">At hand</h2>
          {/* The pinned spells first, then the items, then the light (pg28-2, frame M4g). */}
          {first}
          {/* No item list when nothing is left for it: the lit line drawn as the weapon in hand has its sheet there. */}
          {apart && restHere.length > 0 && items(restHere, {})}
          {!apart && (rest.length > 0 || (litLine && litAlone)) &&
            items(litLine && (litAlone || lightUse) ? [...rest.filter((l) => l !== litLine), litLine] : rest, {
              // The lit light's line: its sheet only, no row (the light's rows stand for it), unless it is At hand
              // itself and has Use a charge: lit, its row is the light's (its Use in the light's pop-up); not lit, its own.
              sheetOnly: litLine?.id ?? null,
              sheetAlone: litAlone || lightUse,
            })}
          {/* The light, drawn here once. */}
          {!apart && lightPart}
          {extra}
        </section>
      )}
      {/* Apart (la-5): the lit line, for its sheet (and a row of its own, should it draw one), then the light's rows. */}
      {apart &&
        litLight &&
        placed(
          apart.light,
          <>
            {litLine && !inHand.includes(litLine) && items([litLine], { sheetOnly: litLine.id, sheetAlone: litAlone || lightUse })}
            {lightPart}
          </>,
        )}
      </OverLimitScope.Provider>
      </SheetScope.Provider>
    );
  }
  if (loaded === null) return <p role="status">Opening…</p>;
  if (loaded === 'error' || !main || !rules) {
    return (
      <p className="form-error" role="alert">
        Couldn’t open the pack. Check your connection and try again.
      </p>
    );
  }
  const gearReader = viewer.seesAsGm;
  const gearSheets =
    gearSheet === 'rules' ? (
      <EquipmentRules setting={loaded.setting} gm={gearReader} onClose={() => setGearSheet(null)} />
    ) : gearSheet === 'lists' ? (
      <EquipmentLists setting={loaded.setting} gm={gearReader} lines={linesOf(main)} onClose={() => setGearSheet(null)} />
    ) : null;
  const addItem = adding && (
      // A sheet over the tab (85-C1, 85-P2): the tab stays under it.
      <PackAddItem
        db={db}
        user={user}
        campaign={campaign}
        carrier={adding}
        setting={loaded.setting}
        mode={mode}
        lines={linesOf(adding)}
        making={making}
        onClose={() => setAdding(null)}
        onAdded={async (bought, added, made) => {
          forgetCampaignSetting(campaign.id);
          const fresh = await load();
          if (fresh) setLoaded(fresh);
          onChanged?.();
          setAdding(null);
          setOpen(null);
          toTop();
          // After Add (K7, PK10b; tn-1): what was added, and a purchase's cost not spent yet with "Spend N", which opens
          // Spend filled in; nothing is charged by itself. Undo where the generic Undo can take it back (a joined add).
          // Put on at once and it stops casting (B25): the stop's words lead, and its Undo takes it off.
          if (added && made && added.approval !== 'pending') {
            const coinNames = denominationsOf(loaded.setting.rulesSets);
            const cost = bought ? made.cost : '';
            const what = countWords(added, made.qty);
            show(
              purchaseToast({
                who: adding.actorId ? adding.name : null,
                what,
                cost,
                denominations: coinNames,
                coins: purse && cost ? readCost(coinNames, cost) : null,
                // What for is the thing's name (Francis, 26 Nov, ⚑ 3 on #108).
                onSpend: (coins) =>
                  mine &&
                  purse &&
                  spendSheet.open({
                    carrier: mine,
                    recipients: carriers.filter((c) => c !== mine),
                    denominations: coinNames,
                    coins: purse,
                    gm: coinAsGm,
                    spend: { coins, whatFor: what },
                    onChanged: () => {
                      purseChanged();
                      onChanged?.();
                    },
                  }),
                onUndo: made.stopped?.undo ?? (made.joined ? () => void undoAdd(made.on) : undefined),
                stopped: made.stopped?.short,
              }),
            );
          } else if (made?.stopped) show({ text: made.stopped.short, onUndo: made.stopped.undo });
          // A player's one-off waits for the GM, and says so where the screen lands.
          if (added?.approval === 'pending') setNote('Sent to the GM for approval.');
          // Handed out by the GM with charges not set yet: ask for them now.
          if (added && gmTools && chargesOf(added, loaded.setting.charges) && added.chargesLeft === null) setAskCharges(added);
        }}
      />
  );

  const others = (from: NamedCarrier) => carriers.filter((c) => c !== from);
  const categoryName = (id: string) => loaded.setting.itemCategories.get(id)?.name ?? (id ? `${id.charAt(0).toUpperCase()}${id.slice(1).replace(/[-_]+/g, ' ')}` : 'Other');
  const waitingLines = linesOf(main).filter((l) => l.approval === 'pending');
  const stashLines = mine ? linesOf(stash) : [];
  // The Pack's At hand group (Design on #552, scope check 1 (a)): the pinned items, first and always open, each listed
  // only there and not again in its own group (its line keeps where it is, "Worn", "In hand").
  const carriedLines = linesOf(main).filter((l) => l.approval !== 'pending');
  // Only what has an action (Francis, 2026-11-07, on #552): a pinned thing with nothing to do stays in its own group.
  const pinnedLines = mine ? carriedLines.filter((l) => l.pinned && !isSeparate(l, rules) && atHandAction(l, loaded.setting.charges, loaded.rechargeDefault) !== null).sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' })) : [];
  const restLines = carriedLines.filter((l) => !pinnedLines.includes(l));

  // The setting's coins (its own names, pu-10); with none named and nothing held there is no coin to show.
  const denominations = denominationsOf(loaded.setting.rulesSets);
  const coinShown = purseOf !== null && purse !== null && (denominations.length > 0 || Object.keys(purse).length > 0);
  // New until Got it (K20b): the card, the tags and the order, for this character's own player only.
  const finds = loaded.finds && mine?.actorId === loaded.finds.character.id ? loaded.finds : null;
  const arrived = finds ? finds.entries.filter((e) => e.takenBack === null) : [];
  const newLines = arrived.flatMap((e) => (e.kind === 'thing' && e.lineId ? [e.lineId] : []));
  const coinNew = arrived.some((e) => e.kind === 'coin');
  // Drawn whenever this Pack can show finds, even with none: its live region is then in the page, empty and without
  // room, before the first find, so the card's arrival is read out (local review of #158, finding 1).
  const findCard = finds && (
    <FindCard
      entries={finds.entries}
      words={{
        names: new Map(carriers.flatMap((c) => (c.actorId ? [[c.actorId, c.name] as const] : []))),
        coinWords: (coins) => coinLine(denominations, coins),
        when: finds.when,
        now: new Date().toISOString(),
      }}
      onGotIt={() => void gotIt(finds)}
      // "and N more" (p45-16): brings the new rows into view; it clears nothing (p45-9).
      onMore={() => listRef.current?.querySelector('.pack__new')?.closest('li')?.scrollIntoView?.({ block: 'center' })}
      offlineBox={boxAsked && !online}
    />
  );
  // The "Party Stash" row (K11, PK1, PK6): a player's way to the stash's own screen, under the coin line; the GM's in
  // his view of a character too (ff-10). The GM also has the stash on the console (K15 brings its own frame).
  const stashRow = mine && stash && stashWay && view === 'pack' && (
    <StashRow
      name={stash.name}
      note={online ? thingCount(stashLines.length) : `${thingCount(stashLines.length)}, as last seen`}
      waiting={stashTap.waiting}
      returnedAt={stashTap.returnedAt}
      onOpen={() => {
        setOpen(null);
        setStash(true);
        toTop();
      }}
    />
  );
  // The Pack tab as page 85 draws it (LR-6): a character's pack as the view model gives it; the Party stash (the GM's
  // console) keeps its list as built.
  const tabView =
    mine && mine.actorId
      ? packTabView({
          lines: linesOf(main),
          carrierId: mine.actorId,
          mode,
          rules,
          charges: loaded.setting.charges,
          tinyCategories: loaded.setting.tinyCategories ?? NO_TINY,
          treasureSwitch,
          sort,
          stashLines,
          purse: coinOf(mine.actorId),
          scores: scores?.get(mine.actorId) ?? null,
          gm: isGm(user, campaign.id) && playerView === null,
        })
      : null;
  // The stash's coin on its tile (85-A1, "5 things, 412 gold"): as the campaign store holds it; off the store, none.
  const stashCoins = stash?.locationId && storedTab ? (storedTab.stashCoins.get(stash.locationId) ?? null) : null;
  const stashCoinWords = stashCoins && Object.values(stashCoins).some((n) => n > 0) ? coinLine(denominations, stashCoins) : null;
  // The quiver's kinds (pt-29): the one in use carries "In use", another a button that makes it the one fired.
  const quiverRows = new Map((tabView?.groups ?? []).flatMap((g) => (g.kind === 'quiver' ? g.rows.map((r) => [r.line.id, r] as const) : [])));
  const mayPin = !!mine && mayChangeCarrier(user, main);
  /**
   * The row's pin star (pt-6): pins or unpins at once (`inventory.pin`); an on/off control, so no toast (page 92 part 2,
   * 92-6): the star changes and glows once, a second tap undoes, and the log keeps its Undo.
   */
  const togglePin = (line: InventoryLine) => {
    if (busy) return;
    void run(() => runCommand(registry, db, user, pinItem, { line: { id: line.id, carrier: main, version: line.version }, pinned: !line.pinned })).then((done) => {
      if (done) glow(line.id);
    });
  };
  /**
   * A tap on another kind in the quiver (pt-29): the weapon fires it now (the built Quiver's `item.setMode`). A pick the
   * screen shows ("In use" moves to it), so no toast (page 92 part 2, 92-7); the log keeps its Undo.
   */
  const fireThese = (fires: { weaponLineId: string; modeId: string }) => {
    const weapon = loaded.lines.find((l) => l.id === fires.weaponLineId);
    if (!weapon || busy) return;
    void run(() => runCommand(registry, db, user, setWeaponMode, { line: { id: weapon.id, carrier: main, version: weapon.version }, modeId: fires.modeId }));
  };
  // The thing opened from its container's sheet (LR-7b): the list then keeps the container's sheet open under it.
  const fromSheet = openFrom !== null && openFrom.thing === open ? openFrom : null;
  const openOnTab = (id: string | null) => {
    setOpenFrom(null);
    setOpen(id);
  };
  /**
   * A container's things on its sheet (LR-7b, #1263; 85-B2): the tab's own rows, in the order its box shows them. A tap
   * opens the thing's sheet over the container's; closing it comes back to the container's sheet.
   */
  const insideRows = (container: InventoryLine, inside: InventoryLine[]) => {
    const box = tabView?.groups.find((g) => (g.kind === 'box' || g.kind === 'quiver') && g.container.id === container.id);
    const order = new Map((box?.rows ?? []).map((r, i) => [r.line.id, i] as const));
    const sorted = [...inside].sort((a, b) => (order.get(a.id) ?? order.size) - (order.get(b.id) ?? order.size));
    return packRows(sorted, {}, fromSheet?.container === container.id ? open : null, (id) => {
      setOpenFrom(id === null ? null : { container: container.id, thing: id });
      setOpen(id ?? container.id);
    });
  };
  const tabRows: PackRows = (lines, how) => packRows(lines, how, fromSheet ? fromSheet.container : open, openOnTab);
  const packRows = (lines: InventoryLine[], how: Parameters<PackRows>[1], openId: string | null, setOpenId: (id: string | null) => void): ReactNode => (
    <CarrierItems
      equip={stored?.equip}
      carrier={main}
      // What is new stands first in its group, newest first (K20b), the rest in the chosen sort.
      lines={newFirst(lines, newLines)}
      allLines={carriedLines}
      mode={mode}
      rules={rules}
      user={user}
      campaign={campaign}
      others={others(main)}
      open={openId}
      setOpen={setOpenId}
      busy={busy}
      gearOpen
      setGearOpen={() => undefined}
      run={run}
      db={db}
      items={loaded.setting.items}
      charges={loaded.setting.charges}
      rechargeDefault={loaded.rechargeDefault}
      onNote={setNote}
      hidden={loaded.hidden}
      packs={loaded.setting.packs}
      setting={loaded.setting}
      flat
      tinyRows={!!how.tiny}
      atHand={how.atHand}
      sheetOnly={how.sheetOnly ?? null}
      sheetAlone={!!how.sheetOnly}
      light={how.atHand ? light : null}
      weaponLine={how.atHand ? weaponLine : undefined}
      weaponBreakdown={how.atHand ? weaponBreakdown : undefined}
      weaponRolls={how.atHand || playerView ? weaponRolls : undefined}
      newLines={newLines}
      rowStart={mayPin ? (line) => <PinStar pinned={line.pinned} name={shownName(line.name)} className={glowClass('pack__pin', line.id)} onToggle={() => togglePin(line)} /> : undefined}
      rowTag={(line) =>
        quiverRows.get(line.id)?.inUse ? (
          <span className="pack__in-use">
            {' '}In use <Icon name="tick" size={14} />
          </span>
        ) : null
      }
      rowInside={insideRows}
      rowEnd={(line) => {
        const fires = quiverRows.get(line.id)?.fires;
        return fires && mayPin ? (
          <button type="button" className="button-secondary button-secondary--small pack__fire" aria-label={`Fire ${shownName(line.name)} instead`} onClick={() => fireThese(fires)}>
            Fire these
          </button>
        ) : null;
      }}
    />
  );
  // The load and its notes: at the top on narrow screens; on the right on a landscape tablet.
  const summary = (
    <div className="pack__summary">
      {/* The find card first: at the top on a phone, the head of the right column on a tablet (FD1, FD1c). */}
      {findCard}
      {toast && (
        <p className={toast.warn ? 'pack__banner pack__banner--warn' : 'pack__banner'} role="status">
          {toast.text}
        </p>
      )}
      {note && (
        <p className="pack__note" role="status">
          {note}
        </p>
      )}
      {tabView && rules && (
        // The tiles (85-A1; la-9's bento): load and movement, heaviest, purse, Party stash, what waits for the GM.
        <PackTabTiles
          view={tabView}
          rules={rules}
          from={loaded.setting.encumbranceFrom}
          treasure={carried.mode === 'armour' ? { gmSwitch: treasureSwitch, onSwitch: gmTools ? () => void flipTreasure() : null } : undefined}
          onOpenItem={(id) => setOpen(id)}
          purse={coinShown ? { words: coinLine(denominations, purse), onOpen: () => setCoinOpen(true), isNew: coinNew, waiting: coinTap.waiting, returnedAt: coinTap.returnedAt } : null}
          stash={
            stashRow
              ? {
                  things: online ? thingCount(stashLines.length) : `${thingCount(stashLines.length)}, as last seen`,
                  coin: stashCoinWords,
                  waiting: stashTap.waiting,
                  returnedAt: stashTap.returnedAt,
                  onOpen: () => {
                    setOpen(null);
                    setStash(true);
                    toTop();
                  },
                }
              : null
          }
          waiting={waitingLines.length > 0 ? { count: waitingLines.length, first: shownName(waitingLines[0]!.name), onOpen: () => setWaitingShown(true) } : null}
          gear={{ onRules: () => setGearSheet('rules'), onLists: () => setGearSheet('lists') }}
        />
      )}
      {coinOpen && mine && purse && (
        <PurseSheet
          db={db}
          user={user}
          carrier={mine}
          recipients={carriers.filter((c) => c !== mine)}
          denominations={denominations}
          coins={purse}
          gm={coinAsGm}
          onClose={() => setCoinOpen(false)}
          onChanged={() => {
            purseChanged();
            onChanged?.();
          }}
        />
      )}
      {/* A toast's Spend, where no screen above hosts it (the GM's own pack). */}
      {spendSheet.sheet}
    </div>
  );
  if (stashShown && mine && stash && stashWay) {
    // The party stash's own screen (K11), in place of the pack; Put in adds to it (today's Add item, the PR's ⚑).
    // Whom it takes for (PK9b): the characters of whoever reads this pack as its own (cs-41: in the GM's view of a
    // character, its player's); a pack read as nobody's own (the GM's console on a player's character) takes for that
    // character only, never for the GM's own (review of PR 1381, finding 1).
    const takers = mine.ownerUserId === viewer.readsAs ? carriers.filter((c) => c.actorId !== null && c.ownerUserId === viewer.readsAs) : [mine];
    const taker = takers.find((c) => c.actorId === takerId) ?? mine;
    /**
     * Take (K12; pk-2, pk-3, PK4b): this many of the line goes loose to the taker (inventory.move, logged), then the toast
     * says it in the log line's words with the taker's load after it, and Undo; past the limit it warns, never blocks.
     */
    /** Take's Undo: the log's Undo of the move of that stash line (#711), then the stash and the pack read again. */
    const undoTake = (on: ChangeTarget | null) => () =>
      void (async () => {
        const undone = await undoAnswered((row) => undoLatest(registry, db, user, campaign.id, moveItem.name, row), on);
        const back = await load();
        if (back) setLoaded(back);
        setStashVersion((v) => v + 1);
        onChanged?.();
        if (undone.kind !== 'undone') show({ text: 'There was nothing to undo.', error: true });
        else if (!undone.result.ok) show({ text: undone.result.message, error: true });
      })();
    const take = async (line: InventoryLine, qty: number) => {
      if (atOnce) return takeAtOnce(line, qty);
      if (busy) return;
      setBusy(true);
      setProblem(null);
      const done = await runCommand(registry, db, user, moveItem, { line: { id: line.id, carrier: stash, version: line.version }, to: taker, qty, of: line.qty });
      const fresh = done.ok || done.reason === 'stale' ? await load() : null;
      if (fresh) setLoaded(fresh);
      setBusy(false);
      setStashVersion((v) => v + 1);
      if (!done.ok) return setProblem(done.message);
      onChanged?.();
      const said = takeToast(taker.name, line, qty, loadOf(taker, fresh ?? loaded));
      // Undo with the turned-back arrow at the left of the word (#1130; ⚑ 6, ruled 24 Nov).
      show({ text: said.text, ...(said.warning ? { warning: said.warning } : {}), onUndo: undoTake(answeredRow(done)) });
    };
    /**
     * Take on the store, shown at once (perf P7b; pa-4; frame 71-A3): the stash's line drops at once and the toast says
     * it with the taker's load as the take leaves it, worked from what is on screen (the part taken counted on the
     * taker), with Undo; refused or unanswered, the line comes back and the toast turns into the error toast (pst-1).
     */
    const takeAtOnce = (line: InventoryLine, qty: number) => {
      setProblem(null);
      const taken = { ...line, id: `${line.id}:taken`, qty, actorId: taker.actorId, locationId: null, containerLineId: null, equipped: false };
      const after = { ...loaded, lines: [...loaded.lines.map((l) => (l.id === line.id ? { ...l, qty: l.qty - qty } : l)).filter((l) => l.qty > 0), taken] };
      const said = takeToast(taker.name, line, qty, loadOf(taker, after));
      const tap = runCommand(registry, db, user, moveItem, { line: { id: line.id, carrier: stash, version: line.version }, to: taker, qty, of: line.qty });
      const keys = [lineKey(line.id), ...(stash.locationId ? [carrierKey(stash.locationId)] : [])];
      void tapToast(tap, { text: said.text, ...(said.warning ? { warning: said.warning } : {}), onUndo: () => void tap.then((done) => undoTake(answeredRow(done))()) }, { db, campaignId: campaign.id, keys }).then((done) => {
        setStashVersion((v) => v + 1);
        if (done.ok) onChanged?.();
      });
    };
    // The coin row first (K13; pu-3, PC6, PK4): the same row as a character's coin line, no button on it; it opens
    // "Party stash's coin", with Take… for the taker. With no coin named and none held there is no row.
    // On the store (P5), as its own read gave it: no purse is no row.
    const coins = onPackStore ? (stash.locationId ? (storedTab?.stashCoins.get(stash.locationId) ?? null) : null) : stashCoin?.of === stash.locationId ? stashCoin.coins : null;
    const coinRow = coins && (denominations.length > 0 || Object.keys(coins).length > 0) && (
      <>
        <CoinLine words={coinLine(denominations, coins)} onOpen={() => setStashCoinOpen(true)} waiting={stashCoinTap.waiting} returnedAt={stashCoinTap.returnedAt} />
        {stashCoinOpen && (
          <PurseSheet
            db={db}
            user={user}
            carrier={stash}
            recipients={[]}
            denominations={denominations}
            coins={coins}
            taker={taker}
            onClose={() => setStashCoinOpen(false)}
            onChanged={() => {
              purseChanged();
              setStashVersion((v) => v + 1);
              onChanged?.();
            }}
          />
        )}
      </>
    );
    return (
      <SheetScope.Provider value>
      <OverLimitScope.Provider value={overLimit}>
        <h1 className={inBar ? 'visually-hidden' : 'pack__title'}>{stash.name}</h1>
        <ErrorToast message={problem} />
        <StashScreen
          db={db}
          user={user}
          campaign={campaign}
          stash={stash}
          lines={stashLines}
          allLines={loaded.lines}
          carriers={carriers}
          setting={loaded.setting}
          takers={takers}
          takerId={taker.actorId}
          onTaker={setTakerId}
          room={<LoadSummary load={loadOf(taker)} rules={rules} from={loaded.setting.encumbranceFrom} levelsPopUp />}
          list={(rowNote, rowEnd) => (
            <CarrierItems
              equip={stored?.equip}
              carrier={stash}
              lines={stashLines}
              mode={mode}
              rules={rules}
              user={user}
              campaign={campaign}
              others={others(stash)}
              open={open}
              setOpen={setOpen}
              busy={busy}
              gearOpen
              setGearOpen={() => undefined}
              run={run}
              db={db}
              items={loaded.setting.items}
              charges={loaded.setting.charges}
              rechargeDefault={loaded.rechargeDefault}
              onNote={setNote}
              hidden={loaded.hidden}
              packs={loaded.setting.packs}
              setting={loaded.setting}
              categoryName={categoryName}
              rowNote={rowNote}
              rowEnd={rowEnd}
            />
          )}
          coin={coinRow}
          onTake={(line, qty) => void take(line, qty)}
          onPutIn={() => openAdding(stash)}
          side={side}
          version={logVersion + stashVersion}
          stored={storedTab?.stash}
          onChanged={() => {
            void load().then((fresh) => fresh && setLoaded(fresh));
            onChanged?.();
          }}
        />
        {addItem}
      </OverLimitScope.Provider>
      </SheetScope.Provider>
    );
  }
  const layout = !wide ? 'pack' : carrierId === null ? 'pack pack--wide pack--inventory' : side ? 'pack pack--wide pack--beside' : 'pack pack--wide pack--two';

  return (
    // Every pop-up on the Pack is a Sheet (plan m5b-players-screens-standard A4): up from the bottom on a phone.
    <SheetScope.Provider value>
    <OverLimitScope.Provider value={overLimit}>
    <section className={layout} aria-label={mine ? `${possessive(mine.name)} pack` : 'Party Stash'}>
      {/* Got it's and Carrying treasure's refusals: the pop-up from the tapped button (92-8; review Important 5). */}
      {blocked.sheet}
      {carrierId === null && (
        <div className="pack__actions pack__whose" role="group" aria-label="Whose pack">
          {/* The Party stash first, then each character (ruled 2026-10-24: "Inventory"). */}
          {[...carriers.filter((c) => c.locationId !== null), ...carriers.filter((c) => c.locationId === null)].map((c) => (
            <button
              key={c.actorId ?? c.locationId}
              type="button"
              className="button-secondary"
              aria-pressed={(c.actorId ?? null) === showing}
              onClick={() => {
                setShowing(c.actorId);
                setOpen(null);
              }}
            >
              {c.name}
            </button>
          ))}
        </div>
      )}
      <h1 className={inBar ? 'visually-hidden' : 'pack__title'}>{mine ? `${possessive(mine.name)} pack` : 'Party Stash'}</h1>
      {!side && summary}
      <div className="pack__list" ref={listRef}>
      <ErrorToast message={problem} />

      {tabView ? (
        <PackTabList view={tabView} sort={sort} onSort={setSort} rows={tabRows} mode={mode} categoryName={categoryName}
          onOpen={openOnTab}
          somethingAtHand={atHand}
          containerNote={mode === 'armour' ? null : rules.containers === 'add' ? 'adds capacity' : 'holds things; doesn’t add capacity'}
        />
      ) : (
      <>
      {pinnedLines.length > 0 && (
        <section className="pack__group pack__group--at-hand" aria-label="At hand">
          <div className="pack__group-head">
            <h2 className="pack__group-title">At hand</h2>
            <span className="auth__meta">{itemCount(pinnedLines.length)}</span>
          </div>
          <CarrierItems
            equip={stored?.equip}
            carrier={main}
            lines={pinnedLines}
            allLines={carriedLines}
            mode={mode}
            rules={rules}
            user={user}
            campaign={campaign}
            others={others(main)}
            open={open}
            setOpen={setOpen}
            busy={busy}
            gearOpen
            setGearOpen={() => undefined}
            run={run}
            db={db}
            items={loaded.setting.items}
            charges={loaded.setting.charges}
            rechargeDefault={loaded.rechargeDefault}
            onNote={setNote}
            hidden={loaded.hidden}
            packs={loaded.setting.packs}
            setting={loaded.setting}
            flat
            atHand
            light={light}
            weaponLine={weaponLine}
            weaponBreakdown={weaponBreakdown}
            weaponRolls={weaponRolls}
            newLines={newLines}
          />
        </section>
      )}
      {(restLines.length > 0 || pinnedLines.length === 0) && (
      <CarrierItems
        equip={stored?.equip}
        carrier={main}
        lines={restLines}
        allLines={carriedLines}
        mode={mode}
        rules={rules}
        user={user}
        campaign={campaign}
        others={others(main)}
        open={open}
        setOpen={setOpen}
        busy={busy}
        gearOpen={gearOpen}
        setGearOpen={setGearOpen}
        run={run}
        db={db}
        items={loaded.setting.items}
        charges={loaded.setting.charges}
        rechargeDefault={loaded.rechargeDefault}
        onNote={setNote}
        hidden={loaded.hidden}
        packs={loaded.setting.packs}
          setting={loaded.setting}
        categoryName={categoryName}
        tinyCategories={loaded.setting.tinyCategories ?? NO_TINY}
        newLines={newLines}
        // Only for the GM's line in the GM's view (a weapon's true figure, pg32-4): a row here draws no rolls.
        weaponRolls={playerView ? weaponRolls : undefined}
      />
      )}
      {waitingLines.length > 0 && (
        // One-offs waiting for the GM (ruled 2026-10-24): not in the pack, and counting for nothing until approved. A
        // card with the warning sign (plan C) that opens their list as a sheet.
        <WaitingCard names={waitingLines.map((l) => l.name)} onOpen={() => setWaitingShown(true)} />
      )}
      </>
      )}
      {waitingShown && waitingLines.length > 0 && (
        <Dialog label="Waiting for the GM" onClose={() => setWaitingShown(false)}>
          <section aria-label="Waiting for the GM">
            <CarrierItems
              equip={stored?.equip}
              carrier={main}
              lines={waitingLines}
              mode={mode}
              rules={rules}
              user={user}
              campaign={campaign}
              others={[]}
              open={open}
              setOpen={setOpen}
              busy={busy}
              gearOpen
              setGearOpen={() => undefined}
              run={run}
              db={db}
              items={loaded.setting.items}
              charges={loaded.setting.charges}
              rechargeDefault={loaded.rechargeDefault}
              onNote={setNote}
              hidden={loaded.hidden}
              packs={loaded.setting.packs}
          setting={loaded.setting}
              flat
            />
          </section>
        </Dialog>
      )}

      {/* The foot (85-A1): Make an item (the make sheet, 85-D1, MG-2), then Add item, the accent. */}
      <PackFoot onAdd={mayChangeCarrier(user, main) ? () => openAdding(main) : null} onMake={mayChangeCarrier(user, main) ? () => openAdding(main, true) : null} />
      </div>
      {addItem}
      {gearSheets}
      {side && createPortal(<PackDress>{summary}</PackDress>, side)}
      {askCharges && (
        <ChargesDialog
          line={askCharges}
          entry={entryByRef(loaded.setting.items.filter((e) => e.packId === askCharges.sourcePackId), 'item', askCharges.sourceEntryId) ?? null}
          rules={loaded.setting.charges}
          campaignId={campaign.id}
          busy={busy}
          onDone={() => setAskCharges(null)}
          run={run}
          db={db}
          user={user}
          carrier={carriers.find((c) => (askCharges.actorId ? c.actorId === askCharges.actorId : c.locationId === askCharges.locationId)) ?? main}
        />
      )}
    </section>
    </OverLimitScope.Provider>
    </SheetScope.Provider>
  );
}
