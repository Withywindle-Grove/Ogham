// Encumbrance (M4 step 3; docs/07-content-packs.md "Encumbrance", ruled 2026-10-23). Plain functions, no
// database: what a carrier's load is in the campaign's mode, its tier, and whether it's over the max.
// Every number comes from the setting rules; the app has none of its own. Modes: none (not tracked),
// armour (only treasure counts; movement from the armour worn), coin (weights and tiers) and slot (slots per
// stack and tiers). Containers either only hold (what's in them still counts; the max stays put) or add what
// they hold to the max and to every tier; a bag with a fixed weight always weighs that, and its contents
// never count. A bag with `weightEmpty` and `weightFull` weighs by how full it is, and its contents never count
// either (eq-5); an item's `carryBonus` raises its wearer's limit while worn or held (eq-6).
import type { EncumbranceMode } from '../../core/campaignSettings.ts';
import { plainLinks, plainTrimmed } from '../library/linkMarks.ts';
import { idsOfEntry, resolveReplaced } from '../library/stack.ts';
import { weighed, type ThingMark } from './thingConditions.ts';

export interface Tier {
  /** The level's name; empty when the pack gives none (kept, not dropped: B16), unless another pack's names fill it (burdenWords.ts). */
  label: string;
  /**
   * The label as the pack wrote it, kept when `nameLevels` (burdenWords.ts) gives the level another word: the database's
   * load word (carrier_loads.tier, private.load_tier_words) is still this one, so a reader of that word matches it here.
   */
  rawLabel?: string;
  /** The most this tier allows: coins in coin mode, slots in slot mode. */
  max: number;
  effect: string;
  movement?: string;
}

/** The word after the limit (`coin.unit`, `slot.unit`; PKT3), for one and for many. */
export interface LoadUnit {
  one: string;
  many: string;
}

/**
 * How a score changes the limit (`scoreLimit`, PKT3): the row with the highest `min` that the score reaches counts, and its
 * `add`, in the mode's unit, moves every tier and the most. Rows lowest first, each `min` once (the first the pack lists).
 */
export interface ScoreLimit {
  ability: string;
  table: { min: number; add: number }[];
}

/** The setting rules' encumbrance, combined across the campaign's packs and read into plain shapes. */
export interface EncumbranceRules {
  mode: EncumbranceMode | null;
  armour: {
    maxLoadCoin: number | null;
    movement: { armour: string; withoutTreasure: string; withTreasure: string }[];
    /** Item armour types to movement rows (`leather` → `light`), from the pack (ruled 2026-10-23). */
    armourTypes: Record<string, string>;
  } | null;
  coin: { maxLoadCoin: number | null; tiers: Tier[]; overMax: string; miscGearCoin: number; miscGearCategories: string[]; namesFrom?: string | null; unit?: LoadUnit } | null;
  /** `namesFrom` (coin and slot): the pack whose `levelNames` named the levels, when not the levels' own (fx2-17; `nameLevels`). */
  /** `unit` (coin and slot): absent, the app says "coins" and "slots". `coinsPerSlot`: how many coins take one slot; absent, coin takes none. */
  slot: { baseSlots: number | null; tiers: Tier[]; overMax: string; bands?: SlotBands | null; namesFrom?: string | null; unit?: LoadUnit; coinsPerSlot?: number } | null;
  /** How a score moves every tier and the most (#1872; `limitFromScore`). */
  scoreLimit?: ScoreLimit;
  /** The burden's heading: the highest pack's `heading`, else "Encumbrance" (fx2-15; `nameLevels`, burdenWords.ts). Absent reads as "Encumbrance". */
  heading?: string;
  treasureWeights: Record<string, number | null>;
  containers: 'add' | 'hold-only';
  /** What each ordinary suit is, by its entry's id: a magic suit with a chosen base carries as the one picked (al-1, #2448; `suitsOf`). */
  suits?: ReadonlyMap<string, SuitWords>;
  /** Item categories that aren't carried (animals, tack, vehicles, boats): the Pack's "Other" section, outside the load (07, ruled 2026-10-24). */
  separateCategories: string[];
}

/**
 * Slot encumbrance in two bands (ga-1, ruled 2026-11-03; 07 "Slot bands"): what's equipped and what's stowed are
 * counted apart, each looked up in its own list, and the slower speed wins (`combine: "slowest"`, the only way).
 * Each band's tiers carry their `movement` from the pack's `speed`; a band entry needs no label. `names` are the
 * pack's words for the two (`encumbrance.labels`), else "Equipped" and "Stowed".
 */
export interface SlotBands {
  equipped: Tier[];
  stowed: Tier[];
  combine: 'slowest';
  names: { equipped: string; stowed: string };
}

export type BandId = 'equipped' | 'stowed';

/** One band's load: its count, its most, its tier and speed (null: over, or no number), and whether it's over. */
export interface BandLoad {
  id: BandId;
  name: string;
  load: number;
  capacity: number | null;
  tier: Tier | null;
  speed: number | null;
  over: boolean;
  /** Which of its tiers it's in (0 the first; null when over), and the band's list as the pack gives it. */
  step: number | null;
  tiers: Tier[];
  /** How much every one of its tiers is moved (containers that add room, carry bonuses, the score; eq-6, #1872): `raisedTiers`. */
  added: number;
}

/** A suit's two words (al-1): the type it is worn as (`armourType`), and the category it says it carries as (`armour.type`). */
export interface SuitWords {
  armourType: string | null;
  carriesAs: string | null;
}

