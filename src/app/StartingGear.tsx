// The Gear step (M5b step 0c, slice 5; design/rulings/m5b-0c-creation-rebuild-2026-11-01.md cr-14; mockup
// creation/06-gear), on the creation step shell: the starting money (the pack's dice, rolled at the table and typed),
// the class's kits as pick rows (contents in one line, cost, weight, page; the row opens what's in it and where it
// lands), a rolled kit's rolls as range-first rows tapped one per roll (the app never rolls; when every roll is tapped
// the kit is taken), Browse the shop › (the Add item sheet's creation variant: Gold to spend, Undo last, Done
// shopping), and a tally of spent, left and the load with its tier live from the campaign's encumbrance rule. Each
// take or buy lands in the pack at once with Undo, and is saved, so nothing is lost if the app closes. Next checks
// only overspending (and that the money roll was typed). It reopens from the review with what was bought (no step
// counter there). A kit's things land where Add item would put them (ruled 2026-10-26); before approval, putting
// something back refunds its full price (ruled 2026-10-26).
// Follow-up A (cf-4, ruled 2026-11-02): the setting's `startingEquipment` is a Given group at the top (ticked, never
// put back here, in the pack and so in the load), and Browse the shop is absent when `startingGear.shop` is false.
import { packAndPage, sourceWords } from '../modules/library/sourceTitles.ts';
import { useEffect, useEffectEvent, useId, useRef, useState } from 'react';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import { withThe } from '../core/nameWords.ts';
import { draftRollLabel, recordRoll } from '../core/rolls.ts';
import type { Db } from '../core/supabase.ts';
import type { EncumbranceMode } from '../core/campaignSettings.ts';
import type { CharacterRef } from '../modules/characters/commands.ts';
import {
  classGearOf,
  classItems,
  coinsOf,
  entryMoneyOf,
  gearContextOf,
  gearHint,
  gearProblem,
  givenGearOf,
  givenPicksOf,
  kindredItems,
  kitContents,
  kitPrice,
  kitRolls,
  kitsOffered,
  kitsToPick,
  kitTaken,
  moneyCoin,
  noRollPicks,
  pickFootWords,
  pickFull,
  pickNames,
  pickRowWords,
  pickRows,
  pickTitle,
  piecesName,
  piecesOf,
  piecesWords,
  priceOf,
  purchasesOf,
  boughtRows,
  takeOneOut,
  shopPurchase,
  rangeWords,
  readMoney,
  settleTitle,
  shortOf,
  showMoney,
  gearHelp,
  shopOpen,
  startingEquipment,
  startingPicks,
  weightWords,
  type GearPick,
  type KitItem,
  gearSignature,
  type Purchase,
} from '../modules/characters/startingGear.ts';
import { isKitContainer, kitGroups, placeKit, type KitPiece, type PlacedPiece } from '../modules/characters/kitPlaces.ts';
import { raceAsPlayed } from '../modules/characters/creation.ts';
import { SPECIAL_NOTE, withStepApprovals, type SpecialApproval } from '../modules/characters/creationSteps.ts';
import { diceAverage, diceRange, diceTimes, diceWithoutCoin, outsideDice } from '../modules/characters/creationRules.ts';
import type { CarriedLoad } from '../modules/inventory/encumbrance.ts';
import { loadInventory, loadInventorySettings, type InventoryLine } from '../modules/inventory/inventory.ts';
import { chargesOf } from '../modules/inventory/charges.ts';
import type { ScoreRecord } from '../modules/characters/scores.ts';
import { loadLimitScores } from '../modules/inventory/limitScores.ts';
import { characterLoad, readCarried } from '../modules/inventory/carriedReading.ts';
import { readLoadThings } from '../modules/inventory/loadThings.ts';
import { isContainer } from '../modules/inventory/packView.ts';
import { equipPlan, handsOf } from '../modules/inventory/wieldHands.ts';
import { loadTreasureSwitch, type TreasureSwitch } from '../modules/inventory/treasureSwitch.ts';
import { loadPurse, type Coins } from '../modules/inventory/purse.ts';
import { entriesInPlay } from '../modules/library/optionGate.ts';
import { entryByRef, idsOfEntry, type ResolvedEntry, resolveReplaced } from '../modules/library/stack.ts';
import { AddItem } from './AddItem.tsx';
import { forSale } from '../modules/library/forSale.ts';
import { bundleOf, copyOf } from './itemCopy.ts';
import { classGear, classGearDue, garb, garbDue, give, idsOnce, notBoughtWords, picks as picksTo, putBack, take, trinket as trinketTo } from './gearChanges.ts';
import { gearOf } from './gearOf.ts';
import { packWith, type OwedGroup, type Rec } from './gearOwed.ts';
import { changeGear, dropWaiting, finishGear, gearClock, gearNow, openGear, owedSince, useGear, type GearChange } from './gearSaves.ts';
import type { ShopBuy } from './shopMode.ts';
import type { CampaignSetting } from '../modules/library/settingInPlay.ts';
import { handsFor, withHandsFor, type EquipContext } from './equipAsItem.ts';
import { equipCheckWith, loadEquipContext } from './EquipWarning.tsx';
import { LoadSummary } from './LoadSummary.tsx';
import { hasLoadSheet, LoadSheet } from './packPage/LoadSheet.tsx';
import { registry } from './services.ts';
import { SmallName } from '../ui/SmallName.tsx';
import { ApprovalFold, AverageStepper, CreationStep, DetailRow, DetailTiles, EntryPanel, FoldedGroup, PickGroup, PickRow, PickTableSheet, RolledPicks, RollSequence, type BookTapRow, type LongTable, type RolledPick, type RollSequenceRow } from '../ui/creation.tsx';
import { dieOf, RollRow } from '../ui/dice.tsx';
import { WarningLine } from '../ui/parts.tsx';
import { fromLabel, LONG_ROWS, rowBands, trinketName, trinketOf, typedRow } from '../modules/characters/kindredTables.ts';
import { creationTablesOf, OneTableSheet } from './KindredTables.tsx';
import { useToast, useToastSwap } from '../ui/ToastHost.tsx';
import { tappedButton, useRefusal } from '../ui/refusal.tsx';
import { blurbOf } from '../modules/characters/creationGuide.ts';
import { patronGarbGiven } from './patronGarb.ts';
import { garbMissingLine } from '../modules/characters/patrons.ts';
import { plainTrimmed } from '../modules/library/linkMarks.ts';

type Picks = (number | undefined)[][];


/** A one-off line (rc-3: a `{ name }` line) as an entry the step can place: no library item, no data. */
const oneOffEntry = (name: string): ResolvedEntry => ({ kind: 'item', packEntryId: `one-off:${name}`, name, data: {}, packId: '', alsoIn: [], preferred: false }) as unknown as ResolvedEntry;
/** A kit whose new rolls could not be taken after the old one went back (#2111; Francis, 2026-12-30). */
const KIT_BACK = 'The kit was put back. Pick it again.';
/** How many times a roll is made, in words: "twice", "3 times". */
const timesWords = (n: number) => (n === 2 ? 'twice' : `${n} times`);
const isOneOff = (entry: ResolvedEntry) => entry.packEntryId.startsWith('one-off:') && !entry.entryId;

/** `qty` single pieces of an entry as `weightWords` weighs them: a bundle's weight is for the whole bundle (07, bundle). */
const weighed = (entry: ResolvedEntry, qty: number) => {
  const { weightCoin, slots, stack } = copyOf(entry);
  return { weightCoin, slots, qty, perUnits: bundleOf(entry), stack };
};

/** The money roll already recorded: the record's `moneyRecorded`; a record from before the Gear step recorded its starting money when it was made. */
function recordedMoney(record: Record<string, unknown>): number | null {
  if ('moneyRecorded' in record) return typeof record.moneyRecorded === 'number' ? record.moneyRecorded : null;
  return typeof record.startingMoney === 'number' ? record.startingMoney : null;
}

