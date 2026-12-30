// Party XP, read (the level-up loop, LU3, #826; docs/specs/level-up-loop.md, "The readers" `partyXpOf` and "Where
// party XP is fed"; rulings lu-1 to lu-7, lu-9). Pure: the buckets the Player tab's Party XP row and its pop-up show
// (75-A1, A2), the treasure a return to a settlement counts (once each, only what the setting counts), a stat block's
// XP, and the pack's own words on how XP is won. No reads and no commands here: `partyXpFeed.ts` (src/app) reads and
// runs them.
import { coinsOf, priceOf, type Coin } from './startingGear.ts';
import { isTreasure } from '../inventory/encumbrance.ts';
import { isMagicItem } from '../inventory/hiddenFacts.ts';
import type { InventoryLine } from '../inventory/inventory.ts';
import { valueFactor } from '../inventory/thingConditions.ts';
import { levelGatesOf, xpRulesOf, type XpRules, type XpSource } from '../library/levelUpRules.ts';
import { optionSpecOn } from '../library/optionGate.ts';
import type { PartyXpLine } from './partyXp.ts';
import { plainTrimmed } from '../library/linkMarks.ts';

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const text = (value: unknown) => (typeof value === 'string' ? value.trim() : '');

/** A line still waiting to be shared: not taken out by the GM, not undone, not shared out. */
export const standingLine = (line: PartyXpLine): boolean => !line.removed && !line.undone && line.sharedIn === null;

/** One source's bucket of party XP: its waiting lines and their sum. */
export interface PartyXpBucket {
  source: XpSource;
  lines: PartyXpLine[];
  sum: number;
}

/** Party XP as the Player tab shows it (lu-6, 75-A2). */
export interface PartyXpView {
  /** Every source's bucket, in the pack's order (the core three first); a bucket may be empty. */
  buckets: PartyXpBucket[];
  /** Every waiting line's XP. */
  total: number;
  /** The treasure carried and not counted yet, by name (lu-3). */
  notCounted: string[];
}

/**
 * Party XP for the level block (LU3, lu-1, lu-6; frames 75-A1, A2): the buckets, the pack's own words on how XP is won,
 * and where they are from ("Fen Almanac, p. 31"; null: no line).
 */
export interface PartyXpPart {
  view: PartyXpView;
  rule: readonly string[];
  source: string | null;
}

/**
 * partyXpOf (seam 1): the waiting lines in one bucket per source, in the pack's order (`xpSourcesOf`: the core three
 * first, a pack's own after), each with its lines in the order made and their sum; the total; and the treasure not
 * yet counted. A line whose source no attached pack names any more keeps a bucket of its own, after the pack's, by its id.
 */
export function partyXpOf(lines: readonly PartyXpLine[], sources: readonly XpSource[], notCounted: readonly string[] = []): PartyXpView {
  const waiting = lines.filter(standingLine);
  const known = new Set(sources.map((s) => s.id));
  const strays = [...new Set(waiting.map((l) => l.source).filter((id) => !known.has(id)))].map((id): XpSource => ({ id, name: id, note: null, core: false, fedBy: 'gm' }));
  const buckets = [...sources, ...strays].map((source) => {
    const own = waiting.filter((l) => l.source === source.id);
    return { source, lines: own, sum: own.reduce((sum, l) => sum + l.amount, 0) };
  });
  return { buckets, total: buckets.reduce((sum, b) => sum + b.sum, 0), notCounted: [...notCounted] };
}

/**
 * Whether treasure gives XP, and how much a gold piece gives (07 `xp.treasure.perGp`; 04 the campaign's `treasureXp`,
 * "Treasure gives XP"). Only the pack's figure gives it: with none, or 0, treasure gives none whatever the campaign says
 * (#2428, Francis, 28 Dec 2026: "Leave it out"). With a figure, the campaign's word turns it off or leaves it on.
 */
export function treasureGivesXp(rules: XpRules, treasureXp: boolean | null): { gives: boolean; perGp: number } {
  const perGp = rules.treasurePerGp ?? 0;
  return { gives: perGp > 0 && treasureXp !== false, perGp };
}

/** The coin a treasure's worth is counted in for XP: the setting's gp, else its base coin, else its smallest. */
function goldOf(coins: readonly Coin[]): Coin | null {
  return coins.find((c) => c.key === 'gp') ?? coins.find((c) => c.valueInBase === 1) ?? coins.at(-1) ?? null;
}

/** One treasure a return counts: its inventory line, its name, and the XP it gives. */
export interface TreasureCount {
  lineId: string;
  name: string;
  xp: number;
}