/** What the load needs to know about one inventory line. */
export interface LoadLine {
  id: string;
  name: string;
  category: string;
  qty: number;
  weightCoin: number | null;
  slots: number | null;
  stack: number;
  containerLineId: string | null;
  equipped: boolean;
  /** The item's container block, when it is one. */
  container: { capacityCoin?: number; capacitySlots?: number; fixedWeightCoin?: number; weightEmpty?: number; weightFull?: number } | null;
  /** How much the item raises its wearer's limit while worn or held, in the encumbrance unit (`carryBonus`, eq-6). */
  carryBonus?: number;
  /** Armour's type, as the pack names it (`leather`); null for magic armour ("chosen"), which is worn as its base. */
  armourType: string | null;
  /** The category the suit says it carries as (`armour.type`, al-1); left out while it is unidentified, so its speed tells nothing. */
  carriesAs?: string;
  /** The base picked for magic armour ("chosen"): its entry's id. */
  baseArmourId?: string;
  /** How many units the weight is for (a bundle's), 1 for most items. */
  perUnits?: number;
  /** The item says it's treasure (`treasure: true`, 07; bq3-9), whatever its category. */
  treasure?: boolean;
}

/**
 * What counts as treasure (bq3-9, ruled 2026-11-04; 07 Encumbrance): a category the rules set's
 * `encumbrance.treasureWeights` names, or an item marked `treasure: true`. Never where an adventure places it.
 */
export function isTreasure(line: { category: string; treasure?: boolean; details?: Record<string, unknown> }, rules: Pick<EncumbranceRules, 'treasureWeights'>): boolean {
  return Object.hasOwn(rules.treasureWeights, line.category) || line.treasure === true || line.details?.treasure === true;
}

export type CarriedLoad =
  | { mode: 'none' }
  | {
      mode: 'coin' | 'slot';
      load: number;
      capacity: number | null;
      tier: Tier | null;
      over: boolean;
      overMax: string;
      /** Slot bands (ga-1): each band's load, and which one sets the speed (null: they agree, or none is known). */
      bands?: BandLoad[];
      setsSpeed?: BandId | null;
      /** What raised the limit (eq-6), for the load breakdown; only when something did. */
      bonuses?: CarryBonus[];
      /** How much every tier is moved (containers that add room, carry bonuses, the score), one list only; below 0 when the score lowers it; never 0. */
      added?: number;
      /** The score that moved the limit (#1872), only when it did. */
      scoreMove?: ScoreMove;
      /** How many of the load are the carrier's own coins (FB-11), by coin only; only when above 0. */
      coins?: number;
    }
  | {
      mode: 'armour';
      load: number;
      capacity: number | null;
      carriesTreasure: boolean;
      /** What the pack says on its own (treasure in the load), before the GM's switch (eq-3); absent means as carried. */
      treasureSuggested?: boolean;
      movement: string | null;
      over: boolean;
      overMax: string;
      bonuses?: CarryBonus[];
      /** The score that moved the limit (#1872), only when it did. */
      scoreMove?: ScoreMove;
      /** How many of the treasure load are the carrier's own coins (FB-11); only when above 0. */
      coins?: number;
      /** The worn suits that count in another row than they are worn in (al-1), for the load's breakdown; only when there are some. */
      carriesAs?: SuitCarries[];
    };

/** One worn suit that carries as another category than it is worn as: its name, and the category in the pack's word ("none": no armour). */
export interface SuitCarries {
  name: string;
  as: string;
}

/** One worn or held item that raises the limit (eq-6): its name and by how much, in the mode's unit. */
export interface CarryBonus {
  name: string;
  amount: number;
}

/** What a score does to the limit (`scoreLimit`): the ability, the score, and by how much in the mode's unit (never 0). */
export interface ScoreMove {
  ability: string;
  score: number;
  amount: number;
}

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const wholeOrNull = (value: unknown) => (typeof value === 'number' && Number.isInteger(value) && value >= 0 ? value : null);
const isWhole = (value: unknown): value is number => typeof value === 'number' && Number.isInteger(value);
/** A text of the pack, each mark in it as its words: the Pack tab draws it as one plain line (#2505). */
const text = (value: unknown) => (typeof value === 'string' ? plainLinks(value) : '');
/** A level's name in plain words; where the pack wrote a mark in it, as written too: the database's word for the level. */
const labelled = (value: unknown): Pick<Tier, 'label' | 'rawLabel'> => {
  const label = text(value);
  return typeof value === 'string' && value !== label ? { label, rawLabel: value } : { label };
};
/** A movement: text ("120 ft"), or a whole number some packs write (30, read as "30"; pack review area 2, 2026-11-03). */
const movementText = (value: unknown) => (wholeOrNull(value) !== null ? String(value) : text(value));

function merge(a: unknown, b: unknown): unknown {
  if (!isObject(a) || !isObject(b)) return b;
  const out: Record<string, unknown> = { ...a };
  for (const [key, value] of Object.entries(b)) out[key] = key in out ? merge(out[key], value) : value;
  return out;
}

// twin: private.load_tiers (the same rule in SQL: change both, or say in pr-text.md why not; scripts/twin-check.mjs)
function readTiers(value: unknown, maxKey: 'max' | 'maxSlots'): Tier[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter(isObject)
    .flatMap((tier): Tier[] => {
      const max = wholeOrNull(tier[maxKey]);
      // A level with no label is kept (B16, FX2-5): its name comes from another pack, or it reads as built.
      return max === null ? [] : [{ ...labelled(tier.label), max, effect: text(tier.effect), ...(movementText(tier.movement) ? { movement: movementText(tier.movement) } : {}) }];
    })
    .sort((a, b) => a.max - b.max);
}