export function StartingGear({
  db,
  user,
  setting,
  character,
  name,
  classRef,
  raceRef = null,
  patronGarb = null,
  moneyRoll,
  money,
  onMoney,
  creation,
  title,
  counter,
  why,
  help,
  onBack,
  onDone,
  onLater,
}: {
  db: Db;
  user: CurrentUser;
  setting: CampaignSetting;
  character: CharacterRef;
  name: string;
  classRef: string;
  /** The character's kindred, whose `startingItems` join the Given group (cs-2); null or left out without one. */
  raceRef?: string | null;
  /** The setting's roll ("3d6 × 10 gp"), for its prompt and its coin; '' when the setting has none. */
  moneyRoll: string;
  /** The money as typed (kept by the caller, so Back keeps it). */
  money: string;
  onMoney: (text: string) => void;
  /**
   * The holy garb the character's patron gives free at this level (December 1a; pt-6: every tier reached), from
   * patronGarb.ts; null or left out without a patron. Given once, as the Given group is; a changed patron's garb is
   * taken back out and the new one's put in when the step next opens.
   */
  patronGarb?: { id: string; name: string; said: string; itemIds: string[]; words: Map<string, string> } | null;
  /** The character's creation record; what's spent and bought is saved into it. */
  creation: Record<string, unknown>;
  title: string;
  /** "Step N of M" in creation; left out when it reopens from the review. */
  counter?: { at: number; of: number };
  why: string;
  /** The pack's own help for the step; null falls back to the app's (cw-4), by what the step offers. */
  help: string | null;
  /** Back, with the record as saved. */
  onBack: (creation: Record<string, unknown>) => void;
  /** Next (after its check), with the record as saved. */
  onDone: (creation: Record<string, unknown>) => void;
  /**
   * No longer called (T2, cts-1): Next took marks not yet taken, and its Undo ran after the step had gone on (cs-42);
   * marks now live only in the pick table's sheet (the plan's ⚑ 3). Kept so Characters.tsx, outside this row's files,
   * still type-checks; a follow-up drops it there and here.
   */
  onUndone?: (creation: Record<string, unknown>) => void;
  /** Decide later: the record as saved; left out when the step is required or it reopens from the review. */
  onLater?: (creation: Record<string, unknown>) => Promise<void>;
}) {
  const id = useId();
  const coins = coinsOf(setting.rulesSets);
  const unit = moneyCoin(moneyRoll, coins);
  const show = (base: number) => showMoney(base, coins, unit);
  // The record with every tap made to it, saved or on its way (gearSaves.ts): the screen, the prices and the load read it.
  // Only items in play: a kit, given or picked line naming one an option switches off is left out (of-3), like one the setting lacks.
  // An id another pack has since renamed finds the new entry (its `replaces`; A-D12, #364).
  const item = (itemId: string) => resolveReplaced(entriesInPlay(setting.items), 'item', itemId);
  const gear = gearOf(db, user, character, setting, (message) => toast({ text: message, error: true }));
  const { packTick, read: gearRead } = useGear(gear);
  const record = gearNow(gear, creation);
  const spent = typeof record.spentBase === 'number' ? record.spentBase : 0;
  const bought = purchasesOf(record.bought);
  // A rolled kit's tapped rows, per kit (Back keeps them through the record's purchases).
  const [rollPicks, setRollPicks] = useState<Record<string, Picks>>(() => Object.fromEntries(purchasesOf(creation.bought).flatMap((p) => (p.kitId && p.picks ? [[p.kitId, p.picks]] : []))));
  // A kit's rolls open as a Roll sequence (cw-11, Design's answer 3): the kit, the step it's on, the taps so far, and
  // what the status line says when Next or a closed row needs explaining. Nothing is kept until Done.
  // `only`: Change on one roll in the kit's entry (Francis, retest 2): the sequence opens at that roll alone, and Done keeps it.
  const [rolling, setRolling] = useState<{ kitId: string; at: number; picks: Picks; said: string | null; only?: boolean } | null>(null);
  const [opened, setOpened] = useState<string | null>(null);
  const [shopping, setShopping] = useState(false);
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  // A refusal says why from the tapped button, until the next tap (page 92 part 2, 92-8). A save's error comes back
  // from the button the tap that started it pressed, while it is still on screen; else it is the error toast (92-10).
  const { tip, refuse, failed } = useRefusal();

  // Starting coin (cw-11, Design's answer 2): the stepper starts at the setting's usual (the money dice's average,
  // rounded down, times its "× N") until the player steps or types it. Untouched, the record says so (`moneyTouched: false`, read by slice D's `coinRolled`), so
  // the review and the GM's card read "100, the usual (not rolled)", and no roll is recorded; touched, it was rolled.
  // A record from before this kept a typed number: rolled.
  const usual = moneyRoll ? diceAverage(moneyRoll) : null;
  const [touched, setTouched] = useState(() => money.trim() !== '' && !(creation.moneyTouched === false && readMoney(money) === creation.startingMoney));
  // Whether the coin was set on this device: else the record's stands, which another device may have changed (#1986).
  const [coinHere, setCoinHere] = useState(() => money.trim() !== '' && readMoney(money) !== creation.startingMoney);
  const coinKept = !coinHere && typeof record.startingMoney === 'number' ? record.startingMoney : null;
  const moneyShown = coinKept !== null ? String(coinKept) : !touched && usual !== null && money.trim() === '' ? String(usual) : money;
  useEffect(() => {
    if (coinKept !== null && money.trim() !== '' && readMoney(money) !== coinKept) onMoney(String(coinKept));
  }, [coinKept, money, onMoney]);
  const isUsual = !(coinKept !== null ? record.moneyTouched !== false : touched) && usual !== null && readMoney(moneyShown) === usual;

  const moneyNow = readMoney(moneyShown);
  // As the step opened, for From the review's Back to review while nothing changed (P22; the creation follow-up).
  const [openedWith] = useState(() => gearSignature(creation, { shown: moneyShown, usual: isUsual }));
  /**
   * A coin the dice can't give (final drafts D, Francis 2026-11-06: "I put 19 gold when the max is 18"): the row says so
   * with the sign and the limit, Next explains and goes on, and the GM's card shows it as an exception. Never clamped.
   */
  const outside = (value: number | null, isUsualNow: boolean) => (moneyRoll && !isUsualNow ? outsideDice(moneyRoll, value) : null);
  const coinOutside = outside(moneyNow, isUsual);
  /** The coin's exception for the GM (the existing flagged-pick path, step `gear`): one while it's outside the dice. */
  const coinApproval = (value: number | null, isUsualNow: boolean): SpecialApproval[] => {
    const range = diceRange(moneyRoll);
    return outside(value, isUsualNow) && range && value !== null
      ? [{ step: 'gear' as const, entryId: 'starting-coin', name: `Starting coin ${value}`, requirement: `${diceWithoutCoin(moneyRoll)} gives ${range.min} to ${range.max}` }]
      : [];
  };
  /** The coin typed or stepped (touched: it was rolled). The step is the roll's "× N"; never below 0, and 0 says why. */
  const setCoin = (text: string) => {
    setTouched(true);
    setCoinHere(true);
    taps.current += 1;
    onMoney(text);
  };
  const stepCoin = (by: 1 | -1) => {
    const now = moneyNow ?? usual ?? 0;
    const step = diceTimes(moneyRoll);
    if (by < 0 && now <= 0) return refuse('Starting coin can’t go below 0.');
    const next = Math.min(999999, Math.max(0, now + by * step));
    if (next === now) return refuse('That’s as high as starting coin goes here: type it if you rolled more.');
    setCoin(String(next));
  };
  // Coins a trait-list entry adds (rc-2 `money`, kept on the record by list), in the money's coin.
  const extraMoney = entryMoneyOf(record);
  const left = ((moneyNow ?? 0) + extraMoney) * unit.valueInBase - spent;
  // Refunds only before approval; after, gear changes go through the Pack (ruled 2026-10-26).
  const refunds = character.approval !== 'approved';
  // A kit gated by an optional rule that's off isn't offered (a quick-equipment kit; ct-10; the shared reader, of-3).
  const kitEntries = entriesInPlay(setting.all).filter((e) => e.kind === 'startingKit');
  // A class with no kit of its own is offered every kit, each needing the GM's special approval (after-test A4).
  const { kits, special: specialKits } = kitsOffered(kitEntries, classRef);
  const className = entryByRef(setting.all, 'class', classRef)?.name ?? 'your class';
  /** The special approvals the kits taken need (after-test A4): one per kit taken that isn't the class's own. */
  const kitApprovals = (taken: readonly Purchase[]): SpecialApproval[] =>
    specialKits
      ? taken.flatMap((p) => {
          const kit = (entryByRef(kits, 'startingKit', p.kitId) ?? (p.kitId ? undefined : kits.find((k) => p.label === k.name)));
          return kit ? [{ step: 'gear' as const, entryId: kit.packEntryId, name: kit.name, requirement: `${className} has no kit of its own` }] : [];
        })
      : [];
  const raceEntry = raceRef ? (entryByRef(setting.all, 'race', raceRef) ?? null) : null;
  const classEntry = entryByRef(setting.all, 'class', classRef) ?? null;
  // What a kit line depends on (cs-6, G-88): the size and armour substitutes of the kindred as the class plays it,
  // and the class (eq-9: a kit roll with `forClasses` shows only to those classes).
  const ctx = gearContextOf(
    raceAsPlayed(raceEntry, classEntry)?.data,
    (id) => item(id)?.name,
    classRef,
    (id) => {
      const found = item(id);
      return found ? (piecesName(found.data) ?? undefined) : undefined;
    },
  );
  // A line the setting has (a one-off by name, rc-3, has no library item: it waits for the GM like any player one-off).
  const entriesOf = (lines: KitItem[]) =>
    lines.flatMap((l) => {
      if (!l.itemId) return l.name ? [{ entry: oneOffEntry(l.name), qty: l.qty }] : [];
      const found = item(l.itemId);
      return found ? [{ entry: found, qty: l.qty, ...(l.units !== undefined ? { units: l.units } : {}) }] : [];
    });
  const words = (lines: KitItem[]) =>
    entriesOf(lines)
      // Single pieces by their own name (a kit's `units` line: "4 iron rations", not "Rations · 4", which reads as 4 bundles).
      .map((l) => (l.units !== undefined ? piecesWords(l.entry.name, l.entry.data, l.units) : l.qty > 1 ? `${l.entry.name} ×${l.qty}` : l.entry.name))
      .join(', ');
  /** One summed line of a pick table, as the pack names it ("Eel hooks ×2", "3 tallow candles"); none when the setting lacks it. */
  const nameOf = (line: KitItem) => words([line]) || undefined;
  const priced = (entry: ResolvedEntry) => priceOf(entry.data.value, coins, unit);
  // No shop when the setting says so (cf-4: `startingGear.shop` false, resolved for the campaign's options).
  const shop = moneyRoll && shopOpen(setting.rulesSets) ? entriesInPlay(setting.items).filter((e) => forSale(e) && priced(e) !== null) : [];
  // What everyone starts with (cf-4, 07 `startingEquipment`): the Given group, put in the pack once, never taken back here.
  // The kindred's starting items join them (cs-2), as the class plays the kindred (a kindred-class replaces them, cs-4).
  const fromSetting = entriesOf(startingEquipment(setting.rulesSets, ctx));
  const fromKindred = entriesOf(kindredItems(raceAsPlayed(raceEntry, classEntry)?.data));
  const given = [...fromSetting, ...fromKindred];
  // The class's own things (#2674), given once each and kept apart on the record (`classGear`): a changed class takes them
  // back. Of a choice, only what the setting has is offered, and one thing alone is no choice; its own thing is given until the player picks another.
  const ofClass = classItems(classEntry?.data, ctx);
  const offered = ofClass.choices.flatMap((choice) => {
    const own = choice.options[choice.preset]!;
    const options = choice.options.flatMap((line) => entriesOf([line]).map((one) => ({ ...one, own: line === own })));
    const start = options.find((one) => one.own) ?? options[0];
    return start ? [{ name: options.map((one) => one.entry.name).join(' or '), options, start }] : [];
  });
  const classChoices = offered.filter(({ options }) => options.length > 1);
  const fromClass = [...entriesOf(ofClass.items), ...offered.filter(({ options }) => options.length === 1).map(({ start }) => start)];
  // Which line of the class's each fills, by its own item; a second line of the same item is numbered.
  const classSlots = (() => {
    const seen = new Map<string, number>();
    return [...fromClass, ...classChoices.map((choice) => choice.start)].map((thing) => {
      const nth = (seen.get(thing.entry.packEntryId) ?? 0) + 1;
      seen.set(thing.entry.packEntryId, nth);
      const numbered = (itemId: string) => (nth > 1 ? `${itemId}#${nth}` : itemId);
      return { thing, slot: numbered(thing.entry.packEntryId), slotIds: idsOfEntry(thing.entry).map(numbered) };
    });
  })();
  /** What the pack holds for a choice: the one picked, else the one given with it. */
  const classPicked = (n: number) => {
    const { options, start } = classChoices[n]!;
    const had = classGearOf(record).find((one) => classSlots[fromClass.length + n]!.slotIds.includes(one.slot));
    return Math.max(0, options.findIndex(({ entry }) => (had ? idsOfEntry(entry).includes(had.item) : entry === start.entry)));
  };
  // The patron's garb (December 1a): the items of every tier reached, free, in their own group. An id no attached
  // pack has is left out, like any given line the setting lacks.
  const fromPatron = patronGarb ? entriesOf(startingEquipment([{ startingEquipment: patronGarb.itemIds }], ctx)) : [];
  // A garb item this device can't find is named on the step, never dropped silently (the review of #636): the pack
  // that holds it isn't attached, or an option switches it off.
  const garbMissing = patronGarb ? [...new Set(patronGarb.itemIds)].filter((itemId) => !item(itemId)) : [];
  // The setting's given picks (of-11, G-83: "up to 4 from the adventuring items"): rows of a table players can read.
  const tablesInPlay = entriesInPlay(setting.all).filter((e) => e.kind === 'table');
  const gearPicks = startingPicks(setting.rulesSets).flatMap((pick) => {
    const table = entryByRef(tablesInPlay, 'table', pick.tableId);
    const rows = table ? pickRows(table.data, ctx) : [];
    return table && rows.length > 0 ? [{ pick, table, rows }] : [];
  });
  const kitOf = (p: Purchase) => (entryByRef(kits, 'startingKit', p.kitId) ?? (p.kitId ? undefined : kits.find((k) => p.label === k.name)));
  const kitsTaken = bought.filter((p) => kitOf(p)).length;
  /**
   * How many kits may be taken (07 `creation.kits.pick`, 1 when absent). Past it (Design, 2026-11-07): never blocked,
   * but said: the footer carries the sign ("2 kits, 1 allowed"), Next explains and goes on, and the GM sees it as an
   * exception through the flagged-pick path (step `gear`), like a coin outside the dice.
   */
  const kitsAllowed = kitsToPick(setting.rulesSets);
  const kitsOverWords = (n: number) => `${n} kits, ${kitsAllowed} allowed`;
  const kitsOverApproval = (taken: readonly Purchase[]): SpecialApproval[] => {
    const n = taken.filter((p) => kitOf(p)).length;
    return n > kitsAllowed ? [{ step: 'gear' as const, entryId: 'kits-over', name: `${n} kits`, requirement: `Your setting allows ${kitsAllowed}` }] : [];
  };
  const kitsOver = kitsTaken > kitsAllowed;
  /** What a taken kit gave (final drafts D): "9 items: leather, spear (rolled), lantern", the rolled parts marked. */
  const gaveWords = (kit: ResolvedEntry, picks: number[][]) => {
    const fixed = entriesOf(kitContents(kit.data, ctx)).map((l) => (l.units !== undefined ? piecesWords(l.entry.name, l.entry.data, l.units) : l.qty > 1 ? `${l.entry.name} ×${l.qty}` : l.entry.name));
    const rolledLines = kitTaken(kit.data, picks, ctx).slice(kitContents(kit.data, ctx).length);
    const rolled = entriesOf(rolledLines).map((l) => `${l.units !== undefined ? piecesWords(l.entry.name, l.entry.data, l.units) : l.qty > 1 ? `${l.entry.name} ×${l.qty}` : l.entry.name} (rolled)`);
    const all = [...fixed, ...rolled];
    const count = entriesOf(kitTaken(kit.data, picks, ctx)).reduce((n, l) => n + l.qty, 0);
    return all.length === 0 ? '' : `${count} ${count === 1 ? 'item' : 'items'}: ${all.join(', ')}`;
  };
  const takenOf = (kit: ResolvedEntry) => bought.find((p) => (p.kitId ? idsOfEntry(kit).includes(p.kitId) : p.label === kit.name));
  const itemsBought = bought.filter((p) => !kitOf(p));
  const sourceOf = (entry: ResolvedEntry) => {
    const pack = setting.packs.find((p) => p.packId === entry.packId);
    const page = sourceWords(entry.data.source);
    // The page alone when it names its book already (07 meta.sourceTitles, retest 4 T6).
    return packAndPage(pack?.shortName ?? pack?.name ?? '', page, pack?.sourceTitles);
  };

  // What the character already has, the class checks, the campaign's encumbrance mode and the GM's Carrying treasure
  // switch (C-D2; unread follows the pack, as the Pack tab does): read again after each change.
  const [pack, setPack] = useState<{ context: EquipContext | null; lines: InventoryLine[]; readAt: number; mode: EncumbranceMode; treasureSwitch: TreasureSwitch; purse: Coins | null; scores: ScoreRecord | null } | null>(null);
  // Whether the pack has been read once, and who waits for that (Next tapped before it, #1986).
  const packRead = useRef(false);
  const packWaits = useRef<(() => void)[]>([]);
  const encumbrance = setting.encumbrance;
  const endPackWaits = () => {
    packRead.current = true;
    for (const go of packWaits.current.splice(0)) go();
  };
  useEffect(() => {
    let current = true;
    const readAt = gearClock();
    void Promise.all([loadEquipContext(db, user.id, character.campaignId, character.id), loadInventory(db, character.campaignId), loadInventorySettings(db, character.campaignId), loadTreasureSwitch(db, character.id).catch(() => null), loadPurse(db, character.campaignId, character.id).catch(() => null), loadLimitScores(db, character.campaignId, encumbrance, character.id).catch(() => null)]).then(([context, inventory, settings, treasureSwitch, purse, scores]) => {
      if (!current) return;
      setPack({ context, lines: (inventory?.lines ?? []).filter((l) => l.actorId === character.id), readAt, mode: settings?.mode ?? 'none', treasureSwitch, purse, scores: scores?.get(character.id) ?? null });
    }).catch(() => current && endPackWaits());
    return () => {
      current = false;
    };
  }, [db, user.id, character.campaignId, character.id, packTick, encumbrance]);
  // Each opening of the step reads the record again, and does what it still owes the pack.
  const openStep = useEffectEvent(() => void openGear(gear));
  useEffect(() => openStep(), [db, user.id, character.campaignId, character.id]);
  // The pack with what is still on its way: the load, the hands and the bags as the taps leave them.
  // Each with the hands it takes for this character (#2651).
  const mine = pack ? withHandsFor(pack.context, packWith(pack.lines, owedSince(gear, record, pack.readAt), gear.itemOf, { campaignId: character.campaignId, actorId: character.id })) : [];
  const mode = pack?.mode ?? 'none';
  const rules = encumbrance;
  // The load tier, live (cr-14): what the pack holds now, in the campaign's mode, as the Pack screen counts it (C-D1).
  const treasureSwitch = pack?.treasureSwitch ?? null;
  // Their own coin weighs too (FB-11): a draft has none, an approved character's purse counts.
  const carried = { campaign: characterLoad(rules, mode, character.id, treasureSwitch), lines: mine, carrierId: character.id, purse: pack?.purse ?? null, scores: pack?.scores ?? null };
  const load: CarriedLoad = readCarried(carried).load;
  const hasBackpack = mine.find(isContainer) ?? null;
  const asLine = (piece: KitPiece<ResolvedEntry>, n: number) =>
    ({ id: `kit-${n}`, name: piece.name, details: piece.data, sourceEntryId: piece.item.packEntryId, equipped: true }) as unknown as InventoryLine;
  const handsOn = (had: InventoryLine[]) => had.filter((l) => l.equipped && (l.details.slot === 'hand' || l.details.slot === 'shield')).reduce((n, l) => n + handsOf(l), 0);
  /** The hands a thing of the setting takes for this character by its own rule (#2651); nothing without one. */
  const takes = (item: ResolvedEntry): Pick<InventoryLine, 'handsFor'> => {
    const hands = handsFor(pack?.context, asLine({ item, name: item.name, qty: 1, data: item.data }, -1));
    return hands === null ? {} : { handsFor: hands };
  };

  /** Where a kit's things land, beside what the character has (`had`): the class checks (A10) and the setting's equip warnings decide what goes on. */
  function placed(entries: { entry: ResolvedEntry; qty: number; units?: number }[], had: InventoryLine[] = mine) {
    // `units` counts single pieces (G-92: 10 arrows from a quiver of 20), else whole items or bundles.
    const pieces = entries.map(({ entry, qty, units }) => ({ item: entry, name: entry.name, qty: piecesOf({ itemId: entry.packEntryId, qty, ...(units !== undefined ? { units } : {}) }, bundleOf(entry)), data: entry.data, ...takes(entry) }));
    return placeKit(
      pieces,
      (piece, on) => {
        const check = equipCheckWith(pack?.context ?? null, asLine(piece, -1), [...had, ...on.map(asLine)]);
        const said = [...check.blocked, ...check.warnings.map((w) => w.message || 'Your setting warns about this.'), ...(check.stopsCasting ? [check.stopsCasting.reason] : [])];
        return said.length > 0 ? said.join(' ') : null;
      },
      { armour: had.some((l) => l.equipped && l.details.slot === 'armour'), shield: had.some((l) => l.equipped && l.details.slot === 'shield'), hands: handsOn(had), container: had.some(isContainer) },
    );
  }
  /**
   * A kit's things the class (or kindred) can't use (si-2): taken all the same, carried, never worn or held; the kit row
   * says so at the Take (mockup creation/13: "▲ Ring coat: a Reed Witch can't wear it; carried").
   */
  const cantUse = (pieces: PlacedPiece<ResolvedEntry>[]) =>
    pieces.filter((p) => (typeof p.data.slot === 'string' || !!p.data.weapon) && equipCheckWith(pack?.context ?? null, asLine(p, -1), []).blocked.length > 0);
  /** What a piece the class can't use says (si-2; mockup creation/13): "Ring coat: a Reed Witch can't wear it; carried". */
  const cantUseWords = (p: PlacedPiece<ResolvedEntry>) => `${p.name}: ${classEntry ? `${/^[aeiou]/i.test(classEntry.name) ? 'an' : 'a'} ${classEntry.name}` : 'your class'} can't ${p.data.slot === 'armour' || p.data.slot === 'shield' ? 'wear' : 'use'} it; carried`;
  /** The backpack's name: the kit's first container, else the one the character has. */
  const backpackOf = (pieces: PlacedPiece<ResolvedEntry>[]) => pieces.find((p) => p.place === 'carried' && isKitContainer(p.data))?.name ?? hasBackpack?.name ?? null;

  /** The record with the step's own parts: the coin, as it is shown now, and what needs the GM's approval. */
  function dressed(base: Rec): Rec {
    const recorded = !coinHere && typeof base.startingMoney === 'number' ? base.startingMoney : null;
    const money = recorded ?? moneyNow;
    const usualNow = recorded !== null ? base.moneyTouched === false : isUsual;
    const taken = purchasesOf(base.bought);
    const next: Rec = {
      // The kits taken that need the GM's special approval (after-test A4) go on the record with the purchases.
      ...withStepApprovals(base, 'gear', [...kitApprovals(taken), ...kitsOverApproval(taken), ...coinApproval(money, usualNow)]),
      // Which money roll was recorded (null: none yet). An older record recorded its money when it was made.
      moneyRecorded: recordedMoney(base),
      ...(money !== null ? { startingMoney: money } : {}),
      // cw-11: false while the coin is the setting's usual, never stepped or typed ("the usual, not rolled"); true once
      // stepped or typed (rolled). A record without it was typed: rolled.
      moneyTouched: !(money !== null && usualNow),
      moneyCoin: { key: unit.key, valueInBase: unit.valueInBase },
      spentBase: typeof base.spentBase === 'number' ? base.spentBase : 0,
      bought: taken,
    };
    // The coin cleared: no starting money (the purse starts at 0, ruled 2026-11-02), not the number saved before.
    if (money === null) delete next.startingMoney;
    return next;
  }
  /** The coin a record leaves, in base coins. */
  const leftOf = (base: Rec) => ((typeof base.startingMoney === 'number' ? base.startingMoney : 0) + entryMoneyOf(base)) * unit.valueInBase - (typeof base.spentBase === 'number' ? base.spentBase : 0);
  /** What a price answers instead of being paid, by every tap so far (this render may be a tap behind). */
  const shortNow = (price: number) => shortOf(price, leftOf(dressed(gearNow(gear, creation))), moneyNow !== null, show);

  // The step's toasts go with the step: an Undo tapped after it would write a record the walk no longer holds.
  const toasts = useToastSwap();
  const stepToasts = useRef<number[]>([]);
  /** The toast of each pick of one thing (`of`): a new pick there takes its place, as the older Undo would put back what was before both. */
  const pickToasts = useRef(new Map<string, number>());
  useEffect(
    () => () => {
      for (const id of stepToasts.current) toasts.take(id);
    },
    [toasts],
  );
  // The taps so far, for Next: one made while it waits is not left behind. And whether Next said already why it stays.
  const taps = useRef(0);
  const toldWhy = useRef(false);
  /** Makes a change: shown at once and saved in its turn. `undo`: said in a toast with it; `back`: a kit in place of its old one, and whether that one is out. True once it is saved. */
  async function change(what: GearChange, said?: { text: string; undo: (() => GearChange) | null; of?: string }, byTap = true, back: Promise<boolean> | null = null): Promise<boolean> {
    const button = tappedButton();
    // Said not to be bought, and shows after all: it goes back out, and the old one went with that same save (#2111).
    if (back) what.wentBack = () => toast({ text: KIT_BACK, error: true });
    if (byTap) {
      taps.current += 1;
      toldWhy.current = false;
    }
    const saving = changeGear(gear, what);
    const undo = said?.undo;
    const toastId = said
      ? toasts.show(
          {
            text: said.text,
            ...(undo
              ? {
                  onUndo: () => {
                    // Undone, it is no news that it wasn't saved.
                    delete what.buy;
                    if (!dropWaiting(gear, what)) void change(undo());
                  },
                }
              : {}),
          },
          said.of === undefined ? undefined : pickToasts.current.get(said.of),
        )
      : null;
    if (toastId !== null) stepToasts.current.push(toastId);
    if (toastId !== null && said?.of !== undefined) pickToasts.current.set(said.of, toastId);
    const end = await saving;
    if (end.ok) return true;
    if (toastId !== null) toasts.take(toastId);
    if (end.quiet) return false;
    // What was paid for says what is back (92-10); the rest why, from its button.
    if (end.notBought.some((one) => one.price > 0)) {
      // A kit rolled again that the coin no longer covers: its old one went back all the same (#2111). Not saved at all: it stayed.
      const isBack = end.notBought.some((one) => one.left !== null) && !!(await back);
      toast({ text: `${notBoughtWords(end.notBought, show, unit.label.toLowerCase())}${isBack ? ` ${KIT_BACK}` : ''}`, error: true });
    }
    else failed(end.message, button);
    return false;
  }

  /** What goes in the pack, with the ids it will have: things for a bag into `bag`, or the first bag among them (`ownBag`: that one first). */
  function toPack(pieces: PlacedPiece<ResolvedEntry>[], idOf: (what: string) => string, ownBag = false, had: InventoryLine[] = mine): { lines: Purchase['lines']; group: OwedGroup } {
    const lines = pieces.map((piece, n) => ({ id: idOf(`piece ${n}`), qty: piece.qty }));
    const own = lines[pieces.findIndex((piece) => piece.place === 'carried' && isKitContainer(piece.data))]?.id ?? null;
    const bag = (ownBag ? own : null) ?? had.find(isContainer)?.id ?? own;
    const placeOf = { carried: 'carried', container: 'bag', worn: 'on', hand: 'on' } as const;
    return {
      lines,
      group: { ...(bag ? { bag } : {}), steps: pieces.map((piece, n) => ({ kind: 'add', id: lines[n]!.id, ref: refOf(piece.item), qty: piece.qty, place: placeOf[piece.place] })) },
    };
  }
  /** The shop's buy: carried, into a bag, or on, after what is in its way comes off (an offer from an equip warning). */
  function shopBuy({ entry, qty, place, baseArmourId, replace }: ShopBuy, takeOff: InventoryLine[]) {
    const copy = copyOf(entry);
    const price = (priced(entry) ?? 0) * qty;
    // Into the hands by the two-hands rule (#1016; sc-3): past two hands it goes in carried, then on as the item sheet's
    // In hand does, so what that puts away comes back with the put-on's Undo.
    const first = takeOff.map((l) => l.id);
    const taken = takes(entry);
    const plan = equipPlan({ id: 'new', name: copy.name, category: copy.category, details: entry.data, equipped: false, ...taken }, mine, first, replace);
    const putsAway = place === 'equipped' && plan.putAway.length > 0;
    const line = crypto.randomUUID();
    // What is put on is one of them, or is in hand now: the step keeps the hands this character needs for each.
    const kept = [{ id: line, ...taken }, ...mine.filter((l) => l.equipped)].flatMap((l) => (l.handsFor === undefined ? [] : [[l.id, l.handsFor] as const]));
    // A bundle adds its units ("Torches (6)" → 6 torches).
    const units = qty * bundleOf(entry);
    const bag = place === 'equipped' || place === 'carried' ? null : place;
    const group: OwedGroup = {
      ...(bag ? { bag } : {}),
      ...(baseArmourId ? { base: baseArmourId } : {}),
      // The setting rules hide this kind of item's charges: its total will be the GM's.
      ...(setting.charges.hidden && chargesOf({ category: copy.category, details: entry.data }, setting.charges) !== null ? { hidden: true as const } : {}),
      steps: [
        ...first.map((id) => ({ kind: 'off' as const, id: crypto.randomUUID(), line: id })),
        { kind: 'add', id: line, ref: refOf(entry), qty: units, place: bag ? 'bag' : place === 'equipped' && !putsAway ? 'on' : 'carried' },
        ...(putsAway ? [{ kind: 'hold' as const, id: crypto.randomUUID(), line, first, ...(replace ? { replace } : {}), ...(kept.length > 0 ? { hands: Object.fromEntries(kept) } : {}) }] : []),
      ],
    };
    buy(shopPurchase(entry.name, qty, price, { id: line, qty: units }, units), group, show(price), putsAway && plan.words ? [plan.words] : []);
  }
  const refOf = (entry: ResolvedEntry) => (isOneOff(entry) ? `=${entry.name}` : entry.packEntryId);

  /** Takes or buys, said in a toast with Undo (06, Add item sheet, creation variant). */
  function buy(purchase: Purchase, group: OwedGroup, cost: string, said: string[] = [], back: Promise<boolean> | null = null) {
    const took = `${purchase.kitId ? 'Took' : 'Bought'} ${purchase.label}${cost === purchase.label ? (purchase.price > 0 ? ` for ${show(purchase.price)}` : ', free') : ` for ${cost}`}`;
    void change(take(purchase, { ...group, cost }, dressed, leftOf), { text: [took, ...said].join('. '), undo: refunds ? () => putBack(purchase, false, dressed) : null }, true, back);
  }
  /** Puts a purchase back, its price refunded; with `one` (caf-1), one of several. Shown in place (92-T): no toast. */
  const remove = (purchase: Purchase, one = false) => void change(putBack(purchase, one, dressed));

  // Next or Decide later on its way: a second tap on them does nothing.
  const working = useRef(false);
  async function run(work: () => Promise<unknown>) {
    if (working.current) return;
    working.current = true;
    setBusy(true);
    await work().finally(() => {
      working.current = false;
      setBusy(false);
    });
  }
  const gone = useRef(false);
  useEffect(() => {
    gone.current = false;
    return () => void (gone.current = true);
  }, []);

  // The given gear goes into the pack once, when the step first opens with the pack and the record read (where Add item
  // would put each thing, ruled 2026-10-26), as No cost; the record keeps its lines (`givenGear`) so it's never given
  // twice. The patron's garb goes in once per patron (December 1a; pt-6), after it, as No cost; the record keeps whose it
  // is and its lines (`patronGarb`). A patron changed since (from the review) has its garb taken back out; a patron taken
  // off leaves none. One that wasn't saved is tried again at Next, not by itself.
  const stuck = useRef(false);
  const garbKey = patronGarb?.id ?? '';
  const garbOf = (entry: ResolvedEntry) => ({ itemIds: idsOfEntry(entry), itemId: entry.packEntryId });
  /** The class's things as they go in: `thing` is what fills the slot. */
  function classChange(slots: typeof classSlots, pick: boolean): GearChange {
    // The thing that a pick swaps out is in nobody's way.
    const out = pick ? classGearOf(gearNow(gear, creation)).filter((one) => slots.some(({ slotIds }) => slotIds.includes(one.slot))).map(({ id }) => id) : [];
    const had = mine.filter(({ id }) => !out.includes(id));
    const pieces = placed(slots.map(({ thing }) => thing), had);
    const { group } = toPack(pieces, idsOnce(), false, had);
    // A bag is placed first, whatever the order: each piece finds its own slot by its item.
    const open = [...slots];
    const filled = pieces.map((piece, n) => {
      const { slot, slotIds } = open.splice(open.findIndex(({ thing }) => thing.entry === piece.item), 1)[0]!;
      return { ...garbOf(piece.item), slot, slotIds, qty: piece.qty, step: group.steps[n]! };
    });
    return classGear(filled, group.bag ? { bag: group.bag } : {}, pick, dressed);
  }
  function giveDue() {
    const now = gearNow(gear, creation);
    if (!gearRead || !pack || stuck.current) return;
    const tried = (what: GearChange) => void change(what, undefined, false).then((saved) => (stuck.current ||= !saved));
    if (given.length > 0 && givenGearOf(now) === null) {
      const { lines, group } = toPack(placed(given), idsOnce());
      // The garb after it, placed by what it took up (this runs again as the record changes).
      return tried(give(lines, group, dressed));
    }
    const classDue = classGearDue(now, classSlots);
    if (classDue.length > 0) return tried(classChange(classDue, false));
    if (garbDue(now, garbKey, fromPatron.map(({ entry }) => garbOf(entry)))) {
      const had = patronGarbGiven(now);
      const pieces = placed(fromPatron.filter(({ entry }) => had?.patron !== garbKey || !idsOfEntry(entry).some((itemId) => had.items.includes(itemId))));
      const { group } = toPack(pieces.map((piece) => (piece.place === 'container' ? { ...piece, place: 'carried' as const } : piece)), idsOnce());
      tried(garb(garbKey, pieces.map((piece, n) => ({ ...garbOf(piece.item), qty: piece.qty, step: group.steps[n]! })), dressed));
    }
  }
  const giveOnce = useEffectEvent(giveDue);
  useEffect(() => giveOnce(), [gearRead, pack, record, given.length, classSlots.length]);

  /** A kit taken with its rolled rows: its price checked against what's left first (answered, never greyed). */
  function takeKit(kit: ResolvedEntry, picks: number[][], back: Promise<boolean> | null = null) {
    const price = kitPrice(kit.data, coins, unit) ?? 0;
    const short = shortNow(price);
    // Rolled again: the old one is out already, so say that it is, once that is saved (#2111).
    if (short) return back ? void back.then((out) => out && toast({ text: `${short} ${KIT_BACK}`, error: true })) : refuse(short);
    const pieces = placed(entriesOf(kitTaken(kit.data, picks, ctx)));
    const { lines, group } = toPack(pieces, idsOnce(), true);
    // si-2: the toast says what the class can't use, and that it's carried.
    buy({ label: kit.name, price, lines, kitId: kit.packEntryId, picks }, group, kit.name, cantUse(pieces).map(cantUseWords), back);
  }

  /** The kit's Pick: a kit without rolls is taken at once; one with rolls opens its Roll sequence (cw-11). Picked ✓ puts it back (refunded). */
  function tapKit(kit: ResolvedEntry) {
    const taken = takenOf(kit);
    if (taken) return takeOff(kit);
    if (kitRolls(kit.data, ctx).length > 0) return openRolls(kit);
    takeKit(kit, []);
  }

  /** Take it off (and Picked ✓): the kit's things back out of the pack, its price refunded; only before approval. */
  function takeOff(kit: ResolvedEntry) {
    const taken = takenOf(kit);
    if (!taken) return;
    if (!refunds || taken.lines.length === 0) return refuse(`${kit.name} is in the pack: change it from the Pack screen.`);
    // Shown in place (92-T: a confirmation): the row is unpicked and the coin left goes up; no toast.
    remove(taken);
  }

  /**
   * The Roll sequence opens at its first step (Design's answer 3). `only`, a roll's own Change in the kit's entry
   * (Francis, retest 2, 2026-11-07): the sequence opens at that roll alone, the other taps kept as they were.
   */
  function openRolls(kit: ResolvedEntry, only?: number) {
    const taken = takenOf(kit);
    if (taken && (!refunds || taken.lines.length === 0)) return refuse(`${kit.name} is in the pack: change it from the Pack screen.`);
    const fresh = noRollPicks(kit.data, ctx);
    const was = taken ? (taken.picks ?? rollPicks[kit.packEntryId] ?? fresh) : fresh;
    setOpened(null);
    setRolling({ kitId: kit.packEntryId, at: only ?? 0, picks: fresh.map((times, i) => times.map((p, t) => was[i]?.[t] ?? p)), said: null, ...(only !== undefined ? { only: true } : {}) });
  }

  /** Done on the last step: the kit taken with what was tapped (a change puts the old one back first, refunded). */
  function finishRolls(kit: ResolvedEntry, picks: number[][]) {
    setRolling(null);
    setRollPicks({ ...rollPicks, [kit.packEntryId]: picks });
    const taken = takenOf(kit);
    takeKit(kit, picks, taken ? change(putBack(taken, false, dressed)) : null);
  }

  /**
   * ✕ (or Back on the first step) keeps nothing; a first pick says "<kit> put back" (Francis, retest 2: "not taken"
   * read oddly), with Undo opening the sequence again where it was; a change leaves the kit as it was.
   */
  function closeRolls(kit: ResolvedEntry) {
    const was = rolling;
    setRolling(null);
    // One roll's Change, closed: back to the kit's entry it came from.
    if (was?.only) setOpened(kit.packEntryId);
    if (!takenOf(kit)) toast({ text: `${kit.name.trim() || 'Kit'} put back`, onUndo: was ? () => setRolling(was) : undefined });
  }

  // The kindred's trinket (cs-1; mockup creation/11): rolled with the kit rolls, the row tapped (or the number typed on
  // a long table) becomes a one-off item in the pack, kept on the record (`trinket`) so Change swaps it.
  const trinketTable = creationTablesOf(setting, raceAsPlayed(raceEntry, classEntry)).trinket;
  const trinket = trinketOf(record);
  const [trinketOpen, setTrinketOpen] = useState(false);
  // The pick table open in its sheet (cts-1) and its marked rows, until Take these (cs-15). Marks live only while the
  // sheet is open: the ✕ drops them (the plan's ⚑ 3).
  const [pickOpen, setPickOpen] = useState<{ tableId: string; marks: number[] } | null>(null);
  /** The new trinket into the pack and onto the record, and the old one out; null clears it. */
  function trinketChange(words: string | null, rolled?: number): GearChange {
    if (!trinketTable || !words) return trinketTo(null, { steps: [] }, dressed);
    const lineId = crypto.randomUUID();
    const note = `${trinketTable.name}${rolled !== undefined ? `, rolled ${rolled}` : ''}`;
    return trinketTo({ tableId: trinketTable.id, text: words, lineId, ...(rolled !== undefined ? { rolled } : {}) }, { note, steps: [{ kind: 'add', id: lineId, ref: `=${trinketName(words)}`, qty: 1, place: 'carried' }] }, dressed);
  }
  function pickTrinket(words: string | null, rolled?: number) {
    const was = trinket;
    void change(trinketChange(words, rolled), words ? { text: `${trinketName(words)}: in the pack`, undo: () => trinketChange(was?.text ?? null, was?.rolled), of: 'trinket' } : undefined);
  }

  /**
   * A pick table's rows as marked (of-11, cs-15): their things go into the pack (no cost, like the given gear), and
   * those no longer marked come out. The same row can be picked more than once (R3-8, 2026-11-08: two rolls landing on
   * one row give two): each pick is its own entry on the record (`givenPicks[<table id>]`). A second pick of a thing
   * that stacks by its own rule (`stack` over 1) joins the first pick's line; anything else is a line of its own.
   */
  const takePicks = (pick: GearPick, rows: ReturnType<typeof pickRows>, want: readonly number[]): GearChange => {
    const goingIn = new Set<string>();
    return picksTo(
      pick.tableId,
      want,
      (row, earlier, idOf) => {
        const pieces = placed(entriesOf(rows[row]?.items ?? []));
        const { lines, group } = toPack(pieces, idOf);
        // Still in the pack, or going in with this same tap.
        const joined = pieces.map((piece, n) => {
          const id = !isOneOff(piece.item) && copyOf(piece.item).stack > 1 ? earlier[0]?.lines[n]?.id : undefined;
          return id !== undefined && (goingIn.has(id) || mine.some((l) => l.id === id)) ? id : undefined;
        });
        for (const { id } of lines) goingIn.add(id);
        return {
          lines: lines.map((line, n) => ({ ...line, id: joined[n] ?? line.id })),
          group: { ...group, steps: group.steps.map((step, n) => (joined[n] && step.kind === 'add' ? { kind: 'more', id: step.id, line: joined[n], qty: step.qty, ref: step.ref } : step)) },
        };
      },
      dressed,
    );
  };

  // A thing the class gives one of several of (#2674): the row opens the kit's "Choose one" part.
  const [choosing, setChoosing] = useState<{ n: number; row: number } | null>(null);
  function openChoice(n: number) {
    // No price, so no refund: it may be picked after the approval too, as the trinket.
    setChoosing({ n, row: classPicked(n) });
  }
  function takeChoice({ n, row }: { n: number; row: number }) {
    setChoosing(null);
    const { options } = classChoices[n]!;
    const was = classPicked(n);
    if (row === was) return;
    const swap = (to: number) => classChange([{ ...classSlots[fromClass.length + n]!, thing: options[to]! }], true);
    void change(swap(row), { text: `${options[row]!.entry.name}: in the pack`, undo: () => swap(was), of: `class ${n}` });
  }

  // The purchase Undo last takes back, named beside it (caf-10).
  const lastBought = [...bought].reverse().find((p) => p.lines.length > 0) ?? null;
  function undoLast() {
    const last = lastBought;
    if (!last || !refunds) return refuse('Nothing to undo.');
    // Shown in place (92-T: a confirmation): the coin left and the "Last bought" line change; no toast.
    remove(last);
  }

  // What Next does as the newest render has it: it may wait for the pack's read, which its own render doesn't have.
  const newest = useRef({ giveDue, dressed, left: (): number => 0 });
  useEffect(() => {
    newest.current = { giveDue, dressed, left: () => leftOf(dressed(gearNow(gear, creation))) };
  });
  useEffect(() => {
    if (pack) endPackWaits();
  }, [pack]);

  /**
   * Leaves the step: once the pack holds all it is owed, saved as done, and the money roll recorded when it's new (every
   * roll typed in is kept, docs/05 Dice entry; a draft's carries its name for the GM, ruled 2026-10-26). What can't go in
   * is said, and the next tap goes on without it: the record keeps what is owed. A tap made meanwhile, or Back: it stays.
   */
  async function leave(on: (saved: Rec) => unknown, withGiven: boolean) {
    const button = tappedButton();
    await run(async () => {
      const at = taps.current;
      const waits = withGiven && (given.length > 0 || classSlots.length > 0 || patronGarb !== null || patronGarbGiven(record) !== null);
      if (waits && !packRead.current) await new Promise<void>((go) => packWaits.current.push(go));
      let why = await finishGear(gear);
      // The given gear, then the class's things, then the garb, each after the one before: as the step opened, or tried once more here.
      stuck.current = false;
      for (let part = 0; waits && part < 3 && !gone.current; part++) {
        newest.current.giveDue();
        why = await finishGear(gear);
      }
      const stays = () => gone.current || taps.current !== at;
      if (stays()) return;
      if (why !== null && !toldWhy.current) {
        toldWhy.current = true;
        return failed(why, button);
      }
      // The given gear or the garb wasn't saved: why was said as it failed.
      if (stuck.current && !toldWhy.current) return void (toldWhy.current = true);
      const over = withGiven ? gearProblem({ left: newest.current.left(), show }) : null;
      if (over) return failed(over, button);
      const recorded = recordedMoney(gearNow(gear, creation));
      // Only a coin the player stepped or typed was rolled (cw-11): the usual, untouched, records no roll.
      const fresh = !!moneyRoll && moneyNow !== null && !isUsual && moneyNow !== recorded;
      const end = await changeGear(gear, { make: (base) => ({ record: { ...newest.current.dressed(base), gearDone: true, ...(fresh ? { moneyRecorded: moneyNow } : {}) } }) });
      if (!end.ok) return end.quiet ? undefined : failed(end.message, button);
      if (fresh) await runCommand(registry, db, user, recordRoll, { campaignId: character.campaignId, expression: moneyRoll.slice(0, 60), result: moneyNow, purpose: 'money', gmOnly: false, label: character.approval === 'approved' ? '' : draftRollLabel(name) });
      if (!stays()) await on(gearNow(gear, creation));
    });
  }

  async function next() {
    const problem = gearProblem({ moneyRoll, money: moneyNow, left, show });
    if (problem) return refuse(onLater ? `${problem.replace(/\.$/, '')}, or Decide later.` : problem);
    // Outside the dice: said in words, then on (never blocked); the GM sees it as an exception.
    if (coinOutside) toast({ text: `${coinOutside}. Your GM sees it when you send.` });
    if (kitsOver) toast({ text: `${kitsOverWords(kitsTaken)}. Your GM sees it when you send.` });
    await leave(onDone, true);
  }
  const later = async () => onLater && leave(onLater, false);
  /** Back: at once. What is on its way is saved all the same, and what fails is said wherever the player is by then. */
  const back = () => onBack({ ...record, moneyTouched: !isUsual });

  // The money left (cr-14): on the shop's top; on Gear the coin's own line says it (cs-22, picture 21-F1), so the step
  // shows this line only without a coin roll ("Spent: …").
  const moneyLine = (
    // Named for the pack's own coin ("Silver to spend"; #789's review), not a coin the pack may not have.
    <p className="gear-tally__money" role="status" aria-label={`${unit.label.charAt(0).toUpperCase()}${unit.label.slice(1)} to spend`}>
      <span>{!moneyRoll ? `Spent: ${show(spent)}` : moneyNow === null ? 'Type your starting money to see what’s left.' : left >= 0 ? `${show(left)} to spend` : `Short by ${show(-left)}`}</span>
    </p>
  );
  // The load, live, with its tier, then Undo last (106-4a): a tile right of the starting coin, under it on a phone. The
  // money stands in it only without a coin roll. Nothing to say, no tile.
  const loadShown = load.mode !== 'none';
  const undoShown = refunds && lastBought !== null;
  const loadTile = (loadShown || undoShown || !moneyRoll) && (
    <div className="gear-tile gear-tally tile-surface" {...(loadShown ? { role: 'group', 'aria-labelledby': `${id}-load` } : {})}>
      {loadShown && <SmallName id={`${id}-load`}>Load</SmallName>}
      {!moneyRoll && moneyLine}
      {loadShown && (
        <div className="gear-tally__load">
          {/* A tap on the burden opens Load to read (#1885), or its levels by armour and with two bands (d5-19; frame M2h).
              The GM's switch, only when set (ca-1, frames 59-1 and 59-2): "the GM's call", and what the rules suggest
              when they differ; no Switch button here. With none set, the tally reads as before (C-D4). */}
          <LoadSummary load={load} rules={rules} from={setting.encumbranceFrom} levelsPopUp popUp={hasLoadSheet(load) ? (close) => <LoadSheet load={load} rules={rules} things={readLoadThings(carried)} setting={setting} onClose={close} /> : undefined} {...(load.mode === 'armour' && treasureSwitch !== null ? { treasure: { gmSwitch: treasureSwitch, onSwitch: null } } : {})} />
        </div>
      )}
      {undoShown && (
        <div className="gear-tally__undo">
          <button type="button" className="button-secondary button-secondary--small" onClick={undoLast}>
            Undo last
          </button>
          {/* What Undo last takes back (caf-10; frame 41-2-fix-gear-undo-last), with its count when bought several at once;
              a kit reads "Last taken" (Francis, 2026-11-24). */}
          <p className="gear-tally__last">
            {kitOf(lastBought) ? 'Last taken' : 'Last bought'}: {lastBought.label}
          </p>
        </div>
      )}
    </div>
  );

  // Browse the shop: the Add item sheet, creation variant (06; mockup creation/06 §2).
  if (shopping) {
    return (
      <>
        <AddItem
          db={db}
          user={user}
          campaign={{ id: character.campaignId, name: '' }}
          carrier={{ campaignId: character.campaignId, actorId: character.id, locationId: null, ownerUserId: character.ownerUserId, archived: false, name }}
          setting={setting}
          mode={mode}
          containers={mine.filter(isContainer)}
          lines={mine}
          check={pack?.context ? (entry) => equipCheckWith(pack.context, asLine({ item: entry, name: entry.name, qty: 1, data: entry.data }, -1), mine) : null}
          shop={{
            // The top says the coin to spend and nothing else (cs-21, 21-F5): no load line.
            top: moneyLine,
            price: (entry) => {
              const price = priced(entry);
              return price === null ? null : show(price);
            },
            takes,
            short: (entry, qty) => shortNow((priced(entry) ?? 0) * qty),
            cost: (entry, qty) => show((priced(entry) ?? 0) * qty),
            note: (entry) => {
              // A thing the class may not use is listed and says so, and Buy still works (cr-14): "A Reed Witch can't use
              // it." then the pack's reason (cs-21, 21-F5).
              const check = typeof entry.data.slot === 'string' ? equipCheckWith(pack?.context ?? null, asLine({ item: entry, name: entry.name, qty: 1, data: entry.data }, -1), mine) : null;
              const why = check?.blocked[0] ?? '';
              if (!why) return '';
              const said = classEntry ? `${classEntry.name} can't use ${entry.name}` : '';
              return said && why.startsWith(said) ? `${/^[aeiou]/i.test(classEntry!.name) ? 'An' : 'A'} ${classEntry!.name} can't use it${why.slice(said.length)}` : why;
            },
            buy: shopBuy,
            onDone: () => setShopping(false),
          }}
        />
        {tip}
      </>
    );
  }

  /** A kit's own notes (07, startingKits): its `notes` as text, or nothing. */
  const kitNote = (kit: ResolvedEntry) => plainTrimmed(kit.data.notes);
  const openKit = kits.find((k) => k.packEntryId === opened) ?? null;
  const panel = openKit ? kitPanel(openKit) : null;
  function kitPanel(kit: ResolvedEntry) {
    const picks = (rollPicks[kit.packEntryId] ?? []).map((times) => times.filter((p): p is number => p !== undefined));
    const pieces = placed(entriesOf(kitTaken(kit.data, picks, ctx)));
    const backpack = backpackOf(pieces);
    const price = kitPrice(kit.data, coins, unit);
    const rolls = kitRolls(kit.data, ctx).filter((r) => !r.choice);
    const notes = pieces.filter((p) => p.why).map((p) => `${p.name} goes ${backpack ? `in ${withThe(backpack.toLowerCase())}` : 'in the pack'}: ${p.why}`);
    const weight = weightWords(pieces.map((p) => weighed(p.item, p.qty)), mode);
    const note = kitNote(kit);
    const taken = takenOf(kit);
    const headings = [
      ...(blurbOf(kit.data) ? [{ label: 'About', text: blurbOf(kit.data) }] : []),
      // The kit's notes, right after About (cl-5, cl-14; frame 63-B2).
      ...(note ? [{ label: 'Note', text: note }] : []),
      ...kitGroups(pieces, backpack).map((g) => ({ label: g.name, text: g.pieces.map((p) => (p.qty > 1 ? `${p.name} ×${p.qty}` : p.name)).join(', ') })),
      ...(notes.length > 0 ? [{ label: 'Why', text: notes.join(' ') }] : []),
      ...(typeof kit.data.classItems === 'string' && kit.data.classItems.trim() ? [{ label: 'Also', text: kit.data.classItems.trim() }] : []),
      // The price is on the button (std-18); a kit already taken, or a free one, has no price there.
      ...(price && !taken ? [] : [{ label: 'Cost', text: price ? show(price) : 'Free' }]),
      ...(weight ? [{ label: 'Weight', text: weight }] : []),
    ];
    // Each roll with what it gave and its own Change (Francis, retest 2, 2026-11-07): Change reopens the sequence at
    // that roll only. Before the kit is taken, each roll with its die, nothing to change.
    const changeable = !!taken && refunds && taken.lines.length > 0;
    const all = kitRolls(kit.data, ctx);
    const kept = rollPicks[kit.packEntryId] ?? taken?.picks ?? [];
    const pickWords = (n: number) => (kept[n] ?? []).filter((p): p is number => p !== undefined).map((p) => words(all[n]?.rows[p]?.items ?? []) || 'nothing').join(', ');
    const rolledPicks: RolledPick[] = all.map((roll, n) => ({
      key: String(n),
      name: roll.name,
      ...(roll.choice ? {} : { die: roll.die }),
      title: roll.choice ? `You choose: ${roll.name}` : `${roll.name}: ${roll.die}${roll.times > 1 ? `, ${timesWords(roll.times)}` : ''}`,
      ...(taken ? { result: pickWords(n) || 'Not rolled' } : {}),
      ...(changeable ? { onChange: () => openRolls(kit, n) } : {}),
    }));
    return (
      <EntryPanel
        name={kit.name}
        meta={sourceOf(kit)}
        headings={headings}
        extra={<RolledPicks label={rolls.length > 0 ? 'Rolled at the table' : 'You choose'} picks={rolledPicks} />}
        picked={!!taken}
        price={price ? show(price) : undefined}
        onPick={() => {
          tapKit(kit);
          setOpened(null);
        }}
        onClose={() => setOpened(null)}
        asSheet
      />
    );
  }

  const kitRow = (kit: ResolvedEntry) => {
    const price = kitPrice(kit.data, coins, unit);
    const contents = entriesOf(kitContents(kit.data, ctx)).map((l) => weighed(l.entry, piecesOf({ itemId: l.entry.packEntryId, qty: l.qty, ...(l.units !== undefined ? { units: l.units } : {}) }, bundleOf(l.entry))));
    const weight = weightWords(contents, mode);
    const rolls = kitRolls(kit.data, ctx);
    const taken = takenOf(kit);
    const picks = (rollPicks[kit.packEntryId] ?? taken?.picks ?? []).map((times) => times.filter((p): p is number => p !== undefined));
    // Its one line (cw-11): the pack's blurb (else what it always holds), then "· 3 rolls" from its rolls and any choice.
    const rollCount = rolls.filter((r) => !r.choice).reduce((n, r) => n + r.times, 0);
    const chooseCount = rolls.filter((r) => r.choice).length;
    // No middle dot (final drafts A9): the rolls and choices as a sentence after the line.
    const extras = [rollCount > 0 ? `${rollCount} ${rollCount === 1 ? 'roll' : 'rolls'}` : '', chooseCount > 0 ? `${chooseCount} to choose` : ''].filter(Boolean).join(', ');
    const base = blurbOf(kit.data) || words(kitContents(kit.data, ctx));
    const line = extras ? (base ? `${base.replace(/\.$/, '')}. ${extras.charAt(0).toUpperCase()}${extras.slice(1)}` : extras) : base;
    // Taken: what it gave, in place of the line (Design's answer 3), the rolled parts marked "(rolled)" (final drafts D).
    const gave = taken ? gaveWords(kit, picks) : '';
    // si-2: once taken, what the class can't use, carried.
    const carried = taken ? cantUse(placed(entriesOf(kitTaken(kit.data, picks, ctx)))) : [];
    return (
      <div key={kit.packEntryId} className="gear-kit">
        <PickRow
          name={kit.name}
          blurb={gave || line}
          // Its price in the button (106-4a; Francis, 2026-12-28); a free kit keeps "Pick".
          price={price ? show(price) : undefined}
          fit={[...(weight ? [{ text: weight }] : []), ...carried.map((p) => ({ text: cantUseWords(p), warn: true })), ...(specialKits ? [{ text: SPECIAL_NOTE, warn: true }] : [])]}
          // Once taken, the kit's notes under its lines, led by "Note:" in ink (cl-5, cl-14; frame 63-B1).
          note={taken ? kitNote(kit) : undefined}
          source={sourceOf(kit)}
          picked={!!taken}
          // The accent follows the ask (final drafts D): the first kit's Pick until a kit is taken.
          onPick={() => tapKit(kit)}
          onOpen={() => setOpened(opened === kit.packEntryId ? null : kit.packEntryId)}
        />
        {taken && rolls.length > 0 && (
          // Change opens the kit's entry, where each roll has its own Change (Francis, retest 2: one roll at a time, never
          // a start over); Picked ✓ still puts the kit back.
          <div className="gear-kit__actions">
            <button type="button" className="button-secondary button-secondary--small" aria-label={`Change ${kit.name}`} onClick={() => setOpened(kit.packEntryId)}>
              Change
            </button>
          </div>
        )}
      </div>
    );
  };

  // The kit's Roll sequence (cw-11, Design's answer 3): one step per roll, then each choice, in the kit's order. A roll
  // made twice is one step with two taps (ct3-6; Francis, retest 2): each tap fills the next time, a taken row tapped
  // again comes off; with `distinct`, a taken row says "Already rolled" (plain words, no sign: it's information).
  const rollingKit = rolling ? (entryByRef(kits, 'startingKit', rolling.kitId) ?? null) : null;
  const sequence = (() => {
    if (!rolling || !rollingKit) return null;
    const rolls = kitRolls(rollingKit.data, ctx);
    const i = Math.min(rolling.at, rolls.length - 1);
    const roll = rolls[i];
    if (!roll) return null;
    const mine = rolling.picks[i] ?? [];
    const filled = mine.filter((p): p is number => p !== undefined);
    const many = roll.times > 1;
    const name = many ? `${roll.name}, ${timesWords(roll.times)}` : roll.name;
    // The count, then the die in its own Roll row (creation follow-up, 2026-11-07; final draft 5's roll sequence). A roll
    // reads "Roll 2 of 3" (21-F3: "Step" is the creation steps' own word), its name on the table's bar; "twice" is said
    // once, in the Roll row.
    const line = roll.choice ? (rolling.only ? 'Choose one' : `${i + 1} of ${rolls.length}: choose one`) : rolling.only ? name : `Roll ${i + 1} of ${rolls.length}`;
    const say = (said: string) => setRolling({ ...rolling, said });
    const setMine = (next: (number | undefined)[]) => setRolling({ ...rolling, said: null, picks: rolling.picks.map((times, n) => (n === i ? next : times)) });
    const rows: RollSequenceRow[] = roll.rows.map((row, r) => {
      const what = words(row.items) || 'nothing';
      const text = what;
      const count = filled.filter((p) => p === r).length;
      const tap = () => {
        if (!many) return setMine([mine[0] === r ? undefined : r]);
        const empty = mine.findIndex((p) => p === undefined);
        // Taken and nothing more to add here (distinct, or every time tapped): it comes off.
        if (count > 0 && (roll.distinct === true || empty < 0)) {
          const at = mine.lastIndexOf(r);
          return setMine(mine.map((p, m) => (m === at ? undefined : p)));
        }
        if (empty >= 0) return setMine(mine.map((p, m) => (m === empty ? r : p)));
        say(`${roll.times === 2 ? 'Both' : `All ${roll.times}`} tapped: tap one to take it off first.`);
      };
      // A row rolled twice (R3-8, retest 4 T3; phone test 2026-11-09): ✓✓ on the row, − puts the last of them back.
      const putBack = () => {
        const at = mine.lastIndexOf(r);
        if (at >= 0) setMine(mine.map((p, m) => (m === at ? undefined : p)));
      };
      return {
        key: String(r),
        text,
        ...(roll.choice ? {} : { range: rangeWords(row) }),
        picked: count > 0,
        ...(many && roll.distinct === true && count > 0 ? { taken: 'Already rolled' } : {}),
        ...(count > 1 ? { times: count, onPutBack: putBack } : {}),
        onPick: tap,
      };
    });
    const tappedWords = filled.map((p) => words(roll.rows[p]?.items ?? []) || 'nothing').join(', ');
    const last = rolling.only || i >= rolls.length - 1;
    const done = filled.length >= roll.times;
    const rollWords = many ? `Roll ${roll.die} ${timesWords(roll.times)}, then tap each result.` : `Roll ${roll.die}, then tap what you rolled.`;
    const status = rolling.said ?? (tappedWords ? (many && !done ? `${tappedWords}: ${filled.length} of ${roll.times} tapped` : tappedWords) : roll.choice ? 'Tap the one you want' : 'Tap what you rolled');
    return (
      <RollSequence
        label={rollingKit.name}
        line={line}
        roll={roll.choice ? undefined : { die: roll.die, words: rollWords }}
        // The pack's kit rolls name no column: "Result" (the lead, as in batch E; nothing invented).
        table={roll.choice ? undefined : { title: roll.name, column: 'Result' }}
        rows={rows}
        choice={!!roll.choice}
        status={status}
        last={last}
        onBack={() => (rolling.at === 0 || rolling.only ? closeRolls(rollingKit) : setRolling({ ...rolling, at: rolling.at - 1, said: null }))}
        onNext={() => {
          if (filled.length === 0) return say(roll.choice ? 'Tap the one you want first.' : `Roll ${roll.die} at the table, then tap what you rolled.`);
          if (!done) return say(`Roll ${roll.die} again at the table, then tap what you rolled: ${filled.length} of ${roll.times} tapped.`);
          if (last) {
            finishRolls(rollingKit, rolling.picks.map((times) => times.filter((p): p is number => p !== undefined)));
            // One roll changed: back to the kit's entry, to review the rest.
            if (rolling.only) setOpened(rollingKit.packEntryId);
            return;
          }
          setRolling({ ...rolling, at: rolling.at + 1, said: null });
        }}
        onClose={() => closeRolls(rollingKit)}
      />
    );
  })();

  // The pick table's sheet (cts-1, cts-5 a; frames TS2 to TS4): a tap MARKS a row (cs-15), a tap again marks it twice
  // (R3-8), − puts one back; nothing is taken until Take these, which closes the sheet with the toast and Undo. The ✕
  // takes nothing and writes nothing. A take that isn't saved is said, and nothing is taken.
  const pickSheet = (() => {
    const open = pickOpen ? gearPicks.find((g) => g.pick.tableId === pickOpen.tableId) : undefined;
    if (!pickOpen || !open) return null;
    const { pick, table, rows } = open;
    const taken = givenPicksOf(record, pick.tableId).map((p) => p.row);
    const mk = pickOpen.marks;
    const die = typeof table.data.die === 'string' ? table.data.die : '';
    const setMk = (marks: number[]) => setPickOpen({ tableId: pick.tableId, marks });
    const tableRows: BookTapRow[] = rows.map((row, r) => {
      // Price and weight, as the shop shows them (P27, 2026-11-06); a price the coins can't read is left out.
      const things = entriesOf(row.items);
      const prices = things.map((l) => (priced(l.entry) === null ? null : priced(l.entry)! * l.qty));
      const price = prices.some((p) => p !== null) ? prices.reduce<number>((sum, p) => sum + (p ?? 0), 0) : null;
      const weight = weightWords(things.map((l) => weighed(l.entry, piecesOf({ itemId: l.entry.packEntryId, qty: l.qty, ...(l.units !== undefined ? { units: l.units } : {}) }, bundleOf(l.entry)))), mode);
      const times = mk.filter((p) => p === r).length;
      return {
        key: String(r),
        range: die ? rangeWords(row) : '',
        name: words(row.items) || row.result || 'nothing',
        line: [price !== null ? show(price) : '', weight].filter(Boolean).join(', '),
        picked: times > 0,
        times,
        // Past N a tap marks nothing and says why (cs-50); no row is greyed.
        onPick: () => (mk.length >= pick.upTo ? refuse(pickFull(pick)) : setMk([...mk, r])),
        onPutBack: () => setMk(mk.filter((_, n) => n !== mk.lastIndexOf(r))),
      };
    });
    const take = () => {
      // Marks the same as what is taken: nothing to take, so no event; the sheet closes (as Take it does, T1). Nothing
      // marked and nothing taken: say what to do (cts-5 b; never a disabled button).
      if (sameRows(mk, taken)) return mk.length === 0 ? refuse('Mark a row first.') : setPickOpen(null);
      const want = mk;
      setPickOpen(null);
      // The one summed list, as the row and the foot (⚑ 4, Francis 20 Nov: "Add them up"): "In the pack: Bog eel ×4".
      void change(takePicks(pick, rows, want), { text: want.length > 0 ? `In the pack: ${pickNames(rows, want, nameOf).join(', ') || 'nothing'}` : 'Back out of the pack', undo: () => takePicks(pick, rows, taken), of: `pick ${pick.tableId}` });
    };
    // The typed roll, the range bar from 50 rows and two columns on a tablet from 24, as every table sheet (m5b-long-tables).
    const ranged = { rows: rows.map((row) => ({ min: row.min, max: row.max, text: '', cells: [] })) };
    const bands = rowBands(ranged);
    const all = rows.map((_, r) => r);
    const long: LongTable = {
      ranges: (bands ?? [{ heading: 'rows', rows: all }]).map((b) => ({ heading: b.heading, rows: b.rows.map((r) => ({ key: String(r), text: tableRows[r]!.name, picked: tableRows[r]!.picked, onPick: tableRows[r]!.onPick })) })),
      bar: !!bands,
      columns: rows.length >= LONG_ROWS,
      typed: die
        ? (text) => {
            const found = typedRow(ranged, text);
            return { key: found.row === null ? null : String(found.row), line: found.line };
          }
        : undefined,
    };
    return (
      <PickTableSheet
        label={pickTitle(pick, table.name)}
        die={die}
        title={table.name}
        rows={tableRows}
        long={long}
        multiple={pick.upTo > 1}
        foot={pickFootWords(pick, rows, mk, nameOf)}
        marked={mk.length > 0}
        onTake={take}
        onClose={() => setPickOpen(null)}
      />
    );
  })();

  const choiceSheet = choosing && classChoices[choosing.n] && (
    <RollSequence
      label={className}
      line="Choose one"
      choice
      rows={classChoices[choosing.n]!.options.map((one, row) => ({ key: String(row), text: one.qty > 1 ? `${one.entry.name} ×${one.qty}` : one.entry.name, picked: row === choosing.row, onPick: () => setChoosing({ n: choosing.n, row }) }))}
      status={classChoices[choosing.n]!.options[choosing.row]!.entry.name}
      last
      onBack={() => setChoosing(null)}
      onNext={() => takeChoice(choosing)}
      onClose={() => setChoosing(null)}
    />
  );

  const problem = gearProblem({ moneyRoll, money: moneyNow, left, show });
  const somethingToChoose = classChoices.length > 0 || kits.length > 0 || gearPicks.length > 0 || !!trinketTable || shop.length > 0;
  // Yours already, folded by group (final drafts D): what everyone gets, then the kindred's.
  const foldNote = (list: typeof given) => {
    const names = list.map(({ entry, qty }) => (qty > 1 ? `${entry.name} ×${qty}` : entry.name));
    const count = list.reduce((n, g) => n + g.qty, 0);
    return `${count} ${count === 1 ? 'item' : 'items'}: ${names.slice(0, 3).join(', ')}${names.length > 3 ? '…' : ''}`;
  };
  const trinketNote = trinketTable ? (trinketTable.from ? fromLabel(trinketTable) : (raceAsPlayed(raceEntry, classEntry)?.name ?? fromLabel(trinketTable))) : '';
  // What is given, folded by group (cw-11, final drafts D): ticked rows, never put back here.
  const yoursAlready =
    given.length > 0 || fromClass.length > 0 || fromPatron.length > 0 || garbMissing.length > 0 ? (
      <PickGroup title="Yours already">
        {patronGarb && garbMissing.map((itemId) => (
          <p key={`missing:${itemId}`} className="creation-group__line">
            <WarningLine>{garbMissingLine(patronGarb.name, patronGarb.words.get(itemId) ?? itemId)}</WarningLine>
          </p>
        ))}
        {fromSetting.length > 0 && (
        <FoldedGroup tile label="Given to every character" note={foldNote(fromSetting)}>
          {fromSetting.map(({ entry, qty }) => (
            <PickRow
              key={entry.packEntryId}
              name={qty > 1 ? `${entry.name} ×${qty}` : entry.name}
              blurb={blurbOf(entry.data)}
              source={sourceOf(entry)}
              picked
              given
              onPick={() => refuse(`${entry.name} is given to everyone in your setting: it stays in the pack.`)}
            />
          ))}
        </FoldedGroup>
        )}
        {fromKindred.length > 0 && (
        <FoldedGroup tile label="From your kindred" note={foldNote(fromKindred)}>
          {fromKindred.map(({ entry, qty }) => (
            <PickRow
              key={`kindred:${entry.packEntryId}`}
              name={qty > 1 ? `${entry.name} ×${qty}` : entry.name}
              blurb={blurbOf(entry.data)}
              fit={[{ text: 'from your kindred' }]}
              source={sourceOf(entry)}
              picked
              given
              onPick={() => refuse(`${entry.name} comes with your kindred: it stays in the pack.`)}
            />
          ))}
        </FoldedGroup>
        )}
        {fromClass.length > 0 && (
        <FoldedGroup tile label="From your class" note={foldNote(fromClass)}>
          {fromClass.map(({ entry, qty }, n) => (
            <PickRow
              key={`class:${classSlots[n]!.slot}`}
              name={qty > 1 ? `${entry.name} ×${qty}` : entry.name}
              blurb={blurbOf(entry.data)}
              fit={[{ text: 'from your class' }]}
              source={sourceOf(entry)}
              picked
              given
              onPick={() => refuse(`${entry.name} comes with your class: it stays in the pack.`)}
            />
          ))}
        </FoldedGroup>
        )}
        {patronGarb && fromPatron.length > 0 && (
        <FoldedGroup tile label={`From ${patronGarb.name}`} note={foldNote(fromPatron)}>
          {fromPatron.map(({ entry, qty }) => (
            <PickRow
              key={`patron:${entry.packEntryId}`}
              name={qty > 1 ? `${entry.name} ×${qty}` : entry.name}
              blurb={blurbOf(entry.data)}
              fit={[{ text: `from ${patronGarb.name}` }]}
              source={sourceOf(entry)}
              picked
              given
              onPick={() => refuse(`${entry.name} is your ${patronGarb.said}'s holy garb, given free: it stays in the pack.`)}
            />
          ))}
        </FoldedGroup>
        )}
      </PickGroup>
    ) : null;
  // The coin's sum after what is spent (cs-22, cs-44): "22 gp spent: 78 gp left"; over the coin, "22 gp spent: 2 gp
  // over." (never "0 left", never a negative); nothing spent, nothing more.
  const spentWords = spent === 0 || moneyNow === null ? '' : `${show(spent)} spent: ${left >= 0 ? `${show(left)} left` : `${show(-left)} over.`}`;
  return (
    <CreationStep
      title={title}
      counter={counter}
      why={why}
      help={help ?? gearHelp({ kits: kits.length > 0, shop: shop.length > 0 })}
      helpChoices={kits.map((k) => ({ name: k.name, blurb: blurbOf(k.data) || words(kitContents(k.data, ctx)) }))}
      onBack={back}
      decideLater={onLater ? { onPick: () => void later() } : undefined}
      // Over what there is (mockup creation/13): "▲ 30 silver over: take something off, or raise your coin". A coin
      // outside the dice says so (final drafts D); Next is plain then, and explains.
      // A coin outside the dice is said once, under the stepper (23-H4): the foot keeps its own line.
      hint={problem && moneyNow !== null ? `${show(-left)} over: take something off, or raise your coin` : kitsOver ? kitsOverWords(kitsTaken) : gearHint(kitsTaken, itemsBought.length, gearPicks.map(({ pick }) => ({ taken: givenPicksOf(record, pick.tableId).length, upTo: pick.upTo })))}
      waitsOnline
      stop={(!!problem && moneyNow !== null) || kitsOver}
      // The accent follows the ask (final drafts D): the first kit's Pick until a kit is taken, then Next.
      // Next is the one accent (R3-9: no row's Pick is), plain only while something stops it.
      nextAccent={!coinOutside && !kitsOver && !(problem && moneyNow !== null)}
      busy={busy}
      nextLabel={counter ? 'Next' : 'Done'}
      unchanged={gearSignature(record, { shown: moneyShown, usual: isUsual }) === openedWith}
      onNext={() => void next()}
    >
      <div className="gear-step">
      <div className="gear-pair">
      {moneyRoll && (
        // Starting coin first (final drafts D; 106-4a): a tile with the Roll row (the pack's dice and multiplier), then
        // the average stepper at a value the dice can make, stepping by the roll's multiplier. No word says that it
        // starts at the average (std-25), only to a screen reader; the sum under it says what is left once something is
        // spent ("120 rolled, 14 gp spent: 106 gp left"), the step's one place for it.
        <div className="gear-tile tile-surface" role="group" aria-labelledby={`${id}-coin`}>
          <SmallName id={`${id}-coin`}>Starting coin</SmallName>
          <RollRow die={dieOf(moneyRoll)}>{`Roll ${diceWithoutCoin(moneyRoll)}, then enter it.`}</RollRow>
          <div className={`gear-coin${problem && moneyNow !== null ? ' gear-coin--over' : ''}`}>
            <AverageStepper
              id={`${id}-money`}
              label="Starting coin"
              text={moneyShown}
              touched={!isUsual || usual === null}
              untouchedLine={spentWords}
              caption={moneyNow === null ? 'Type what you rolled.' : `${moneyNow} rolled${spentWords ? `, ${spentWords}` : ''}`}
              onChange={setCoin}
              onStep={stepCoin}
              wide
            />
            <span className="gear-coin__unit">{unit.label}</span>
          </div>
          {coinOutside && (
            <p className="gear-coin__warn">
              {/* What is wrong and the two ways on (23-H4); nothing is blocked, and the GM sees it on the review. */}
              <WarningLine>{`${coinOutside}. Roll again, or send it and the GM decides.`}</WarningLine>
            </p>
          )}
          {extraMoney > 0 && <p className="creation-group__line">{`Your picks add ${extraMoney} ${unit.key}.`}</p>}
        </div>
      )}
      {loadTile}
      </div>
      {somethingToChoose && (
        // How many kits may be taken (07 `creation.kits.pick`, 1 when the pack doesn't say), only with kits to take.
        <PickGroup title={kits.length > 0 ? `To choose (pick ${kitsAllowed})` : 'To choose'}>
          {/* A class with no kit of its own: every kit needs the GM's approval, so all fold (Francis, retest 2). */}
          {specialKits ? (
            <ApprovalFold count={kits.length} more={false} holdsPick={kitsTaken > 0}>
              <div className="gear-kits">{kits.map(kitRow)}</div>
            </ApprovalFold>
          ) : (
            kits.length > 0 && <div className="gear-kits">{kits.map(kitRow)}</div>
          )}
          <DetailTiles>
          {classChoices.map((choice, n) => {
            const { entry, qty } = choice.options[classPicked(n)]!;
            return <DetailRow key={`class:${classSlots[fromClass.length + n]!.slot}`} picked label={settleTitle({ ...choice, die: '', times: 1, choice: true })} note="from your class" value={qty > 1 ? `${entry.name} ×${qty}` : entry.name} onOpen={() => openChoice(n)} />;
          })}
          {gearPicks.map(({ pick, table, rows }) => {
            // of-11 (G-83): pick up to N rows, fewer allowed. One row on the step, like the trinket's under it (cts-3,
            // frame TS1): the count, then what was taken by name (two lines at most); Open before anything is taken,
            // Change after, both opening the table's sheet (cts-1) with what is taken marked.
            const taken = givenPicksOf(record, pick.tableId).map((p) => p.row);
            return (
              <DetailRow
                key={`pick:${pick.tableId}`}
                label={pickTitle(pick, table.name)}
                note={pickRowWords(pick, rows, taken, nameOf)}
                action={taken.length > 0 ? 'Change' : 'Open'}
                twoLines
                onOpen={() => setPickOpen({ tableId: pick.tableId, marks: taken })}
              />
            );
          })}
          {trinketTable && (
            // The trinket (cs-1): the row's words become an item in the pack. Another pack's trinkets (ct-6) aren't the
            // kindred's: the row's note says where they're from. The Roll row above it (final drafts D); before the pick,
            // the table's row with Open; after it, the result with Change, which reopens the table with it marked.
            <>
              {/* No Roll row over it (cs-22): the row names whose table it is and its die; the sheet says to roll. */}
              {trinket ? (
                <DetailRow picked label="Trinket" note={trinketNote} value={trinket.rolled !== undefined ? `Rolled ${trinket.rolled}: ${trinket.text}` : trinket.text} onOpen={() => setTrinketOpen(true)} />
              ) : (
                <DetailRow label="Trinket" note={[trinketNote, trinketTable.die].filter(Boolean).join(', ') + '. Not rolled yet'} action="Open" onOpen={() => setTrinketOpen(true)} />
              )}
            </>
          )}
          {/* The shop as a row (final drafts D): its own screen, opened from here. */}
          {shop.length > 0 && <DetailRow label="The shop" action="Open" onOpen={() => setShopping(true)} />}
          </DetailTiles>
          {shop.length > 0 && itemsBought.length > 0 && (
                <ul className="starting-gear__bought tile-surface" aria-label={`Bought for ${name}`}>
                  {/* Same-name purchases as one row (caf-1 to caf-3; frame 41-2-gear-merged): one button a row, which puts
                      back the last one bought of that name. */}
                  {boughtRows(itemsBought).map((row, index) => {
                    const last = row.entries[row.entries.length - 1]!;
                    const several = row.count > 1;
                    const back = show(takeOneOut(last).refund);
                    return (
                      <li key={`${row.name}-${index}`} className="starting-gear__line">
                        <span>
                          {row.name}
                          {several ? ` ×${row.count}` : ''}, {show(row.price)}
                        </span>
                        {refunds && last.lines.length > 0 && (
                          <button
                            type="button"
                            className="button-secondary button-secondary--small"
                            aria-label={`Put back ${several ? 'one ' : ''}${row.name}, ${back} back`}
                            onClick={() =>
                              // Shown in place (92-T: a confirmation): the row's count and the coin left change; no toast.
                              remove(last, true)
                            }
                          >
                            {several ? 'Put back one' : 'Put back'}
                          </button>
                        )}
                      </li>
                    );
                  })}
                </ul>
          )}
        </PickGroup>
      )}
      {yoursAlready}
      </div>
      {pickSheet}
      {choiceSheet}
      {trinketOpen && trinketTable && (
        <OneTableSheet
          table={trinketTable}
          title="Trinket"
          picked={trinket?.text}
          // Take it closes the sheet itself (onClose, cts-8): no close here (#1060's note for T2).
          onPick={(words, rolled) => pickTrinket(words, rolled)}
          onClose={() => setTrinketOpen(false)}
        />
      )}
      {!somethingToChoose && given.length === 0 && fromClass.length === 0 && <p className="creation-group__line">Your setting has no kits or shop for {className}. Next goes on with nothing to carry yet.</p>}
      {panel}
      {sequence}
      {tip}
    </CreationStep>
  );
}

/** Whether two lists of a pick table's rows hold the same rows as often, in any order. */
function sameRows(a: readonly number[], b: readonly number[]): boolean {
  return a.length === b.length && [...a].sort((x, y) => x - y).every((r, n) => r === [...b].sort((x, y) => x - y)[n]);
}