/**
 * The treasure a group's return to a settlement counts (lu-3, lu-7, lu-9): each approved inventory line a carrier of
 * the group carries that is treasure (`isTreasure`), worth something in the setting's coins (`value`), magical only
 * where the setting says so (`xp.treasure.magical`, an option's choice read from `choices`), and not all counted yet
 * (`counted`: the units of it counted before). Its XP is its worth in gold times perGp times how many are not counted
 * yet, rounded down. `notCounted` names every treasure carried by a carrier and not counted yet (the pop-up's line),
 * whatever its worth. Nothing, either way, when treasure gives no XP.
 */
export function treasureToCount(input: {
  lines: readonly InventoryLine[];
  /** The characters whose carried treasure counts (the arriving group; for the pop-up, the party). */
  carriers: ReadonlySet<string>;
  /** How many units of each inventory line are counted already (`countedTreasure`). */
  counted: ReadonlyMap<string, number>;
  rulesSets: readonly Record<string, unknown>[];
  encumbrance: { treasureWeights: Record<string, number | null> };
  /** The campaign's Treasure gives XP: null follows the pack. */
  treasureXp: boolean | null;
  choices: Readonly<Record<string, string>>;
}): { count: TreasureCount[]; notCounted: string[] } {
  const rules = xpRulesOf(input.rulesSets);
  const { gives, perGp } = treasureGivesXp(rules, input.treasureXp);
  if (!gives) return { count: [], notCounted: [] };
  const magicCounts = rules.magical === true || (rules.magical !== false && optionSpecOn(rules.magical.option, input.choices));
  const coins = coinsOf(input.rulesSets);
  const gold = goldOf(coins);
  const uncounted = (l: InventoryLine) => Math.max(1, l.qty) - (input.counted.get(l.id) ?? 0);
  const waiting = input.lines.filter(
    (l) => l.actorId !== null && input.carriers.has(l.actorId) && l.approval === 'approved' && isTreasure(l, input.encumbrance) && uncounted(l) > 0,
  );
  const count = waiting.flatMap((l): TreasureCount[] => {
    if (!gold || (!magicCounts && isMagicItem(l.details, l.category))) return [];
    const each = priceOf(l.details.value, coins, gold);
    const xp = each === null ? 0 : Math.floor((each * valueFactor(l.conditions) * uncounted(l) * perGp) / gold.valueInBase);
    return xp > 0 ? [{ lineId: l.id, name: l.name, xp }] : [];
  });
  return { count, notCounted: waiting.map((l) => l.name) };
}

/** A whole number as a pack writes it: 35, "35", "1,250"; null for anything else. */
function wholeOf(value: unknown): number | null {
  if (typeof value === 'number') return Number.isInteger(value) && value >= 0 ? value : null;
  const said = text(value).replace(/,(?=\d{3}\b)/g, '');
  return /^\d+$/.test(said) ? Number(said) : null;
}

/**
 * A stat block's XP (lu-2; 07 `statBlocks`, `fields` free-form), read as the pack writes it: its own `xp` figure, else
 * the field labelled "XP" (or "XP value", any case); times how many were beaten. Null with no such figure, a figure
 * that is not a whole number, or a count below 1: never a guess.
 */
export function foesXpOf(statBlock: Record<string, unknown>, count: number): number | null {
  if (!Number.isInteger(count) || count < 1) return null;
  const fields = isRecord(statBlock.fields) ? statBlock.fields : {};
  const label = Object.keys(fields).find((key) => /^xp( value)?$/i.test(key.trim()));
  const each = statBlock.xp !== undefined ? wholeOf(statBlock.xp) : label !== undefined ? wholeOf(fields[label]) : null;
  return each === null ? null : each * count;
}

/**
 * The pack's own words on how XP is won, for the pop-up (75-A2): the place gate's `note` (lu-14: XP is given out back
 * in safety), then the treasure's `xp.treasure.note`, each once; and the gate's page (`source`). Nothing when the pack
 * says nothing: the app writes none of its own.
 */
export function partyXpWords(rulesSets: readonly Record<string, unknown>[]): { rule: string[]; page: string | null } {
  const place = levelGatesOf(rulesSets).gates.find((g) => g.kind === 'place');
  let treasureNote = '';
  for (const rules of rulesSets) if (isRecord(rules.xp) && isRecord(rules.xp.treasure) && text(rules.xp.treasure.note)) treasureNote = plainTrimmed(rules.xp.treasure.note);
  const rule = [...new Set([place?.note ?? '', treasureNote].filter(Boolean))];
  return { rule, page: place?.source ?? null };
}