/** A `unit` with both words, else nothing: the app never makes one from the other. */
function readUnit(value: unknown): { unit?: LoadUnit } {
  if (!isObject(value)) return {};
  const [one, many] = [text(value.one).trim(), text(value.many).trim()];
  return one && many ? { unit: { one, many } } : {};
}

/** An empty table gives none: a higher pack or an option switches a rule off with it. */
function readScoreLimit(value: unknown): { scoreLimit?: ScoreLimit } {
  if (!isObject(value) || !Array.isArray(value.table)) return {};
  const ability = text(value.ability).trim();
  const table: ScoreLimit['table'] = [];
  for (const row of value.table) {
    if (!isObject(row) || !isWhole(row.min) || !isWhole(row.add)) continue;
    const { min, add } = row;
    if (!table.some((known) => known.min === min)) table.push({ min, add });
  }
  return ability && table.length > 0 ? { scoreLimit: { ability, table: table.sort((a, b) => a.min - b.min) } } : {};
}

// twin: private.campaign_encumbrance (the same rule in SQL: change both, or say in pr-text.md why not; scripts/twin-check.mjs)
/**
 * The encumbrance sections of the campaign's rules sets (already resolved for the optional rules chosen),
 * lowest priority first: each one higher in the stack fills in only what it says.
 */
export function combineEncumbrance(sections: unknown[]): EncumbranceRules {
  const raw = sections.reduce<unknown>((all, section) => (isObject(section) ? merge(all, section) : all), {}) as Record<string, unknown>;
  const mode = raw.mode === 'none' || raw.mode === 'armour' || raw.mode === 'coin' || raw.mode === 'slot' ? raw.mode : null;

  const armourRaw = isObject(raw.armour) ? raw.armour : null;
  const movement = Array.isArray(armourRaw?.movement)
    ? armourRaw.movement.filter(isObject).map((row) => ({ armour: text(row.armour), withoutTreasure: movementText(row.withoutTreasure), withTreasure: movementText(row.withTreasure) }))
    : [];
  const coinRaw = isObject(raw.coin) ? raw.coin : null;
  const slotRaw = isObject(raw.slot) ? raw.slot : null;

  const treasureWeights: Record<string, number | null> = {};
  if (isObject(raw.treasureWeights)) {
    for (const [category, weight] of Object.entries(raw.treasureWeights)) treasureWeights[category] = wholeOrNull(weight);
  }
  return {
    mode,
    armour: armourRaw
      ? {
          maxLoadCoin: wholeOrNull(armourRaw.maxLoadCoin),
          movement,
          armourTypes: isObject(armourRaw.armourTypes) ? Object.fromEntries(Object.entries(armourRaw.armourTypes).map(([type, row]) => [type, text(row)])) : {},
        }
      : null,
    coin: coinRaw
      ? {
          maxLoadCoin: wholeOrNull(coinRaw.maxLoadCoin),
          tiers: readTiers(coinRaw.tiers, 'max'),
          overMax: plainTrimmed(coinRaw.overMax),
          miscGearCoin: wholeOrNull(coinRaw.miscGearCoin) ?? 0,
          miscGearCategories: Array.isArray(coinRaw.miscGearCategories) ? coinRaw.miscGearCategories.map(String) : [],
          ...readUnit(coinRaw.unit),
        }
      : null,
    slot: slotRaw
      ? {
          baseSlots: wholeOrNull(slotRaw.baseSlots),
          tiers: readTiers(slotRaw.tiers, 'maxSlots'),
          overMax: plainTrimmed(slotRaw.overMax),
          bands: readBands(slotRaw, raw.labels),
          ...readUnit(slotRaw.unit),
          ...(isWhole(slotRaw.coinsPerSlot) && slotRaw.coinsPerSlot > 0 ? { coinsPerSlot: slotRaw.coinsPerSlot } : {}),
        }
      : null,
    ...readScoreLimit(raw.scoreLimit),
    treasureWeights,
    containers: raw.containers === 'add' ? 'add' : 'hold-only',
    separateCategories: Array.isArray(raw.separateCategories) ? raw.separateCategories.filter((c): c is string => typeof c === 'string') : [],
  };
}

/** "Not tracked" always; armour, coin and slot only when the setting rules give that mode's data. */
export function modesOffered(rules: EncumbranceRules): EncumbranceMode[] {
  const modes: EncumbranceMode[] = ['none'];
  if (rules.armour && rules.armour.movement.length > 0) modes.push('armour');
  if (rules.coin && (rules.coin.tiers.length > 0 || rules.coin.maxLoadCoin !== null)) modes.push('coin');
  if (rules.slot && (rules.slot.tiers.length > 0 || rules.slot.bands)) modes.push('slot');
  return modes;
}

/** Whether a line sits inside the container `bagId`, at any depth. */
function isInside(l: LoadLine, bagId: string, byId: Map<string, LoadLine>): boolean {
  const seen = new Set<string>();
  for (let at = l.containerLineId ? byId.get(l.containerLineId) : undefined; at && !seen.has(at.id); at = at.containerLineId ? byId.get(at.containerLineId) : undefined) {
    seen.add(at.id);
    if (at.id === bagId) return true;
  }
  return false;
}

/** A bag that weighs by how full it is (eq-5): it gives both `weightEmpty` and `weightFull`. */
export const scalesByFill = (l: Pick<LoadLine, 'container'>) => l.container?.weightEmpty !== undefined && l.container?.weightFull !== undefined;

/** A bag whose contents never count: a fixed weight, or a weight by fill. */
const sealed = (l: LoadLine) => l.container?.fixedWeightCoin !== undefined || scalesByFill(l);

/** Lines whose weight counts: everything except what's inside a sealed bag (at any depth). */
function countedLines(lines: LoadLine[]): LoadLine[] {
  const byId = new Map(lines.map((l) => [l.id, l]));
  const bags = lines.filter(sealed);
  return lines.filter((l) => !bags.some((bag) => isInside(l, bag.id, byId)));
}

/** A line's plain weight in the mode's unit: coins (a bundle's shared, rounded once) or slots per stack. */
const plainWeight = (l: LoadLine, unit: 'coin' | 'slot') =>
  unit === 'slot' ? (l.slots ?? 0) * Math.ceil(l.qty / Math.max(1, l.stack)) : Math.round(((l.weightCoin ?? 0) * l.qty) / Math.max(1, l.perUnits ?? 1));

/** How full a bag that weighs by fill is, and what it weighs (eq-5). */
export interface BagFill {
  /** What the bag weighs now, in the mode's unit. */
  weight: number;
  /** What it weighs full. */
  full: number;
  /** What's inside (plain weights, at any depth) over its capacity, 0 to 1; 1 when it gives no capacity. */
  fill: number;
}

/**
 * A bag's weight by fill (eq-5, ruled 2026-11-04): `weightEmpty` plus the share of `weightFull - weightEmpty`
 * that its contents fill of its capacity (in the mode's unit: `capacityCoin` or `capacitySlots`), rounded to a whole
 * number. Its contents' own weights are what fills it; they never count in the load. With no capacity it weighs
 * full (the safe side). Equal values always weigh that. Null for a bag that doesn't weigh by fill.
 * The database's tier line works it out the same way (private.load_lines_by_fill).
 */
export function bagFill(bag: LoadLine, lines: LoadLine[], unit: 'coin' | 'slot'): BagFill | null {
  if (!scalesByFill(bag)) return null;
  const empty = bag.container!.weightEmpty!;
  const full = bag.container!.weightFull!;
  const cap = (unit === 'slot' ? bag.container!.capacitySlots : bag.container!.capacityCoin) ?? 0;
  const qty = Math.max(1, bag.qty);
  const byId = new Map(lines.map((l) => [l.id, l]));
  const contents = lines.filter((l) => l.id !== bag.id && isInside(l, bag.id, byId)).reduce((sum, l) => sum + plainWeight(l, unit), 0);
  if (cap <= 0 || empty === full) return { weight: qty * full, full: qty * full, fill: cap <= 0 ? 1 : Math.min(1, contents / (cap * qty)) };
  const used = Math.min(contents, cap * qty);
  return { weight: qty * empty + Math.round(((full - empty) * used) / cap), full: qty * full, fill: used / (cap * qty) };
}

/** How full, in words, for the Pack's row (eq-5): "empty", "a quarter full", "half full", ... "full". */
export function fillWords(fill: number): string {
  if (fill <= 0) return 'empty';
  if (fill >= 1) return 'full';
  if (fill < 0.125) return 'nearly empty';
  if (fill < 0.375) return 'a quarter full';
  if (fill < 0.625) return 'half full';
  if (fill < 0.875) return 'three quarters full';
  return 'nearly full';
}

const raisesLimit = (l: LoadLine) => l.equipped && (l.carryBonus ?? 0) > 0;

/** What worn or held items raise the limit by (eq-6): each item once, by its `carryBonus`. */
export function carryBonuses(lines: LoadLine[]): CarryBonus[] {
  return lines.filter(raisesLimit).map((l) => ({ name: l.name, amount: l.carryBonus! }));
}

/**
 * How many coins a purse holds, every kind alike (FB-11, F-086; Francis, 18 Dec: "one coin = one coin weight"): its whole
 * counts of 1 or more added up; anything else counts nothing. Null (no purse, or one the reader can't see) is 0.
 */
export function coinCount(purse: Readonly<Record<string, number>> | null | undefined): number {
  return Object.values(purse ?? {}).reduce((sum, n) => sum + (Number.isInteger(n) && n > 0 ? n : 0), 0);
}

/** The coins on the load, carried only when there are some. */
const withCoins = (coins: number) => (coins > 0 ? { coins } : {});

const withBonuses = (bonuses: CarryBonus[]) => (bonuses.length > 0 ? { bonuses } : {});
const bonusTotal = (bonuses: CarryBonus[]) => bonuses.reduce((sum, b) => sum + b.amount, 0);

// twin: private.score_limit_add (the same rule in SQL: change both, or say in pr-text.md why not; scripts/twin-check.mjs)
/** What the score does to the limit (07 `scoreLimit`): the row with the highest `min` it reaches; null below the lowest, for 0, or with no rule or score. */
export function limitFromScore(rule: ScoreLimit | undefined, score: number | null): ScoreMove | null {
  if (!rule || score === null) return null;
  const amount = rule.table.filter((row) => row.min <= score).at(-1)?.add ?? 0;
  return amount === 0 ? null : { ability: rule.ability, score, amount };
}

/** The slots a purse takes (07 `coinsPerSlot`): all coins together, a part of a slot a whole one; none without the field. */
const coinSlots = (coins: number, coinsPerSlot: number | undefined) => (coinsPerSlot === undefined ? 0 : Math.ceil(coins / coinsPerSlot));

const withScoreMove = (scoreMove: ScoreMove | null) => (scoreMove ? { scoreMove } : {});

/** One line's part of a figure: of the load, or of what moves the limit. */
export interface LinePart {
  id: string;
  amount: number;
}

/** What the carried containers add to the max and to every tier, when containers add capacity: each that adds, by itself. */
function containerMovers(counted: LoadLine[], rules: EncumbranceRules, unit: 'coin' | 'slot'): LinePart[] {
  if (rules.containers !== 'add') return [];
  const key = unit === 'slot' ? 'capacitySlots' : 'capacityCoin';
  return counted.flatMap((l) => {
    const amount = l.container && !sealed(l) ? (wholeOrNull(l.container[key]) ?? 0) * l.qty : 0;
    return amount > 0 ? [{ id: l.id, amount }] : [];
  });
}

const partsTotal = (parts: readonly LinePart[]) => parts.reduce((sum, p) => sum + p.amount, 0);

/**
 * The things that move the limit (Load's tiles, #1885): what is worn or held first (eq-6), then the containers that add
 * room. With the score's move (`scoreMove`) they are the load's `added`.
 */
export function limitMovers(lines: LoadLine[], rules: EncumbranceRules, unit: 'coin' | 'slot'): LinePart[] {
  return [...lines.filter(raisesLimit).map((l) => ({ id: l.id, amount: l.carryBonus! })), ...containerMovers(countedLines(lines), rules, unit)];
}

/** A load in one list by its parts (Load's rows, #1885): every line that counts, the coin, and the flat weight of small gear. */
export interface LoadShares {
  lines: LinePart[];
  coin: number;
  small: number;
}

/**
 * What each part adds to the load, by weight or by slots. `carriedLoad` is their sum, so a list of them always adds up to
 * it. A bag whose contents never count has its own weight, and what is in it has no share.
 */
export function loadShares(lines: LoadLine[], rules: EncumbranceRules, unit: 'coin' | 'slot', coins: number): LoadShares {
  const counted = countedLines(lines);
  const share = (l: LoadLine) => {
    // A bag by fill weighs that (eq-5), before a fixed weight the pack may also give.
    const fill = bagFill(l, lines, unit);
    if (fill) return fill.weight;
    // A bundle's weight is shared by its units, rounded once to a whole number (hard rule 8).
    return unit === 'coin' && l.container?.fixedWeightCoin !== undefined ? l.container.fixedWeightCoin * l.qty : plainWeight(l, unit);
  };
  const small = unit === 'coin' && counted.some((l) => l.weightCoin === null && !sealed(l) && rules.coin?.miscGearCategories.includes(l.category));
  return {
    lines: counted.map((l) => ({ id: l.id, amount: share(l) })),
    coin: unit === 'coin' ? coins : coinSlots(coins, rules.slot?.coinsPerSlot),
    small: small ? (rules.coin?.miscGearCoin ?? 0) : 0,
  };
}

const loadTotal = ({ lines, coin, small }: LoadShares) => partsTotal(lines) + coin + small;

/**
 * The tiers as they stand for this carrier: every limit raised by what adds room (containers under `add`, carry
 * bonuses, eq-6) and moved by the score (#1872). The one calculation the load's tier and the Burden pop-up's table both read.
 */
export function raisedTiers(tiers: Tier[], added: number): Tier[] {
  return tiers.map((tier) => ({ ...tier, max: tier.max + added }));
}

/** Moved by `added`, carried on the load only when something moved it. */
const withAdded = (added: number) => (added !== 0 ? { added } : {});

function placeInTier(load: number, tiers: Tier[], added: number, hardMax: number | null) {
  const shifted = raisedTiers(tiers, added);
  const tier = shifted.find((t) => load <= t.max) ?? null;
  const over = hardMax !== null ? load > hardMax : tier === null && shifted.length > 0;
  return { tier: over ? null : tier, over };
}

const ARMOUR_ROWS = ['none', 'light', 'heavy'];

/** What `armour.type` says, in one form; null when it says nothing. */
const suitCategory = (armour: unknown) => (isObject(armour) && typeof armour.type === 'string' ? armour.type.trim().toLowerCase() || null : null);
const suitType = (armourType: unknown) => (typeof armourType === 'string' && armourType !== 'chosen' ? armourType : null);

/**
 * The suits of these items by their ids, and by an id one had before its pack's update (`replaces`), as the load reads a
 * chosen base; an item that is no suit is left out.
 */
export function suitsOf(items: readonly { kind: string; packEntryId: string; data: Record<string, unknown> }[]): { suits?: ReadonlyMap<string, SuitWords> } {
  const suits = new Map<string, SuitWords>();
  for (const item of items) {
    const words = { armourType: suitType(item.data.armourType), carriesAs: suitCategory(item.data.armour) };
    if (words.armourType) for (const id of idsOfEntry(item)) if (!suits.has(id) && resolveReplaced(items, 'item', id) === item) suits.set(id, words);
  }
  return suits.size > 0 ? { suits } : {};
}

// twin: private.worn_armour_row (the same rule in SQL: change both, or say in pr-text.md why not; scripts/twin-check.mjs)
/**
 * The rows a worn suit is in (al-1, #2448): `worn` by its type through the pack's map ('' when that maps nothing), and
 * `carries`, which the load counts. `light` and `heavy` are their own rows and `medium` goes through the map; a category
 * that finds no row falls back to `worn`. Only the pack's word "none" makes a suit carry as no armour.
 */
function suitRows(l: LoadLine, rules: EncumbranceRules): { worn: string; carries: string; as: string | null } {
  const types = rules.armour?.armourTypes ?? {};
  const base = l.armourType === null && l.baseArmourId !== undefined ? rules.suits?.get(l.baseArmourId) : undefined;
  const type = l.armourType ?? base?.armourType ?? null;
  const worn = type !== null && Object.hasOwn(types, type) ? types[type]! : '';
  const as = l.carriesAs ?? base?.carriesAs ?? null;
  if (as === 'none' || as === 'light' || as === 'heavy') return { worn, carries: as, as };
  const mapped = as === 'medium' ? types.medium : undefined;
  return { worn, carries: mapped === 'light' || mapped === 'heavy' ? mapped : worn, as };
}

/** Which armour row applies: the heaviest of the worn suits' rows (`suitRows`); "none" when nothing maps. */
export function wornArmour(lines: LoadLine[], rules: EncumbranceRules): string {
  const rows = lines.filter((l) => l.equipped).map((l) => suitRows(l, rules).carries);
  return rows.reduce((heaviest, row) => (ARMOUR_ROWS.indexOf(row) > ARMOUR_ROWS.indexOf(heaviest) ? row : heaviest), 'none');
}

/** The worn suits that count in another row than the one they are worn in; a suit whose own row isn't known says nothing. */
function suitsCarriedAs(lines: LoadLine[], rules: EncumbranceRules): { carriesAs?: SuitCarries[] } {
  const carriesAs = lines
    .filter((l) => l.equipped)
    .flatMap((l) => {
      const { worn, carries, as } = suitRows(l, rules);
      return as !== null && worn !== '' && worn !== carries ? [{ name: l.name, as }] : [];
    });
  return carriesAs.length > 0 ? { carriesAs } : {};
}

// twin: private.load_tier_words (the same rule in SQL: change both, or say in pr-text.md why not; scripts/twin-check.mjs)
/**
 * One carrier's load in the campaign's mode. In armour mode, the movement row follows the armour worn, and whether
 * treasure counts follows the GM's switch when set (`worn.carryingTreasure`, eq-3; treasureSwitch.ts), else the pack.
 * `purse` is the carrier's own coin (FB-11): in coin mode each coin weighs one, every kind alike; in armour mode the
 * coins are treasure, in the load as a treasure line is, and alone they suggest Carrying treasure (FB-13); in slot mode
 * they take slots by the pack's `coinsPerSlot` (#1872). `score` is the carrier's score of `rules.scoreLimit.ability`,
 * which moves the most and every tier in every mode (#1872).
 */
export function carriedLoad(
  lines: LoadLine[],
  rules: EncumbranceRules,
  mode: EncumbranceMode,
  worn: { armour: string; carryingTreasure?: boolean | null } = { armour: wornArmour(lines, rules) },
  purse: Readonly<Record<string, number>> | null = null,
  score: number | null = null,
): CarriedLoad {
  const coins = coinCount(purse);
  const counted = countedLines(lines);
  // Worn or held items that raise the limit (eq-6): the max and every tier, like a bag that adds room.
  const bonuses = carryBonuses(lines);
  const scoreMove = limitFromScore(rules.scoreLimit, score);
  const raised = bonusTotal(bonuses) + (scoreMove?.amount ?? 0);
  const slotsOfCoin = coinSlots(coins, rules.slot?.coinsPerSlot);

  if (mode === 'slot' && rules.slot?.bands) {
    const added = partsTotal(containerMovers(counted, rules, 'slot')) + raised;
    return { ...bandedLoad(counted, lines, rules.slot.bands, rules.slot.overMax, slotsOfCoin, added), ...withBonuses(bonuses), ...withScoreMove(scoreMove) };
  }
  if (mode === 'slot' && rules.slot) {
    const load = loadTotal(loadShares(lines, rules, 'slot', coins));
    const added = partsTotal(containerMovers(counted, rules, 'slot')) + raised;
    // The bar is full at the last tier's limit (baseSlots is kept for later modifiers; ruled 2026-10-23).
    const last = rules.slot.tiers.at(-1)?.max ?? null;
    const hardMax = last === null ? null : last + added;
    return { mode: 'slot', load, capacity: hardMax, ...placeInTier(load, rules.slot.tiers, added, hardMax), overMax: rules.slot.overMax, ...withBonuses(bonuses), ...withScoreMove(scoreMove), ...withAdded(added) };
  }

  if (mode === 'coin' && rules.coin) {
    const coin = rules.coin;
    const load = loadTotal(loadShares(lines, rules, 'coin', coins));
    const added = partsTotal(containerMovers(counted, rules, 'coin')) + raised;
    const hardMax = coin.maxLoadCoin === null ? null : coin.maxLoadCoin + added;
    return { mode: 'coin', load, capacity: hardMax, ...placeInTier(load, coin.tiers, added, hardMax), overMax: coin.overMax, ...withBonuses(bonuses), ...withScoreMove(scoreMove), ...withAdded(added), ...withCoins(coins) };
  }

  if (mode === 'armour' && rules.armour) {
    const treasure = counted.filter((l) => isTreasure(l, rules));
    // Carried coins are treasure (FB-11), one weight a coin: in the load whatever the switch, as a treasure line is.
    const load = treasure.reduce((sum, l) => sum + (l.weightCoin ?? rules.treasureWeights[l.category] ?? 0) * l.qty, 0) + coins;
    // Coins are treasure (FB-13, Francis 19 Dec: "Coins are treasure"): carried coin alone suggests Carrying treasure.
    const treasureSuggested = treasure.length > 0 || coins > 0;
    const carriesTreasure = worn.carryingTreasure ?? treasureSuggested;
    const row = rules.armour.movement.find((r) => r.armour === worn.armour) ?? null;
    const capacity = rules.armour.maxLoadCoin === null ? null : rules.armour.maxLoadCoin + raised;
    return {
      mode: 'armour',
      load,
      capacity,
      carriesTreasure,
      treasureSuggested,
      movement: row ? (carriesTreasure ? row.withTreasure : row.withoutTreasure) : null,
      over: capacity !== null && load > capacity,
      overMax: '',
      ...withBonuses(bonuses),
      ...withScoreMove(scoreMove),
      ...withCoins(coins),
      ...suitsCarriedAs(lines, rules),
    };
  }

  return { mode: 'none' };
}

/** An inventory line as the load sees it: its container block comes from the item's details. */
export function toLoadLine(line: {
  id: string;
  name: string;
  category: string;
  qty: number;
  weightCoin: number | null;
  slots: number | null;
  stack: number;
  containerLineId: string | null;
  equipped: boolean;
  details: Record<string, unknown>;
  perUnits?: number;
  baseArmourId?: string | null;
  identified?: boolean;
  /** A person's own modifiers may change its weight (#2229). */
  conditions?: readonly ThingMark[] | undefined;
}): LoadLine {
  // The container block, plus a fixed weight written next to it instead of inside it (07 allows either).
  // A weight by fill (eq-5) is read the same way, inside the block or next to it.
  const beside = Object.fromEntries((['fixedWeightCoin', 'weightEmpty', 'weightFull'] as const).filter((key) => key in line.details).map((key) => [key, line.details[key]]));
  const block: Record<string, unknown> = { ...(isObject(line.details.container) ? line.details.container : {}), ...beside };
  const read = (['capacityCoin', 'capacitySlots', 'fixedWeightCoin', 'weightEmpty', 'weightFull'] as const).flatMap((key) => {
    const value = wholeOrNull(block[key]);
    return value === null ? [] : [[key, value] as const];
  });
  const container = read.length > 0 ? (Object.fromEntries(read) as LoadLine['container']) : null;
  // A suit nobody has identified counts as it is worn, for the GM too: a lighter speed would tell that it is magic (#2448).
  // Only a thing in the armour's place is a suit: never a shield, nor a cloak, whatever its block says.
  const suit = line.details.slot === 'armour';
  const carriesAs = line.identified === false || !suit ? null : suitCategory(line.details.armour);
  return {
    armourType: suitType(line.details.armourType),
    ...(carriesAs ? { carriesAs } : {}),
    ...(suit && line.details.armourType === 'chosen' && line.baseArmourId ? { baseArmourId: line.baseArmourId } : {}),
    id: line.id,
    name: line.name,
    category: line.category,
    qty: line.qty,
    ...weighed(line),
    stack: line.stack,
    containerLineId: line.containerLineId,
    equipped: line.equipped,
    container,
    perUnits: line.perUnits ?? 1,
    ...(line.details.treasure === true ? { treasure: true } : {}),
    ...((wholeOrNull(line.details.carryBonus) ?? 0) > 0 ? { carryBonus: wholeOrNull(line.details.carryBonus)! } : {}),
  };
}

/**
 * A carrier's speed as a whole number, for the day's travel budget (M5b; travel.ts `Traveller.speed`; plan
 * m5b-engine-reconcile §2.6): the first whole number in the load's movement text, which is the tier's `movement`
 * in coin and slot modes ("120 ft" → 120) or the armour row's in armour mode. Null when it can't be told (no
 * tracking, a tier with no movement, text with no number, or over the max): the budget then asks the GM.
 */
export function speedOf(load: CarriedLoad): number | null {
  const found = loadMovement(load)?.match(/\d+/);
  return found ? Number(found[0]) : null;
}

// ---- Slot bands (ga-1, sr-9). Kept in their own functions: one list (`tiers`) works as before.

/** A band's entries (`{ maxSlots, speed }`, a `label` optional): read into tiers, lowest first; bad ones dropped. */
function readBand(value: unknown): Tier[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter(isObject)
    .flatMap((entry): Tier[] => {
      const max = wholeOrNull(entry.maxSlots);
      const movement = movementText(entry.speed) || movementText(entry.movement);
      return max === null ? [] : [{ ...labelled(entry.label), max, effect: text(entry.effect), ...(movement ? { movement } : {}) }];
    })
    .sort((a, b) => a.max - b.max);
}

/** `slot.bands` with both lists, or null (then `tiers` is the one list). `combine` may only be "slowest". */
function readBands(slot: Record<string, unknown>, labels: unknown): SlotBands | null {
  if (!isObject(slot.bands)) return null;
  const equipped = readBand(slot.bands.equipped);
  const stowed = readBand(slot.bands.stowed);
  if (equipped.length === 0 || stowed.length === 0) return null;
  const named = isObject(labels) ? labels : {};
  return { equipped, stowed, combine: 'slowest', names: { equipped: text(named.equipped).trim() || 'Equipped', stowed: text(named.stowed).trim() || 'Stowed' } };
}

const firstNumber = (movement: string | undefined) => {
  const found = movement?.match(/\d+/);
  return found ? Number(found[0]) : null;
};

/** One band looked up: its count against its own list; past the list's last limit is over. */
export function bandLoad(id: BandId, name: string, load: number, tiers: Tier[], added = 0): BandLoad {
  const last = tiers.at(-1)?.max ?? null;
  const capacity = last === null ? null : last + added;
  const { tier, over } = placeInTier(load, tiers, added, capacity);
  const step = tier ? tiers.findIndex((t) => t.max + added === tier.max) : null;
  return { id, name, load, capacity, tier, speed: over ? null : firstNumber(tier?.movement), over, step, tiers, added };
}

/**
 * The load with slot bands: what's equipped (worn or in hand) in the equipped band, everything else carried in the
 * stowed band, the coin's slots with it (#1872; containers that add capacity, carry bonuses (eq-6) and the score move
 * the limit there: `added`). The slower band's tier is the load's tier, named for
 * its band ("Stowed 12 / 16"), so the one speed function (`speedOf`) reads it as for one list; over in either is over.
 */
function bandedLoad(counted: LoadLine[], all: LoadLine[], bands: SlotBands, overMax: string, slotsOfCoin: number, added: number): Extract<CarriedLoad, { mode: 'coin' | 'slot' }> {
  // A bag by fill weighs that (eq-5), as with one list.
  const sum = (lines: LoadLine[]) => lines.reduce((total, l) => total + (bagFill(l, all, 'slot')?.weight ?? plainWeight(l, 'slot')), 0);
  const equipped = bandLoad('equipped', bands.names.equipped, sum(counted.filter((l) => l.equipped)), bands.equipped);
  const stowed = bandLoad('stowed', bands.names.stowed, sum(counted.filter((l) => !l.equipped)) + slotsOfCoin, bands.stowed, added);
  const list = [equipped, stowed];
  const over = list.some((b) => b.over);
  const known = list.filter((b) => b.speed !== null);
  const slowest = known.reduce<BandLoad | null>((a, b) => (a === null || b.speed! < a.speed! ? b : a), null);
  // Named only when the two differ: with the same speed, neither alone sets it.
  const setsSpeed = !over && slowest && known.length === 2 && equipped.speed !== stowed.speed ? slowest.id : null;
  const setter = slowest ?? stowed;
  const tier = over || !setter.tier ? null : { ...setter.tier, label: setter.tier.label || `${setter.name} ${setter.load} / ${setter.capacity}` };
  const capacity = equipped.capacity !== null && stowed.capacity !== null ? equipped.capacity + stowed.capacity : null;
  return { mode: 'slot', load: equipped.load + stowed.load, capacity, tier, over, overMax, bands: list, setsSpeed };
}

/**
 * The speed the load gives, with why in plain words, for the sheet's Movement (bq-5, sr-1: the same speed as travel,
 * `speedOf`): "Lightly burdened (your load)", "the armour worn, carrying treasure", or over the max with the
 * setting's words ("Cannot move"). Null when the campaign tracks no load (or the tier gives no speed): the sheet
 * then uses the character's own speed.
 */
export function loadSpeed(load: CarriedLoad): { speed: number | null; why: string; unit?: string } | null {
  if (load.mode === 'none') return null;
  if (load.over) return { speed: null, why: load.overMax || 'over the most you can carry' };
  const speed = speedOf(load);
  if (speed === null) return null;
  const unit = speedUnitOf(load);
  if (load.mode === 'armour') return { speed, why: load.carriesTreasure ? 'the armour worn, carrying treasure' : 'the armour worn', ...(unit ? { unit } : {}) };
  return { speed, why: load.tier?.label ? `${load.tier.label} (your load)` : 'your load', ...(unit ? { unit } : {}) };
}

/** The speed with no load (the first level's), in coin and slot modes; null when the levels give none, with slot bands and by armour. */
export function unladenSpeed(load: CarriedLoad, rules: EncumbranceRules): number | null {
  if (load.mode !== 'coin' && (load.mode !== 'slot' || load.bands)) return null;
  const found = (load.mode === 'coin' ? rules.coin : rules.slot)?.tiers[0]?.movement?.match(/\d+/);
  return found ? Number(found[0]) : null;
}

/**
 * The unit of the load's speed, in the pack's words: the one short word right after the first number in its movement
 * text ("125 ft" → "ft", "40 paces" → "paces", "125 ft / 41 ft" → "ft"). Empty when anything else follows the word
 * ("30 per round"), the word is long, or the figure has a comma or a point ("1,200 ft"), so the card never shows a
 * garbled unit. The Player screen's Movement card says the speed with it (dec-13 C10, frame P1).
 */
export function speedUnitOf(load: CarriedLoad): string {
  return movementUnit(loadMovement(load));
}

/**
 * The load's movement text as the pack writes it: the tier's `movement` in coin and slot modes, the armour row's in
 * armour mode; null with no tracking, over the max, or a tier with none. `speedOf` and `speedUnitOf` read it.
 */
export function loadMovement(load: CarriedLoad): string | null {
  return load.mode === 'armour' ? load.movement : load.mode === 'none' || load.over ? null : (load.tier?.movement ?? null);
}

/** `speedUnitOf`'s rule on any movement text: the one short word right after its first number, else empty. */
export function movementUnit(movement: string | null): string {
  const found = movement?.match(/^\D*\d+\s*(\p{L}{1,12})\s*(?:$|[/(),;.])/u);
  return found?.[1] ?? '';
}
